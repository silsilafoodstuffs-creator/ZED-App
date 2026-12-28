-- Cumulative period tiers for deferred supplier incentives.
-- Only replaces the newly introduced incentive RPC and adds a guard on the new tier table.
create or replace function public.erp_supplier_incentive_accrue_purchase(p_document_id uuid)
returns integer
language plpgsql
security definer
set search_path=''
as $function$
declare
  v_doc public.erp_purchase_documents%rowtype;
  v_program record;
  v_base numeric(18,2);
  v_qty numeric(18,4);
  v_period_base numeric(18,2);
  v_period_qty numeric(18,4);
  v_previous_reward numeric(18,2);
  v_rate numeric(18,6);
  v_total_reward numeric(18,2);
  v_reward numeric(18,2);
  v_period_start date;
  v_period_end date;
  v_inserted integer := 0;
  v_rows integer;
begin
  if auth.uid() is null then raise exception 'يجب تسجيل الدخول' using errcode='42501'; end if;
  select * into v_doc from public.erp_purchase_documents where id=p_document_id;
  if not found then raise exception 'مستند المشتريات غير موجود'; end if;
  if not public.erp_user_has_company_role(v_doc.company_id,array['owner','admin','manager','accountant']::text[]) then
    raise exception 'ليست لديك صلاحية احتساب حوافز الموردين' using errcode='42501';
  end if;
  if v_doc.status <> 'posted' or v_doc.document_type not in ('receipt','invoice') then
    raise exception 'يتم احتساب الحوافز من مستند استلام أو فاتورة مشتريات مرحلة فقط';
  end if;

  for v_program in
    select p.* from public.erp_supplier_incentive_programs p
    where p.company_id=v_doc.company_id and p.status='active'
      and v_doc.document_date between p.starts_on and p.ends_on
      and p.reward_timing='deferred'
      and (
        not exists(select 1 from public.erp_supplier_incentive_scopes s where s.program_id=p.id and s.company_id=p.company_id)
        or exists(
          select 1 from public.erp_purchase_lines l
          join public.erp_items i on i.id=l.item_id
          left join public.erp_item_categories c on c.id=i.category_id
          where l.document_id=v_doc.id
            and exists(select 1 from public.erp_supplier_incentive_scopes s
              where s.program_id=p.id and s.company_id=p.company_id
                and (s.supplier_id=v_doc.supplier_id or s.item_id=l.item_id
                  or s.category_id=i.category_id or s.activity_code=c.activity_code))
        )
      )
  loop
    select coalesce(sum(greatest(round(l.quantity*l.unit_price,2)-l.discount_amount,0)),0),
           coalesce(sum(l.quantity),0)
    into v_base,v_qty
    from public.erp_purchase_lines l
    join public.erp_items i on i.id=l.item_id
    left join public.erp_item_categories c on c.id=i.category_id
    where l.document_id=v_doc.id
      and (not exists(select 1 from public.erp_supplier_incentive_scopes s where s.program_id=v_program.id and s.company_id=v_doc.company_id)
        or exists(select 1 from public.erp_supplier_incentive_scopes s
          where s.program_id=v_program.id and s.company_id=v_doc.company_id
            and (s.supplier_id=v_doc.supplier_id or s.item_id=l.item_id
              or s.category_id=i.category_id or s.activity_code=c.activity_code)));
    if v_base<=0 and v_qty<=0 then continue; end if;

    v_period_start:=case v_program.period_kind
      when 'monthly' then date_trunc('month',v_doc.document_date)::date
      when 'quarterly' then date_trunc('quarter',v_doc.document_date)::date
      when 'annual' then date_trunc('year',v_doc.document_date)::date
      else v_doc.document_date end;
    v_period_end:=case v_program.period_kind
      when 'monthly' then (v_period_start+interval '1 month - 1 day')::date
      when 'quarterly' then (v_period_start+interval '3 months - 1 day')::date
      when 'annual' then (v_period_start+interval '1 year - 1 day')::date
      else v_doc.document_date end;

    perform pg_advisory_xact_lock(hashtextextended(v_program.id::text||':'||v_doc.supplier_id::text||':'||v_period_start::text,0));

    if v_program.period_kind='per_document' then
      v_period_base:=v_base; v_period_qty:=v_qty; v_previous_reward:=0;
    else
      select coalesce(sum(a.eligible_base),0),coalesce(sum(a.eligible_quantity),0),
             coalesce(sum(case when v_program.calculation_method='fixed_per_invoice' then 0 else a.accrued_amount end),0)
      into v_period_base,v_period_qty,v_previous_reward
      from public.erp_supplier_incentive_accruals a
      where a.company_id=v_doc.company_id and a.program_id=v_program.id
        and a.supplier_id=v_doc.supplier_id and a.period_start=v_period_start
        and a.source_kind='purchase_document' and a.source_document_id is distinct from v_doc.id
        and a.status<>'reversed';
      v_period_base:=v_period_base+v_base; v_period_qty:=v_period_qty+v_qty;
    end if;

    select coalesce((select x.reward_rate from public.erp_supplier_incentive_tiers x
      where x.program_id=v_program.id and x.company_id=v_doc.company_id
        and ((v_program.tier_basis='net_value' and v_period_base>=x.minimum_value and (x.maximum_value is null or v_period_base<x.maximum_value))
          or (v_program.tier_basis='quantity' and v_period_qty>=x.minimum_value and (x.maximum_value is null or v_period_qty<x.maximum_value)))
      order by x.minimum_value desc limit 1),v_program.default_rate) into v_rate;

    v_total_reward:=case v_program.calculation_method
      when 'percent_of_net' then round(v_period_base*v_rate/100,2)
      when 'amount_per_unit' then round(v_period_qty*v_rate,2)
      when 'fixed_per_invoice' then round(v_rate,2)
      else 0 end;
    if v_program.maximum_reward is not null then v_total_reward:=least(v_total_reward,v_program.maximum_reward); end if;
    if v_program.calculation_method='fixed_per_invoice' then v_reward:=v_total_reward;
    else v_reward:=greatest(v_total_reward-v_previous_reward,0); end if;
    if v_reward<=0 then continue; end if;

    insert into public.erp_supplier_incentive_accruals(
      company_id,program_id,supplier_id,source_kind,source_document_id,source_reference,idempotency_key,
      period_start,period_end,eligible_base,eligible_quantity,applied_rate,accrued_amount,status,notes
    ) values (
      v_doc.company_id,v_program.id,v_doc.supplier_id,'purchase_document',v_doc.id,v_doc.document_number,
      'purchase:'||v_program.id::text||':'||v_doc.id::text,
      v_period_start,v_period_end,v_base,v_qty,v_rate,v_reward,'estimated',
      case when v_program.period_kind='per_document'
        then 'احتساب من مستند مشتريات مرحّل؛ لا يشمل ضريبة القيمة المضافة'
        else 'احتساب تراكمي للفترة؛ المبلغ هو فرق الاستحقاق بعد خصم ما سبق تسجيله للفترة؛ لا يشمل ضريبة القيمة المضافة' end
    ) on conflict do nothing;
    get diagnostics v_rows=row_count; v_inserted:=v_inserted+v_rows;
  end loop;
  return v_inserted;
