# Tax Treatment — Live Schema Audit

**Audit date:** 2026-12-30 (refreshed after latest catalog and CI checks)  
**Scope:** Read-only inspection of the connected Supabase production schema and GitHub Actions verification.  
**Important:** This document is an audit record, not a replayable SQL migration. It intentionally contains no company UUIDs, customer data, item data, or seed statements.

## Verified live database state

- `public.erp_tax_treatment_classes` exists with company/activity-scoped tax class definitions.
- `public.erp_tax_treatment_category_map` exists and maps a company/category pair to a tax class.
- `public.erp_items` has tax classification, VAT, table-tax rate, fixed table-tax amount, collection unit, source, and effective-date fields.
- Latest live item counts (2026-12-30): **2,162 total; 2,162 linked to a tax class; 0 unlinked**.
- Latest item status distribution (2026-12-30): **1,581 taxable; 581 exempt; 0 under review**. The five formerly under-review Lifebuoy solid bath-soap and liquid hand-wash SKUs were reviewed against Law 149/2026 and the Egyptian Tax Authority's clarification that household-use soap and industrial detergents are subject to the standard 14% rate; they now inherit the active general VAT class `TXC01001`.
- Active tax classes: **13**.
- Category-to-tax mappings: **317**.
- Referential integrity audit after the latest category mapping and item updates: **0** item/company mismatches, **0** item/activity mismatches, **0** item/category-map mismatches, **0** invalid TXC code formats, and **0** unlinked items.
- No items currently have a positive fixed table-tax amount; the fixed-amount calculation path is covered by automated unit tests but is not currently exercised by a live item.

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

## Invoice calculation and persistence follow-up

A read-only review of the current application and live database RPC definitions confirmed:
- `src/LiveDocumentsWorkspace.tsx` loads item tax status, VAT rate, table-tax rate, fixed amount, collection unit, and selectable unit conversion factors.
- Line tax calculation is delegated to `calculateLineTax` and keeps VAT and table tax as separate amounts before combining the line tax total.
- Non-tax sales invoices suppress tax through the explicit `taxEnabled` flag; purchase documents continue to calculate the item treatment supplied by the item record.
- The save payload persists `tax_status`, `vat_rate`, `table_tax_rate`, `vat_amount`, `table_tax_amount`, and `tax_amount` to the line-creation RPC.
- The live `erp_add_operational_document_lines_v2` function persists the separate tax breakdown fields to both sales and purchase lines. The base line RPC writes the combined tax amount to `tax_amount` and includes it in the line total.
- Sales invoice header totals persist `tax_total`, `vat_total`, and `table_tax_total`. Non-invoice document headers also receive VAT and table-tax totals after line creation.

This was a static source/function review, not a new production invoice transaction or a new end-to-end test run. No invoice data was created or modified during this review.
## Migration source recovery

The live Supabase migration history includes these tax-treatment migrations:

- `20261229134124 add_activity_tax_treatment_classes_and_assign_items`
- `20261229134150 default_tax_treatment_for_new_items`
- `20261229134527 enforce_tax_treatment_on_all_item_writes`
- `20261229134653 support_fixed_unit_tax_amounts_on_items`
- `20261229134754 validate_fixed_tax_unit_against_item_base_unit`
- `20261229145912 attach_automatic_tax_treatment_trigger_to_items`
- `20261229145938 consolidate_item_tax_treatment_trigger`

A subsequent live migration, `20261230003206 increase_item_unit_conversion_precision`, expanded `erp_item_units.conversion_factor` to `numeric(18,12)`. A live schema read confirmed that precision. This matters to fixed-per-unit / per-kg / per-liter tax calculations because the tax helper multiplies the selected quantity by the selected unit's conversion factor. The latest application E2E workflow completed successfully after this migration. Two explicit automated tests were subsequently added for a 12-decimal conversion-factor edge case and fixed-per-liter conversion.

The audit also found earlier item-tax breakdown/document migrations in the live history:
- `20261228035817 add_item_tax_breakdown_fields`
- `20261228040800 persist_item_tax_breakdown_on_documents`

**Recovered and restored:** the original SQL statements were retrieved directly from `supabase_migrations.schema_migrations` in the live Supabase project, then restored as the ten timestamped files under `supabase/migrations/` in ZED-App. Each restored file was compared against its exact live-ledger `statements` value; all ten comparisons passed byte-for-byte (including the company-specific data migration as originally recorded). No SQL was rewritten or invented. The repository now contains the original historical migration sequence for the tax breakdown, tax classes/category mappings, item defaults, enforcement trigger, fixed-unit tax support, trigger consolidation, and 12-decimal unit conversion precision.

## Verification recorded on 2026-12-30

For commit `d81cad0cb8f858fa55af9b7c5705fcd1dc4eca5a`:
- ZED End-to-End Tests: successful; **119 Playwright tests passed**, including all 8 `tests/tax-calculation.spec.ts` cases.
- GitHub Pages build and deploy: successful.
- Free SQL Acceptance - Operational Returns: successful.
- Supplier Incentive SQL Acceptance: successful.

