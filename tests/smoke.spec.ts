import { test, expect } from "@playwright/test";

test("login and preview entry work without production credentials", async ({ page }) => {
  const pageErrors: string[] = [];
  page.on("pageerror", error => pageErrors.push(error.message));

  await page.goto("/");
  await expect(page.getByRole("heading", { name: "تسجيل الدخول" })).toBeVisible();
  await expect(page.getByAltText("شعار زد").first()).toBeVisible();

  await page.getByRole("button", { name: /دخول المعاينة/ }).click();
  await expect(page.locator(".topbar").getByText("وضع المعاينة", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "الملخص التنفيذي" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "عن البرنامج" })).toHaveCount(1);
  await expect.poll(() => page.locator("html").evaluate(el => getComputedStyle(el).getPropertyValue("--zed-table-header-bg").trim().toLowerCase())).toBe("#3e007d");
  await expect.poll(() => page.locator("html").evaluate(el => getComputedStyle(el).getPropertyValue("--zed-table-header-color").trim().toLowerCase())).toBe("#ffffff");

  expect(pageErrors).toEqual([]);
});

test("main menus are grouped into basic data, movements and reports", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: /دخول المعاينة/ }).click();

  await page.getByRole("button", { name: "المبيعات" }).click();
  await expect(page.getByRole("button", { name: "بيانات أساسية" })).toBeVisible();
  await expect(page.getByRole("button", { name: "حركات" })).toBeVisible();
  await expect(page.getByRole("button", { name: "تقارير", exact: true })).toBeVisible();

  await page.locator(".nav-main-toggle").filter({ hasText: "عن البرنامج" }).click();
  await page.locator(".nav-subgroup-toggle").filter({ hasText: "معلومات البرنامج" }).click();
  await page.locator(".nav-item").filter({ hasText: "عن البرنامج" }).click();
  await expect(page.getByRole("heading", { name: "منظومة إدارة الأعمال المتكاملة" })).toBeVisible();

  await page.evaluate(() => { sessionStorage.setItem("zed-member-role", "admin"); sessionStorage.setItem("zed-active-screen", "الملخص التنفيذي"); });
  await page.reload();
  await expect(page.getByRole("button", { name: "الملخص التنفيذي" })).toBeVisible();
  await page.getByRole("button", { name: "تقارير", exact: true }).click();
  await page.locator(".nav-item").filter({ hasText: "الملخص التنفيذي" }).click();
  await expect(page.locator(".welcome-row h1")).toContainText("صباح الخير");
});

test("sidebar collapse toggle stays available and exit dialog supports all choices", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: /دخول المعاينة/ }).click();

  await page.setViewportSize({ width: 1280, height: 900 });
  await page.locator(".collapse").click();
  await expect(page.locator(".sidebar")).toHaveClass(/collapsed/);
  await expect(page.locator(".collapse")).toHaveAttribute("aria-label", "إظهار القوائم");
  await page.locator(".collapse").click();
  await expect(page.locator(".sidebar")).not.toHaveClass(/collapsed/);
  await expect(page.locator(".collapse")).toHaveAttribute("aria-label", "إخفاء القوائم");

  await page.getByRole("button", { name: "خروج من البرنامج" }).click();
  await expect(page.getByRole("dialog", { name: "تأكيد الخروج من البرنامج" })).toBeVisible();
  await page.getByRole("button", { name: "لا", exact: true }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);

  await page.getByRole("button", { name: "خروج من البرنامج" }).click();
  await page.getByRole("button", { name: "إلغاء الأمر" }).click();
  await expect(page.locator(".topbar").getByText("وضع المعاينة", { exact: true })).toBeVisible();

  await page.getByRole("button", { name: "خروج من البرنامج" }).click();
  await page.getByRole("button", { name: "نعم، خروج" }).click();
  await expect(page.getByRole("heading", { name: "تسجيل الدخول" })).toBeVisible();
});

test("collapsed main navigation shows distinct menu icons with accessible names", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: /دخول المعاينة/ }).click();
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.locator(".collapse").click();
  await expect(page.locator(".sidebar")).toHaveClass(/collapsed/);
  const mainMenus = page.locator(".nav-main-toggle");
  await expect(mainMenus).toHaveCount(12);
  const firstMenu = mainMenus.first();
  await expect(firstMenu.locator("svg").first()).toBeVisible();
  await expect(firstMenu.locator("span")).toBeHidden();
  await expect(firstMenu).toHaveAttribute("title", "إعدادات عامة");
  await firstMenu.click();
  await expect(page.locator(".sidebar")).not.toHaveClass(/collapsed/);
  await expect(page.locator(".nav-main-content")).toBeVisible();
});

test("mobile preview does not create page-level horizontal overflow", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/");
  await page.getByRole("button", { name: /دخول المعاينة/ }).click();
  await page.getByRole("button", { name: "فتح القوائم" }).click();
  await expect(page.locator(".sidebar")).toHaveClass(/mobile-open/);
  await expect(page.locator(".nav-main-toggle").first()).toBeVisible();
  await expect(page.locator(".nav-main-toggle").first()).toBeVisible();
  await expect(page.locator(".nav-item").first()).toBeVisible();
  await page.locator(".collapse").click();
  await expect(page.locator(".sidebar")).not.toHaveClass(/mobile-open/);

  const dimensions = await page.evaluate(() => ({
    viewport: document.documentElement.clientWidth,
    content: document.documentElement.scrollWidth
  }));
  expect(dimensions.content).toBeLessThanOrEqual(dimensions.viewport + 2);
});

test("foundation and program settings screens open from general settings", async ({ page }) => {
  const pageErrors: string[] = [];
  page.on("pageerror", error => pageErrors.push(error.message));

  await page.goto("/");
  await page.getByRole("button", { name: /دخول المعاينة/ }).click();

  for (const title of [
    "بيانات البرنامج",
    "سياسات البرنامج",
    "زد ستوديو",
    "شاشات الاستوديو المنشورة",
    "بيانات الشركة",
    "فروع الشركة",
    "الأنشطة",
    "فئات الأنشطة",
    "مجموعات البراندات",
    "البراندات"
  ]) {
    await page.locator(".nav-item").getByText(title, { exact: true }).first().click();
    await expect(page.getByRole("heading", { name: title, exact: true }).first()).toBeVisible();
    if (title === "بيانات البرنامج") {
      await expect(page.locator(".live-business-error")).toContainText("سجّل الدخول إلى مساحة عمل الشركة");
      await expect(page.locator(".program-profile")).toHaveCount(0);
    }
    if (title === "زد ستوديو") {
      await expect(page.getByText(/لا تملك صلاحية الوصول إلى زد ستوديو/)).toBeVisible();
    }
    if (title === "شاشات الاستوديو المنشورة") {
      await expect(page.getByText(/سجّل الدخول إلى المنشأة لعرض التصميمات المنشورة/)).toBeVisible();
    }
    if (title === "سياسات البرنامج") {
      await expect(page.getByRole("navigation", { name: "تصنيفات سياسات البرنامج" })).toBeVisible();
      await expect(page.getByRole("button", { name: /تكويدية/ })).toBeVisible();
      await expect(page.getByRole("button", { name: /الهوية البصرية/ })).toBeVisible();
      await expect(page.getByPlaceholder("ابحث باسم السياسة أو الكود أو القيمة")).toBeVisible();
      await expect(page.getByRole("button", { name: /إضافة سياسة/ })).toBeVisible();
      await expect(page.getByRole("button", { name: "تحديث", exact: true })).toBeVisible();
    }
  }

  expect(pageErrors).toEqual([]);
});


