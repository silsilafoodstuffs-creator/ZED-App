-- Preserve the exact tax/discount snapshot of the originating line for operational returns.
-- Additive only: existing rows remain NULL and are not rewritten.
alter table public.erp_sales_lines
  add column if not exists source_line_id uuid
  references public.erp_sales_lines(id) on delete restrict;
alter table public.erp_purchase_lines
  add column if not exists source_line_id uuid
  references public.erp_purchase_lines(id) on delete restrict;

create index if not exists idx_erp_sales_lines_source_line_id
  on public.erp_sales_lines(source_line_id) where source_line_id is not null;
create index if not exists idx_erp_purchase_lines_source_line_id
  on public.erp_purchase_lines(source_line_id) where source_line_id is not null;

create or replace function public.erp_add_return_document_lines_v1(
  p_document_id uuid,
  p_kind text,
  p_source_document_id uuid,
  p_lines jsonb
) returns integer
language plpgsql
security definer
set search_path = ''
set row_security = 'off'
as $function$
declare
  v_line jsonb;
  v_source record;
  v_doc_company uuid;
  v_doc_party uuid;
  v_doc_status text;
  v_doc_type text;
  v_doc_sources uuid[];
  v_source_company uuid;
  v_source_party uuid;
  v_source_status text;
  v_source_type text;
  v_source_qty numeric(18,6);
  v_return_qty numeric(18,6);
  v_returned_qty numeric(18,6);
  v_ratio numeric(18,10);
  v_discount numeric(14,2);
  v_vat numeric(14,2);
  v_table_tax numeric(14,2);
  v_tax numeric(14,2);
  v_line_id uuid;
  v_item_id uuid;
  v_unit_id uuid;
  v_quantity numeric(14,6);
  v_count integer := 0;
