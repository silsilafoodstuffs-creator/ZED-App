# VAT closure fast-track — 2026-12-30

## Purpose
Read-only live-database follow-up to the VAT SKU audit. The objective is to reach a defensible 100% closure through complete SKU evidence and a written Egyptian Tax Authority position, without guessing or changing production tax classes.

## Executive result
- Supabase project: `teitsopmhruczplwlwgn` (ACTIVE_HEALTHY; PostgreSQL 17.11).
- Live catalogue: 2,659 items; 1,558 active; 1,101 inactive.
- Existing tax-integrity checks remain clean: 0 missing tax class, 0 broken class links, 0 item/class tax-field mismatches, 0 missing tax source, 0 missing tax effective date, 0 items without category, 0 missing company/category tax mappings.
- Active schedule-tax SKUs: 92 total (34 at 0.5%; 58 at 5%).
- All 92 schedule-tax SKUs have a product source URL, source name, and package description.
- **86 of 92 schedule-tax SKUs have no barcode** (only 6 have a barcode). This is now a critical evidence-matching gap, even though source fields are populated.
- 87 active general-14% SKUs have no product `source_url`; all 87 still have tax source and effective date. This is a product-catalog provenance gap, not a missing tax-source field.
- No production tax records, RLS, or Auth settings were changed.

## Fastest defensible legal route: written ETA position under Article 4
The official text of Unified Tax Procedures Law No. 206/2020, Article 4, provides that a taxpayer/person liable who intends to complete transactions with tax consequences may submit a written request to the Head of the Egyptian Tax Authority asking for the tax treatment of those transactions. The request must include:
1. Taxpayer/person-liable name and unified tax registration number.
2. Description of the transaction and its tax consequences.
3. Copies of relevant documents, contracts, and accounts.

The Head of ETA issues a decision within 30 days from completion of the documents. ETA may request additional information within that period. The decision is binding on ETA unless elements of the transaction not previously disclosed come to light.

Primary source: ETA-hosted Official Gazette copy of Law 206/2020, Article 4:
https://www.eta.gov.eg/sites/default/files/2024-03/law_no.206-2020.pdf (see printed page 6 / PDF page 13).

**Important boundary:** this is a request for the tax treatment of disclosed transactions, not a guaranteed blanket ruling for an entire product catalogue. The applicant and Egyptian tax counsel should confirm whether one consolidated application with SKU annexes is accepted, or whether ETA requires separate requests by product family / distinct transaction. Do not confuse Customs advance rulings (HS tariff classification/origin) with VAT / schedule-tax rulings; the Customs Authority's advance-rulings service expressly covers customs classification and origin only.

## Submission strategy
Prepare a single master evidence dossier and ask ETA/counsel to split it only where required:
- Dossier A — 34 edible oils / vegetable ghee SKUs (currently 0.5% schedule).
- Dossier B — 58 snack / flour / potato SKUs (currently 5% schedule).
- Dossier C — 24 focused ambiguous candidates (19 currently exempt; 5 currently taxable; 21 active). Keep this queue separate from the 92 schedule SKUs to avoid double-counting.
- Dossier D — 87 active general-rate SKUs missing product-source URLs; repair catalog provenance independently, without treating it as a tax-class change.

For every SKU in A-C, require exact manufacturer item code, EAN/GTIN barcode or signed manufacturer code confirmation, package size, full ingredient list in descending order, product specification, manufacturing process, intended use, country of manufacture, current Egyptian tax invoice treatment, and a signed manufacturer/importer declaration. Supplier invoice treatment is corroborative only and does not override the law.

## Active schedule SKUs — live groupings

