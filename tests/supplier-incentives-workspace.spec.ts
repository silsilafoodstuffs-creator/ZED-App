import { expect, test, type Page } from "@playwright/test";
import { loginAsAdmin } from "./helpers/auth";

const COMPANY_ID = "47278c99-7743-4dd4-9ce6-d11f28e02504";
const PROGRAM_ID = "program-incentive-001";
const corsHeaders = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET, POST, PATCH, DELETE, OPTIONS",
  "access-control-allow-headers": "authorization, apikey, content-type, x-client-info, accept, accept-profile, content-profile, prefer, range, range-unit, x-upsert",
  "access-control-expose-headers": "content-range, x-total-count"
};

async function openIncentives(page: Page) {
  const group = page.locator(".nav-main-toggle").filter({ hasText: "المشتريات" }).first();
  await expect(group).toBeVisible();
  if ((await group.getAttribute("aria-expanded")) !== "true") await group.click();
  const section = page.locator(".nav-group").filter({ hasText: "المشتريات" })
    .locator(".nav-subgroup-toggle").filter({ hasText: "بيانات أساسية" }).first();
  await expect(section).toBeVisible();
  if ((await section.getAttribute("aria-expanded")) !== "true") await section.click();
  const incentiveItem = page.locator(".nav-item").filter({ hasText: /^حوافز الموردين$/ }).first();
  await expect(incentiveItem).toBeVisible();
  await incentiveItem.click();
  await expect(page.getByRole("heading", { name: "حوافز الموردين والمؤجلات" })).toBeVisible();
}

function installProgramRoutes(page: Page, options: {
  rows?: Array<Record<string, unknown>>;
  onInsert?: (payload: Record<string, unknown>) => void;
  insertStatus?: number;
  insertError?: string;
} = {}) {
  const rows = options.rows || [];
  page.route("**/rest/v1/erp_supplier_incentive_programs*", async route => {
    if (route.request().method() === "OPTIONS") {
      await route.fulfill({ status: 204, headers: corsHeaders });
      return;
    }
    if (route.request().method() === "GET") {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        headers: { ...corsHeaders, "content-range": `0-${Math.max(0, rows.length - 1)}/${rows.length}` },
        body: JSON.stringify(rows)
      });
      return;
    }
    if (route.request().method() === "POST") {
      const payload = route.request().postDataJSON() as Record<string, unknown>;
      options.onInsert?.(payload);
      if (options.insertStatus && options.insertStatus >= 400) {
        await route.fulfill({
          status: options.insertStatus,
          contentType: "application/json",
          headers: corsHeaders,
          body: JSON.stringify({ message: options.insertError || "تعذر حفظ البرنامج" })
        });
        return;
      }
      await route.fulfill({
        status: 201,
        contentType: "application/json",
        headers: corsHeaders,
        body: JSON.stringify({ id: PROGRAM_ID, ...payload })
      });
      return;
    }
    await route.fallback();
  });
}

test("supplier incentives workspace loads all five workflow tabs without demo records", async ({ page }) => {
  await loginAsAdmin(page);
  await openIncentives(page);

  await expect(page.getByText("لا توجد برامج حوافز بعد.")).toBeVisible();
  await expect(page.getByText("لا توجد بيانات", { exact: false })).toHaveCount(0);

  for (const [tab, heading] of [
    ["الاستحقاقات", "احتساب الاستحقاقات"],
    ["التسويات", "التسويات الجزئية وأرصدة السنوات السابقة"],
    ["البونص العيني", "تسجيل بونص عيني"],
    ["إشعارات الموردين", "إشعار / مستند تسوية مورد"]
  ]) {
    await page.getByRole("button", { name: tab, exact: true }).click();
    await expect(page.getByRole("heading", { name: heading })).toBeVisible();
  }
});

