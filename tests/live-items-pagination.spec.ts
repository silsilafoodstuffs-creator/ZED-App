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
  page.on("request", request => { if (request.url().includes("/rest/v1/")) console.log("PAGINATION_REQUEST", request.url(), request.headers()["range"] || "no-range"); });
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
      const range = route.request().headers()["range"] || "0-499";
      console.log("PAGINATION_FIXTURE_HIT", "items", route.request().url(), range);
      itemRanges.push(range);
      const [startText, endText] = range.split("-");
      const start = Number(startText) || 0;
      const end = Number(endText) || start + 499;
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
  expect(itemRanges).toEqual(["0-499", "500-999"]);
});