### 0.5% schedule — 34 SKUs
| Brand | Category | SKUs | Missing barcode |
|---|---|---:|---:|
| كريستال | سمن نباتي عبوات | 7 | 7 |
| ريحانة | زيت ذرة | 4 | 4 |
| ريحانة | زيت عباد الشمس | 4 | 4 |
| كريستال | زيت ذرة | 4 | 4 |
| الحانم | سمن نباتي عبوات | 2 | 2 |
| جنة | سمن نباتي عبوات | 2 | 2 |
| روابي | سمن نباتي عبوات | 2 | 2 |
| زازا | زيت عباد الشمس | 2 | 2 |
| هدية | زيت خليط عبوات | 2 | 2 |
| الممتاز | زيت خليط عبوات | 1 | 1 |
| سمارت | زيت عباد الشمس | 1 | 1 |
| سمارت | زيت ذرة | 1 | 1 |
| عافية | زيت ذرة | 1 | 1 |
| قلية | زيت خليط عبوات | 1 | 1 |
| **Total** | | **34** | **34** |

The live query shows all 34 currently lack barcodes. Highest technical/legal priority: mixed oils (3 brands / 4 SKUs) need component-by-component blend percentages; the Crystal corn-oil aerosol needs carrier/propellant details; all 13 vegetable-ghee SKUs need clear confirmation of vegetable fat vs milk/animal fat vs hydrogenated/blended fat. The legal text differentiates edible vegetable oils/ghee (serial 3) from animal or hydrogenated fats (serial 4), so product names alone cannot settle the exact route.

### 5% schedule — 58 SKUs
| Brand | Category | SKUs | Missing barcode |
|---|---|---:|---:|
| أبو عوف | بريتزل | 13 | 9 |
| شيبسي | شيبس بطاطس | 9 | 9 |
| تايجر | شيبس بطاطس | 5 | 5 |
| أبو عوف | بسكويت ووجبات التمر | 4 | 4 |
| أبو عوف | مقرمشات بروتين | 4 | 2 |
| مولتو | كرواسون ومعجنات مغلفة | 4 | 4 |
| أبو عوف | ويفر مغلف | 3 | 3 |
| بيك رولز | مقرمشات مخبوزة ولفائف خبز | 3 | 3 |
| توينكيز | كيك مغلف وقطع كيك | 3 | 3 |
| فلامنكو | مقرمشات ذرة منفوشة | 2 | 2 |
| كادبري ديري ميلك | بسكويت مغلف | 2 | 2 |
| هوهوز | كيك مغلف وقطع كيك | 2 | 2 |
| أوريو | بسكويت مغلف | 1 | 1 |
| شيبسي | مقرمشات مخبوزة ولفائف خبز | 1 | 1 |
| فريسكا | ويفر مغلف ولفائف ويفر | 1 | 1 |
| كادبري ديري ميلك | ويفر مغلف ولفائف ويفر | 1 | 1 |
| **Total** | | **58** | **52** |

Note: The live grouped output above totals 58 SKUs and 52 missing barcodes. The overall 92-SKU result is 86 missing barcodes (34 + 52).

Priority order:
1. 14 potato-chip SKUs (9 Chipsy + 5 Tiger): confirm actual potato base and process against schedule serial 6.
2. 13 Abu Auf pretzels and 4 biscuits/date biscuits, 4 croissants, 5 cakes, 3 wafers, 3 baked crisps/bread-roll products: establish exact flour/dough identity and process against serial 5.
3. 4 protein snacks and 2 puffed-corn snacks: highest ambiguity; do not assume they fit serial 5 or 6 based on marketing/category labels.

The ETA-published English translation of VAT Law 67/2016 shows serial 3 edible vegetable oils/vegetable ghee at 0.5%, serial 4 animal/hydrogenated fats at 0.5%, serial 5 crisps/flour products/pastries from dough except bread at 5%, and serial 6 processed potatoes/chips/substitutes at 5%:
https://eta.gov.eg/sites/default/files/2024-02/Law-english-no.67-2016.pdf.pdf#page=38
This translation is a useful locator; the Official Gazette Arabic text and amendments control.

