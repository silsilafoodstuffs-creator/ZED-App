-- Expose a uniquely named withholding-aware RPC and retain the six-argument legacy wrapper.
CREATE OR REPLACE FUNCTION public.erp_supplier_incentive_create_cash_settlement_with_withholding(p_accrual_id uuid, p_cashbox_id uuid, p_amount numeric, p_movement_date date, p_idempotency_key text, p_description text, p_withholding_amount numeric, p_withholding_certificate_number text, p_withholding_certificate_date date, p_withholding_account_id uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
 SET row_security TO 'off'
AS $function$
declare
  v_accrual public.erp_supplier_incentive_accruals%rowtype;
  v_cashbox public.erp_cashboxes%rowtype;
  v_supplier_name text;
  v_payable_account_id uuid;
  v_movement_id uuid;
  v_voucher_id uuid;
  v_existing_settlement public.erp_supplier_incentive_cash_settlements%rowtype;
  v_existing_voucher public.erp_cash_vouchers%rowtype;
  v_withholding_amount numeric(18,2);
begin
  if auth.uid() is null then raise exception 'يجب تسجيل الدخول' using errcode='42501'; end if;
  select * into v_accrual from public.erp_supplier_incentive_accruals where id=p_accrual_id for update;
  if not found then raise exception 'الاستحقاق غير موجود'; end if;
  if not public.erp_user_has_company_role(v_accrual.company_id,array['owner','admin','manager','accountant']::text[]) then
    raise exception 'ليست لديك صلاحية تسجيل تحصيل حافز المورد' using errcode='42501';
  end if;

  v_withholding_amount := coalesce(p_withholding_amount,0);
  if p_amount is null or p_amount<=0 or v_withholding_amount<0 then
    raise exception 'قيمة التحصيل النقدي أو الضريبة المستقطعة غير صحيحة';
  end if;
  if nullif(btrim(p_idempotency_key),'') is null then
    raise exception 'مفتاح منع التكرار مطلوب';
  end if;

  -- Resolve an existing key before checking the current accrual balance/status:
  -- a legitimate retry after posting must return the original voucher.
  select * into v_existing_settlement
  from public.erp_supplier_incentive_cash_settlements
  where company_id=v_accrual.company_id and idempotency_key=p_idempotency_key;
  if found then
    select * into v_existing_voucher
    from public.erp_cash_vouchers
    where id=v_existing_settlement.cash_voucher_id
      and company_id=v_accrual.company_id;
    if not found then
      raise exception 'مفتاح منع التكرار مرتبط بسند قبض غير موجود؛ يلزم فحص الربط المحاسبي';
    end if;

    if v_existing_settlement.accrual_id is distinct from p_accrual_id
       or v_existing_settlement.amount is distinct from p_amount
       or v_existing_settlement.withholding_amount is distinct from v_withholding_amount
       or v_existing_settlement.withholding_certificate_number is distinct from nullif(btrim(p_withholding_certificate_number),'')
       or v_existing_settlement.withholding_certificate_date is distinct from p_withholding_certificate_date
       or v_existing_settlement.withholding_account_id is distinct from p_withholding_account_id
       or v_existing_voucher.voucher_date is distinct from p_movement_date
       or v_existing_voucher.amount is distinct from p_amount
       or v_existing_voucher.voucher_type is distinct from 'receipt'
       or v_existing_voucher.party_id is distinct from v_accrual.supplier_id
       or coalesce(v_existing_voucher.source_cashbox_id,v_existing_voucher.destination_cashbox_id) is distinct from p_cashbox_id then
      raise exception 'مفتاح منع التكرار مستخدم لطلب مختلف؛ استخدم مفتاحًا جديدًا';
    end if;
    return v_existing_voucher.id;
  end if;

  if v_accrual.status not in ('confirmed','partially_settled') then
    raise exception 'يجب اعتماد استحقاق المورد قبل التحصيل';
  end if;
  if round(p_amount+v_withholding_amount,2)>v_accrual.accrued_amount-v_accrual.settled_amount then
    raise exception 'إجمالي التحصيل النقدي والضريبة المستقطعة أكبر من الرصيد المستحق أو غير صحيح';
  end if;
  if p_movement_date is null or p_movement_date>current_date then
    raise exception 'تاريخ القبض مطلوب ولا يجوز أن يكون في المستقبل';
  end if;

  if v_withholding_amount=0 then
    if p_withholding_certificate_number is not null or p_withholding_certificate_date is not null or p_withholding_account_id is not null then
      raise exception 'لا تدخل بيانات شهادة أو حساب ضريبة إذا لم يوجد مبلغ خصم';
    end if;
  else
    if nullif(btrim(p_withholding_certificate_number),'') is null or p_withholding_certificate_date is null
       or p_withholding_certificate_date>current_date or p_withholding_account_id is null then
      raise exception 'مبلغ الخصم يتطلب رقم شهادة وتاريخها وحساب ضريبة مستحقة';
    end if;
    if not exists(
      select 1 from public.erp_accounts a
      where a.id=p_withholding_account_id and a.company_id=v_accrual.company_id
        and a.account_type='asset' and a.normal_balance='debit' and a.is_active and a.is_postable
    ) then
      raise exception 'حساب الضريبة المستقطعة يجب أن يكون أصلًا مدينًا نشطًا وقابلًا للترحيل تابعًا للشركة';
    end if;
  end if;

  select party_name into v_supplier_name from public.erp_parties
    where id=v_accrual.supplier_id and company_id=v_accrual.company_id and can_be_supplier and is_active;
  if v_supplier_name is null then raise exception 'المورد غير نشط أو لا يتبع المنشأة'; end if;
  select * into v_cashbox from public.erp_cashboxes
    where id=p_cashbox_id and company_id=v_accrual.company_id and is_active;
  if not found or v_cashbox.branch_id is null or v_cashbox.account_id is null then
    raise exception 'اختر خزينة أو بنكًا نشطًا مرتبطًا بفرع وحساب صالح';
  end if;
  if not public.erp_user_can_access_branch_scope(v_accrual.company_id,v_cashbox.branch_id) then
    raise exception 'ليس لديك تصريح على فرع الخزينة أو البنك' using errcode='42501';
  end if;

  select m.accounts_payable_account_id into v_payable_account_id
  from public.erp_operational_account_mappings m
  join public.erp_accounts a on a.id=m.accounts_payable_account_id and a.company_id=m.company_id and a.is_active and a.is_postable
  where m.company_id=v_accrual.company_id;
  if v_payable_account_id is null then
    raise exception 'حساب الموردين غير مضبوط أو غير قابل للترحيل في إعدادات الحسابات التشغيلية';
  end if;

  v_movement_id := public.erp_create_cash_movement(
    v_accrual.company_id,'receipt','supplier',v_accrual.supplier_id,v_supplier_name,
    case when v_cashbox.is_bank_account then 'bank' else 'cashbox' end,
    v_cashbox.id,v_cashbox.cashbox_name,p_amount,
    coalesce(nullif(btrim(p_description),''),'تحصيل حافز مستحق من المورد - '||coalesce(v_accrual.source_reference,'استحقاق مورد')),
    v_payable_account_id,p_movement_date
  );
  select cash_voucher_id into v_voucher_id
  from public.erp_cash_movements where id=v_movement_id and company_id=v_accrual.company_id;
  if v_voucher_id is null then raise exception 'تعذر إنشاء سند القبض المرتبط بحركة الخزينة'; end if;

  insert into public.erp_supplier_incentive_cash_settlements(
    company_id,accrual_id,cash_movement_id,cash_voucher_id,amount,idempotency_key,
    withholding_amount,withholding_certificate_number,withholding_certificate_date,withholding_account_id,created_by
  ) values (
    v_accrual.company_id,v_accrual.id,v_movement_id,v_voucher_id,p_amount,p_idempotency_key,
    v_withholding_amount,nullif(btrim(p_withholding_certificate_number),''),p_withholding_certificate_date,p_withholding_account_id,auth.uid()
  );
  return v_voucher_id;
end;
$function$
;
revoke all on function public.erp_supplier_incentive_create_cash_settlement(uuid,uuid,numeric,date,text,text,numeric,text,date,uuid) from public,anon,authenticated;
revoke all on function public.erp_supplier_incentive_create_cash_settlement_with_withholding(uuid,uuid,numeric,date,text,text,numeric,text,date,uuid) from public,anon;
grant execute on function public.erp_supplier_incentive_create_cash_settlement_with_withholding(uuid,uuid,numeric,date,text,text,numeric,text,date,uuid) to authenticated;
