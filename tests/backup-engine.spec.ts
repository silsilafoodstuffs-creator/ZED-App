import { expect, test } from "@playwright/test";
import { createBackup, sha256, stable, simulateRestore, verifyBackup, type Backup, type BackupSource, type Row } from "../src/backup/engine";
import { TABLES } from "../src/backup/manifest";

const A = "company-a", B = "company-b";
const data = (): Record<string, Row[]> => ({
  erp_companies: [{ id: A }, { id: B }],
  erp_accounts: [{ id: "acc", company_id: A, parent_id: null }, { id: "other", company_id: B }],
  erp_journal_entries: [{ id: "je", company_id: A }],
  erp_journal_lines: [{ id: "jl", entry_id: "je", account_id: "acc" }, { id: "x", entry_id: "foreign" }],
  erp_items: Array.from({ length: 2501 }, (_, i) => ({ id: "item-" + String(i).padStart(5, "0"), company_id: A }))
});

function fake(db = data(), broken: string[] = [], brokenFile = false, brokenBucket = false): BackupSource {
  return {
    async page(table, filter, _order, from, to) {
      if (broken.includes(table)) return { rows: [], total: null, error: "permission denied" };
      const all = (db[table] || []).filter(r => filter.values.includes(String(r[filter.column])));
      return { rows: all.slice(from, to + 1), total: all.length };
    },
    async list(bucket, prefix) {
      if (brokenBucket && bucket === "silsila-public-ads") return { entries: [], error: "permission denied to list bucket" };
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

test("storage bucket listing failures are recorded and never reported as a complete backup", async () => {
  const backup = await createBackup(fake(data(), [], false, true), A);
  expect(backup.failures.some(f => f.target.startsWith("silsila-public-ads/"))).toBe(true);
  const report = await verifyBackup(backup, A);
  expect(report.valid).toBe(true);
  expect(report.complete).toBe(false);
  expect(report.warnings.join(" ")).toContain("permission denied to list bucket");
});

test("manifest includes all retained company category recovery snapshots", () => {
  const byName = new Map(TABLES.map(spec => [spec.name, spec]));
  expect(byName.get("erp_item_categories_archive_20261028")?.key).toEqual(["id"]);
  expect(byName.get("erp_item_categories_pre_activity_recode_20261118")?.key).toEqual(["id"]);
  expect(byName.get("erp_item_categories_pre_recovery_20261118")?.key).toEqual(["id"]);
  expect(byName.get("erp_item_category_assignments_backup_20261028")?.key)
    .toEqual(["company_id", "item_id", "category_code", "activity_code"]);
});

test("restore simulation explicitly reports tables missing from an otherwise valid backup", async () => {
  const backup = await createBackup(fake(), A);
  delete backup.tables.erp_accounts;
  const { checksum: _checksum, ...body } = backup;
  backup.checksum = await sha256(stable(body));
  const plan = await simulateRestore(fake(), backup, A);
  expect(plan).toHaveLength(TABLES.length);
  expect(plan.find(p => p.table === "erp_accounts")).toMatchObject({
    inBackup: 0,
    error: "الجدول غير موجود في النسخة"
  });
  expect(backup.excluded.join(" ")).toContain("erp_data_backups");
});

test("ad images referenced by actual storage_path rows are copied when bucket listing is unavailable", async () => {
  const db = data();
  db.erp_managed_apps = [{ id: "app", company_id: A }];
  db.erp_app_assets = [{ id: "asset", app_id: "app", storage_path: `${A}/app/banner_ad/a.png`, mime_type: "image/png" }];
  const backup = await createBackup(fake(db, [], false, true), A);
  expect(backup.files.map(f => f.path)).toContain(A + "/app/banner_ad/a.png");
  expect(backup.files.find(f => f.path.endsWith("a.png"))?.type).toBe("image/png");
  const report = await verifyBackup(reread(backup), A);
  expect(report.complete).toBe(false);
  expect(report.warnings.join(" ")).toContain("permission denied to list bucket");
});

test("ad fallback ignores relative paths that may belong to another Storage bucket", async () => {
  const db = data();
  db.erp_items[0].image_path = `${A}/products/item.png`;
  const backup = await createBackup(fake(db, [], false, true), A);
  expect(backup.files.some(file => file.bucket === "silsila-public-ads" && file.path.endsWith("item.png"))).toBe(false);
});
