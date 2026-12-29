# Tax Treatment — Live Schema Audit

**Audit date:** 2026-12-30  
**Scope:** Read-only inspection of the connected Supabase production schema and GitHub Actions verification.  
**Important:** This document is an audit record, not a replayable SQL migration. It intentionally contains no company UUIDs, customer data, item data, or seed statements.

## Verified live database state

- `public.erp_tax_treatment_classes` exists with company/activity-scoped tax class definitions.
- `public.erp_tax_treatment_category_map` exists and maps a company/category pair to a tax class.
- `public.erp_items` has tax classification, VAT, table-tax rate, fixed table-tax amount, collection unit, source, and effective-date fields.
- Live item counts at audit time: **1,776 total; 1,776 linked to a tax class; 0 unlinked**.
- Active tax classes: **13**.
- Category-to-tax mappings: **315**.
- Item status distribution: **1,193 taxable; 578 exempt; 5 under review**. The five under-review items are linked to a class but remain explicitly flagged for legal/product-description review; they are not counted as confirmed taxable or exempt.

## Tax-class table columns

`erp_tax_treatment_classes`:
- `id`, `company_id`, `activity_code`, `tax_code`, `tax_name`
- `tax_status`, `vat_rate`, `table_tax_rate`, `table_tax_amount`, `collection_unit`
- `legal_reference`, `effective_from`, `effective_to`, `notes`, `is_active`
- `created_at`, `updated_at`

Important constraints observed:
- Tax status is limited to `taxable` or `exempt`.
- VAT rate, table-tax rate, and fixed table-tax amount cannot be negative.
- Unique company/tax-code and company/activity/tax-name keys.
- Activity code references `activity_types(code)`; company references `erp_companies(id)`.

## Category mapping table

`erp_tax_treatment_category_map` columns:
- `id`, `company_id`, `category_id`, `tax_classification_id`, `created_at`
- Unique key on `(company_id, category_id)`.
- Foreign keys to company, item category, and tax class.
- Tax-class deletion is restricted while mapped; company/category relationships follow the live FK definitions.

## Observed access policies

Only authenticated users are listed in the observed policies:
- Tax classes: company-member SELECT; owner/admin/accountant/manager INSERT and UPDATE; owner/admin DELETE.
- Category map: company-member SELECT; owner/admin/accountant/manager ALL.
- This audit records the current policies; it does not modify or replace them.

## Observed item trigger

`erp_items_apply_tax_treatment_trigger` runs BEFORE INSERT or UPDATE OF `company_id, category_id, tax_classification_id, base_unit` and calls `erp_items_apply_tax_treatment()`.

The live function:
- Validates the selected active category belongs to the same company.
- Inherits a mapped tax class, or the activity's default TXC class when no mapping is present.
- Validates company and activity alignment for the tax class.
- Copies tax status, VAT rate, table-tax rate, fixed amount, collection unit, legal source, and effective date to the item.
- Rejects fixed-per-kg or fixed-per-liter treatment when the item's base unit does not match the collection unit.

The live item table also retains its other independent category, hierarchical-code, updated-at, and referenced-delete triggers.

## Migration provenance gap

The live Supabase migration history includes these tax-treatment migrations:

- `20261229134124 add_activity_tax_treatment_classes_and_assign_items`
- `20261229134150 default_tax_treatment_for_new_items`
- `20261229134527 enforce_tax_treatment_on_all_item_writes`
- `20261229134653 support_fixed_unit_tax_amounts_on_items`
- `20261229134754 validate_fixed_tax_unit_against_item_base_unit`
- `20261229145912 attach_automatic_tax_treatment_trigger_to_items`
- `20261229145938 consolidate_item_tax_treatment_trigger`

The audit also found earlier item-tax breakdown/document migrations in the live history:
- `20261228035817 add_item_tax_breakdown_fields`
- `20261228040800 persist_item_tax_breakdown_on_documents`

**Repository limitation:** the corresponding tax migration SQL files were not present in the inspected GitHub `main` tree. The live database is therefore ahead of the repository's replayable migration history for this feature. This audit does not fabricate replacement historical migrations or claim a fresh database can be reconstructed from this document. The original migration SQL should be recovered from an authoritative source before creating a replayable migration chain.

## Verification recorded on 2026-12-30

For commit `d81cad0cb8f858fa55af9b7c5705fcd1dc4eca5a`:
- ZED End-to-End Tests: successful; **119 Playwright tests passed**, including all 8 `tests/tax-calculation.spec.ts` cases.
- GitHub Pages build and deploy: successful.
- Free SQL Acceptance - Operational Returns: successful.
- Supplier Incentive SQL Acceptance: successful.

No production rows were inserted or updated for this audit. Earlier transactional tax-trigger checks were rolled back. No RLS/Auth changes or destructive database operations were performed.
