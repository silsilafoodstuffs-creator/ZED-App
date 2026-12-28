import ExcelJS from "exceljs";
import { loginAsAdmin } from "./helpers/auth";
import { test, expect } from "@playwright/test";

test("users workspace displays the requested tab order and user management controls", async ({ page }) => {
  const pageErrors: string[] = [];
  page.on("pageerror", error => pageErrors.push(error.message));

  await loginAsAdmin(page);
  const settings = page.locator(".nav-main-toggle").filter({ hasText: "إعدادات عامة" });
  if (await settings.getAttribute("aria-expanded") !== "true") await settings.click();
  const basic = page.locator(".nav-subgroup-toggle").filter({ hasText: "بيانات أساسية" });
  if (await basic.getAttribute("aria-expanded") !== "true") await basic.click();
  await page.locator(".nav-item").filter({ hasText: "المستخدمين" }).click();

  await expect(page.getByRole("heading", { name: "المستخدمين والصلاحيات", exact: true })).toBeVisible();
  const tabLabels = await page.locator(".users-tabs button").evaluateAll(buttons => buttons.map(button => Array.from(button.childNodes).filter(node => node.nodeType === Node.TEXT_NODE).map(node => node.textContent || "").join("").replace(/\s+/g, " ").trim()));
  expect(tabLabels).toEqual([
    "أنواع المستخدمين",
    "المستخدمين",
    "التسلسل والأنشطة",
    "تصنيفات المستخدمين",
    "قوالب صلاحيات المستخدمين",
    "صلاحيات المستخدمين",
    "طلبات التسجيل"
  ]);
  await expect(page.locator(".users-list-panel h3")).toHaveText("المستخدمين");
  await page.getByRole("navigation", { name: "أقسام المستخدمين" }).getByRole("button", { name: "تصنيفات المستخدمين", exact: true }).click();
  await expect(page.locator(".users-classification-type-tabs")).toBeVisible();
  await expect(page.locator(".users-classification-type-tabs button").first()).toContainText("كل الأنواع");
  await page.locator(".users-classification-type-tabs button").first().click();
  await page.locator(".users-tabs button").nth(1).click();
  await expect(page.locator(".users-data-grid tbody tr")).toHaveCount(3);
  await expect(page.locator(".users-data-grid tbody")).toContainText("حساب خارجي");
  await expect(page.locator(".users-data-grid tbody")).toContainText("مالك المنشأة");
  await expect(page.getByPlaceholder("ابحث بالكود أو الاسم أو النوع أو الموظف...")).toBeVisible();
  await expect(page.getByRole("button", { name: "تحديث", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "تصدير Excel", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "CSV", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "طباعة / PDF", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "استيراد Excel", exact: true })).toBeVisible();
  await page.locator(".users-tabs button").filter({ hasText: "طلبات التسجيل" }).click();
  await expect(page.locator(".users-list-panel h3")).toHaveText("طلبات التسجيل");
  await expect(page.locator(".users-list-panel")).toContainText("لا توجد طلبات تسجيل حالية.");

  let approved = false;
  await page.route("**/rest/v1/erp_registration_requests*", async route => {
    const row = {
      id: "reg-test-0001",
      auth_user_id: "c4f98b0d-4e64-4b11-a7a2-3d8c3eab2e33",
      request_kind: "join_activity",
      request_name: "مستخدم طلب الانضمام",
      requester_email: "joiner@example.com",
      requester_phone: "+201000000000",
      requested_activity_code: "Act01",
      requested_activity_name: null,
      requested_user_type_name: "مورد",
      owner_user_id: null,
      status: approved ? "approved" : "pending_admin",
      created_at: "2026-12-15T00:00:00.000Z",
      owner_approved_at: "2026-12-15T00:10:00.000Z",
      admin_approved_at: approved ? "2026-12-15T00:20:00.000Z" : null
    };
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      headers: { "access-control-allow-origin": "*", "content-range": "0-0/1" },
      body: JSON.stringify([row])
    });
  });
  await page.route("**/rest/v1/rpc/zed_approve_registration_request", async route => {
    approved = true;
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      headers: { "access-control-allow-origin": "*" },
      body: JSON.stringify({ status: "approved", activity_code: "Act01", user_code: "Usr0200002" })
    });
  });
  await page.getByRole("button", { name: "تحديث", exact: true }).click();
  await expect(page.getByRole("button", { name: "اعتماد الإدارة" })).toBeVisible();
  await page.getByRole("button", { name: "اعتماد الإدارة" }).click();
  await expect(page.locator(".users-feedback")).toContainText("تم اعتماد الطلب وإنشاء ارتباط المستخدم بالنشاط.");
  await expect(page.locator(".toast")).toContainText("تم تنفيذ العملية بنجاح");

  expect(pageErrors).toEqual([]);
});


