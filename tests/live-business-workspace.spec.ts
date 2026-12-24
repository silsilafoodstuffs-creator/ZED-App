import { expect, test } from "@playwright/test";
import { loginAsAdmin } from "./helpers/auth";

const COMPANY_ID = "47278c99-7743-4dd4-9ce6-d11f28e02504";
const USER_AUTH_ID = "f5fcb7b2-b76d-4098-b0b1-3e37ea8e07c4";
const corsHeaders = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET, POST, PATCH, DELETE, OPTIONS",
  "access-control-allow-headers": "authorization, apikey, content-type, x-client-info, accept, accept-profile, content-profile, prefer, range, range-unit, x-upsert",
  "access-control-expose-headers": "content-range, x-total-count"
};

async function openScreen(page: import("@playwright/test").Page, group: string, section: string, item: string) {
  const mainGroup = page.locator(".nav-main-toggle").filter({ hasText: group }).first();
  if ((await mainGroup.getAttribute("aria-expanded")) !== "true") await mainGroup.click();
  const sub = page.locator(".nav-group").filter({ hasText: group }).first().locator(".nav-subgroup-toggle").filter({ hasText: section }).first();
  if ((await sub.getAttribute("aria-expanded")) !== "true") await sub.click();
  await page.locator(".nav-item").filter({ hasText: new RegExp(`^${item}$`) }).first().click();
}

