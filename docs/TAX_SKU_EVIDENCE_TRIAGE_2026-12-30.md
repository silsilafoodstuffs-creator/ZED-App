# VAT SKU evidence triage — 2026-12-30

## Purpose and safety boundary

This is a read-only follow-up to `TAX_SKU_LEVEL_LEGAL_REVIEW_2026-12-30.md`, based on a fresh query of live Supabase project `teitsopmhruczplwlwgn` on 2026-12-30. No production records, tax classes, category mappings, RLS, or Auth settings were changed.

A product page or marketing description is not an ingredient declaration, manufacturing specification, tax invoice, or ETA ruling. No tax reclassification is approved by this triage.

## Fresh live candidate reconciliation

A focused live query returned 24 records across five review families:

| Review family | Live records | Active | Current exempt | Current taxable | Notes |
|---|---:|---:|---:|---:|---|
| Composite coffee / cappuccino | 6 | 4 | 4 | 2 | Two inactive McVitie's cappuccino biscuit SKUs already carry 14% VAT + 5% schedule; four Abu Auf cappuccino sachets are currently exempt. |
| Ready-to-eat popcorn | 9 | 9 | 8 | 1 | Eight Abu Auf flavoured popcorn SKUs are exempt; one Flamenco sweet-corn/peanut snack is 14% + 5% schedule. |
| Nut spreads / associated products | 6 | 5 | 4 | 2 | Four Abu Auf nut-butter jars are exempt; one oat bar with almond butter is 14% only; one Chio peanut-butter wafer roll is 14% + 5% schedule. |
| Granola / muesli | 2 | 2 | 2 | 0 | Abu Auf granola and muesli are currently exempt. |
| Mastic | 1 | 1 | 1 | 0 | Rehana mastic is currently exempt. |
| **Total** | **24** | **21** | **19** | **5** | Current database states are recorded, not endorsed as final legal conclusions. |

The previous triage used 8 composite-coffee and 4 nut-spread candidates. The refreshed query finds 6 coffee records and 6 nut-spread/associated records. The overall focused queue remains 24, but the group membership is corrected to the live result above. This supersedes the older group split for this queue.

### Candidate-level records (item code — current DB state)

**Composite coffee**
- `Itm010502050254005` — كابتشينو أبو عوف كلاسيك 18 جم — active, exempt.
- `Itm010502050254006` — كابتشينو أبو عوف بالبندق 18 جم — active, exempt.
- `Itm010502050254007` — كابتشينو أبو عوف موكا 18 جم — active, exempt.
- `Itm010502050254008` — كابتشينو أبو عوف فانيليا 18 جم — active, exempt.
- `Itm010601020451009` — ماكفيتيز دايجستف ثينز كابتشينو 150 جم — inactive, 14% + 5% schedule.
- `Itm010601020504014` — مكفيتيز دايجستف ثينز كابتشينو 150 جم — inactive, 14% + 5% schedule.

**Ready-to-eat popcorn**
- `Itm010805040254002` — فشار أبو عوف كاندي كرنش 80 جم — active, exempt.
- `Itm010805040254004` — فشار أبو عوف بالثوم والزبدة 35 جم — active, exempt.
- `Itm010805040254005` — فشار أبو عوف كولا لوكا 80 جم — active, exempt.
- `Itm010805040254006` — فشار أبو عوف بالكراميل 100 جم — active, exempt.
- `Itm010805040254007` — فشار أبو عوف بالكراميل المملح 100 جم — active, exempt.
- `Itm010805040254008` — فشار أبو عوف بالكراميل والشوكولاتة 100 جم — active, exempt.
- `Itm010805040254009` — فشار أبو عوف بالكراميل والقرفة 100 جم — active, exempt.
- `Itm010805040254010` — فشار أبو عوف بالقرفة والتفاح 100 جم — active, exempt.
- `Itm010702010167001` — فلامنكو فشار ذرة حلو بالفول السوداني 60 جم — active, 14% + 5% schedule.