test("warehouse management opens the live Supabase workspace", async ({ page }) => {
  const pageErrors: string[] = [];
  page.on("pageerror", error => pageErrors.push(error.message));
  await page.goto("/");
  await page.getByRole("button", { name: /دخول المعاينة/ }).click();
  await page.locator(".nav-main-toggle").filter({ hasText: "المخازن" }).click();
  await page.locator(".nav-subgroup-toggle").filter({ hasText: "بيانات أساسية" }).click();
  await page.locator(".nav-item").filter({ hasText: "إدارة المخازن" }).click();
  await expect(page.getByRole("heading", { name: "إدارة المخازن", exact: true })).toBeVisible();
  await expect(page.getByText(/تعريف المخازن وربط كل مخزن بفرعه/)).toBeVisible();
  await expect(page.getByRole("button", { name: "تحديث", exact: true })).toBeVisible();
  expect(pageErrors).toEqual([]);
});



test("item catalog opens the live Supabase workspace", async ({ page }) => {
  const pageErrors: string[] = [];
  page.on("pageerror", error => pageErrors.push(error.message));
  await page.goto("/");
  await page.getByRole("button", { name: /دخول المعاينة/ }).click();
  await page.locator(".nav-main-toggle").filter({ hasText: "المخازن" }).click();
  await page.locator(".nav-subgroup-toggle").filter({ hasText: "بيانات أساسية" }).click();
  await page.locator(".nav-item").filter({ hasText: "المخازن والأصناف" }).click();
  await expect(page.getByRole("heading", { name: "المخازن والأصناف", exact: true })).toBeVisible();
  await expect(page.getByText(/دليل الأصناف · بيانات المنشأة المباشرة/)).toBeVisible();
  await expect(page.getByRole("button", { name: "تحديث", exact: true })).toBeVisible();
  await expect(page.getByText(/سجّل الدخول إلى المنشأة لعرض سجل الأصناف الفعلي/)).toBeVisible();
  await page.getByRole("button", { name: /إضافة صنف/ }).click();
  await expect(page.getByRole("heading", { name: "إضافة صنف جديد" })).toBeVisible();
  await expect(page.getByLabel("اسم الصنف *")).toBeVisible();
  await expect(page.getByLabel("الفئة الثانوية *")).toBeVisible();
  await expect(page.getByRole("button", { name: /حفظ الصنف وتوليد الكود/ })).toBeVisible();
  expect(pageErrors).toEqual([]);
});


test("chart of accounts is connected to the live Supabase ledger", async ({ page }) => {
  const pageErrors: string[] = [];
  page.on("pageerror", error => pageErrors.push(error.message));
  await page.goto("/");
  await page.getByRole("button", { name: /دخول المعاينة/ }).click();
  await page.locator(".nav-main-toggle").filter({ hasText: "الإدارة المالية" }).click();
  await page.locator(".nav-subgroup-toggle").filter({ hasText: "بيانات أساسية" }).click();
  await page.locator(".nav-item").filter({ hasText: "دليل الحسابات" }).click();
  await expect(page.getByRole("heading", { name: "دليل الحسابات", exact: true })).toBeVisible();
  await expect(page.getByText(/erp_accounts وerp_account_tree_metrics/)).toBeVisible();
  await expect(page.getByRole("button", { name: "تحديث", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: /إضافة حساب/ })).toBeDisabled();
  await expect(page.getByText(/سجّل الدخول إلى المنشأة لعرض دليل الحسابات الحقيقي/)).toBeVisible();
  expect(pageErrors).toEqual([]);
});


test("journal workspace separates draft saving from posting", async ({ page }) => {
  const pageErrors: string[] = [];
  page.on("pageerror", error => pageErrors.push(error.message));
  await page.goto("/");
  await page.getByRole("button", { name: /دخول المعاينة/ }).click();
  await page.locator(".nav-main-toggle").filter({ hasText: "الإدارة المالية" }).click();
  await page.locator(".nav-subgroup-toggle").filter({ hasText: "حركات" }).click();
  await page.locator(".nav-item").filter({ hasText: "قيود اليومية" }).click();
  await expect(page.getByRole("heading", { name: "قيود اليومية", exact: true })).toBeVisible();
  await expect(page.getByText("يلزم تسجيل الدخول لعرض قيود المنشأة")).toBeVisible();
  await expect(page.getByText("ميزان المراجعة", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "قيد جديد", exact: true })).toBeDisabled();
  await expect(page.locator(".operation-feedback.warning")).toContainText("سجّل الدخول إلى المنشأة لعرض دفتر القيود الفعلي");
  expect(pageErrors).toEqual([]);
});


test("treasury screen supports centrally coded inter-cashbox transfers", async ({ page }) => {
  const pageErrors: string[] = [];
  page.on("pageerror", error => pageErrors.push(error.message));
  await page.goto("/");
  await page.getByRole("button", { name: /دخول المعاينة/ }).click();
  await page.locator(".nav-main-toggle").filter({ hasText: "الإدارة المالية" }).click();
  await page.locator(".nav-subgroup-toggle").filter({ hasText: "حركات" }).click();
  await page.locator(".nav-item").filter({ hasText: "سندات القبض والصرف" }).click();
  await expect(page.getByRole("heading", { name: "سندات القبض والصرف", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "تحويل", exact: true }).click();
  await expect(page.getByText("خزينة الاستلام", { exact: true })).toBeVisible();
  await expect(page.getByText("مرجع المستند (اختياري)", { exact: true })).toBeVisible();
  await expect(page.getByText(/سجّل الدخول بحساب منشأة لاستخدام الخزينة الفعلية/)).toBeVisible();
  expect(pageErrors).toEqual([]);
});


test("cashbox administration is connected to live company data", async ({ page }) => {
  const pageErrors: string[] = [];
  page.on("pageerror", error => pageErrors.push(error.message));
  await page.goto("/");
  await page.getByRole("button", { name: /دخول المعاينة/ }).click();
  await page.locator(".nav-main-toggle").filter({ hasText: "الإدارة المالية" }).click();
  await page.locator(".nav-subgroup-toggle").filter({ hasText: "بيانات أساسية" }).click();
  await page.locator(".nav-item").filter({ hasText: "الخزينة والبنوك" }).click();
  await expect(page.getByRole("heading", { name: "إدارة الخزائن والبنوك", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "إضافة خزينة", exact: true })).toBeDisabled();
  await expect(page.locator(".cashboxes-message")).toContainText("سجّل الدخول إلى المنشأة لعرض خزائنها الفعلية");
  expect(pageErrors).toEqual([]);
});


test("unsaved edits defer sidebar navigation until the drawer is closed", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: /دخول المعاينة/ }).click();
  await page.evaluate(() => { sessionStorage.setItem("zed-member-role", "admin"); sessionStorage.setItem("zed-active-screen", "الملخص التنفيذي"); });
  await page.reload();
  await expect(page.getByRole("heading", { name: "مؤشرات الأداء الرئيسية" })).toBeVisible();

  await page.evaluate(() => {
    (window as any).__editCloseRequested = false;
    window.addEventListener("zed:edit-request-close", () => {
      (window as any).__editCloseRequested = true;
    }, { once: true });
    window.dispatchEvent(new CustomEvent("zed:edit-state", { detail: { dirty: true } }));
  });
  await page.waitForTimeout(50);
  await page.locator(".nav-item").getByText("سياسات البرنامج", { exact: true }).first().click();
  await expect.poll(() => page.evaluate(() => (window as any).__editCloseRequested)).toBe(true);
  await expect(page.getByRole("heading", { name: "مؤشرات الأداء الرئيسية" })).toBeVisible();

  await page.evaluate(() => window.dispatchEvent(new Event("zed:edit-navigation-cancel")));
  await expect(page.getByRole("heading", { name: "مؤشرات الأداء الرئيسية" })).toBeVisible();

  await page.evaluate(() => {
    (window as any).__editCloseRequested = false;
    window.addEventListener("zed:edit-request-close", () => {
      (window as any).__editCloseRequested = true;
    }, { once: true });
  });
  await page.locator(".nav-item").getByText("سياسات البرنامج", { exact: true }).first().click();
  await expect.poll(() => page.evaluate(() => (window as any).__editCloseRequested)).toBe(true);
  await page.evaluate(() => window.dispatchEvent(new Event("zed:edit-closed")));
  await expect(page.getByRole("heading", { name: "سياسات البرنامج", exact: true })).toBeVisible();
});


