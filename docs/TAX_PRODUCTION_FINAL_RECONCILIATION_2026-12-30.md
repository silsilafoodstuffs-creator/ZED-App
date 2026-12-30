# Production Tax Register — Final Technical Reconciliation Snapshot (2026-12-30)

## Scope

Read-only reconciliation of production `public.erp_items`, joined to `public.erp_tax_treatment_classes` and `public.erp_item_categories`. Demo records excluded. This snapshot supersedes earlier count snapshots for the timestamp of this query. It does not decide disputed legal treatment and does not authorize tax reclassification.

## 1. Live production baseline

| Measure | Live value |
|---|---:|
| Total catalogue items | 2,664 |
| Active | 1,558 |
| Inactive | 1,106 |

| Tax code | Treatment label | Total | Active | Inactive |
|---|---|---:|---:|---:|
| TXC01001 | General VAT 14% | 1,467 | 992 | 475 |
| TXC01002 | Exempt food goods | 582 | 474 | 108 |
| TXC01003 | VAT 14% + schedule 0.5% | 34 | 34 | 0 |
| TXC01004 | VAT 14% + schedule 5% | 581 | 58 | 523 |
| **Total** | | **2,664** | **1,558** | **1,106** |

### Reconciliation correction

The previous snapshot reported 2,659 items and 576 items in TXC01004. The current live query reports 2,664 and 581 respectively. The difference is **five additional inactive items** in TXC01004; active count remains 58. This is a snapshot drift, not evidence of a tax-rate or active-catalogue change. Current TXC01004 records show 523 inactive, all with `created_at` on 2026-12-30; this is a catalogue-data fact and should be retained in the audit trail.

## 2. Active schedule-tax population

| Schedule class | Active SKUs | Missing package description | Missing source URL | Missing barcode |
|---|---:|---:|---:|---:|
| 0.5% (TXC01003) | 34 | 0 | 0 | 34 |
| 5% (TXC01004) | 58 | 0 | 0 | 52 |
| **Total** | **92** | **0** | **0** | **86** |

All 92 active schedule-tax SKUs have a non-empty package description and source URL. This only confirms populated fields, not source quality or the adequacy of evidence. The source-quality audit remains: internal-generated source labels and generic category/brand pages do not establish SKU formulation or manufacturing process. Barcode completion requires physical-pack verification before any database write.

### 0.5% category distribution (34 active)

- Mixed oil: 4
- Corn oil: 10
- Sunflower oil: 7
- Vegetable ghee: 13

### 5% category distribution (58 active)

- Pretzels: 13
- Wrapped biscuits: 3
- Date biscuits / date snacks: 4
- Potato chips: 14
- Croissants / packaged pastries: 4
- Cakes: 5
- Protein snacks: 4
- Puffed corn snacks: 2
- Baked crisps / bread rolls: 4
- Wrapped wafers: 3
- Wafer rolls: 2

The categories are inventory groupings, not standalone legal proof. Highest-priority formulation/process checks remain: mixed oils, all vegetable-ghee formulations, protein/nut bars, puffed corn snacks, baked crisps/rolls, and product identity/process for pastry/cake/wafer lines. Potato chips have the clearest textual match to the schedule entry for processed potatoes, subject to confirming that each SKU is in fact potato-based and its product identity is accurate.

## 3. Rate-field semantics and consistency validation

The item field `tax_rate` stores the combined nominal rate (VAT plus schedule rate), while `vat_rate` and `table_tax_rate` store their separate components. Therefore, comparing `tax_rate` directly with the class VAT component would create a false mismatch.

Live values:
- TXC01001: VAT 14%, schedule 0%, combined `tax_rate` 14%.
- TXC01002: VAT 0%, schedule 0%, combined `tax_rate` 0%.
- TXC01003: VAT 14%, schedule 0.5%, combined `tax_rate` 14.5%.
- TXC01004: VAT 14%, schedule 5%, combined `tax_rate` 19%.

Validation against linked class:
- VAT component mismatches: 0 across all 2,664 items.
- Schedule component mismatches: 0.
- Combined rate mismatches against `vat_rate + table_tax_rate`: 0.
- Tax status mismatches: 0.
- Missing `tax_source`: 0.
- Missing `tax_effective_from`: 0.

This confirms internal arithmetic and link consistency, not whether the assigned legal class is correct for the physical SKU.

## 4. Current closure disposition

### Technically closed from current database evidence
- Live catalogue counts reconciled to 2,664.
- All four tax-class population totals reconciled.
- 92 active schedule-tax SKUs identified.
- Package-description and source-URL fields populated for all 92.
- 86 active schedule-tax SKUs still lack a barcode in the database.
- Tax class links, component rates, combined rates, statuses, tax source and effective date are internally consistent.
- Earlier 24-SKU ambiguity count is superseded by the live SKU-level reconciliation; the actual current scope is the 33-row candidate register, with raw popcorn, finished popcorn and date spread split into distinct families.

### Not legally closable from database/public pages alone
- Manufacturer-signed full ingredients and quantitative formulation.
- Manufacturing process evidence for processed foods and oils/fats.
- Physical package/GTIN verification for missing or uncertain barcodes.
- Written ETA determination for products whose statutory treatment depends on exact composition or process.

## 5. Required actions and safe boundaries

1. Use the live SKU register and the 92-SKU schedule evidence register as the working source of truth for the next manufacturer evidence request.
2. Request full ingredient declarations, percentages, process, exact packaging and GTIN for the affected SKU/formulation.
3. Submit unresolved fact patterns to ETA under Article 4 of Law 206/2020 with the SKU schedule and supporting documents.
4. Only after evidence and legal approval, prepare a separately reviewed production correction script; do not apply it automatically.

**No production write, tax-class update, rate change, barcode update, activation change, RLS/Auth change, or migration was executed for this reconciliation.**

## 6. Query logic

- Excluded demo rows using `i.is_demo_data is not true`.
- Population totals grouped by `erp_tax_treatment_classes.tax_code`.
- Active counts use `erp_items.is_active`.
- Category totals grouped by `erp_item_categories.category_name`.
- Rate consistency compares item `vat_rate`, `table_tax_rate`, `tax_status`, and combined `tax_rate = vat_rate + table_tax_rate` against the linked class.
