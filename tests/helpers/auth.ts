import type { Page } from "@playwright/test";

const COMPANY_ID = "47278c99-7743-4dd4-9ce6-d11f28e02504";
const ADMIN_ID = "f5fcb7b2-b76d-4098-b0b1-3e37ea8e07c4";
const ADMIN_TYPE_ID = "e42afa79-69fe-4d83-a7f0-ea1e3e0019f5";
const MAIN_BRANCH_ID = "be0fcecd-e175-4d47-b48e-cbc3f8737c53";
const corsHeaders = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET, POST, PATCH, DELETE, OPTIONS",
  "access-control-allow-headers": "authorization, apikey, content-type, x-client-info, accept, accept-profile, content-profile, prefer, range, range-unit, x-upsert",
  "access-control-expose-headers": "content-range, x-total-count"
};

export async function loginAsAdmin(page: Page) {
  await page.route("**/auth/v1/token*", async route => {
    if (route.request().method() === "OPTIONS") {
      await route.fulfill({ status: 204, headers: corsHeaders });
      return;
    }
    await route.fulfill({
      status: 200,
      headers: corsHeaders,
      contentType: "application/json",
      body: JSON.stringify({
        access_token: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJmNWZjYjdiMi1iNzZkLTQwOTgtYjBiMS0zZTM3ZWE4ZTA3YzQiLCJyb2xlIjoiYXV0aGVudGljYXRlZCIsImF1ZCI6ImF1dGhlbnRpY2F0ZWQiLCJleHAiOjQxMDI0NDQ4MDAsImlhdCI6MTc2MDAwMDAwMCwiZW1haWwiOiJhdHR5bWFuYXR0eUBnbWFpbC5jb20ifQ.mock-signature",
        token_type: "bearer",
        expires_in: 3600,
        refresh_token: "mock-admin-refresh-token",
        user: {
          id: ADMIN_ID,
          aud: "authenticated",
          role: "authenticated",
          email: "attymanatty@gmail.com",
          email_confirmed_at: "2026-10-21T19:41:49.116Z",
          app_metadata: { provider: "email", providers: ["email"] },
          user_metadata: { full_name: "ادمن" },
          created_at: "2026-10-21T19:41:49.116Z",
          updated_at: "2026-12-15T00:00:00.000Z"
        }
      })
    });
  });

  await page.route("**/auth/v1/logout*", async route => {
    await route.fulfill({ status: 204, headers: corsHeaders });
  });

  await page.route("**/rest/v1/**", async route => {
    if (route.request().method() === "OPTIONS") {
      await route.fulfill({ status: 204, headers: corsHeaders });
      return;
    }
    const url = new URL(route.request().url());
    const table = url.pathname.split("/").pop() || "";
    let data: unknown[] = [];

    if (table === "activity_types") {
      data = [{ id: "activity-food", code: "Act01", name: "مواد غذائية ومنظفات", name_en: null, sort_order: 1, is_active: true, show_in_app: true }];
    } else if (table === "erp_user_types" && url.searchParams.has("id")) {
      data = [{ id: ADMIN_TYPE_ID, name_ar: "ادمن", name_en: null, type_code: 1, type_code_display: "01", description: "مدير النظام", is_active: true, show_at_login: false }];
    } else if (table === "erp_user_types") {
      data = [
        { id: ADMIN_TYPE_ID, type_code: 1, type_code_display: "01", name_ar: "ادمن", name_en: null, description: "مدير النظام", is_active: true, show_at_login: false },
        { id: "fe33721a-3aa3-42f9-84f5-64013a47f943", type_code: 2, type_code_display: "02", name_ar: "مورد", name_en: null, description: "مورد", is_active: true, show_at_login: true },
        { id: "2424e7c8-3d5d-4649-a769-537693132c46", type_code: 3, type_code_display: "03", name_ar: "عميل", name_en: null, description: "عميل", is_active: true, show_at_login: true }
      ];
    } else if (table === "erp_company_members") {
      data = [
        { user_id: ADMIN_ID, company_id: COMPANY_ID, member_role: "owner", is_active: true },
        { user_id: "6999bcf9-0680-4282-810b-5e12178d874d", company_id: COMPANY_ID, member_role: "owner", is_active: true }
      ];
    } else if (table === "erp_companies") {
      data = [{ id: COMPANY_ID, legal_name: "شركة اختبار", trade_name: "شركة اختبار" }];
    } else if (table === "erp_users") {
      if (url.searchParams.get("auth_user_id") === `eq.${ADMIN_ID}`) {
        data = [{ id: "794d967b-c1d3-4b46-a284-62f44ac51b6b", auth_user_id: ADMIN_ID, user_code: "Usr0100001", name_ar: "ادمن", is_active: true, user_type_id: ADMIN_TYPE_ID, classification_id: null, primary_activity_code: "Act01", employee_id: null }];
      } else {
        data = [
          { id: "794d967b-c1d3-4b46-a284-62f44ac51b6b", auth_user_id: ADMIN_ID, user_code: "Usr0100001", name_ar: "ادمن", is_active: true, user_type_id: ADMIN_TYPE_ID, classification_id: null, primary_activity_code: "Act01", employee_id: null },
          { id: "0c2c7960-c84a-4c70-b23d-e07110e64c67", auth_user_id: "6999bcf9-0680-4282-810b-5e12178d874d", user_code: "Usr0200001", name_ar: "سلسلة", is_active: true, user_type_id: "fe33721a-3aa3-42f9-84f5-64013a47f943", classification_id: null, primary_activity_code: "Act01", employee_id: null },
          { id: "a268e853-2c52-473b-9f85-17e52a07d2d1", auth_user_id: "1e85ee71-2530-4802-8087-cae26d82b5be", user_code: "Usr0300001", name_ar: "عايز وظيفة", is_active: true, user_type_id: "2424e7c8-3d5d-4649-a769-537693132c46", classification_id: null, primary_activity_code: "Act01", employee_id: null }
        ];
      }
    } else if (table === "erp_company_member_profiles") {
      data = [
        { user_id: ADMIN_ID, display_name: "ادمن", job_title: null, branch_id: MAIN_BRANCH_ID, permission_template_id: "10d569e6-d0db-468d-b554-9c498a04e522" },
        { user_id: "6999bcf9-0680-4282-810b-5e12178d874d", display_name: "سلسلة", job_title: null, branch_id: MAIN_BRANCH_ID, permission_template_id: null }
      ];
    } else if (table === "erp_permission_templates") {
      data = [
        { id: "10d569e6-d0db-468d-b554-9c498a04e522", template_code_display: "Tpl00001", name_ar: "مدير النظام", is_active: true },
        { id: "5a00e67f-7f08-44f5-ac6a-6fe33cdc7c9c", template_code_display: "Tpl00002", name_ar: "موظف إداري", is_active: true }
      ];
    } else if (table === "erp_branches") {
      data = [{ id: MAIN_BRANCH_ID, branch_code: "002", branch_name: "فرع الجيزة", is_active: true }];
    }

    await route.fulfill({
      status: 200,
      contentType: "application/json",
      headers: { ...corsHeaders, "content-range": `0-${Math.max(0, data.length - 1)}/${data.length}` },
      body: JSON.stringify(data)
    });
  });

  await page.goto("/");
  await page.locator('.login-form input[type="email"]').fill("attymanatty@gmail.com");
  await page.locator('.login-form input[type="password"]').fill("Test-Password-123!");
  await page.getByRole("button", { name: "تسجيل الدخول" }).click({ timeout: 10000 });
  try {
    await page.locator(".topbar").waitFor({ timeout: 10000 });
  } catch {
    const message = await page.locator(".login-message").textContent().catch(() => "لم تظهر رسالة دخول.");
    throw new Error("تعذر إكمال جلسة الأدمن الاختبارية: " + (message || "لم تظهر مساحة العمل."));
  }
}