test("inventory balances use the live stock ledger rather than local demo storage", async ({ page }) => {
  const pageErrors: string[] = [];
  page.on("pageerror", error => pageErrors.push(error.message));
  await page.goto("/");
  await page.getByRole("button", { name: /دخول المعاينة/ }).click();
  await page.locator(".nav-main-toggle").filter({ hasText: "المخازن" }).click();
  await page.locator(".nav-subgroup-toggle").filter({ hasText: "بيانات أساسية" }).click();
  await page.locator(".nav-item").filter({ hasText: "أرصدة المخزون" }).click();
  await expect(page.getByRole("heading", { name: "أرصدة المخزون", exact: true })).toBeVisible();
  await expect(page.getByText(/الأرصدة والتكلفة والحركات تُقرأ مباشرة من دفتر الحركات المعتمد/)).toBeVisible();
  await expect(page.getByText(/سجّل الدخول إلى المنشأة لعرض أرصدة المخزون الفعلية/)).toBeVisible();
  expect(pageErrors).toEqual([]);
});


test("unmigrated ERP screens never show seeded sample records", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: /دخول المعاينة/ }).click();
  await page.locator(".nav-main-toggle").filter({ hasText: "المخازن" }).click();
  await page.locator(".nav-subgroup-toggle").filter({ hasText: "حركات" }).click();
  await page.locator(".nav-item").filter({ hasText: "طاقة السيارات" }).click();
  await expect(page.getByRole("heading", { name: "أسطول السيارات وطاقة النقل", exact: true })).toBeVisible();
  await expect(page.getByText("يجب تسجيل الدخول إلى المنشأة لفتح هذه الوحدة.", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "إضافة سجل" })).toHaveCount(0);
  await expect(page.getByText("مؤسسة النور التجارية", { exact: true })).toHaveCount(0);
});


test("warehouse transfers and stocktakes open live inventory workflows", async ({ page }) => {
  const pageErrors: string[] = [];
  page.on("pageerror", error => pageErrors.push(error.message));
  await page.goto("/");
  await page.getByRole("button", { name: /دخول المعاينة/ }).click();
  await page.locator(".nav-main-toggle").filter({ hasText: "المخازن" }).click();
  await page.locator(".nav-subgroup-toggle").filter({ hasText: "حركات" }).click();
  await page.locator(".nav-item").filter({ hasText: "التحويلات المخزنية" }).click();
  await expect(page.getByRole("heading", { name: "التحويلات المخزنية", exact: true })).toBeVisible();
  await expect(page.getByText(/سجّل الدخول إلى المنشأة لعرض أرصدة المخزون الفعلية/)).toBeVisible();

  await page.locator(".nav-item").filter({ hasText: "الجرد المخزني" }).click();
  await expect(page.getByRole("heading", { name: "الجرد المخزني", exact: true })).toBeVisible();
  await expect(page.getByText(/سجّل الدخول إلى المنشأة لعرض محاضر الجرد الفعلية/)).toBeVisible();
  expect(pageErrors).toEqual([]);
});


test("employee master opens the live HR workspace without sample employee records", async ({ page }) => {
  const pageErrors: string[] = [];
  page.on("pageerror", error => pageErrors.push(error.message));
  await page.goto("/");
  await page.getByRole("button", { name: /دخول المعاينة/ }).click();
  await page.locator(".nav-main-toggle").filter({ hasText: "الموارد البشرية" }).click();
  await page.locator(".nav-subgroup-toggle").filter({ hasText: "بيانات أساسية" }).click();
  await page.locator(".nav-item").filter({ hasText: "ملفات الموظفين" }).click();
  await expect(page.getByRole("heading", { name: "ملفات الموظفين", exact: true })).toBeVisible();
  await expect(page.getByText(/سجّل الدخول إلى منشأتك لعرض ملفات الموظفين الحقيقية/)).toBeVisible();
  await expect(page.getByText("موظف مبيعات تجريبي", { exact: true })).toHaveCount(0);
  expect(pageErrors).toEqual([]);
});


test("HR organization and jobs use live master-data editors without seeded records", async ({ page }) => {
  const pageErrors: string[] = [];
  page.on("pageerror", error => pageErrors.push(error.message));
  await page.goto("/");
  await page.getByRole("button", { name: /دخول المعاينة/ }).click();
  await page.locator(".nav-main-toggle").filter({ hasText: "الموارد البشرية" }).click();
  await page.locator(".nav-subgroup-toggle").filter({ hasText: "بيانات أساسية" }).click();
  await page.locator(".nav-item").filter({ hasText: "الهيكل التنظيمي" }).click();
  await expect(page.getByRole("heading", { name: "الهيكل التنظيمي", exact: true })).toBeVisible();
  await expect(page.getByText(/سجّل الدخول إلى المنشأة لعرض البيانات التنظيمية الفعلية/)).toBeVisible();
  await page.locator(".nav-item").filter({ hasText: "الوظائف والتعيينات" }).click();
  await expect(page.getByRole("heading", { name: "الوظائف والتعيينات", exact: true })).toBeVisible();
  await expect(page.getByText(/سجّل الدخول إلى المنشأة لعرض البيانات التنظيمية الفعلية/)).toBeVisible();
  expect(pageErrors).toEqual([]);
});


test("sales delivery and purchase receipt open live document workspaces without fabricated records", async ({ page }) => {
  const pageErrors: string[] = [];
  page.on("pageerror", error => pageErrors.push(error.message));
  await page.goto("/");
  await page.getByRole("button", { name: /دخول المعاينة/ }).click();

  await page.locator(".nav-main-toggle").filter({ hasText: "المبيعات" }).click();
  await page.locator(".nav-subgroup-toggle").filter({ hasText: "حركات" }).click();
  await page.locator(".nav-item").filter({ hasText: "أذون التسليم" }).click();
  await expect(page.getByRole("heading", { name: "إذن تسليم مبيعات" })).toBeVisible();
  await expect(page.getByText(/سجّل الدخول بحساب المنشأة لفتح مستندات التشغيل الحقيقية/)).toBeVisible();
  await expect(page.getByText("مؤسسة النور التجارية", { exact: true })).toHaveCount(0);

  await page.locator(".nav-main-toggle").filter({ hasText: "المشتريات" }).click();
  await page.locator(".nav-subgroup-toggle").filter({ hasText: "حركات" }).click();
  await page.locator(".nav-item").filter({ hasText: "أذون الاستلام" }).click();
  await expect(page.getByRole("heading", { name: "إذن استلام مشتريات" })).toBeVisible();
  await expect(page.getByText(/سجّل الدخول بحساب المنشأة لفتح مستندات التشغيل الحقيقية/)).toBeVisible();
  expect(pageErrors).toEqual([]);
});