## 87 active general-14% SKUs missing product source URLs — brand distribution
| Brand | SKUs |
|---|---:|
| زينة | 19 |
| اريال | 16 |
| بابيا | 11 |
| برسيل | 10 |
| فاين | 10 |
| بريل | 7 |
| كلوركس | 5 |
| فيري | 3 |
| أوكسي | 1 |
| بونكس | 1 |
| تايد | 1 |
| ديتول | 1 |
| فيلفيتا | 1 |
| هاربيك | 1 |
| **Total** | **87** |

All 87 have source_name and package_description populated. Their product-source URL is missing; tax_source and tax_effective_from are not missing. Repair this by attaching exact manufacturer/importer catalogue or pack-shot evidence per SKU. Do not change their general VAT 14% class merely because the source URL is absent.

## Focused ambiguity queue — 24 records
The 24-record name-based queue remains separate:
- Composite coffee/cappuccino: 6 (4 active exempt; 2 inactive 14% + 5%).
- Ready-to-eat popcorn: 9 (8 active exempt; 1 active 14% + 5%).
- Nut spreads / associated products: 6 (4 active exempt; 1 active 14% only; 1 inactive 14% + 5%).
- Granola/muesli: 2 active exempt.
- Mastic: 1 active exempt.
Total: 21 active; 19 currently exempt; 5 currently taxable. These are current database states, not final legal findings.

## Draft request outline for Article 4
**Subject:** طلب بيان الموقف الضريبي لمعاملات توريد وبيع أصناف غذائية محددة وفقًا للمادة (4) من قانون الإجراءات الضريبية الموحد رقم 206 لسنة 2020.

To the Head of the Egyptian Tax Authority:
- Applicant legal name, unified tax registration number, tax office, and authorized representative.
- Request that ETA state the VAT and schedule-tax treatment for the exact products listed in the attached SKU schedule, for the described future/current transactions.
- For each SKU: manufacturer, brand, exact product name, SKU code, barcode/GTIN (or signed reason unavailable), package size, country of origin, ingredients, technical sheet, manufacturing process, intended use, sample/pack photographs, supplier tax invoice, and proposed legal serial / exemption item with reasoning.
- Explicitly identify the factual alternatives requiring a determination (e.g. pure edible vegetable oil vs blend; vegetable ghee vs dairy/animal/hydrogenated fat; potato chip vs flour/dough crisp vs puffed corn/protein snack; exempt milk/coffee/sugar/processed local agricultural product vs composite preparation).
- Attach a separate annex for each product family and avoid asserting that every SKU in a retail category has identical composition.
- Request a written decision under Article 4 and confirmation of the date on which the application is considered complete.

This is a preparation outline, not a signed or submitted request. It requires the taxpayer's registration details and complete supplier/manufacturer evidence. No application has been filed.

## Updated completion accounting
| Workstream | Status |
|---|---:|
| Live item/tax-class data integrity checks | 100% of defined checks passed |
| Legal source set for identified VAT/schedule provisions and Article 4 mechanism | 100% reviewed for this scope; counsel still to validate application |
| Enumeration of active schedule SKUs | 100% (92/92) |
| Grouping of schedule SKUs by brand/category and evidence gaps | 100% (92/92) |
| Barcode/GTIN evidence completeness for schedule SKUs | 6/92 (6.5%); 86 missing |
| Product-source URL completeness for 87 active general-rate SKUs | 0/87 (0%); all 87 missing URL |
| Manufacturer signed composition/process dossiers | Not received |
| Written ETA Article 4 decisions | Not requested / not received |
| SKU-level legal conclusions for ambiguous products | Pending evidence and ETA/counsel determination |
| Production tax-class changes | Not started; intentionally blocked |

**No responsible single overall percentage can label the entire tax project 100% today.** The verified technical integrity and SKU enumeration tasks are complete. The remaining closure is external evidence + written tax authority decision. No production data, tax classes, RLS, or Auth settings were changed.
