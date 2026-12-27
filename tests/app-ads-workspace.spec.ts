import { expect, test } from "@playwright/test";
import { loginAsAdmin } from "./helpers/auth";

const cors = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET, POST, PATCH, DELETE, OPTIONS",
  "access-control-allow-headers": "authorization, apikey, content-type, x-client-info, accept, accept-profile, content-profile, prefer"
};

test("app ads: add and delete an ad slot", async ({ page }) => {
  await loginAsAdmin(page);
  let ads: Record<string, unknown>[] = [];
  let inserted: Record<string, unknown> | null = null;
  const reply = (body: unknown) => ({ status: 200, headers: cors, contentType: "application/json", body: JSON.stringify(body) });
  await page.route("**/rest/v1/erp_managed_apps*", r => r.fulfill(reply([{ id: "app-1", display_name: "سلسلة" }])));
  await page.route("**/rest/v1/erp_brands*", r => r.fulfill(reply([{ id: "brand-1", brand_name: "براند اختبار" }])));
  await page.route("**/rest/v1/erp_app_ticker_ads*", async route => {
    const method = route.request().method();
    if (method === "OPTIONS") return route.fulfill({ status: 204, headers: cors });
    if (method === "POST") {
      inserted = route.request().postDataJSON() as Record<string, unknown>;
      ads = [{ id: "ad-1", ...inserted }];
    }
    if (method === "DELETE") {
      ads = [];
      return route.fulfill(reply([{ id: "ad-1" }]));
    }
    return route.fulfill(reply(ads));
  });

  const main = page.locator(".nav-main-toggle").filter({ hasText: "إعدادات عامة" }).first();
  if ((await main.getAttribute("aria-expanded")) !== "true") await main.click();
  const sub = page.locator(".nav-subgroup-toggle").filter({ hasText: "حركات" }).first();
  if ((await sub.getAttribute("aria-expanded")) !== "true") await sub.click();
  await page.locator(".nav-item").filter({ hasText: "إعلانات التطبيق" }).first().click();

  await page.getByRole("button", { name: "إضافة إعلان", exact: true }).click();
  await page.locator(".operation-form-grid select").nth(0).selectOption("app-1");
  await page.locator(".operation-form-grid select").nth(2).selectOption("brand-1");
  await page.locator(".operation-form-grid input[type=number]").fill("2");
  await page.getByRole("button", { name: "حفظ الإعلان" }).click();
  await page.getByRole("button", { name: "نعم، حفظ التعديلات" }).click();
  await expect(page.getByText("تم حفظ الإعلان.")).toBeVisible();
  expect(inserted).toMatchObject({ app_id: "app-1", brand_id: "brand-1", slot_no: 2, activity_code: null });

  await page.getByRole("button", { name: "حذف الموضع 2" }).click();
  await page.getByRole("button", { name: "تأكيد الحذف" }).click();
  await expect(page.getByText("لا توجد إعلانات.")).toBeVisible();
});