test("sales and purchase invoices use the live document workflow instead of read-only summaries", async ({ page }) => {
  const pageErrors: string[] = [];
  page.on("pageerror", error => pageErrors.push(error.message));
  await page.goto("/");
  await page.getByRole("button", { name: /دخول المعاينة/ }).click();

  await page.locator(".nav-main-toggle").filter({ hasText: "المبيعات" }).click();
  await page.locator(".nav-subgroup-toggle").filter({ hasText: "حركات" }).click();
  await page.locator(".nav-item").filter({ hasText: "فواتير البيع" }).click();
  await expect(page.getByRole("heading", { name: "فاتورة مبيعات", exact: true })).toBeVisible();
  await expect(page.getByText(/سجّل الدخول بحساب المنشأة لفتح مستندات التشغيل الحقيقية/)).toBeVisible();
  await expect(page.getByText("مؤسسة النور التجارية", { exact: true })).toHaveCount(0);

  await page.locator(".nav-main-toggle").filter({ hasText: "المشتريات" }).click();
  await page.locator(".nav-subgroup-toggle").filter({ hasText: "حركات" }).click();
  await page.locator(".nav-item").filter({ hasText: "فواتير الشراء" }).click();
  await expect(page.getByRole("heading", { name: "فاتورة مشتريات", exact: true })).toBeVisible();
  await expect(page.getByText(/سجّل الدخول بحساب المنشأة لفتح مستندات التشغيل الحقيقية/)).toBeVisible();
  expect(pageErrors).toEqual([]);
});

test("cash order collection and payment workflow opens without seeded data", async ({ page }) => {
  const pageErrors: string[] = [];
  page.on("pageerror", error => pageErrors.push(error.message));
  await page.goto("/");
  await page.getByRole("button", { name: /دخول المعاينة/ }).click();
  await page.locator(".nav-main-toggle").filter({ hasText: "الإدارة المالية" }).click();
  await page.locator(".nav-subgroup-toggle").filter({ hasText: "حركات" }).click();
  await page.locator(".nav-item").filter({ hasText: "أوامر الصرف والتوريد" }).click();
  await expect(page.getByRole("heading", { name: "أوامر الصرف والتوريد", exact: true })).toBeVisible();
  await expect(page.getByText(/سجّل الدخول بحساب منشأة لعرض أوامر الخزينة الفعلية/)).toBeVisible();
  await expect(page.getByRole("button", { name: "حفظ الأمر", exact: true })).toBeDisabled();
  await expect(page.getByRole("button", { name: "ترحيل السند والقيد", exact: true })).toHaveCount(0);
  await expect(page.getByText("نوع الطرف", { exact: true })).toBeVisible();
  await expect(page.getByText("ربط بأمر بيع (اختياري)", { exact: true })).toBeVisible();
  await expect(page.getByText("مؤسسة النور التجارية", { exact: true })).toHaveCount(0);
  expect(pageErrors).toEqual([]);
});

test("user and permission center never displays fabricated production users", async ({ page }) => {
  const pageErrors: string[] = [];
  page.on("pageerror", error => pageErrors.push(error.message));
  await page.goto("/");
  await page.getByRole("button", { name: /دخول المعاينة/ }).click();
  // Both the main group and its first section are expanded by default.
  await expect(page.locator(".nav-main-toggle").filter({ hasText: "إعدادات عامة" })).toHaveAttribute("aria-expanded", "true");
  await expect(page.locator(".nav-subgroup-toggle").filter({ hasText: "بيانات أساسية" })).toHaveAttribute("aria-expanded", "true");
  await page.locator(".nav-item").filter({ hasText: "المستخدمين" }).click();
  await expect(page.getByRole("heading", { name: "المستخدمين والصلاحيات", exact: true })).toBeVisible();
  await expect(page.getByText(/سجّل الدخول إلى المنشأة لعرض(?: وإدارة)? (?:بيانات المستخدمين الفعلية|سجلات المستخدمين الفعلية)/)).toBeVisible();
  await expect(page.locator(".users-center").getByRole("button", { name: /إضافة/ })).toHaveCount(0);
  await expect(page.getByText("مدير النظام", { exact: true })).toHaveCount(0);
  expect(pageErrors).toEqual([]);
});



test("fixed assets, customer complaints and marketing campaigns open live company data views", async ({ page }) => {
  const pageErrors: string[] = [];
  page.on("pageerror", error => pageErrors.push(error.message));
  await page.goto("/");
  await page.getByRole("button", { name: /دخول المعاينة/ }).click();

  await page.locator(".nav-main-toggle").filter({ hasText: "الإدارة المالية" }).click();
  await page.locator(".nav-subgroup-toggle").filter({ hasText: "حركات" }).click();
  await page.locator(".nav-item").filter({ hasText: "الأصول الثابتة" }).click();
  await expect(page.getByRole("heading", { name: "سجل الأصول الثابتة", exact: true })).toBeVisible();
  await expect(page.getByText(/erp_fixed_assets|عرض مباشر للبيانات فقط/)).toBeVisible();

  await page.locator(".nav-main-toggle").filter({ hasText: "علاقات العملاء" }).click();
  await page.locator(".nav-subgroup-toggle").filter({ hasText: "حركات" }).click();
  await page.locator(".nav-item").filter({ hasText: "شكاوى وملاحظات العملاء" }).click();
  await expect(page.getByRole("heading", { name: "شكاوى وملاحظات العملاء", exact: true })).toBeVisible();
  await expect(page.getByText(/erp_service_tickets|عرض مباشر للبيانات فقط/)).toBeVisible();

  await page.locator(".nav-item").filter({ hasText: "الحملات التسويقية" }).click();
  await expect(page.getByRole("heading", { name: "الحملات التسويقية", exact: true })).toBeVisible();
  expect(pageErrors).toEqual([]);
});


test("cost centers, price lists and operational reports open their live company data", async ({ page }) => {
  const pageErrors: string[] = [];
  page.on("pageerror", error => pageErrors.push(error.message));
  await page.goto("/");
  await page.getByRole("button", { name: /دخول المعاينة/ }).click();

  await page.locator(".nav-main-toggle").filter({ hasText: "الإدارة المالية" }).click();
  await page.locator(".nav-subgroup-toggle").filter({ hasText: "بيانات أساسية" }).click();
  await page.locator(".nav-item").filter({ hasText: "مراكز التكلفة" }).click();
  await expect(page.getByRole("heading", { name: "مراكز التكلفة", exact: true })).toBeVisible();

  await page.locator(".nav-main-toggle").filter({ hasText: "المبيعات" }).click();
  await page.locator(".nav-subgroup-toggle").filter({ hasText: "بيانات أساسية" }).click();
  await page.locator(".nav-item").filter({ hasText: "قوائم الأسعار" }).click();
  await expect(page.getByRole("heading", { name: "قوائم الأسعار", exact: true })).toBeVisible();

  await page.locator(".nav-main-toggle").filter({ hasText: "إدارة النشاط" }).click();
  await page.locator(".nav-subgroup-toggle").filter({ hasText: "تقارير" }).click();
  await page.locator(".nav-item").filter({ hasText: "تقارير النشاط" }).click();
  await expect(page.getByRole("heading", { name: "تقارير النشاط", exact: true })).toBeVisible();
  expect(pageErrors).toEqual([]);
});


