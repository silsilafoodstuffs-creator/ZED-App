# Issue #83 — operational return posting acceptance

## Scope
This change adds a server-side guard for sales and purchase return documents and a UI link to one original posted document. It does not modify RLS, Auth, existing posting RPCs, or production data.

## Rules enforced by the database trigger
- A return can be posted only when it references exactly one original document.
- A sales return must reference a posted sales delivery or invoice from the same company and customer.
- A purchase return must reference a posted purchase receipt or invoice from the same company and supplier.
- Every returned item must exist in the original document.
- Quantities are compared in base units, aggregated per item, including all earlier posted returns linked to the same original document.
- The sum of earlier posted returns plus the current return cannot exceed the original quantity for any item.
- Draft and cancelled returns do not consume the remaining returnable quantity.
- The original document row is locked while validating, so concurrent returns against the same source serialize.
- After posting, the source identity (company, party, document type, source link) and all return lines are immutable; posted return quantities cannot be edited afterward.
- Both direct inserts as posted and transitions to posted are guarded. A rejected posting raises an exception in the same transaction, so stock movements and accounting work performed by the posting RPC roll back with it.

## Required test matrix before merge or deployment
1. Valid sales return against a posted invoice.
2. Valid sales return against a posted delivery.
3. Valid purchase return against a posted receipt and against a posted invoice.
4. Reject missing, non-existent, draft, cancelled, wrong-company, wrong-customer, and wrong-supplier source documents.
5. Reject source documents of the wrong type.
6. Reject a returned item not present on the original document.
7. Reject a quantity greater than the original quantity.
8. Accept a partial return, then reject a later return that cumulatively exceeds the original.
9. Count only earlier posted returns; ignore draft and cancelled returns.
10. Aggregate duplicate item lines and compare using base quantities/conversion factors.
11. Reject direct insertion of a posted return without lines.
12. Run two concurrent returns against one source and prove their combined quantity cannot exceed the original.
13. Verify a failed posting leaves no inventory movement, journal entry, or posted status.
14. Verify successful posting creates the expected stock movement and accounting reversal (requires integration coverage of the real posting RPCs; not simulated by the isolated trigger-only SQL harness).

## Current verification boundary
- The existing sales and purchase posting RPC definitions in the connected production schema accept the `return` document type and use the return-side inventory movement types.
- The application-side Playwright tests cover source selection and sending the source ID in the return header.
- A disposable PostgreSQL 16 service in GitHub Actions runs the migration and validates source/company/party/type/item/quantity rules, cumulative limits, source-row locking, and post-posting immutability. This costs no Supabase compute and does not access production data.
- The isolated SQL harness does not execute the production posting RPCs, so inventory movement and accounting rollback/creation remain integration checks that have not been run against a disposable Supabase project.
- The SQL migration has **not** been applied to production. Do not apply it until the PR's build, Playwright, and SQL acceptance checks pass.
