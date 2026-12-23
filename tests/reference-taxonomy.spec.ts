import { expect, test } from "@playwright/test";
import { loginAsAdmin } from "./helpers/auth";

test("reference taxonomy is browsable and remains separate from company data", async ({ page }) => {
  const restMutations: string[] = [];
  page.on("request", request => {
    if (request.url().includes("/rest/v1/") && request.method() !== "GET") {
      restMutations.push(`${request.method()} ${request.url()}`);
    }
  });

  await loginAsAdmin(page);

  const settingsGroup = page.locator(".nav-group").filter({
    has: page.locator(".nav-main-toggle").filter({ hasText: "المخازن" })
  });
  const settingsMenu = settingsGroup.locator(".nav-main-toggle");
  if (await settingsMenu.getAttribute("aria-expanded") !== "true") await settingsMenu.click();
  const basicData = settingsGroup.locator(".nav-subgroup-toggle").filter({ hasText: "بيانات أساسية" });
  if (await basicData.getAttribute("aria-expanded") !== "true") await basicData.click();
  await settingsGroup.locator(".nav-item").filter({ hasText: /^فئات الأصناف$/ }).click();

  await page.getByRole("button", { name: "الدليل المرجعي الهرمي" }).click();
  await expect(page.getByRole("heading", { name: "الدليل المرجعي للأنشطة والفئات" })).toBeVisible();
  await expect(page.getByRole("combobox", { name: "النشاط المرجعي" }).locator("option")).toHaveCount(20);
  await expect(page.getByText("بيانات مرجعية فقط — لا تُحفظ في قاعدة المنشأة")).toBeVisible();

  await page.getByLabel("البحث في الفئات المرجعية").fill("تونة بالزيت");
  await expect(page.getByText("تونة بالزيت", { exact: true })).toBeVisible();
  await expect(page.getByText("التونة", { exact: true })).toBeVisible();
  await expect(page.getByText("التونة والأسماك المعلبة", { exact: true })).toBeVisible();
  await page.getByText(/نماذج أصناف عامة مرتبطة بالفئات الظاهرة/).click();
  await expect(page.getByText("تونة معلبة بالزيت", { exact: true })).toBeVisible();
  expect(restMutations).toEqual([]);

  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.getByRole("heading", { name: "الدليل المرجعي للأنشطة والفئات" })).toBeVisible();
  await expect(page.getByRole("button", { name: "العودة لفئات المنشأة" })).toBeVisible();
  await page.getByRole("button", { name: "استخدام نموذج الصنف تونة معلبة بالزيت" }).click();
  await expect(page.getByRole("heading", { name: "المخازن والأصناف" })).toBeVisible();
  await expect(page.getByLabel("اسم الصنف *")).toHaveValue("تونة معلبة بالزيت");
  await expect(page.getByLabel("الفئة الثانوية *")).toHaveValue("");
  await expect(page.getByLabel("الوحدة الأساسية *")).toHaveValue("");
  await expect(page.getByLabel("سعر الشراء")).toHaveValue("");
  await expect(page.getByLabel("سعر البيع")).toHaveValue("");
  await expect(page.getByText(/المسار المقترح: المواد الغذائية والمشروبات \/ التونة والأسماك المعلبة \/ التونة \/ تونة بالزيت/)).toBeVisible();
  expect(restMutations).toEqual([]);
});
