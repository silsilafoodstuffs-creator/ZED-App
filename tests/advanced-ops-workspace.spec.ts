import { expect, test } from "@playwright/test";
import { loginAsAdmin } from "./helpers/auth";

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

test("AdvancedOperationsWorkspace renders Arabic headers/enums, filters by lookup name, clears nullable fields on update, and exports Arabic CSV/XLSX", async ({ page }) => {
  await loginAsAdmin(page);

  let patchedPayload: Record<string, any> | null = null;
  let vehicles = [
    {
      id: "veh-1",
      vehicle_code: "V-01",
      plate_number: "أ ب ج 123",
      vehicle_type: "ثلاجة",
      make_model: "إيسوزو 2025",
      capacity_kg: 3000,
      ownership_type: "owned",
      current_odometer: 12000,
      status: "available",
      notes: "ملاحظة قديمة"
    },
    {
      id: "veh-2",
      vehicle_code: "V-02",
      plate_number: "س ص ع 456",
      vehicle_type: "نقل",
      make_model: "جامبو",
      capacity_kg: 5000,
      ownership_type: "leased",
      current_odometer: 45000,
      status: "maintenance",
      notes: ""
    }
  ];

  await page.route("**/rest/v1/**", async route => {
    const req = route.request();
    if (req.method() === "OPTIONS") {
      await route.fulfill({ status: 204, headers: corsHeaders });
      return;
    }
    const url = new URL(req.url());
    const table = url.pathname.split("/").pop() || "";

    if (table === "erp_fleet_vehicles" && req.method() === "PATCH") {
      patchedPayload = req.postDataJSON() as Record<string, any>;
      vehicles = vehicles.map(v => (v.id === "veh-1" ? { ...v, ...patchedPayload } : v));
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        headers: corsHeaders,
        body: JSON.stringify({ id: "veh-1" })
      });
      return;
    }

    let data: unknown[] = [];
    if (table === "erp_fleet_vehicles") {
      data = vehicles;
    } else if (table === "erp_cost_centers") {
      data = [{ id: "cc-1", center_code: "CC-01", center_name: "فرع القاهرة", branch_id: "be0fcecd-e175-4d47-b48e-cbc3f8737c53", parent_id: null, is_active: true }];
    } else if (table === "erp_branches") {
      data = [{ id: "be0fcecd-e175-4d47-b48e-cbc3f8737c53", branch_code: "002", branch_name: "فرع الجيزة", is_active: true }];
    } else if (table === "erp_price_lists") {
      data = [{ id: "pl-1", price_list_code: "PL-01", price_list_name: "قائمة عامة", price_kind: "sale", currency_code: "EGP", starts_on: "2026-01-01", ends_on: "2026-12-31", is_default: true, is_active: true }];
    }

    await route.fulfill({
      status: 200,
      contentType: "application/json",
      headers: { ...corsHeaders, "content-range": `0-${Math.max(0, data.length - 1)}/${data.length}` },
      body: JSON.stringify(data)
    });
  });

  // 1) Fleet vehicles: zero "بيان" headers, Arabic enums, status filter, column filter, CSV/XLSX export
  await openScreen(page, "المخازن", "حركات", "طاقة السيارات");
  await expect(page.getByRole("heading", { name: "أسطول السيارات وطاقة النقل" })).toBeVisible();
  await expect.poll(() => requestedRanges.length).toBeGreaterThan(0);
  await expect(page.getByRole("columnheader", { name: "كود السيارة" })).toBeVisible();
  await expect(page.getByRole("columnheader", { name: "رقم اللوحة" })).toBeVisible();
  await expect(page.getByRole("columnheader", { name: "الحمولة (كجم)" })).toBeVisible();
  await expect(page.getByRole("columnheader", { name: "نوع الملكية" })).toBeVisible();
  await expect(page.getByRole("columnheader", { name: "بيان" })).toHaveCount(0);
  await expect(page.getByRole("cell", { name: "مملوكة" })).toBeVisible();
  await expect(page.getByRole("cell", { name: "متاحة" })).toBeVisible();
  await expect(page.getByRole("cell", { name: "صيانة" })).toBeVisible();

  await page.getByLabel("تصفية حسب الحالة").selectOption("maintenance");
  await expect(page.getByRole("cell", { name: "V-02" })).toBeVisible();
  await expect(page.getByRole("cell", { name: "V-01" })).toHaveCount(0);
  await page.getByRole("button", { name: "مسح الفلاتر" }).click();
  await expect(page.getByRole("cell", { name: "V-01" })).toBeVisible();

  await page.getByLabel("بحث نوع الملكية").fill("مؤجرة");
  await expect(page.getByRole("cell", { name: "V-02" })).toBeVisible();
  await expect(page.getByRole("cell", { name: "V-01" })).toHaveCount(0);
  await page.getByRole("button", { name: "مسح الفلاتر" }).click();

  // Edit veh-1: verify Arabic dropdown labels AND clearing optional field sends null
  const veh1Row = page.locator("tbody tr").filter({ hasText: "V-01" });
  await veh1Row.getByRole("button", { name: "تعديل" }).click();
  const dialog = page.getByRole("dialog", { name: /تحرير/ });
  await expect(dialog).toBeVisible();
  await expect(dialog.locator("select").first()).toContainText("مملوكة");
  await dialog.getByLabel("ملاحظات").fill("");
  await dialog.getByRole("button", { name: "حفظ" }).click();
  await expect(dialog).toBeHidden();
  expect(patchedPayload).not.toBeNull();
  expect(patchedPayload!.notes).toBeNull();

  // CSV export uses Arabic column headers and Arabic enum values
  const [csvDownload] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "تصدير CSV" }).click()
  ]);
  const csvStream = await csvDownload.createReadStream();
  const chunks: Buffer[] = [];
  for await (const chunk of csvStream!) chunks.push(Buffer.from(chunk));
  const csvText = Buffer.concat(chunks).toString("utf-8");
  expect(csvText).toContain("كود السيارة");
  expect(csvText).toContain("مملوكة");
  expect(csvText).not.toContain('"بيان"');

  // XLSX export downloads valid workbook
  const [xlsxDownload] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "تصدير Excel" }).click()
  ]);
  expect(xlsxDownload.suggestedFilename()).toMatch(/\.xlsx$/);
  const xlsxStream = await xlsxDownload.createReadStream();
  const xlsxChunks: Buffer[] = [];
  for await (const chunk of xlsxStream!) xlsxChunks.push(Buffer.from(chunk));
  expect(Buffer.concat(xlsxChunks)[0]).toBe(0x50);
  expect(Buffer.concat(xlsxChunks)[1]).toBe(0x4b);

  // 2) Switch to Cost Centers: lookup-aware search matches branch name "الجيزة"
  await page.getByPlaceholder("بحث في السجلات أو الأسماء المرتبطة...").fill("V-01");
  await openScreen(page, "الإدارة المالية", "بيانات أساسية", "مراكز التكلفة");
  await expect(page.getByRole("heading", { name: "مراكز التكلفة" })).toBeVisible();
  await expect(page.getByPlaceholder("بحث في السجلات أو الأسماء المرتبطة...")).toHaveValue("");
  await expect(page.getByRole("columnheader", { name: "كود المركز" })).toBeVisible();
  await expect(page.getByRole("columnheader", { name: "الفرع" })).toBeVisible();
  await expect(page.getByRole("cell", { name: "فرع الجيزة" })).toBeVisible();
  await page.getByPlaceholder("بحث في السجلات أو الأسماء المرتبطة...").fill("الجيزة");
  await expect(page.getByRole("cell", { name: "CC-01" })).toBeVisible();

  // 3) Price lists: Arabic price_kind ("بيع") and validation on reversed dates
  await openScreen(page, "المبيعات", "بيانات أساسية", "قوائم الأسعار");
  await expect(page.getByRole("heading", { name: "قوائم الأسعار" })).toBeVisible();
  await expect(page.getByRole("columnheader", { name: "نوع القائمة" })).toBeVisible();
  await expect(page.getByRole("cell", { name: "بيع", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "إضافة سجل" }).click();
  const plDialog = page.getByRole("dialog", { name: /قوائم الأسعار/ });
  await plDialog.getByLabel("كود القائمة").fill("PL-99");
  await plDialog.getByLabel("اسم القائمة").fill("قائمة اختبار");
  await plDialog.getByLabel("نوع القائمة").selectOption("sale");
  await plDialog.getByLabel("تاريخ البداية").fill("2026-12-31");
  await plDialog.getByLabel("تاريخ النهاية").fill("2026-01-01");
  await plDialog.getByRole("button", { name: "حفظ" }).click();
  await expect(page.getByRole("alert")).toContainText("تاريخ بداية قائمة الأسعار");
});


