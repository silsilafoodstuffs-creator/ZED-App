import { expect, test, type Page } from "@playwright/test";
import { loginAsAdmin } from "./helpers/auth";

async function openUsersScreen(page: Page) {
  const group = page.locator(".nav-main-toggle").filter({ hasText: "إعدادات عامة" }).first();
  if ((await group.getAttribute("aria-expanded")) !== "true") await group.click();
  const section = page.locator(".nav-group").filter({ hasText: "إعدادات عامة" }).first()
    .locator(".nav-subgroup-toggle").filter({ hasText: "بيانات أساسية" }).first();
  if ((await section.getAttribute("aria-expanded")) !== "true") await section.click();
  await page.locator(".nav-item").filter({ hasText: /^المستخدمين$/ }).first().click();
}

test("quick task toolbar exposes the ten shared actions on data screens", async ({ page }) => {
  await loginAsAdmin(page);
  await openUsersScreen(page);
  const toolbar = page.getByRole("navigation", { name: "المهام السريعة" });
  await expect(toolbar).toBeVisible();
  await expect(toolbar.locator("button")).toHaveCount(10);
  for (const label of ["إضافة", "حذف", "حفظ", "تعديل", "معاينة", "تحديث", "Excel", "PDF", "إلغاء المعاينة", "طباعة"]) {
    await expect(toolbar.getByRole("button", { name: "مهمة سريعة: " + label, exact: true })).toBeVisible();
  }
});

test("Excel quick task downloads a real XLSX workbook", async ({ page }) => {
  await loginAsAdmin(page);
  await openUsersScreen(page);
  await expect(page.locator(".main .content table").first()).toBeVisible();
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("navigation", { name: "المهام السريعة" }).getByRole("button", { name: "مهمة سريعة: Excel", exact: true }).click(),
  ]);
  expect(download.suggestedFilename()).toMatch(/\.xlsx$/i);
});

test("preview quick task reports unavailable action instead of simulating F5", async ({ page }) => {
  await loginAsAdmin(page);
  await openUsersScreen(page);
  await page.getByRole("navigation", { name: "المهام السريعة" }).getByRole("button", { name: "مهمة سريعة: معاينة", exact: true }).click();
  await expect(page.getByText("لا يوجد إجراء مطابق متاح في الشاشة الحالية.", { exact: true })).toBeVisible();
});

test("quick task toolbar is present on every non-executive screen, including informational and report screens", async ({ page }) => {
  await loginAsAdmin(page);
  const toolbar = page.getByRole("navigation", { name: "المهام السريعة" });
  await expect(toolbar).toBeVisible();
  await page.getByRole("button", { name: "الملخص التنفيذي", exact: true }).first().click();
  await expect(toolbar).toHaveCount(0);
  const aboutGroup = page.locator(".nav-group").filter({ has: page.locator(".nav-main-toggle").filter({ hasText: "عن البرنامج" }) }).first();
  await aboutGroup.locator(".nav-main-toggle").click();
  await aboutGroup.locator(".nav-subgroup-toggle").filter({ hasText: "معلومات البرنامج" }).click();
  await aboutGroup.locator(".nav-item").filter({ hasText: /^عن البرنامج$/ }).click();
  await expect(toolbar).toBeVisible();
  const settingsGroup = page.locator(".nav-group").filter({ has: page.locator(".nav-main-toggle").filter({ hasText: "إعدادات عامة" }) }).first();
  await settingsGroup.locator(".nav-main-toggle").click();
  await settingsGroup.locator(".nav-subgroup-toggle").filter({ hasText: "بيانات أساسية" }).click();
  await settingsGroup.locator(".nav-item").filter({ hasText: /^بيانات البرنامج$/ }).click();
  await expect(toolbar).toBeVisible();
  await settingsGroup.locator(".nav-subgroup-toggle").filter({ hasText: "تقارير" }).click();
  await settingsGroup.locator(".nav-item").filter({ hasText: /^تقرير بيانات الشركة$/ }).click();
  await expect(toolbar).toBeVisible();
});

test("quick add delegates to the currently open workspace form", async ({ page }) => {
  await loginAsAdmin(page);
  await openUsersScreen(page);
  const toolbar = page.getByRole("navigation", { name: "المهام السريعة" });
  await toolbar.getByRole("button", { name: "مهمة سريعة: إضافة", exact: true }).click();
  await expect(page.getByRole("heading", { name: "إضافة سجل مستخدم", exact: true })).toBeVisible();
});
