import { expect, test } from "@playwright/test";
import { loginAsAdmin } from "./helpers/auth";

test("application management opens the user and permission center", async ({ page }) => {
  await loginAsAdmin(page);
  await page.locator(".nav-entry").filter({ hasText: "إدارة التطبيقات" }).click();
  await expect(page.getByRole("heading", { name: "إدارة التطبيقات والصلاحيات", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: /أنواع المستخدمين/ })).toBeVisible();
});

test("attendance opens its configured workspace instead of a missing-definition message", async ({ page }) => {
  await loginAsAdmin(page);
  await page.locator(".nav-entry").filter({ hasText: "الحضور والانصراف" }).click();
  await expect(page.getByText("هذه الشاشة غير متاحة حاليًا. يرجى مراجعة مسؤول البرنامج.", { exact: true })).toBeHidden();
});
