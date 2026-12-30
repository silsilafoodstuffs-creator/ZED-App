-- Enforce line-level source linkage for every committed return line, including writes
-- that do not use the dedicated return RPC. Deferred checks see the final row state
-- so the RPC may insert then attach the source-line snapshot within one transaction.
create or replace function public.erp_guard_sales_return_source_line()
returns trigger
language plpgsql
security definer
set search_path = ''
set row_security = 'off'
as $function$
declare
  v_line public.erp_sales_lines%rowtype;
  v_doc public.erp_sales_documents%rowtype;
  v_source public.erp_sales_lines%rowtype;
  v_source_doc public.erp_sales_documents%rowtype;
  v_returned numeric(18,6);
  v_source_qty numeric(18,6);
begin
  select * into v_line from public.erp_sales_lines where id=NEW.id;
  if not found then return null; end if;
  select * into v_doc from public.erp_sales_documents where id=v_line.document_id;
  if not found then raise exception 'مستند سطر المرتجع غير موجود.'; end if;

  if v_doc.document_type <> 'return' then
    if v_line.source_line_id is not null then raise exception 'لا يجوز ربط سطر بيع عادي بسطر مصدر مرتجع.'; end if;
    return null;
  end if;
  if v_line.source_line_id is null then
    raise exception 'كل سطر مرتجع مبيعات يجب ربطه بسطر الفاتورة/التسليم الأصلي.';
  end if;

  select * into v_source from public.erp_sales_lines where id=v_line.source_line_id for update;
  if not found then raise exception 'سطر البيع الأصلي المرتبط غير موجود.'; end if;
  select * into v_source_doc from public.erp_sales_documents where id=v_source.document_id;
  if not found or v_source_doc.status <> 'posted'
     or v_source_doc.document_type not in ('delivery','invoice')
     or v_source_doc.company_id <> v_doc.company_id
     or v_source_doc.customer_id <> v_doc.customer_id
     or not (coalesce(v_doc.source_document_ids,'{}'::uuid[]) @> array[v_source_doc.id])
     or v_source.item_id <> v_line.item_id
     or v_source.unit_id is distinct from v_line.unit_id then
    raise exception 'سطر مصدر مرتجع المبيعات لا يطابق المستند أو العميل أو الصنف أو الوحدة.';
  end if;

  v_source_qty := coalesce(v_source.base_quantity,v_source.quantity*v_source.conversion_factor);
  select coalesce(sum(coalesce(r.base_quantity,r.quantity*r.conversion_factor)),0)
    into v_returned
  from public.erp_sales_lines r
  join public.erp_sales_documents rd on rd.id=r.document_id
  where r.source_line_id=v_source.id and rd.status <> 'cancelled';
  if v_returned > v_source_qty + 0.000001 then
    raise exception 'إجمالي المرتجعات يتجاوز كمية سطر البيع الأصلي.';
  end if;
  return null;
end;
$function$;

create or replace function public.erp_guard_purchase_return_source_line()
returns trigger
language plpgsql
security definer
set search_path = ''
set row_security = 'off'
as $function$
declare
  v_line public.erp_purchase_lines%rowtype;
  v_doc public.erp_purchase_documents%rowtype;
  v_source public.erp_purchase_lines%rowtype;
  v_source_doc public.erp_purchase_documents%rowtype;
  v_returned numeric(18,6);
  v_source_qty numeric(18,6);
begin
  select * into v_line from public.erp_purchase_lines where id=NEW.id;
  if not found then return null; end if;
  select * into v_doc from public.erp_purchase_documents where id=v_line.document_id;
  if not found then raise exception 'مستند سطر مرتجع المشتريات غير موجود.'; end if;

  if v_doc.document_type <> 'return' then
    if v_line.source_line_id is not null then raise exception 'لا يجوز ربط سطر شراء عادي بسطر مصدر مرتجع.'; end if;
    return null;
  end if;
  if v_line.source_line_id is null then
    raise exception 'كل سطر مرتجع مشتريات يجب ربطه بسطر الاستلام/الفاتورة الأصلي.';
  end if;

  select * into v_source from public.erp_purchase_lines where id=v_line.source_line_id for update;
  if not found then raise exception 'سطر الشراء الأصلي المرتبط غير موجود.'; end if;
  select * into v_source_doc from public.erp_purchase_documents where id=v_source.document_id;
  if not found or v_source_doc.status <> 'posted'
     or v_source_doc.document_type not in ('receipt','invoice')
     or v_source_doc.company_id <> v_doc.company_id
     or v_source_doc.supplier_id <> v_doc.supplier_id
     or not (coalesce(v_doc.source_document_ids,'{}'::uuid[]) @> array[v_source_doc.id])
     or v_source.item_id <> v_line.item_id
     or v_source.unit_id is distinct from v_line.unit_id then
    raise exception 'سطر مصدر مرتجع المشتريات لا يطابق المستند أو المورد أو الصنف أو الوحدة.';
  end if;

  v_source_qty := coalesce(v_source.base_quantity,v_source.quantity*v_source.conversion_factor);
  select coalesce(sum(coalesce(r.base_quantity,r.quantity*r.conversion_factor)),0)
    into v_returned
  from public.erp_purchase_lines r
  join public.erp_purchase_documents rd on rd.id=r.document_id
  where r.source_line_id=v_source.id and rd.status <> 'cancelled';
  if v_returned > v_source_qty + 0.000001 then
    raise exception 'إجمالي مرتجعات المشتريات يتجاوز كمية سطر المصدر الأصلي.';
  end if;
  return null;
end;
$function$;

drop trigger if exists trg_erp_guard_sales_return_source_line on public.erp_sales_lines;
create constraint trigger trg_erp_guard_sales_return_source_line
after insert or update on public.erp_sales_lines
deferrable initially deferred
for each row execute function public.erp_guard_sales_return_source_line();

drop trigger if exists trg_erp_guard_purchase_return_source_line on public.erp_purchase_lines;
create constraint trigger trg_erp_guard_purchase_return_source_line
after insert or update on public.erp_purchase_lines
deferrable initially deferred
for each row execute function public.erp_guard_purchase_return_source_line();
