# Tax treatment SKU-level legal review — 2026-12-30

## Scope and method

Read-only audit of the live Supabase production database `teitsopmhruczplwlwgn` on 2026-12-30. No item tax rates, tax classes, category mappings, RLS, Auth, or production records were changed.

This review separates (1) technical/data integrity from (2) legal classification. Product-name pattern flags are triage signals only; they are not legal determinations. Final legal classification requires the actual product composition/ingredients, manufacturing process, tariff/HS classification where relevant, and a current ETA/legal source or written tax opinion.

## Reconciled live inventory counts

The previous audit's inventory counts are stale. The current live count is **2,630 items**, not 2,508. All 2,630 have a valid tax-class link.

| Tax class | Treatment | Items | Active | Inactive |
|---|---:|---:|---:|---:|
| TXC01001 | VAT 14%, no schedule tax | 1,438 | 992 | 446 |
| TXC01002 | Exempt | 582 | 474 | 108 |
| TXC01003 | VAT 14% + schedule 0.5% | 34 | 34 | 0 |
| TXC01004 | VAT 14% + schedule 5% | 576 | 58 | 518 |
| **Total** | | **2,630** | **1,558** | **1,072** |

The difference against the earlier snapshot is +122 items overall: +41 in general 14% and +81 in schedule 5%. Do not reuse the earlier 2,508 / 495 figures.

## Current technical integrity checks

| Check | Live result |
|---|---:|
| Items without tax classification | 0 |
| Broken tax-class references | 0 |
| Item tax fields inconsistent with linked class (status/VAT/schedule rate) | 0 |
| Category tax mappings | 319 |
| Items with category but no company/category tax mapping | 0 |
| Active item units with non-positive conversion factor | 0 |
| Missing item tax source | 0 |
| Missing item tax effective date | 0 |

Technical completeness is verified for these checks. This does not prove that each SKU's legal treatment is correct.

## Legal basis verified

The Egyptian Tax Authority's VAT-law index publishes Law 149/2026 and the corrigendum. The Ministry of Finance's Law 149 page expressly says its online text is guidance and the Official Gazette is the sole legal reference.

- VAT Law 67/2016 exemption list includes, among other items: milk and dairy products; infant foods; tea, sugar and coffee powder; mill products subject to the stated flour exceptions; bread; qualifying macaroni; meat/fish products; natural agricultural products; tahini/halva/honey; qualifying locally processed vegetables/fruits subject to exceptions; and processed legumes, grains, table salt and spices.
- The attached schedule's serials 3 and 4 cover specified edible vegetable oils and animal/vegetable fats at 0.5%.
- Schedule serials 5 and 6 cover crisps, products made from flour, pastries from dough (except bread), and processed potatoes at 5%.
- Law 149/2026 repealed schedule serials 8 (gypsum) and 10 (household soap/detergents); it does not itself resolve food SKU classifications.

Sources:
- Egyptian Tax Authority VAT legislation index: https://www.eta.gov.eg/ar/content/qwanyn-aldrybt-ly-alqymt-almdaft
- Official VAT Law 67/2016 PDF hosted by ETA: https://portal.eta.gov.eg/sites/default/files/2024-03/vat-law_no.67-2016.pdf
- Ministry of Finance Law 149/2026 page and legal-reference disclaimer: https://mof.gov.eg/ar/legislation/legislation-6a731e1163496600085dd856
- Law 149/2026 Official Gazette copy hosted by Egyptian Customs Authority: https://customs.gov.eg/Upload/ECAAdminace/ECAAdminace004722645.pdf
- Schedule translation/reference for serials 3–6 (secondary source; verify wording against Arabic Official Gazette): https://eg.andersen.com/wp-content/uploads/2024/09/VAT-Regulations-in-egypt-1.pdf

## Priority SKU-level review queue

### A. Exempt class — 78 name-pattern candidates across 12 categories

A deterministic product-name scan flagged 78 of the 582 exempt-class records for manual legal review. This is a conservative queue, not a finding that all 78 are taxable.

Highest-priority subsets visible in the live records:

1. **4 nut/seed spreads:** pistachio butter (1), peanut butter with chocolate (1), almond butter (2). These are not plainly named in the statutory exemption list; obtain product composition and a tax/legal ruling before retaining exemption.
2. **8 prepared coffee/beverage mixes:** 2-in-1, 3-in-1, cappuccino variants, and French coffee with milk. The statutory phrase “coffee powder” does not by itself conclusively settle composite beverage mixes.
3. **Flavoured popcorn, 9 products:** caramel, salted caramel, caramel/chocolate, cinnamon, peanut-butter, candy/cola and related prepared variants. Determine whether each is legally within processed grains or another schedule entry; do not assume.
4. **Flavoured yoghurt / yoghurt drinks / flavoured dairy products:** product names show fruit/flavour additions. The exemption for milk and dairy products may apply, but composition and product registration should be checked; a name-only scan cannot decide.
5. **Granola/muesli and mastic:** confirm ingredients and legal category rather than relying on the broad parent category.

The 78 flags were generated from the following live product-name patterns: prepared coffee mixes, nut butters, granola/muesli, flavoured popcorn, flavoured yoghurt/dairy, and mastic. They are retained as an explicit human-review queue.

### B. Schedule 0.5% — 34 items across 4 categories

All 34 live records are in:
- Mixed edible oils: 4
- Corn oil: 10
- Sunflower oil: 7
- Vegetable ghee: 13

The item names generally align with edible oils/fats, but confirm each SKU is within the statutory wording. In particular, distinguish edible fats/oils from non-food uses and check any blends or spray products against the actual formulation and legal schedule wording.

### C. Schedule 5% — 576 items across 11 categories

Live categories include:
- Wrapped biscuits: 274 (only 3 active; 271 inactive)
- Wafer rolls / assorted wafer products: 162 (2 active; 160 inactive)
- Packaged cakes: 51 (5 active; 46 inactive)
- Baked crisps/bread rolls: 30 (4 active; 26 inactive)
- Pretzels: 13
- Croissants/pastries: 15 (4 active; 11 inactive)
- Potato chips: 14
- Wrapped wafers: 7 (3 active; 4 inactive)
- Date biscuits: 4
- Protein snacks: 4
- Puffed-corn snacks: 2

The biscuits, wafers, cakes, pastries, pretzels and baked products require confirmation against the precise phrase “products made from flour” / “pastries from dough” and the product's ingredients/process. Potato chips have a more direct schedule-serial-6 fit. Protein bars, nut bars, puffed corn and mixed snacks need separate item-by-item review; do not automatically infer that every product in a broad “snacks” category belongs to serial 5.

## Required closure work

1. Obtain product formulation/ingredient sheets and manufacturer/importer tax invoices or ETA rulings for the 78 exempt-class candidates and the ambiguous 5% / 0.5% products.
2. Build a per-SKU evidence matrix with: item ID/code, exact product name, brand, ingredients, manufacturing process, source document, applicable legal list/schedule serial, effective date, reviewer decision, and reviewer.
3. Resolve each flagged SKU with a tax professional or ETA written position where the statute is not explicit.
4. Only after evidence-backed approval, change the relevant item/class/category mapping in a reviewed, reversible batch; never mass-reclassify based on category names alone.
5. Re-run the live integrity checks, invoice calculations/persistence tests, and CI. A disposable clean migration replay remains a separate validation item and must not incur paid compute without approval.

## Status

- **Technical data integrity:** passed for the checks above.
- **Legal SKU-by-SKU validation:** open; priority queue identified, not approved.
- **Overall tax objective:** not yet eligible for a 100% completion claim.
