import { attemptNonAdminLogin, loginAsAdmin } from "./helpers/auth";
import { test, expect } from "@playwright/test";

test("login requires credentials and has no preview bypass", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "تسجيل الدخول" })).toBeVisible();
  await expect(page.locator('.login-form input[type="email"]')).toBeVisible();
  await expect(page.locator('.login-form input[type="password"]')).toBeVisible();
  await expect(page.getByLabel("نوع النشاط")).toBeVisible();
  await expect(page.getByLabel("نوع المستخدم")).toBeVisible();
  await expect(page.getByLabel("نوع المستخدم")).toContainText("مورد");
  const activityBounds = await page.getByLabel("نوع النشاط").boundingBox();
  const typeBounds = await page.getByLabel("نوع المستخدم").boundingBox();
  expect(activityBounds).not.toBeNull();
  expect(typeBounds).not.toBeNull();
  expect(Math.abs(activityBounds!.y - typeBounds!.y)).toBeLessThan(3);
  expect(Math.abs(activityBounds!.width - typeBounds!.width)).toBeLessThan(8);
  await expect(page.getByRole("button", { name: "تسجيل مستخدم جديد" })).toBeVisible();
  await expect(page.getByRole("button", { name: "تسجيل حساب نشاط" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /دخول المعاينة/ })).toHaveCount(0);
  await expect(page.getByText(/استكشاف التصميم أولاً|معاينة محلية فقط/)).toHaveCount(0);
});



test("registration is unified and offers new-activity or existing-activity approval paths", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: "تسجيل مستخدم جديد" }).click();
  await expect(page.getByRole("heading", { name: "تسجيل مستخدم جديد" })).toBeVisible();
  await expect(page.getByRole("button", { name: "مستخدم ضمن نشاط قائم" })).toBeVisible();
  await expect(page.getByRole("button", { name: "تسجيل نشاط جديد" })).toBeVisible();
  await expect(page.getByLabel("النشاط الأساسي")).toBeVisible();
  await page.getByRole("button", { name: "تسجيل نشاط جديد" }).click();
  await expect(page.getByLabel("اسم النشاط الجديد")).toBeVisible();
  await expect(page.getByLabel("اسم صاحب النشاط")).toBeVisible();
  await expect(page.getByRole("button", { name: "إرسال طلب التسجيل" })).toBeVisible();
});

test("remember me stores the login identity and selectors without storing the password", async ({ page }) => {
  await loginAsAdmin(page);
  await page.getByRole("button", { name: "خروج من البرنامج" }).click();
  await page.getByRole("button", { name: "نعم، خروج" }).click();
  await expect(page.getByRole("heading", { name: "تسجيل الدخول" })).toBeVisible();
  await page.getByLabel("نوع النشاط").selectOption("Act01");
  await page.getByLabel("نوع المستخدم").selectOption("مورد");
  await page.getByLabel("تذكرني").check();
  await page.locator('.login-form input[type="email"]').fill("attymanatty@gmail.com");
  await page.locator('.login-form input[type="password"]').fill("Test-Password-123!");
  await page.getByRole("button", { name: "تسجيل الدخول" }).click();
  await expect(page.locator(".topbar")).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem("zed-login-email"))).toBe("attymanatty@gmail.com");
  expect(await page.evaluate(() => localStorage.getItem("zed-login-activity"))).toBe("Act01");
  expect(await page.evaluate(() => localStorage.getItem("zed-login-account-type"))).toBe("مورد");
  expect(await page.evaluate(() => localStorage.getItem("zed-login-password"))).toBeNull();
  await page.getByRole("button", { name: "خروج من البرنامج" }).click();
  await page.getByRole("button", { name: "نعم، خروج" }).click();
  await page.reload();
  await expect(page.locator('.login-form input[type="email"]')).toHaveValue("attymanatty@gmail.com");
  await expect(page.getByLabel("نوع النشاط")).toHaveValue("Act01");
  await expect(page.getByLabel("نوع المستخدم")).toHaveValue("مورد");
});

test("non-admin login rejects a user type that differs from the ERP record", async ({ page }) => {
  await attemptNonAdminLogin(page, "Act01", "عميل");
  await expect(page.locator(".login-message")).toContainText("نوع المستخدم المختار لا يطابق نوع حسابك المسجل");
  await expect(page.locator(".topbar")).toHaveCount(0);
});

test("non-admin login rejects an activity that differs from the ERP primary activity", async ({ page }) => {
  await attemptNonAdminLogin(page, "Act02", "مورد");
  await expect(page.locator(".login-message")).toContainText("النشاط المختار لا يطابق النشاط الأساسي المسجل");
  await expect(page.locator(".topbar")).toHaveCount(0);
});