test("activity owner approval is required before the admin approval step", async ({ page }) => {
  await loginAsAdmin(page);
  await page.evaluate(() => {
    sessionStorage.setItem("zed-user-id", "6999bcf9-0680-4282-810b-5e12178d874d");
    sessionStorage.removeItem("zed-is-platform-admin");
  });
  const settings = page.locator(".nav-main-toggle").filter({ hasText: "إعدادات عامة" });
  if (await settings.getAttribute("aria-expanded") !== "true") await settings.click();
  const basic = page.locator(".nav-subgroup-toggle").filter({ hasText: "بيانات أساسية" });
  if (await basic.getAttribute("aria-expanded") !== "true") await basic.click();
  await page.locator(".nav-item").filter({ hasText: "المستخدمين" }).click();
  await page.locator(".users-tabs button").filter({ hasText: "طلبات التسجيل" }).click();

  let ownerApproved = false;
  await page.route("**/rest/v1/erp_registration_requests*", async route => {
    const row = {
      id: "reg-owner-test-0001",
      auth_user_id: "c4f98b0d-4e64-4b11-a7a2-3d8c3eab2e33",
      request_kind: "join_activity",
      request_name: "مستخدم ينتظر موافقة صاحب النشاط",
      requester_email: "owner-approval@example.com",
      requester_phone: "+201000000000",
      requested_activity_code: "Act01",
      requested_activity_name: null,
      requested_user_type_name: "مورد",
      owner_user_id: "6999bcf9-0680-4282-810b-5e12178d874d",
      status: ownerApproved ? "pending_admin" : "pending_owner",
      created_at: "2026-12-15T00:00:00.000Z",
      owner_approved_at: ownerApproved ? "2026-12-15T00:10:00.000Z" : null,
      admin_approved_at: null
    };
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      headers: { "access-control-allow-origin": "*", "content-range": "0-0/1" },
      body: JSON.stringify([row])
    });
  });
  await page.route("**/rest/v1/rpc/zed_approve_registration_request", async route => {
    ownerApproved = true;
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      headers: { "access-control-allow-origin": "*" },
      body: JSON.stringify({ status: "pending_admin", message: "تمت موافقة صاحب النشاط، والطلب بانتظار اعتماد الإدارة." })
    });
  });
  await page.getByRole("button", { name: "تحديث", exact: true }).click();
  await expect(page.getByRole("button", { name: "موافقة صاحب النشاط" })).toBeVisible();
  await expect(page.getByRole("button", { name: "اعتماد الإدارة" })).toHaveCount(0);
  await page.getByRole("button", { name: "موافقة صاحب النشاط" }).click();
  await expect(page.locator(".users-feedback")).toContainText("تمت موافقة صاحب النشاط، وأُحيل الطلب إلى الإدارة.");
  await expect(page.locator(".users-table-scroll")).toContainText("بانتظار الإدارة");
  await expect(page.getByRole("button", { name: "موافقة صاحب النشاط" })).toHaveCount(0);
});


