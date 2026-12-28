-- Supplier incentive withholding certificates and receivable accounting.
-- Adds only new fields to the dedicated incentive settlement table and a dedicated
-- receivable account; existing accounting tables/functions are used without alteration.

alter table public.erp_supplier_incentive_cash_settlements
  add column if not exists withholding_amount numeric(18,2) not null default 0,
  add column if not exists withholding_certificate_number text,
  add column if not exists withholding_certificate_date date,
  add column if not exists withholding_account_id uuid,
  add column if not exists withholding_journal_entry_id uuid;

do $$
begin
  if not exists (select 1 from pg_constraint where conrelid='public.erp_supplier_incentive_cash_settlements'::regclass and conname='erp_supplier_incentive_cash_settlements_withholding_amount_ck') then
    alter table public.erp_supplier_incentive_cash_settlements
      add constraint erp_supplier_incentive_cash_settlements_withholding_amount_ck
      check (withholding_amount >= 0);
  end if;
  if not exists (select 1 from pg_constraint where conrelid='public.erp_supplier_incentive_cash_settlements'::regclass and conname='erp_supplier_incentive_cash_settlements_withholding_certificate_ck') then
    alter table public.erp_supplier_incentive_cash_settlements
      add constraint erp_supplier_incentive_cash_settlements_withholding_certificate_ck
      check (
        (withholding_amount = 0 and withholding_certificate_number is null and withholding_certificate_date is null and withholding_account_id is null)
        or
        (withholding_amount > 0 and nullif(btrim(withholding_certificate_number),'') is not null and withholding_certificate_date is not null and withholding_account_id is not null)
      );
  end if;
  if not exists (select 1 from pg_constraint where conrelid='public.erp_supplier_incentive_cash_settlements'::regclass and conname='erp_supplier_incentive_cash_settlements_withholding_account_fk') then
    alter table public.erp_supplier_incentive_cash_settlements
      add constraint erp_supplier_incentive_cash_settlements_withholding_account_fk
      foreign key (withholding_account_id) references public.erp_accounts(id) on delete restrict;
  end if;
  if not exists (select 1 from pg_constraint where conrelid='public.erp_supplier_incentive_cash_settlements'::regclass and conname='erp_supplier_incentive_cash_settlements_withholding_journal_fk') then
    alter table public.erp_supplier_incentive_cash_settlements
      add constraint erp_supplier_incentive_cash_settlements_withholding_journal_fk
      foreign key (withholding_journal_entry_id) references public.erp_journal_entries(id) on delete restrict;
  end if;
end $$;

comment on column public.erp_supplier_incentive_cash_settlements.amount is
  'Net cash received from supplier; withholding is recorded separately.';
comment on column public.erp_supplier_incentive_cash_settlements.withholding_amount is
  'Tax withheld by supplier and evidenced by a withholding certificate; never inferred from a rate.';
comment on column public.erp_supplier_incentive_cash_settlements.withholding_account_id is
  'Company tax receivable asset account, not the tax payable liability account.';
comment on column public.erp_supplier_incentive_cash_settlements.withholding_journal_entry_id is
  'Posted journal entry recording withholding receivable against supplier balance.';

-- Dedicated debit-balance tax receivable account, separate from liability 21302.
do $$
declare
  v_company record;
  v_parent_id uuid;
  v_existing public.erp_accounts%rowtype;
begin
  for v_company in
    select distinct company_id from public.erp_accounts where account_code='115'
  loop
    select id into v_parent_id
    from public.erp_accounts
    where company_id=v_company.company_id and account_code='115' and account_type='asset';
    if v_parent_id is null then
      raise exception 'تعذر العثور على مجموعة الضرائب المدينة لإنشاء حساب ضريبة الخصم المستحقة';
    end if;
    select * into v_existing
    from public.erp_accounts
    where company_id=v_company.company_id and account_code='11502';
    if found then
      if v_existing.account_name <> 'ضرائب خصم وتحصيل مستقطعة لحساب الشركة'
         or v_existing.account_type <> 'asset'
         or v_existing.normal_balance <> 'debit'
         or v_existing.parent_id <> v_parent_id
         or not v_existing.is_postable then
        raise exception 'الحساب 11502 موجود بإعداد مختلف؛ أوقف الترحيل للمراجعة اليدوية';
      end if;
    else
      insert into public.erp_accounts(company_id,parent_id,account_code,account_name,account_type,normal_balance,is_postable,is_active)
      values(v_company.company_id,v_parent_id,'11502','ضرائب خصم وتحصيل مستقطعة لحساب الشركة','asset','debit',true,true);
    end if;
  end loop;
