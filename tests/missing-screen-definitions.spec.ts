import { expect, test } from "@playwright/test";
import { loginAsAdmin } from "./helpers/auth";

test("application management opens the user-type administration workspace", async ({ page }) => {
  await loginAsAdmin(page);
  await page.locator(".nav-item").filter({ hasText: "إدارة التطبيقات" }).click();
  await expect(page.getByRole("heading", { name: "إدارة التطبيقات والصلاحيات", exact: true })).toBeVisible();
});

test("attendance screen does not resolve to an undefined workspace definition", async ({ page }) => {
  await loginAsAdmin(page);
  await page.locator(".nav-item").filter({ hasText: "الحضور والانصراف" }).click();
  await expect(page.getByText("هذه الشاشة غير متاحة حاليًا. يرجى مراجعة مسؤول البرنامج.", { exact: true })).toBeHidden();
});