**Nut spreads and associated products**
- `Itm010703010254002` — بار شوفان أبو عوف بالشوكولاتة وزبدة اللوز 55 جم — active, 14% only.
- `Itm010608010523004` — تشيو تشيو ويفر رولز زبدة فول سوداني 18 جم — inactive, 14% + 5% schedule.
- `Itm011003010254001` — زبدة فستق أبو عوف 180 جم — active, exempt.
- `Itm011003010254002` — زبدة لوز أبو عوف 180 جم — active, exempt.
- `Itm011003010254003` — زبدة لوز أبو عوف 330 جم — active, exempt.
- `Itm011003010254004` — زبدة فول سوداني بالشوكولاتة أبو عوف 330 جم — active, exempt.

**Granola / muesli**
- `Itm010805020254003` — جرانولا أبو عوف الأصلية 350 جم — active, exempt.
- `Itm010805020254002` — ميوسلي أبو عوف بالشوفان والمكسرات والفواكه المجففة 450 جم — active, exempt.

**Mastic**
- `Itm011604010021001` — مستكة ريحانة 20 جم — active, exempt.

## Manufacturer evidence found

The official Abu Auf site supplies useful product-identity evidence, but the pages do not consistently provide full ingredient panels or manufacturing details:

- Abu Auf's official granola page identifies ingredients as oats, coconut, cinnamon and flaxseed: https://www.abuauf.com/en/products/crispy-granola-original-400-gm
- Abu Auf's official peanut-butter page describes natural ingredients but does not expose a complete quantitative ingredient declaration in the retrieved page: https://www.abuauf.com/en/products/peanut-butter-330-gm
- Abu Auf's official catalogue lists four cappuccino variants and separate 2-in-1 / 3-in-1 instant coffee products, but the retrieved catalogue does not disclose complete formulations: https://www.abuauf.com/en/category/coffee-beverage and https://www.abuauf.com/en/category/instant-coffee
- Abu Auf's protein peanut-butter snack page expressly describes rice protein and semolina, useful product identity evidence but not a full ingredient declaration: https://www.abuauf.com/en/products/protein-snacks-peanut-butter-35-40-gram
- Rehana's official site lists mastic under its spices range; however, the retrieved product/category copy contains a likely template mismatch (the description mentions turmeric). Treat this as product-category evidence only, not proof of exact composition: https://rehanaproducts.com/en/categories/spices and https://rehanaproducts.com/en/home

These sources narrow the evidence request but do not by themselves authorize any change in tax treatment.

## Legal-source update

The ETA VAT-law index, checked on 2026-12-30, lists both Law 149/2026 and an official corrigendum dated 8 August 2026. The corrigendum's scanned pages correct material errors and cross-references in the published 2026 legislation. Review of the visible corrections did not reveal a change to the food exemption items or schedule serials used in this SKU review. Official references:
- ETA legislation index: https://www.eta.gov.eg/ar/content/qwanyn-aldrybt-ly-alqymt-almdaft
- Law 149/2026 official PDF: https://eta.gov.eg/sites/default/files/2026-08/law.no_.149.of_.2026.pdf
- Official corrigendum PDF: https://eta.gov.eg/sites/default/files/2026-08/law.no_.149.150.151.of_.2026.retractation.pdf
- ETA Law 67/2016 English translation: https://eta.gov.eg/sites/default/files/2024-02/Law-english-no.67-2016.pdf.pdf

The Ministry of Finance page states that its online legislation text is guidance and the Official Gazette is the sole legal reference. Use the Official Gazette text and ETA-published material as primary sources; secondary tax summaries are corroboration only.

## Fastest defensible closure method

1. Send one consolidated request to each manufacturer/importer for the exact SKU list: signed ingredient declaration (descending order), product specification, process description, and the supplier's Egyptian VAT/schedule-tax treatment on a recent tax invoice.
2. Use barcode/SKU matching to prevent substituting evidence for a similarly named product or different package.
3. Apply a deterministic decision matrix: exact statutory wording match + composition/process proof + current effective date + reviewer sign-off.
4. Mark each SKU as `verified`, `needs ETA written ruling`, or `insufficient manufacturer evidence`. Never convert missing evidence into an assumed exemption or schedule-tax conclusion.
5. Make tax-class changes only in a reviewed, reversible batch after approval, then rerun item, category-map, invoice-calculation, persistence and CI tests.

