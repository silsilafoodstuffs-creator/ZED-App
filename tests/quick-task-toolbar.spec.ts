import { expect, test, type Page } from "@playwright/test";
import { loginAsAdmin } from "./helpers/auth";

const COMPANY_ID = "47278c99-7743-4dd4-9ce6-d11f28e02504";
const corsHeaders = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET, POST, PATCH, DELETE, OPTIONS",
  "access-control-allow-headers": "authorization, apikey, content-type, x-client-info, accept, accept-profile, content-profile, prefer, range, range-unit, x-upsert",
  "access-control-expose-headers": "content-range, x-total-count"
};


async function openAboutScreen(page: Page) {
  const group = page.locator(".nav-group").filter({ has: page.locator(".nav-main-toggle").filter({ hasText: "عن البرنامج" }) }).first();
  const toggle = group.locator(".nav-main-toggle");
  if ((await toggle.getAttribute("aria-expanded")) !== "true") await toggle.click();
  const section = group.locator(".nav-subgroup-toggle").filter({ hasText: "معلومات البرنامج" }).first();
  if ((await section.getAttribute("aria-expanded")) !== "true") await section.click();
  await group.locator(".nav-item").filter({ hasText: /^عن البرنامج$/ }).click();
}

async function openUsersScreen(page: Page) {
  const group = page.locator(".nav-main-toggle").filter({ hasText: "إعدادات عامة" }).first();
  if ((await group.getAttribute("aria-expanded")) !== "true") await group.click();
  const section = page.locator(".nav-group").filter({ hasText: "إعدادات عامة" }).first()
    .locator(".nav-subgroup-toggle").filter({ hasText: "بيانات أساسية" }).first();
  if ((await section.getAttribute("aria-expanded")) !== "true") await section.click();
  await page.locator(".nav-item").filter({ hasText: /^المستخدمين$/ }).first().click();
}

test("quick task toolbar exposes the ten shared actions on data screens", async ({ page }) => {
  await loginAsAdmin(page);
  await openUsersScreen(page);
  const toolbar = page.getByRole("navigation", { name: "المهام السريعة" });
  await expect(toolbar).toBeVisible();
  await expect(toolbar.locator("button")).toHaveCount(10);
  for (const label of ["إضافة", "حذف", "حفظ", "تعديل", "معاينة", "تحديث", "Excel", "PDF", "إلغاء المعاينة", "طباعة"]) {
    await expect(toolbar.getByRole("button", { name: "مهمة سريعة: " + label, exact: true })).toBeVisible();
  }
});

test("Excel quick task downloads a real XLSX workbook", async ({ page }) => {
  await loginAsAdmin(page);
  await openUsersScreen(page);
  await expect(page.locator(".main .content table").first()).toBeVisible();
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("navigation", { name: "المهام السريعة" }).getByRole("button", { name: "مهمة سريعة: Excel", exact: true }).click(),
  ]);
  expect(download.suggestedFilename()).toMatch(/\.xlsx$/i);
});

test("preview quick task reports unavailable action instead of simulating F5", async ({ page }) => {
  await loginAsAdmin(page);
  await openUsersScreen(page);
  await page.getByRole("navigation", { name: "المهام السريعة" }).getByRole("button", { name: "مهمة سريعة: معاينة", exact: true }).click();
  await expect(page.getByText("لا يوجد إجراء مطابق متاح في الشاشة الحالية.", { exact: true })).toBeVisible();
});

