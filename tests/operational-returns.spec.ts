import { expect, test } from "@playwright/test";
import { loginAsAdmin } from "./helpers/auth";

const companyId = "47278c99-7743-4dd4-9ce6-d11f28e02504";
const branchId = "be0fcecd-e175-4d47-b48e-cbc3f8737c53";
const warehouseId = "ware-return-test";
const partyId = "party-return-test";
const itemId = "item-return-test";
const documentId = "document-return-test";

for (const scenario of [
  { menu: "المبيعات", screen: "مرتجعات البيع", kind: "sale", table: "erp_sales_documents", postRpc: "erp_post_sales_document", partyKind: "customer" },
  { menu: "المشتريات", screen: "مرتجعات الشراء", kind: "purchase", table: "erp_purchase_documents", postRpc: "erp_post_purchase_document", partyKind: "supplier" }
] as const) {
  test(`${scenario.screen} creates a live draft and invokes the stock and accounting RPCs`, async ({ page }) => {
    let insertedHeader: Record<string, unknown> | null = null;
    let documentStatus = "draft";
    const rpcCalls: string[] = [];
    const corsHeaders = {
      "access-control-allow-origin": "*",
      "access-control-allow-methods": "GET, POST, PATCH, DELETE, OPTIONS",
      "access-control-allow-headers": "authorization, apikey, content-type, x-client-info, accept, accept-profile, content-profile, prefer, range, range-unit, x-upsert",
      "access-control-expose-headers": "content-range"
    };

    await loginAsAdmin(page);
    await page.route("**/rest/v1/**", async route => {
      const request = route.request();
      if (request.method() === "OPTIONS") {
        await route.fulfill({ status: 204, headers: corsHeaders });
        return;
      }

      const url = new URL(request.url());
      const parts = url.pathname.split("/");
      const resource = parts.at(-1) || "";

      if (resource === scenario.table && request.method() === "POST") {
        const header = request.postDataJSON() as Record<string, unknown>;
        insertedHeader = header;
        const document = {
          ...header,
          id: documentId,
          document_number: "Rtn00001",
          created_at: "2026-12-20T00:00:00.000Z",
          posted_at: null
        };
        await route.fulfill({
          status: 201,
          contentType: "application/json",
          headers: { ...corsHeaders, "content-range": "0-0/1" },
          body: JSON.stringify(document)
        });
        return;
      }

      if (parts.at(-2) === "rpc") {
        const rpcName = resource;
        rpcCalls.push(rpcName);
        const payload = request.postDataJSON() as Record<string, unknown>;
        if (rpcName === "erp_add_operational_document_lines_v2") {
          await route.fulfill({ status: 200, contentType: "application/json", headers: corsHeaders, body: "1" });
          return;
        }
        if (rpcName === scenario.postRpc) {
          documentStatus = "posted";
          await route.fulfill({ status: 200, contentType: "application/json", headers: corsHeaders, body: JSON.stringify(documentId) });
          return;
        }
        if (rpcName === "erp_post_operational_document_accounting") {
          await route.fulfill({ status: 200, contentType: "application/json", headers: corsHeaders, body: JSON.stringify("journal-return-test") });
          return;
        }
        if (rpcName === "erp_resolve_item_price") {
          await route.fulfill({ status: 200, contentType: "application/json", headers: corsHeaders, body: JSON.stringify({ net_unit_price: 10, base_unit_price: 10 }) });
          return;
        }
        await route.fulfill({ status: 200, contentType: "application/json", headers: corsHeaders, body: JSON.stringify(payload) });
        return;
      }

      let data: unknown[] = [];
      if (resource === "erp_branches") {
        data = [{ id: branchId, branch_name: "فرع الاختبار" }];
      } else if (resource === "erp_warehouses") {
        data = [{ id: warehouseId, warehouse_code: "WH01", warehouse_name: "مخزن الاختبار", branch_id: branchId }];
      } else if (resource === "erp_items") {
        data = [{ id: itemId, item_code: "ITM01", item_name: "صنف الاختبار", base_unit: "وحدة", purchase_price: 10, sale_price: 10, tax_rate: 0, discount_limit: 0 }];
      } else if (resource === "erp_item_units") {
        data = [{ id: "unit-return-test", item_id: itemId, unit_code: "EA", unit_name: "وحدة", conversion_factor: 1, is_base_unit: true, is_selectable: true }];
      } else if (resource === "erp_parties") {
        data = [{
          id: partyId,
          party_code: "PTY01",
          party_name: "طرف الاختبار",
          party_kind: scenario.partyKind,
          can_be_customer: scenario.kind === "sale",
          can_be_supplier: scenario.kind === "purchase",
          transaction_type: "آجل"
        }];
      } else if (resource === scenario.table && insertedHeader) {
        data = [{
          ...insertedHeader,
          id: documentId,
          document_number: "Rtn00001",
          status: documentStatus,
          created_at: "2026-12-20T00:00:00.000Z"
        }];
      }

      await route.fulfill({
        status: 200,
        contentType: "application/json",
        headers: { ...corsHeaders, "content-range": `0-${Math.max(0, data.length - 1)}/${data.length}` },
        body: JSON.stringify(data)
      });
    });

    const navGroup = page.locator(".nav-group").filter({
      has: page.locator(".nav-main-toggle").filter({ hasText: scenario.menu })
    });
    const mainMenu = navGroup.locator(".nav-main-toggle");
    if (await mainMenu.getAttribute("aria-expanded") !== "true") await mainMenu.click();
    const movements = navGroup.locator(".nav-subgroup-toggle").filter({ hasText: "حركات" });
    if (await movements.getAttribute("aria-expanded") !== "true") await movements.click();
    await navGroup.locator(".nav-item").filter({ hasText: scenario.screen }).click();

    await expect(page.getByRole("heading", {
      name: scenario.kind === "sale" ? "مرتجعات المبيعات" : "مرتجعات المشتريات"
    })).toBeVisible();
    await page.getByLabel(scenario.kind === "sale" ? "العميل" : "المورد").selectOption(partyId);
    await page.getByLabel("المخزن").selectOption(warehouseId);
    await page.locator(".sales-invoice-lines .item-name").selectOption(itemId);
    await page.getByRole("button", { name: "حفظ مسودة فعلية" }).click();

    await expect(page.getByText("تم حفظ مرتجع")).toBeVisible();
    expect(insertedHeader?.document_type).toBe("return");
    expect(insertedHeader?.company_id).toBe(companyId);
    expect(insertedHeader).not.toHaveProperty("auto_number");
    expect(rpcCalls).toContain("erp_add_operational_document_lines_v2");

    page.on("dialog", dialog => dialog.accept());
    await page.getByRole("button", { name: "ترحيل المخزون والمحاسبة" }).click();
    await expect(page.getByText("تم ترحيل Rtn00001 مخزنيًا ومحاسبيًا")).toBeVisible();
    expect(rpcCalls).toContain(scenario.postRpc);
    expect(rpcCalls).toContain("erp_post_operational_document_accounting");
  });
}