test("supplier incentive program is saved as a company-scoped draft and never activated on creation", async ({ page }) => {
  await loginAsAdmin(page);
  let saved: Record<string, unknown> | undefined;
  installProgramRoutes(page, { onInsert: payload => { saved = payload; } });
  await openIncentives(page);

  await page.getByRole("textbox", { name: "كود البرنامج" }).fill("SUP-INC-QA-01");
  await page.getByRole("textbox", { name: "اسم البرنامج" }).fill("حافز مشتريات تجريبي");
  await page.getByRole("button", { name: "حفظ كمسودة" }).click();

  await expect(page.locator('p[role="status"]')).toContainText("تم إنشاء برنامج الحوافز كمسودة");
  expect(saved).toBeDefined();
  expect(saved?.company_id).toBe(COMPANY_ID);
  expect(saved?.program_code).toBe("SUP-INC-QA-01");
  expect(saved?.status).toBe("draft");
  expect(saved?.reward_timing).toBe("deferred");
  expect(saved?.tax_treatment).toBe("unconfigured");
});

test("only the explicit approval RPC activates a saved supplier incentive program", async ({ page }) => {
  await loginAsAdmin(page);
  const approvalCalls: Array<Record<string, unknown>> = [];
  installProgramRoutes(page, {
    rows: [{
      id: PROGRAM_ID,
      company_id: COMPANY_ID,
      program_code: "SUP-INC-01",
      program_name: "برنامج حافز المورد",
      starts_on: "2026-12-01",
      ends_on: "2026-12-31",
      period_kind: "monthly",
      reward_timing: "deferred",
      calculation_method: "percent_of_net",
      tier_basis: "net_value",
      default_rate: 1,
      status: "draft",
      tax_treatment: "unconfigured"
    }]
  });
  page.route("**/rest/v1/rpc/erp_supplier_incentive_approve_program", async route => {
    if (route.request().method() === "OPTIONS") {
      await route.fulfill({ status: 204, headers: corsHeaders });
      return;
    }
    approvalCalls.push(route.request().postDataJSON() as Record<string, unknown>);
    await route.fulfill({ status: 200, contentType: "application/json", headers: corsHeaders, body: "null" });
  });

  await openIncentives(page);
  await page.getByRole("button", { name: "اعتماد وتفعيل" }).click();
  await expect(page.locator('p[role="status"]')).toContainText("تم اعتماد برنامج الحوافز وتفعيله");
  expect(approvalCalls).toHaveLength(1);
  expect(approvalCalls[0].p_program_id).toBe(PROGRAM_ID);
});

test("supplier incentive load failures remain visible and do not show fake success", async ({ page }) => {
  await loginAsAdmin(page);
  page.route("**/rest/v1/erp_supplier_incentive_programs*", async route => {
    if (route.request().method() === "OPTIONS") {
      await route.fulfill({ status: 204, headers: corsHeaders });
      return;
    }
    await route.fulfill({
      status: 500,
      contentType: "application/json",
      headers: corsHeaders,
      body: JSON.stringify({ message: "incentive schema unavailable" })
    });
  });
  await openIncentives(page);
  await expect(page.getByRole("alert")).toContainText("incentive schema unavailable");
  await expect(page.getByRole("status")).toHaveCount(0);
});


