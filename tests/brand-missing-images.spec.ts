import { expect, test } from "@playwright/test";
import { loginAsAdmin } from "./helpers/auth";

const COMPANY_ID = "47278c99-7743-4dd4-9ce6-d11f28e02504";
const corsHeaders = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET, POST, PATCH, DELETE, OPTIONS",
  "access-control-allow-headers": "authorization, apikey, content-type, x-client-info, accept, accept-profile, content-profile, prefer, range, range-unit, x-upsert",
  "access-control-expose-headers": "content-range, x-total-count"
};

test("saving a missing brand image keeps the popup open and refresh leaves only brands still missing images", async ({ page }) => {
  await loginAsAdmin(page);
  await page.unrouteAll();

  const brands = [
    {
      id: "brand-missing-1", company_id: COMPANY_ID, brand_code: "BR-001",
      brand_name: "براند تجريبي ألف", brand_group: "مجموعة تجريبية",
      brand_group_id: "group-1", activity_code: "Act01", is_active: true,
      show_in_app: false, display_order: 1, logo_data: null, logo_mime_type: null
    },
    {
      id: "brand-missing-2", company_id: COMPANY_ID, brand_code: "BR-002",
      brand_name: "براند تجريبي باء", brand_group: "مجموعة تجريبية",
      brand_group_id: "group-1", activity_code: "Act01", is_active: true,
      show_in_app: false, display_order: 2, logo_data: null, logo_mime_type: null
    }
  ];
  const patchRequests: Array<{ id: string; body: unknown }> = [];

  await page.route("**/rest/v1/**", async route => {
    const request = route.request();
    if (request.method() === "OPTIONS") {
      await route.fulfill({ status: 204, headers: corsHeaders });
      return;
    }

    const url = new URL(request.url());
    const table = url.pathname.split("/").pop() || "";
    let data: unknown[] = [];

    if (table === "activity_types") {
      data = [{ code: "Act01", name: "مواد غذائية ومنظفات", is_active: true }];
    } else if (table === "erp_brand_groups") {
      data = [{ id: "group-1", group_code: "Brg01", group_name: "مجموعة تجريبية" }];
    } else if (table === "erp_user_permissions") {
      data = [];
    } else if (table === "erp_brands" && request.method() === "PATCH") {
      const id = url.searchParams.get("id")?.replace(/^eq\./, "") || "";
      const body = request.postDataJSON() as Record<string, unknown>;
      patchRequests.push({ id, body });
      const row = brands.find(item => item.id === id);
      if (row) {
        row.logo_data = body.logo_data as string;
        row.logo_mime_type = body.logo_mime_type as string;
      }
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        headers: { ...corsHeaders, "content-range": "0-0/1" },
        body: JSON.stringify({ id })
      });
      return;
    } else if (table === "erp_brands") {
      const missingOnly = url.searchParams.get("logo_data") === "is.null";
      data = (missingOnly ? brands.filter(row => row.logo_data === null) : brands).map(row => ({ ...row }));
    }

    await route.fulfill({
      status: 200,
      contentType: "application/json",
      headers: { ...corsHeaders, "content-range": `0-${Math.max(0, data.length - 1)}/${data.length}` },
      body: JSON.stringify(data)
    });
  });

  const warehouse = page.locator(".nav-group").filter({
    has: page.locator(".nav-main-toggle").filter({ hasText: "المخازن" })
  }).first();
  const warehouseToggle = warehouse.locator(".nav-main-toggle");
  if ((await warehouseToggle.getAttribute("aria-expanded")) !== "true") await warehouseToggle.click();
  const basics = warehouse.locator(".nav-subgroup-toggle").filter({ hasText: "بيانات أساسية" }).first();
  if ((await basics.getAttribute("aria-expanded")) !== "true") await basics.click();
  await warehouse.locator(".nav-item").filter({ hasText: /^البراندات$/ }).first().click();

  await page.getByRole("button", { name: /براندات بدون صور/ }).click();
  const dialog = page.getByRole("dialog", { name: "البراندات بدون صور" });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText("براند تجريبي ألف", { exact: true })).toBeVisible();
  await expect(dialog.getByText("براند تجريبي باء", { exact: true })).toBeVisible();

  await dialog.getByRole("searchbox", { name: "بحث في البراندات بدون صور" }).fill("BR-002");
  const target = dialog.locator(".live-master-missing-row").filter({ hasText: "براند تجريبي باء" });
  await expect(target).toBeVisible();
  await expect(dialog.getByText("براند تجريبي ألف", { exact: true })).toHaveCount(0);

  await dialog.getByRole("button", { name: "تعديل", exact: true }).click();
  await target.locator('input[type="file"]').first().setInputFiles({
    name: "brand.png",
    mimeType: "image/png",
    buffer: Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 0])
  });
  await target.getByRole("button", { name: "حفظ", exact: true }).click();

  await expect(dialog).toBeVisible();
  await expect(dialog.getByText("لا توجد نتائج تطابق البحث.", { exact: true })).toBeVisible();
  expect(patchRequests).toHaveLength(1);
  expect(patchRequests[0].id).toBe("brand-missing-2");

  await dialog.getByRole("searchbox", { name: "بحث في البراندات بدون صور" }).fill("");
  await expect(dialog.getByText("براند تجريبي ألف", { exact: true })).toBeVisible();
  await expect(dialog.getByText("براند تجريبي باء", { exact: true })).toHaveCount(0);

  await dialog.getByRole("button", { name: "تحديث" }).click();
  await expect(dialog.getByText("براند تجريبي ألف", { exact: true })).toBeVisible();
  await expect(dialog.getByText("براند تجريبي باء", { exact: true })).toHaveCount(0);
  await expect(dialog).toBeVisible();
});