test("LiveBusinessWorkspace renders Arabic enums, resolves FK lookups, computes KPIs, sorts, filters, and resets state across screens", async ({ page }) => {
  await loginAsAdmin(page);

  const recordedQueries: string[] = [];
  await page.route("**/rest/v1/**", async route => {
    if (route.request().method() === "OPTIONS") {
      await route.fulfill({ status: 204, headers: corsHeaders });
      return;
    }
    const url = new URL(route.request().url());
    const table = url.pathname.split("/").pop() || "";
    recordedQueries.push(`${table}?${url.searchParams.toString()}`);

    let data: unknown[] = [];
    if (table === "erp_sales_documents") {
      data = [
        { id: "ret-1", document_number: "SR-001", document_date: "2026-12-10", customer_id: "party-1", status: "posted", grand_total: 1500, paid_total: 500, notes: "مرتجع أول" },
        { id: "ret-2", document_number: "SR-002", document_date: "2026-12-15", customer_id: "party-2", status: "draft", grand_total: 500, paid_total: 0, notes: "مرتجع مسودة" }
      ];
      if (url.searchParams.get("status") === "eq.posted") {
        data = [data[0]];
      }
      if (url.searchParams.get("document_date")?.startsWith("gte.2026-12-12")) {
        data = data.filter((r: any) => r.document_date >= "2026-12-12");
      }
    } else if (table === "erp_parties") {
      data = [
        { id: "party-1", party_name: "شركة النيل للتجارة" },
        { id: "party-2", party_name: "متجر الصفا" }
      ];
    } else if (table === "erp_hr_attendance_events") {
      data = [
        { id: "att-1", employee_code: "EMP-1", event_at: "2026-12-20T08:00:00Z", event_type: "check_in", import_method: "device", processing_status: "processed" }
      ];
    } else if (table === "erp_user_permissions") {
      data = [
        {
          id: "perm-1",
          user_id: USER_AUTH_ID,
          menu_key: "مبيعات::حركات::فاتورة بيع",
          allow_access: true,
          can_add: true,
          can_edit: false,
          can_delete: false,
          can_save: true,
          can_print: true,
          can_export_excel: false,
          can_export_pdf: false,
          updated_at: "2026-12-21T10:00:00Z"
        }
      ];
    } else if (table === "erp_users") {
      data = [{ id: "erp-u-1", auth_user_id: USER_AUTH_ID, name_ar: "ادمن" }];
    } else if (table === "erp_activity_customer_categories") {
      data = [
        { id: "cat-1", activity_type: "retail", activity_name: "بقالة", customer_category: "أفراد", is_active: true },
        { id: "cat-2", activity_type: "wholesale", activity_name: "مواد غذائية", customer_category: "موزع", is_active: false }
      ];
    }

    await route.fulfill({
      status: 200,
      contentType: "application/json",
      headers: { ...corsHeaders, "content-range": `0-${Math.max(0, data.length - 1)}/${data.length}` },
      body: JSON.stringify(data)
    });
  });

  // 1) Sales returns: Arabic status, FK lookup, KPI totals, status filter, date filter, sort, clear filters
  await openScreen(page, "المبيعات", "حركات", "مرتجعات البيع");
  await expect(page.getByRole("heading", { name: "مرتجعات البيع المسجلة" })).toBeVisible();
  await expect(page.getByRole("cell", { name: "مرحّل", exact: true })).toBeVisible();
  await expect(page.getByRole("cell", { name: "مسودة", exact: true })).toBeVisible();
  await expect(page.getByRole("cell", { name: "شركة النيل للتجارة" })).toBeVisible();
  await expect(page.locator(".live-business-kpis")).toContainText("٢٬٠٠٠ ج.م");

  await page.getByLabel("تصفية حسب الحالة").selectOption("posted");
  await expect(page.getByRole("cell", { name: "SR-001" })).toBeVisible();
  await expect(page.getByRole("cell", { name: "SR-002" })).toHaveCount(0);

  await page.getByLabel("من تاريخ").fill("2026-12-12");
  await expect(page.getByText("لا توجد سجلات مطابقة في هذا العرض.")).toBeVisible();

  await page.getByRole("button", { name: "مسح الفلاتر" }).click();
  await expect(page.getByRole("cell", { name: "SR-002" })).toBeVisible();

  await page.getByRole("button", { name: "ترتيب حسب قيمة المرتجع" }).click();
  await expect.poll(() => recordedQueries.some(q => q.includes("order=grand_total.asc"))).toBeTruthy();

  // Column filters must be sent to Supabase so results span the complete dataset, not only the current page.
  await page.getByLabel("بحث رقم المرتجع").fill("SR-001");
  await expect.poll(() => recordedQueries.some(q => q.includes("document_number=ilike.%25SR-001%25"))).toBeTruthy();
  await expect(page.getByRole("cell", { name: "SR-001" })).toBeVisible();
  await expect(page.getByRole("cell", { name: "SR-002" })).toHaveCount(0);
  await page.getByLabel("بحث رقم المرتجع").fill("");
  await expect(page.getByRole("cell", { name: "SR-002" })).toBeVisible();

  // Search by resolved Arabic status and customer name
  await page.getByPlaceholder("بحث داخل السجلات المعروضة...").fill("النيل");
  await expect(page.getByRole("cell", { name: "SR-001" })).toBeVisible();
  await expect(page.getByRole("cell", { name: "SR-002" })).toHaveCount(0);

  // 2) Switch screen -> search/filters must reset automatically
  await openScreen(page, "الموارد البشرية", "حركات", "الحضور والانصراف");
  await expect(page.getByRole("heading", { name: "الحضور والانصراف" })).toBeVisible();
  await expect(page.getByPlaceholder("بحث داخل السجلات المعروضة...")).toHaveValue("");
  await expect(page.getByRole("cell", { name: "حضور" })).toBeVisible();
  await expect(page.getByRole("cell", { name: "جهاز بصمة" })).toBeVisible();
  await expect(page.getByRole("cell", { name: "تمت المعالجة" })).toBeVisible();

  // 3) User permissions report: resolves user_id via auth_user_id -> Arabic name & boolean labels
  await openScreen(page, "إعدادات عامة", "تقارير", "تقرير صلاحيات المستخدمين");
  await expect(page.getByRole("heading", { name: "تقرير صلاحيات المستخدمين" })).toBeVisible();
  await expect(page.getByRole("cell", { name: "ادمن" })).toBeVisible();
  await expect(page.getByRole("cell", { name: "مسموح" }).first()).toBeVisible();
  await expect(page.getByRole("cell", { name: "ممنوع" }).first()).toBeVisible();

  // 4) Customer categories CSV export must contain "نشط"/"موقوف", never "[object Object]"
  await openScreen(page, "المبيعات", "بيانات أساسية", "تصنيفات العملاء");
  await expect(page.getByRole("heading", { name: "تصنيفات العملاء" })).toBeVisible();
  const [csvDownload] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "تصدير CSV" }).click()
  ]);
  expect(csvDownload.suggestedFilename()).toContain(".csv");
  const csvStream = await csvDownload.createReadStream();
  const chunks: Buffer[] = [];
  for await (const chunk of csvStream!) chunks.push(Buffer.from(chunk));
  const csvText = Buffer.concat(chunks).toString("utf-8");
  expect(csvText).toContain("نشط");
  expect(csvText).toContain("موقوف");
  expect(csvText).not.toContain("[object Object]");

  // 5) XLSX export triggers a valid .xlsx download with PK zip signature
  const [xlsxDownload] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "تصدير Excel" }).click()
  ]);
  expect(xlsxDownload.suggestedFilename()).toMatch(/\.xlsx$/);
  const xlsxStream = await xlsxDownload.createReadStream();
  const xlsxChunks: Buffer[] = [];
  for await (const chunk of xlsxStream!) xlsxChunks.push(Buffer.from(chunk));
  const xlsxBuf = Buffer.concat(xlsxChunks);
  expect(xlsxBuf[0]).toBe(0x50); // P
  expect(xlsxBuf[1]).toBe(0x4b); // K
  expect(COMPANY_ID).toBeTruthy();
});

test("LiveBusinessWorkspace displays server error safely without fake data", async ({ page }) => {
  await loginAsAdmin(page);
  await page.route("**/rest/v1/erp_data_backups*", async route => {
    await route.fulfill({
      status: 500,
      contentType: "application/json",
      headers: corsHeaders,
      body: JSON.stringify({ message: "permission denied for table erp_data_backups" })
    });
  });

  await openScreen(page, "إعدادات عامة", "حركات", "النسخ الاحتياطي");
  await expect(page.getByRole("heading", { name: "سجل النسخ الاحتياطية" })).toBeVisible();
  await expect(page.getByRole("alert")).toContainText("تعذر قراءة erp_data_backups");
  await expect(page.getByRole("button", { name: "تصدير CSV" })).toBeDisabled();
  await expect(page.getByRole("button", { name: "تصدير Excel" })).toBeDisabled();
});


