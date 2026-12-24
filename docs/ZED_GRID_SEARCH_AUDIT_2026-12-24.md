# ZED Grid Search Audit — 2026-12-24

## Summary

Reviewed the React/TypeScript workspaces for global search inputs and per-column filters above data grids. Four data paths had a concrete full-dataset limitation and were corrected:

| Workspace | Finding | Correction |
|---|---|---|
| `LiveMasterDataWorkspace` (brands, categories, groups, geography) | Column filters only filtered the currently loaded 100-row page; they did not query the complete dataset. | Each column filter now becomes a Supabase filter before pagination. Supports code/name/group/activity, active/app flags, and geography fields. |
| `LiveBusinessWorkspace` (operational and report grids) | Column filters ran only against the current server page, so matches on later pages were invisible. | Per-column filters are applied before pagination; linked party/warehouse/employee/item/etc. labels are resolved to matching IDs, with date, numeric, status, and UUID handling. |
| `LiveDocumentsWorkspace` (sales/purchase document history) | History search and column filters were applied only after loading the current page. | Search now queries document number/notes plus matching party and warehouse IDs; column filters query document number, party, warehouse, date, amount, and status before pagination. |
| `LiveEmployeeWorkspace` | Employee directory was hard-capped at 2,000 rows. | Loads employees in 1,000-row batches until the final page, so filters can find later records. |

## Existing search/filter paths reviewed

- `LivePartiesWorkspace`: loads the party directory in 500-row batches; global and per-column filters run against the complete loaded directory.
- `LiveItemsWorkspace`: loads item pages beyond 500 records and filters item code/name, category, brand, unit, prices, unit count, and status locally.
- `AdvancedOperationsWorkspace`: loads table records in 1,000-row batches and applies the grid filters to the complete loaded set.
- `LiveWarehouseWorkspace`, `LiveCashboxesWorkspace`, `LiveHrStructureWorkspace`, `TreasuryWorkspace`, `JournalWorkspace`, `ProgramPoliciesWorkspace`, `UsersWorkspace` permissions, `SettingsWorkspace`, and `BrandGroupsWorkspace`: inspected their visible filter controls and matching/filtering expressions. Their controls are wired to state and apply to the corresponding displayed rows; they were not changed where no full-page mismatch was established.
- Other workspaces without a grid filter row or with a specialized picker/search were not given an unrelated generic search control.

## Regression coverage added

- Brand grid: checks code, name, group, active state, and show-in-app filters, and verifies the filters are sent to Supabase.
- Business/report grid: checks a per-column document-number filter is sent to Supabase and narrows the visible rows.
- Existing item pagination test continues to cover results beyond the first 500 items.

## Validation boundary

The tests use mocked Supabase HTTP responses; they verify UI wiring, query construction, pagination, and result filtering. They do not substitute for a live authenticated smoke test against the production tenant. No database schema, RLS, Auth, or business data was changed.