test("general program settings and tax integration status read the saved company configuration", async ({ page }) => {
  const pageErrors: string[] = [];
  page.on("pageerror", error => pageErrors.push(error.message));
  await page.goto("/");
  await page.getByRole("button", { name: /دخول المعاينة/ }).click();

  await page.locator(".nav-item").filter({ hasText: "بيانات البرنامج" }).click();
  await expect(page.getByRole("heading", { name: "بيانات البرنامج", exact: true })).toBeVisible();

  await page.locator(".nav-main-toggle").filter({ hasText: "الفاتورة الإلكترونية" }).click();
  await page.locator(".nav-subgroup-toggle").filter({ hasText: "بيانات أساسية" }).click();
  await page.locator(".nav-item").filter({ hasText: "حالة الربط والتكامل" }).click();
  await expect(page.getByRole("heading", { name: "حالة الربط الضريبي والتكامل الإلكتروني", exact: true })).toBeVisible();
  expect(pageErrors).toEqual([]);
});



test("tax authority settings use the company-scoped e-invoice workspace without preview sample data", async ({ page }) => {
  const pageErrors: string[] = [];
  page.on("pageerror", error => pageErrors.push(error.message));
  await page.goto("/");
  await page.getByRole("button", { name: /دخول المعاينة/ }).click();
  await page.locator(".nav-main-toggle").filter({ hasText: "الفاتورة الإلكترونية" }).click();
  await page.locator(".nav-subgroup-toggle").filter({ hasText: "بيانات أساسية" }).click();
  await page.locator(".nav-item").filter({ hasText: "إعدادات مصلحة الضرائب" }).click();
  await expect(page.getByRole("heading", { name: "إعدادات الفاتورة الإلكترونية والضرائب", exact: true })).toBeVisible();
  await expect(page.getByText(/سجّل الدخول بحساب المنشأة لعرض إعدادات الفاتورة الإلكترونية الفعلية/)).toBeVisible();
  await expect(page.getByLabel("رقم التسجيل الضريبي *")).toHaveCount(0);
  expect(pageErrors).toEqual([]);
});

test("sales and purchase orders and returns read the correct document types", async ({ page }) => {
  const pageErrors: string[] = [];
  page.on("pageerror", error => pageErrors.push(error.message));
  await page.goto("/");
  await page.getByRole("button", { name: /دخول المعاينة/ }).click();

  await page.locator(".nav-main-toggle").filter({ hasText: "المبيعات" }).click();
  await page.locator(".nav-subgroup-toggle").filter({ hasText: "حركات" }).click();
  await page.locator(".nav-item").filter({ hasText: "أوامر البيع" }).click();
  await expect(page.locator("h2").filter({ hasText: "أوامر البيع المسجلة" })).toBeVisible();
  await page.locator(".nav-item").filter({ hasText: "مرتجعات البيع" }).click();
  await expect(page.getByRole("heading", { name: "مرتجعات البيع المسجلة", exact: true })).toBeVisible();
  await expect(page.getByText(/لا ينشئ أو يرحّل مرتجعًا/)).toBeVisible();
  await expect(page.getByRole("button", { name: /إضافة سجل|حفظ|ترحيل|اعتماد|حذف/ })).toHaveCount(0);

  await page.locator(".nav-main-toggle").filter({ hasText: "المشتريات" }).click();
  await page.locator(".nav-subgroup-toggle").filter({ hasText: "حركات" }).click();
  await page.locator(".nav-item").filter({ hasText: "أوامر الشراء" }).click();
  await expect(page.getByRole("heading", { name: "أوامر الشراء المسجلة", exact: true })).toBeVisible();
  await page.locator(".nav-item").filter({ hasText: "مرتجعات الشراء" }).click();
  await expect(page.getByRole("heading", { name: "مرتجعات الشراء المسجلة", exact: true })).toBeVisible();
  await expect(page.getByText(/لا ينشئ أو يرحّل مرتجعًا/)).toBeVisible();
  await expect(page.getByRole("button", { name: /إضافة سجل|حفظ|ترحيل|اعتماد|حذف/ })).toHaveCount(0);
  expect(pageErrors).toEqual([]);
});


test("geographic master data preview does not expose company write actions", async ({ page }) => {
  const pageErrors: string[] = [];
  page.on("pageerror", error => pageErrors.push(error.message));
  await page.goto("/");
  await page.getByRole("button", { name: /دخول المعاينة/ }).click();
  await page.locator(".nav-item").filter({ hasText: "بيانات جغرافية" }).click();
  await expect(page.getByRole("heading", { name: "بيانات جغرافية", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "إضافة سجل" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /تعديل/ })).toHaveCount(0);
  await expect(page.getByRole("button", { name: /حذف/ })).toHaveCount(0);
  expect(pageErrors).toEqual([]);
});


test("new operational modules open live-data workspaces without exposing writes in preview", async ({ page }) => {
  const pageErrors: string[] = [];
  page.on("pageerror", error => pageErrors.push(error.message));
  await page.goto("/");
  await page.getByRole("button", { name: /دخول المعاينة/ }).click();

  await page.locator(".nav-main-toggle").filter({ hasText: "إدارة النشاط" }).click();
  await page.locator(".nav-subgroup-toggle").filter({ hasText: "بيانات أساسية" }).click();
  await page.locator(".nav-item").filter({ hasText: "نقاط التشغيل" }).click();
  await expect(page.getByRole("heading", { name: "نقاط التشغيل", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "إضافة سجل" })).toHaveCount(0);

  await page.locator(".nav-main-toggle").filter({ hasText: "المبيعات" }).click();
  await page.locator(".nav-subgroup-toggle").filter({ hasText: "بيانات أساسية" }).click();
  await page.locator(".nav-item").filter({ hasText: "نقاط العملاء" }).click();
  await expect(page.getByRole("heading", { name: "حسابات نقاط العملاء", exact: true })).toBeVisible();

  await page.locator(".nav-item").filter({ hasText: "نقاط الأصناف" }).click();
  await expect(page.getByRole("heading", { name: "قواعد نقاط الأصناف", exact: true })).toBeVisible();

  await page.locator(".nav-main-toggle").filter({ hasText: "المخازن" }).click();
  await page.locator(".nav-subgroup-toggle").filter({ hasText: "حركات" }).click();
  await page.locator(".nav-item").filter({ hasText: "طاقة السيارات" }).click();
  await expect(page.getByRole("heading", { name: "أسطول السيارات وطاقة النقل", exact: true })).toBeVisible();

  await page.locator(".nav-main-toggle").filter({ hasText: "الإدارة المالية" }).click();
  await page.locator(".nav-subgroup-toggle").filter({ hasText: "حركات" }).click();
  await page.locator(".nav-item").filter({ hasText: "التسويات المالية" }).click();
  await expect(page.getByRole("heading", { name: "التسويات المالية", exact: true })).toBeVisible();

  await page.locator(".nav-main-toggle").filter({ hasText: "علاقات العملاء" }).click();
  await page.locator(".nav-subgroup-toggle").filter({ hasText: "حركات" }).click();
  await page.locator(".nav-item").filter({ hasText: "ولاء العملاء" }).click();
  await expect(page.getByRole("heading", { name: "حركة نقاط وولاء العملاء", exact: true })).toBeVisible();

  await page.locator(".nav-main-toggle").filter({ hasText: "التصنيع" }).click();
  await page.locator(".nav-subgroup-toggle").filter({ hasText: "بيانات أساسية" }).click();
  await page.locator(".nav-item").filter({ hasText: "مراحل التشغيل" }).click();
  await expect(page.getByRole("heading", { name: "مراحل التشغيل والإنتاج", exact: true })).toBeVisible();

  await page.locator(".nav-main-toggle").filter({ hasText: "المقاولات" }).click();
  await page.locator(".nav-subgroup-toggle").filter({ hasText: "بيانات أساسية" }).click();
  await page.locator(".nav-item").filter({ hasText: "المقاولين والموردين" }).click();
  await expect(page.getByRole("heading", { name: "سجل المقاولين", exact: true })).toBeVisible();

  await page.locator(".nav-subgroup-toggle").filter({ hasText: "حركات" }).click();
  await page.locator(".nav-item").filter({ hasText: "أوامر الإسناد" }).click();
  await expect(page.getByRole("heading", { name: "أوامر إسناد الأعمال للمقاولين", exact: true })).toBeVisible();
  expect(pageErrors).toEqual([]);
});