test("supplier incentive collection creates a draft receipt voucher and waits for posting", async ({ page }) => {
  await loginAsAdmin(page);
  const accrualId = "accrual-cash-qa-001";
  const supplierId = "supplier-cash-qa-001";
  const programId = "program-cash-qa-001";
  const cashboxId = "cashbox-cash-qa-001";
  const cashCalls: Array<Record<string, unknown>> = [];
  const allocationCalls: Array<Record<string, unknown>> = [];

  const respondRows = async (route: import("@playwright/test").Route, rows: unknown[]) => {
    if (route.request().method() === "OPTIONS") {
      await route.fulfill({ status: 204, headers: corsHeaders });
      return;
    }
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      headers: { ...corsHeaders, "content-range": `0-${Math.max(0, rows.length - 1)}/${rows.length}` },
      body: JSON.stringify(rows)
    });
  };

  page.route("**/rest/v1/erp_supplier_incentive_accruals*", route => respondRows(route, [{
    id: accrualId, company_id: COMPANY_ID, program_id: programId, supplier_id: supplierId,
    source_kind: "purchase", source_reference: "PUR-QA-01", period_start: "2026-12-01",
    period_end: "2026-12-31", eligible_base: 1000, eligible_quantity: 10,
    applied_rate: 1, accrued_amount: 100, settled_amount: 0, status: "confirmed", notes: null
  }]));
  page.route("**/rest/v1/erp_supplier_incentive_programs*", route => respondRows(route, [{
    id: programId, program_code: "INC-QA", program_name: "برنامج اختبار التسوية",
    starts_on: "2026-12-01", ends_on: "2026-12-31", period_kind: "monthly",
    reward_timing: "deferred", calculation_method: "percent_of_net", tier_basis: "net_value",
    default_rate: 1, status: "active", tax_treatment: "unconfigured"
  }]));
  page.route("**/rest/v1/erp_parties*", route => respondRows(route, [{
    id: supplierId, party_name: "مورد اختبار التسوية"
  }]));
  page.route("**/rest/v1/erp_cashboxes*", route => respondRows(route, [{
    id: cashboxId, cashbox_code: "CB-QA", cashbox_name: "خزينة اختبار", is_bank_account: false
  }]));
  const withholdingAccountId = "account-wht-qa-001";
  page.route("**/rest/v1/erp_accounts*", route => respondRows(route, [{
    id: withholdingAccountId, account_code: "11502", account_name: "ضرائب خصم وتحصيل مستقطعة لحساب الشركة",
    account_type: "asset", normal_balance: "debit"
  }]));
  page.route("**/rest/v1/rpc/erp_supplier_incentive_create_cash_settlement_with_withholding", async route => {
    if (route.request().method() === "OPTIONS") {
      await route.fulfill({ status: 204, headers: corsHeaders });
      return;
    }
    cashCalls.push(route.request().postDataJSON() as Record<string, unknown>);
    if (cashCalls.length === 1) {
      await route.fulfill({
        status: 503, contentType: "application/json", headers: corsHeaders,
        body: JSON.stringify({ message: "temporary network failure" })
      });
      return;
    }
    await route.fulfill({
      status: 200, contentType: "application/json", headers: corsHeaders,
      body: JSON.stringify("cash-voucher-qa-001")
    });
  });
  page.route("**/rest/v1/rpc/erp_supplier_incentive_allocate_settlement", async route => {
    if (route.request().method() === "OPTIONS") {
      await route.fulfill({ status: 204, headers: corsHeaders });
      return;
    }
    allocationCalls.push(route.request().postDataJSON() as Record<string, unknown>);
    await route.fulfill({ status: 200, contentType: "application/json", headers: corsHeaders, body: JSON.stringify("allocation-qa-001") });
  });

  await openIncentives(page);
  await page.getByRole("button", { name: "التسويات", exact: true }).click();
  let row = page.getByRole("row").filter({ hasText: "مورد اختبار التسوية" });
  await row.locator('input[type="number"]').nth(0).fill("25");
  await row.locator('input[type="number"]').nth(1).fill("5");
  await row.getByLabel("رقم شهادة الخصم").fill("WHT-QA-2026-001");
  await row.getByLabel("تاريخ شهادة الخصم").fill("2026-12-28");
  await row.getByLabel("حساب الضريبة المستحقة").selectOption(withholdingAccountId);
  let createReceiptButton = row.getByRole("button", { name: "إنشاء سند قبض" });
  await createReceiptButton.click();
  await expect(page.getByRole("alert")).toContainText("temporary network failure");

  // Simulate the exact recovery path: reload after the server/network error,
  // restore the same request payload, and require the persisted key to be reused.
  await page.reload();
  // A full reload may restore either the existing workspace session or the
  // login screen; wait for the app shell and re-authenticate only if required.
  await page.waitForFunction(() => Boolean(document.querySelector(".topbar, .login-form")), null, { timeout: 10000 });
  if (await page.locator(".login-form").isVisible()) {
    await page.locator('.login-form input[autocomplete="username"]').fill("attymanatty@gmail.com");
    await page.locator('.login-form input[type="password"]').fill("Test-Password-123!");
    await page.getByRole("button", { name: "تسجيل الدخول" }).click();
  }
  await expect(page.locator(".topbar")).toBeVisible();
  await openIncentives(page);
  await page.getByRole("button", { name: "التسويات", exact: true }).click();
  row = page.getByRole("row").filter({ hasText: "مورد اختبار التسوية" });
  await row.locator('input[type="number"]').nth(0).fill("25");
  await row.locator('input[type="number"]').nth(1).fill("5");
  await row.getByLabel("رقم شهادة الخصم").fill("WHT-QA-2026-001");
  await row.getByLabel("تاريخ شهادة الخصم").fill("2026-12-28");
  await row.getByLabel("حساب الضريبة المستحقة").selectOption(withholdingAccountId);
  createReceiptButton = row.getByRole("button", { name: "إنشاء سند قبض" });
  await createReceiptButton.click();

  await expect(page.locator('p[role="status"]')).toContainText("سند قبض");
  expect(cashCalls).toHaveLength(2);
  expect(cashCalls[0].p_idempotency_key).toBeTruthy();
  expect(cashCalls[1].p_idempotency_key).toBe(cashCalls[0].p_idempotency_key);
  expect(cashCalls[1]).toMatchObject({
    p_accrual_id: accrualId,
    p_cashbox_id: cashboxId,
    p_amount: 25,
    p_withholding_amount: 5,
    p_withholding_certificate_number: "WHT-QA-2026-001",
    p_withholding_certificate_date: "2026-12-28",
    p_withholding_account_id: withholdingAccountId,
    p_description: expect.stringContaining("تحصيل حافز مستحق من المورد")
  });
  expect(allocationCalls).toHaveLength(0);
});

