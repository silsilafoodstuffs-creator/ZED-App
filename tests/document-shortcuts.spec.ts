import { expect, test } from "@playwright/test";
import { loginAsAdmin } from "./helpers/auth";

test("F12 adds a line and Ctrl+Delete removes the active document line", async ({ page }) => {
  await loginAsAdmin(page);
  const sales = page.locator(".nav-main-toggle").filter({ hasText: "المبيعات" });
  if (await sales.getAttribute("aria-expanded") !== "true") await sales.click();
  const movements = page.locator(".nav-subgroup-toggle").filter({ hasText: "حركات" });
  if (await movements.getAttribute("aria-expanded") !== "true") await movements.click();
  await page.locator(".nav-item").filter({ hasText: "فواتير البيع" }).click();

  const rows = page.locator(".sales-invoice-lines tbody tr");
  await expect(rows).toHaveCount(1);
  await rows.first().locator("select").first().focus();
  await page.keyboard.press("F12");
  await expect(rows).toHaveCount(2);

  await rows.last().locator("select").first().focus();
  await page.keyboard.press("Control+Delete");
  await expect(rows).toHaveCount(1);
});

test("F1 focuses the application search from an active document", async ({ page }) => {
  await loginAsAdmin(page);
  const sales = page.locator(".nav-main-toggle").filter({ hasText: "المبيعات" });
  if (await sales.getAttribute("aria-expanded") !== "true") await sales.click();
  const movements = page.locator(".nav-subgroup-toggle").filter({ hasText: "حركات" });
  if (await movements.getAttribute("aria-expanded") !== "true") await movements.click();
  await page.locator(".nav-item").filter({ hasText: "فواتير البيع" }).click();

  await page.locator(".sales-invoice-lines tbody tr select").first().focus();
  await page.keyboard.press("F1");
  await expect(page.locator(".command-palette input")).toBeFocused();
});
