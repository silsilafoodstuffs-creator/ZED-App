\set ON_ERROR_STOP on
BEGIN;

CREATE ROLE anon;
CREATE ROLE authenticated;

-- Isolated PostgreSQL integration fixture for the actual supplier-incentive
-- posted-cash-settlement trigger copied from the production migration.
CREATE SCHEMA auth;
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS
$$ SELECT 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa'::uuid $$;

CREATE TABLE public.erp_accounts (
  id uuid PRIMARY KEY, company_id uuid NOT NULL, parent_id uuid,
  account_code text NOT NULL, account_name text NOT NULL, account_type text NOT NULL,
  normal_balance text NOT NULL, is_active boolean NOT NULL, is_postable boolean NOT NULL
);
CREATE TABLE public.erp_fiscal_periods (
  id uuid PRIMARY KEY, company_id uuid NOT NULL, starts_on date NOT NULL, ends_on date NOT NULL
);
CREATE TABLE public.erp_operational_account_mappings (
  company_id uuid PRIMARY KEY, accounts_payable_account_id uuid NOT NULL
);
CREATE TABLE public.erp_journal_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), company_id uuid NOT NULL, branch_id uuid,
  fiscal_period_id uuid, entry_date date NOT NULL, description text NOT NULL,
  source_type text, source_id uuid, status text NOT NULL, created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.erp_journal_lines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), entry_id uuid NOT NULL, account_id uuid NOT NULL,
  description text NOT NULL, debit numeric(18,2) NOT NULL DEFAULT 0,
  credit numeric(18,2) NOT NULL DEFAULT 0, party_id uuid, branch_id uuid
);
CREATE TABLE public.erp_supplier_incentive_accruals (
  id uuid PRIMARY KEY, company_id uuid NOT NULL, supplier_id uuid NOT NULL,
  accrued_amount numeric(18,2) NOT NULL, settled_amount numeric(18,2) NOT NULL DEFAULT 0,
  status text NOT NULL
);
CREATE TABLE public.erp_supplier_incentive_settlement_allocations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), company_id uuid NOT NULL, accrual_id uuid NOT NULL,
  allocated_amount numeric(18,2) NOT NULL, idempotency_key text NOT NULL UNIQUE,
  allocated_by uuid, allocated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.erp_supplier_incentive_cash_settlements (
  id uuid PRIMARY KEY, company_id uuid NOT NULL, accrual_id uuid NOT NULL,
  cash_voucher_id uuid NOT NULL, amount numeric(18,2) NOT NULL,
  withholding_amount numeric(18,2) NOT NULL DEFAULT 0,
  withholding_certificate_number text, withholding_certificate_date date,
  withholding_account_id uuid, withholding_journal_entry_id uuid,
  status text NOT NULL DEFAULT 'pending', allocation_id uuid, settled_at timestamptz
);
CREATE TABLE public.erp_cash_vouchers (
  id uuid PRIMARY KEY, company_id uuid NOT NULL, branch_id uuid,
  voucher_date date NOT NULL, voucher_type text NOT NULL, party_id uuid,
  journal_entry_id uuid, status text NOT NULL, amount numeric(18,2) NOT NULL
);

CREATE OR REPLACE FUNCTION public.erp_post_journal_entry(p_entry_id uuid)
RETURNS void LANGUAGE plpgsql AS $stub$
DECLARE v_debit numeric(18,2); v_credit numeric(18,2);
BEGIN
  SELECT coalesce(sum(debit),0),coalesce(sum(credit),0) INTO v_debit,v_credit
  FROM public.erp_journal_lines WHERE entry_id=p_entry_id;
  IF v_debit<=0 OR v_debit<>v_credit THEN
    RAISE EXCEPTION 'journal entry is not balanced';
  END IF;
  UPDATE public.erp_journal_entries SET status='posted' WHERE id=p_entry_id;
END
$stub$;

CREATE OR REPLACE FUNCTION public.erp_supplier_incentive_allocate_settlement(
  p_accrual_id uuid,p_amount numeric,p_idempotency_key text,p_adjustment_document_id uuid
) RETURNS uuid LANGUAGE plpgsql AS $stub$
DECLARE v_accrual public.erp_supplier_incentive_accruals%rowtype; v_id uuid;
BEGIN
  SELECT * INTO v_accrual FROM public.erp_supplier_incentive_accruals WHERE id=p_accrual_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'accrual missing'; END IF;
  SELECT id INTO v_id FROM public.erp_supplier_incentive_settlement_allocations WHERE idempotency_key=p_idempotency_key;
  IF v_id IS NOT NULL THEN RETURN v_id; END IF;
  IF p_amount<=0 OR p_amount>v_accrual.accrued_amount-v_accrual.settled_amount THEN
    RAISE EXCEPTION 'allocation exceeds outstanding accrual';
  END IF;
  INSERT INTO public.erp_supplier_incentive_settlement_allocations(company_id,accrual_id,allocated_amount,idempotency_key,allocated_by)
  VALUES(v_accrual.company_id,p_accrual_id,p_amount,p_idempotency_key,auth.uid())
  RETURNING id INTO v_id;
  UPDATE public.erp_supplier_incentive_accruals
  SET settled_amount=settled_amount+p_amount,
      status=CASE WHEN settled_amount+p_amount>=accrued_amount THEN 'settled' ELSE 'partially_settled' END
  WHERE id=p_accrual_id;
  RETURN v_id;
