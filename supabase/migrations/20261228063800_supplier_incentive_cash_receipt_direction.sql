-- Correct supplier incentive cash settlement direction: supplier pays the company.
-- Keep the existing settlement ledger and voucher workflow; create a supplier receipt, not a supplier payment.
create or replace function public.erp_supplier_incentive_create_cash_settlement(
  p_accrual_id uuid,p_cashbox_id uuid,p_amount numeric,
  p_movement_date date default current_date,p_idempotency_key text default null,p_description text default null
) returns uuid
language plpgsql security definer set search_path = '' set row_security = 'off'
as $function$
declare
  v_accrual public.erp_supplier_incentive_accruals%rowtype;
  v_cashbox public.erp_cashboxes%rowtype;
  v_supplier_name text;
  v_payable_account_id uuid;
  v_movement_id uuid;
  v_voucher_id uuid;
  v_existing uuid;
begin
  if auth.uid() is null then raise exception 'يجب تسجيل الدخول' using errcode='42501'; end if;
  select * into v_accrual from public.erp_supplier_incentive_accruals where id=p_accrual_id for update;
  if not found then raise exception 'الاستحقاق غير موجود'; end if;
  if not public.erp_user_has_company_role(v_accrual.company_id,array['owner','admin','manager','accountant']::text[]) then
    raise exception 'ليست لديك صلاحية تسجيل تحصيل حافز المورد' using errcode='42501';
  end if;
  if v_accrual.status not in ('confirmed','partially_settled') then raise exception 'يجب اعتماد استحقاق المورد قبل التحصيل'; end if;
  if p_amount is null or p_amount<=0 or p_amount>v_accrual.accrued_amount-v_accrual.settled_amount then raise exception 'قيمة التحصيل أكبر من الرصيد المستحق أو غير صحيحة'; end if;
  if p_movement_date is null or p_movement_date>current_date then raise exception 'تاريخ القبض مطلوب ولا يجوز أن يكون في المستقبل'; end if;
  if nullif(btrim(p_idempotency_key),'') is null then raise exception 'مفتاح منع التكرار مطلوب'; end if;
  select cash_voucher_id into v_existing from public.erp_supplier_incentive_cash_settlements
    where company_id=v_accrual.company_id and idempotency_key=p_idempotency_key;
  if v_existing is not null then return v_existing; end if;
  select party_name into v_supplier_name from public.erp_parties
    where id=v_accrual.supplier_id and company_id=v_accrual.company_id and can_be_supplier and is_active;
  if v_supplier_name is null then raise exception 'المورد غير نشط أو لا يتبع المنشأة'; end if;
  select * into v_cashbox from public.erp_cashboxes
    where id=p_cashbox_id and company_id=v_accrual.company_id and is_active;
  if not found or v_cashbox.branch_id is null or v_cashbox.account_id is null then raise exception 'اختر خزينة أو بنكًا نشطًا مرتبطًا بفرع وحساب صالح'; end if;
  if not public.erp_user_can_access_branch_scope(v_accrual.company_id,v_cashbox.branch_id) then raise exception 'ليس لديك تصريح على فرع الخزينة أو البنك' using errcode='42501'; end if;
  select m.accounts_payable_account_id into v_payable_account_id
  from public.erp_operational_account_mappings m
  join public.erp_accounts a on a.id=m.accounts_payable_account_id and a.company_id=m.company_id and a.is_active and a.is_postable
  where m.company_id=v_accrual.company_id;
  if v_payable_account_id is null then raise exception 'حساب الموردين غير مضبوط أو غير قابل للترحيل في إعدادات الحسابات التشغيلية'; end if;
  -- Receipt: debit cash/bank and credit the supplier subledger, offsetting the debit created by the earned rebate.
  v_movement_id := public.erp_create_cash_movement(
    v_accrual.company_id,'receipt','supplier',v_accrual.supplier_id,v_supplier_name,
    case when v_cashbox.is_bank_account then 'bank' else 'cashbox' end,
    v_cashbox.id,v_cashbox.cashbox_name,p_amount,
    coalesce(nullif(btrim(p_description),''),'تحصيل حافز مستحق من المورد - '||coalesce(v_accrual.source_reference,'استحقاق مورد')),
    v_payable_account_id,p_movement_date
  );
  select cash_voucher_id into v_voucher_id from public.erp_cash_movements where id=v_movement_id and company_id=v_accrual.company_id;
  if v_voucher_id is null then raise exception 'تعذر إنشاء سند القبض المرتبط بحركة الخزينة'; end if;
  insert into public.erp_supplier_incentive_cash_settlements(company_id,accrual_id,cash_movement_id,cash_voucher_id,amount,idempotency_key,created_by)
  values(v_accrual.company_id,v_accrual.id,v_movement_id,v_voucher_id,p_amount,p_idempotency_key,auth.uid());
  return v_voucher_id;
end;
$function$;
revoke all on function public.erp_supplier_incentive_create_cash_settlement(uuid,uuid,numeric,date,text,text) from public,anon;
grant execute on function public.erp_supplier_incentive_create_cash_settlement(uuid,uuid,numeric,date,text,text) to authenticated;

create or replace function public.erp_supplier_incentive_apply_posted_cash_settlement()
returns trigger language plpgsql security definer set search_path = '' set row_security = 'off'
as $function$
declare v_request public.erp_supplier_incentive_cash_settlements%rowtype; v_allocation_id uuid;
begin
  if new.status is distinct from 'posted' or old.status='posted' then return new; end if;
  select * into v_request from public.erp_supplier_incentive_cash_settlements where cash_voucher_id=new.id for update;
  if not found then return new; end if;
  if new.voucher_type<>'receipt' or new.party_id is null or new.journal_entry_id is null then
    raise exception 'تحصيل حافز المورد يتطلب سند قبض من المورد مرحّلًا بقيد محاسبي';
  end if;
  if not exists(select 1 from public.erp_supplier_incentive_accruals a where a.id=v_request.accrual_id and a.company_id=new.company_id and a.supplier_id=new.party_id) then
    raise exception 'المورد في سند القبض لا يطابق مورد الاستحقاق';
  end if;
  if new.amount<>v_request.amount then raise exception 'قيمة سند القبض لا تطابق قيمة تحصيل الحافز'; end if;
  if v_request.status='settled' then raise exception 'تم تخصيص سند القبض لهذا الاستحقاق من قبل'; end if;
  v_allocation_id := public.erp_supplier_incentive_allocate_settlement(v_request.accrual_id,v_request.amount,'cash-voucher:'||new.id::text,null);
  update public.erp_supplier_incentive_cash_settlements set status='settled',allocation_id=v_allocation_id,settled_at=now() where id=v_request.id;
  return new;
end;
$function$;
revoke all on function public.erp_supplier_incentive_apply_posted_cash_settlement() from public,anon,authenticated;
