import { expect, test } from "@playwright/test";
import { loginAsAdmin } from "./helpers/auth";

const corsHeaders = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET, POST, PATCH, DELETE, OPTIONS",
  "access-control-allow-headers": "authorization, apikey, content-type, x-client-info, accept, accept-profile, content-profile, prefer, range, range-unit, x-upsert",
  "access-control-expose-headers": "content-range, x-total-count"
};

test("journal search and column filters show a clear empty state and recover when cleared", async ({ page }) => {
  await loginAsAdmin(page);
  await page.unroute("**/rest/v1/**");
  await page.route("**/rest/v1/**", async route => {
    if (route.request().method() === "OPTIONS") {
      await route.fulfill({ status: 204, headers: corsHeaders });
      return;
    }
    const table = new URL(route.request().url()).pathname.split("/").pop() || "";
    const fixtures: Record<string, unknown[]> = {
      erp_journal_entries: [{
        id: "journal-entry-001",
        entry_number: 1,
        entry_number_display: "JRN001",
        entry_date: "2026-12-20",
        description: "قيد اختبار البحث",
        source_type: "manual",
        status: "posted"
      }],
      erp_journal_lines: [{
        id: "journal-line-001",
        entry_id: "journal-entry-001",
        account_id: "account-001",
        description: "سطر اختبار",
        debit: 150,
        credit: 0,
        party_id: "party-001"
      }],
      erp_accounts: [{ id: "account-001", account_code: "Acc001", account_name: "الصندوق الرئيسي" }],
      erp_parties: [{ id: "party-001", party_name: "عميل اختبار" }],
      erp_account_tree_metrics: [{
        account_id: "account-001",
        account_code: "Acc001",
        account_name: "الصندوق الرئيسي",
        account_type: "asset",
        is_postable: true,
        own_debit_total: 150,
        own_credit_total: 0,
        own_net_balance: 150
      }]
    };
    const data = fixtures[table] || [];
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      headers: { ...corsHeaders, "content-range": `0-${Math.max(0, data.length - 1)}/${data.length}` },
      body: JSON.stringify(data)
    });
  });

  const financial = page.locator(".nav-main-toggle").filter({ hasText: "الإدارة المالية" }).first();
  if (await financial.getAttribute("aria-expanded") !== "true") await financial.click();
  const movements = page.locator(".nav-group").filter({ hasText: "الإدارة المالية" }).first().locator(".nav-subgroup-toggle").filter({ hasText: "حركات" }).first();
  if (await movements.getAttribute("aria-expanded") !== "true") await movements.click();
  await page.locator(".nav-item").filter({ hasText: /^قيود اليومية$/ }).click();

  await expect(page.getByRole("heading", { name: "قيود اليومية" })).toBeVisible();
  await expect(page.locator(".journal-table-scroll")).toContainText("JRN001");

  const globalSearch = page.getByPlaceholder("بحث برقم القيد أو التاريخ أو الطرف أو الحساب");
  await globalSearch.fill("لا يوجد قيد بهذا الوصف");
  await expect(page.locator(".journal-empty")).toContainText("لا توجد قيود مطابقة للبحث أو الفلاتر.");
  await globalSearch.fill("");
  await expect(page.locator(".journal-table-scroll")).toContainText("JRN001");

  await page.getByLabel("بحث رقم القيد").fill("JRN999");
  await expect(page.locator(".journal-empty")).toContainText("لا توجد قيود مطابقة للبحث أو الفلاتر.");
  await page.getByLabel("بحث رقم القيد").fill("");
  await expect(page.locator(".journal-table-scroll")).toContainText("JRN001");
});
