import { expect, test } from "@playwright/test";
import { loginAsAdmin } from "./helpers/auth";

const COMPANY_ID = "47278c99-7743-4dd4-9ce6-d11f28e02504";
const ADMIN_ID = "f5fcb7b2-b76d-4098-b0b1-3e37ea8e07c4";
const ERP_ADMIN_ID = "794d967b-c1d3-4b46-a284-62f44ac51b6b";
const ADMIN_TYPE_ID = "e42afa79-69fe-4d83-a7f0-ea1e3e0019f5";
const cors = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET, POST, PATCH, DELETE, OPTIONS",
  "access-control-allow-headers": "authorization, apikey, content-type, x-client-info, accept, accept-profile, content-profile, prefer, range, range-unit, x-upsert",
  "access-control-expose-headers": "content-range, x-total-count"
};

async function rows(route: import("@playwright/test").Route, data: unknown[]) {
  if (route.request().method() === "OPTIONS") {
    await route.fulfill({ status: 204, headers: cors });
    return;
  }
  await route.fulfill({
    status: 200,
    contentType: "application/json",
    headers: { ...cors, "content-range": `0-${Math.max(0, data.length - 1)}/${data.length}` },
    body: JSON.stringify(data)
  });
}

async function openMenuItem(page: import("@playwright/test").Page, mainName: string, itemName: string) {
  const main = page.locator(".nav-main-toggle").filter({ hasText: mainName });
  if (await main.getAttribute("aria-expanded") !== "true") await main.click();
  const basic = page.locator(".nav-subgroup-toggle").filter({ hasText: "بيانات أساسية" });
  if (await basic.getAttribute("aria-expanded") !== "true") await basic.click();
  await page.getByRole("button", { name: itemName, exact: true }).click();
}

test("master data screens prefer the new permission matrix over legacy permission rows", async ({ page }) => {
  await loginAsAdmin(page);
  await page.route("**/rest/v1/erp_users*", route => rows(route, [{
    id: ERP_ADMIN_ID, auth_user_id: ADMIN_ID, company_id: COMPANY_ID,
    user_type_id: ADMIN_TYPE_ID, is_active: true
  }]));
  await page.route("**/rest/v1/erp_user_permission_matrix*", route => rows(route, [{
    company_id: COMPANY_ID, user_id: ERP_ADMIN_ID,
    menu_name: "مخازن", submenu_name: "بيانات أساسية", page_name: "فئات الأصناف",
    can_access: true, can_add: false, can_save: false, can_edit: false, can_delete: false
  }]));
  await page.route("**/rest/v1/erp_user_permissions*", route => rows(route, [{
    company_id: COMPANY_ID, user_id: ADMIN_ID,
    menu_key: "المخازن::بيانات أساسية::فئات الأصناف",
    allow_access: true, can_add: true, can_edit: true, can_delete: true, can_save: true
  }]));
  await page.route("**/rest/v1/erp_item_categories*", route => rows(route, [{
    id: "category-qa-001", company_id: COMPANY_ID, category_code: "CAT-001",
    category_name: "فئة اختبار", activity_code: "Act01", parent_id: null,
    is_active: true, show_in_app: true
  }]));

  await openMenuItem(page, "المخازن", "فئات الأصناف");
  await expect(page.getByText("فئة اختبار", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "إضافة سجل", exact: true })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "تعديل فئة اختبار", exact: true })).toHaveCount(0);
});

test("program policies screen honors matrix denial even when legacy permissions and admin role allow access", async ({ page }) => {
  await loginAsAdmin(page);
  await page.route("**/rest/v1/erp_users*", route => rows(route, [{
    id: ERP_ADMIN_ID, auth_user_id: ADMIN_ID, company_id: COMPANY_ID,
    user_type_id: ADMIN_TYPE_ID, is_active: true
  }]));
  await page.route("**/rest/v1/erp_user_permission_matrix*", route => rows(route, [{
    company_id: COMPANY_ID, user_id: ERP_ADMIN_ID,
    menu_name: "إعدادات عامة", submenu_name: "بيانات أساسية", page_name: "سياسات البرنامج",
    can_access: false, can_add: false, can_save: false, can_edit: false, can_delete: false
  }]));
  await page.route("**/rest/v1/erp_user_permissions*", route => rows(route, [{
    company_id: COMPANY_ID, user_id: ADMIN_ID,
    menu_key: "إعدادات عامة::بيانات أساسية::سياسات البرنامج",
    allow_access: true, can_add: true, can_edit: true, can_delete: true, can_save: true
  }]));

  await openMenuItem(page, "إعدادات عامة", "سياسات البرنامج");
  await expect(page.getByRole("alert")).toContainText("لا تملك صلاحية عرض سياسات البرنامج");
});


