import { expect, test } from "@playwright/test";
import { createBackup, simulateRestore, verifyBackup, type Backup, type BackupSource, type Row } from "../src/backup/engine";
import { TABLES } from "../src/backup/manifest";

const A = "company-a", B = "company-b";
const data = (): Record<string, Row[]> => ({
  erp_companies: [{ id: A }, { id: B }],
  erp_accounts: [{ id: "acc", company_id: A, parent_id: null }, { id: "other", company_id: B }],
  erp_journal_entries: [{ id: "je", company_id: A }],
  erp_journal_lines: [{ id: "jl", entry_id: "je", account_id: "acc" }, { id: "x", entry_id: "foreign" }],
  erp_items: Array.from({ length: 2501 }, (_, i) => ({ id: "item-" + String(i).padStart(5, "0"), company_id: A }))
});

function fake(db = data(), broken: string[] = [], brokenFile = false): BackupSource {
  return {
    async page(table, filter, _order, from, to) {
      if (broken.includes(table)) return { rows: [], total: null, error: "permission denied" };
      const all = (db[table] || []).filter(r => filter.values.includes(String(r[filter.column])));
      return { rows: all.slice(from, to + 1), total: all.length };
    },
    async list(bucket, prefix) {
      if (bucket !== "erp-company-assets") return { entries: [] };
      if (prefix === A) return { entries: [{ name: "docs", folder: true }] };
      return { entries: prefix === A + "/docs" ? [{ name: "logo.png", folder: false, type: "image/png" }] : [] };
    },
    async download() { return brokenFile ? { error: "not found" } : { bytes: new Uint8Array([1, 2, 3]) }; }
  };
}
const reread = (b: Backup) => JSON.parse(JSON.stringify(b)) as Backup;

test("full backup: pagination, company isolation, nested files, integrity after re-reading", async () => {
  const backup = await createBackup(fake(), A);
  expect(backup.tables.erp_items).toHaveLength(2501);
  expect(backup.tables.erp_accounts.map(r => r.id)).toEqual(["acc"]);
  expect(backup.tables.erp_journal_lines.map(r => r.id)).toEqual(["jl"]);
  expect(backup.files.map(f => f.path)).toEqual([A + "/docs/logo.png"]);
  const report = await verifyBackup(reread(backup), A);
  expect(report).toMatchObject({ valid: true, complete: false, files: 1 });
  expect(report.warnings).toHaveLength(1);
});

test("tampering, another company and broken files are rejected or reported", async () => {
  const backup = await createBackup(fake(), A);
  const changed = reread(backup); changed.tables.erp_accounts[0].id = "zzz";
  expect((await verifyBackup(changed, A)).valid).toBe(false);
  const file = reread(backup); file.files[0].base64 = "AAAA";
  expect((await verifyBackup(file, A)).errors.join()).toContain("ملف تالف");
  expect((await verifyBackup(backup, B)).valid).toBe(false);
  await expect(simulateRestore(fake(), backup, B)).rejects.toThrow("شركة أخرى");
  const partial = await createBackup(fake(data(), ["erp_journal_entries"], true), A);
  const report = await verifyBackup(partial, A);
  expect(report.complete).toBe(false);
  expect(report.warnings.join()).toContain("erp_journal_lines");
  expect(report.warnings.join()).toContain("logo.png");
});

test("restore simulation counts missing, identical, conflicting and current-only rows", async () => {
  const backup = await createBackup(fake(), A);
  const now = data();
  now.erp_accounts = [{ id: "acc", company_id: A, parent_id: "changed" }, { id: "new", company_id: A }];
  now.erp_journal_lines = [];
  const snapshot = JSON.stringify(now);
  const plan = await simulateRestore(fake(now), backup, A);
  expect(plan.find(p => p.table === "erp_accounts")).toMatchObject({ conflicts: 1, onlyCurrent: 1, missing: 0 });
  expect(plan.find(p => p.table === "erp_journal_lines")).toMatchObject({ missing: 1 });
  expect(plan.find(p => p.table === "erp_items")).toMatchObject({ identical: 2501 });
  expect(JSON.stringify(now)).toBe(snapshot);
});

test("parents are ordered before children", () => {
  const at = (n: string) => TABLES.findIndex(t => t.name === n);
  expect(at("erp_accounts")).toBeLessThan(at("erp_journal_lines"));
  expect(at("erp_journal_entries")).toBeLessThan(at("erp_journal_lines"));
  expect(at("erp_items")).toBeLessThan(at("erp_sales_lines"));
});

test("ad images referenced by rows are copied even when the bucket cannot be listed", async () => {
  const db = data();
  db.erp_managed_apps = [{ id: "app", company_id: A }];
  db.erp_app_assets = [{ id: "asset", app_id: "app", url: `https://x.test/storage/v1/object/public/silsila-public-ads/${A}/app/banner_ad/a.png` }];
  const backup = await createBackup(fake(db), A);
  expect(backup.files.map(f => f.path)).toContain(A + "/app/banner_ad/a.png");
});
