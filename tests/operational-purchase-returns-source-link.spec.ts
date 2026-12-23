import { expect, test } from "@playwright/test";
import { loginAsAdmin } from "./helpers/auth";

async function openScreen(page: import("@playwright/test").Page, group: string, section: string, item: string) {
  const mainGroup = page.locator(".nav-main-toggle").filter({ hasText: group }).first();
  if ((await mainGroup.getAttribute("aria-expanded")) !== "true") await mainGroup.click();
  const sub = page.locator(".nav-group").filter({ hasText: group }).first().locator(".nav-subgroup-toggle").filter({ hasText: section }).first();
  if ((await sub.getAttribute("aria-expanded")) !== "true") await sub.click();
  await page.locator(".nav-item").filter({ hasText: new RegExp(`^${item}import { expect, test } from "@playwright/test";
import { loginAsAdmin } from "./helpers/auth";

async function openScreen(page: import("@playwright/test").Page, group: string, section: string, item: string) {
  const mainGroup = page.locator(".nav-main-toggle").filter({ hasText: group }).first();
  if ((await mainGroup.getAttribute("aria-expanded")) !== "true") await mainGroup.click();
  const sub = page.locator(".nav-group").filter({ hasText: group }).first().locator(".nav-subgroup-toggle").filter({ hasText: section }).first();
  if ((await sub.getAttribute("aria-expanded")) !== "true") await sub.click();
  await page.locator(".nav-item")) }).first().click();
}

const companyId = "47278c99-7743-4dd4-9ce6-d11f28e02504";
const headers = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET, POST, PATCH, DELETE, OPTIONS",
  "access-control-allow-headers": "authorization, apikey, content-type, x-client-info, accept, accept-profile, content-profile, prefer, range, range-unit, x-upsert",
  "access-control-expose-headers": "content-range, x-total-count"
};

test("purchase return draft must link to one posted original purchase receipt", async ({ page }) => {
  await loginAsAdmin(page);

  const original = {
    id: "original-purchase-1",
    document_number: "PUR-ORIGINAL-01",
    document_date: "2026-12-20",
    document_type: "receipt",
    status: "posted",
    grand_total: 80
  };
  const party = {
    id: "supplier-1",
    company_id: companyId,
    party_code: "Sup001",
    party_name: "مورد اختبار",
    party_kind: "supplier",
    can_be_customer: false,
    can_be_supplier: true,
    transaction_type: "آجل"
  };
  const warehouse = {
    id: "warehouse-1",
    company_id: companyId,
    warehouse_code: "Wh001",
    warehouse_name: "المخزن الرئيسي",
    branch_id: "branch-1",
    is_active: true
  };
  const branch = { id: "branch-1", branch_name: "الفرع الرئيسي" };
  const item = {
    id: "item-1",
    company_id: companyId,
    item_code: "Itm001",
    item_name: "صنف اختبار",
    base_unit: "قطعة",
    purchase_price: 80,
    sale_price: 100,
    tax_rate: 0,
    discount_limit: 0
  };
  const unit = {
    id: "unit-1",
    item_id: "item-1",
    unit_code: "unt001",
    unit_name: "قطعة",
    conversion_factor: 1,
    is_base_unit: true,
    is_selectable: true
  };
  const returnDocs: Record<string, any>[] = [];
  let insertedHeader: Record<string, any> | null = null;

  await page.route("**/rest/v1/**", async route => {
    const request = route.request();
    if (request.method() === "OPTIONS") {
      await route.fulfill({ status: 204, headers });
      return;
    }
    const url = new URL(request.url());
    const table = url.pathname.split("/").pop() || "";

    if (url.pathname.includes("/rpc/")) {
      const rpc = url.pathname.split("/").pop();
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        headers,
        body: JSON.stringify(rpc === "erp_add_operational_document_lines_v2" ? 1 : null)
      });
      return;
    }
    if (table === "erp_purchase_documents" && request.method() === "POST") {
      insertedHeader = request.postDataJSON() as Record<string, any>;
      const created = { ...insertedHeader, id: "purchase-return-1", document_number: "PRET-01", created_at: "2026-12-23T00:00:00.000Z" };
      returnDocs.push(created);
      await route.fulfill({ status: 201, contentType: "application/json", headers, body: JSON.stringify({ id: created.id, document_number: created.document_number }) });
      return;
    }

    let data: unknown[] = [];
    if (table === "erp_branches") data = [branch];
    else if (table === "erp_warehouses") data = [warehouse];
    else if (table === "erp_items") data = [item];
    else if (table === "erp_item_units") data = [unit];
    else if (table === "erp_parties") data = [party];
    else if (table === "erp_purchase_documents") {
      const type = url.searchParams.get("document_type") || "";
      if (type === "eq.return") data = returnDocs;
      else if (url.searchParams.get("status") === "eq.posted" && url.searchParams.has("document_type")) data = [original];
      else data = [];
    }

    await route.fulfill({
      status: 200,
      contentType: "application/json",
      headers: { ...headers, "content-range": `0-${Math.max(0, data.length - 1)}/${data.length}` },
      body: JSON.stringify(data)
    });
  });

  await page.reload();
  await openScreen(page, "المشتريات", "حركات", "مرتجعات الشراء");

  await expect(page.getByRole("heading", { name: "مرتجعات المشتريات" })).toBeVisible();
  await page.getByLabel("المورد", { exact: true }).selectOption("supplier-1");
  await expect(page.getByLabel("المستند الأصلي")).toBeVisible();
  await expect(page.getByLabel("المستند الأصلي").locator("option", { hasText: "PUR-ORIGINAL-01" })).toHaveCount(1);

  await page.getByRole("button", { name: "حفظ مسودة فعلية" }).click();
  await expect(page.getByText(/اختر مستندًا أصليًا مرحلًا/)).toBeVisible();
  expect(insertedHeader).toBeNull();

  await page.getByLabel("المستند الأصلي").selectOption("original-purchase-1");
  await page.locator(".sales-invoice-lines select.item-name").first().selectOption("item-1");
  await page.getByRole("button", { name: "حفظ مسودة فعلية" }).click();
  await expect.poll(() => insertedHeader?.source_document_ids).toEqual(["original-purchase-1"]);
  await expect(page.getByText(/تم حفظ مرتجع المشتريات/)).toBeVisible();
});
