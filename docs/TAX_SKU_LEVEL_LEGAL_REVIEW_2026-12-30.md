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
- ETA official English translation of Law 67/2016, pages 40–41: exemption list items 1, 4, 14 and 15; table serials 3–6 on page 37: https://www.eta.gov.eg/sites/default/files/2024-02/Law-english-no.67-2016.pdf.pdf
- ETA official Arabic text of Law 3/2022 amendment (replacement wording for table serials 3 and 4 and exemption list): https://eta.gov.eg/sites/default/files/2022-02/law-03-2022.pdf
- Egyptian Tax Authority VAT legislation index: https://www.eta.gov.eg/ar/content/qwanyn-aldrybt-ly-alqymt-almdaft
- Official VAT Law 67/2016 PDF hosted by ETA: https://portal.eta.gov.eg/sites/default/files/2024-03/vat-law_no.67-2016.pdf
- Ministry of Finance Law 149/2026 page and legal-reference disclaimer: https://mof.gov.eg/ar/legislation/legislation-6a731e1163496600085dd856
- Law 149/2026 Official Gazette copy hosted by Egyptian Customs Authority: https://customs.gov.eg/Upload/ECAAdminace/ECAAdminace004722645.pdf
- Schedule translation/reference for serials 3–6 (secondary source; verify wording against Arabic Official Gazette): https://eg.andersen.com/wp-content/uploads/2024/09/VAT-Regulations-in-egypt-1.pdf

## Priority SKU-level review queue

### A. Exempt class — 78 name-pattern candidates across 12 categories

A deterministic name scan identified 78 records for evidence checking, but legal reading of the ETA-published exemption list materially narrows the genuine ambiguity. The 78 are **not 78 presumed misclassifications**. Breakdown:

| Name-pattern group | Items | Legal triage |
|---|---:|---|
| Flavoured dairy / yoghurt / milk drinks | 45 | The law expressly exempts milk and milk products. These are likely within the exemption if genuinely milk-based dairy products; verify ingredient panel/product identity. Not a presumed exception. |
| Coffee powder / instant coffee identity check | 9 | Coffee powder is expressly exempt. Likely within exemption if the product is coffee powder; check whether flavoured or blended SKUs remain coffee powder. |
| Composite coffee mixes (2-in-1, 3-in-1, cappuccino, coffee with milk) | 8 | Higher-priority ambiguity: a prepared composite beverage mix is not automatically equivalent to coffee powder. Obtain ingredients and supplier tax invoice/ETA position. |
| Flavoured ready-to-eat popcorn | 9 | Higher-priority ambiguity between processed grains exemption and schedule 5 crisps/products made from flour. Confirm process, ingredients and product identity. |
| Nut/seed spreads | 4 | Higher-priority ambiguity: pistachio butter (1), peanut butter with chocolate (1), almond butter (2). Not expressly named in exemption list; verify composition and obtain tax opinion if needed. |
| Granola / muesli | 2 | Higher-priority ambiguity: potentially processed grains under exemption item 15, but ingredient blend and processing need confirmation. |
| Mastic | 1 | Confirm it is sold as a spice/food ingredient within exemption item 15, rather than confectionery or another preparation. |

**Immediate ambiguity queue: 24 items** (8 composite coffee + 9 popcorn + 4 nut/seed spreads + 2 granola/muesli + 1 mastic). The remaining 54 name matches (45 dairy + 9 coffee powder) are evidence checks for products that appear to correspond to express exemption wording, not automatic reclassification candidates. This classification is still provisional until ingredients/product specifications are checked.

### B. Schedule 0.5% — 34 items across 4 categories

All 34 live records are in:
- Mixed edible oils: 4
- Corn oil: 10
- Sunflower oil: 7
- Vegetable ghee: 13

The ETA-published Arabic amendment and English translation confirm serial 3 includes edible vegetable oils whether fixed, liquid, solid, frozen, refined or blended; serial 4 covers edible animal/vegetable fats, including partially/fully hydrogenated fats, but not further processed. All 34 live records are active. The 4 mixed-oil SKUs and 1 corn-oil spray deserve formulation/packaging evidence review; the 13 vegetable-ghee SKUs need confirmation of their exact fat composition against serial 3 or 4. A brand/product name alone is not enough.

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