## Completion accounting (2026-12-30)

| Workstream | Status |
|---|---:|
| Live inventory and tax-link reconciliation (2,630 items) | 100% of defined integrity checks passed |
| Current statutory source review for the relevant food items and 2026 amendments/corrigendum | 100% of identified source set reviewed; not a substitute for tax counsel |
| Active schedule SKU enumeration (34 at 0.5%, 58 at 5%) | 100% enumerated |
| Focused 24-record ambiguity queue | 100% identified and reconciled to current DB tax state |
| Manufacturer formulation evidence for all 24 | Not complete; evidence remains partial |
| Written ETA/tax-professional determinations for ambiguous cases | Not complete |
| Approved production tax corrections and post-change tests | Not started; intentionally blocked pending evidence/approval |

**Overall legal completion is not 100%.** The audit, statutory-source and candidate-identification work is complete for the defined scope, but ingredient-level evidence and professional/ETA decisions remain external dependencies. Production tax data remains unchanged.


## Live-database correction — final refresh on 2026-12-30

A subsequent live query after the first triage found **2,659 items**, not 2,630. The extra 29 records are inactive items assigned to the general 14% class; active inventory remains 1,558. Current reconciled class totals:

| Tax code | Treatment | Total | Active | Inactive |
|---|---|---:|---:|---:|
| TXC01001 | VAT 14%, no schedule tax | 1,467 | 992 | 475 |
| TXC01002 | Exempt | 582 | 474 | 108 |
| TXC01003 | VAT 14% + schedule 0.5% | 34 | 34 | 0 |
| TXC01004 | VAT 14% + schedule 5% | 576 | 58 | 518 |
| **Total** | | **2,659** | **1,558** | **1,101** |

The 29 additional records are therefore a historical/inactive general-rate catalog addition, not an increase in active 0.5% or 5% items.

### Re-run integrity checks

| Check | Latest result |
|---|---:|
| Total items | 2,659 |
| Missing tax class | 0 |
| Broken tax-class link | 0 |
| Item tax fields inconsistent with linked class | 0 |
| Missing tax source | 0 |
| Missing tax effective date | 0 |
| Items without category | 0 |
| Items missing company/category tax mapping | 0 |
| Active items | 1,558 |
| Active 0.5% items | 34 |
| Active 5% items | 58 |

**Important provenance correction:** 87 items are missing `source_url`; all 87 are active general-14% items. The earlier 100% source-field statement applied to the 1,192 items in the exempt / 0.5% / 5% review scope, not to every item in the full 2,659-item catalog. Missing URLs do not mean missing tax source/effective date. This is a catalog-provenance gap to resolve separately; it does not change the zero missing tax-source/date integrity results.

The 29 new records and 87 missing source URLs must not be silently folded into the prior legal candidate totals. The focused 24-record queue above is still the currently identified name-based ambiguity queue, not proof that no other SKU needs review.


## Risk-based review of all 92 active schedule-tax SKUs — live refresh

A fresh grouping of the live 34 active 0.5% items and 58 active 5% items was completed by product category. This makes the next evidence request smaller and more precise.

### 0.5% schedule tax — 34 active SKUs

| Product family | Count | Legal evidence gap |
|---|---:|---|
| Corn oils | 10 | Verify 100% edible corn oil vs blends/additives; aerosol SKU needs propellant/carrier details |
| Sunflower oils | 7 | Verify composition and edible use |
| Mixed/frying oils | 4 | Highest priority: identify every oil component and blend proportions |
| Vegetable ghee | 13 | Highest priority: verify whether vegetable fat/oil, hydrogenated fat, milk fat, or a blend; brand/flavour wording is not enough |
| **Total** | **34** | |