test("new ERP users can be prepared for secure Auth invitation and templates can add missing screens", async ({ page }) => {
  await loginAsAdmin(page);
  const settings = page.locator(".nav-main-toggle").filter({ hasText: "إعدادات عامة" });
  if (await settings.getAttribute("aria-expanded") !== "true") await settings.click();
  const basic = page.locator(".nav-subgroup-toggle").filter({ hasText: "بيانات أساسية" });
  if (await basic.getAttribute("aria-expanded") !== "true") await basic.click();
  await page.locator(".nav-item").filter({ hasText: "المستخدمين" }).click();

  await page.getByRole("button", { name: "إضافة مستخدم" }).click();
  await expect(page.getByLabel("البريد الإلكتروني لحساب الدخول")).toBeVisible();
  await expect(page.getByLabel("دور العضوية")).toBeEnabled();
  await expect(page.getByLabel("قالب الصلاحيات")).toBeEnabled();
  await expect(page.getByLabel("اسم المستخدم *")).toBeVisible();
  await expect(page.getByText("الاسم الإنجليزي")).toHaveCount(0);
  page.once("dialog", dialog => void dialog.accept());
  await page.locator(".users-modal-close").click();

  await page.locator(".users-tabs button").filter({ hasText: "قوالب صلاحيات المستخدمين" }).click();
  const templateRows = page.locator(".users-master-detail > table tbody tr");
  if (await templateRows.count()) {
    await templateRows.first().click();
    await expect(page.getByRole("button", { name: "إضافة شاشة", exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "إضافة كل الشاشات الناقصة", exact: true })).toBeVisible();
  }
});


test("users workspace exports a real XLSX workbook and exposes browser PDF printing", async ({ page }) => {
  await loginAsAdmin(page);
  const settings = page.locator(".nav-main-toggle").filter({ hasText: "إعدادات عامة" });
  if (await settings.getAttribute("aria-expanded") !== "true") await settings.click();
  const basic = page.locator(".nav-subgroup-toggle").filter({ hasText: "بيانات أساسية" });
  if (await basic.getAttribute("aria-expanded") !== "true") await basic.click();
  await page.locator(".nav-item").filter({ hasText: "المستخدمين" }).click();

  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "تصدير Excel", exact: true }).click()
  ]);
  expect(download.suggestedFilename()).toBe("zed-users-users.xlsx");

  await page.evaluate(() => { window.print = () => { (window as any).__zedPrintCalled = true; }; });
  await page.getByRole("button", { name: "طباعة / PDF", exact: true }).click();
  await expect.poll(() => page.evaluate(() => Boolean((window as any).__zedPrintCalled))).toBe(true);
});


test("administrator activity scope inherits every visible activity and project access uses the ERP user ID", async ({ page }) => {
  await loginAsAdmin(page);
  const settings = page.locator(".nav-main-toggle").filter({ hasText: "إعدادات عامة" });
  if (await settings.getAttribute("aria-expanded") !== "true") await settings.click();
  const basic = page.locator(".nav-subgroup-toggle").filter({ hasText: "بيانات أساسية" });
  if (await basic.getAttribute("aria-expanded") !== "true") await basic.click();
  await page.locator(".nav-item").filter({ hasText: "المستخدمين" }).click();

  let rpcBody: Record<string, unknown> | null = null;
  await page.route("**/rest/v1/rpc/erp_get_user_project_access", async route => {
    rpcBody = route.request().postDataJSON() as Record<string, unknown>;
    await route.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: "[]" });
  });
  await page.getByRole("navigation", { name: "أقسام المستخدمين" }).getByRole("button", { name: "التسلسل والأنشطة", exact: true }).click();
  const adminRow = page.locator(".users-table-scroll tbody tr").filter({ hasText: "ادمن" }).first();
  const activities = adminRow.getByRole("listbox", { name: "الأنشطة المسموح بها لـادمن" });
  await expect(activities).toBeDisabled();
  await expect.poll(() => activities.evaluate((element: HTMLSelectElement) => Array.from(element.selectedOptions).map(option => option.value))).toEqual(["Act01"]);
  await adminRow.getByRole("button", { name: "المشروعات" }).click();
  await expect.poll(() => rpcBody).toMatchObject({ p_user_id: "794d967b-c1d3-4b46-a284-62f44ac51b6b" });
});


