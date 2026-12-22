# ZED 150-Screen Completion Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Complete the 150 verified ZED workspaces end-to-end, counting a screen only after its UI, Supabase behavior, permissions, and tests are proven.

**Architecture:** Preserve the existing React + TypeScript + Vite app and its current workspace components. Classify the 150 reference work items against existing specialized workspaces, replace generic placeholders incrementally, and keep each delivery isolated on a feature branch with CI evidence.

**Tech Stack:** React, TypeScript, Vite, Supabase, Playwright, GitHub Actions, GitHub Pages.

**Spec:** `docs/ZED_150_SCREEN_INVENTORY_BASELINE.md` and repository guidance.

## Global Constraints

- Do not modify `main` directly; preserve all user changes and worktrees.
- No destructive production data changes, DB resets, schema changes, or RLS/Auth changes without explicit approval.
- Do not invent operational records, product names, prices, barcodes, pack sizes, or product images.
- Keep Arabic RTL and current ZED navigation groups: بيانات أساسية / حركات / تقارير.
- Count only verified complete screens; route presence or placeholder UI is not completion.
- Merge only reviewed PRs with passing required checks; never close PRs merely to clear the queue.
- Deploy through GitHub Pages; do not use Vercel for production.

## Review Focus

- Company/activity scoping: users must never see another company's records.
- Permission denial: direct URL and mutation attempts must be blocked, not merely hidden.
- Empty/error/loading states: no fake demo data or success messages on failures.
- Document lifecycle and stock/account balance effects: no duplicate posting or silent mutation.
- Ambiguous/missing business rules: stop and record a blocker rather than invent behavior.

---

### Task 1: Establish a safe working baseline

**Files:** repository state only; no product code until branch and worktree state are known.

- [ ] Inspect `git status`, all worktrees, branches, open PRs, and current main SHA.
- [ ] Preserve every uncommitted change; never reset, clean, stash-overwrite, or force-push user work.
- [ ] Reconcile open PR branches with main and inspect their complete diffs and checks.
- [ ] Create an isolated worktree/feature branch for each implementation batch.

### Task 2: Complete the authoritative 150-item inventory

**Files:**
- Modify: `docs/ZED_150_SCREEN_INVENTORY_BASELINE.md`
- Create: `docs/ZED_SCREEN_COMPLETION_LEDGER.md`
- Test: inventory validation script or test

- [ ] Resolve the 148 unique navigation labels vs the 150 reference work items by comparing the Silsila reference; do not add guessed labels.
- [ ] Map each item to its existing component, Supabase tables, permissions, operations, and tests.
- [ ] Mark each item as Complete / Partial / Placeholder / Blocked with evidence and owner branch.
- [ ] Add a machine-checkable counter: completed + partial + placeholder + blocked = 150.
- [ ] Verify counter and duplicate mapping tests.

### Task 3: Build a reliable completion gate

**Files:** focused test utilities and Playwright tests following existing repository patterns.

- [ ] Add behavior tests for required CRUD/actions and failure states per workspace type.
- [ ] Assert Supabase calls and company/activity scoping where testable.
- [ ] Test permission enforcement on both UI and server/database paths.
- [ ] Require successful build, relevant unit/integration tests, E2E, and GitHub Actions before changing a ledger item to Complete.
- [ ] Ensure tests validate button outcomes, not just button visibility.

### Task 4: Implement missing workspaces in dependency order

**Files:** existing workspace components and narrowly scoped new components only when necessary.

- [ ] Complete master data and reference screens first.
- [ ] Complete user/role/policy and company/activity isolation next.
- [ ] Complete sales and purchasing workflows.
- [ ] Complete inventory, warehouse, vehicle, and stocktaking workflows.
- [ ] Complete finance, treasury, journals, assets, and reports.
- [ ] Complete HR, e-invoice, manufacturing, and contracting workflows.
- [ ] For every screen, implement loading/empty/error states, validation, save/cancel, correct read/write scope, permission checks, and regression tests.
- [ ] Keep document operations consistent with existing domain rules; never infer accounting or stock posting rules without repository/source evidence.

### Task 5: Review and finish the open PR queue

**Files:** PR #82, #89, #92 and any newly discovered open PRs.

- [ ] Inspect each full diff, base/head SHA, review threads, checks, and behavior.
- [ ] Fix deficiencies on the PR branch; do not merge documentation-only specifications as proof of implementation.
- [ ] Merge only when behavior and checks pass and the change does not conflict with user work.
- [ ] Keep blocked PRs open with a precise blocker; do not close them just to empty the queue.

### Task 6: Publish and report verified progress

**Files:** `docs/ZED_SCREEN_COMPLETION_LEDGER.md`, relevant workflows.

- [ ] Publish through GitHub Pages after CI succeeds.
- [ ] Verify the deployed SHA and smoke-test the live site.
- [ ] Report exact completed, partial, placeholder, blocked, remaining, and percentage counts.
- [ ] Remove an item from Remaining only after all completion gates pass.