test("API integration screen is safely unavailable in preview mode", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: /دخول المعاينة/ }).click();
  await page.getByRole("button", { name: "حركات" }).click();
  await page.getByRole("button", { name: "الربط مع برامج أخرى (API)", exact: true }).click();
  await expect(page.getByRole("heading", { name: "الربط مع برامج أخرى (API)" })).toBeVisible();
  await expect(page.getByRole("status").getByText(/وضع المعاينة لا يتيح/)).toBeVisible();
  await expect(page.getByRole("button", { name: "إصدار مفتاح API" })).toHaveCount(0);
});


test("product image collector is locked in preview mode", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: /دخول المعاينة/ }).click();
  await page.getByRole("button", { name: "المخازن" }).click();
  await page.getByRole("button", { name: "بيانات أساسية" }).click();
  await page.getByRole("complementary").getByRole("button", { name: "جامع صور الأصناف", exact: true }).click();
  await expect(page.getByRole("heading", { name: "جامع صور الأصناف" })).toBeVisible();
  await expect(page.getByRole("status").getByText(/وضع المعاينة لا يتيح/)).toBeVisible();
  await expect(page.getByRole("button", { name: "اكتشاف صفحات المنتجات" })).toHaveCount(0);
});


test("purchase order workspace is read-only in preview mode", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: /دخول المعاينة/ }).click();
  await page.getByRole("button", { name: "المشتريات" }).click();
  await page.getByRole("button", { name: "حركات" }).click();
  await page.getByRole("complementary").getByRole("button", { name: "أوامر الشراء", exact: true }).click();
  await expect(page.getByRole("heading", { name: "أوامر الشراء", exact: true })).toBeVisible();
  await expect(page.getByRole("status").getByText(/وضع المعاينة للقراءة فقط/)).toBeVisible();
  await expect(page.getByRole("button", { name: "إنشاء مسودة أمر شراء" })).toHaveCount(0);
});


test("supply orders route to the purchase source ledger instead of a pending placeholder", async ({ page }) => {
  const pageErrors: string[] = [];
  page.on("pageerror", error => pageErrors.push(error.message));
  await page.goto("/");
  await page.getByRole("button", { name: /دخول المعاينة/ }).click();
  await page.locator(".nav-main-toggle").filter({ hasText: "المشتريات" }).click();
  await page.locator(".nav-subgroup-toggle").filter({ hasText: "حركات" }).click();
  await page.locator(".nav-item").filter({ hasText: "أوامر التوريد" }).click();
  await expect(page.getByRole("heading", { name: "أوامر التوريد المسجلة", exact: true })).toBeVisible();
  await expect(page.getByText(/تسجيل دخول المنشأة مطلوب لعرض البيانات الفعلية/)).toBeVisible();
  expect(pageErrors).toEqual([]);
});


test("configured CRM, costing, price and production master screens use company-scoped forms", async ({ page }) => {
  const pageErrors: string[] = [];
  page.on("pageerror", error => pageErrors.push(error.message));
  await page.goto("/");
  await page.getByRole("button", { name: /دخول المعاينة/ }).click();

  const openGroup = async (groupName: string, sectionName: string) => {
    const group = page.locator(".nav-main-toggle").filter({ hasText: groupName });
    if (await group.getAttribute("aria-expanded") !== "true") await group.click();
    const section = page.locator(".nav-subgroup-toggle").filter({ hasText: sectionName });
    if (await section.getAttribute("aria-expanded") !== "true") await section.click();
  };
  const openItem = async (groupName: string, sectionName: string, itemName: string, heading: string) => {
    await openGroup(groupName, sectionName);
    await page.locator(".nav-item").filter({ hasText: itemName }).click();
    await expect(page.getByRole("heading", { name: heading, exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "إضافة سجل" })).toHaveCount(0);
  };

  await openItem("إعدادات عامة", "حركات", "إدارة التطبيقات", "إدارة التطبيقات المرتبطة");
  await openItem("الإدارة المالية", "بيانات أساسية", "مراكز التكلفة", "مراكز التكلفة");
  await openItem("المبيعات", "بيانات أساسية", "قوائم الأسعار", "قوائم الأسعار");
  await openItem("المبيعات", "بيانات أساسية", "أهداف العملاء", "أهداف العملاء الشهرية");
  await openItem("المبيعات", "حركات", "عروض الأسعار", "عروض أسعار البيع");
  await openItem("المبيعات", "حركات", "فواتير البيع", "فاتورة مبيعات");
  await openItem("المشتريات", "حركات", "فواتير الشراء", "فاتورة مشتريات");
  await openItem("التصنيع", "بيانات أساسية", "مراكز العمل", "مراكز العمل والتصنيع");
  await openItem("علاقات العملاء", "بيانات أساسية", "علاقات العملاء", "إدارة العملاء المحتملين");
  await openItem("علاقات العملاء", "حركات", "الزيارات والمتابعات", "الزيارات والمتابعات");
  await openItem("المقاولات", "بيانات أساسية", "المشروعات", "مشروعات المقاولات");
  await openItem("الموارد البشرية", "حركات", "الحضور والانصراف", "سجلات الحضور والانصراف");
  expect(pageErrors).toEqual([]);
});


