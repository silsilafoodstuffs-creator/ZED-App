# ZED React × Silsila Flutter — Functional Parity Baseline
**Audit date:** 2026-12-12  
**Scope:** Read-only repository, workflow, and Supabase inspection. This document records verified baseline facts; it is not a 100% completion certificate.

## 1. Architecture confirmed
- Silsila reference repository: `silsilafoodstuffs-creator/Silsila-App`, branch `main`, inspected tree SHA `718b4ab52bb7b131b04757337c9a3c3490b2498b`.
- ZED repository: `silsilafoodstuffs-creator/ZED-App`, branch `main`, inspected HEAD `2e4673e5de15b8abb6791f75650b47a679466c0d`.
- Shared Supabase project: `teitsopmhruczplwlwgn`, status `ACTIVE_HEALTHY`, PostgreSQL 17.11.
- ZED remains an ERP web application. The existing Silsila Flutter ERP and Android application are out of scope for replacement and must remain intact. No ZED Android app is included in this phase.
- ZED README confirms React + TypeScript + Vite, shared Supabase, Auth + RLS, and no service-role key in the browser.

## 2. Repository inventory evidence
### Silsila
The current repository tree contains the Flutter ERP dashboard, 50+ ERP screen files, ERP services/repositories, menu catalog, SQL schema assets, and Supabase Edge Functions. The checked-in route inventory document dated 2026-11-11 records:
- 485 menu entries
- 468 unique page names
- 15 modules
- 141 report entries
- 59 report names routed to a database reader
- 52 configured report source keys, with only 45 intersecting the database-report allowlist
- generic workspace routing remains in use for menu entries without a dedicated route.

The Silsila completion audit dated 2026-11-01 explicitly distinguishes a screen existing in source from a complete operational workflow. Its inventory is historical documentation, not proof that every current screen is complete.

### ZED
Current tree includes 40+ React/TypeScript workspaces, routing/menu source, Supabase integration, Playwright tests, CI workflows, and one checked-in Supabase migration.
- Static navigation source contains 115 unique ZED labels (120 label occurrences in the extracted menu declarations).
- The existing menu parity fixture is based on the legacy React reference branch `react-migration-mainline-2026-11-26`, commit `d478cc00018c4753dd8ab778b5c9644235b56da5`. It is a navigation-label baseline, not a full Flutter-to-React operational crosswalk.
- `src/App.tsx` still imports and uses `PendingWorkspace` as the terminal fallback for unresolved navigation entries (two JSX fallback usages confirmed).
- `LiveBusinessWorkspace.tsx` contains 64 generic screen definitions and implements company-scoped reads, filtering, paging and CSV export. The component itself is read-only and explicitly states that it does not create, modify or post production records.
- `OperationsWorkspace.tsx` stores document drafts, inventory movements and item data in browser localStorage. It explicitly reports that saved documents are local drafts and are not sent to the database. This is not shared ERP persistence.
- `UsersWorkspace.tsx` reads ERP user, membership, classification and permission tables, but the full create/update/deactivate/apply-template lifecycle and its permission enforcement still require per-action inspection and authenticated E2E proof.
- `AuthGate.tsx` contains Supabase password sign-in, sign-up, recovery, company-membership loading and a separate preview mode. Preview mode is not evidence of authenticated production operation.

## 3. Verified CI and deployment baseline
For ZED HEAD `2e4673e5de15b8abb6791f75650b47a679466c0d`:
- E2E run `48927805738`: completed / success.
- Pages workflow run `48927805766`: completed / success.
- The E2E job completed dependency installation, production build, menu-parity check, Chromium installation and Playwright suite.
- The Pages workflow completed build, tests, artifact upload and deployment.
- These workflows prove that the current CI suite passed; they do not prove all ERP transactions, permission combinations, reports or Flutter↔React synchronization.
- A direct external page fetch was not available during this inspection, so the deployed page's browser runtime has not been independently revalidated here.

## 4. Shared database baseline
Live Supabase project inspection:
- Project status: `ACTIVE_HEALTHY`
- PostgreSQL: `17.11.0.003`
- Public tables inspected: 237
- ERP-prefixed public tables: 188
- Tables with RLS disabled in the inspected public schema: 0

The current Supabase issue scan reports:
- Critical: 2 findings, both `SECURITY DEFINER VIEW`: `public.erp_supplier_public_directory` and `public.supplier_directory`.
- Warning findings (affected objects/counts): 7 anon-executable SECURITY DEFINER functions, 69 authenticated-executable SECURITY DEFINER functions, 1 leaked-password protection setting, 10 RLS init-plan performance findings, and 18 multiple-permissive-policy findings.
- Informational findings: 334.
These are shared-production findings and must be triaged against both Flutter and React clients before any permission, view or function change. No database schema, policy, production row or function was changed during this baseline inspection.

