# Tax Evidence Source Audit — 2026-12-30

## Scope and method
Read-only inspection of the live Supabase `public.erp_items` and `public.erp_tax_treatment_classes` records. Scope: all 92 active SKUs currently carrying schedule tax (34 at 0.5%, 58 at 5%). No production data was changed.

## Findings

| Evidence flag | SKU count | Meaning |
|---|---:|---|
| Internal generated source label | 33 | Source field identifies an internal Silsila cataloguing batch, not independent manufacturer/retailer evidence. |
| Category / brand listing URL | 39 | URL points to a category or brand landing page, not an exact SKU page. |
| Product-page candidate | 18 | URL resembles a product page, but identity, package size, formulation and process still need verification. |
| Manual source review | 2 | URL does not fit the above patterns; human validation required. |
| **Total** | **92** | Complete row-level register created. |

Barcode gaps: 86/92 (all 34 of the 0.5% group and 52 of the 5% group).

## Interpretation
- The existence of a non-empty `source_url` or `source_name` is not evidence that the exact SKU's formulation or manufacturing process has been established.
- 72/92 records are immediately flagged as lacking an independent SKU-specific source by the above deterministic triage (33 internal-generated labels + 39 category/brand landing URLs).
- The 18 product-page candidates are not accepted as tax evidence automatically. The exact package identity and full composition/process still need review.
- This audit does not conclude that any current tax classification is wrong. It concludes that the evidence register is not yet strong enough to certify the legal classification of all 92 SKUs.

## Deliverable
Row-level CSV, containing the live item ID/code/name, brand, barcode, package description, source fields, tax class and source review flag:

`docs/data/TAX_ACTIVE_SCHEDULE_SKU_EVIDENCE_REGISTER_2026-12-30.csv`

## Required next actions
1. Obtain exact package photos and signed formulation/process declarations from the manufacturer/importer for each SKU.
2. Resolve barcode gaps against the physical package or manufacturer master data; do not fabricate barcodes.
3. Validate each product-page candidate against the exact size/variant in the live record.
4. Complete SKU-level statutory analysis and independent tax-owner approval.
5. Refer unresolved interpretation to ETA through an authorized Article 4 request.
6. Change production classifications only after documentary support and approval, then rerun integrity checks.

## Guardrails
This was a read-only audit. No tax classes, rates, item rows, schema, RLS or Auth settings were modified. The ETA dossier remains a draft unless separately signed, submitted and acknowledged. Legal closure remains OPEN.
