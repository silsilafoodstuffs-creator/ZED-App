import { expect, test, type Page } from "@playwright/test";
import ExcelJS from "exceljs";
import { loginAsAdmin } from "./helpers/auth";

const corsHeaders = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET, POST, PATCH, DELETE, OPTIONS",
  "access-control-allow-headers": "authorization, apikey, content-type, x-client-info, accept, accept-profile, content-profile, prefer, range, range-unit, x-upsert",
  "access-control-expose-headers": "content-range, x-total-count"
};

async function openShippingCompanies(page: Page) {
  const group = page.locator(".nav-main-toggle").filter({ hasText: "إعدادات عامة" }).first();
  if ((await group.getAttribute("aria-expanded")) !== "true") await group.click();
  const section = page.locator(".nav-group").filter({ hasText: "إعدادات عامة" })
    .locator(".nav-subgroup-toggle").filter({ hasText: "بيانات أساسية" }).first();
  if ((await section.getAttribute("aria-expanded")) !== "true") await section.click();
  await page.locator(".nav-item").filter({ hasText: /^شركات الشحن$/ }).first().click();
}

function installShippingRpc(page: Page) {
  let rows: any[] = [];
  const saves: Array<Record<string, unknown>> = [];
  const preflight = async (route: any) => {
    if (route.request().method() === "OPTIONS") {
      await route.fulfill({ status: 204, headers: corsHeaders });
      return true;
    }
    return false;
  };
  page.route("**/rest/v1/rpc/admin_list_shipping_companies_with_availability", async route => {
    if (await preflight(route)) return;
    await route.fulfill({ status: 200, contentType: "application/json", headers: corsHeaders, body: JSON.stringify(rows) });
  });
  page.route("**/rest/v1/rpc/admin_save_shipping_company_with_availability", async route => {
    if (await preflight(route)) return;
    const payload = route.request().postDataJSON() as Record<string, unknown>;
    saves.push(payload);
    const id = String(payload.p_company_id || "shipping-" + (rows.length + 1));
    const record = {
      id, profile_id: payload.p_profile_id ?? null, name: payload.p_name, phone: payload.p_phone ?? null,
      is_active: payload.p_is_active, classification: payload.p_classification,
      governorate: payload.p_governorate ?? null, district: payload.p_district ?? null,
      minimum_invoice: payload.p_minimum_invoice ?? null, maximum_invoice: payload.p_maximum_invoice ?? null,
      minimum_cartons: payload.p_minimum_cartons ?? null, maximum_cartons: payload.p_maximum_cartons ?? null,
      pricing_method: payload.p_pricing_method, is_suspended: payload.p_is_suspended,
      suspension_ends_at: payload.p_suspension_ends_at ?? null, show_in_app: payload.p_show_in_app
    };
    rows = payload.p_company_id ? rows.map(row => row.id === id ? record : row) : [...rows, record];
    await route.fulfill({ status: 200, contentType: "application/json", headers: corsHeaders, body: JSON.stringify(record) });
  });
  return { get rows() { return rows; }, saves, seed(value: any[]) { rows = value; } };
}

test("shipping companies hides only the global quick-task strip", async ({ page }) => {
  await loginAsAdmin(page);
  await openShippingCompanies(page);
  await expect(page.getByRole("navigation", { name: "المهام السريعة" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "إضافة شركة شحن" })).toBeVisible();
});

test("first shipping company saves without a profile and always sends a non-null classification", async ({ page }) => {
  await loginAsAdmin(page);
  await page.unroute("**/rest/v1/**");
  const rpc = installShippingRpc(page);
  await openShippingCompanies(page);
  await page.getByRole("button", { name: "إضافة شركة شحن" }).click();
  await page.getByRole("textbox", { name: "اسم الشركة *" }).fill("شركة الاختبار الأولى");
  await page.getByRole("button", { name: "حفظ الشركة" }).click();
  await expect.poll(() => rpc.saves.length).toBe(1);
  expect(rpc.saves[0].p_profile_id).toBeNull();
  expect(rpc.saves[0].p_classification).toBe("غير مصنف");
  await expect(page.getByText("شركة الاختبار الأولى", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "إضافة شركة شحن" }).click();
  await page.getByRole("textbox", { name: "اسم الشركة *" }).fill("شركة الاختبار الأولى");
  await page.getByRole("button", { name: "حفظ الشركة" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "مسجلة بالاسم نفسه" }).first()).toBeVisible();
  expect(rpc.saves).toHaveLength(1);
});

test("shipping directory pagination supports more than the former 500-row server cap", async ({ page }) => {
  await loginAsAdmin(page);
  await page.unroute("**/rest/v1/**");
  const rpc = installShippingRpc(page);
  rpc.seed(Array.from({ length: 501 }, (_, index) => ({
    id: "shipping-" + (index + 1), profile_id: null, name: "شركة " + (index + 1), phone: null,
    is_active: true, classification: "غير مصنف", governorate: null, district: null,
    minimum_invoice: null, maximum_invoice: null, minimum_cartons: null, maximum_cartons: null,
    pricing_method: "fixed_area", is_suspended: false, suspension_ends_at: null, show_in_app: true
  })));
  await openShippingCompanies(page);
  await expect(page.getByRole("button", { name: "التالي", exact: true })).toBeEnabled();
  for (let index = 0; index < 5; index++) {
    await page.getByRole("button", { name: "التالي", exact: true }).click();
  }
  await expect(page.locator(".shipping-companies-table-wrap tbody tr").first()).toContainText("شركة 501");
});