test("quick task toolbar is present on every non-executive screen, including informational and report screens", async ({ page }) => {
  await loginAsAdmin(page);
  const toolbar = page.getByRole("navigation", { name: "المهام السريعة" });
  await expect(toolbar).toBeVisible();
  await page.getByRole("button", { name: "الملخص التنفيذي", exact: true }).first().click();
  await expect(toolbar).toHaveCount(0);
  const aboutGroup = page.locator(".nav-group").filter({ has: page.locator(".nav-main-toggle").filter({ hasText: "عن البرنامج" }) }).first();
  const aboutToggle = aboutGroup.locator(".nav-main-toggle");
  if ((await aboutToggle.getAttribute("aria-expanded")) !== "true") await aboutToggle.click();
  const aboutSection = aboutGroup.locator(".nav-subgroup-toggle").filter({ hasText: "معلومات البرنامج" }).first();
  if ((await aboutSection.getAttribute("aria-expanded")) !== "true") await aboutSection.click();
  await aboutGroup.locator(".nav-item").filter({ hasText: /^عن البرنامج$/ }).click();
  await expect(toolbar).toBeVisible();
  const settingsGroup = page.locator(".nav-group").filter({ has: page.locator(".nav-main-toggle").filter({ hasText: "إعدادات عامة" }) }).first();
  const settingsToggle = settingsGroup.locator(".nav-main-toggle");
  if ((await settingsToggle.getAttribute("aria-expanded")) !== "true") await settingsToggle.click();
  const basicSection = settingsGroup.locator(".nav-subgroup-toggle").filter({ hasText: "بيانات أساسية" }).first();
  if ((await basicSection.getAttribute("aria-expanded")) !== "true") await basicSection.click();
  await settingsGroup.locator(".nav-item").filter({ hasText: /^بيانات البرنامج$/ }).click();
  await expect(toolbar).toBeVisible();
  const reportsSection = settingsGroup.locator(".nav-subgroup-toggle").filter({ hasText: "تقارير" }).first();
  if ((await reportsSection.getAttribute("aria-expanded")) !== "true") await reportsSection.click();
  await settingsGroup.locator(".nav-item").filter({ hasText: /^تقرير بيانات الشركة$/ }).click();
  await expect(toolbar).toBeVisible();
});

test("quick add delegates to the currently open workspace form", async ({ page }) => {
  await loginAsAdmin(page);
  await page.route("**/rest/v1/erp_user_types*", async route => {
    if (route.request().method() === "OPTIONS") {
      await route.fulfill({ status: 204, headers: corsHeaders });
      return;
    }
    const types = [{
      id: "admin-type-1",
      company_id: COMPANY_ID,
      type_code: 1,
      type_code_display: "UT001",
      name_ar: "مدير النظام",
      description: "مدير النظام",
      image_data: null,
      is_active: true,
      show_at_login: true
    }];
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      headers: { ...corsHeaders, "content-range": "0-0/1" },
      body: JSON.stringify(types)
    });
  });
  await openUsersScreen(page);
  await expect(page.getByRole("button", { name: "إضافة مستخدم", exact: true })).toBeEnabled();
  const toolbar = page.getByRole("navigation", { name: "المهام السريعة" });
  await toolbar.getByRole("button", { name: "مهمة سريعة: إضافة", exact: true }).click();
  await expect(page.getByRole("heading", { name: "إضافة سجل مستخدم", exact: true })).toBeVisible();
});