begin
  if p_kind not in ('sales','purchase') then
    raise exception 'نوع المرتجع غير صالح.';
  end if;
  if p_lines is null or jsonb_typeof(p_lines) <> 'array'
     or jsonb_array_length(p_lines) = 0 or jsonb_array_length(p_lines) > 500 then
    raise exception 'أرسل بنود المرتجع الصحيحة (1 إلى 500 بند).';
  end if;

  if p_kind = 'sales' then
    select company_id, customer_id, status, document_type, source_document_ids
      into v_doc_company, v_doc_party, v_doc_status, v_doc_type, v_doc_sources
    from public.erp_sales_documents where id=p_document_id for update;
    if not found or v_doc_type <> 'return' or v_doc_status <> 'draft' then
      raise exception 'يجب أن يكون مستند مرتجع المبيعات مسودة موجودة.';
    end if;
    select company_id, customer_id, status, document_type
      into v_source_company, v_source_party, v_source_status, v_source_type
    from public.erp_sales_documents where id=p_source_document_id;
    if not found or v_source_status <> 'posted' or v_source_type not in ('delivery','invoice')
       or v_source_company <> v_doc_company or v_source_party <> v_doc_party
       or not (coalesce(v_doc_sources, '{}'::uuid[]) @> array[p_source_document_id]) then
      raise exception 'المستند المصدر غير صالح أو لا يخص العميل نفسه.';
    end if;
  else
    select company_id, supplier_id, status, document_type, source_document_ids
      into v_doc_company, v_doc_party, v_doc_status, v_doc_type, v_doc_sources
    from public.erp_purchase_documents where id=p_document_id for update;
    if not found or v_doc_type <> 'return' or v_doc_status <> 'draft' then
      raise exception 'يجب أن يكون مستند مرتجع المشتريات مسودة موجودة.';
    end if;
    select company_id, supplier_id, status, document_type
      into v_source_company, v_source_party, v_source_status, v_source_type
    from public.erp_purchase_documents where id=p_source_document_id;
    if not found or v_source_status <> 'posted' or v_source_type not in ('receipt','invoice')
       or v_source_company <> v_doc_company or v_source_party <> v_doc_party
       or not (coalesce(v_doc_sources, '{}'::uuid[]) @> array[p_source_document_id]) then
      raise exception 'المستند المصدر غير صالح أو لا يخص المورد نفسه.';
    end if;
  end if;

  if not public.erp_user_has_company_role(v_doc_company, array['owner','admin','manager','operator','accountant']::text[]) then
    raise exception 'ليست لديك صلاحية إضافة بنود المرتجع.';
  end if;

  for v_line in select value from jsonb_array_elements(p_lines)
  loop
    if nullif(v_line->>'source_line_id','') is null then
      raise exception 'كل بند مرتجع يجب ربطه بسطر أصلي محدد.';
    end if;
    v_item_id := nullif(v_line->>'item_id','')::uuid;
    v_unit_id := nullif(v_line->>'unit_id','')::uuid;
    v_quantity := nullif(v_line->>'quantity','')::numeric;
    if v_quantity is null or v_quantity <= 0 then
      raise exception 'كمية المرتجع يجب أن تكون أكبر من صفر.';
    end if;

    if p_kind = 'sales' then
      select l.* into v_source
      from public.erp_sales_lines l
      where l.id=(v_line->>'source_line_id')::uuid
        and l.document_id=p_source_document_id
      for update;
    else
      select l.* into v_source
      from public.erp_purchase_lines l
      where l.id=(v_line->>'source_line_id')::uuid
        and l.document_id=p_source_document_id
      for update;
    end if;
    if not found or v_source.item_id <> v_item_id
       or v_source.unit_id is distinct from v_unit_id then
      raise exception 'سطر المصدر لا يطابق الصنف أو وحدة البيع/الشراء المختارة.';
    end if;

    v_source_qty := coalesce(v_source.base_quantity, v_source.quantity * v_source.conversion_factor);
    v_return_qty := v_quantity * v_source.conversion_factor;
    if v_source_qty <= 0 or v_return_qty <= 0 then
      raise exception 'تعذر تحديد الكمية الأساسية لسطر المصدر.';
    end if;

    if p_kind = 'sales' then
      select coalesce(sum(coalesce(r.base_quantity,r.quantity*r.conversion_factor)),0)
        into v_returned_qty
      from public.erp_sales_lines r
      join public.erp_sales_documents rd on rd.id=r.document_id
      where r.source_line_id=v_source.id and rd.status <> 'cancelled';
    else
      select coalesce(sum(coalesce(r.base_quantity,r.quantity*r.conversion_factor)),0)
        into v_returned_qty
      from public.erp_purchase_lines r
      join public.erp_purchase_documents rd on rd.id=r.document_id
      where r.source_line_id=v_source.id and rd.status <> 'cancelled';
    end if;
    if v_returned_qty + v_return_qty > v_source_qty + 0.000001 then
      raise exception 'كمية المرتجع تتجاوز الكمية الأصلية المتبقية لهذا السطر.';
    end if;

    v_ratio := least(1, v_return_qty / v_source_qty);
    v_discount := round(v_source.discount_amount * v_ratio, 2);
    v_vat := round(coalesce(v_source.vat_amount,0) * v_ratio, 2);
    v_table_tax := round(coalesce(v_source.table_tax_amount,0) * v_ratio, 2);
    v_tax := v_vat + v_table_tax;

    v_line_id := public.erp_add_operational_document_line_v2(
      p_document_id, p_kind, v_item_id, v_quantity,
      v_source.unit_price, v_discount, v_tax, v_unit_id
    );

    if p_kind = 'sales' then
      update public.erp_sales_lines set
        source_line_id=v_source.id,
        tax_rate=v_source.tax_rate,
        tax_status=v_source.tax_status,
        vat_rate=v_source.vat_rate,
        table_tax_rate=v_source.table_tax_rate,
        vat_amount=v_vat,
        table_tax_amount=v_table_tax,
        tax_amount=v_tax,
        discount_amount=v_discount,
        line_total=round(quantity*unit_price,2)-v_discount+v_tax,
        base_quantity=v_return_qty
      where id=v_line_id;
    else
      update public.erp_purchase_lines set
        source_line_id=v_source.id,
        tax_status=v_source.tax_status,
        vat_rate=v_source.vat_rate,
        table_tax_rate=v_source.table_tax_rate,
        vat_amount=v_vat,
        table_tax_amount=v_table_tax,
        tax_amount=v_tax,
        discount_amount=v_discount,
        line_total=round(quantity*unit_price,2)-v_discount+v_tax,
        base_quantity=v_return_qty
      where id=v_line_id;
    end if;
    v_count := v_count + 1;
  end loop;

  return v_count;
end;
$function$;

revoke all on function public.erp_add_return_document_lines_v1(uuid,text,uuid,jsonb) from public;
grant execute on function public.erp_add_return_document_lines_v1(uuid,text,uuid,jsonb) to authenticated;
