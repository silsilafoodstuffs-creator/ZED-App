import { expect, test } from "@playwright/test";
import { loginAsAdmin } from "./helpers/auth";

const COMPANY_ID = "47278c99-7743-4dd4-9ce6-d11f28e02504";
const corsHeaders = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET, POST, PATCH, DELETE, OPTIONS",
  "access-control-allow-headers": "authorization, apikey, content-type, x-client-info, accept, accept-profile, content-profile, prefer, range, range-unit, x-upsert",
  "access-control-expose-headers": "content-range, x-total-count"
};

test("warehouse search includes records beyond the first 500 rows", async ({ page }) => {
  await loginAsAdmin(page);
  await page.unroute("**/rest/v1/**");
  const requestedRanges: string[] = [];
  const warehouses = Array.from({ length: 501 }, (_, index) => ({
    id: `warehouse-${index}`,
    company_id: COMPANY_ID,
    branch_id: "branch-1",
    warehouse_code: `WH-${String(index).padStart(3, "0")}`,
    warehouse_name: index === 500 ? "مخزن الاختبار بعد الصفحة الأولى" : `مخزن تجريبي ${index}`,
    address: null, location: null, phone: null, is_active: true
  }));

  await page.route("**/rest/v1/**", async route => {
    const request = route.request();
    if (request.method() === "OPTIONS") { await route.fulfill({ status: 204, headers: corsHeaders }); return; }
    const url = new URL(request.url());
    const table = url.pathname.split("/").pop() || "";
    let data: any[] = [];
    if (table === "erp_warehouses") {
      const start = Number(url.searchParams.get("offset") || 0);
      const limit = Number(url.searchParams.get("limit") || 500);
      requestedRanges.push(`${start}-${start + limit - 1}`);
      data = warehouses.slice(start, start + limit);
    } else if (table === "erp_branches") {
      data = [{ id: "branch-1", company_id: COMPANY_ID, branch_code: "BR-001", branch_name: "الفرع الرئيسي", is_active: true }];
    } else if (table === "erp_stock_balances") { data = []; }
    await route.fulfill({ status: 200, contentType: "application/json", headers: { ...corsHeaders, "content-range": `0-${Math.max(0, data.length - 1)}/${data.length}` }, body: JSON.stringify(data) });
  });

  const group = page.locator(".nav-main-toggle").filter({ hasText: "المخازن" }).first();
  if ((await group.getAttribute("aria-expanded")) !== "true") await group.click();
  const section = page.locator(".nav-group").filter({ hasText: "المخازن" }).first().locator(".nav-subgroup-toggle").filter({ hasText: "بيانات أساسية" }).first();
  if ((await section.getAttribute("aria-expanded")) !== "true") await section.click();
  await page.locator(".nav-item").filter({ hasText: /^إدارة المخازن$/ }).first().click();
  await expect(page.getByRole("heading", { name: "إدارة المخازن" })).toBeVisible();
  await expect(page.getByText(/(?:501|٥٠١) مخزن/)).toBeVisible();
  await page.getByPlaceholder("ابحث بكود المخزن أو اسمه أو الفرع...").fill("مخزن الاختبار بعد الصفحة الأولى");
  await expect(page.getByText("مخزن الاختبار بعد الصفحة الأولى", { exact: true })).toBeVisible();
  expect([...new Set(requestedRanges)]).toEqual(["0-499", "500-999"]);
});
