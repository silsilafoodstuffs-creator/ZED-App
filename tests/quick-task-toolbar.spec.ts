import { expect, test } from "@playwright/test";
import { loginAsAdmin } from "./helpers/auth";

test("quick task toolbar exposes the ten shared actions on data screens", async ({ page }) => {
  await loginAsAdmin(page);
  await page.locator(".nav-item").filter({ hasText: "المستخدمين" }).click();
  const toolbar = page.getByRole("navigation", { name: "المهام السريعة" });
  await expect(toolbar).toBeVisible();
  await expect(toolbar.locator("button")).toHaveCount(10);
  for (const label of ["إضافة", "حذف", "حفظ", "تعديل", "معاينة", "تحديث", "Excel", "PDF", "إلغاء المعاينة", "طباعة"]) {
    await expect(toolbar.getByRole("button", { name: "مهمة سريعة: " + label, exact: true })).toBeVisible();
  }
});

test("Excel quick task downloads a real XLSX workbook", async ({ page }) => {
  await loginAsAdmin(page);
  await page.locator(".nav-item").filter({ hasText: "المستخدمين" }).click();
  await expect(page.locator(".main .content table").first()).toBeVisible();
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("navigation", { name: "المهام السريعة" }).getByRole("button", { name: "مهمة سريعة: Excel", exact: true }).click(),
  ]);
  expect(download.suggestedFilename()).toMatch(/\.xlsx$/i);
});

test("preview quick task reports unavailable action instead of simulating F5", async ({ page }) => {
  await loginAsAdmin(page);
  await page.locator(".nav-item").filter({ hasText: "المستخدمين" }).click();
  await page.getByRole("navigation", { name: "المهام السريعة" }).getByRole("button", { name: "مهمة سريعة: معاينة", exact: true }).click();
  await expect(page.getByText("لا يوجد إجراء مطابق متاح في الشاشة الحالية.", { exact: true })).toBeVisible();
});
