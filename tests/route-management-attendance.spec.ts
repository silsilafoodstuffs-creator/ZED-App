import { expect, test } from "@playwright/test";
import { loginAsAdmin } from "./helpers/auth";

test("application management opens the user and permission center", async ({ page }) => {
  await loginAsAdmin(page);
  const mainGroup = page.locator(".nav-main-toggle").filter({ hasText: "إعدادات عامة" });
  if (await mainGroup.getAttribute("aria-expanded") !== "true") await mainGroup.click();
  const movementSection = page.locator(".nav-subgroup-toggle").filter({ hasText: "حركات" }).first();
  if (await movementSection.getAttribute("aria-expanded") !== "true") await movementSection.click();
  await page.locator(".nav-item").filter({ hasText: "إدارة التطبيقات" }).click();
  await expect(page.getByRole("heading", { name: "إدارة التطبيقات والصلاحيات", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: /أنواع المستخدمين/ })).toBeVisible();
});

test("attendance opens its configured workspace instead of a missing-definition message", async ({ page }) => {
  await loginAsAdmin(page);
  const mainGroup = page.locator(".nav-main-toggle").filter({ hasText: "الموارد البشرية" });
  if (await mainGroup.getAttribute("aria-expanded") !== "true") await mainGroup.click();
  const movementSection = page.locator(".nav-subgroup-toggle").filter({ hasText: "حركات" }).first();
  if (await movementSection.getAttribute("aria-expanded") !== "true") await movementSection.click();
  await page.locator(".nav-item").filter({ hasText: "الحضور والانصراف" }).click();
  await expect(page.getByText("هذه الشاشة غير متاحة حاليًا. يرجى مراجعة مسؤول البرنامج.", { exact: true })).toBeHidden();
});