This follow-up made a narrowly scoped production-data correction: two existing category-to-tax mappings were added for the solid bath-soap and liquid hand-wash categories, and the five previously under-review items were assigned the existing active general VAT class. The database trigger populated the 14% VAT rate, zero table-tax rates/amounts, legal source, and effective date (2026-07-29). No item units, conversion factors, prices, barcodes, visibility flags, or other item fields were changed. No RLS/Auth changes, schema changes, or destructive database operations were performed. Earlier transactional tax-trigger checks were rolled back.


## Official legal-source follow-up

The Egyptian Tax Authority's current VAT legislation index lists Law 149/2026 and a separate official **erratum** for Laws 149, 150, and 151 of 2026. The Ministry of Finance's published Law 149/2026 states that it was published in Official Gazette issue 30 (bis A) on 28 July 2026, cancels schedule serials 8 and 10, and takes effect the day after publication (29 July 2026). The ETA's published clarification states that household-use soap and industrial detergents are subject to the standard 14% VAT rate. The erratum appears in Official Gazette issue 32 (bis), dated 8 August 2026, pages 7–8. It must be included in the legal review before tax-class rates or descriptions are treated as final. The initial review did not identify a reason to change the current food-item classifications solely from the erratum's listing; the relevant provisions should be checked against the complete Gazette text.

- ETA VAT legislation index: https://www.eta.gov.eg/ar/content/qwanyn-aldrybt-ly-alqymt-almdaft
- Official Gazette erratum PDF: https://eta.gov.eg/sites/default/files/2026-08/law.no_.149.150.151.of_.2026.retractation.pdf
- Ministry of Finance Law 149/2026 official Gazette PDF: https://media.mof.gov.eg/mof-prd/qanwn_rqm_149_lsnt_2026_btedyl_bed_ahkam_qanwn_aldrybt_ela_alqymt_almdaft_alsadr_balqanwn_rqm_67_lsnt_2016_1740f9dc17.pdf
- ETA clarification on household-use soap and industrial detergents: https://www.incometax.gov.eg/ar/news/altws-fy-altshylat-aldrybyt-wdm-alqtaat-alhywyt

## Latest CI verification

Latest tested source commit: `b597f8c6b8c8b632e0a2dd4463e2fbd7fd775a15`.
- ZED End-to-End Tests: **success**, run `52659698167`; build and consolidated browser suite passed with the two added conversion precision cases.
- Free SQL Acceptance - Operational Returns: **success**, run `52659698143`.
- Supplier Incentive SQL Acceptance: **success**, run `52659698179`; withholding, cash-posting integration, and actual supplier incentive RPC end-to-end checks passed.
- GitHub Pages deployment: **success**, run `52659698150`; test, build, and deploy jobs all completed successfully.

The earlier 119-test Playwright result, including the original 8 tax calculation tests, belongs to code commit `d81cad0cb8f858fa55af9b7c5705fcd1dc4eca5a`. The latest successful E2E run includes the subsequently added unit conversion precision cases. The two new test cases are committed in `tests/tax-calculation.spec.ts`.

## Final live-data integrity check

On 2026-12-30 the live database returned 2,162 items, all 2,162 linked to a tax class; 1,581 taxable, 581 exempt, and zero under review. Active tax classes: 13. Category mappings: 317. Integrity checks returned zero unlinked items, zero missing tax-class rows, zero company mismatches, zero category/activity mismatches, zero mapping mismatches, and zero invalid TXC codes. The live `erp_item_units` table contained 3,136 active unit rows, zero non-positive conversion factors, and 72 factors that require more than six decimal places; the conversion factor column is `numeric(18,12)`.

## Scope exclusions and final status

The Supabase project-wide advisor scan returned existing warnings for SECURITY DEFINER RPC execute grants, Auth leaked-password protection, RLS init-plan performance, and multiple permissive policies. These findings span unrelated ERP and Auth surfaces. They were not changed as part of this tax-treatment task because the approved scope excludes RLS/Auth policy changes. They are not evidence that the tax mapping integrity checks failed.

Tax migration provenance is now closed: all ten original SQL migration files have been restored from the authoritative live migration ledger and verified byte-for-byte. A fresh-database reset/replay was intentionally not run against production because that would be destructive; the source chain is restored, while replay on a disposable clean database remains a separate validation step. No production data, RLS, Auth, or existing unit conversion values were reset or altered by this source recovery.


## Source recovery verification (2026-12-30)

Restored exact migration files: 10/10. Every GitHub file content matched the corresponding live `supabase_migrations.schema_migrations.statements` payload byte-for-byte. Latest source commit containing the complete restored chain: `9414d82803d318ec578d49dc3ca9873def0b2abd`. CI workflows were automatically queued for that commit at the time of this documentation update; final results must be recorded after they complete. The last fully successful application/test/deploy commit before the migration-source restoration was `b597f8c6b8c8b632e0a2dd4463e2fbd7fd775a15`.


## Final follow-up audit — 2026-12-30

