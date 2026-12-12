# Vercel ↔ GitHub Pages parity audit — baseline

## Immutable comparison inputs

- ZED repository: `silsilafoodstuffs-creator/ZED-App`
- ZED baseline commit: `725fee991039081ff8c90f9128be951cc2ed978c`
- ZED branch: `main`
- Reference repository: `silsilafoodstuffs-creator/Silsila-App`
- Reference branch: `react-migration-mainline-2026-11-26`
- Reference commit: `d478cc00018c4753dd8ab778b5c9644235b56da5`
- Reference source: `react-preview/src/App.tsx`

## Vercel deployment discovery

- Vercel project: `silsila-react-preview`
- Project ID: `prj_7UXfGMsb61AzSDWOI1oRBPBHKn4d`
- Known project domains: `https://silsila-react-preview-silsila4.vercel.app` and `https://silsila-react-preview-git-main-silsila4.vercel.app`.
- Vercel project reports `live: false`.
- Latest deployment state at audit time: `BLOCKED`.
- SSO protection is enabled for `all_except_custom_domains`; the default Vercel deployment domains are therefore not an unauthenticated comparison target.
- The latest inspected production deployment is `dpl_EmtYfPxx2a9NGV3zdHABFnoiGDV1`, state `BLOCKED`, target `production`, and source commit `718b4ab52bb7b131b04757337c9a3c3490b2498b` on the legacy repository's `main` branch.
- The requested pinned reference branch contains the complete React app under `react-preview/` (including `react-preview/package.json` and `react-preview/src/App.tsx`). The current legacy repository `main` commit used by the latest Vercel production deployment does **not** contain those files; its `react-preview/` tree contains only `react-preview/src/LiveItemsWorkspace.tsx`.
- Therefore the live Vercel production target is not currently a valid running instance of the pinned React reference. The two source refs must not be conflated.

The Vercel access protection was not disabled and no Vercel project settings were changed. A live browser-to-browser functional comparison requires restoring/identifying an authorized Vercel deployment built from the pinned React reference commit, without weakening access controls.

## Static navigation inventory

A source inventory extracted 113 unique navigation labels from the pinned Vercel React reference and 115 unique labels from the pinned ZED source.

- 112 labels match exactly.
- One label is an intentional product rename: `سلسلة ستوديو` → `زد ستوديو`.
- Three additional ZED labels were found: `إدارة رحلات السيارات`, `زد ستوديو`, and `قوائم الأسعار`.
- All 113 reference navigation entries are represented after applying the documented rename.

This is **navigation-label parity only**. It does not establish screen, CRUD, workflow, permission, database, reporting, integration, or deployed-runtime parity.

## Known implementation gaps in ZED at the pinned baseline

- `src/App.tsx` retains a generic `PendingWorkspace` fallback for navigation entries that do not resolve to a dedicated implemented workspace. Opening a menu item is therefore not, by itself, evidence of a completed feature.
- The current `LiveBusinessWorkspace` is reused by 64 screen definitions. It provides live reads, filtering/pagination and CSV export, but its own implementation is read-only and does not provide general insert/update/delete operations. Some of those screens may correctly be reports; operational screens among them still require dedicated workflows.
- Other audited workspaces have partial operation coverage (for example, read-only user administration and partial employee, inventory, warehouse, treasury, cash-order and document workflows). These require per-module testing rather than assuming full CRUD from the presence of a workspace.

These are substantive reasons the project cannot currently be certified at 100% functional parity.

## Remaining proof requirements

The following are not yet proven by this static baseline:
- Every navigation entry opens its correct complete workspace without placeholder fallback.
- CRUD and business workflows persist correctly.
- Roles, row-level security, and company isolation behave identically.
- Reports and calculations match the reference.
- External integrations are operational.
- Both deployed applications can be exercised with equivalent authorized test identities and isolated test data.

## Safety

No Supabase schema, RLS policy, production record, Vercel protection setting, or legacy repository content was modified by this audit baseline.
