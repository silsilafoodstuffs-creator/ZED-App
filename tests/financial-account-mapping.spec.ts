import { expect, test } from "@playwright/test";
import { loginAsAdmin } from "./helpers/auth";

const corsHeaders = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET, POST, PATCH, DELETE, OPTIONS",
  "access-control-allow-headers": "authorization, apikey, content-type, x-client-info, accept, accept-profile, content-profile, prefer, range, range-unit, x-upsert",
  "access-control-expose-headers": "content-range, x-total-count"
};

test("financial account mapping screen reviews cashboxes, operational links and existing checkbooks", async ({ page }) => {
  const pageErrors: string[] = [];
  page.on("pageerror", error => pageErrors.push(error.message));
  await loginAsAdmin(page);

  await page.route("**/rest/v1/**", async route => {
    if (route.request().method() === "OPTIONS") {
      await route.fulfill({ status: 204, headers: corsHeaders });
      return;
    }
    const url = new URL(route.request().url());
    const table = url.pathname.split("/").pop() || "";
    let data: unknown[] = [];
    if (table === "erp_accounts") {
      data = [
        { id: "acc-bank", account_code: "11101", account_name: "الخزينة الرئيسية", account_type: "asset", is_active: true, is_postable: true },
        { id: "acc-ar", account_code: "11301", account_name: "العملاء", account_type: "asset", is_active: true, is_postable: true },
        { id: "acc-ap", account_code: "21101", account_name: "الموردون", account_type: "liability", is_active: true, is_postable: true },
        { id: "acc-sales", account_code: "4101", account_name: "المبيعات", account_type: "revenue", is_active: true, is_postable: true },
        { id: "acc-returns", account_code: "4102", account_name: "مردودات المبيعات", account_type: "revenue", is_active: true, is_postable: true },
        { id: "acc-stock", account_code: "11401", account_name: "المخزون", account_type: "asset", is_active: true, is_postable: true },
        { id: "acc-cogs", account_code: "5101", account_name: "تكلفة المبيعات", account_type: "expense", is_active: true, is_postable: true },
        { id: "acc-tax", account_code: "21301", account_name: "ضريبة مستحقة", account_type: "liability", is_active: true, is_postable: true },
        { id: "acc-tax-in", account_code: "11602", account_name: "ضريبة مدخلات", account_type: "asset", is_active: true, is_postable: true },
        { id: "acc-var", account_code: "5102", account_name: "فروق المشتريات", account_type: "expense", is_active: true, is_postable: true }
      ];
    } else if (table === "erp_cashboxes") {
      data = [
        { id: "cash-1", cashbox_code: "CSH-0001", cashbox_name: "الخزينة الرئيسية", is_bank_account: false, bank_name: null, is_active: true, account_id: "acc-bank", branch_id: "branch-1" },
        { id: "cash-bank", cashbox_code: "BNK-0001", cashbox_name: "حساب البنك التجريبي", is_bank_account: true, bank_name: "بنك اختباري", is_active: true, account_id: "acc-bank", branch_id: "branch-1" }
      ];
    } else if (table === "erp_branches") {
      data = [{ id: "branch-1", branch_name: "فرع القاهرة" }];
    } else if (table === "erp_checkbooks") {
      data = [{ id: "book-1", book_no: "CHK-01", book_number: "01", bank_cashbox_id: "cash-bank", first_check_number: "10001", sheet_count: 50, registered: true, registered_at: "2026-12-01" }];
    } else if (table === "erp_operational_account_mappings") {
      data = [{
        id: "mapping-1", company_id: "47278c99-7743-4dd4-9ce6-d11f28e02504",
        accounts_receivable_account_id: "acc-ar", accounts_payable_account_id: "acc-ap",
        sales_revenue_account_id: "acc-sales", sales_returns_account_id: "acc-returns",
        inventory_account_id: "acc-stock", cost_of_goods_sold_account_id: "acc-cogs",
        sales_tax_payable_account_id: "acc-tax", purchase_tax_credit_account_id: "acc-tax-in",
        purchase_return_variance_account_id: "acc-var"
      }];
    }
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      headers: { ...corsHeaders, "content-range": `0-${Math.max(0, data.length - 1)}/${data.length}` },
      body: JSON.stringify(data)
    });
  });

  const finance = page.locator(".nav-main-toggle").filter({ hasText: "الإدارة المالية" }).first();
  if (await finance.getAttribute("aria-expanded") !== "true") await finance.click();
  const basics = page.locator(".nav-group").filter({ hasText: "الإدارة المالية" }).first().locator(".nav-subgroup-toggle").filter({ hasText: "بيانات أساسية" }).first();
  if (await basics.getAttribute("aria-expanded") !== "true") await basics.click();
  await page.locator(".nav-item").filter({ hasText: /^الربط المحاسبي$/ }).click();

  await expect(page.getByRole("heading", { name: "الربط المحاسبي" })).toBeVisible();
  await expect(page.getByText("الخزينة الرئيسية", { exact: true }).first()).toBeVisible();
  await expect(page.getByRole("cell", { name: "فرع القاهرة" }).first()).toBeVisible();
  await expect(page.getByText("CHK-01")).toBeVisible();
  await expect(page.getByText("حساب العملاء (المدينون)")).toBeVisible();
  await expect(page.getByText("11301 — العملاء")).toBeVisible();
  expect(pageErrors).toEqual([]);
});
