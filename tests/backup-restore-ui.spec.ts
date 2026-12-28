import { expect, test } from "@playwright/test";
import { loginAsAdmin } from "./helpers/auth";

test("restore is checked first, needs typed confirmation, and reports the result", async ({ page }) => {
  await loginAsAdmin(page);
  const calls: boolean[] = [];
  let fail = false;
  const headers = { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" };
  await page.route("**/rest/v1/rpc/erp_restore_company_backup", async route => {
    if (route.request().method() === "OPTIONS") return route.fulfill({ status: 204, headers });
    const apply = (route.request().postDataJSON() as { p_apply: boolean }).p_apply;
    calls.push(apply);
    if (fail) return route.fulfill({ status: 400, headers, contentType: "application/json", body: JSON.stringify({ message: "boom" }) });
    return route.fulfill({ status: 200, headers, contentType: "application/json", body: JSON.stringify({ applied: apply, inserted: { erp_branches: 2 }, existing: 1, skipped_tables: [] }) });
  });
  await page.route("**/storage/v1/**", route => route.fulfill({ status: 200, headers, contentType: "application/json", body: "[]" }));

  const main = page.locator(".nav-main-toggle").filter({ hasText: "إعدادات عامة" }).first();
  if ((await main.getAttribute("aria-expanded")) !== "true") await main.click();
  const sub = page.locator(".nav-subgroup-toggle").filter({ hasText: "حركات" }).first();
  if ((await sub.getAttribute("aria-expanded")) !== "true") await sub.click();
  await page.locator(".nav-item").filter({ hasText: "النسخ الاحتياطي" }).first().click();

  // The login mock returns rows without company_id; the backup reads must be company-scoped.
  await page.route(/\/rest\/v1\/erp_(branches|permission_templates|company_member_profiles|user_types|users|company_members)\?/, route => route.fulfill({ status: 200, headers: { ...headers, "access-control-expose-headers": "content-range", "content-range": "0-0/0" }, contentType: "application/json", body: "[]" }));
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "إنشاء نسخة", exact: true }).click()]);
  await page.locator('input[type="file"]').setInputFiles(await download.path());

  await page.getByRole("button", { name: "فحص الاستعادة" }).click();
  const run = page.getByRole("button", { name: "تنفيذ الاستعادة" });
  await expect(run).toBeDisabled();
  expect(calls).toEqual([false]);
  await page.getByLabel("تأكيد الاستعادة").fill("استعادة");
  fail = true;
  await run.click();
  await expect(page.getByText(/ولم يتغير أي سجل/)).toBeVisible();
  fail = false;
  await run.click();
  await expect(page.getByText("سجلات أضيفت: 2")).toBeVisible();
  expect(calls).toEqual([false, true, true]);
});