test("AdvancedOperationsWorkspace paginates fleet records beyond 1000 rows", async ({ page }) => {
  await loginAsAdmin(page);
  await expect.poll(() => page.evaluate(() => sessionStorage.getItem("zed-company-id"))).toBe("47278c99-7743-4dd4-9ce6-d11f28e02504");
  await page.unrouteAll();
  const requestedRanges: string[] = [];
  await page.route("**/rest/v1/**", async route => {
    const requestUrl = new URL(route.request().url());
    if ((requestUrl.pathname.split("/").pop() || "") !== "erp_fleet_vehicles") {
      await route.fulfill({ status: 200, contentType: "application/json", headers: { ...corsHeaders, "content-range": "0-0/0" }, body: "[]" });
      return;
    }
    if (route.request().method() === "OPTIONS") {
      await route.fulfill({ status: 204, headers: corsHeaders });
      return;
    }
    const range = route.request().headers()["range"] || "0-999";
    requestedRanges.push(range);
    const [startText, endText] = range.split("-");
    const start = Number(startText) || 0;
    const end = Number(endText) || start + 999;
    const all = Array.from({ length: 1001 }, (_, index) => ({
      id: `vehicle-${index}`,
      vehicle_code: `VEH-${String(index).padStart(4, "0")}`,
      plate_number: `لوحة ${index}`,
      vehicle_type: "نقل",
      make_model: "اختبار",
      capacity_kg: 3000,
      ownership_type: "owned",
      current_odometer: 0,
      status: "available",
      notes: null
    }));
    const data = all.slice(start, end + 1);
    await route.fulfill({
      status: 206,
      contentType: "application/json",
      headers: { ...corsHeaders, "content-range": `${start}-${start + data.length - 1}/1001` },
      body: JSON.stringify(data)
    });
  });

  await openScreen(page, "المخازن", "حركات", "طاقة السيارات");
  await expect(page.getByRole("heading", { name: "أسطول السيارات وطاقة النقل" })).toBeVisible();
  await page.getByPlaceholder("بحث في السجلات أو الأسماء المرتبطة...").fill("VEH-1000");
  await expect(page.getByRole("cell", { name: "VEH-1000" })).toBeVisible();
  expect(requestedRanges).toEqual(["0-999", "1000-1999"]);
});