test("permission management offers multi-user template application with explicit selection", async ({ page }) => {
  await loginAsAdmin(page);
  const settings = page.locator(".nav-main-toggle").filter({ hasText: "إعدادات عامة" });
  if (await settings.getAttribute("aria-expanded") !== "true") await settings.click();
  const basic = page.locator(".nav-subgroup-toggle").filter({ hasText: "بيانات أساسية" });
  if (await basic.getAttribute("aria-expanded") !== "true") await basic.click();
  await page.locator(".nav-item").filter({ hasText: "المستخدمين" }).click();
  await page.getByRole("button", { name: "صلاحيات المستخدمين", exact: true }).click();

  await expect(page.getByRole("heading", { name: "تطبيق قالب صلاحيات على عدة مستخدمين" })).toBeVisible();
  const targets = page.getByLabel("المستخدمون النشطون");
  const template = page.locator(".users-bulk-template select").nth(1);
  await expect(targets).toBeVisible();
  await expect(template).toBeVisible();
  const apply = page.getByRole("button", { name: "تطبيق القالب على المحددين" });
  await expect(apply).toBeDisabled();
  await targets.selectOption(["0c2c7960-c84a-4c70-b23d-e07110e64c67"]);
  await template.selectOption("10d569e6-d0db-468d-b554-9c498a04e522");
  await expect(apply).toBeEnabled();

  const applied: Array<Record<string, unknown>> = [];
  await page.route("**/rest/v1/rpc/erp_apply_user_permission_template", async route => {
    if (route.request().method() === "OPTIONS") return route.fulfill({ status: 204, headers: { "access-control-allow-origin": "*", "access-control-allow-methods": "POST, OPTIONS", "access-control-allow-headers": "authorization, apikey, content-type, x-client-info, accept, accept-profile, content-profile, prefer, range, range-unit, x-upsert" } });
    applied.push(route.request().postDataJSON() as Record<string, unknown>);
    return route.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: "62" });
  });
  page.once("dialog", dialog => void dialog.accept());
  await apply.click();
  await expect(page.getByText(/تم تطبيق قالب/)).toBeVisible();
  expect(applied).toEqual([{
    p_company_id: "47278c99-7743-4dd4-9ce6-d11f28e02504",
    p_user_id: "0c2c7960-c84a-4c70-b23d-e07110e64c67",
    p_template_id: "10d569e6-d0db-468d-b554-9c498a04e522"
  }]);
});


test("individual user permission matrix can add missing screens with disabled permissions by default", async ({ page }) => {
  await loginAsAdmin(page);
  const settings = page.locator(".nav-main-toggle").filter({ hasText: "إعدادات عامة" });
  if (await settings.getAttribute("aria-expanded") !== "true") await settings.click();
  const basic = page.locator(".nav-subgroup-toggle").filter({ hasText: "بيانات أساسية" });
  if (await basic.getAttribute("aria-expanded") !== "true") await basic.click();
  await page.locator(".nav-item").filter({ hasText: "المستخدمين" }).click();

  await page.route("**/rest/v1/erp_permission_template_rules*", async route => {
    await route.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*", "content-range": "0-0/1" }, body: JSON.stringify([{
      id: "rule-source-1", template_id: "10d569e6-d0db-468d-b554-9c498a04e522", menu_name: "المبيعات", submenu_name: "حركات", page_name: "فواتير البيع",
      can_access: true, can_add: true, can_save: true, can_edit: true, can_delete: false, can_refresh: true, can_preview: true,
      can_print: true, can_import_excel: true, can_export_excel: true, can_print_pdf: true, show_in_quick_tasks: true
    }]) });
  });
  let inserted: any = null;
  await page.route("**/rest/v1/erp_user_permission_matrix*", async route => {
    if (route.request().method() === "POST") {
      inserted = route.request().postDataJSON();
      const rows = Array.isArray(inserted) ? inserted : [inserted];
      await route.fulfill({ status: 201, contentType: "application/json", headers: { "access-control-allow-origin": "*", "content-range": "0-0/1" }, body: JSON.stringify(rows.map((row, index) => ({ ...row, id: "matrix-created-" + index }))) });
    } else {
      await route.fulfill({ status: 200, contentType: "application/json", headers: { "access-control-allow-origin": "*", "content-range": "0-0/0" }, body: "[]" });
    }
  });
  await page.locator(".users-data-grid tbody tr").first().dblclick();
  await expect(page.getByRole("button", { name: "إضافة كل الشاشات الناقصة" })).toBeVisible();
  page.once("dialog", dialog => void dialog.accept());
  await page.getByRole("button", { name: "إضافة كل الشاشات الناقصة" }).click();
  await expect(page.locator(".users-editor-message")).toContainText("تمت إضافة 1 شاشة");
  expect(inserted).toMatchObject([{
    user_id: "794d967b-c1d3-4b46-a284-62f44ac51b6b",
    menu_name: "المبيعات", submenu_name: "حركات", page_name: "فواتير البيع",
    can_access: false, can_add: false, can_save: false
  }]);
});


