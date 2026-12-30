# TAX CLOSURE EXECUTION REGISTER — 2026-12-30

> Internal operational control document. This is not a tax ruling, legal opinion, manufacturer declaration, or proof that any request has been filed. No production tax classification is changed by this register.

## 1. Objective and non-negotiable controls

Close the unresolved VAT / Schedule Tax review through traceable evidence and an approved decision for every affected SKU.

- Preserve all existing production tax classes and item mappings until evidence is accepted and the authorized tax owner approves a change.
- Never infer tax treatment from brand, product name, retail category, marketing copy, or a generic ingredient assumption.
- Never fabricate barcodes, ingredients, manufacturing processes, source URLs, manufacturer responses, or ETA decisions.
- Do not modify RLS, Auth, or production schema as part of this review.
- Distinguish **database integrity** from **legal correctness**. Passing database checks does not prove the tax treatment is legally correct.
- A missing manufacturer response or ETA ruling remains an open blocker; it must not be represented as 100% legal closure.

## 2. Baseline verified on 2026-12-30

| Control | Verified result |
|---|---:|
| Total SKUs | 2,659 |
| Active SKUs | 1,558 |
| Inactive SKUs | 1,101 |
| Active VAT 14%, no schedule tax | 992 |
| Active exempt | 474 |
| Active VAT 14% + schedule 0.5% | 34 |
| Active VAT 14% + schedule 5% | 58 |
| Missing tax class | 0 |
| Broken tax-class link | 0 |
| Item/class tax-field mismatch | 0 |
| Missing tax source field | 0 |
| Missing tax effective date | 0 |
| Missing category / company-category tax map | 0 |
| Active schedule-tax SKUs missing barcode | 86 |
| Active SKUs missing product source URL | 87 |

The 87 missing product URLs are a product-source documentation gap; they are not the same as the tax-source/effective-date integrity checks, which were zero in the last verified query.

## 3. Work queues and evidence gates

### Queue A — 34 active SKUs currently mapped to schedule 0.5%

Known composition of the queue:
- 10 corn oils
- 7 sunflower oils
- 4 mixed/frying oils
- 13 vegetable ghee
- All 34 were reported without a barcode in the last review.

Required evidence per exact SKU:
1. Clear photos of all package panels, including ingredients and nutrition panel.
2. Manufacturer/importer legal name and product identifier (barcode if present; otherwise manufacturer SKU and package size).
3. Signed, dated formulation declaration identifying each fat/oil source and approximate composition ranges sufficient for tax review.
4. Manufacturing/process declaration: refined, hydrogenated/partially hydrogenated, interesterified, blended, frozen, purified, aerosolized, or other process as applicable.
5. Confirmation whether the product contains animal fat, dairy fat, or other non-vegetable fats.
6. Current technical specification and the product's country of manufacture.

Priority subqueues:
- Mixed/frying oils (4): exact oil blend and percentages/ranges.
- Corn-oil spray: carrier, propellant, and complete composition.
- Vegetable ghee (13): confirm whether wholly vegetable, dairy-containing, animal-derived, blended, or hydrogenated; do not rely on the word “vegetable”.

**Release gate:** no SKU-level tax decision until formulation + process evidence is received and reviewed against the exact statutory schedule wording and effective date.

### Queue B — 58 active SKUs currently mapped to schedule 5%

Known composition:
- 14 potato chips
- 13 pretzels
- 5 biscuits/wafer biscuits
- 4 date biscuits/maamoul
- 4 croissants/pastries
- 5 protein/nut snacks
- 2 puffed-corn snacks
- 4 baked crisps/bread rolls
- 3 wafers/wafer rolls
- 52 of 58 reported without barcode.

Priority:
1. Potato chips (14): verify potato content/base material and manufacturing process; distinguish potato chips from other extruded/puffed snacks.
2. Flour/dough/baked/wafer/biscuit/cake products (44): obtain exact composition, product form, and process; do not classify solely because the item is a snack or bakery product.
3. Protein/nut snacks (5) and puffed-corn snacks (2): highest uncertainty; require full formulation and process evidence before deciding whether the relevant schedule description captures them.

Required evidence per exact SKU:
- Complete ingredients in descending order, including compound ingredients and additives.
- Product technical sheet and package photos.
- Manufacturing process flow or signed process description.
- Main substrate/base material and its percentage/range.
- Manufacturer/importer declaration linking the evidence to the exact SKU, package size, and barcode/manufacturer code.
- Effective dates for any formulation change.

**Release gate:** compare each SKU with the precise statutory schedule wording; document why it is included or excluded. A category label such as “chips”, “snack”, “biscuit”, or “protein” is not sufficient by itself.

### Queue C — 24 ambiguous candidates

Known review groups:
- Composite coffee/cappuccino: 6
- Ready-to-eat popcorn: 9
- Nut spreads / associated products: 6
- Granola/muesli: 2
- Mastic: 1

For each SKU, first reconcile the exact live record against the product's current packaging and manufacturer specification. Then capture:
- SKU ID and current item name
- Current tax class and active status
- Complete ingredients / formulation
- Processing method and whether supplied ready-to-eat or as an ingredient
- Exact product identity, package size, barcode/manufacturer code
- Relevant exemption/schedule wording considered
- Evidence source, date, reviewer, and conclusion