END
$stub$;

-- Exact production trigger function body from
-- 20261228052209_supplier_incentive_withholding_certificate_receivable.sql.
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

    -- Revalidate the exact tax receivable identity at posting time as well as
    -- when the settlement is first saved; chart-account edits must not redirect it.
    if not exists(
      select 1
      from public.erp_accounts a
      join public.erp_accounts parent
        on parent.id=a.parent_id and parent.company_id=a.company_id
      where a.id=v_request.withholding_account_id
        and a.company_id=new.company_id
        and a.account_code='11502'
        and a.account_name='ضرائب خصم وتحصيل مستقطعة لحساب الشركة'
        and a.account_type='asset'
        and a.normal_balance='debit'
        and a.is_active
        and a.is_postable
        and parent.account_code='115'
        and parent.account_type='asset'
    ) then
      raise exception 'حساب ضريبة الخصم والتحصيل يجب أن يظل الحساب 11502 تحت مجموعة 115 عند الترحيل';
    end if;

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

revoke all on function public.erp_supplier_incentive_apply_posted_cash_settlement() from public,anon,authenticated;

CREATE TRIGGER supplier_incentive_posted_cash_settlement
AFTER UPDATE OF status ON public.erp_cash_vouchers
FOR EACH ROW WHEN (NEW.status='posted')
EXECUTE FUNCTION public.erp_supplier_incentive_apply_posted_cash_settlement();

-- Fixtures: one company, supplier, branch, tax receivable and payable account.
INSERT INTO public.erp_accounts VALUES
('00000000-0000-4000-8000-000000000100','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',NULL,'115','ضرائب مدينة','asset','debit',true,false),
('00000000-0000-4000-8000-000000000115','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','00000000-0000-4000-8000-000000000100','11502','ضرائب خصم وتحصيل مستقطعة لحساب الشركة','asset','debit',true,true),
('00000000-0000-4000-8000-000000000213','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',NULL,'21301','حساب الموردين','liability','credit',true,true);
INSERT INTO public.erp_operational_account_mappings VALUES
('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','00000000-0000-4000-8000-000000000213');
INSERT INTO public.erp_fiscal_periods VALUES
('00000000-0000-4000-8000-000000000999','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','2026-01-01','2026-12-31');

-- Case 1: supplier paid EGP 90 cash and withheld EGP 10 with a certificate.
INSERT INTO public.erp_supplier_incentive_accruals VALUES
('10000000-0000-4000-8000-000000000001','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',100,0,'confirmed');
INSERT INTO public.erp_journal_entries(id,company_id,branch_id,entry_date,description,status)
VALUES ('40000000-0000-4000-8000-000000000001','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','cccccccc-cccc-4ccc-8ccc-cccccccccccc','2026-12-29','قيد سند القبض','posted');
INSERT INTO public.erp_cash_vouchers VALUES
('20000000-0000-4000-8000-000000000001','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','cccccccc-cccc-4ccc-8ccc-cccccccccccc','2026-12-29','receipt','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','40000000-0000-4000-8000-000000000001','draft',90);
INSERT INTO public.erp_supplier_incentive_cash_settlements(
 id,company_id,accrual_id,cash_voucher_id,amount,withholding_amount,
 withholding_certificate_number,withholding_certificate_date,withholding_account_id,status
) VALUES (
 '30000000-0000-4000-8000-000000000001','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
 '10000000-0000-4000-8000-000000000001','20000000-0000-4000-8000-000000000001',
 90,10,'WHT-QA-2026-001','2026-12-29','00000000-0000-4000-8000-000000000115','pending'
);

