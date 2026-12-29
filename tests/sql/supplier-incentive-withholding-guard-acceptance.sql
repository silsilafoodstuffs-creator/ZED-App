\set ON_ERROR_STOP on
BEGIN;

-- Isolated PostgreSQL fixture: mirrors the dedicated supplier-incentive
-- withholding-account guard without touching the production Supabase project.
CREATE TABLE public.erp_accounts (
  id uuid PRIMARY KEY,
  company_id uuid NOT NULL,
  parent_id uuid,
  account_code text NOT NULL,
  account_name text NOT NULL,
  account_type text NOT NULL,
  normal_balance text NOT NULL,
  is_active boolean NOT NULL,
  is_postable boolean NOT NULL
);

CREATE TABLE public.erp_supplier_incentive_cash_settlements (
  id uuid PRIMARY KEY,
  company_id uuid NOT NULL,
  withholding_amount numeric(18,2) NOT NULL DEFAULT 0,
  withholding_certificate_number text,
  withholding_certificate_date date,
  withholding_account_id uuid,
  CONSTRAINT supplier_incentive_withholding_certificate_ck CHECK (
    (withholding_amount = 0 AND withholding_certificate_number IS NULL
      AND withholding_certificate_date IS NULL AND withholding_account_id IS NULL)
    OR
    (withholding_amount > 0 AND nullif(btrim(withholding_certificate_number),'') IS NOT NULL
      AND withholding_certificate_date IS NOT NULL AND withholding_account_id IS NOT NULL)
  )
);

CREATE OR REPLACE FUNCTION public.erp_supplier_incentive_guard_withholding_account()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO ''
SET row_security TO 'off'
AS $function$
BEGIN
  IF NEW.withholding_amount > 0 AND NOT EXISTS (
    SELECT 1
    FROM public.erp_accounts a
    JOIN public.erp_accounts parent ON parent.id=a.parent_id
    WHERE a.id=NEW.withholding_account_id
      AND a.company_id=NEW.company_id
      AND a.account_code='11502'
      AND a.account_name='ضرائب خصم وتحصيل مستقطعة لحساب الشركة'
      AND a.account_type='asset'
      AND a.normal_balance='debit'
      AND a.is_active
      AND a.is_postable
      AND parent.company_id=a.company_id
      AND parent.account_code='115'
      AND parent.account_type='asset'
  ) THEN
    RAISE EXCEPTION 'استخدم حساب ضرائب الخصم المستقطعة المخصص 11502؛ لا يجوز ترحيلها على حساب التزامات أو حساب آخر';
  END IF;
  RETURN NEW;
END;
$function$;

CREATE TRIGGER supplier_incentive_withholding_account_guard
BEFORE INSERT OR UPDATE OF withholding_amount,withholding_account_id
ON public.erp_supplier_incentive_cash_settlements
FOR EACH ROW EXECUTE FUNCTION public.erp_supplier_incentive_guard_withholding_account();

INSERT INTO public.erp_accounts VALUES
('11500000-0000-4000-8000-000000000001','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',NULL,'115','ضرائب مدينة','asset','debit',true,false),
('11502000-0000-4000-8000-000000000002','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','11500000-0000-4000-8000-000000000001','11502','ضرائب خصم وتحصيل مستقطعة لحساب الشركة','asset','debit',true,true),
('11503000-0000-4000-8000-000000000003','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','11500000-0000-4000-8000-000000000001','11503','حساب ضريبي بديل','asset','debit',true,true),
('11602000-0000-4000-8000-000000000004','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',NULL,'11602','حساب ضريبي بديل','asset','debit',true,true),
('11502000-0000-4000-8000-000000000005','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',NULL,'11502','ضرائب خصم وتحصيل مستقطعة لحساب الشركة','asset','debit',true,true);

-- The correct 11502 account is accepted.
INSERT INTO public.erp_supplier_incentive_cash_settlements
VALUES ('aaaaaaaa-0000-4000-8000-000000000001','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',25,'WHT-QA-001','2026-12-29','11502000-0000-4000-8000-000000000002');

-- A different account code is rejected even when its type and balance are valid.
DO $test$
DECLARE rejected boolean := false;
BEGIN
  BEGIN
    INSERT INTO public.erp_supplier_incentive_cash_settlements
    VALUES ('aaaaaaaa-0000-4000-8000-000000000002','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',10,'WHT-QA-002','2026-12-29','11503000-0000-4000-8000-000000000003');
  EXCEPTION WHEN OTHERS THEN
    IF position('11502' in SQLERRM)>0 THEN rejected := true; ELSE RAISE; END IF;
  END;
  IF NOT rejected THEN RAISE EXCEPTION 'FAIL: non-11502 account was accepted'; END IF;
  RAISE NOTICE 'PASS: non-11502 account rejected';
END
$test$;

-- A code-11502 account outside parent group 115 is rejected.
DO $test$
DECLARE rejected boolean := false;
BEGIN
  BEGIN
    INSERT INTO public.erp_supplier_incentive_cash_settlements
    VALUES ('aaaaaaaa-0000-4000-8000-000000000003','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',10,'WHT-QA-003','2026-12-29','11502000-0000-4000-8000-000000000005');
  EXCEPTION WHEN OTHERS THEN
    IF position('11502' in SQLERRM)>0 THEN rejected := true; ELSE RAISE; END IF;
  END;
  IF NOT rejected THEN RAISE EXCEPTION 'FAIL: account outside group 115 was accepted'; END IF;
  RAISE NOTICE 'PASS: account outside group 115 rejected';
END
$test$;

-- Missing certificate evidence is rejected by the table constraint.
DO $test$
DECLARE rejected boolean := false;
BEGIN
  BEGIN
    INSERT INTO public.erp_supplier_incentive_cash_settlements
    VALUES ('aaaaaaaa-0000-4000-8000-000000000004','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',10,NULL,NULL,'11502000-0000-4000-8000-000000000002');
  EXCEPTION WHEN check_violation THEN rejected := true;
  END;
  IF NOT rejected THEN RAISE EXCEPTION 'FAIL: missing withholding certificate was accepted'; END IF;
  RAISE NOTICE 'PASS: missing withholding certificate rejected';
END
$test$;

-- Zero withholding cannot carry a certificate or tax account.
DO $test$
DECLARE rejected boolean := false;
BEGIN
  BEGIN
    INSERT INTO public.erp_supplier_incentive_cash_settlements
    VALUES ('aaaaaaaa-0000-4000-8000-000000000005','aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',0,'WHT-QA-005','2026-12-29','11502000-0000-4000-8000-000000000002');
  EXCEPTION WHEN check_violation THEN rejected := true;
  END;
  IF NOT rejected THEN RAISE EXCEPTION 'FAIL: certificate data with zero withholding was accepted'; END IF;
  RAISE NOTICE 'PASS: certificate data with zero withholding rejected';
END
$test$;

ROLLBACK;