test("internal user types require an active employee link before saving", async ({ page }) => {
  await loginAsAdmin(page);
  const settings = page.locator(".nav-main-toggle").filter({ hasText: "إعدادات عامة" });
  if (await settings.getAttribute("aria-expanded") !== "true") await settings.click();
  const basic = page.locator(".nav-subgroup-toggle").filter({ hasText: "بيانات أساسية" });
  if (await basic.getAttribute("aria-expanded") !== "true") await basic.click();
  await page.locator(".nav-item").filter({ hasText: "المستخدمين" }).click();

  await page.getByRole("button", { name: "إضافة مستخدم" }).click();
  await page.getByLabel("اسم المستخدم *").fill("موظف اختبار");
  await page.getByLabel("نوع المستخدم *").selectOption("e42afa79-69fe-4d83-a7f0-ea1e3e0019f5");
  await page.getByRole("button", { name: "حفظ", exact: true }).click();
  await expect(page.locator(".users-editor-message")).toContainText("هذا النوع من المستخدمين يجب ربطه بملف موظف نشط");
  await expect(page.getByLabel("ربط بملف موظف")).toBeVisible();
});


test("user hierarchy supports tree and table modes with explicit expand and collapse controls", async ({ page }) => {
  await loginAsAdmin(page);
  const settings = page.locator(".nav-main-toggle").filter({ hasText: "إعدادات عامة" });
  if (await settings.getAttribute("aria-expanded") !== "true") await settings.click();
  const basic = page.locator(".nav-subgroup-toggle").filter({ hasText: "بيانات أساسية" });
  if (await basic.getAttribute("aria-expanded") !== "true") await basic.click();
  await page.locator(".nav-item").filter({ hasText: "المستخدمين" }).click();
  await page.getByRole("button", { name: "التسلسل والأنشطة" }).click();

  const tree = page.getByRole("button", { name: "عرض شجري" });
  const table = page.getByRole("button", { name: "عرض جدولي" });
  await expect(tree).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("button", { name: "توسيع الكل" })).toBeVisible();
  await expect(page.getByRole("button", { name: "طي الكل" })).toBeVisible();
  await table.click();
  await expect(table).toHaveAttribute("aria-pressed", "true");
  await tree.click();
  await expect(tree).toHaveAttribute("aria-pressed", "true");
});


test("users workspace imports a valid XLSX workbook without creating Auth accounts", async ({ page }) => {
  await loginAsAdmin(page);
  const settings = page.locator(".nav-main-toggle").filter({ hasText: "إعدادات عامة" });
  if (await settings.getAttribute("aria-expanded") !== "true") await settings.click();
  const basic = page.locator(".nav-subgroup-toggle").filter({ hasText: "بيانات أساسية" });
  if (await basic.getAttribute("aria-expanded") !== "true") await basic.click();
  await page.locator(".nav-item").filter({ hasText: "المستخدمين" }).click();
  await page.locator(".users-tabs button").nth(1).click();

  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("المستخدمون");
  sheet.addRow(["اسم المستخدم", "نوع المستخدم", "التصنيف", "الحالة"]);
  sheet.addRow(["مستخدم استيراد اختباري", "مورد", "", "نشط"]);
  const buffer = await workbook.xlsx.writeBuffer();
  let inserted: any = null;
  await page.route("**/rest/v1/erp_users*", async route => {
    if (route.request().method() !== "POST") return route.fallback();
    inserted = route.request().postDataJSON();
    await route.fulfill({ status: 201, headers: { "access-control-allow-origin": "*", "content-range": "*/0" }, body: "" });
  });
  page.once("dialog", dialog => void dialog.accept());
  await page.locator('input[type="file"][accept=".xlsx"]').setInputFiles({
    name: "users-import-test.xlsx",
    mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    buffer: Buffer.from(buffer)
  });
  await expect(page.locator(".users-feedback")).toContainText("اكتمل استيراد 1 سجل");
  expect(inserted).toMatchObject({
    company_id: "47278c99-7743-4dd4-9ce6-d11f28e02504",
    name_ar: "مستخدم استيراد اختباري",
    user_type_id: "fe33721a-3aa3-42f9-84f5-64013a47f943",
    is_active: true
  });
  expect(JSON.stringify(inserted)).not.toContain("auth_user_id");
});