end $$;

create or replace function public.erp_supplier_incentive_create_cash_settlement(
  p_accrual_id uuid,
  p_cashbox_id uuid,
  p_amount numeric,
  p_movement_date date,
  p_idempotency_key text,
  p_description text,
  p_withholding_amount numeric,
  p_withholding_certificate_number text,
  p_withholding_certificate_date date,
  p_withholding_account_id uuid
)
returns uuid
language plpgsql
security definer
set search_path to ''
set row_security to 'off'
as $function$
declare
  v_accrual public.erp_supplier_incentive_accruals%rowtype;
  v_cashbox public.erp_cashboxes%rowtype;
  v_supplier_name text;
  v_payable_account_id uuid;
  v_movement_id uuid;
  v_voucher_id uuid;
  v_existing uuid;
  v_withholding_amount numeric(18,2);
begin
  if auth.uid() is null then raise exception 'يجب تسجيل الدخول' using errcode='42501'; end if;
  select * into v_accrual from public.erp_supplier_incentive_accruals where id=p_accrual_id for update;
  if not found then raise exception 'الاستحقاق غير موجود'; end if;
  if not public.erp_user_has_company_role(v_accrual.company_id,array['owner','admin','manager','accountant']::text[]) then
    raise exception 'ليست لديك صلاحية تسجيل تحصيل حافز المورد' using errcode='42501';
  end if;
  if v_accrual.status not in ('confirmed','partially_settled') then raise exception 'يجب اعتماد استحقاق المورد قبل التحصيل'; end if;
  v_withholding_amount := coalesce(p_withholding_amount,0);
  if p_amount is null or p_amount<=0 or v_withholding_amount<0
     or round(p_amount+v_withholding_amount,2)>v_accrual.accrued_amount-v_accrual.settled_amount then
    raise exception 'إجمالي التحصيل النقدي والضريبة المستقطعة أكبر من الرصيد المستحق أو غير صحيح';
  end if;
  if p_movement_date is null or p_movement_date>current_date then raise exception 'تاريخ القبض مطلوب ولا يجوز أن يكون في المستقبل'; end if;
  if nullif(btrim(p_idempotency_key),'') is null then raise exception 'مفتاح منع التكرار مطلوب'; end if;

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

  v_movement_id := public.erp_create_cash_movement(
    v_accrual.company_id,'receipt','supplier',v_accrual.supplier_id,v_supplier_name,
    case when v_cashbox.is_bank_account then 'bank' else 'cashbox' end,
    v_cashbox.id,v_cashbox.cashbox_name,p_amount,
    coalesce(nullif(btrim(p_description),''),'تحصيل حافز مستحق من المورد - '||coalesce(v_accrual.source_reference,'استحقاق مورد')),
    v_payable_account_id,p_movement_date
  );
  select cash_voucher_id into v_voucher_id from public.erp_cash_movements where id=v_movement_id and company_id=v_accrual.company_id;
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
$function$;

-- Backward-compatible entry point: legacy clients can still create a no-withholding receipt.
create or replace function public.erp_supplier_incentive_create_cash_settlement(
  p_accrual_id uuid,
  p_cashbox_id uuid,
  p_amount numeric,
  p_movement_date date default current_date,
  p_idempotency_key text default null,
  p_description text default null
)
returns uuid
language plpgsql
security definer
set search_path to ''
set row_security to 'off'
as $function$
begin
  return public.erp_supplier_incentive_create_cash_settlement(
    p_accrual_id,p_cashbox_id,p_amount,p_movement_date,p_idempotency_key,p_description,
    0,null,null,null
  );
end;
$function$;

