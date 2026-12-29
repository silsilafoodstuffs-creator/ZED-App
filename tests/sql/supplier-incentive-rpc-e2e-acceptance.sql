\set ON_ERROR_STOP on
BEGIN;
CREATE ROLE anon;
CREATE ROLE authenticated;
CREATE SCHEMA auth;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$ SELECT 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'::uuid $$;

-- Minimal isolated schema for the actual supplier-incentive RPC bodies.
CREATE TABLE public.erp_accounts(id uuid PRIMARY KEY,company_id uuid NOT NULL,parent_id uuid,account_code text NOT NULL,account_name text NOT NULL,account_type text NOT NULL,normal_balance text NOT NULL,is_postable boolean NOT NULL,is_active boolean NOT NULL);
CREATE TABLE public.erp_fiscal_periods(id uuid PRIMARY KEY,company_id uuid NOT NULL,starts_on date NOT NULL,ends_on date NOT NULL);
CREATE TABLE public.erp_operational_account_mappings(company_id uuid PRIMARY KEY,accounts_payable_account_id uuid NOT NULL);
CREATE TABLE public.erp_journal_entries(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),company_id uuid NOT NULL,branch_id uuid,fiscal_period_id uuid,entry_date date NOT NULL,description text NOT NULL,source_type text,source_id uuid,status text NOT NULL,created_by uuid,created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE public.erp_journal_lines(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),entry_id uuid NOT NULL,account_id uuid NOT NULL,description text NOT NULL,debit numeric(18,2) NOT NULL DEFAULT 0,credit numeric(18,2) NOT NULL DEFAULT 0,party_id uuid,branch_id uuid);
CREATE TABLE public.erp_supplier_incentive_programs(id uuid PRIMARY KEY,company_id uuid NOT NULL,program_code text NOT NULL,program_name text NOT NULL,starts_on date NOT NULL,ends_on date NOT NULL,period_kind text NOT NULL,reward_timing text NOT NULL,calculation_method text NOT NULL,tier_basis text NOT NULL,default_rate numeric NOT NULL,maximum_reward numeric,tax_treatment text NOT NULL,status text NOT NULL,approved_by uuid,approved_at timestamptz,created_by uuid,notes text,created_at timestamptz NOT NULL DEFAULT now(),updated_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE public.erp_supplier_incentive_scopes(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),company_id uuid NOT NULL,program_id uuid NOT NULL,supplier_id uuid,item_id uuid,category_id uuid,activity_code text,created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE public.erp_supplier_incentive_tiers(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),company_id uuid NOT NULL,program_id uuid NOT NULL,minimum_value numeric NOT NULL DEFAULT 0,maximum_value numeric,reward_rate numeric NOT NULL,tier_label text,created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE public.erp_supplier_incentive_accruals(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),company_id uuid NOT NULL,program_id uuid NOT NULL,supplier_id uuid NOT NULL,source_kind text NOT NULL,source_document_id uuid,source_reference text,idempotency_key text NOT NULL UNIQUE,period_start date NOT NULL,period_end date NOT NULL,eligible_base numeric NOT NULL,eligible_quantity numeric NOT NULL,applied_rate numeric NOT NULL,accrued_amount numeric NOT NULL,settled_amount numeric NOT NULL DEFAULT 0,status text NOT NULL,estimated_at timestamptz NOT NULL DEFAULT now(),confirmed_by uuid,confirmed_at timestamptz,notes text,created_at timestamptz NOT NULL DEFAULT now(),updated_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE public.erp_supplier_incentive_approvals(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),company_id uuid NOT NULL,entity_kind text NOT NULL,entity_id uuid NOT NULL,action text NOT NULL,actor_user_id uuid,reason text,created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE public.erp_purchase_documents(id uuid PRIMARY KEY,company_id uuid NOT NULL,supplier_id uuid NOT NULL,document_number text NOT NULL,document_date date NOT NULL,document_type text NOT NULL,status text NOT NULL);
CREATE TABLE public.erp_purchase_lines(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),document_id uuid NOT NULL,item_id uuid NOT NULL,quantity numeric NOT NULL,unit_price numeric NOT NULL,discount_amount numeric NOT NULL DEFAULT 0);
CREATE TABLE public.erp_items(id uuid PRIMARY KEY,company_id uuid NOT NULL,category_id uuid);
CREATE TABLE public.erp_item_categories(id uuid PRIMARY KEY,company_id uuid NOT NULL,activity_code text);
CREATE TABLE public.erp_parties(id uuid PRIMARY KEY,company_id uuid NOT NULL,party_name text NOT NULL,can_be_supplier boolean NOT NULL,is_active boolean NOT NULL);
CREATE TABLE public.erp_cashboxes(id uuid PRIMARY KEY,company_id uuid NOT NULL,branch_id uuid,account_id uuid,cashbox_name text NOT NULL,is_bank_account boolean NOT NULL,is_active boolean NOT NULL);
CREATE TABLE public.erp_cash_movements(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),company_id uuid NOT NULL,movement_no bigint NOT NULL,movement_date date NOT NULL,movement_type text NOT NULL,from_type text NOT NULL,from_id uuid,from_name text NOT NULL,to_type text NOT NULL,to_id uuid,to_name text NOT NULL,amount numeric NOT NULL,description text NOT NULL,cash_voucher_id uuid,created_by uuid,counter_account_id uuid);
CREATE TABLE public.erp_cash_vouchers(id uuid PRIMARY KEY,company_id uuid NOT NULL,branch_id uuid,voucher_number text NOT NULL,voucher_date date NOT NULL,voucher_type text NOT NULL,source_cashbox_id uuid NOT NULL,destination_cashbox_id uuid,counter_account_id uuid,party_id uuid,amount numeric NOT NULL,description text NOT NULL,status text NOT NULL,journal_entry_id uuid,created_by uuid,posted_by uuid,posted_at timestamptz,created_at timestamptz NOT NULL DEFAULT now(),updated_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE public.erp_supplier_incentive_settlement_allocations(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),company_id uuid NOT NULL,accrual_id uuid NOT NULL,adjustment_document_id uuid,allocated_amount numeric NOT NULL,idempotency_key text NOT NULL UNIQUE,allocated_by uuid,allocated_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE public.erp_supplier_incentive_cash_settlements(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),company_id uuid NOT NULL,accrual_id uuid NOT NULL,cash_movement_id uuid,cash_voucher_id uuid NOT NULL,amount numeric NOT NULL,idempotency_key text NOT NULL,withholding_amount numeric NOT NULL DEFAULT 0,withholding_certificate_number text,withholding_certificate_date date,withholding_account_id uuid,withholding_journal_entry_id uuid,status text NOT NULL DEFAULT 'pending',allocation_id uuid,created_by uuid,settled_at timestamptz,UNIQUE(company_id,idempotency_key));

