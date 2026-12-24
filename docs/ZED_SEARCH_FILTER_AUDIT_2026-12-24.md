# ZED Search & Column Filter Audit — 2026-12-24

## Scope
Static source audit of ZED workspace components exposing global search, per-column filters, or structured search controls. The review traced visible controls to state setters and the filtered collection rendered by their tables/lists. This is a source-level audit, not a claim that every screen has been exercised against production data.

Reviewed areas include master data (items, parties, brands/groups, geography, warehouses, HR structure and employees), finance (accounts, cashboxes, treasury, journal entries), business records/documents, users and permissions, policies, restaurant operations, inventory, purchasing/sales, and reference taxonomy.

## Finding fixed
- Journal entries (src/JournalWorkspace.tsx): global search and seven column filters already filtered rendered rows correctly, but the empty-state condition checked entries.length (the unfiltered collection). When a search/filter returned zero matches while underlying entries existed, the table body became blank with no explanation.
- Extracted the filtered collection into visibleEntries and use it for both rendering and empty-state detection.
- Clarified the empty-state message to indicate no entries match the current search or filters.

## Regression coverage
- Added tests/journal-search.spec.ts.
- The browser test seeds a deterministic journal entry, verifies it appears, searches for a non-existent value and verifies the empty-state message, clears the search and verifies recovery, then repeats the no-match/recovery cycle with the entry-number column filter.

## Boundaries
- Search/filter logic in the other reviewed workspaces was traced statically; this does not prove every field against every possible database value, relationship, locale, or pagination boundary.
- No Supabase schema, data, RLS, or Auth changes were made.
- This branch is isolated from main and PR #111; no merge or deployment is performed by this audit.