-- Changing the tax account identity after saving the settlement must still be rejected at posting.
UPDATE public.erp_accounts SET account_code='11503'
WHERE id='00000000-0000-4000-8000-000000000115';
DO $test$
DECLARE rejected boolean := false;
BEGIN
  BEGIN
    UPDATE public.erp_cash_vouchers SET status='posted'
    WHERE id='20000000-0000-4000-8000-000000000001';
  EXCEPTION WHEN OTHERS THEN
    IF position('11502' in SQLERRM)>0 THEN rejected := true; ELSE RAISE; END IF;
  END;
  IF NOT rejected THEN RAISE EXCEPTION 'FAIL: changed tax account identity was accepted at posting'; END IF;
  IF (SELECT status FROM public.erp_cash_vouchers WHERE id='20000000-0000-4000-8000-000000000001')<>'draft'
     OR (SELECT settled_amount FROM public.erp_supplier_incentive_accruals WHERE id='10000000-0000-4000-8000-000000000001')<>0 THEN
    RAISE EXCEPTION 'FAIL: rejected tax account identity changed voucher or accrual';
  END IF;
  RAISE NOTICE 'PASS: changed tax account identity rejected at posting';
END
$test$;
UPDATE public.erp_accounts SET account_code='11502'
WHERE id='00000000-0000-4000-8000-000000000115';

-- No allocation or withholding journal exists before voucher posting.
DO $test$
BEGIN
  IF (SELECT settled_amount FROM public.erp_supplier_incentive_accruals WHERE id='10000000-0000-4000-8000-000000000001')<>0 THEN
    RAISE EXCEPTION 'FAIL: accrual allocated before voucher posting';
  END IF;
  IF EXISTS(SELECT 1 FROM public.erp_journal_entries WHERE source_type='supplier_incentive_wht') THEN
    RAISE EXCEPTION 'FAIL: withholding journal created before voucher posting';
  END IF;
  RAISE NOTICE 'PASS: no allocation or tax journal before posting';
END
$test$;

UPDATE public.erp_cash_vouchers SET status='posted'
WHERE id='20000000-0000-4000-8000-000000000001';

DO $test$
DECLARE v_entry uuid;
BEGIN
  IF (SELECT amount FROM public.erp_cash_vouchers WHERE id='20000000-0000-4000-8000-000000000001')<>90 THEN
    RAISE EXCEPTION 'FAIL: cash voucher is not net cash';
  END IF;
  IF (SELECT settled_amount FROM public.erp_supplier_incentive_accruals WHERE id='10000000-0000-4000-8000-000000000001')<>100 THEN
    RAISE EXCEPTION 'FAIL: cash plus withholding was not allocated';
  END IF;
  IF (SELECT status FROM public.erp_supplier_incentive_cash_settlements WHERE id='30000000-0000-4000-8000-000000000001')<>'settled' THEN
    RAISE EXCEPTION 'FAIL: settlement was not marked settled';
  END IF;
  SELECT withholding_journal_entry_id INTO v_entry FROM public.erp_supplier_incentive_cash_settlements
  WHERE id='30000000-0000-4000-8000-000000000001';
  IF v_entry IS NULL OR (SELECT status FROM public.erp_journal_entries WHERE id=v_entry)<>'posted' THEN
    RAISE EXCEPTION 'FAIL: withholding journal was not posted';
  END IF;
  IF (SELECT count(*) FROM public.erp_journal_lines WHERE entry_id=v_entry)<>2
     OR (SELECT sum(debit) FROM public.erp_journal_lines WHERE entry_id=v_entry)<>10
     OR (SELECT sum(credit) FROM public.erp_journal_lines WHERE entry_id=v_entry)<>10
     OR NOT EXISTS(SELECT 1 FROM public.erp_journal_lines WHERE entry_id=v_entry AND account_id='00000000-0000-4000-8000-000000000115' AND debit=10 AND credit=0)
     OR NOT EXISTS(SELECT 1 FROM public.erp_journal_lines WHERE entry_id=v_entry AND account_id='00000000-0000-4000-8000-000000000213' AND credit=10 AND debit=0) THEN
    RAISE EXCEPTION 'FAIL: withholding journal is not Dr 11502 / Cr supplier payable for EGP 10';
  END IF;
  IF (SELECT allocated_amount FROM public.erp_supplier_incentive_settlement_allocations WHERE id=(SELECT allocation_id FROM public.erp_supplier_incentive_cash_settlements WHERE id='30000000-0000-4000-8000-000000000001'))<>100 THEN
    RAISE EXCEPTION 'FAIL: settlement allocation does not equal cash plus withholding';
  END IF;
  RAISE NOTICE 'PASS: net cash receipt 90, tax journal Dr 11502 / Cr supplier 10, total allocation 100';
END
$test$;