**Operational priority is the 58 active SKUs**; the remaining 518 records are inactive and should be retained for historical document integrity, but need not block the first active-catalog review. Of the 58 active items, 14 potato-chip SKUs have a direct textual fit with schedule serial 6 (processed potatoes/chips and substitutes). The other 44 active SKUs fall under schedule-serial-5 candidate families: 13 pretzels, 3 biscuits, 4 date biscuits/maamoul, 4 croissants/pastries, 5 packaged cakes, 4 baked crisps/bread rolls, 5 wafer products, 4 protein snacks, and 2 puffed-corn snacks. The legal wording covers crisps, products made from flour and pastries from dough (except bread); confirm actual flour/starch base and manufacturing process for each SKU. Protein snacks and puffed corn are the least clear fits and should be first in the 44-item evidence queue.

The active 58-item names were checked directly against the live DB. The complete group breakdown is:
- Potato chips (serial 6 candidate): 14.
- Pretzels: 13.
- Packaged cakes: 5.
- Croissants/pastries: 4.
- Date biscuits/maamoul: 4.
- Baked crisps/bread rolls: 4.
- Protein snacks: 4.
- Biscuits: 3.
- Wafer products: 5.
- Puffed-corn snacks: 2.

## Source-field coverage (live DB)

For all 582 exempt-class items, all 34 schedule-0.5% items and all 576 schedule-5% items, the database fields `source_name`, `source_url`, `package_description` and `brand_name` are populated (100% field coverage). This is product identity/packaging provenance only; it is **not** proof of ingredients or tax treatment. A source URL may be a category or retailer listing rather than a manufacturer specification. The evidence matrix must distinguish official ingredient/specification sheets from retail listings and internally compiled references.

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


## Appendix A — live active schedule-0.5% SKU list (34)

All listed below are active in the live database at the time of this audit.

**Mixed edible oils (4)**
- زيت الممتاز خليط 700 مل
- زيت قلية للقلي 700 مل
- زيت هدية خليط 1 لتر
- زيت هدية خليط 4.5 لتر

**Corn oil (10)**
- زيت ذرة ريحانة 2.2 لتر
- زيت ذرة ريحانة 700 مل
- زيت ريحانة ذرة 2.35 لتر
- زيت ريحانة ذرة 700 مل
- زيت سمارت ذرة 700 مل
- زيت عافية ذرة 2.2 لتر
- زيت كريستال ذرة 1 لتر
- زيت كريستال ذرة 3.5 لتر
- زيت كريستال ذرة 700 مل
- زيت كريستال ذرة بخاخ 200 مل

**Sunflower oil (7)**
- زيت دوار الشمس ريحانة 2.2 لتر
- زيت دوار الشمس ريحانة 700 مل
- زيت ريحانة عباد الشمس 2.35 لتر
- زيت ريحانة عباد الشمس 700 مل
- زيت زازا عباد الشمس 5 لتر
- زيت زازا عباد الشمس 700 مل
- زيت سمارت عباد الشمس 700 مل

**Vegetable ghee (13)**
- سمن الحانم النباتي 350 جم
- سمن الحانم النباتي 650 جم
- سمن جنة نيوزيلندي 1.5 كجم
- سمن جنة نيوزيلندي 700 جم
- سمن روابي قشطة 1.5 كجم
- سمن روابي نباتي 350 جم
- سمن كريستال بطعم القشطة 2.5 كجم
- سمن كريستال بطعم القشطة 700 جم
- سمن كريستال نباتي أبيض 1 كجم
- سمن كريستال نباتي أبيض 1.5 كجم
- سمن كريستال نباتي أبيض 2.5 كجم
- سمن كريستال نباتي أبيض 350 جم
- سمن كريستال نباتي أبيض 700 جم

## Appendix B — live active schedule-5% SKU list (58)

