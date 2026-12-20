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