-- Repeated posted status updates must not duplicate allocation or tax journal.
UPDATE public.erp_cash_vouchers SET status='posted'
WHERE id='20000000-0000-4000-8000-000000000001';
DO $test$
BEGIN
  IF (SELECT count(*) FROM public.erp_supplier_incentive_settlement_allocations WHERE accrual_id='10000000-0000-4000-8000-000000000001')<>1
     OR (SELECT count(*) FROM public.erp_journal_entries WHERE source_type='supplier_incentive_wht' AND source_id='30000000-0000-4000-8000-000000000001')<>1 THEN
    RAISE EXCEPTION 'FAIL: repeated posting duplicated settlement allocation or withholding journal';
  END IF;
  RAISE NOTICE 'PASS: repeated posted update is idempotent';
END
$test$;

-- Case 2: no withholding means no certificate and no tax journal.
INSERT INTO public.erp_supplier_incentive_accruals VALUES
('10000000-0000-4000-8000-000000000002','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',50,0,'confirmed');
INSERT INTO public.erp_journal_entries(id,company_id,branch_id,entry_date,description,status)
VALUES ('40000000-0000-4000-8000-000000000002','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','cccccccc-cccc-4ccc-8ccc-cccccccccccc','2026-12-29','قيد سند قبض بدون خصم','posted');
INSERT INTO public.erp_cash_vouchers VALUES
('20000000-0000-4000-8000-000000000002','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','cccccccc-cccc-4ccc-8ccc-cccccccccccc','2026-12-29','receipt','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','40000000-0000-4000-8000-000000000002','draft',50);
INSERT INTO public.erp_supplier_incentive_cash_settlements(
 id,company_id,accrual_id,cash_voucher_id,amount,withholding_amount,status
) VALUES (
 '30000000-0000-4000-8000-000000000002','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
 '10000000-0000-4000-8000-000000000002','20000000-0000-4000-8000-000000000002',50,0,'pending'
);
UPDATE public.erp_cash_vouchers SET status='posted'
WHERE id='20000000-0000-4000-8000-000000000002';
DO $test$
BEGIN
  IF (SELECT settled_amount FROM public.erp_supplier_incentive_accruals WHERE id='10000000-0000-4000-8000-000000000002')<>50
     OR (SELECT withholding_journal_entry_id FROM public.erp_supplier_incentive_cash_settlements WHERE id='30000000-0000-4000-8000-000000000002') IS NOT NULL THEN
    RAISE EXCEPTION 'FAIL: zero-withholding cash settlement did not settle correctly';
  END IF;
  RAISE NOTICE 'PASS: cash-only settlement posts without tax journal';
END
$test$;

-- Case 3: supplier mismatch must abort posting and leave the accrual untouched.
INSERT INTO public.erp_supplier_incentive_accruals VALUES
('10000000-0000-4000-8000-000000000003','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',30,0,'confirmed');
INSERT INTO public.erp_journal_entries(id,company_id,branch_id,entry_date,description,status)
VALUES ('40000000-0000-4000-8000-000000000003','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','cccccccc-cccc-4ccc-8ccc-cccccccccccc','2026-12-29','قيد سند مورد خاطئ','posted');
INSERT INTO public.erp_cash_vouchers VALUES
('20000000-0000-4000-8000-000000000003','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','cccccccc-cccc-4ccc-8ccc-cccccccccccc','2026-12-29','receipt','dddddddd-dddd-4ddd-8ddd-dddddddddddd','40000000-0000-4000-8000-000000000003','draft',30);
INSERT INTO public.erp_supplier_incentive_cash_settlements(
 id,company_id,accrual_id,cash_voucher_id,amount,withholding_amount,status
) VALUES (
 '30000000-0000-4000-8000-000000000003','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
 '10000000-0000-4000-8000-000000000003','20000000-0000-4000-8000-000000000003',30,0,'pending'
);
DO $test$
DECLARE rejected boolean := false;
BEGIN
  BEGIN
    UPDATE public.erp_cash_vouchers SET status='posted'
    WHERE id='20000000-0000-4000-8000-000000000003';
  EXCEPTION WHEN OTHERS THEN
    IF position('المورد في سند القبض' in SQLERRM)>0 THEN rejected := true; ELSE RAISE; END IF;
  END;
  IF NOT rejected THEN RAISE EXCEPTION 'FAIL: supplier mismatch was accepted'; END IF;
  IF (SELECT status FROM public.erp_cash_vouchers WHERE id='20000000-0000-4000-8000-000000000003')<>'draft'
     OR (SELECT settled_amount FROM public.erp_supplier_incentive_accruals WHERE id='10000000-0000-4000-8000-000000000003')<>0 THEN
    RAISE EXCEPTION 'FAIL: rejected supplier mismatch changed voucher or accrual';
  END IF;
  RAISE NOTICE 'PASS: supplier mismatch rejected without allocation';
END
$test$;

ROLLBACK;