## 5. Initial functional gap register
| Area | Evidence | Current classification | Required next work |
|---|---|---|---|
| Navigation coverage | 115 unique ZED labels; legacy fixture checks labels only | Partially covered | Crosswalk every current Silsila route and ZED route |
| Unresolved routes | PendingWorkspace fallback remains | Incomplete | Replace each business-critical fallback with a real workspace or document an intentionally unavailable feature |
| Generic operational screens | 64 LiveBusinessWorkspace definitions; read-only component | Read-only / incomplete for transactional modules | Classify each as report vs master-data vs transaction; implement appropriate workflows |
| Sales/purchase/inventory local drafts | OperationsWorkspace persists to localStorage | Not shared / not production ERP | Replace with safe shared Supabase workflows and server-side posting/RPC where required |
| User administration | Live reads across ERP user and permission tables | Partial pending verification | Test user lifecycle, role templates, per-screen permission checks and company isolation |
| Authentication | AuthGate has real Auth flows plus preview mode | Present; production proof incomplete | Test authenticated users, membership selection, session restoration and recovery |
| Reports | FinancialReportsWorkspace and generic report readers exist | Partial pending formula/reconciliation proof | Crosswalk report formulas, periods, account mapping and totals against Flutter |
| Shared RLS/security | 237 public tables RLS-enabled; critical/warning advisors remain | RLS enabled, policies/functions need review | Review critical views and callable functions without weakening shared access |
| Cross-client synchronization | Same Supabase project configured | Architecture aligned; behavioral proof absent | Execute safe isolated test fixtures and verify both clients |
| Deployment | Latest Pages workflow passed | CI deploy passed; independent browser verification pending | Verify deployed URL and smoke tests against published build |

## 6. Safety boundaries retained
- No production data writes or deletes were performed.
- No schema migrations, RLS changes, function changes, bucket changes or auth-setting changes were performed.
- No changes were made to Silsila Flutter, its Android app, or its repository.
- No new Supabase project or ZED Android application was created.
- Do not treat preview-mode data, localStorage drafts, a green build, or menu-label parity as operational parity.

## 7. Next execution order
1. Generate a machine-readable crosswalk of all current Silsila routes, ZED routes, component targets, source tables/RPCs, and operation coverage.
2. Inspect all ZED route branches and classify each page as master data, transaction, report, configuration, or intentionally out-of-scope.
3. Implement missing shared-database workflows in isolated batches, reusing the existing schema/RPCs and preserving RLS.
4. Add safe test fixtures and authenticated role/company E2E tests; do not write test records to production.
5. Re-run builds, unit/integration/E2E, security review, cross-client synchronization tests, and published-site verification.
6. Report a weighted percentage only after defining and scoring the complete crosswalk. Until then, no defensible overall percentage is assigned.

**Status:** Baseline inspection recorded. Functional parity is not yet achieved or certified. Subsequent workflow verification confirmed E2E run `48930943528` and Pages deploy run `48930943534` both completed successfully on commit `7a33f7878ff695a25e0e29747419f3d1caeb2fd5`.


## 8. Provisional evidence-based progress score (2026-12-12)
This is a conservative baseline score against the requested weighted rubric, not a declaration of completion. Scores are capped where runtime or cross-client evidence is missing.

| Axis | Weight | Awarded | Evidence / reason |
|---|---:|---:|---|
| Screen parity and functional coverage | 20 | 5 | 115 ZED navigation labels against 468 unique Silsila page names in the historical Flutter inventory; generic PendingWorkspace fallback remains. |
| Operations and business rules | 25 | 6 | Several dedicated workspaces and CRUD/RPC paths exist, but the generic OperationsWorkspace persists drafts locally; LiveBusinessWorkspace is read-only; user administration is read-only. |
| Shared database integration | 15 | 10 | ZED is configured for the shared live Supabase project; 237 public tables and RLS enabled across inspected tables. Full cross-client write/read verification has not been performed. |
| Security and permissions | 10 | 5 | RLS is enabled on inspected public tables and preview mode is restricted; 2 critical SECURITY DEFINER view findings and additional callable-function/policy warnings remain untriaged. |
| Reports, import and export | 10 | 3 | Some CSV/export and report workspaces exist; full report formula, reconciliation, import and print parity is unverified. |
| Tests and cross-client synchronization | 15 | 2 | Existing Playwright coverage and CI are present; no isolated Flutter↔React synchronization test suite has been executed. |
| Build, deploy and production verification | 5 | 4 | Build, menu-parity and Pages artifact steps succeeded for current commit; E2E run `48930943528` completed successfully (Playwright job: success), and Pages deploy run `48930943534` completed successfully (build, test and deploy jobs: success). The published browser runtime was not independently verified independently in a live browser. |
| **Total** | **100** | **35** | **35% provisional evidence-based baseline; not 100% certified.** |

### What the 35% means
- It is a weighted engineering-progress estimate from inspected artifacts and confirmed workflow/database state, not a count of screens.
- It deliberately does not award full credit for a screen merely existing or for preview-mode navigation.
- It is expected to change when the full route-by-route crosswalk, authenticated CRUD tests, report reconciliation and cross-client tests are completed.
- No production mutation, schema migration or security-policy change has been made as part of this audit.