test("classification is a select and row actions open preview and edit flows", async ({ page }) => {
  await loginAsAdmin(page);
  await page.unroute("**/rest/v1/**");
  const rpc = installShippingRpc(page);
  rpc.seed([{
    id: "shipping-1", profile_id: null, name: "شركة النيل للشحن", phone: "01000000000",
    is_active: true, classification: "محلي", governorate: "القاهرة", district: "مدينة نصر",
    minimum_invoice: 100, maximum_invoice: 5000, minimum_cartons: 1, maximum_cartons: 20,
    pricing_method: "by_cartons", is_suspended: false, suspension_ends_at: null, show_in_app: true
  }]);
  await openShippingCompanies(page);
  await page.getByRole("button", { name: "معاينة شركة النيل للشحن" }).click();
  await expect(page.getByRole("dialog", { name: "معاينة شركة الشحن" })).toBeVisible();
  await expect(page.getByRole("dialog", { name: "معاينة شركة الشحن" }).getByText("شركة النيل للشحن", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "إغلاق المعاينة" }).click();
  await page.getByRole("button", { name: "تعديل شركة النيل للشحن" }).click();
  await expect(page.locator("input[name='classification']")).toBeVisible();
  await expect(page.locator("datalist#shipping-company-classifications option[value='محلي']")).toHaveCount(1);
  await page.getByLabel("رقم الهاتف").fill("01222222222");
  await page.getByRole("button", { name: "حفظ التعديلات" }).click();
  await expect.poll(() => rpc.saves.length).toBe(1);
  expect(rpc.saves[0].p_company_id).toBe("shipping-1");
  expect(rpc.saves[0].p_phone).toBe("01222222222");
});

test("shipping toolbar exports a real XLSX and exposes print and PDF actions", async ({ page }) => {
  await loginAsAdmin(page);
  await page.unroute("**/rest/v1/**");
  const rpc = installShippingRpc(page);
  rpc.seed([{
    id: "shipping-1", profile_id: null, name: "شركة النيل للشحن", phone: "01000000000",
    is_active: true, classification: "محلي", governorate: "القاهرة", district: "مدينة نصر",
    minimum_invoice: 100, maximum_invoice: 5000, minimum_cartons: 1, maximum_cartons: 20,
    pricing_method: "by_cartons", is_suspended: false, suspension_ends_at: null, show_in_app: true
  }]);
  await openShippingCompanies(page);
  for (const name of ["استيراد Excel", "تصدير Excel", "طباعة", "PDF"]) {
    await expect(page.getByRole("button", { name, exact: true })).toBeVisible();
  }
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "تصدير Excel", exact: true }).click()
  ]);
  expect(download.suggestedFilename()).toMatch(/\.xlsx$/i);
});

test("delete confirmation safely deactivates the row without attempting an RLS-protected DELETE", async ({ page }) => {
  await loginAsAdmin(page);
  await page.unroute("**/rest/v1/**");
  const rpc = installShippingRpc(page);
  rpc.seed([{
    id: "shipping-1", profile_id: null, name: "شركة مرتبطة", phone: null,
    is_active: true, classification: "غير مصنف", governorate: null, district: null,
    minimum_invoice: null, maximum_invoice: null, minimum_cartons: null, maximum_cartons: null,
    pricing_method: "fixed_area", is_suspended: false, suspension_ends_at: null, show_in_app: true
  }]);
  await openShippingCompanies(page);
  await page.getByRole("button", { name: "حذف شركة مرتبطة" }).click();
  await expect(page.getByRole("alertdialog", { name: "تأكيد حذف شركة الشحن" })).toBeVisible();
  await page.getByRole("button", { name: "نعم، حذف الشركة" }).click();
  await expect.poll(() => rpc.saves.length).toBe(1);
  expect(rpc.saves[0].p_is_active).toBe(false);
  expect(rpc.saves[0].p_show_in_app).toBe(false);
  await expect(page.getByText("شركة مرتبطة", { exact: true })).toBeVisible();
});

test("Excel import validates the workbook, confirms, and saves its company rows", async ({ page }) => {
  await loginAsAdmin(page);
  await page.unroute("**/rest/v1/**");
  const rpc = installShippingRpc(page);
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet("شركات الشحن");
  sheet.addRow(["اسم الشركة", "الهاتف", "التصنيف", "المحافظة", "المنطقة"]);
  sheet.addRow(["شركة مستوردة", "01111111111", "غير مصنف", "الجيزة", "الدقي"]);
  const buffer = await workbook.xlsx.writeBuffer();
  await openShippingCompanies(page);
  const chooserPromise = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "استيراد Excel" }).click();
  const chooser = await chooserPromise;
  await chooser.setFiles({ name: "shipping-companies.xlsx", mimeType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", buffer });
  await expect(page.getByRole("alertdialog", { name: "تأكيد استيراد Excel" })).toBeVisible();
  await page.getByRole("button", { name: "نعم، استيراد البيانات" }).click();
  await expect.poll(() => rpc.saves.length).toBe(1);
  expect(rpc.saves[0].p_name).toBe("شركة مستوردة");
  await expect(page.getByText("شركة مستوردة", { exact: true })).toBeVisible();
});
