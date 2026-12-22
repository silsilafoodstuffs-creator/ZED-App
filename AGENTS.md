# ZED / Silsila Agent Instructions

These instructions apply to every AI coding agent, including Google Antigravity Remote Agents.

## Project scope

This initiative has two in-scope deliverables:
1. **ZED ERP** — this repository, React + TypeScript + Vite, deployed through GitHub Pages.
2. **Silsila Android/mobile application** — the Flutter application in the sibling repository `silsilafoodstuffs-creator/Silsila-App`, including its integration with the shared Supabase database.

Do not rewrite or replace the Silsila ERP web program. Do not introduce a ZED Android application. Keep the two products distinct and preserve their shared Supabase data contract.

## Non-negotiable safety rules

- Never push directly to `main`; use focused feature branches and pull requests.
- Never force-push, rewrite history, or discard existing user changes/worktrees.
- Never reset, truncate, delete, bulk-replace, or seed production data.
- Never change Supabase RLS, Auth policies/configuration, service-role credentials, secrets, or production permissions without a separate explicit user approval. A task request to finish screens is not approval for these changes.
- Never expose secrets in source, logs, issues, PRs, screenshots, or artifacts. Never put a service-role key in browser/mobile code.
- Do not invent tables, columns, RPCs, business rules, categories, product data, prices, barcodes, units, or product images. Inspect the repository migrations and actual usage first.
- Do not remove or rewrite migrations that may already have been applied. Any required schema change must be additive, backward-compatible, reviewed, and isolated in a PR; if it touches RLS/Auth, stop and request explicit approval.
- Preserve existing records, relations, generated codes, accounting calculations, stock balances, document history, tenant/company isolation, activity scoping, and permissions.
- Do not merge a PR just because it builds. Review its complete diff and require all relevant CI, build, unit/integration, and E2E checks to pass.
- Report blockers and missing credentials honestly. Never claim a task, test, deployment, or screen is complete without evidence from the exact commit.

## ZED product requirements

- The official current inventory is `docs/ZED_150_SCREEN_INVENTORY_BASELINE.md` and the route audit is `docs/ZED_153_SCREEN_ROUTE_AUDIT.md`. Read both, plus Issue #91, before implementation.
- Current audited navigation inventory: 153 menu appearances, 148 unique labels, five duplicated labels. Do not silently deduplicate, invent two missing screens, or change the official count; reconcile against Silsila references and document evidence.
- A route, component, placeholder, or smoke test is not functional completion. A screen is complete only when its actual workflow, correct Supabase reads/writes, tenant/activity scope, permission enforcement, validations, loading/empty/error states, and appropriate automated tests are proven.
- Audit existing workspaces and schemas before creating replacements. Prioritize reusable components only when their underlying data model and workflows genuinely match.
- Preserve navigation groups exactly: `بيانات أساسية`, `حركات`, `تقارير`.
- Keep Arabic RTL, approved purple/orange/pink/white identity, Tajawal typography, compact readable grids, aligned sticky headers, and existing established drawer/modal behavior.
- Use approved business terminology: `عميل`, `مورد`, `مستهلك`, `شركة شحن`. Do not use `جملة` or `قطاعي` as role/category UI labels.
- Keep GitHub Pages as the production deployment target. Do not deploy the production app through Vercel.

## Silsila mobile requirements

- Read the existing `AGENTS.md`, applicable project specifications, and skill routing there before changing Silsila.
- Limit Silsila changes in this initiative to the Android/mobile application and its mobile-specific integration. Do not redesign/rewrite the Silsila ERP web program.
- Preserve Flutter/Dart architecture, package identity, navigation, user roles, approved Silsila visual identity, Arabic RTL, and the shared Supabase data contract.
- Ensure users/parties appear in the mobile app only when their actual active, suspension, and visibility rules permit it; do not delete their historical transactions when they become hidden, inactive, or suspended.
- Do not add fake catalog data or substitute/generated product photos for real approved assets.

## Required execution method

1. Start by reporting the current `main` SHA, open PRs, dirty worktrees (if accessible), relevant workflows, and repository state. Never assume a prior summary is current.
2. Read relevant repository skills only. Use the installed Superpowers workflow: understand the request, write a short plan, reproduce bugs, write/fix tests first for behavior changes, implement, debug systematically, and verify before completion.
3. Build a screen-by-screen evidence ledger. For each screen record: menu label and duplicate occurrence, component, source tables/RPCs, tenant/activity filters, read operations, create/update/cancel operations, validation, permission checks, loading/empty/error states, and tests. Mark unknowns explicitly.
4. Work in small, independent, reviewable batches. Parallelize only independent areas with no overlapping file/schema ownership. Avoid broad simultaneous edits to shared routing, shared services, migrations, or global CSS.
5. For every batch: run the relevant tests, run the complete repository CI command when feasible (`npm run test:ci` for ZED; Flutter analyze/tests/build as appropriate for mobile), inspect the final diff, update the evidence ledger, and open a PR against `main`.
6. Do not merge failing, skipped, pending, cancelled, or unreviewed checks. Do not claim a deployment until the GitHub Pages workflow has completed successfully and the deployed build is verified.
7. Keep the issue/PR descriptions concise but evidence-rich. Update Issue #91 with completed batch links, exact tests, remaining risks, and the strict completed/remaining counts.

## Definition of done

A ZED screen counts as complete only when its real workflow is implemented against verified schema, all relevant permissions and company/activity boundaries are enforced, validation and UI states work, and its screen-specific automated tests pass. A mobile change counts as complete only after relevant Flutter analysis/tests/build and mobile integration tests pass. Never turn estimates into completion counts.

## First execution objective

Begin with Issue #91 and the current open PR #89. Review #89 against current `main`; preserve valid work but do not merge it blindly. Then select the largest safe, testable batch of ZED screens with verified existing schemas and implement it end-to-end. In parallel, inspect the Silsila mobile requirements and identify only mobile-specific gaps. Keep the user informed through PRs and evidence, not speculative completion percentages.