test("operational master and movement modules open as real workspaces", async ({ page }) => {
  const pageErrors: string[] = [];
  page.on("pageerror", error => pageErrors.push(error.message));
  await page.goto("/");
  await page.getByRole("button", { name: /دخول المعاينة/ }).click();

  const modules = [
    { group: "إدارة النشاط", section: "بيانات أساسية", name: "نقاط التشغيل", heading: "نقاط التشغيل" },
    { group: "المبيعات", section: "بيانات أساسية", name: "نقاط العملاء", heading: "حسابات نقاط العملاء" },
    { group: "المبيعات", section: "بيانات أساسية", name: "نقاط الأصناف", heading: "قواعد نقاط الأصناف" },
    { group: "المخازن", section: "حركات", name: "طاقة السيارات", heading: "أسطول السيارات وطاقة النقل" },
    { group: "المخازن", section: "حركات", name: "إدارة رحلات السيارات", heading: "رحلات السيارات" },
    { group: "الإدارة المالية", section: "حركات", name: "التسويات المالية", heading: "التسويات المالية" },
    { group: "علاقات العملاء", section: "حركات", name: "ولاء العملاء", heading: "حركة نقاط وولاء العملاء" },
    { group: "التصنيع", section: "بيانات أساسية", name: "مراحل التشغيل", heading: "مراحل التشغيل والإنتاج" },
    { group: "المقاولات", section: "بيانات أساسية", name: "المقاولين والموردين", heading: "سجل المقاولين" },
    { group: "المقاولات", section: "حركات", name: "أوامر الإسناد", heading: "أوامر إسناد الأعمال للمقاولين" }
  ];

  let openGroup = "";
  let openSection = "";
  for (const module of modules) {
    if (openGroup !== module.group) {
      await page.locator(".nav-main-toggle").filter({ hasText: module.group }).click();
      openGroup = module.group;
      openSection = "";
    }
    if (openSection !== module.section) {
      await page.locator(".nav-subgroup-toggle").filter({ hasText: module.section }).click();
      openSection = module.section;
    }
    await page.locator(".nav-item").filter({ hasText: module.name }).click();
    await expect(page.getByRole("heading", { name: module.heading, exact: true })).toBeVisible();
    await expect(page.getByRole("alert").filter({ hasText: "يجب تسجيل الدخول إلى المنشأة" })).toBeVisible();
  }

  expect(pageErrors).toEqual([]);
});


test("every visible navigation item avoids the pending workspace placeholder", async ({ page }) => {
  test.setTimeout(180_000);
  const pageErrors: string[] = [];
  page.on("pageerror", error => pageErrors.push(error.message));
  await page.goto("/");
  await page.getByRole("button", { name: /دخول المعاينة/ }).click();

  const navigation = [
    { group: "إعدادات عامة", sections: [
      { section: "بيانات أساسية", items: ["بيانات البرنامج","سياسات البرنامج","بيانات جغرافية","بيانات الشركة","فروع الشركة","الأنشطة","فئات الأنشطة","الفئات","مجموعات البراندات","البراندات","المستخدمين","زد ستوديو","شاشات الاستوديو المنشورة"] },
      { section: "حركات", items: ["إدارة التطبيقات","الربط مع برامج أخرى (API)","إعلانات التطبيق","مراجعة الحركات","قائمة اعتماد القيود","النسخ الاحتياطي"] },
      { section: "تقارير", items: ["تقرير المستخدمين","تقرير نشاط النظام","تقرير استهلاك API","تقرير أخطاء التكامل","تقرير صلاحيات المستخدمين"] }
    ]},
    { group: "إدارة النشاط", sections: [
      { section: "بيانات أساسية", items: ["مركز النشاط","فروع النشاط","نقاط التشغيل"] },
      { section: "حركات", items: ["تشغيل النشاط"] },
      { section: "تقارير", items: ["تقارير النشاط"] }
    ]},
    { group: "المبيعات", sections: [
      { section: "بيانات أساسية", items: ["العملاء","تصنيفات العملاء","أهداف العملاء","نقاط العملاء","نقاط الأصناف","قوائم الأسعار"] },
      { section: "حركات", items: ["عروض العملاء","عروض المناديب","عروض الرواكد الداخلية","العروض الترويجية الخارجية","عروض الأسعار","أوامر البيع","أذون التجهيز","أذون التسليم","فواتير البيع","مرتجعات البيع"] },
      { section: "تقارير", items: ["تقارير المبيعات"] }
    ]},
    { group: "المشتريات", sections: [
      { section: "بيانات أساسية", items: ["الموردون"] },
      { section: "حركات", items: ["أوامر التوريد","أوامر الشراء","أذون الاستلام","فواتير الشراء","مرتجعات الشراء"] },
      { section: "تقارير", items: ["تقارير المشتريات"] }
    ]},
    { group: "المخازن", sections: [
      { section: "بيانات أساسية", items: ["المخازن والأصناف","أرصدة المخزون","إدارة المخازن","فئات الأصناف","البراندات","جامع صور الأصناف"] },
      { section: "حركات", items: ["التحويلات المخزنية","الجرد المخزني","طاقة السيارات","إدارة رحلات السيارات","أذون التجهيز","أذون التسليم"] },
      { section: "تقارير", items: ["تقارير المخازن"] }
    ]},
    { group: "الإدارة المالية", sections: [
      { section: "بيانات أساسية", items: ["دليل الحسابات","الحسابات المالية","مراكز التكلفة","الخزينة والبنوك"] },
      { section: "حركات", items: ["قيود اليومية","سندات القبض والصرف","أوامر الصرف والتوريد","التسويات المالية","الأصول الثابتة"] },
      { section: "تقارير", items: ["التقارير والتحليلات","ميزان المراجعة","الأستاذ العام","قائمة الدخل","المركز المالي"] }
    ]},
    { group: "علاقات العملاء", sections: [
      { section: "بيانات أساسية", items: ["علاقات العملاء","تصنيفات العملاء","أهداف العملاء"] },
      { section: "حركات", items: ["الحملات التسويقية","الزيارات والمتابعات","شكاوى وملاحظات العملاء","ولاء العملاء"] },
      { section: "تقارير", items: ["تقارير علاقات العملاء"] }
    ]},
    { group: "الموارد البشرية", sections: [
      { section: "بيانات أساسية", items: ["الموارد البشرية","ملفات الموظفين","الهيكل التنظيمي","الوظائف والتعيينات"] },
      { section: "حركات", items: ["الحضور والانصراف","الورديات","العمل الإضافي","الإجازات","العقود والتراخيص","التدريب","التأمينات","العهد","الرواتب"] },
      { section: "تقارير", items: ["التقييم الوظيفي","مؤشرات KPI للموارد البشرية","الاستقطاب والمرشحون"] }
    ]},
    { group: "الفاتورة الإلكترونية", sections: [
      { section: "بيانات أساسية", items: ["إعدادات مصلحة الضرائب","حالة الربط والتكامل"] },
      { section: "حركات", items: ["الفاتورة الإلكترونية","الإيصال الإلكتروني"] },
      { section: "تقارير", items: ["تقارير الفاتورة الإلكترونية"] }
    ]},
    { group: "التصنيع", sections: [
      { section: "بيانات أساسية", items: ["قوائم المواد BOM","مراحل التشغيل","مراكز العمل"] },
      { section: "حركات", items: ["أوامر الإنتاج","صرف خامات الإنتاج","استلام الإنتاج التام","تكاليف الإنتاج","جودة الإنتاج"] },
      { section: "تقارير", items: ["تقارير التصنيع"] }
    ]},
    { group: "المقاولات", sections: [
      { section: "بيانات أساسية", items: ["المشروعات","المواقع والمراحل","المقايسات وجداول الكميات","المقاولين والموردين"] },
      { section: "حركات", items: ["المستخلصات","أوامر الإسناد","المشتريات والمخازن للمشروعات","تكاليف المشروعات"] },
      { section: "تقارير", items: ["تقارير المقاولات"] }
    ]},
    { group: "عن البرنامج", sections: [
      { section: "معلومات البرنامج", items: ["عن البرنامج"] }
    ]}
  ];

  const pendingItems: string[] = [];
  let currentGroup = "";
  for (const group of navigation) {
    const groupToggle = page.locator(".nav-main-toggle").filter({ hasText: group.group });
    if (await groupToggle.getAttribute("aria-expanded") !== "true") await groupToggle.click();
    currentGroup = group.group;
    for (const section of group.sections) {
      const sectionToggle = page.locator(".nav-subgroup-toggle").filter({ hasText: section.section });
      if (await sectionToggle.getAttribute("aria-expanded") !== "true") await sectionToggle.click();
      for (const itemName of section.items) {
        const item = page.locator(".nav-item").filter({ has: page.getByText(itemName, { exact: true }) });
        await expect(item).toHaveCount(1);
        await item.click();
        // Wait for React to commit the selected route before inspecting its workspace.
        await expect(page.locator(".crumb b")).toHaveText(itemName, { timeout: 10_000 });
        await expect(page.locator(".workspace-loading")).toHaveCount(0, { timeout: 15_000 });
        if (await page.locator(".pending-workspace").count()) pendingItems.push(currentGroup + " / " + section.section + " / " + itemName);
      }
    }
  }

  expect(pageErrors).toEqual([]);
  expect(pendingItems, "Navigation items still using PendingWorkspace").toEqual([]);
});


