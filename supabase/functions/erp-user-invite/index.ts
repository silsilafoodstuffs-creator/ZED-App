import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const allowedOrigins = new Set([
  "https://silsilafoodstuffs-creator.github.io",
  "http://localhost:5173",
  "http://127.0.0.1:5173",
]);
const responseHeaders = (origin: string | null) => ({
  "Access-Control-Allow-Origin": origin && allowedOrigins.has(origin) ? origin : "null",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Max-Age": "86400",
  "Vary": "Origin",
  "Content-Type": "application/json; charset=utf-8",
  "Cache-Control": "no-store",
});
const reply = (status: number, body: unknown, origin: string | null) =>
  new Response(JSON.stringify(body), { status, headers: responseHeaders(origin) });

Deno.serve(async (req: Request) => {
  const origin = req.headers.get("origin");
  if (req.method === "OPTIONS") return new Response("ok", { headers: responseHeaders(origin) });
  if (req.method !== "POST") return reply(405, { error: "method_not_allowed" }, origin);
  if (!origin || !allowedOrigins.has(origin)) return reply(403, { error: "origin_not_allowed" }, origin);

  const authorization = req.headers.get("Authorization") ?? "";
  const token = authorization.replace(/^Bearer\s+/i, "").trim();
  if (!token) return reply(401, { error: "authentication_required" }, origin);

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !anonKey || !serviceKey) return reply(503, { error: "server_not_configured" }, origin);

  const callerClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: `Bearer ${token}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: callerData, error: callerError } = await callerClient.auth.getUser(token);
  if (callerError || !callerData.user) return reply(401, { error: "invalid_session" }, origin);

  let body: Record<string, unknown>;
  try {
    const raw = await req.text();
    if (raw.length > 12000) return reply(413, { error: "payload_too_large" }, origin);
    body = JSON.parse(raw);
  } catch {
    return reply(400, { error: "invalid_json" }, origin);
  }

  const action = String(body.action ?? "invite").trim();
  const companyId = String(body.company_id ?? "").trim();
  const erpUserId = String(body.erp_user_id ?? "").trim();
  if (!companyId || !erpUserId || !["invite", "set_password"].includes(action)) {
    return reply(400, { error: "invalid_input", message: "تحقق من الشركة والمستخدم ونوع العملية." }, origin);
  }

  const admin = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: callerMembership, error: membershipError } = await admin
    .from("erp_company_members")
    .select("member_role,is_active")
    .eq("company_id", companyId)
    .eq("user_id", callerData.user.id)
    .eq("is_active", true)
    .maybeSingle();
  if (membershipError) return reply(503, { error: "membership_check_failed" }, origin);
  const allowedCallerRoles = action === "set_password" ? ["owner", "admin", "manager"] : ["owner", "admin"];
  if (!callerMembership || !allowedCallerRoles.includes(callerMembership.member_role)) {
    return reply(403, { error: "insufficient_company_role" }, origin);
  }

  const { data: erpUser, error: erpUserError } = await admin
    .from("erp_users")
    .select("id,auth_user_id,is_active,user_type_id,name_ar")
    .eq("id", erpUserId)
    .eq("company_id", companyId)
    .maybeSingle();
  if (erpUserError) return reply(503, { error: "erp_user_lookup_failed" }, origin);
  if (!erpUser || !erpUser.is_active) return reply(404, { error: "active_erp_user_not_found" }, origin);

  if (action === "set_password") {
    const password = String(body.password ?? "");
    if (!erpUser.auth_user_id) return reply(409, { error: "auth_account_not_linked", message: "اربط حساب الدخول بالمستخدم أولًا." }, origin);
    if (password.length < 8 || password.length > 128) return reply(400, { error: "invalid_password", message: "كلمة المرور يجب أن تكون بين 8 و128 حرفًا." }, origin);
    const { error: authPasswordError } = await admin.auth.admin.updateUserById(erpUser.auth_user_id, { password });
    if (authPasswordError) return reply(502, { error: "auth_password_update_failed", message: authPasswordError.message }, origin);
    const { error: legacyPasswordError } = await callerClient.rpc("set_erp_user_password", {
      p_user_id: erpUserId,
      p_password: password,
    });
    if (legacyPasswordError) {
      return reply(500, { error: "legacy_password_sync_failed", message: "تم تحديث كلمة مرور حساب الدخول، لكن تعذرت مزامنة كلمة المرور في سجل ERP: " + legacyPasswordError.message }, origin);
    }
    return reply(200, { success: true, message: "تم تحديث كلمة مرور حساب الدخول ومزامنة سجل ERP." }, origin);
  }

  const email = String(body.email ?? "").trim().toLowerCase();
  const displayName = String(body.display_name ?? "").trim().slice(0, 120);
  const memberRole = String(body.member_role ?? "viewer").trim();
  const allowedRoles = new Set(["admin", "accountant", "manager", "operator", "viewer"]);
  if (!/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(email) || !displayName || !allowedRoles.has(memberRole)) {
    return reply(400, { error: "invalid_input", message: "تحقق من البريد الإلكتروني واسم المستخدم ودور العضوية." }, origin);
  }

  let authUserId = erpUser.auth_user_id as string | null;
  let invited = false;
  if (authUserId) {
    const { data: existingAuth, error: existingAuthError } = await admin.auth.admin.getUserById(authUserId);
    if (existingAuthError || existingAuth.user?.email?.toLowerCase() !== email) {
      return reply(409, { error: "erp_user_already_linked", message: "المستخدم مرتبط بحساب دخول مختلف." }, origin);
    }
  } else {
    let existingAuthUser: { id: string; email?: string } | null = null;
    for (let page = 1; page <= 50; page++) {
      const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 1000 });
      if (error) return reply(503, { error: "auth_directory_lookup_failed" }, origin);
      const match = data.users.find(user => user.email?.toLowerCase() === email);
      if (match) { existingAuthUser = { id: match.id, email: match.email }; break; }
      if (data.users.length < 1000) break;
    }

    if (existingAuthUser) {
      authUserId = existingAuthUser.id;
    } else {
      const { data, error } = await admin.auth.admin.inviteUserByEmail(email, {
        data: { full_name: displayName },
      });
      if (error || !data.user) {
        return reply(502, { error: "invite_failed", message: error?.message ?? "تعذر إرسال الدعوة." }, origin);
      }
      authUserId = data.user.id;
      invited = true;
    }

    const { data: linked, error: linkError } = await admin
      .from("erp_users")
      .update({ auth_user_id: authUserId, updated_at: new Date().toISOString() })
      .eq("id", erpUserId)
      .eq("company_id", companyId)
      .is("auth_user_id", null)
      .select("id")
      .maybeSingle();
    if (linkError || !linked) return reply(409, { error: "erp_user_link_failed", message: "تم تجهيز حساب الدخول لكن تعذر ربطه بسجل المستخدم." }, origin);
  }

  const { error: memberUpsertError } = await admin
    .from("erp_company_members")
    .upsert({
      company_id: companyId,
      user_id: authUserId,
      member_role: memberRole,
      is_active: true,
    }, { onConflict: "company_id,user_id" });
  if (memberUpsertError) return reply(500, { error: "membership_save_failed", message: "تم ربط الحساب لكن تعذر حفظ عضوية المنشأة." }, origin);

  // The existing membership-sync trigger may normalize the ERP user type from member_role.
  // Restore the type and display name selected on the ERP user record after that trigger runs.
  const { error: restoreUserError } = await admin
    .from("erp_users")
    .update({ user_type_id: erpUser.user_type_id, name_ar: displayName, updated_at: new Date().toISOString() })
    .eq("id", erpUserId)
    .eq("company_id", companyId);
  if (restoreUserError) return reply(500, { error: "erp_user_restore_failed", message: "تم حفظ العضوية لكن تعذر استكمال بيانات سجل المستخدم." }, origin);

  const { error: profileError } = await admin
    .from("erp_company_member_profiles")
    .upsert({
      company_id: companyId,
      user_id: authUserId,
      display_name: displayName,
      updated_at: new Date().toISOString(),
    }, { onConflict: "company_id,user_id" });
  if (profileError) return reply(500, { error: "member_profile_save_failed", message: "تم حفظ العضوية لكن تعذر حفظ ملف العضو." }, origin);

  return reply(200, {
    success: true,
    auth_user_id: authUserId,
    invited,
    message: "تم ربط سجل المستخدم بحساب الدخول وحفظ عضويته.",
  }, origin);
});

// This helper intentionally keeps the final response independent of Auth user enumeration details.
function existingAuthUserIdPlaceholder(): boolean { return false; }
