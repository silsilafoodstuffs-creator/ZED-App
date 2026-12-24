import { expect, test } from "@playwright/test";
import { loginAsAdmin } from "./helpers/auth";

const corsHeaders = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET, POST, PATCH, DELETE, OPTIONS",
  "access-control-allow-headers": "authorization, apikey, content-type, x-client-info, accept, accept-profile, content-profile, prefer, range, range-unit, x-upsert",
  "access-control-expose-headers": "content-range, x-total-count"
};

async function openScreen(page: import("@playwright/test").Page) {
  const group = page.locator(".nav-main-toggle").filter({ hasText: "المخازن" }).first();
  if ((await group.getAttribute("aria-expanded")) !== "true") await group.click();
  const section = page.locator(".nav-group").filter({ hasText: "المخازن" }).first().locator(".nav-subgroup-toggle").filter({ hasText: "بيانات أساسية" }).first();
  if ((await section.getAttribute("aria-expanded")) !== "true") await section.click();
  await page.locator(".nav-item").filter({ hasText: /^المخازن والأصناف$/ }).first().click();
}

test("Item master loads every item beyond the first 500 records", async ({ page }) => {
  await loginAsAdmin(page);
  // Replace the shared auth fixture's catch-all REST route with this test's data fixture.
  await page.unroute("**/rest/v1/**");
  const itemRanges: string[] = [];
  await page.route("**/rest/v1/**", async route => {
    if (route.request().method() === "OPTIONS") {
      await route.fulfill({ status: 204, headers: corsHeaders });
      return;
    }
    const url = new URL(route.request().url());
    const table = url.pathname.split("/").pop() || "";
    let data: any[] = [];
    if (table === "erp_items") {
      const start = Number(url.searchParams.get("offset") || 0);
      const limit = Number(url.searchParams.get("limit") || 500);
      const end = start + limit - 1;
      itemRanges.push(`${start}-${end}`);
      const all = Array.from({ length: 501 }, (_, index) => ({
        id: `item-${index}`,
        company_id: "47278c99-7743-4dd4-9ce6-d11f28e02504",
        item_code: `ITM-${String(index).padStart(3, "0")}`,
        item_name: `صنف ${index}`,
        barcode: null,
        base_unit: "وحدة",
        purchase_price: 0,
        sale_price: 0,
        reorder_level: 0,
        tax_rate: 0,
        discount_limit: 0,
        category_id: null,
        brand_id: null,
        brand_name: null,
        is_active: true,
        expiry_tracking: false,
        show_in_app: true
      }));
      data = all.slice(start, end + 1);
      await route.fulfill({
        status: 206,
        contentType: "application/json",
        headers: { ...corsHeaders, "content-range": `${start}-${start + data.length - 1}/501` },
        body: JSON.stringify(data)
      });
      return;
    }
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      headers: { ...corsHeaders, "content-range": "0-0/0" },
      body: JSON.stringify(data)
    });
  });

  await openScreen(page);
  await expect(page.getByRole("heading", { name: "المخازن والأصناف" })).toBeVisible();
  await expect(page.locator(".li-kpi").first()).toContainText(/٥٠١/);
  await page.getByPlaceholder("ابحث بالكود أو اسم الصنف أو الباركود أو البراند").fill("صنف 500");
  await expect(page.getByText("صنف 500", { exact: true })).toBeVisible();
  expect([...new Set(itemRanges)]).toEqual(["0-499", "500-999"]);
});


test("item grid column search resolves the linked Arabic category name", async ({ page }) => {
  await loginAsAdmin(page);
  await page.unroute("**/rest/v1/**");
  await page.route("**/rest/v1/**", async route => {
    const request = route.request();
    if (request.method() === "OPTIONS") { await route.fulfill({ status: 204, headers: corsHeaders }); return; }
    const table = new URL(request.url()).pathname.split("/").pop() || "";
    let data: any[] = [];
    if (table === "erp_items") {
      data = [{
        id: "item-category-1", company_id: "47278c99-7743-4dd4-9ce6-d11f28e02504",
        item_code: "ITM-CAT-001", item_name: "مكرونة اختبار", barcode: null, base_unit: "كرتونة",
        purchase_price: 100, sale_price: 120, reorder_level: 0, tax_rate: 0, discount_limit: 0,
        category_id: "category-pasta", brand_id: null, brand_name: null, is_active: true,
        expiry_tracking: false, show_in_app: true
      }];
    } else if (table === "erp_item_categories") {
      data = [{ id: "category-pasta", category_name: "مكرونة وأرز", category_code: "CAT-PASTA" }];
    }
    await route.fulfill({
      status: 200, contentType: "application/json",
      headers: { ...corsHeaders, "content-range": `0-${Math.max(0, data.length - 1)}/${data.length}` },
      body: JSON.stringify(data)
    });
  });

  await openScreen(page);
  await expect(page.getByRole("heading", { name: "المخازن والأصناف" })).toBeVisible();
  await expect(page.getByText("مكرونة وأرز", { exact: true })).toBeVisible();
  await page.getByLabel("بحث الفئة").fill("مكرونة");
  await expect(page.getByText("مكرونة اختبار", { exact: true })).toBeVisible();
  await page.getByLabel("بحث الفئة").fill("تصنيف غير موجود");
  await expect(page.getByText("لا توجد أصناف مطابقة في سجل المنشأة.")).toBeVisible();
});
