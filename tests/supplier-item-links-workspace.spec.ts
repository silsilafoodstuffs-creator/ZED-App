import { expect, test } from "@playwright/test";
import { loginAsAdmin } from "./helpers/auth";

const cors = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET, POST, PATCH, DELETE, OPTIONS",
  "access-control-allow-headers": "authorization, apikey, content-type, x-client-info, accept, accept-profile, content-profile, prefer, range, range-unit, x-upsert",
  "access-control-expose-headers": "content-range, x-total-count"
};

test("supplier item links screen loads master data and saves supplier-specific links", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", error => errors.push(error.message));
  await loginAsAdmin(page);
  await page.unroute("**/rest/v1/**");
  const writes: Array<{ table: string; body: unknown }> = [];
  await page.route("**/rest/v1/**", async route => {
    const request = route.request();
    if (request.method() === "OPTIONS") { await route.fulfill({ status: 204, headers: cors }); return; }
    const url = new URL(request.url());
    const table = url.pathname.split("/").pop() || "";
    if (request.method() === "POST" || request.method() === "PATCH") {
      writes.push({ table, body: request.postDataJSON() });
      await route.fulfill({ status: 201, contentType: "application/json", headers: { ...cors, "content-range": "*/0" }, body: "[]" });
      return;
    }
    let data: any[] = [];
    if (table === "erp_parties") data = [{ id: "supplier-1", party_code: "VEN001", party_name: "مورد الاختبار", is_active: true }];
    if (table === "erp_items") data = [
      { id: "item-1", item_code: "ITM001", item_name: "سكر 1 كجم", barcode: "622100000001", brand_name: "اختبار", base_unit: "كرتونة", is_active: true }
    ];
    if (table === "erp_supplier_item_links") data = [];
    await route.fulfill({ status: 200, contentType: "application/json", headers: { ...cors, "content-range": `0-${Math.max(0, data.length - 1)}/${data.length}` }, body: JSON.stringify(data) });
  });

  const purchasing = page.locator(".nav-main-toggle").filter({ hasText: "المشتريات" }).first();
  if (await purchasing.getAttribute("aria-expanded") !== "true") await purchasing.click();
  const basic = page.locator(".nav-group").filter({ hasText: "المشتريات" }).first().locator(".nav-subgroup-toggle").filter({ hasText: "بيانات أساسية" }).first();
  if (await basic.getAttribute("aria-expanded") !== "true") await basic.click();
  await page.locator(".nav-item").filter({ hasText: /^ربط الأصناف بالموردين$/ }).first().click();

  await expect(page.getByRole("heading", { name: "ربط الأصناف بالموردين" })).toBeVisible();
  await expect(page.locator(".sil-supplier")).toContainText("مورد الاختبار");
  await expect(page.getByText("سكر 1 كجم", { exact: true })).toBeVisible();
  await page.getByLabel("ربط سكر 1 كجم").check();
  await page.getByLabel("كود المورد سكر 1 كجم").fill("SUP-001");
  await page.getByLabel("سعر المورد سكر 1 كجم").fill("35.5");
  await page.getByLabel("أقل كمية سكر 1 كجم").fill("0");
  await page.getByRole("button", { name: "حفظ الربط المحدد" }).click();
  await expect(page.getByRole("alert")).toContainText("الحد الأدنى يجب أن يكون أكبر من صفر");
  expect(writes.some(write => write.table === "erp_supplier_item_links")).toBeFalsy();
  await page.getByLabel("أقل كمية سكر 1 كجم").fill("1");
  await page.getByRole("button", { name: "حفظ الربط المحدد" }).click();

  await expect(page.getByRole("status").filter({ hasText: "تم حفظ 1 ربطًا للمورد" })).toBeVisible();
  expect(writes.some(write => write.table === "erp_supplier_item_links" && Array.isArray(write.body) && (write.body as any[])[0]?.supplier_item_code === "SUP-001")).toBeTruthy();
  expect(errors).toEqual([]);
});