test("Brand grid column filters query the full brand dataset and return matching rows", async ({ page }) => {
  await loginAsAdmin(page);
  await page.unrouteAll();
  const brandRequests: string[] = [];
  const brands = [
    { id: "brand-1", company_id: COMPANY_ID, brand_code: "BR-001", brand_name: "براند تجريبي ألف", brand_group: "مجموعة ألف", brand_group_id: "group-1", activity_code: "Act01", is_active: true, show_in_app: false, display_order: 1, logo_data: null, logo_mime_type: null },
    { id: "brand-2", company_id: COMPANY_ID, brand_code: "BR-002", brand_name: "براند تجريبي باء", brand_group: "مجموعة باء", brand_group_id: "group-2", activity_code: "Act02", is_active: false, show_in_app: true, display_order: 2, logo_data: null, logo_mime_type: null }
  ];
  await page.route("**/rest/v1/**", async route => {
    if (route.request().method() === "OPTIONS") { await route.fulfill({ status: 204, headers: corsHeaders }); return; }
    const url = new URL(route.request().url());
    const table = url.pathname.split("/").pop() || "";
    let data: any[] = [];
    if (table === "erp_brands") {
      brandRequests.push(url.searchParams.toString());
      data = [...brands];
      for (const key of ["brand_code", "brand_name", "activity_code"]) {
        const filter = url.searchParams.get(key);
        if (filter?.startsWith("ilike.%") && filter.endsWith("%")) { const term = filter.slice(7, -1); data = data.filter(row => String(row[key] || "").toLowerCase().includes(term.toLowerCase())); }
      }
      const groupOr = url.searchParams.get("or") || "";
      if (groupOr.includes("brand_group.ilike.")) { const term = groupOr.split("brand_group.ilike.%")[1]?.split("%")[0] || ""; const ids = groupOr.split("brand_group_id.in.(")[1]?.split(")")[0]?.split(",") || []; data = data.filter(row => String(row.brand_group || "").toLowerCase().includes(term.toLowerCase()) || ids.includes(row.brand_group_id)); }
      const active = url.searchParams.get("is_active");
      if (active) data = data.filter(row => String(row.is_active) === active.replace("eq.", ""));
      const app = url.searchParams.get("show_in_app");
      if (app) data = data.filter(row => String(row.show_in_app) === app.replace("eq.", ""));
    } else if (table === "erp_brand_groups") {
      data = [{ id: "group-1", group_code: "BG-01", group_name: "مجموعة ألف" }, { id: "group-2", group_code: "BG-02", group_name: "مجموعة باء" }];
    } else if (table === "activity_types") {
      data = [{ code: "Act01", name: "مواد غذائية" }, { code: "Act02", name: "ملابس" }];
    }
    await route.fulfill({ status: 200, contentType: "application/json", headers: { ...corsHeaders, "content-range": `0-${Math.max(0, data.length - 1)}/${data.length}` }, body: JSON.stringify(data) });
  });

  const group = page.locator(".nav-main-toggle").filter({ hasText: "المخازن" }).first();
  if ((await group.getAttribute("aria-expanded")) !== "true") await group.click();
  const section = page.locator(".nav-group").filter({ hasText: "المخازن" }).first().locator(".nav-subgroup-toggle").filter({ hasText: "بيانات أساسية" }).first();
  if ((await section.getAttribute("aria-expanded")) !== "true") await section.click();
  await page.locator(".nav-item").filter({ hasText: /^البراندات$/ }).first().click();
  await expect(page.getByRole("heading", { name: "البراندات" })).toBeVisible();

  await page.getByLabel("بحث الكود").fill("BR-002");
  await expect.poll(() => brandRequests.some(q => q.includes("brand_code=ilike.%25BR-002%25"))).toBeTruthy();
  await expect(page.getByText("براند تجريبي باء", { exact: true })).toBeVisible();
  await expect(page.getByText("براند تجريبي ألف", { exact: true })).toHaveCount(0);

  await page.getByLabel("بحث الكود").fill("");
  await page.getByLabel("بحث البراند").fill("باء");
  await expect.poll(() => brandRequests.some(q => q.includes("brand_name=ilike."))).toBeTruthy();
  await expect(page.getByText("براند تجريبي باء", { exact: true })).toBeVisible();

  await page.getByLabel("بحث البراند").fill("");
  await page.getByLabel("بحث المجموعة").fill("مجموعة ألف");
  await expect.poll(() => brandRequests.some(q => q.includes("or="))).toBeTruthy();
  await expect(page.getByText("براند تجريبي ألف", { exact: true })).toBeVisible();
  await expect(page.getByText("براند تجريبي باء", { exact: true })).toHaveCount(0);

  await page.getByLabel("بحث المجموعة").fill("");
  await page.getByLabel("بحث نشط أو لا").fill("لا");
  await expect.poll(() => brandRequests.some(q => q.includes("is_active=eq.false"))).toBeTruthy();
  await expect(page.getByText("براند تجريبي باء", { exact: true })).toBeVisible();
  await expect(page.getByText("براند تجريبي ألف", { exact: true })).toHaveCount(0);

  await page.getByLabel("بحث نشط أو لا").fill("");
  await page.getByLabel("بحث عرض بالتطبيق").fill("نعم");
  await expect.poll(() => brandRequests.some(q => q.includes("show_in_app=eq.true"))).toBeTruthy();
  await expect(page.getByText("براند تجريبي باء", { exact: true })).toBeVisible();
  expect(brandRequests.length).toBeGreaterThanOrEqual(6);
});