test("approved supplier bonus is received through a separate inventory movement RPC", async ({ page }) => {
  await loginAsAdmin(page);
  const bonusId = "bonus-receipt-qa-001";
  const supplierId = "supplier-bonus-qa-001";
  const itemId = "item-bonus-qa-001";
  const warehouseId = "warehouse-bonus-qa-001";
  const receiveCalls: Array<Record<string, unknown>> = [];

  const respondRows = async (route: import("@playwright/test").Route, rows: unknown[]) => {
    if (route.request().method() === "OPTIONS") {
      await route.fulfill({ status: 204, headers: corsHeaders });
      return;
    }
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      headers: { ...corsHeaders, "content-range": `0-${Math.max(0, rows.length - 1)}/${rows.length}` },
      body: JSON.stringify(rows)
    });
  };

  page.route("**/rest/v1/erp_purchase_bonus_lines*", route => respondRows(route, [{
    id: bonusId, company_id: COMPANY_ID, purchase_document_id: "purchase-bonus-qa-001",
    supplier_id: supplierId, item_id: itemId, bonus_quantity: 3, estimated_unit_cost: 0,
    reward_timing: "immediate", status: "approved"
  }]));
  page.route("**/rest/v1/erp_purchase_documents*", route => respondRows(route, [{
    id: "purchase-bonus-qa-001", document_number: "PUR-BONUS-QA", supplier_id: supplierId,
    document_date: "2026-12-20", document_type: "invoice"
  }]));
  page.route("**/rest/v1/erp_parties*", route => respondRows(route, [{ id: supplierId, party_name: "مورد البونص" }]));
  page.route("**/rest/v1/erp_items*", route => respondRows(route, [{ id: itemId, item_code: "BONUS-QA", item_name: "صنف بونص اختباري" }]));
  page.route("**/rest/v1/erp_warehouses*", route => respondRows(route, [{
    id: warehouseId, warehouse_code: "WH-QA", warehouse_name: "مخزن اختبار", branch_id: "be0fcecd-e175-4d47-b48e-cbc3f8737c53"
  }]));
  page.route("**/rest/v1/rpc/erp_supplier_incentive_receive_bonus", async route => {
    if (route.request().method() === "OPTIONS") {
      await route.fulfill({ status: 204, headers: corsHeaders });
      return;
    }
    receiveCalls.push(route.request().postDataJSON() as Record<string, unknown>);
    await route.fulfill({
      status: 200, contentType: "application/json", headers: corsHeaders,
      body: JSON.stringify("inventory-movement-qa-001")
    });
  });

  await openIncentives(page);
  await page.getByRole("button", { name: "البونص العيني", exact: true }).click();
  await page.getByRole("button", { name: "استلام بالمخزن" }).click();

  await expect(page.getByRole("status")).toContainText("تم استلام البونص");
  expect(receiveCalls).toHaveLength(1);
  expect(receiveCalls[0]).toMatchObject({
    p_bonus_line_id: bonusId,
    p_warehouse_id: warehouseId
  });
});

