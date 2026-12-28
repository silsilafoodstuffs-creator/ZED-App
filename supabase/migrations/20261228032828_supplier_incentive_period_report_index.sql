create index if not exists idx_supplier_incentive_accruals_company_period_report
on public.erp_supplier_incentive_accruals(company_id,period_start,supplier_id,program_id)
where status<>'reversed';