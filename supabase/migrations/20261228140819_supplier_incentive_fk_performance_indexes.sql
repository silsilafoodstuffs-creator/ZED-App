-- Cover foreign-key lookups for supplier incentive workflows.
-- These indexes improve parent-row update/delete checks and joins without changing data,
-- RLS policies, grants, or accounting behavior.

create index if not exists idx_supplier_bonus_receipt_created_by
  on public.erp_supplier_bonus_receipt_links (created_by);

create index if not exists idx_supplier_bonus_receipt_warehouse_id
  on public.erp_supplier_bonus_receipt_links (warehouse_id);

create index if not exists idx_supplier_incentive_cash_accrual_id
  on public.erp_supplier_incentive_cash_settlements (accrual_id);

create index if not exists idx_supplier_incentive_cash_movement_id
  on public.erp_supplier_incentive_cash_settlements (cash_movement_id);

create index if not exists idx_supplier_incentive_cash_created_by
  on public.erp_supplier_incentive_cash_settlements (created_by);

create index if not exists idx_supplier_incentive_cash_wht_account
  on public.erp_supplier_incentive_cash_settlements (withholding_account_id);

create index if not exists idx_supplier_incentive_cash_wht_journal
  on public.erp_supplier_incentive_cash_settlements (withholding_journal_entry_id);
