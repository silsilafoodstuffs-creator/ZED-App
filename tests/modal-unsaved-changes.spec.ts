import { expect, test, type Page } from "@playwright/test";
import { loginAsAdmin } from "./helpers/auth";

const companyId = "47278c99-7743-4dd4-9ce6-d11f28e02504";
const corsHeaders = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET, POST, PATCH, DELETE, OPTIONS",
  "access-control-allow-headers": "authorization, apikey, content-type, x-client-info, accept, accept-profile, content-profile, prefer, range, range-unit, x-upsert",
  "access-control-expose-headers": "content-range, x-total-count"
};

async function openScreen(page: Page, group: string, section: string, item: string) {
  const main = page.locator(".nav-main-toggle").filter({ hasText: group }).first();
  if ((await main.getAttribute("aria-expanded")) !== "true") await main.click();
  const navGroup = page.locator(".nav-group").filter({ has: main }).first();
  const sub = navGroup.locator(".nav-subgroup-toggle").filter({ hasText: section }).first();
  if ((await sub.getAttribute("aria-expanded")) !== "true") await sub.click();
  await navGroup.locator(".nav-item").filter({ hasText: new RegExp(`^${item}$`) }).first().click();
}

async function mockReadOnlyRest(page: Page, userTypes = false, writes: string[] = []) {
  await page.unroute("**/rest/v1/**");
  await page.route("**/rest/v1/**", async route => {
    const request = route.request();
    if (request.method() === "OPTIONS") {
      await route.fulfill({ status: 204, headers: corsHeaders });
      return;
    }
    if (["POST", "PATCH", "DELETE"].includes(request.method())) writes.push(request.method());
    const table = new URL(request.url()).pathname.split("/").pop() || "";
    const data = userTypes && table === "erp_user_types" ? [{
      id: "user-type-test", company_id: companyId, type_code: 1, type_code_display: "UT001",
      name_ar: "مدير النظام", description: "مدير النظام", image_data: null, is_active: true, show_at_login: true
    }] : [];
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      headers: { ...corsHeaders, "content-range": `0-${Math.max(0, data.length - 1)}/${data.length}` },
      body: JSON.stringify(data)
    });
  });
}

test("Users modal asks before discarding dirty changes; continue and Escape preserve the draft", async ({ page }) => {
  await loginAsAdmin(page);
  await mockReadOnlyRest(page, true);
  await openScreen(page, "إعدادات عامة", "بيانات أساسية", "المستخدمين");
  await page.getByRole("button", { name: "إضافة مستخدم", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "إضافة سجل مستخدم" });
  await expect(dialog).toBeVisible();
  const name = dialog.getByLabel("اسم المستخدم *");
  await name.fill("اختبار عدم فقد التعديلات");
  await dialog.locator(".users-editor-head .users-modal-close").click();
  const confirm = page.getByRole("alertdialog", { name: "هل ترغب في حفظ التعديلات؟" });
  await expect(confirm).toBeVisible();
  await confirm.getByRole("button", { name: "إلغاء الأمر" }).click();
  await expect(dialog).toBeVisible();
  await expect(name).toHaveValue("اختبار عدم فقد التعديلات");
  await page.keyboard.press("Escape");
  await expect(confirm).toBeVisible();
  await confirm.getByRole("button", { name: "لا، تجاهل التعديلات" }).click();
  await expect(dialog).toBeHidden();
});