end;
$function$;

create or replace function public.erp_supplier_incentive_validate_tier()
returns trigger language plpgsql security invoker set search_path=''
as $function$
declare v_program_status text;
begin
  select status into v_program_status from public.erp_supplier_incentive_programs
  where id=new.program_id and company_id=new.company_id;
  if v_program_status is distinct from 'draft' then raise exception 'لا يمكن تعديل شرائح برنامج بعد اعتماده'; end if;
  if new.maximum_value is not null and new.maximum_value<=new.minimum_value then
    raise exception 'الحد الأعلى للشريحة يجب أن يكون أكبر من الحد الأدنى';
  end if;
  if exists(select 1 from public.erp_supplier_incentive_tiers t
    where t.program_id=new.program_id and t.company_id=new.company_id and t.id is distinct from new.id
      and t.minimum_value<coalesce(new.maximum_value,'Infinity'::numeric)
      and new.minimum_value<coalesce(t.maximum_value,'Infinity'::numeric)) then
    raise exception 'نطاق الشريحة يتداخل مع شريحة أخرى في البرنامج';
  end if;
  if exists(select 1 from public.erp_supplier_incentive_tiers t
    where t.program_id=new.program_id and t.company_id=new.company_id and t.id is distinct from new.id
      and ((t.minimum_value<new.minimum_value and t.reward_rate>new.reward_rate)
        or (t.minimum_value>new.minimum_value and t.reward_rate<new.reward_rate))) then
    raise exception 'يجب ألا تنخفض قيمة الحافز عند الانتقال إلى شريحة أعلى';
  end if;
  return new;
end;
$function$;
create trigger erp_supplier_incentive_tier_validate
before insert or update on public.erp_supplier_incentive_tiers
for each row execute function public.erp_supplier_incentive_validate_tier();
revoke all on function public.erp_supplier_incentive_validate_tier() from public,anon,authenticated;
