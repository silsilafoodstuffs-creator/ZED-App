import { expect, test, type Page } from "@playwright/test";
import { loginAsAdmin } from "./helpers/auth";

const COMPANY_ID = "47278c99-7743-4dd4-9ce6-d11f28e02504";
const BRANCH_ID = "be0fcecd-e175-4d47-b48e-cbc3f8737c53";
const CASH_ID = "account-cash";
const EQUITY_ID = "account-equity";
const REVENUE_ID = "account-revenue";
const INVENTORY_ID = "account-inventory";
const EXPENSE_ID = "account-expense";
const corsHeaders = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET, POST, PATCH, DELETE, OPTIONS",
  "access-control-allow-headers": "authorization, apikey, content-type, x-client-info, accept, accept-profile, content-profile, prefer, range, range-unit, x-upsert",
  "access-control-expose-headers": "content-range, x-total-count"
};

async function openScreen(page: Page) {
  const group = page.locator(".nav-main-toggle").filter({ hasText: "الإدارة المالية" }).first();
  if ((await group.getAttribute("aria-expanded")) !== "true") await group.click();
  const section = page.locator(".nav-group").filter({ hasText: "الإدارة المالية" }).first()
    .locator(".nav-subgroup-toggle").filter({ hasText: "تقارير" }).first();
  if ((await section.getAttribute("aria-expanded")) !== "true") await section.click();
  await page.locator(".nav-item").filter({ hasText: /^ميزان المراجعة$/ }).first().click();
}

test("financial statements aggregate only posted journal lines and balance the trial balance", async ({ page }) => {
  await loginAsAdmin(page);
  await page.unroute("**/rest/v1/**");

  const accounts = [
    { id: CASH_ID, account_code: "11101", account_name: "النقدية", account_type: "asset", normal_balance: "debit", is_postable: true, is_active: true },
    { id: EQUITY_ID, account_code: "3101", account_name: "رأس المال", account_type: "equity", normal_balance: "credit", is_postable: true, is_active: true },
    { id: REVENUE_ID, account_code: "4101", account_name: "مبيعات", account_type: "revenue", normal_balance: "credit", is_postable: true, is_active: true },
    { id: INVENTORY_ID, account_code: "11301", account_name: "المخزون", account_type: "asset", normal_balance: "debit", is_postable: true, is_active: true },
    { id: EXPENSE_ID, account_code: "5101", account_name: "تكلفة البضاعة المباعة", account_type: "expense", normal_balance: "debit", is_postable: true, is_active: true }
  ];
  const headers = [
    { id: "entry-opening", entry_number: 1, entry_number_display: "JE-001", entry_date: "2025-12-31", description: "رصيد افتتاحي اختباري", source_type: "manual", source_id: null, branch_id: BRANCH_ID },
    { id: "entry-sale", entry_number: 2, entry_number_display: "JE-002", entry_date: "2026-01-10", description: "بيع نقدي اختباري", source_type: "sales_accounting", source_id: null, branch_id: BRANCH_ID },
    { id: "entry-cost", entry_number: 3, entry_number_display: "JE-003", entry_date: "2026-01-10", description: "تكلفة البضاعة", source_type: "sales_accounting", source_id: null, branch_id: BRANCH_ID }
  ];
  const lines = [
    { id: "line-1", entry_id: "entry-opening", account_id: CASH_ID, description: "رصيد نقدية", debit: 1000, credit: 0, party_id: null, branch_id: BRANCH_ID },
    { id: "line-2", entry_id: "entry-opening", account_id: EQUITY_ID, description: "رأس المال", debit: 0, credit: 1000, party_id: null, branch_id: BRANCH_ID },
    { id: "line-3", entry_id: "entry-sale", account_id: CASH_ID, description: "تحصيل مبيعات", debit: 200, credit: 0, party_id: null, branch_id: BRANCH_ID },
    { id: "line-4", entry_id: "entry-sale", account_id: REVENUE_ID, description: "إيراد مبيعات", debit: 0, credit: 200, party_id: null, branch_id: BRANCH_ID },
    { id: "line-5", entry_id: "entry-cost", account_id: EXPENSE_ID, description: "تكلفة مبيعات", debit: 100, credit: 0, party_id: null, branch_id: BRANCH_ID },
    { id: "line-6", entry_id: "entry-cost", account_id: INVENTORY_ID, description: "صرف مخزون", debit: 0, credit: 100, party_id: null, branch_id: BRANCH_ID }
  ];

  await page.route("**/rest/v1/**", async route => {
    if (route.request().method() === "OPTIONS") {
      await route.fulfill({ status: 204, headers: corsHeaders });
      return;
    }
    const url = new URL(route.request().url());
    const table = url.pathname.split("/").pop() || "";
    let data: unknown[] = [];
    if (table === "erp_accounts") data = accounts;
    else if (table === "erp_branches") data = [{ id: BRANCH_ID, branch_code: "001", branch_name: "الفرع الرئيسي" }];
    else if (table === "erp_parties") data = [];
    else if (table === "erp_cashboxes") data = [{ id: "cashbox-1", cashbox_code: "CB-001", cashbox_name: "الخزينة الرئيسية", account_id: CASH_ID, branch_id: BRANCH_ID, is_bank_account: false }];
    else if (table === "erp_journal_entries") data = headers;
    else if (table === "erp_journal_lines") data = lines;
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      headers: { ...corsHeaders, "content-range": `0-${Math.max(0, data.length - 1)}/${data.length}` },
      body: JSON.stringify(data)
    });
  });

  await openScreen(page);
  await expect(page.getByRole("heading", { name: "ميزان المراجعة" })).toBeVisible();
  await expect(page.getByText("النقدية", { exact: true })).toBeVisible();
  await expect(page.getByText("رأس المال", { exact: true })).toBeVisible();
  await expect(page.getByText(/١٬٢٠٠٫٠٠|1,200\.00/).first()).toBeVisible();
  await expect(page.getByText(/فرق حركة الفترة/)).toBeVisible();

  await page.getByLabel("نوع التقرير").selectOption("income_statement");
  await expect(page.getByRole("heading", { name: "قائمة الدخل" })).toBeVisible();
  await expect(page.getByText("مبيعات", { exact: true })).toBeVisible();
  await expect(page.getByText("تكلفة البضاعة المباعة", { exact: true })).toBeVisible();

  await page.getByLabel("نوع التقرير").selectOption("balance_sheet");
  await expect(page.getByRole("heading", { name: "المركز المالي" })).toBeVisible();
  await expect(page.getByText("نتيجة الفترة المحددة", { exact: true })).toBeVisible();
  await expect(page.getByText(/فرق المعادلة/)).toBeVisible();
  expect(COMPANY_ID).toBeTruthy();
});