CREATE FUNCTION public.erp_user_has_company_role(uuid,text[]) RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT true $$;
CREATE FUNCTION public.erp_user_can_access_branch_scope(uuid,uuid) RETURNS boolean LANGUAGE sql STABLE AS $$ SELECT true $$;

-- Test double only for shared legacy ERP infrastructure; incentive RPCs below are
-- the exact production definitions fetched from Supabase.
CREATE OR REPLACE FUNCTION public.erp_post_journal_entry(p_entry_id uuid) RETURNS void LANGUAGE plpgsql AS $$
DECLARE d numeric; c numeric;
BEGIN SELECT coalesce(sum(debit),0),coalesce(sum(credit),0) INTO d,c FROM public.erp_journal_lines WHERE entry_id=p_entry_id;
IF d<=0 OR d<>c THEN RAISE EXCEPTION 'journal entry is not balanced'; END IF;
UPDATE public.erp_journal_entries SET status='posted' WHERE id=p_entry_id; END $$;

CREATE OR REPLACE FUNCTION public.erp_create_cash_movement(
 p_company_id uuid,p_movement_type text,p_party_type text,p_party_id uuid,p_party_name text,
 p_cashbox_type text,p_cashbox_id uuid,p_cashbox_name text,p_amount numeric,p_description text,
 p_counter_account_id uuid,p_movement_date date
) RETURNS uuid LANGUAGE plpgsql AS $$
DECLARE m uuid:=gen_random_uuid(); v uuid:=gen_random_uuid(); j uuid:=gen_random_uuid(); b uuid;
BEGIN
 SELECT branch_id INTO b FROM public.erp_cashboxes WHERE id=p_cashbox_id;
 INSERT INTO public.erp_journal_entries(id,company_id,branch_id,entry_date,description,status,created_by)
 VALUES(j,p_company_id,b,p_movement_date,'سند قبض اختبار معزول','posted',auth.uid());
 INSERT INTO public.erp_cash_vouchers(id,company_id,branch_id,voucher_number,voucher_date,voucher_type,source_cashbox_id,party_id,amount,description,status,journal_entry_id,created_by)
 VALUES(v,p_company_id,b,'QA-REC-001',p_movement_date,'receipt',p_cashbox_id,p_party_id,p_amount,p_description,'draft',j,auth.uid());
 INSERT INTO public.erp_cash_movements(id,company_id,movement_no,movement_date,movement_type,from_type,from_id,from_name,to_type,to_id,to_name,amount,description,cash_voucher_id,created_by,counter_account_id)
 VALUES(m,p_company_id,1,p_movement_date,'receipt',p_cashbox_type,p_cashbox_id,p_cashbox_name,p_party_type,p_party_id,p_party_name,p_amount,p_description,v,auth.uid(),p_counter_account_id);
 RETURN m;
END $$;

