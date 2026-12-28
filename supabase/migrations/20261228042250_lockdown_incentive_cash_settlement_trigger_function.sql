revoke all on function public.erp_supplier_incentive_apply_posted_cash_settlement() from public, anon, authenticated;
comment on function public.erp_supplier_incentive_apply_posted_cash_settlement()
is 'Internal trigger-only function. Direct execution is revoked from API roles.';