test("Restaurant editor protects dirty forms on backdrop and Escape without writing data", async ({ page }) => {
  await loginAsAdmin(page);
  const writes: string[] = [];
  await mockReadOnlyRest(page, false, writes);
  await openScreen(page, "المطاعم", "بيانات أساسية", "فروع المطاعم");
  await expect(page.getByRole("heading", { name: "فروع المطاعم" })).toBeVisible();
  await page.getByRole("button", { name: "إضافة جديد" }).click();
  const dialog = page.getByRole("dialog", { name: "تحرير سجل المطاعم" });
  await expect(dialog).toBeVisible();
  const field = dialog.getByPlaceholder("أدخل اسم الفرع");
  await field.fill("فرع اختبار عدم فقد التعديلات");
  await page.locator(".rz-form-overlay").first().click({ position: { x: 8, y: 8 } });
  const confirm = page.getByRole("alertdialog", { name: "هل ترغب في حفظ التعديلات؟" });
  await expect(confirm).toBeVisible();
  await confirm.getByRole("button", { name: "إلغاء الأمر" }).click();
  await expect(field).toHaveValue("فرع اختبار عدم فقد التعديلات");
  await page.keyboard.press("Escape");
  await expect(confirm).toBeVisible();
  await confirm.getByRole("button", { name: "لا، تجاهل التعديلات" }).click();
  await expect(dialog).toBeHidden();
  expect(writes).toEqual([]);
});

test("Advanced operations editor asks before discarding a changed draft", async ({ page }) => {
  await loginAsAdmin(page);
  const writes: string[] = [];
  await mockReadOnlyRest(page, false, writes);
  await openScreen(page, "المخازن", "حركات", "طاقة السيارات");
  await expect(page.getByRole("heading", { name: "أسطول السيارات وطاقة النقل" })).toBeVisible();
  await page.getByRole("button", { name: "إضافة سجل" }).click();
  const dialog = page.getByRole("dialog", { name: /تحرير/ });
  await expect(dialog).toBeVisible();
  const field = dialog.locator(".zed-grid-editor-modal input").first();
  await field.fill("MODAL-DRAFT-001");
  await dialog.getByRole("button", { name: "إلغاء" }).click();
  const confirm = page.getByRole("alertdialog", { name: "هل ترغب في حفظ التعديلات؟" });
  await expect(confirm).toBeVisible();
  await confirm.getByRole("button", { name: "إلغاء الأمر" }).click();
  await expect(field).toHaveValue("MODAL-DRAFT-001");
  await page.keyboard.press("Escape");
  await expect(confirm).toBeVisible();
  await confirm.getByRole("button", { name: "لا، تجاهل التعديلات" }).click();
  await expect(dialog).toBeHidden();
  expect(writes).toEqual([]);
});


test("Shared EditDrawer asks to save dirty customer data before Escape closes it", async ({ page }) => {
  await loginAsAdmin(page);
  const writes: string[] = [];
  await mockReadOnlyRest(page, false, writes);
  await openScreen(page, "المبيعات", "بيانات أساسية", "العملاء");
  await expect(page.getByRole("heading", { name: "ملفات العملاء" })).toBeVisible();
  await page.getByRole("button", { name: "إضافة عميل" }).click();
  const drawer = page.getByRole("dialog", { name: "إضافة عميل" });
  await expect(drawer).toBeVisible();
  const name = drawer.getByLabel("الاسم *");
  await name.fill("عميل اختبار النافذة المشتركة");
  await page.keyboard.press("Escape");
  const confirm = page.getByRole("alertdialog", { name: "هل ترغب في حفظ التعديلات؟" });
  await expect(confirm).toBeVisible();
  await confirm.getByRole("button", { name: "إلغاء الأمر" }).click();
  await expect(drawer).toBeVisible();
  await expect(name).toHaveValue("عميل اختبار النافذة المشتركة");
  await page.keyboard.press("Escape");
  await expect(confirm).toBeVisible();
  await confirm.getByRole("button", { name: "لا، تجاهل التعديلات" }).click();
  await expect(drawer).toBeHidden();
  expect(writes).toEqual([]);
});


test("Construction stock movement dialog protects an edited movement draft", async ({ page }) => {
  await loginAsAdmin(page);
  const writes: string[] = [];
  await mockReadOnlyRest(page, false, writes);
  await openScreen(page, "المقاولات", "حركات", "حركات مواد المشروعات");
  await page.getByRole("button", { name: "تسجيل حركة مواد" }).click();
  const dialog = page.getByRole("dialog", { name: "تسجيل حركة مواد المشروع" });
  await expect(dialog).toBeVisible();
  const quantity = dialog.getByLabel("الكمية");
  await quantity.fill("3.5");
  await page.keyboard.press("Escape");
  const confirm = page.getByRole("alertdialog", { name: "هل ترغب في حفظ التعديلات؟" });
  await expect(confirm).toBeVisible();
  await confirm.getByRole("button", { name: "إلغاء الأمر" }).click();
  await expect(quantity).toHaveValue("3.5");
  await page.keyboard.press("Escape");
  await expect(confirm).toBeVisible();
  await confirm.getByRole("button", { name: "لا، تجاهل التعديلات" }).click();
  await expect(dialog).toBeHidden();
  expect(writes).toEqual([]);
});

