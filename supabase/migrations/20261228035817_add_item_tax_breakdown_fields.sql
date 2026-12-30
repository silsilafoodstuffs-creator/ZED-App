alter table public.erp_items
  add column if not exists tax_status text not null default 'under_review',
  add column if not exists vat_rate numeric(7,4) not null default 0,
  add column if not exists table_tax_rate numeric(7,4) not null default 0,
  add column if not exists tax_source text,
  add column if not exists tax_effective_from date;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'erp_items_tax_status_check' AND conrelid = 'public.erp_items'::regclass) THEN
    ALTER TABLE public.erp_items ADD CONSTRAINT erp_items_tax_status_check CHECK (tax_status IN ('taxable','exempt','under_review'));
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'erp_items_vat_rate_check' AND conrelid = 'public.erp_items'::regclass) THEN
    ALTER TABLE public.erp_items ADD CONSTRAINT erp_items_vat_rate_check CHECK (vat_rate >= 0 AND vat_rate <= 100);
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'erp_items_table_tax_rate_check' AND conrelid = 'public.erp_items'::regclass) THEN
    ALTER TABLE public.erp_items ADD CONSTRAINT erp_items_table_tax_rate_check CHECK (table_tax_rate >= 0 AND table_tax_rate <= 100);
  END IF;
END $$;

COMMENT ON COLUMN public.erp_items.tax_status IS 'Tax classification: taxable, exempt, or under_review; does not replace legacy tax_rate.';
COMMENT ON COLUMN public.erp_items.vat_rate IS 'VAT percentage stored separately from table tax.';
COMMENT ON COLUMN public.erp_items.table_tax_rate IS 'Table tax percentage stored separately from VAT.';
COMMENT ON COLUMN public.erp_items.tax_source IS 'Reference/source used to classify the item tax treatment.';
COMMENT ON COLUMN public.erp_items.tax_effective_from IS 'Effective date of the recorded tax treatment.';