-- Exact production RPC: approve program.
CREATE OR REPLACE FUNCTION public.erp_supplier_incentive_approve_program(p_program_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
declare v_company_id uuid;
begin
 if auth.uid() is null then raise exception 'يجب تسجيل الدخول' using errcode='42501'; end if;
 select company_id into v_company_id from public.erp_supplier_incentive_programs where id=p_program_id for update;
 if v_company_id is null then raise exception 'برنامج الحوافز غير موجود'; end if;
 if not public.erp_user_has_company_role(v_company_id,array['owner','admin']::text[]) then raise exception 'اعتماد برامج الحوافز متاح للمالك أو مدير النظام فقط' using errcode='42501'; end if;
 update public.erp_supplier_incentive_programs set status='active',approved_by=auth.uid(),approved_at=now(),updated_at=now() where id=p_program_id and status='draft';
 if not found then raise exception 'يمكن اعتماد البرامج التي ما زالت في حالة مسودة فقط'; end if;
 insert into public.erp_supplier_incentive_approvals(company_id,entity_kind,entity_id,action,actor_user_id) values(v_company_id,'program',p_program_id,'approved',auth.uid());
end $$;

-- Exact production RPC: accrue from posted purchase document.
CREATE OR REPLACE FUNCTION public.erp_supplier_incentive_accrue_purchase(p_document_id uuid)
RETURNS integer LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
declare
 v_doc public.erp_purchase_documents%rowtype; v_program record;
 v_base numeric(18,2); v_qty numeric(18,4); v_period_base numeric(18,2); v_period_qty numeric(18,4);
 v_previous_reward numeric(18,2); v_rate numeric(18,6); v_total_reward numeric(18,2); v_reward numeric(18,2);
 v_period_start date; v_period_end date; v_inserted integer:=0; v_rows integer;
begin
 if auth.uid() is null then raise exception 'يجب تسجيل الدخول' using errcode='42501'; end if;
 select * into v_doc from public.erp_purchase_documents where id=p_document_id;
 if not found then raise exception 'مستند المشتريات غير موجود'; end if;
 if not public.erp_user_has_company_role(v_doc.company_id,array['owner','admin','manager','accountant']::text[]) then raise exception 'ليست لديك صلاحية احتساب حوافز الموردين' using errcode='42501'; end if;
 if v_doc.status<>'posted' or v_doc.document_type not in ('receipt','invoice') then raise exception 'يتم احتساب الحوافز من مستند استلام أو فاتورة مشتريات مرحلة فقط'; end if;
 for v_program in
  select p.* from public.erp_supplier_incentive_programs p
  where p.company_id=v_doc.company_id and p.status='active' and v_doc.document_date between p.starts_on and p.ends_on and p.reward_timing='deferred'
  and (not exists(select 1 from public.erp_supplier_incentive_scopes s where s.program_id=p.id and s.company_id=p.company_id)
   or exists(select 1 from public.erp_purchase_lines l join public.erp_items i on i.id=l.item_id left join public.erp_item_categories c on c.id=i.category_id
    where l.document_id=v_doc.id and exists(select 1 from public.erp_supplier_incentive_scopes s where s.program_id=p.id and s.company_id=p.company_id
     and (s.supplier_id=v_doc.supplier_id or s.item_id=l.item_id or s.category_id=i.category_id or s.activity_code=c.activity_code))))
 loop
  select coalesce(sum(greatest(round(l.quantity*l.unit_price,2)-l.discount_amount,0)),0),coalesce(sum(l.quantity),0)
  into v_base,v_qty from public.erp_purchase_lines l join public.erp_items i on i.id=l.item_id left join public.erp_item_categories c on c.id=i.category_id
  where l.document_id=v_doc.id and (not exists(select 1 from public.erp_supplier_incentive_scopes s where s.program_id=v_program.id and s.company_id=v_doc.company_id)
   or exists(select 1 from public.erp_supplier_incentive_scopes s where s.program_id=v_program.id and s.company_id=v_doc.company_id
    and (s.supplier_id=v_doc.supplier_id or s.item_id=l.item_id or s.category_id=i.category_id or s.activity_code=c.activity_code)));
  if v_base<=0 and v_qty<=0 then continue; end if;
  v_period_start:=case v_program.period_kind when 'monthly' then date_trunc('month',v_doc.document_date)::date when 'quarterly' then date_trunc('quarter',v_doc.document_date)::date when 'annual' then date_trunc('year',v_doc.document_date)::date else v_doc.document_date end;
  v_period_end:=case v_program.period_kind when 'monthly' then (v_period_start+interval '1 month - 1 day')::date when 'quarterly' then (v_period_start+interval '3 months - 1 day')::date when 'annual' then (v_period_start+interval '1 year - 1 day')::date else v_doc.document_date end;
  perform pg_advisory_xact_lock(hashtextextended(v_program.id::text||':'||v_doc.supplier_id::text||':'||v_period_start::text,0));
  if v_program.period_kind='per_document' then v_period_base:=v_base;v_period_qty:=v_qty;v_previous_reward:=0;
  else
   select coalesce(sum(a.eligible_base),0),coalesce(sum(a.eligible_quantity),0),coalesce(sum(case when v_program.calculation_method='fixed_per_invoice' then 0 else a.accrued_amount end),0)
   into v_period_base,v_period_qty,v_previous_reward from public.erp_supplier_incentive_accruals a
   where a.company_id=v_doc.company_id and a.program_id=v_program.id and a.supplier_id=v_doc.supplier_id and a.period_start=v_period_start
    and a.source_kind='purchase_document' and a.source_document_id is distinct from v_doc.id and a.status<>'reversed';
   v_period_base:=v_period_base+v_base;v_period_qty:=v_period_qty+v_qty;
  end if;
  select coalesce((select x.reward_rate from public.erp_supplier_incentive_tiers x where x.program_id=v_program.id and x.company_id=v_doc.company_id
   and ((v_program.tier_basis='net_value' and v_period_base>=x.minimum_value and (x.maximum_value is null or v_period_base<x.maximum_value))
    or (v_program.tier_basis='quantity' and v_period_qty>=x.minimum_value and (x.maximum_value is null or v_period_qty<x.maximum_value))
   ) order by x.minimum_value desc limit 1),v_program.default_rate) into v_rate;
  v_total_reward:=case v_program.calculation_method when 'percent_of_net' then round(v_period_base*v_rate/100,2) when 'amount_per_unit' then round(v_period_qty*v_rate,2) when 'fixed_per_invoice' then round(v_rate,2) else 0 end;
  if v_program.maximum_reward is not null then v_total_reward:=least(v_total_reward,v_program.maximum_reward); end if;
  if v_program.calculation_method='fixed_per_invoice' then v_reward:=v_total_reward; else v_reward:=greatest(v_total_reward-v_previous_reward,0); end if;
  if v_reward<=0 then continue; end if;
  insert into public.erp_supplier_incentive_accruals(company_id,program_id,supplier_id,source_kind,source_document_id,source_reference,idempotency_key,period_start,period_end,eligible_base,eligible_quantity,applied_rate,accrued_amount,status,notes)
  values(v_doc.company_id,v_program.id,v_doc.supplier_id,'purchase_document',v_doc.id,v_doc.document_number,'purchase:'||v_program.id::text||':'||v_doc.id::text,
   v_period_start,v_period_end,v_base,v_qty,v_rate,v_reward,'estimated',
   case when v_program.period_kind='per_document' then 'احتساب من مستند مشتريات مرحّل؛ لا يشمل ضريبة القيمة المضافة' else 'احتساب تراكمي للفترة؛ المبلغ هو فرق الاستحقاق بعد خصم ما سبق تسجيله للفترة؛ لا يشمل ضريبة القيمة المضافة' end) on conflict do nothing;
  get diagnostics v_rows=row_count;v_inserted:=v_inserted+v_rows;
 end loop;
 return v_inserted;
end $$;

-- Exact production RPC: confirm accrual.
CREATE OR REPLACE FUNCTION public.erp_supplier_incentive_confirm_accrual(p_accrual_id uuid)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
declare v_company_id uuid;
begin
 if auth.uid() is null then raise exception 'يجب تسجيل الدخول' using errcode='42501'; end if;
 select company_id into v_company_id from public.erp_supplier_incentive_accruals where id=p_accrual_id for update;
 if v_company_id is null then raise exception 'الاستحقاق غير موجود'; end if;
 if not public.erp_user_has_company_role(v_company_id,array['owner','admin','manager','accountant']::text[]) then raise exception 'ليست لديك صلاحية اعتماد الاستحقاق' using errcode='42501'; end if;
 update public.erp_supplier_incentive_accruals set status='confirmed',confirmed_by=auth.uid(),confirmed_at=now(),updated_at=now() where id=p_accrual_id and status='estimated';
 if not found then raise exception 'لا يمكن اعتماد هذا الاستحقاق؛ يجب أن يكون تقديريًا'; end if;
 insert into public.erp_supplier_incentive_approvals(company_id,entity_kind,entity_id,action,actor_user_id) values(v_company_id,'accrual',p_accrual_id,'approved',auth.uid());
end $$;

-- Exact production RPC: settlement allocation.
CREATE OR REPLACE FUNCTION public.erp_supplier_incentive_allocate_settlement(p_accrual_id uuid,p_amount numeric,p_idempotency_key text,p_adjustment_document_id uuid DEFAULT NULL)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
declare v_accrual public.erp_supplier_incentive_accruals%rowtype;v_allocation_id uuid;
begin
 if auth.uid() is null then raise exception 'يجب تسجيل الدخول' using errcode='42501'; end if;
 if p_amount is null or p_amount<=0 then raise exception 'قيمة التسوية يجب أن تكون أكبر من صفر'; end if;
 if nullif(btrim(p_idempotency_key),'') is null then raise exception 'مفتاح منع التكرار مطلوب'; end if;
 select * into v_accrual from public.erp_supplier_incentive_accruals where id=p_accrual_id for update;
 if not found then raise exception 'الاستحقاق غير موجود'; end if;
 if not public.erp_user_has_company_role(v_accrual.company_id,array['owner','admin','manager','accountant']::text[]) then raise exception 'ليست لديك صلاحية تسوية الاستحقاق' using errcode='42501'; end if;
 if v_accrual.status not in ('confirmed','partially_settled') then raise exception 'يجب اعتماد الاستحقاق قبل التسوية'; end if;
 if p_adjustment_document_id is not null then raise exception 'fixture excludes adjustment documents'; end if;
 if p_amount>v_accrual.accrued_amount-v_accrual.settled_amount then raise exception 'قيمة التسوية أكبر من الرصيد المستحق'; end if;
 insert into public.erp_supplier_incentive_settlement_allocations(company_id,accrual_id,adjustment_document_id,allocated_amount,idempotency_key,allocated_by)
 values(v_accrual.company_id,v_accrual.id,p_adjustment_document_id,p_amount,p_idempotency_key,auth.uid()) returning id into v_allocation_id;
 update public.erp_supplier_incentive_accruals set settled_amount=settled_amount+p_amount,status=case when settled_amount+p_amount>=accrued_amount then 'settled' else 'partially_settled' end,updated_at=now() where id=v_accrual.id;
 return v_allocation_id;
exception when unique_violation then raise exception 'مفتاح التسوية مستخدم من قبل؛ تم منع التكرار';
end $$;

-- Exact production RPC: create cash settlement with certificate data.
CREATE OR REPLACE FUNCTION public.erp_supplier_incentive_create_cash_settlement_with_withholding(
 p_accrual_id uuid,p_cashbox_id uuid,p_amount numeric,p_movement_date date,p_idempotency_key text,p_description text,
 p_withholding_amount numeric,p_withholding_certificate_number text,p_withholding_certificate_date date,p_withholding_account_id uuid
) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' SET row_security TO 'off' AS $$
declare v_accrual public.erp_supplier_incentive_accruals%rowtype;v_cashbox public.erp_cashboxes%rowtype;v_supplier_name text;
 v_payable_account_id uuid;v_movement_id uuid;v_voucher_id uuid;v_existing_settlement public.erp_supplier_incentive_cash_settlements%rowtype;
 v_existing_voucher public.erp_cash_vouchers%rowtype;v_withholding_amount numeric(18,2);
begin
 if auth.uid() is null then raise exception 'يجب تسجيل الدخول' using errcode='42501'; end if;
 select * into v_accrual from public.erp_supplier_incentive_accruals where id=p_accrual_id for update;
 if not found then raise exception 'الاستحقاق غير موجود'; end if;
 if not public.erp_user_has_company_role(v_accrual.company_id,array['owner','admin','manager','accountant']::text[]) then raise exception 'ليست لديك صلاحية تسجيل تحصيل حافز المورد' using errcode='42501'; end if;
 v_withholding_amount:=coalesce(p_withholding_amount,0);
 if p_amount is null or p_amount<=0 or v_withholding_amount<0 then raise exception 'قيمة التحصيل النقدي أو الضريبة المستقطعة غير صحيحة'; end if;
 if nullif(btrim(p_idempotency_key),'') is null then raise exception 'مفتاح منع التكرار مطلوب'; end if;
 select * into v_existing_settlement from public.erp_supplier_incentive_cash_settlements where company_id=v_accrual.company_id and idempotency_key=p_idempotency_key;
 if found then
  select * into v_existing_voucher from public.erp_cash_vouchers where id=v_existing_settlement.cash_voucher_id and company_id=v_accrual.company_id;
  if not found then raise exception 'مفتاح منع التكرار مرتبط بسند قبض غير موجود؛ يلزم فحص الربط المحاسبي'; end if;
  if v_existing_settlement.accrual_id is distinct from p_accrual_id or v_existing_settlement.amount is distinct from p_amount
   or v_existing_settlement.withholding_amount is distinct from v_withholding_amount
   or v_existing_settlement.withholding_certificate_number is distinct from nullif(btrim(p_withholding_certificate_number),'')
   or v_existing_settlement.withholding_certificate_date is distinct from p_withholding_certificate_date
   or v_existing_settlement.withholding_account_id is distinct from p_withholding_account_id
   or v_existing_voucher.voucher_date is distinct from p_movement_date or v_existing_voucher.amount is distinct from p_amount
   or v_existing_voucher.voucher_type is distinct from 'receipt' or v_existing_voucher.party_id is distinct from v_accrual.supplier_id
   or coalesce(v_existing_voucher.source_cashbox_id,v_existing_voucher.destination_cashbox_id) is distinct from p_cashbox_id then
   raise exception 'مفتاح منع التكرار مستخدم لطلب مختلف؛ استخدم مفتاحًا جديدًا';
  end if;
  return v_existing_voucher.id;
 end if;
 if v_accrual.status not in ('confirmed','partially_settled') then raise exception 'يجب اعتماد استحقاق المورد قبل التحصيل'; end if;
 if round(p_amount+v_withholding_amount,2)>v_accrual.accrued_amount-v_accrual.settled_amount then raise exception 'إجمالي التحصيل النقدي والضريبة المستقطعة أكبر من الرصيد المستحق أو غير صحيح'; end if;
 if p_movement_date is null or p_movement_date>current_date then raise exception 'تاريخ القبض مطلوب ولا يجوز أن يكون في المستقبل'; end if;
 if v_withholding_amount=0 then
  if p_withholding_certificate_number is not null or p_withholding_certificate_date is not null or p_withholding_account_id is not null then raise exception 'لا تدخل بيانات شهادة أو حساب ضريبة إذا لم يوجد مبلغ خصم'; end if;
 else
  if nullif(btrim(p_withholding_certificate_number),'') is null or p_withholding_certificate_date is null or p_withholding_certificate_date>current_date or p_withholding_account_id is null then raise exception 'مبلغ الخصم يتطلب رقم شهادة وتاريخها وحساب ضريبة مستحقة'; end if;
  if not exists(select 1 from public.erp_accounts a where a.id=p_withholding_account_id and a.company_id=v_accrual.company_id and a.account_type='asset' and a.normal_balance='debit' and a.is_active and a.is_postable) then raise exception 'حساب الضريبة المستقطعة يجب أن يكون أصلًا مدينًا نشطًا وقابلًا للترحيل تابعًا للشركة'; end if;
 end if;
 select party_name into v_supplier_name from public.erp_parties where id=v_accrual.supplier_id and company_id=v_accrual.company_id and can_be_supplier and is_active;
 if v_supplier_name is null then raise exception 'المورد غير نشط أو لا يتبع المنشأة'; end if;
 select * into v_cashbox from public.erp_cashboxes where id=p_cashbox_id and company_id=v_accrual.company_id and is_active;
 if not found or v_cashbox.branch_id is null or v_cashbox.account_id is null then raise exception 'اختر خزينة أو بنكًا نشطًا مرتبطًا بفرع وحساب صالح'; end if;
 if not public.erp_user_can_access_branch_scope(v_accrual.company_id,v_cashbox.branch_id) then raise exception 'ليس لديك تصريح على فرع الخزينة أو البنك' using errcode='42501'; end if;
 select m.accounts_payable_account_id into v_payable_account_id from public.erp_operational_account_mappings m
 join public.erp_accounts a on a.id=m.accounts_payable_account_id and a.company_id=m.company_id and a.is_active and a.is_postable where m.company_id=v_accrual.company_id;
 if v_payable_account_id is null then raise exception 'حساب الموردين غير مضبوط أو غير قابل للترحيل في إعدادات الحسابات التشغيلية'; end if;
 v_movement_id:=public.erp_create_cash_movement(v_accrual.company_id,'receipt','supplier',v_accrual.supplier_id,v_supplier_name,
  case when v_cashbox.is_bank_account then 'bank' else 'cashbox' end,v_cashbox.id,v_cashbox.cashbox_name,p_amount,
  coalesce(nullif(btrim(p_description),''),'تحصيل حافز مستحق من المورد - '||coalesce(v_accrual.source_reference,'استحقاق مورد')),v_payable_account_id,p_movement_date);
 select cash_voucher_id into v_voucher_id from public.erp_cash_movements where id=v_movement_id and company_id=v_accrual.company_id;
 if v_voucher_id is null then raise exception 'تعذر إنشاء سند القبض المرتبط بحركة الخزينة'; end if;
 insert into public.erp_supplier_incentive_cash_settlements(company_id,accrual_id,cash_movement_id,cash_voucher_id,amount,idempotency_key,
  withholding_amount,withholding_certificate_number,withholding_certificate_date,withholding_account_id,created_by)
 values(v_accrual.company_id,v_accrual.id,v_movement_id,v_voucher_id,p_amount,p_idempotency_key,v_withholding_amount,
  nullif(btrim(p_withholding_certificate_number),''),p_withholding_certificate_date,p_withholding_account_id,auth.uid());
 return v_voucher_id;
end $$;

-- Actual production posted-cash trigger body (same guard and posting sequence).
CREATE OR REPLACE FUNCTION public.erp_supplier_incentive_apply_posted_cash_settlement()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' SET row_security TO 'off' AS $$
declare v_request public.erp_supplier_incentive_cash_settlements%rowtype;v_allocation_id uuid;v_withholding_entry_id uuid;v_payable_account_id uuid;
begin
 if new.status is distinct from 'posted' or old.status='posted' then return new; end if;
 select * into v_request from public.erp_supplier_incentive_cash_settlements where cash_voucher_id=new.id for update;
 if not found then return new; end if;
 if new.voucher_type<>'receipt' or new.party_id is null or new.journal_entry_id is null then raise exception 'تحصيل حافز المورد يتطلب سند قبض من المورد مرحّلًا بقيد محاسبي'; end if;
 if not exists(select 1 from public.erp_supplier_incentive_accruals a where a.id=v_request.accrual_id and a.company_id=new.company_id and a.supplier_id=new.party_id) then raise exception 'المورد في سند القبض لا يطابق مورد الاستحقاق'; end if;
 if new.amount<>v_request.amount then raise exception 'قيمة سند القبض لا تطابق صافي المبلغ النقدي المطلوب تحصيله'; end if;
 if v_request.status='settled' then raise exception 'تم تخصيص سند القبض لهذا الاستحقاق من قبل'; end if;
 if v_request.withholding_amount>0 then
  if nullif(btrim(v_request.withholding_certificate_number),'') is null or v_request.withholding_certificate_date is null or v_request.withholding_account_id is null then raise exception 'لا يمكن اعتماد الخصم دون شهادة وحساب ضريبة مستحقة'; end if;
  if not exists(select 1 from public.erp_accounts a join public.erp_accounts parent on parent.id=a.parent_id and parent.company_id=a.company_id
   where a.id=v_request.withholding_account_id and a.company_id=new.company_id and a.account_code='11502'
   and a.account_name='ضرائب خصم وتحصيل مستقطعة لحساب الشركة' and a.account_type='asset' and a.normal_balance='debit'
   and a.is_active and a.is_postable and parent.account_code='115' and parent.account_type='asset') then
   raise exception 'حساب ضريبة الخصم والتحصيل يجب أن يظل الحساب 11502 تحت مجموعة 115 عند الترحيل';
  end if;
  select m.accounts_payable_account_id into v_payable_account_id from public.erp_operational_account_mappings m
  join public.erp_accounts a on a.id=m.accounts_payable_account_id and a.company_id=m.company_id and a.is_active and a.is_postable where m.company_id=new.company_id;
  if v_payable_account_id is null then raise exception 'حساب الموردين غير مضبوط عند إثبات الضريبة المستقطعة'; end if;
  select id into v_withholding_entry_id from public.erp_journal_entries where company_id=new.company_id and source_type='supplier_incentive_wht' and source_id=v_request.id and status='posted' order by created_at desc limit 1;
  if v_withholding_entry_id is null then
   insert into public.erp_journal_entries(company_id,branch_id,fiscal_period_id,entry_date,description,source_type,source_id,status,created_by)
   values(new.company_id,new.branch_id,(select fp.id from public.erp_fiscal_periods fp where fp.company_id=new.company_id and new.voucher_date between fp.starts_on and fp.ends_on order by fp.starts_on desc limit 1),
    new.voucher_date,'إثبات ضريبة خصم وتحصيل مستقطعة من حافز المورد - شهادة '||v_request.withholding_certificate_number,'supplier_incentive_wht',v_request.id,'draft',auth.uid())
   returning id into v_withholding_entry_id;
   insert into public.erp_journal_lines(entry_id,account_id,description,debit,credit,party_id,branch_id) values
    (v_withholding_entry_id,v_request.withholding_account_id,'ضريبة خصم وتحصيل مستحقة بشهادة رقم '||v_request.withholding_certificate_number,v_request.withholding_amount,0,new.party_id,new.branch_id),
    (v_withholding_entry_id,v_payable_account_id,'استكمال تسوية حافز المورد بالضريبة المستقطعة - شهادة '||v_request.withholding_certificate_number,0,v_request.withholding_amount,new.party_id,new.branch_id);
   perform public.erp_post_journal_entry(v_withholding_entry_id);
  end if;
  update public.erp_supplier_incentive_cash_settlements set withholding_journal_entry_id=v_withholding_entry_id where id=v_request.id;
 end if;
 v_allocation_id:=public.erp_supplier_incentive_allocate_settlement(v_request.accrual_id,v_request.amount+v_request.withholding_amount,'cash-voucher:'||new.id::text,null);
 update public.erp_supplier_incentive_cash_settlements set status='settled',allocation_id=v_allocation_id,settled_at=now() where id=v_request.id;
 return new;
end $$;
CREATE TRIGGER supplier_incentive_posted_cash_settlement AFTER UPDATE OF status ON public.erp_cash_vouchers
FOR EACH ROW WHEN (NEW.status='posted') EXECUTE FUNCTION public.erp_supplier_incentive_apply_posted_cash_settlement();

-- One isolated scenario: approve -> purchase accrual -> confirm -> cash + certificate -> post -> allocate.
INSERT INTO public.erp_accounts VALUES
 ('00000000-0000-4000-8000-000000000100','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',NULL,'115','ضرائب مدينة','asset','debit',false,true),
 ('00000000-0000-4000-8000-000000000115','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','00000000-0000-4000-8000-000000000100','11502','ضرائب خصم وتحصيل مستقطعة لحساب الشركة','asset','debit',true,true),
 ('00000000-0000-4000-8000-000000000213','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',NULL,'21301','حساب الموردين','liability','credit',true,true);
INSERT INTO public.erp_operational_account_mappings VALUES('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','00000000-0000-4000-8000-000000000213');
INSERT INTO public.erp_fiscal_periods VALUES('00000000-0000-4000-8000-000000000999','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','2026-01-01','2026-12-31');
INSERT INTO public.erp_parties VALUES('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','مورد اختبار معزول',true,true);
INSERT INTO public.erp_cashboxes VALUES('cccccccc-cccc-4ccc-8ccc-cccccccccccc','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','dddddddd-dddd-4ddd-8ddd-dddddddddddd','eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee','خزينة اختبار',false,true);
INSERT INTO public.erp_supplier_incentive_programs(id,company_id,program_code,program_name,starts_on,ends_on,period_kind,reward_timing,calculation_method,tier_basis,default_rate,tax_treatment,status)
VALUES('11111111-1111-4111-8111-111111111111','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','QA-INC-001','برنامج اختبار معزول','2026-01-01','2026-12-31','monthly','deferred','percent_of_net','net_value',10,'unconfigured','draft');
INSERT INTO public.erp_purchase_documents VALUES('22222222-2222-4222-8222-222222222222','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','QA-PUR-001','2026-12-29','invoice','posted');
INSERT INTO public.erp_items VALUES('33333333-3333-4333-8333-333333333333','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',NULL);
INSERT INTO public.erp_purchase_lines(document_id,item_id,quantity,unit_price,discount_amount)
VALUES('22222222-2222-4222-8222-222222222222','33333333-3333-4333-8333-333333333333',10,100,0);

SELECT public.erp_supplier_incentive_approve_program('11111111-1111-4111-8111-111111111111');
DO $$ BEGIN
 IF (SELECT status FROM public.erp_supplier_incentive_programs WHERE id='11111111-1111-4111-8111-111111111111')<>'active'
  OR NOT EXISTS(SELECT 1 FROM public.erp_supplier_incentive_approvals WHERE entity_kind='program' AND action='approved') THEN
  RAISE EXCEPTION 'FAIL: actual program approval RPC did not activate and audit program';
 END IF;
 RAISE NOTICE 'PASS: actual program approval RPC activated and audited program';
END $$;

DO $$ DECLARE n integer; BEGIN
 n:=public.erp_supplier_incentive_accrue_purchase('22222222-2222-4222-8222-222222222222');
 IF n<>1 THEN RAISE EXCEPTION 'FAIL: actual accrual RPC inserted %, expected 1',n; END IF;
 IF (SELECT accrued_amount FROM public.erp_supplier_incentive_accruals LIMIT 1)<>100
  OR (SELECT eligible_base FROM public.erp_supplier_incentive_accruals LIMIT 1)<>1000 THEN
  RAISE EXCEPTION 'FAIL: actual accrual amount/base mismatch';
 END IF;
 RAISE NOTICE 'PASS: actual purchase accrual RPC calculated EGP 100 on EGP 1000';
END $$;

SELECT public.erp_supplier_incentive_confirm_accrual((SELECT id FROM public.erp_supplier_incentive_accruals LIMIT 1));
DO $$ BEGIN
 IF (SELECT status FROM public.erp_supplier_incentive_accruals LIMIT 1)<>'confirmed'
  OR NOT EXISTS(SELECT 1 FROM public.erp_supplier_incentive_approvals WHERE entity_kind='accrual' AND action='approved') THEN
  RAISE EXCEPTION 'FAIL: actual confirm accrual RPC did not confirm and audit accrual';
 END IF;
 RAISE NOTICE 'PASS: actual accrual confirmation RPC confirmed and audited accrual';
END $$;

DO $$ DECLARE v uuid; BEGIN
 v:=public.erp_supplier_incentive_create_cash_settlement_with_withholding(
  (SELECT id FROM public.erp_supplier_incentive_accruals LIMIT 1),
  'cccccccc-cccc-4ccc-8ccc-cccccccccccc',90,current_date,'qa-cash-key-001','تحصيل اختبار معزول',
  10,'CERT-QA-001',current_date,'00000000-0000-4000-8000-000000000115');
 IF v IS NULL THEN RAISE EXCEPTION 'FAIL: actual cash settlement RPC returned no voucher'; END IF;
 IF (SELECT settled_amount FROM public.erp_supplier_incentive_accruals LIMIT 1)<>0 THEN
  RAISE EXCEPTION 'FAIL: allocation occurred before receipt voucher posting';
 END IF;
 UPDATE public.erp_cash_vouchers SET status='posted' WHERE id=v;
 IF (SELECT amount FROM public.erp_cash_vouchers WHERE id=v)<>90
  OR (SELECT settled_amount FROM public.erp_supplier_incentive_accruals LIMIT 1)<>100
  OR (SELECT status FROM public.erp_supplier_incentive_cash_settlements LIMIT 1)<>'settled' THEN
  RAISE EXCEPTION 'FAIL: actual cash settlement posting did not allocate cash plus withholding';
 END IF;
 IF NOT EXISTS(SELECT 1 FROM public.erp_journal_entries e JOIN public.erp_journal_lines l ON l.entry_id=e.id
  WHERE e.source_type='supplier_incentive_wht' AND e.status='posted' AND l.account_id='00000000-0000-4000-8000-000000000115' AND l.debit=10)
  OR NOT EXISTS(SELECT 1 FROM public.erp_journal_entries e JOIN public.erp_journal_lines l ON l.entry_id=e.id
  WHERE e.source_type='supplier_incentive_wht' AND e.status='posted' AND l.account_id='00000000-0000-4000-8000-000000000213' AND l.credit=10) THEN
  RAISE EXCEPTION 'FAIL: actual WHT posting did not debit 11502 and credit supplier payable';
 END IF;
 IF (SELECT count(*) FROM public.erp_supplier_incentive_settlement_allocations)<>1 THEN
  RAISE EXCEPTION 'FAIL: expected exactly one allocation';
 END IF;
 IF public.erp_supplier_incentive_create_cash_settlement_with_withholding(
  (SELECT id FROM public.erp_supplier_incentive_accruals LIMIT 1),
  'cccccccc-cccc-4ccc-8ccc-cccccccccccc',90,current_date,'qa-cash-key-001','تحصيل اختبار معزول',
  10,'CERT-QA-001',current_date,'00000000-0000-4000-8000-000000000115')<>v THEN
  RAISE EXCEPTION 'FAIL: idempotent cash retry did not return original voucher';
 END IF;
 IF (SELECT count(*) FROM public.erp_cash_vouchers)<>1 OR (SELECT count(*) FROM public.erp_supplier_incentive_settlement_allocations)<>1 THEN
  RAISE EXCEPTION 'FAIL: idempotent retry duplicated voucher or allocation';
 END IF;
 RAISE NOTICE 'PASS: actual cash settlement RPC + posted trigger created net receipt 90, Dr 11502 / Cr AP 10, allocated 100, retry idempotent';
END $$;

ROLLBACK;