All 34 are currently stored as VAT 14% + 0.5% schedule tax. That is the recorded DB state, not independent proof that each SKU meets the exact statutory description. Serial 3 of the attached table covers edible vegetable oils and vegetable ghee; serial 4 separately covers animal/partially or wholly hydrogenated vegetable oils and fats, including specified frozen/purified forms. The distinction makes ingredient declarations and process specs essential.

### 5% schedule tax — 58 active SKUs

| Product family | Count | Legal evidence gap |
|---|---:|---|
| Potato chips | 14 | Strong direct fit to serial 6 (processed potatoes / chips and substitutes), subject to confirming potato base |
| Pretzels | 13 | Confirm flour basis and manufacturing form under serial 5 |
| Biscuits / wafer biscuits | 5 | Confirm dough/flour composition and exact product type under serial 5 |
| Date biscuits / maamoul | 4 | Confirm dough and filling composition under serial 5 |
| Croissants / pastries | 4 | Confirm dough-based pastry identity under serial 5 |
| Cakes / roll cakes | 5 | Confirm flour/dough basis and whether the legal description captures this product form |
| Protein / nut snacks | 4 | Highest priority: product identity alone does not establish flour-based product |
| Puffed corn snacks | 2 | Highest priority: corn puff is not automatically a potato crisp or flour product |
| Baked crisps / bread rolls | 4 | Confirm dough/flour basis and product identity |
| Wafers / wafer rolls | 3 | Confirm wafer dough composition |
| **Total** | **58** | |

The 14 potato chips have the clearest textual route to serial 6. The other 44 are not automatically confirmed by their retail category labels; they require product composition/process evidence against serial 5. This is a prioritization, not a proposed tax change.

## Evidence decision matrix for immediate execution

For each of the 92 active schedule SKUs and 24 focused ambiguity candidates, require:
- Exact manufacturer SKU / EAN barcode and package size.
- Full ingredient declaration (descending order; distinguish vegetable oil, palm oil, milk fat, starch, flour, corn, potato, sugar, flavours and additives).
- Product specification and process (fried, baked, extruded, puffed, hydrogenated, refined, blended, aerosol, etc.).
- Manufacturer/importer declaration of intended product identity and Egyptian tax treatment.
- Recent Egyptian e-invoice/tax invoice showing the supplier's tax treatment (corroboration only; invoice treatment does not override law).
- Reviewer outcome and source timestamp/effective date.

Decision labels:
- `confirmed_by_statutory_text_and_composition`
- `requires_written_ETA_ruling`
- `evidence_incomplete`
- `DB_tax_fields_inconsistent` (currently 0 in live integrity check)

No automatic bulk changes based on category names. The safest accelerated workflow is one manufacturer dossier per brand containing a SKU appendix, rather than 116 separate emails. Group the request by supplier/brand and ask for one signed technical pack covering every listed barcode.

## Updated scope and progress

The full live catalog has 2,659 SKUs; all have a tax class, consistent item/class tax fields, a tax source and effective date, a category, and a category tax mapping. There are 1,558 active SKUs, including 34 active 0.5% and 58 active 5% items. 87 active general-14% SKUs have no product source URL and should be repaired as catalog provenance, but their tax source and effective date are present.

Completed in this pass:
- Reconciled latest live tax distribution and all 2,659 item/class links.
- Rechecked active schedule groups: 34 oil/ghee SKUs and 58 schedule-5/6 SKUs.
- Prioritized 14 potato chips as the clearest serial-6 textual matches and isolated the other 44 schedule-5 candidates for ingredient/process proof.
- Confirmed that the current ETA legal index lists Law 149/2026 and its corrigendum; the Ministry of Finance describes Law 149/2026 as in force and says Official Gazette publication is the controlling legal source.

Not completed and not safely substitutable by automation:
- Manufacturer-signed composition/process packs for all affected SKUs.
- Written ETA rulings for products whose legal category depends on formulation/process interpretation.
- Independent Egyptian tax counsel sign-off and approved production corrections.

**Status:** technical data-integrity audit is 100% complete for the checks listed above. SKU-level legal substantiation is not complete. No production tax records were changed.