test("Production execution dialog protects the execution draft before closing", async ({ page }) => {
  await loginAsAdmin(page);
  const writes: string[] = [];
  await page.unroute("**/rest/v1/**");
  await page.route("**/rest/v1/**", async route => {
    const request = route.request();
    if (request.method() === "OPTIONS") { await route.fulfill({ status: 204, headers: corsHeaders }); return; }
    if (["POST", "PATCH", "DELETE"].includes(request.method())) writes.push(request.method());
    const table = new URL(request.url()).pathname.split("/").pop() || "";
    const data = table === "erp_production_orders" ? [{
      id: "production-order-modal-1", company_id: companyId, order_code: "PRD-MODAL-01",
      bom_id: "bom-1", product_id: "item-1", product_name: "منتج اختبار",
      planned_quantity: 10, produced_quantity: 2, status: "in_progress",
      planned_start: "2026-12-24", planned_end: "2026-12-24", estimated_cost: 100,
      actual_cost: 0, actual_hours: 0
    }] : [];
    await route.fulfill({ status: 200, contentType: "application/json", headers: { ...corsHeaders, "content-range": `0-${Math.max(0, data.length - 1)}/${data.length}` }, body: JSON.stringify(data) });
  });
  await openScreen(page, "التصنيع", "حركات", "أوامر الإنتاج");
  await expect(page.getByRole("heading", { name: "أوامر الإنتاج والتشغيل" })).toBeVisible();
  await page.getByRole("button", { name: "تنفيذ التشغيل" }).click();
  const dialog = page.getByRole("dialog", { name: "تنفيذ أمر الإنتاج" });
  await expect(dialog).toBeVisible();
  const quantity = dialog.getByLabel("الكمية المنتجة");
  await quantity.fill("4");
  await page.keyboard.press("Escape");
  const confirm = page.getByRole("alertdialog", { name: "هل ترغب في حفظ التعديلات؟" });
  await expect(confirm).toBeVisible();
  await confirm.getByRole("button", { name: "إلغاء الأمر" }).click();
  await expect(quantity).toHaveValue("4");
  await page.keyboard.press("Escape");
  await expect(confirm).toBeVisible();
  await confirm.getByRole("button", { name: "لا، تجاهل التعديلات" }).click();
  await expect(dialog).toBeHidden();
  expect(writes).toEqual([]);
});


