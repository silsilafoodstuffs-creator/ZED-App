# Live Reconciliation of the 24-SKU Tax Ambiguity Queue — 2026-12-30

## Executive finding

A fresh read-only query against production `erp_items`, joined to `erp_tax_treatment_classes` and `erp_item_categories`, shows that the earlier 24-SKU family counts are **not a reliable SKU-level baseline**. The earlier review grouped 6 composite coffees, 9 popcorns, 6 nut-spread/associated products, 2 granola/muesli and 1 mastic. The live catalogue currently contains different counts and several false-positive/identity traps. The earlier 24-SKU memo must therefore remain a preliminary risk note, not a closed or fully reconciled register.

No production records, tax classes, rates, RLS or Auth settings were changed.

## 1. Verified live findings

### Composite coffee / cappuccino

The correct query must constrain both product wording and the coffee category. It returns **7 active SKUs**, all currently assigned `TXC01002` (exempt):

| Item code | Product | Current status |
|---|---|---|
| Itm010502050254004 | قهوة أبو عوف 3 في 1 18 جم | Active / exempt |
| Itm010502050254005 | كابتشينو أبو عوف كلاسيك 18 جم | Active / exempt |
| Itm010502050254006 | كابتشينو أبو عوف بالبندق 18 جم | Active / exempt |
| Itm010502050254007 | كابتشينو أبو عوف موكا 18 جم | Active / exempt |
| Itm010502050254008 | كابتشينو أبو عوف فانيليا 18 جم | Active / exempt |
| Itm010502050254009 | قهوة أبو عوف 2 في 1 10 جم | Active / exempt |
| Itm010502050254013 | قهوة أبو عوف 3 في 1 علبة 12 ظرف | Active / exempt |

**Correction:** a broad search for “3 في 1” incorrectly pulls two Ariel laundry capsule SKUs and one Dettol cleaner SKU. A broad “cappuccino” search also pulls two McVitie's cappuccino biscuit SKUs, currently inactive and assigned the 5% table-tax class. These are not composite coffee preparations and must not be included in the coffee exemption review.

Required evidence: exact sachet ingredients and quantitative formula (coffee, sugar, dairy/non-dairy creamer, cocoa/flavours), plus manufacturer formulation declaration.

### Popcorn

The live `ذرة فشار` category contains **14 active SKUs**, all currently assigned `TXC01002`:

- Raw kernels / pre-popping corn: ريحانة 500 جم; الضحى 500 جم (two catalogue entries); حاج عرفة 250 جم.
- Ready-to-eat/flavoured Abu Auf popcorn: 10 variants, item codes `Itm010805040254001` through `Itm010805040254010`.

**Correction:** the previous 9-SKU popcorn count is not reconciled to the live category. The category combines raw kernels with finished popped/coated/flavoured snacks; these must be separated. The raw-kernel items should not inherit the legal analysis for ready-to-eat flavoured popcorn, and finished snack treatment cannot be inferred solely from corn as the base ingredient.

Required evidence for finished popcorn: corn percentage, oil/fat type, sugar/coating and seasoning composition, manufacturing steps, and exact package/label. Raw kernel items need evidence of product identity and whether they are unprocessed kernels.

### Nut spreads and associated products

The live name/category match identifies **8 actual nut-spread candidates**, plus one date spread whose hazelnut reference makes it a false-positive for this family:

- Abu Auf active/exempt: pistachio butter 180 جم; almond butter 180 جم and 330 جم; chocolate peanut butter 330 جم.
- Yameez inactive/`TXC01001`: pistachio bites spread 160 جم; pistachio spread 300 جم; hazelnut chocolate spread 300 جم; crunchy hazelnut chocolate spread 160 جم.
- False-positive requiring separate identity review: Abu Auf date spread with hazelnut 230 جم, active `TXC01001`; it is a date-based spread, not automatically a nut butter.

**Correction:** the earlier six-SKU count is not reconciled. Do not transfer the legal treatment of plain nuts to sweetened/chocolate-containing spreads. Obtain full ingredients and quantitative composition for each formulation. Inactive items should remain inactive; this audit does not authorize activation or tax changes.

### Granola / muesli

Two active SKUs remain in scope:
- `Itm010805020254002` — ميوسلي أبو عوف بالشوفان والمكسرات والفواكه المجففة 450 جم.
- `Itm010805020254003` — جرانولا أبو عوف الأصلية 350 جم.

Both currently use `TXC01002`. Obtain cereal/oat, nut, fruit, sweetener, oil and binder percentages, plus roasting/baking/extrusion process.

### Mastic

- `Itm011604010021001` — مستكة ريحانة 20 جم, active, currently `TXC01002`.

Obtain exact identity, food-grade status, composition and intended use (spice/food ingredient versus processed preparation).

## 2. Reconciliation outcome

| Workstream | Prior queue | Live evidence result | Status |
|---|---:|---:|---|
| Composite coffee/cappuccino | 6 | 7 valid coffee-category SKUs; 5 false positives also found by broad wording | Reconcile |
| Popcorn | 9 | 14 active category SKUs: 4 raw-kernel entries + 10 finished popcorn variants | Split raw vs finished |
| Nut spreads / associated | 6 | 8 actual nut-spread candidates + 1 date-spread false positive | Reconcile scope |
| Granola/muesli | 2 | 2 active SKUs | Identity confirmed; formula missing |
| Mastic | 1 | 1 active SKU | Identity/formula missing |

The previous “24” total is therefore **not validated** as a current unique-SKU register. Do not use it as a denominator for legal closure or claim the ambiguous queue is 100% resolved.

## 3. Decisions that can safely be made now

1. Correct the audit scope and prevent false-positive grouping (Ariel/Dettol 3-in-1; McVitie's cappuccino biscuits).
2. Split raw popcorn kernels from finished popcorn snacks.
3. Separate nut butter/spreads from date spread.
4. Preserve all current tax classifications pending evidence and authorized legal review.
5. Request manufacturer declarations and submit exact product schedules to ETA under Article 4 of Law 206/2020 where the statutory scope remains uncertain.

## 4. Explicit blockers to legal closure

The database does not contain the manufacturer-signed formula/process evidence or an ETA written ruling needed to conclude these borderline products. Public catalogue pages, product names, category assignments and a populated `source_url` do not prove quantitative composition or manufacturing process.

Accordingly:
- Production tax-class integrity: previously verified 100% structurally (no missing/broken/inconsistent tax links or missing tax source/effective date).
- SKU ambiguity inventory: **reconciliation reopened** because the earlier 24-SKU family counts did not match the live catalogue.
- Product-by-product legal conclusion: pending manufacturer evidence and/or ETA decision.
- Production reclassification: **not authorized and not performed**.

## 5. Reproducibility

The reconciliation was produced from read-only SQL over:
- `public.erp_items`
- `public.erp_tax_treatment_classes`
- `public.erp_item_categories`

Join keys: `erp_items.tax_classification_id = erp_tax_treatment_classes.id`; `erp_items.category_id = erp_item_categories.id`. Excluded `is_demo_data = true`. No write statements were executed.