**Pretzels (13)**
- بريتزل أبو عوف باربكيو 250 جم
- بريتزل أبو عوف باربكيو 55 جم
- بريتزل أبو عوف بالجبنة 25 جم
- بريتزل أبو عوف بالجبنة 250 جم
- بريتزل أبو عوف بالجبنة 40 جم
- بريتزل أبو عوف بالجبنة 55 جم
- بريتزل أبو عوف بالشوكولاتة 70 جم
- بريتزل أبو عوف بالملح البحري 25 جم
- بريتزل أبو عوف خل وملح 55 جم
- بريتزل أبو عوف شطة وليمون 55 جم
- بريتزل أبو عوف كاتشب 55 جم
- بريتزل أبو عوف ملح بحري 250 جم
- بريتزل أبو عوف ملح بحري 55 جم

**Biscuits (3)**
- أوريو بسكويت شوكولاتة بالبندق 48 جم
- كادبري بسكويت ديلايت 25.5 جم
- كادبري بسكويت ديلايت دبل شوكولاتة 34 جم

**Date biscuits / maamoul (4)**
- بسكويت تمر أبو عوف 12 قطعة
- معمول أبو عوف بالتمر قطعة واحدة
- معمول أبو عوف تمر مغطى بالشوكولاتة قطعة واحدة
- معمول أبو عوف تمر وقرفة 23 جم

**Potato chips (14)**
- تايجر سويت تشيلي 53 جم
- تايجر شطة وليمون 53 جم
- تايجر طماطم 55 جم
- تايجر كباب 53 جم
- تايجر ميكس جبنة 53 جم
- شيبسي جبنة وبصل 108 جم
- شيبسي جبنة وبصل 50 جم
- شيبسي جبنة وبصل 78 جم
- شيبسي خل وملح 50 جم
- شيبسي طماطم 50 جم
- شيبسي طماطم 78 جم
- شيبسي كباب 50 جم
- شيبسي ليمون وشطة 50 جم
- شيبسي ملح 50 جم

**Croissants / pastries (4)**
- مولتو إكس إكس إل كرواسون شوكولاتة 60 جم
- مولتو كينج شوكولاتة بالبندق 120 جم
- مولتو ماغنوم شوكولاتة بالبندق 90 جم
- مولتو ميني ماغنوم شوكولاتة بالبندق 78 جم

**Packaged cakes (5)**
- توينكيز دبل كريم 55 جم
- توينكيز سوبر كيك شوكولاتة 50 جم
- توينكيز سوبر كيك كريمة 50 جم
- هوهوز كينج رول كيك شوكولاتة وكريمة 60 جم
- هوهوز كينج رول كيك غير مغطى 55 جم

**Protein snacks (4)**
- بار بروتين أبو عوف بالبندق 70 جم
- بار مكسرات أبو عوف بالكاكاو والبندق 40 جم
- سناكس بروتين أبو عوف بالجبنة والتوابل 60 جم
- سناكس بروتين أبو عوف بزبدة الفول السوداني 35 جم

**Puffed-corn snacks (2)**
- فلامنكو فشار ذرة حلو بالفول السوداني 60 جم
- فلامنكو مقرمشات ذرة 57 جم

**Baked crisps / bread rolls (4)**
- بيك رولز مخبوز بالزبدة والأعشاب 60 جم
- بيك رولز مخبوز بالزيتون 90 جم
- بيك رولز مخبوز بالفلفل والليمون 90 جم
- شيبسي ميكس يوناني مخبوز 52 جم

**Wafer products (5)**
- بسكويت ويفر أبو عوف بكريمة الشوكولاتة 35 جم
- ويفر أبو عوف بكريمة البندق والكاكاو 35 جم
- ويفر رول أبو عوف بالحليب وجوز الهند 24 قطعة
- فريسكا ويفر شوكولاتة 19.5 جم
- كادبري ويفر رولز بالحليب 22 جم

These lists identify the active catalog only. They are not a final legal opinion or an authorization to alter tax treatment.