test("User branch and warehouse scope modal protects changed permission selections", async ({ page }) => {
  await loginAsAdmin(page);
  const writes: string[] = [];
  await page.route("**/rest/v1/erp_branches*", async route => {
    if (route.request().method() === "OPTIONS") { await route.fulfill({ status: 204, headers: corsHeaders }); return; }
    await route.fulfill({ status: 200, contentType: "application/json", headers: { ...corsHeaders, "content-range": "0-0/1" }, body: JSON.stringify([{ id: "branch-modal-1", branch_name: "فرع اختبار الصلاحيات", is_active: true }]) });
  });
  await page.route("**/rest/v1/erp_warehouses*", async route => {
    if (route.request().method() === "OPTIONS") { await route.fulfill({ status: 204, headers: corsHeaders }); return; }
    await route.fulfill({ status: 200, contentType: "application/json", headers: { ...corsHeaders, "content-range": "0-0/1" }, body: JSON.stringify([{ id: "warehouse-modal-1", branch_id: "branch-modal-1", warehouse_name: "مخزن اختبار الصلاحيات", parent_warehouse_id: null, is_active: true }]) });
  });
  await page.route("**/rest/v1/erp_user_branch_warehouse_access*", async route => {
    if (route.request().method() === "OPTIONS") { await route.fulfill({ status: 204, headers: corsHeaders }); return; }
    if (["POST", "PATCH", "DELETE"].includes(route.request().method())) writes.push(route.request().method());
    await route.fulfill({ status: 200, contentType: "application/json", headers: { ...corsHeaders, "content-range": "0-0/0" }, body: "[]" });
  });
  await openScreen(page, "إعدادات عامة", "بيانات أساسية", "المستخدمين");
  await page.getByRole("navigation", { name: "أقسام المستخدمين" }).getByRole("button", { name: "التسلسل والأنشطة", exact: true }).click();
  const adminRow = page.locator(".users-table-scroll tbody tr").filter({ hasText: "ادمن" }).first();
  await adminRow.getByRole("button", { name: "الفروع والمخازن" }).click();
  const dialog = page.getByRole("dialog", { name: /الفروع والمخازن/ });
  await expect(dialog).toBeVisible();
  const choice = dialog.locator(".users-access-row input[type=checkbox]").first();
  await choice.check();
  await dialog.getByLabel("إغلاق").click();
  const confirm = page.getByRole("alertdialog", { name: "هل ترغب في حفظ التعديلات؟" });
  await expect(confirm).toBeVisible();
  await confirm.getByRole("button", { name: "إلغاء الأمر" }).click();
  await expect(choice).toBeChecked();
  await page.keyboard.press("Escape");
  await expect(confirm).toBeVisible();
  await confirm.getByRole("button", { name: "لا، تجاهل التعديلات" }).click();
  await expect(dialog).toBeHidden();
  expect(writes).toEqual([]);
});


test("Brand image picker asks before closing when a local image is selected but not saved", async ({ page }) => {
  await loginAsAdmin(page);
  const writes: string[] = [];
  await page.unroute("**/rest/v1/**");
  await page.route("**/rest/v1/**", async route => {
    const request = route.request();
    if (request.method() === "OPTIONS") { await route.fulfill({ status: 204, headers: corsHeaders }); return; }
    if (["POST", "PATCH", "DELETE"].includes(request.method())) writes.push(request.method());
    const table = new URL(request.url()).pathname.split("/").pop() || "";
    const data = table === "erp_brands" ? [{
      id: "brand-modal-1", company_id: companyId, brand_code: "BR-MODAL-01",
      brand_name: "براند اختبار النافذة", brand_group: "مجموعة الاختبار", brand_group_id: null,
      activity_code: "Act01", is_active: true, show_in_app: true, display_order: 1,
      logo_data: null, logo_mime_type: null
    }] : [];
    await route.fulfill({ status: 200, contentType: "application/json", headers: { ...corsHeaders, "content-range": `0-${Math.max(0, data.length - 1)}/${data.length}` }, body: JSON.stringify(data) });
  });
  await openScreen(page, "المخازن", "بيانات أساسية", "البراندات");
  await page.getByRole("button", { name: /براندات بدون صور/ }).click();
  const dialog = page.getByRole("dialog", { name: "البراندات بدون صور" });
  await expect(dialog).toBeVisible();
  await dialog.getByRole("button", { name: "تعديل" }).click();
  const file = dialog.locator('input[type="file"]').first();
  await file.setInputFiles({ name: "brand-test.png", mimeType: "image/png", buffer: Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/lWQAAAAASUVORK5CYII=", "base64") });
  await expect(dialog.getByText("brand-test.png")).toBeVisible();
  await dialog.getByLabel("إغلاق").click();
  const confirm = page.getByRole("alertdialog", { name: "هل ترغب في حفظ التعديلات؟" });
  await expect(confirm).toBeVisible();
  await confirm.getByRole("button", { name: "إلغاء الأمر" }).click();
  await expect(dialog.getByText("brand-test.png")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(confirm).toBeVisible();
  await confirm.getByRole("button", { name: "لا، تجاهل الصور" }).click();
  await expect(dialog).toBeHidden();
  expect(writes).toEqual([]);
});
