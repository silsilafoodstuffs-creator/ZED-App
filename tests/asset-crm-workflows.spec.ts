import { expect, test } from "@playwright/test";
import { loginAsAdmin } from "./helpers/auth";

const companyId = "47278c99-7743-4dd4-9ce6-d11f28e02504";
const corsHeaders = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "GET, POST, PATCH, DELETE, OPTIONS",
  "access-control-allow-headers": "authorization, apikey, content-type, x-client-info, accept, accept-profile, content-profile, prefer, range, range-unit, x-upsert",
  "access-control-expose-headers": "content-range, x-total-count"
};

async function openScreen(page: import("@playwright/test").Page, group: string, section: string, item: string) {
  const main = page.locator(".nav-main-toggle").filter({ hasText: group }).first();
  if ((await main.getAttribute("aria-expanded")) !== "true") await main.click();
  const navGroup = page.locator(".nav-group").filter({ has: main }).first();
  const sub = navGroup.locator(".nav-subgroup-toggle").filter({ hasText: section }).first();
  if ((await sub.getAttribute("aria-expanded")) !== "true") await sub.click();
  await navGroup.locator(".nav-item").filter({ hasText: new RegExp(`^${item}$`) }).first().click();
}

test("asset movement approval is explicit and CRM status audit is not duplicated", async ({ page }) => {
  await loginAsAdmin(page);

  let movement: Record<string, any> = {
    id: "asset-movement-1",
    company_id: companyId,
    asset_id: "asset-1",
    movement_type: "transfer",
    movement_date: "2026-12-22",
    from_location: "المخزن",
    to_location: "المعرض",
    from_custodian: null,
    to_custodian: "مسؤول العهدة",
    condition_note: "سليم",
    reference: "MOVE-01",
    status: "draft",
    approved_by: null,
    approved_at: null,
    created_at: "2026-12-22T10:00:00.000Z"
  };
  let ticket: Record<string, any> = {
    id: "ticket-1",
    company_id: companyId,
    ticket_code: "TCK-01",
    subject: "مشكلة في التسليم",
    description: "تأخر التوصيل",
    party_id: "party-1",
    lead_id: null,
    channel: "phone",
    category: "delivery",
    priority: "normal",
    status: "open",
    team_name: "خدمة العملاء",
    assigned_to: null,
    first_response_due_at: null,
    resolution_due_at: null,
    first_responded_at: null,
    resolved_at: null,
    closed_at: null,
    satisfaction_score: null,
    resolution: null,
    created_at: "2026-12-22T09:00:00.000Z"
  };
  let movementPatch: Record<string, any> | null = null;
  let ticketPatch: Record<string, any> | null = null;
  let triggerStatusEvents = 0;
  const clientStatusEvents: Record<string, any>[] = [];

  await page.route("**/rest/v1/**", async route => {
    const request = route.request();
    if (request.method() === "OPTIONS") {
      await route.fulfill({ status: 204, headers: corsHeaders });
      return;
    }
    const url = new URL(request.url());
    const table = url.pathname.split("/").pop() || "";

    if (table === "erp_asset_movements" && request.method() === "PATCH") {
      movementPatch = request.postDataJSON() as Record<string, any>;
      movement = { ...movement, ...movementPatch };
      await route.fulfill({ status: 200, contentType: "application/json", headers: corsHeaders, body: JSON.stringify({ id: movement.id }) });
      return;
    }
    if (table === "erp_service_tickets" && request.method() === "PATCH") {
      ticketPatch = request.postDataJSON() as Record<string, any>;
      if (ticketPatch.status && ticketPatch.status !== ticket.status) triggerStatusEvents += 1;
      ticket = { ...ticket, ...ticketPatch };
      await route.fulfill({ status: 200, contentType: "application/json", headers: corsHeaders, body: JSON.stringify({ id: ticket.id }) });
      return;
    }
    if (table === "erp_service_ticket_events" && request.method() === "POST") {
      clientStatusEvents.push(request.postDataJSON() as Record<string, any>);
      await route.fulfill({ status: 201, contentType: "application/json", headers: corsHeaders, body: JSON.stringify({ id: `client-event-${clientStatusEvents.length}` }) });
      return;
    }

    let data: unknown[] = [];
    if (table === "erp_asset_movements") data = [movement];
    else if (table === "erp_fixed_assets") data = [{ id: "asset-1", company_id: companyId, name: "أصل الاختبار" }];
    else if (table === "erp_service_tickets") data = [ticket];
    else if (table === "erp_parties") data = [{ id: "party-1", party_name: "عميل الاختبار" }];
    else if (table === "erp_crm_leads") data = [];

    await route.fulfill({
      status: 200,
      contentType: "application/json",
      headers: { ...corsHeaders, "content-range": `0-${Math.max(0, data.length - 1)}/${data.length}` },
      body: JSON.stringify(data)
    });
  });

  // Asset movement: status changes only through the explicit action, and the server trigger applies its effect.
  page.on("dialog", dialog => dialog.accept());
  await openScreen(page, "الإدارة المالية", "حركات", "حركات الأصول");
  await expect(page.getByRole("heading", { name: "حركات الأصول والعهد والصيانة" })).toBeVisible();
  await page.getByRole("button", { name: "اعتماد الحركة" }).click();
  await expect.poll(() => movement.status).toBe("approved");
  expect(movementPatch).toMatchObject({ status: "approved", approved_by: expect.any(String), approved_at: expect.any(String) });
  await expect(page.getByRole("cell", { name: "معتمد" })).toBeVisible();

  // CRM: the database status trigger records one status_change event; the client must not insert a duplicate.
  await openScreen(page, "علاقات العملاء", "حركات", "شكاوى وملاحظات العملاء");
  await expect(page.getByRole("heading", { name: "تذاكر خدمة العملاء والشكاوى" })).toBeVisible();
  const row = page.locator("tbody tr").filter({ hasText: "TCK-01" });
  await row.getByRole("button", { name: "تعديل" }).click();
  const dialog = page.getByRole("dialog", { name: /تحرير/ });
  await dialog.getByLabel("الحالة").selectOption("in_progress");
  await dialog.getByRole("button", { name: "حفظ" }).click();
  await expect.poll(() => ticket.status).toBe("in_progress");
  expect(ticketPatch?.status).toBe("in_progress");
  expect(triggerStatusEvents).toBe(1);
  expect(clientStatusEvents).toHaveLength(0);
});
