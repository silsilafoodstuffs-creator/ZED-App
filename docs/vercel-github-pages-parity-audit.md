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
- Recent deployment records inspected were blocked preview deployments from a feature branch, not a verified production deployment of the pinned reference commit.

The Vercel access protection was not disabled and no Vercel project settings were changed. A live browser-to-browser functional comparison requires an authorized, accessible deployment of the exact reference commit.

## Static navigation inventory

A source inventory extracted 113 unique navigation labels from the pinned Vercel React reference and 115 unique labels from the pinned ZED source.

- 112 labels match exactly.
- One label is an intentional product rename: `سلسلة ستوديو` → `زد ستوديو`.
- Three additional ZED labels were found: `إدارة رحلات السيارات`, `زد ستوديو`, and `قوائم الأسعار`.
- All 113 reference navigation entries are represented after applying the documented rename.

This is **navigation-label parity only**. It does not establish screen, CRUD, workflow, permission, database, reporting, integration, or deployed-runtime parity.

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