test("sales campaigns open a company-scoped editable workspace", async ({ page }) => {
  await page.addInitScript(() => {
    sessionStorage.setItem("zed-company-id", "00000000-0000-4000-8000-000000000001");
    sessionStorage.setItem("zed-member-role", "manager");
  });
  await page.goto("/");
  await page.getByRole("button", { name: /دخول المعاينة/ }).click();
  await page.locator(".nav-main-toggle").filter({ hasText: "علاقات العملاء" }).click();
  await page.locator(".nav-subgroup-toggle").filter({ hasText: "حركات" }).click();
  await page.locator(".nav-item").filter({ hasText: "الحملات التسويقية" }).click();

  await expect(page.getByRole("heading", { name: "الحملات التسويقية", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "إضافة سجل", exact: true })).toBeVisible();
  await page.getByRole("button", { name: "إضافة سجل", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "تحرير الحملات التسويقية" })).toBeVisible();
  for (const field of ["نوع الحملة", "اسم الحملة", "تاريخ البداية", "تاريخ النهاية", "المسؤول", "نشط"]) {
    await expect(page.getByRole("dialog").getByLabel(field)).toBeVisible();
  }
  await page.getByLabel("نوع الحملة").selectOption("promotion");
  await expect(page.getByLabel("نوع الحملة")).toHaveValue("promotion");
  await page.getByLabel("اسم الحملة").fill("اختبار تحقق التواريخ");
  await page.getByLabel("تاريخ البداية").fill("2027-02-10");
  await page.getByLabel("تاريخ النهاية").fill("2027-02-01");
  await page.getByRole("button", { name: "حفظ", exact: true }).click();
  await expect(page.getByText("تاريخ نهاية الحملة يجب ألا يسبق تاريخ بدايتها.", { exact: true })).toBeVisible();
});


test("header notification and help actions open separate working panels", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: /دخول المعاينة/ }).click();

  await page.getByRole("button", { name: "الإشعارات" }).click();
  await expect(page.getByRole("dialog", { name: "مركز الإشعارات" })).toBeVisible();
  await expect(page.getByText("سجّل الدخول إلى المنشأة لعرض إشعارات حسابك.")).toBeVisible();
  await page.getByRole("button", { name: "إغلاق الإشعارات" }).click();

  await page.getByRole("button", { name: "المساعدة" }).click();
  await expect(page.getByRole("dialog", { name: "مركز المساعدة" })).toBeVisible();
  await expect(page.getByText("إرشادات سريعة لاستخدام زد")).toBeVisible();
  await page.locator(".help-links button").filter({ hasText: "سياسات البرنامج" }).click();
  await expect(page.getByRole("dialog", { name: "مركز المساعدة" })).toHaveCount(0);
  await expect(page.locator(".crumb b")).toHaveText("سياسات البرنامج");
});

test("general settings exposes company, branch and program policy reports", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: /دخول المعاينة/ }).click();
  const settings = page.locator(".nav-main-toggle").filter({ hasText: "إعدادات عامة" });
  if (await settings.getAttribute("aria-expanded") !== "true") await settings.click();
  const reports = page.locator(".nav-subgroup-toggle").filter({ hasText: "تقارير" }).first();
  await reports.click();
  await expect(page.locator(".nav-item").filter({ hasText: "تقرير بيانات الشركة" })).toBeVisible();
  await expect(page.locator(".nav-item").filter({ hasText: "تقرير فروع الشركة" })).toBeVisible();
  await expect(page.locator(".nav-item").filter({ hasText: "تقرير سياسات البرنامج" })).toBeVisible();
  await page.locator(".nav-item").filter({ hasText: "تقرير بيانات الشركة" }).click();
  await expect(page.getByRole("heading", { name: "تقرير بيانات الشركة", exact: true })).toBeVisible();
  await expect(page.locator(".pr-error")).toContainText("لا توجد شركة نشطة");
  await page.locator(".nav-item").filter({ hasText: "تقرير فروع الشركة" }).click();
  await expect(page.getByRole("heading", { name: "تقرير فروع الشركة", exact: true })).toBeVisible();
  await page.locator(".nav-item").filter({ hasText: "تقرير سياسات البرنامج" }).click();
  await expect(page.getByRole("heading", { name: "تقرير سياسات البرنامج", exact: true })).toBeVisible();
});


test("geographic master data is organized into the five requested tabs", async ({ page }) => {
  const pageErrors: string[] = [];
  page.on("pageerror", error => pageErrors.push(error.message));
  await page.goto("/");
  await page.getByRole("button", { name: /دخول المعاينة/ }).click();
  await page.locator(".nav-main-toggle").filter({ hasText: "إعدادات عامة" }).click();
  await page.locator(".nav-subgroup-toggle").filter({ hasText: "بيانات أساسية" }).click();
  await page.locator(".nav-item").filter({ hasText: "بيانات جغرافية" }).click();
  const tabs = page.getByRole("tab");
  await expect(tabs).toHaveCount(5);
  for (const label of ["الدول", "محافظات", "مراكز وأحياء", "مناطق وقرى", "تقسيم جغرافي"]) {
    await expect(page.getByRole("tab", { name: label, exact: true })).toBeVisible();
  }
  await page.getByRole("tab", { name: "الدول", exact: true }).click();
  await expect(page.getByRole("heading", { name: "الدول", exact: true })).toBeVisible();
  await page.getByRole("tab", { name: "مراكز وأحياء", exact: true }).click();
  await expect(page.getByRole("heading", { name: "بيانات جغرافية", exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "إضافة سجل" })).toBeDisabled();
  expect(pageErrors).toEqual([]);
});


test("ERP administrator account type can access the executive dashboard without an admin membership label", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: /دخول المعاينة/ }).click();
  await page.evaluate(() => {
    sessionStorage.setItem("zed-member-role", "viewer");
    sessionStorage.setItem("zed-is-platform-admin", "true");
    sessionStorage.setItem("zed-active-screen", "الملخص التنفيذي");
  });
  await page.reload();
  await expect(page.getByRole("button", { name: "الملخص التنفيذي" })).toBeVisible();
  await page.getByRole("button", { name: "تقارير", exact: true }).click();
  await page.locator(".nav-item").filter({ hasText: "الملخص التنفيذي" }).click();
  await expect(page.getByRole("heading", { name: "مؤشرات الأداء الرئيسية", exact: true })).toBeVisible();
  await expect(page.getByText("لا تملك صلاحية عرض الملخص التنفيذي.")).toHaveCount(0);
});