test("quick save never treats approval as saving", async ({ page }) => {
  await loginAsAdmin(page);
  await openAboutScreen(page);
  await page.locator(".main .content").evaluate(root => {
    const button = document.createElement("button");
    button.textContent = "اعتماد";
    button.onclick = () => { (window as any).__approvalWasTriggered = true; };
    root.appendChild(button);
  });
  await page.getByRole("navigation", { name: "المهام السريعة" }).getByRole("button", { name: "مهمة سريعة: حفظ", exact: true }).click();
  await expect.poll(() => page.evaluate(() => Boolean((window as any).__approvalWasTriggered))).toBe(false);
  await expect(page.getByText("لا يوجد إجراء مطابق متاح في الشاشة الحالية.", { exact: true })).toBeVisible();
});

test("quick preview does not trigger a generic view action", async ({ page }) => {
  await loginAsAdmin(page);
  await openAboutScreen(page);
  await page.locator(".main .content").evaluate(root => {
    const button = document.createElement("button");
    button.textContent = "عرض";
    button.onclick = () => { (window as any).__genericViewWasTriggered = true; };
    root.appendChild(button);
  });
  await page.getByRole("navigation", { name: "المهام السريعة" }).getByRole("button", { name: "مهمة سريعة: معاينة", exact: true }).click();
  await expect.poll(() => page.evaluate(() => Boolean((window as any).__genericViewWasTriggered))).toBe(false);
  await expect(page.getByText("لا يوجد إجراء مطابق متاح في الشاشة الحالية.", { exact: true })).toBeVisible();
});

test("quick cancel-preview does not cancel an unrelated dialog action", async ({ page }) => {
  await loginAsAdmin(page);
  await openAboutScreen(page);
  await page.locator(".main .content").evaluate(root => {
    const dialog = document.createElement("section");
    dialog.setAttribute("role", "dialog");
    const button = document.createElement("button");
    button.setAttribute("aria-label", "إلغاء");
    button.textContent = "إلغاء";
    button.onclick = () => { (window as any).__unrelatedCancelWasTriggered = true; };
    dialog.appendChild(button);
    root.appendChild(dialog);
  });
  await page.getByRole("navigation", { name: "المهام السريعة" }).getByRole("button", { name: "مهمة سريعة: إلغاء المعاينة", exact: true }).click();
  await expect.poll(() => page.evaluate(() => Boolean((window as any).__unrelatedCancelWasTriggered))).toBe(false);
  await expect(page.getByRole("dialog")).toBeVisible();
});

test("quick refresh does not reload a screen with no refresh action", async ({ page }) => {
  await loginAsAdmin(page);
  await openAboutScreen(page);
  await page.evaluate(() => { (window as any).__unsavedScreenSentinel = "preserve"; });
  await page.getByRole("navigation", { name: "المهام السريعة" }).getByRole("button", { name: "مهمة سريعة: تحديث", exact: true }).click();
  await expect.poll(() => page.evaluate(() => (window as any).__unsavedScreenSentinel)).toBe("preserve");
  await expect(page.getByText("لا يوجد إجراء مطابق متاح في الشاشة الحالية.", { exact: true })).toBeVisible();
});
