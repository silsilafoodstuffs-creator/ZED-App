alter table public.erp_sales_documents add column if not exists vat_total numeric(14,2) not null default 0, add column if not exists table_tax_total numeric(14,2) not null default 0;
alter table public.erp_purchase_documents add column if not exists vat_total numeric(14,2) not null default 0, add column if not exists table_tax_total numeric(14,2) not null default 0;
alter table public.erp_sales_lines add column if not exists tax_status text not null default 'under_review', add column if not exists vat_rate numeric(7,4) not null default 0, add column if not exists table_tax_rate numeric(7,4) not null default 0, add column if not exists vat_amount numeric(14,2) not null default 0, add column if not exists table_tax_amount numeric(14,2) not null default 0;
alter table public.erp_purchase_lines add column if not exists tax_status text not null default 'under_review', add column if not exists vat_rate numeric(7,4) not null default 0, add column if not exists table_tax_rate numeric(7,4) not null default 0, add column if not exists vat_amount numeric(14,2) not null default 0, add column if not exists table_tax_amount numeric(14,2) not null default 0;
DO $$ BEGIN
 IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='erp_sales_lines_tax_status_check') THEN ALTER TABLE public.erp_sales_lines ADD CONSTRAINT erp_sales_lines_tax_status_check CHECK (tax_status IN ('taxable','exempt','under_review')); END IF;
 IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='erp_purchase_lines_tax_status_check') THEN ALTER TABLE public.erp_purchase_lines ADD CONSTRAINT erp_purchase_lines_tax_status_check CHECK (tax_status IN ('taxable','exempt','under_review')); END IF;
 IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='erp_sales_lines_vat_rate_check') THEN ALTER TABLE public.erp_sales_lines ADD CONSTRAINT erp_sales_lines_vat_rate_check CHECK (vat_rate BETWEEN 0 AND 100); END IF;
 IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='erp_sales_lines_table_tax_rate_check') THEN ALTER TABLE public.erp_sales_lines ADD CONSTRAINT erp_sales_lines_table_tax_rate_check CHECK (table_tax_rate BETWEEN 0 AND 100); END IF;
 IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='erp_purchase_lines_vat_rate_check') THEN ALTER TABLE public.erp_purchase_lines ADD CONSTRAINT erp_purchase_lines_vat_rate_check CHECK (vat_rate BETWEEN 0 AND 100); END IF;
 IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname='erp_purchase_lines_table_tax_rate_check') THEN ALTER TABLE public.erp_purchase_lines ADD CONSTRAINT erp_purchase_lines_table_tax_rate_check CHECK (table_tax_rate BETWEEN 0 AND 100); END IF;
END $$;
COMMENT ON COLUMN public.erp_sales_lines.vat_amount IS 'VAT amount captured for this document line at entry time.';
COMMENT ON COLUMN public.erp_sales_lines.table_tax_amount IS 'Table tax amount captured for this document line at entry time.';
COMMENT ON COLUMN public.erp_purchase_lines.vat_amount IS 'VAT amount captured for this document line at entry time.';
COMMENT ON COLUMN public.erp_purchase_lines.table_tax_amount IS 'Table tax amount captured for this document line at entry time.';
