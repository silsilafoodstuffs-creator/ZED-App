import { loginAsAdmin } from "./helpers/auth";
import { test, expect } from "@playwright/test";

test("users workspace displays the requested tab order and user management controls", async ({ page }) => {
  const pageErrors: string[] = [];
  page.on("pageerror", error => pageErrors.push(error.message));

  await page.goto("/");
  await loginAsAdmin(page);
  const settings = page.locator(".nav-main-toggle").filter({ hasText: "إعدادات عامة" });
  if (await settings.getAttribute("aria-expanded") !== "true") await settings.click();
  const basic = page.locator(".nav-subgroup-toggle").filter({ hasText: "بيانات أساسية" });
  if (await basic.getAttribute("aria-expanded") !== "true") await basic.click();
  await page.locator(".nav-item").filter({ hasText: "المستخدمين" }).click();

  await expect(page.getByRole("heading", { name: "المستخدمين والصلاحيات", exact: true })).toBeVisible();
  const tabLabels = await page.locator(".users-tabs button").evaluateAll(buttons => buttons.map(button => Array.from(button.childNodes).filter(node => node.nodeType === Node.TEXT_NODE).map(node => node.textContent || "").join("").replace(/\s+/g, " ").trim()));
  expect(tabLabels).toEqual([
    "أنواع المستخدمين",
    "المستخدمين",
    "تصنيفات المستخدمين",
    "قوالب صلاحيات المستخدمين",
    "صلاحيات المستخدمين"
  ]);
  await expect(page.locator(".users-list-panel h3")).toHaveText("المستخدمين");
  await expect(page.locator(".users-data-grid tbody tr")).toHaveCount(3);
  await expect(page.locator(".users-data-grid tbody")).toContainText("حساب خارجي");
  await expect(page.locator(".users-data-grid tbody")).toContainText("مالك المنشأة");
  await expect(page.getByPlaceholder("ابحث بالكود أو الاسم أو النوع أو الموظف...")).toBeVisible();
  await expect(page.getByRole("button", { name: "تحديث", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Excel / CSV", exact: true })).toBeVisible();
  expect(pageErrors).toEqual([]);
});