const SUPPLIER_ID = "6999bcf9-0680-4282-810b-5e12178d874d";
const SUPPLIER_TYPE_ID = "fe33721a-3aa3-42f9-84f5-64013a47f943";

export async function attemptNonAdminLogin(page: Page, selectedActivity: string, selectedType: string) {
  await page.route("**/auth/v1/token*", async route => {
    if (route.request().method() === "OPTIONS") {
      await route.fulfill({ status: 204, headers: corsHeaders });
      return;
    }
    await route.fulfill({
      status: 200,
      headers: corsHeaders,
      contentType: "application/json",
      body: JSON.stringify({
        access_token: "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiI2OTk5YmNmOS0wNjgwLTQyODItODEwYi01ZTEyMTc4ZDc4NGQiLCJyb2xlIjoiYXV0aGVudGljYXRlZCIsImF1ZCI6ImF1dGhlbnRpY2F0ZWQiLCJleHAiOjQxMDI0NDgwMDAsImlhdCI6MTc2MDAwMDAwMCwiZW1haWwiOiJzdXBwbGllckBleGFtcGxlLmNvbSJ9.mock-signature",
        token_type: "bearer",
        expires_in: 3600,
        refresh_token: "mock-supplier-refresh-token",
        user: {
          id: SUPPLIER_ID,
          aud: "authenticated",
          role: "authenticated",
          email: "supplier@example.com",
          email_confirmed_at: "2026-10-21T19:41:49.116Z",
          app_metadata: { provider: "email", providers: ["email"] },
          user_metadata: { full_name: "مورد اختبار" },
          created_at: "2026-10-21T19:41:49.116Z",
          updated_at: "2026-12-15T00:00:00.000Z"
        }
      })
    });
  });
  await page.route("**/auth/v1/logout*", async route => {
    await route.fulfill({ status: 204, headers: corsHeaders });
  });
  await page.route("**/rest/v1/**", async route => {
    if (route.request().method() === "OPTIONS") {
      await route.fulfill({ status: 204, headers: corsHeaders });
      return;
    }
    const url = new URL(route.request().url());
    const table = url.pathname.split("/").pop() || "";
    let data: unknown[] = [];
    if (table === "activity_types") {
      data = [
        { id: "activity-food", code: "Act01", name: "مواد غذائية ومنظفات", is_active: true, show_in_app: true },
        { id: "activity-clothes", code: "Act02", name: "ملابس واكسسوارات", is_active: true, show_in_app: true }
      ];
    } else if (table === "erp_user_types" && url.searchParams.has("id")) {
      data = [{ id: SUPPLIER_TYPE_ID, name_ar: "مورد", type_code: 2, is_active: true, show_at_login: true }];
    } else if (table === "erp_user_types") {
      data = [
        { id: SUPPLIER_TYPE_ID, name_ar: "مورد", type_code: 2, is_active: true, show_at_login: true },
        { id: "2424e7c8-3d5d-4649-a769-537693132c46", name_ar: "عميل", type_code: 3, is_active: true, show_at_login: true }
      ];
    } else if (table === "erp_users") {
      data = [{ id: "0c2c7960-c84a-4c70-b23d-e07110e64c67", auth_user_id: SUPPLIER_ID, user_code: "Usr0200001", name_ar: "مورد اختبار", is_active: true, user_type_id: SUPPLIER_TYPE_ID, primary_activity_code: "Act01" }];
    }
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      headers: { ...corsHeaders, "content-range": `0-${Math.max(0, data.length - 1)}/${data.length}` },
      body: JSON.stringify(data)
    });
  });

  await page.goto("/");
  await expect(page.getByLabel("نوع النشاط")).toBeVisible();
  await expect(page.getByLabel("نوع المستخدم")).toBeVisible();
  await expect(page.getByLabel("نوع النشاط")).toHaveValue(selectedActivity === "Act02" ? "Act02" : "Act01");
  await page.getByLabel("نوع النشاط").selectOption(selectedActivity);
  await page.getByLabel("نوع المستخدم").selectOption(selectedType);
  await page.locator('.login-form input[type="email"]').fill("supplier@example.com");
  await page.locator('.login-form input[type="password"]').fill("Test-Password-123!");
  await page.getByRole("button", { name: "تسجيل الدخول" }).click();
}