test("user type image can be uploaded and removed with company-scoped updates", async ({ page }) => {
  await loginAsAdmin(page);
  const settings = page.locator(".nav-main-toggle").filter({ hasText: "إعدادات عامة" });
  if (await settings.getAttribute("aria-expanded") !== "true") await settings.click();
  const basic = page.locator(".nav-subgroup-toggle").filter({ hasText: "بيانات أساسية" });
  if (await basic.getAttribute("aria-expanded") !== "true") await basic.click();
  await page.locator(".nav-item").filter({ hasText: "المستخدمين" }).click();
  await page.locator(".users-tabs button").filter({ hasText: "أنواع المستخدمين" }).click();

  const writes: any[] = [];
  await page.route("**/rest/v1/erp_user_types*", async route => {
    if (route.request().method() !== "PATCH") return route.fallback();
    const payload = route.request().postDataJSON();
    writes.push(payload);
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      headers: { "access-control-allow-origin": "*", "content-range": "0-0/1" },
      body: JSON.stringify([{ id: "e42afa79-69fe-4d83-a7f0-ea1e3e0019f5" }])
    });
  });
  const row = page.locator("tbody tr").filter({ hasText: "ادمن" }).first();
  await row.locator('input[type="file"][accept="image/*"]').first().setInputFiles({
    name: "type-image.png",
    mimeType: "image/png",
    buffer: Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 0])
  });
  await expect(page.locator(".users-feedback")).toContainText("تم تحديث صورة نوع المستخدم");
  expect(writes[0].image_data).toBe("iVBORw0KGgoAAAAA");
  await row.getByRole("button", { name: "إزالة", exact: true }).click();
  await expect(page.locator(".users-feedback")).toContainText("تمت إزالة صورة نوع المستخدم");
  expect(writes[1].image_data).toBeNull();
  expect(writes).toHaveLength(2);
});


test("user grid edit action is a pencil icon with an edit tooltip", async ({ page }) => {
  await loginAsAdmin(page);
  const settings = page.locator(".nav-main-toggle").filter({ hasText: "إعدادات عامة" });
  if (await settings.getAttribute("aria-expanded") !== "true") await settings.click();
  const basic = page.locator(".nav-subgroup-toggle").filter({ hasText: "بيانات أساسية" });
  if (await basic.getAttribute("aria-expanded") !== "true") await basic.click();
  await page.locator(".nav-item").filter({ hasText: "المستخدمين" }).click();
  const edit = page.locator(".users-row-actions .users-grid-icon-edit").first();
  await expect(edit).toBeVisible();
  await expect(edit).toHaveAttribute("title", "تعديل");
  await expect(edit.locator("svg.lucide-pencil")).toBeVisible();
  const stop = page.locator(".users-row-actions button[title^=\"إيقاف\"]").first();
  await expect(stop.locator("svg.lucide-power")).toBeVisible();
  await expect(edit).not.toContainText("تعديل");
  await edit.hover();
  await expect.poll(() => edit.evaluate(el => getComputedStyle(el, "::after").content)).toBe('"تعديل"');
  await edit.click();
  const drawer = page.locator(".users-editor-drawer");
  await expect(drawer).toBeVisible();
  const drawerBounds = await drawer.boundingBox();
  expect(drawerBounds?.x ?? 999).toBeLessThan(4);
});
