import { expect, test } from "@playwright/test";
import { loginAsAdmin } from "./helpers/auth";

test("a returned cheque can be recorded without a counter account", async ({ page }) => {
  const bankId = "bank-cheque-return-test";
  const chequeId = "cheque-return-test";
  let settlementPayload: Record<string, unknown> | null = null;
  const cheque = {
    id: chequeId,
    checkbook_id: null,
    bank_cashbox_id: bankId,
    check_number: 7123,
    cheque_type: "bank",
    direction: "receipt",
    issue_date: "2026-12-01",
    due_date: "2026-12-25",
    amount: 1250,
    payee_type: "customer",
    payee_id: null,
    payee_name: "عميل اختبار",
    status: "under_collection",
    settlement_date: null,
    settlement_method: null,
    settlement_reference: null,
    notes: null
  };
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
    const path = url.pathname.split("/");
    const resource = path.at(-1) || "";

    if (path.at(-2) === "rpc" && resource === "erp_settle_cheque") {
      settlementPayload = request.postDataJSON() as Record<string, unknown>;
      cheque.status = "returned";
      await route.fulfill({ status: 200, contentType: "application/json", headers: corsHeaders, body: "null" });
      return;
    }

    let rows: unknown[] = [];
    if (resource === "erp_cashboxes") {
      rows = [{
        id: bankId,
        cashbox_name: "حساب بنكي للاختبار",
        bank_name: "بنك الاختبار",
        is_bank_account: true,
        is_active: true,
        checkbook_sheet_count: 25,
        account_id: "bank-account-test"
      }];
    } else if (resource === "erp_cheques") {
      rows = [cheque];
    }

    await route.fulfill({
      status: 200,
      contentType: "application/json",
      headers: { ...corsHeaders, "content-range": `0-${Math.max(0, rows.length - 1)}/${rows.length}` },
      body: JSON.stringify(rows)
    });
  });

  const financeGroup = page.locator(".nav-group").filter({
    has: page.locator(".nav-main-toggle").filter({ hasText: "الإدارة المالية" })
  });
  const financeMenu = financeGroup.locator(".nav-main-toggle");
  if (await financeMenu.getAttribute("aria-expanded") !== "true") await financeMenu.click();
  const movements = financeGroup.locator(".nav-subgroup-toggle").filter({ hasText: "حركات" });
  if (await movements.getAttribute("aria-expanded") !== "true") await movements.click();
  await financeGroup.locator(".nav-item").filter({ hasText: "دفاتر الشيكات ومتابعتها" }).click();

  await page.getByRole("button", { name: "متابعة الشيكات" }).click();
  await page.getByRole("button", { name: "تسوية" }).click();
  await page.getByLabel("نتيجة التسوية").selectOption("returned");
  page.on("dialog", dialog => dialog.accept());
  await page.getByRole("button", { name: "تسجيل التسوية والقيد" }).click();

  await expect(page.getByText("تم تسجيل تسوية الشيك رقم 7123 وتحديث حالته.")).toBeVisible();
  expect(settlementPayload?.p_cheque_id).toBe(chequeId);
  expect(settlementPayload?.p_result).toBe("returned");
  expect(settlementPayload?.p_counter_account_id).toBeNull();
});