A second live audit found two recently added item categories whose items already carried a consistent active tax class but whose category-level inheritance rows had not yet been created. The categories were **حلوى جيلي ومضغ** (131 items) and **لبان مغلف** (52 items). Each category had one uniform existing treatment across its items: active general VAT class `TXC01001`, taxable, VAT 14%, and zero table-tax rate. Two category mapping rows were therefore inserted by copying the existing uniform class assignment; no item tax values were altered.

Post-change read-only verification returned:
- **2,508** total items; **2,508/2,508** linked to an active tax-class reference.
- **0** under-review items; **0** missing tax sources; **0** missing effective dates.
- **13** active tax classes and **319** category mappings.
- **0** items without a category mapping (for items with a category); **0** invalid/non-positive active unit conversion factors.
- **3,523** active item-unit rows.
- Item tax distribution: **1,926 taxable** (1,397 at 14% VAT with no table tax; 34 at 14% VAT plus 0.5% table tax; 495 at 14% VAT plus 5% table tax) and **582 exempt**.

The current GitHub Actions workflows for final source commit `c30f715d1e7c544ebaa3d59a25760a9d62a081f7` all completed successfully:
- ZED End-to-End Tests: run `52662991288` — success.
- Supplier Incentive SQL Acceptance: run `52662991268` — success.
- Free SQL Acceptance - Operational Returns: run `52662991296` — success.
- Deploy ZED to GitHub Pages: run `52662991382` — success.

No Supabase development branches currently exist. A clean migration replay on a disposable branch was not created because Supabase development branches can incur compute charges; no new billing or paid resources were authorized. Production was not reset. The legal classification of individual products still requires a competent Egyptian tax professional's confirmation against the complete current legislation, schedules, and the official 2026 erratum. Database completeness (all items linked and sourced) is not a substitute for that product-by-product legal opinion.


## Legal classification gap discovered in deeper category audit — 2026-12-30

A deeper read-only review of all 13 active tax-class definitions and the 319 live category mappings found that technical completeness must not be confused with legal validation. Only four classes currently carry mapped items:
- `TXC01001`: general VAT 14% — 172 mapped categories / 1,397 items.
- `TXC01002`: exempt food products — 116 mapped categories / 582 items.
- `TXC01003`: food oils/fats — 0.5% schedule tax — 11 mapped categories / 34 items.
- `TXC01004`: snacks/flour/potato processed products — 5% schedule tax — 20 mapped categories / 495 items.
- `TXC01005`: bread exempt — currently 0 mapped categories / 0 items.
- The remaining eight activity-specific general-rate classes currently have no category mappings or items.

The current class legal references for the 0.5% and 5% table-tax groups are descriptive summaries, not exact schedule serial/item citations. The 116-category exemption group also contains many different product families; a category label alone cannot prove that every brand/SKU/formulation/packaging variant meets the precise statutory exemption description. Likewise, broad categories such as biscuits, wafers, pastries and snacks require matching against the exact table wording and product characteristics. This is now the principal unresolved correctness risk.

The official Gazette copy of Law 149/2026 confirms:
- General VAT remains 14% (Article 1, amending Article 3).
- Exemption-list items 19, 20, 28, 32, 35 and 36 were replaced (Article 2).
- Natural gas was added to the schedule at EGP 20 per 1,000 cubic feet (Article 3).
- Schedule-tax serials 8 and 10 were repealed (Article 4).
- The law takes effect the day after publication (Article 5).
The official Gazette corrigendum dated 8 August 2026 corrects wording in Article 28 bis concerning the medical equipment suspension period and the phrase “in حكم الأجهزة الطبية”; it does not itself provide product-by-product food exemption classifications. The official Egyptian Customs Authority tariff circular 48/2026 transmits this corrigendum.

Therefore, the remaining closeout is not another blanket SQL update. It is a SKU-level legal evidence matrix for all 2,508 items: exact statutory annex/article/serial, product description/ingredients/use and relevant packaging/unit, effective date, decision/reviewer, and confidence. Items that cannot be resolved from the statutory text and authoritative ETA guidance must be marked “requires tax-professional confirmation” rather than assigned a guessed rate. No mass tax changes were made during this review.

Official primary references checked:
- ETA VAT legislation index: https://eta.gov.eg/ar/content/qwanyn-aldrybt-ly-alqymt-almdaft
- Official Gazette Law 149/2026 copy hosted by Egyptian Customs Authority: https://customs.gov.eg/Upload/ECAAdminace/ECAAdminace004722645.pdf
- Official Gazette corrigendum, issue 32 (bis), 8 August 2026, hosted by Egyptian Customs Authority: https://customs.gov.eg/Upload/ECAAdminace/ECAAdminace264310747.pdf
- Ministry of Finance legal notice states that its online text is for guidance and the Official Gazette is the sole legal reference: https://mof.gov.eg/ar/legislation/legislation-6a731e1163496600085dd856

**Status:** Technical/data completeness is verified on the live database. Product-level legal correctness and clean disposable-database migration replay remain open; do not label the entire tax project “100% legally complete” until those two gates are closed.
