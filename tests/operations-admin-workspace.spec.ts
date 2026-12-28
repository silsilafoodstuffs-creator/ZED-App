import { expect, test, type Page } from "@playwright/test";
import { loginAsAdmin } from "./helpers/auth";

const COMPANY_ID = "47278c99-7743-4dd4-9ce6-d11f28e02504";
const cors = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET, POST, PATCH, DELETE, OPTIONS",
  "access-control-allow-headers": "authorization, apikey, content-type, x-client-info, accept, accept-profile, content-profile, prefer, range, range-unit, x-upsert",
  "access-control-expose-headers": "content-range, x-total-count"
};
const reply = (body: unknown, status = 200) => ({
  status, contentType: "application/json", headers: cors, body: JSON.stringify(body)
});

async function openScreen(page: Page, group: string, section: string, item: string) {
  const main = page.locator(".nav-main-toggle").filter({ hasText: group }).first();
  if ((await main.getAttribute("aria-expanded")) !== "true") await main.click();
  const navGroup = page.locator(".nav-group").filter({ has: main }).first();
  const sub = navGroup.locator(".nav-subgroup-toggle").filter({ hasText: section }).first();
  if ((await sub.getAttribute("aria-expanded")) !== "true") await sub.click();
  await navGroup.locator(".nav-item").filter({ hasText: new RegExp(`^${item}$`) }).first().click();
}

test("activity center reads the shared activity directory without writing to it", async ({ page }) => {
  await loginAsAdmin(page);
  const writes: string[] = [];
  await page.route("**/rest/v1/activity_types*", async route => {
    if (route.request().method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors });
    if (["POST", "PATCH", "DELETE"].includes(route.request().method())) writes.push(route.request().method());
    return route.fulfill(reply([{
      id: "activity-1", code: "Act01", name: "مواد غذائية ومنظفات",
      sort_order: 1, is_active: true, show_in_app: true
    }]));
  });
  await openScreen(page, "إدارة النشاط", "بيانات أساسية", "مركز النشاط");
  await expect(page.getByRole("heading", { name: "مركز النشاط" })).toBeVisible();
  await expect(page.getByRole("cell", { name: "Act01" })).toBeVisible();
  await expect(page.getByRole("cell", { name: "مواد غذائية ومنظفات" })).toBeVisible();
  expect(writes).toEqual([]);
});

test("activity workspace is scoped to the platform company and owner can toggle its state", async ({ page }) => {
  await loginAsAdmin(page);
  let active = true;
  let updateUrl = "";
  page.on("dialog", dialog => dialog.accept());
  await page.route("**/rest/v1/erp_business_workspaces*", async route => {
    const request = route.request();
    if (request.method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors });
    const url = new URL(request.url());
    if (request.method() === "PATCH") {
      updateUrl = request.url();
      active = Boolean((request.postDataJSON() as Record<string, unknown>).is_active);
      return route.fulfill({ status: 204, headers: cors, body: "" });
    }
    return route.fulfill(reply([{
      id: "workspace-1", owner_user_id: "f5fcb7b2-b76d-4098-b0b1-3e37ea8e07c4", workspace_name: "نشاط اختبار", activity_type: "مواد غذائية",
      account_kind: "supplier", is_active: active, created_at: "2026-12-20T10:00:00Z",
      updated_at: "2026-12-20T10:00:00Z", platform_company_id: COMPANY_ID
    }]));
  });
  await openScreen(page, "إدارة النشاط", "حركات", "تشغيل النشاط");
  await expect(page.getByRole("heading", { name: "تشغيل النشاط" })).toBeVisible();
  await expect(page.getByRole("cell", { name: "نشط" })).toBeVisible();
  await page.getByTitle("إيقاف النشاط").click();
  await expect(page.locator('section[dir="rtl"] [role="status"]')).toContainText("تم تحديث حالة النشاط");
  expect(updateUrl).toContain(`platform_company_id=eq.${COMPANY_ID}`);
  await expect(page.getByTitle("تشغيل النشاط")).toBeVisible();
});

test("journal approval calls the posting RPC only after explicit confirmation", async ({ page }) => {
  await loginAsAdmin(page);
  let postedEntry = "";
  let pending = true;
  page.on("dialog", dialog => dialog.accept());
  await page.route("**/rest/v1/erp_journal_entries*", async route => {
    if (route.request().method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors });
    return route.fulfill(reply(pending ? [{
      id: "journal-pending-1", entry_number_display: "JE-TEST-01",
      entry_date: "2026-12-20", description: "قيد اختبار آلي",
      source_type: "manual", status: "draft", created_at: "2026-12-20T10:00:00Z"
    }] : []));
  });
  await page.route("**/rest/v1/rpc/erp_post_journal_entry", async route => {
    postedEntry = String((route.request().postDataJSON() as Record<string, unknown>).p_entry_id || "");
    pending = false;
    return route.fulfill(reply({ success: true }));
  });
  await openScreen(page, "إعدادات عامة", "حركات", "قائمة اعتماد القيود");
  await expect(page.getByRole("heading", { name: "قائمة اعتماد القيود" })).toBeVisible();
  await expect(page.getByRole("cell", { name: "JE-TEST-01" })).toBeVisible();
  await page.getByRole("button", { name: "اعتماد وترحيل" }).click();
  await expect(page.getByText("تم اعتماد وترحيل القيد.", { exact: true })).toBeVisible();
  expect(postedEntry).toBe("journal-pending-1");
  await expect(page.getByText("لا توجد سجلات مطابقة.")).toBeVisible();
});