test("confirmed primary admin email enters as admin regardless of login selectors", async ({ page }) => {
  const pageErrors: string[] = [];
  page.on("pageerror", error => pageErrors.push(error.message));
  await page.goto("/");
  await expect(page.getByLabel("نوع النشاط")).toBeVisible();
  await expect(page.getByLabel("نوع المستخدم")).toBeVisible();
  // The primary administrator may enter regardless of the selected values.
  await loginAsAdmin(page);
  await expect(page.locator(".topbar").getByText("ادمن", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "الملخص التنفيذي" }).first()).toBeVisible();
  await expect(page.getByText(/معاينة محلية فقط|وضع المعاينة/)).toHaveCount(0);
  expect(await page.evaluate(() => sessionStorage.getItem("zed-is-platform-admin"))).toBe("true");
  expect(pageErrors).toEqual([]);
});

test("full transparent ZED logo is visible on desktop and mobile login", async ({ page }) => {
  await page.goto("/");
  const desktopLogo = page.locator(".login-brand-art img");
  await expect(desktopLogo).toBeVisible();
  expect(await desktopLogo.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(100);
  await page.setViewportSize({ width: 390, height: 844 });
  const mobileLogo = page.locator(".login-mobile-full-logo");
  await expect(mobileLogo).toBeVisible();
  expect(await mobileLogo.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBeGreaterThan(100);
});

test("main menus are grouped into basic data, movements and reports", async ({ page }) => {
  await loginAsAdmin(page);
  await page.locator(".nav-main-toggle").filter({ hasText: "المبيعات" }).click();
  await expect(page.getByRole("button", { name: "بيانات أساسية" })).toBeVisible();
  await expect(page.getByRole("button", { name: "حركات" })).toBeVisible();
  await expect(page.getByRole("button", { name: "تقارير", exact: true })).toBeVisible();
});

test("sidebar collapse and mobile navigation work in an authenticated session", async ({ page }) => {
  await loginAsAdmin(page);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.locator(".collapse").click();
  await expect(page.locator(".sidebar")).toHaveClass(/collapsed/);
  await expect(page.locator(".collapse")).toHaveAttribute("aria-label", "إظهار القوائم");
  await page.locator(".collapse").click();
  await expect(page.locator(".sidebar")).not.toHaveClass(/collapsed/);

  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByRole("button", { name: "فتح القوائم" }).click();
  await expect(page.locator(".sidebar")).toHaveClass(/mobile-open/);
  await page.locator(".collapse").click();
  await expect(page.locator(".sidebar")).not.toHaveClass(/mobile-open/);
  const dimensions = await page.evaluate(() => ({
    viewport: document.documentElement.clientWidth,
    content: document.documentElement.scrollWidth
  }));
  expect(dimensions.content).toBeLessThanOrEqual(dimensions.viewport + 2);
});

test("sign out returns to the real login screen", async ({ page }) => {
  await loginAsAdmin(page);
  await page.getByRole("button", { name: "خروج من البرنامج" }).click();
  await expect(page.getByRole("dialog", { name: "هل ترغب في تسجيل الخروج من البرنامج؟" })).toBeVisible();
  await page.getByRole("button", { name: "نعم، خروج" }).click();
  await expect(page.getByRole("heading", { name: "تسجيل الدخول" })).toBeVisible();
  await expect(page.getByRole("button", { name: /دخول المعاينة/ })).toHaveCount(0);
});

test("visible navigation items do not route to pending placeholders", async ({ page }) => {
  await loginAsAdmin(page);
  const pageErrors: string[] = [];
  page.on("pageerror", error => pageErrors.push(error.message));
  const mainMenus = page.locator(".nav-main-toggle");
  for (let i = 0; i < await mainMenus.count(); i++) {
    const menu = mainMenus.nth(i);
    if (await menu.getAttribute("aria-expanded") !== "true") await menu.click();
    const subgroups = page.locator(".nav-subgroup-toggle");
    for (let j = 0; j < await subgroups.count(); j++) {
      const subgroup = subgroups.nth(j);
      if (await subgroup.getAttribute("aria-expanded") !== "true") await subgroup.click();
      const items = page.locator(".nav-item");
      for (let k = 0; k < await items.count(); k++) {
        const item = items.nth(k);
        const name = (await item.innerText()).trim();
        if (!name) continue;
        await item.click();
        await expect(page.locator(".workspace")).toBeVisible();
        await expect(page.locator(".pending-workspace")).toHaveCount(0);
      }
    }
  }
  expect(pageErrors).toEqual([]);
});
