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
14. Verify successful posting creates the expected stock movement and accounting reversal.

## Current verification boundary
- Read-only inspection of the connected production schema confirmed that the existing sales/purchase posting RPCs already support the return document type and the accounting RPC already posts the correct return-side journal lines.
- The connected production sales and purchase document tables currently contain no rows, so there are no legacy posted returns without source links to reconcile.
- The application-side Playwright test covers source selection and sending the source ID in the return header.
- The SQL migration has **not** been applied to production.
- A dedicated Supabase development branch is required to run the full SQL/concurrency matrix. Its quoted compute cost is **US$0.01344 per hour**; do not create that branch or incur the cost until the project owner explicitly approves it.