test("activity review is read-only and renders the audit trail", async ({ page }) => {
  await loginAsAdmin(page);
  const writes: string[] = [];
  await page.route("**/rest/v1/erp_app_activity_log*", async route => {
    if (route.request().method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors });
    if (["POST", "PATCH", "DELETE"].includes(route.request().method())) writes.push(route.request().method());
    return route.fulfill(reply([{
      id: 1, app_id: "app-1", actor_id: "user-1", action: "تحديث بيانات",
      entity_type: "brand", entity_id: "brand-1", details: { field: "brand_name" },
      created_at: "2026-12-20T10:00:00Z", company_id: COMPANY_ID
    }]));
  });
  await openScreen(page, "إعدادات عامة", "حركات", "مراجعة الحركات");
  await expect(page.getByRole("heading", { name: "مراجعة الحركات" })).toBeVisible();
  await expect(page.getByRole("cell", { name: "تحديث بيانات" })).toBeVisible();
  await expect(page.getByRole("cell", { name: "brand", exact: true })).toBeVisible();
  expect(writes).toEqual([]);
});

test("backup creates a company-scoped operational JSON snapshot and can download it", async ({ page }) => {
  test.setTimeout(120_000);
  await loginAsAdmin(page);
  await page.route("**/storage/v1/object/list/**", async route => {
    if (route.request().method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors });
    return route.fulfill(reply([]));
  });
  await page.route("**/storage/v1/object/authenticated/**", async route => {
    return route.fulfill({ status: 404, contentType: "application/json", headers: cors, body: JSON.stringify({ message: "not found" }) });
  });
  let storedBackup: Record<string, any> | null = null;
  await page.route("**/rest/v1/erp_data_backups*", async route => {
    const request = route.request();
    if (request.method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors });
    if (request.method() === "POST") {
      storedBackup = request.postDataJSON() as Record<string, any>;
      return route.fulfill(reply({ id: "backup-1" }, 201));
    }
    return route.fulfill(reply(storedBackup ? [{
      id: "backup-1", backup_id: storedBackup.backup_id,
      backup_type: storedBackup.backup_type, selected_pages: storedBackup.selected_pages,
      record_count: storedBackup.record_count, created_by: storedBackup.created_by,
      created_at: "2026-12-27T10:00:00Z"
    }] : []));
  });
  await page.route("**/rest/v1/erp_company_settings*", route => route.fulfill(reply([
    { id: "setting-1", company_id: COMPANY_ID, setting_key: "currency", setting_value: { code: "EGP" } }
  ])));
  await page.route("**/rest/v1/erp_branches*", route => route.fulfill(reply([
    { id: "branch-1", company_id: COMPANY_ID, branch_name: "الفرع الرئيسي" }
  ])));
  await page.route("**/rest/v1/erp_journal_entries*", route => route.fulfill(reply([
    { id: "entry-1", company_id: COMPANY_ID, entry_number: 1, status: "posted" }
  ])));
  await page.route("**/rest/v1/erp_journal_lines*", route => route.fulfill(reply([
    { id: "line-1", entry_id: "entry-1", debit: 100, credit: 0 }
  ])));

  await openScreen(page, "إعدادات عامة", "حركات", "النسخ الاحتياطي");
  await expect(page.getByRole("heading", { name: "النسخ الاحتياطي" })).toBeVisible();
  test.setTimeout(180_000);
  const downloadPromise = page.waitForEvent("download", { timeout: 150_000 }).then(value => ({ value })).catch(() => null);
  const failurePromise = page.getByRole("alert").waitFor({ state: "visible", timeout: 150_000 })
    .then(async () => ({ error: await page.getByRole("alert").textContent() })).catch(() => null);
  await page.getByRole("button", { name: "إنشاء نسخة", exact: true }).click();
  const outcome = await Promise.race([downloadPromise, failurePromise]);
  if (!outcome) throw new Error("لم يظهر تنزيل أو تنبيه خطأ خلال 150 ثانية.");
  if ("error" in outcome) throw new Error("فشل إنشاء النسخة قبل التنزيل: " + outcome.error);
  const download = outcome.value;
  await expect(page.getByText(/تم إنشاء نسخة غير مكتملة وتنزيلها/)).toBeVisible();
  expect(download.suggestedFilename()).toMatch(/^ZED-.*\.json$/);
  expect(storedBackup?.company_id).toBe(COMPANY_ID);
  expect(storedBackup?.payload.format).toBe("zed-company-backup");
  expect(storedBackup?.payload.checksum).toMatch(/^[0-9a-f]{64}$/);
  expect(storedBackup?.payload.summary.complete).toBe(false);
  expect(storedBackup?.payload.tables.erp_journal_lines[0].entry_id).toBe("entry-1");
  await expect(page.getByRole("cell", { name: storedBackup?.backup_id, exact: true })).toBeVisible();
});