test("supplier purchase accrual is initiated from a posted purchase document", async ({ page }) => {
  await loginAsAdmin(page);
  const documentId = "purchase-accrual-qa-001";
  const supplierId = "supplier-accrual-qa-001";
  const calls: Array<Record<string, unknown>> = [];
  const respondRows = async (route: import("@playwright/test").Route, rows: unknown[]) => {
    if (route.request().method() === "OPTIONS") {
      await route.fulfill({ status: 204, headers: corsHeaders });
      return;
    }
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      headers: { ...corsHeaders, "content-range": "0-" + Math.max(0, rows.length - 1) + "/" + rows.length },
      body: JSON.stringify(rows)
    });
  };
  page.route("**/rest/v1/erp_purchase_documents*", route => respondRows(route, [{
    id: documentId, document_number: "PUR-ACCRUAL-QA", supplier_id: supplierId,
    document_date: "2026-12-20", document_type: "invoice"
  }]));
  page.route("**/rest/v1/erp_parties*", route => respondRows(route, [{
    id: supplierId, party_name: "مورد اختبار الاستحقاق"
  }]));
  page.route("**/rest/v1/rpc/erp_supplier_incentive_accrue_purchase", async route => {
    if (route.request().method() === "OPTIONS") {
      await route.fulfill({ status: 204, headers: corsHeaders });
      return;
    }
    calls.push(route.request().postDataJSON() as Record<string, unknown>);
    await route.fulfill({ status: 200, contentType: "application/json", headers: corsHeaders, body: "1" });
  });

  await openIncentives(page);
  await page.getByRole("button", { name: "الاستحقاقات", exact: true }).click();
  await page.getByLabel("مستند مشتريات مرحّل").selectOption(documentId);
  await page.getByRole("button", { name: "احتساب الحوافز" }).click();

  await expect(page.locator('p[role="status"]')).toContainText("تم إنشاء 1 استحقاق جديد");
  expect(calls).toEqual([{ p_document_id: documentId }]);
});

test("supplier incentive report displays reconciled totals and exports a CSV workbook", async ({ page }) => {
  await loginAsAdmin(page);
  const calls: Array<Record<string, unknown>> = [];
  const reportRow = {
    supplier_id: "supplier-report-qa-001",
    supplier_name: "مورد تقرير تجريبي",
    program_id: "program-report-qa-001",
    program_name: "برنامج تقرير تجريبي",
    period_start: "2026-12-01",
    period_end: "2026-12-31",
    eligible_purchase_value: 10000,
    eligible_quantity: 100,
    accrued_amount: 500,
    settled_amount: 300,
    outstanding_amount: 200,
    purchase_documents_count: 4
  };
  page.route("**/rest/v1/rpc/erp_supplier_incentive_report", async route => {
    if (route.request().method() === "OPTIONS") {
      await route.fulfill({ status: 204, headers: corsHeaders });
      return;
    }
    calls.push(route.request().postDataJSON() as Record<string, unknown>);
    await route.fulfill({
      status: 200, contentType: "application/json", headers: corsHeaders,
      body: JSON.stringify([reportRow])
    });
  });

  await openIncentives(page);
  await page.getByRole("button", { name: "التقارير", exact: true }).click();
  await page.getByRole("button", { name: "عرض التقرير" }).click();

  const row = page.getByRole("row").filter({ hasText: "مورد تقرير تجريبي" });
  await expect(row).toBeVisible();
  await expect(row).toContainText(/٥٠٠|500/);
  await expect(row).toContainText(/٣٠٠|300/);
  await expect(row).toContainText(/٢٠٠|200/);
  expect(calls).toHaveLength(1);
  expect(calls[0].p_company_id).toBe(COMPANY_ID);
  expect(calls[0].p_period_from).toBeTruthy();
  expect(calls[0].p_period_to).toBeTruthy();

  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: "تصدير Excel CSV" }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toBe("supplier-incentives-report.csv");
});