create or replace function public.erp_supplier_incentive_apply_posted_cash_settlement()
returns trigger
language plpgsql
security definer
set search_path to ''
set row_security to 'off'
as $function$
declare
  v_request public.erp_supplier_incentive_cash_settlements%rowtype;
  v_allocation_id uuid;
  v_withholding_entry_id uuid;
  v_payable_account_id uuid;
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
  if new.amount<>v_request.amount then raise exception 'قيمة سند القبض لا تطابق صافي المبلغ النقدي المطلوب تحصيله'; end if;
  if v_request.status='settled' then raise exception 'تم تخصيص سند القبض لهذا الاستحقاق من قبل'; end if;

  if v_request.withholding_amount>0 then
    if nullif(btrim(v_request.withholding_certificate_number),'') is null or v_request.withholding_certificate_date is null
       or v_request.withholding_account_id is null then
      raise exception 'لا يمكن اعتماد الخصم دون شهادة وحساب ضريبة مستحقة';
    end if;
    if not exists(
      select 1 from public.erp_accounts a
      where a.id=v_request.withholding_account_id and a.company_id=new.company_id
        and a.account_type='asset' and a.normal_balance='debit' and a.is_active and a.is_postable
    ) then raise exception 'حساب الضريبة المستقطعة لم يعد صالحًا للترحيل'; end if;

    select m.accounts_payable_account_id into v_payable_account_id
    from public.erp_operational_account_mappings m
    join public.erp_accounts a on a.id=m.accounts_payable_account_id and a.company_id=m.company_id and a.is_active and a.is_postable
    where m.company_id=new.company_id;
    if v_payable_account_id is null then raise exception 'حساب الموردين غير مضبوط عند إثبات الضريبة المستقطعة'; end if;

    select id into v_withholding_entry_id
    from public.erp_journal_entries
    where company_id=new.company_id and source_type='supplier_incentive_wht'
      and source_id=v_request.id and status='posted'
    order by created_at desc limit 1;

    if v_withholding_entry_id is null then
      insert into public.erp_journal_entries(
        company_id,branch_id,fiscal_period_id,entry_date,description,source_type,source_id,status,created_by
      ) values (
        new.company_id,new.branch_id,
        (select fp.id from public.erp_fiscal_periods fp where fp.company_id=new.company_id and new.voucher_date between fp.starts_on and fp.ends_on order by fp.starts_on desc limit 1),
        new.voucher_date,
        'إثبات ضريبة خصم وتحصيل مستقطعة من حافز المورد - شهادة '||v_request.withholding_certificate_number,
        'supplier_incentive_wht',v_request.id,'draft',auth.uid()
      ) returning id into v_withholding_entry_id;

      insert into public.erp_journal_lines(entry_id,account_id,description,debit,credit,party_id,branch_id)
      values
        (v_withholding_entry_id,v_request.withholding_account_id,'ضريبة خصم وتحصيل مستحقة بشهادة رقم '||v_request.withholding_certificate_number,v_request.withholding_amount,0,new.party_id,new.branch_id),
        (v_withholding_entry_id,v_payable_account_id,'استكمال تسوية حافز المورد بالضريبة المستقطعة - شهادة '||v_request.withholding_certificate_number,0,v_request.withholding_amount,new.party_id,new.branch_id);
      perform public.erp_post_journal_entry(v_withholding_entry_id);
    end if;

    update public.erp_supplier_incentive_cash_settlements
      set withholding_journal_entry_id=v_withholding_entry_id
      where id=v_request.id;
  end if;

  v_allocation_id := public.erp_supplier_incentive_allocate_settlement(
    v_request.accrual_id,v_request.amount+v_request.withholding_amount,'cash-voucher:'||new.id::text,null
  );
  update public.erp_supplier_incentive_cash_settlements
    set status='settled',allocation_id=v_allocation_id,settled_at=now()
    where id=v_request.id;
  return new;
end;
$function$;

revoke all on function public.erp_supplier_incentive_create_cash_settlement(uuid,uuid,numeric,date,text,text,numeric,text,date,uuid) from public,anon;
grant execute on function public.erp_supplier_incentive_create_cash_settlement(uuid,uuid,numeric,date,text,text,numeric,text,date,uuid) to authenticated;
revoke all on function public.erp_supplier_incentive_create_cash_settlement(uuid,uuid,numeric,date,text,text) from public,anon;
grant execute on function public.erp_supplier_incentive_create_cash_settlement(uuid,uuid,numeric,date,text,text) to authenticated;
revoke all on function public.erp_supplier_incentive_apply_posted_cash_settlement() from public,anon,authenticated;