test("program policies screen performs no initialization writes when matrix edit permission is denied", async ({ page }) => {
  await loginAsAdmin(page);
  const policyWrites: string[] = [];
  await page.route("**/rest/v1/erp_users*", route => rows(route, [{
    id: ERP_ADMIN_ID, auth_user_id: ADMIN_ID, company_id: COMPANY_ID,
    user_type_id: ADMIN_TYPE_ID, is_active: true
  }]));
  await page.route("**/rest/v1/erp_user_types*", route => rows(route, [{
    id: ADMIN_TYPE_ID, company_id: COMPANY_ID, name_ar: "ادمن", is_active: true
  }]));
  await page.route("**/rest/v1/erp_user_permission_matrix*", route => rows(route, [{
    company_id: COMPANY_ID, user_id: ERP_ADMIN_ID,
    menu_name: "إعدادات عامة", submenu_name: "بيانات أساسية", page_name: "سياسات البرنامج",
    can_access: true, can_add: false, can_save: false, can_edit: false, can_delete: false
  }]));
  await page.route("**/rest/v1/erp_user_permissions*", route => rows(route, [{
    company_id: COMPANY_ID, user_id: ADMIN_ID,
    menu_key: "إعدادات عامة::بيانات أساسية::سياسات البرنامج",
    allow_access: true, can_add: true, can_edit: true, can_delete: true, can_save: true
  }]));
  await page.route("**/rest/v1/erp_program_policies*", async route => {
    const method = route.request().method();
    if (method === "OPTIONS") {
      await route.fulfill({ status: 204, headers: cors });
      return;
    }
    if (method !== "GET") {
      policyWrites.push(method);
      await route.fulfill({ status: 200, contentType: "application/json", headers: cors, body: "[]" });
      return;
    }
    await rows(route, []);
  });
  await page.route("**/rest/v1/erp_program_settings*", route => rows(route, []));

  await openMenuItem(page, "إعدادات عامة", "سياسات البرنامج");
  await expect(page.getByRole("heading", { name: "سياسات البرنامج" })).toBeVisible();
  await page.waitForLoadState("networkidle");
  expect(policyWrites).toHaveLength(0);
});


test("master data screens do not fetch or reveal company rows when matrix access is denied", async ({ page }) => {
  await loginAsAdmin(page);
  let categoryReads = 0;
  await page.route("**/rest/v1/erp_users*", route => rows(route, [{
    id: ERP_ADMIN_ID, auth_user_id: ADMIN_ID, company_id: COMPANY_ID,
    user_type_id: ADMIN_TYPE_ID, is_active: true
  }]));
  await page.route("**/rest/v1/erp_user_permission_matrix*", route => rows(route, [{
    company_id: COMPANY_ID, user_id: ERP_ADMIN_ID,
    menu_name: "مخازن", submenu_name: "بيانات أساسية", page_name: "فئات الأصناف",
    can_access: false, can_add: false, can_save: false, can_edit: false, can_delete: false
  }]));
  await page.route("**/rest/v1/erp_user_permissions*", route => rows(route, [{
    company_id: COMPANY_ID, user_id: ADMIN_ID,
    menu_key: "المخازن::بيانات أساسية::فئات الأصناف",
    allow_access: true, can_add: true, can_edit: true, can_delete: true, can_save: true
  }]));
  await page.route("**/rest/v1/erp_item_categories*", async route => {
    if (route.request().method() !== "OPTIONS") categoryReads += 1;
    await rows(route, [{
      id: "category-secret-qa-001", company_id: COMPANY_ID, category_code: "SECRET",
      category_name: "بيانات لا يجب عرضها", activity_code: "Act01", parent_id: null,
      is_active: true, show_in_app: true
    }]);
  });

  await openMenuItem(page, "المخازن", "فئات الأصناف");
  await expect(page.getByRole("alert")).toContainText("لا تملك صلاحية عرض فئات الأصناف");
  await expect(page.getByText("بيانات لا يجب عرضها", { exact: true })).toHaveCount(0);
  expect(categoryReads).toBe(0);
});