test("Shipping company grid toggles active state through the existing availability RPC", async ({ page }) => {
  await loginAsAdmin(page);
  let active = true;
  const savedPayloads: Array<Record<string, unknown>> = [];
  page.on("dialog", dialog => dialog.accept());

  await page.route("**/rest/v1/rpc/admin_list_shipping_companies_with_availability", async route => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      headers: corsHeaders,
      body: JSON.stringify([{
        id: "shipping-1",
        profile_id: "profile-shipping-1",
        name: "شركة النيل للشحن",
        phone: "01000000000",
        is_active: active,
        is_suspended: false,
        suspension_ends_at: null,
        show_in_app: true,
        classification: "محلي",
        governorate: "القاهرة",
        district: "مدينة نصر",
        minimum_invoice: 100,
        maximum_invoice: 5000,
        minimum_cartons: 1,
        maximum_cartons: 20,
        pricing_method: "by_cartons"
      }])
    });
  });

  await page.route("**/rest/v1/rpc/admin_save_shipping_company_with_availability", async route => {
    const payload = route.request().postDataJSON() as Record<string, unknown>;
    savedPayloads.push(payload);
    active = Boolean(payload.p_is_active);
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      headers: corsHeaders,
      body: JSON.stringify({ id: "shipping-1" })
    });
  });

  await openScreen(page, "إعدادات عامة", "بيانات أساسية", "شركات الشحن");
  await expect(page.getByRole("heading", { name: "شركات الشحن" })).toBeVisible();
  await page.getByRole("button", { name: "إيقاف شركة النيل للشحن" }).click();
  await expect.poll(() => savedPayloads.length).toBe(1);
  expect(savedPayloads[0].p_is_active).toBe(false);
  expect(savedPayloads[0].p_profile_id).toBe("profile-shipping-1");
  expect(savedPayloads[0].p_minimum_invoice).toBe(100);
  expect(savedPayloads[0].p_maximum_cartons).toBe(20);
  await expect(page.getByRole("button", { name: "تفعيل شركة النيل للشحن" })).toBeVisible();
});


test("Supplier directory paginates beyond the first 500 rows without dropping records", async ({ page }) => {
  await loginAsAdmin(page);
  await expect.poll(() => page.evaluate(() => sessionStorage.getItem("zed-company-id"))).toBe("47278c99-7743-4dd4-9ce6-d11f28e02504");
  await page.unrouteAll();
  const requestedRanges: string[] = [];
  await page.route("**/rest/v1/**", async route => {
    const requestUrl = new URL(route.request().url());
    if ((requestUrl.pathname.split("/").pop() || "") !== "erp_parties") {
      await route.fulfill({ status: 200, contentType: "application/json", headers: { ...corsHeaders, "content-range": "0-0/0" }, body: "[]" });
      return;
    }
    if (route.request().method() === "OPTIONS") {
      await route.fulfill({ status: 204, headers: corsHeaders });
      return;
    }
    const range = route.request().headers()["range"] || "0-499";
    requestedRanges.push(range);
    const [startText, endText] = range.split("-");
    const start = Number(startText) || 0;
    const end = Number(endText) || start + 499;
    const all = Array.from({ length: 501 }, (_, index) => ({
      id: `supplier-${index}`,
      linked_profile_id: null,
      party_code: `SUP-${String(index).padStart(3, "0")}`,
      party_name: `شركة المورد ${index}`,
      party_kind: "supplier",
      can_be_customer: false,
      can_be_supplier: true,
      phone: null,
      whatsapp: null,
      email: null,
      tax_number: null,
      address: null,
      governorate: null,
      district: null,
      credit_limit: 0,
      opening_balance: 0,
      is_active: true,
      is_suspended: false,
      suspension_ends_at: null,
      show_in_app: true,
      customer_type: null,
      business_classification: "مواد غذائية",
      minimum_invoice: null,
      maximum_invoice: null,
      minimum_cartons: null,
      maximum_cartons: null,
      price_policy: "fixed",
      customer_credit_preference: null,
      transaction_type: null,
      country: "Egypt"
    }));
    const data = all.slice(start, end + 1);
    await route.fulfill({
      status: 206,
      contentType: "application/json",
      headers: { ...corsHeaders, "content-range": `${start}-${start + data.length - 1}/501` },
      body: JSON.stringify(data)
    });
  });

  await openScreen(page, "المشتريات", "بيانات أساسية", "الموردون");
  await expect(page.getByRole("heading", { name: "ملفات الموردون" })).toBeVisible();
  await expect.poll(() => requestedRanges.length).toBeGreaterThan(0);
  await expect(page.getByText(/٥٠١ ملف/)).toBeVisible();
  await page.getByPlaceholder("ابحث بالكود أو الاسم أو الهاتف أو المنطقة...").fill("شركة المورد 500");
  await expect(page.getByText("شركة المورد 500")).toBeVisible();
  expect(requestedRanges).toEqual(["0-499", "500-999"]);
});