**Release gate:** do not change an exempt or taxable class merely because a product is a coffee mix, popcorn, nut spread, granola, or mastic. Composite products require their full formulation and the legal treatment of the finished product.

## 4. Evidence quality grading

| Grade | Evidence | Permitted use |
|---|---|---|
| A | Signed, dated manufacturer declaration tied to exact SKU + technical specification + package evidence | Can support a formal SKU-level tax assessment |
| B | Official manufacturer product page or official technical sheet tied to exact product | Corroboration; may be insufficient for hidden formulation/process details |
| C | Retailer listing, marketplace, distributor catalogue, marketing copy | Lead only; not decisive tax evidence |
| D | Name/category/brand inference or undocumented verbal statement | Not acceptable for tax reclassification |

A source URL alone is not proof of ingredients or manufacturing process. Record the page title, retrieval date, exact SKU identity, and the specific fact it supports.

## 5. SKU decision record — mandatory fields

Create one record for every reviewed SKU with:
- SKU primary key
- Item name as stored
- Brand and manufacturer/importer
- Barcode or explicit reason unavailable
- Current tax class / VAT rate / schedule rate
- Active status
- Product identity and package size
- Ingredients evidence reference
- Process evidence reference
- Manufacturer declaration date and reference
- Statutory provision and exact clause considered
- Effective date of provision and product formulation
- Proposed result: retain / change / refer to ETA / hold
- Reasoned inclusion/exclusion analysis
- Reviewer and independent approver
- Approval timestamp
- Production change ticket / audit reference (only if approved)

No blank mandatory field may be silently treated as “not applicable”; record a reason.

## 6. Decision outcomes

1. **RETAIN** — evidence supports the existing classification; document the basis and approve.
2. **RECLASSIFY** — evidence and statutory analysis support a different treatment; require tax-owner approval and a separately reviewed production change plan.
3. **ETA REFERRAL** — legal scope remains ambiguous after evidence review; include the exact product facts and competing interpretations in the Article 4 request.
4. **HOLD — EVIDENCE MISSING** — no change. Escalate to manufacturer/importer and keep the SKU open.
5. **IDENTITY MISMATCH** — evidence does not match the exact live SKU/package/formulation; reject evidence and request corrected documents.

## 7. ETA Article 4 referral pack — filing readiness checklist

Before filing, confirm:
- Taxpayer legal name and unified tax registration number.
- Authorized signatory and contact details.
- Exact transaction/product descriptions and their tax impact.
- SKU schedule with current treatment and the specific legal question for each group.
- Manufacturer declarations and technical documents, indexed by SKU.
- Exact statutory provisions and effective dates relied upon.
- Explicit questions asking for treatment of the described finished products, not abstract product-category labels.
- Request for clarification whether one consolidated submission is accepted for multiple product families or separate submissions are required.
- Proof of actual submission, receipt/reference number, and date. A prepared draft is not a filed request.

The previously prepared consolidated dossier is a draft package only. It must be reviewed, signed, submitted through an authorized channel, and acknowledged by ETA before it can be called filed. No ETA ruling is represented as received.

## 8. Immediate execution sequence

1. Export the exact 92 active schedule-tax SKU records from production read-only, including primary key, item name, brand, barcode, package description, source URL, tax class, and active status.
2. Export the 24 candidate records separately and reconcile the overlap; never count a SKU twice.
3. Match every row to package photos and manufacturer evidence; reject identity mismatches.
4. Send the prepared manufacturer evidence request only after the business owner approves recipients and sending. This document does not authorize sending.
5. Grade evidence A–D and populate the mandatory decision record.
6. Refer unresolved legal interpretation to ETA under Article 4 using the prepared dossier, after authorized review and actual filing.
7. Change production only for individually approved SKUs, with before/after export, transaction log, and post-change integrity checks.
8. Re-run all integrity checks and produce a signed closure report separating database, evidence, legal, and production status.

## 9. Closure metrics — report separately

- Database integrity: last verified 100% on the listed checks.
- SKU identity reconciliation: not certified complete by this register.
- Manufacturer evidence received: pending; do not claim complete.
- Legal analysis per SKU: pending evidence and reviewer sign-off.
- ETA request: draft prepared; filing/receipt not evidenced here.
- ETA decision: not received.
- Production corrections: none authorized by this register.
- Overall legal closure: **OPEN** until all affected SKUs have documented decisions and required external determinations.

## 10. Source documents already prepared in this repository

- `docs/TAX_SKU_LEVEL_LEGAL_REVIEW_2026-12-30.md`
- `docs/TAX_SKU_EVIDENCE_TRIAGE_2026-12-30.md`
- `docs/TAX_CLOSURE_FAST_TRACK_2026-12-30.md`
- `docs/ETA_ARTICLE_4_VAT_POSITION_REQUEST_TEMPLATE_AR.md`
- `docs/MANUFACTURER_TAX_EVIDENCE_REQUEST_AR_2026-12-30.md`
- `docs/ETA_CONSOLIDATED_TAX_RULING_DOSSIER_AR_2026-12-30.md`

---
Document status: operational control register; no tax classification or production data changed.
