import { createContext, useContext, useEffect, useState, type ReactNode, type FormEvent } from "react";
import type { Session } from "@supabase/supabase-js";
import { ArrowLeft, Eye, EyeOff, LockKeyhole, Mail, ShieldCheck, Building2 } from "lucide-react";
import { isSupabaseConfigured, supabase } from "./supabase";
import { assertPasswordNotBreached, isStrongPassword } from "./lib/passwordSecurity";
import zed_LOGO, { ZED_LOGO_WHITE } from "./brand";

type Company = { id: string; name: string; role: string };
type AuthContextValue = { signOut: () => Promise<boolean> };
const AuthContext = createContext<AuthContextValue | null>(null);
export const useAuth = () => useContext(AuthContext);
type ActivityOption = { code: string; name: string };
type UserTypeOption = { id: string; name: string; typeCode: number };

export default function AuthGate({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [companies, setCompanies] = useState<Company[]>([]);
  const [companyId, setCompanyId] = useState("");
  const [editDirty, setEditDirty] = useState(false);
  const [pendingCompanyId, setPendingCompanyId] = useState("");
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [email, setEmail] = useState(() => { try { return localStorage.getItem("zed-login-email") || ""; } catch { return ""; } });
  const [rememberMe, setRememberMe] = useState(() => { try { return localStorage.getItem("zed-remember-login") === "true"; } catch { return false; } });
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [recoveryMode, setRecoveryMode] = useState(false);
  const [recoveryPassword, setRecoveryPassword] = useState("");
  const [recoveryConfirm, setRecoveryConfirm] = useState("");
  const [recoveryBusy, setRecoveryBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [activities, setActivities] = useState<ActivityOption[]>([]);
  const [activity, setActivity] = useState(() => { try { return localStorage.getItem("zed-login-activity") || ""; } catch { return ""; } });
  const [userTypes, setUserTypes] = useState<UserTypeOption[]>([]);
  const [accountType, setAccountType] = useState(() => { try { return localStorage.getItem("zed-login-account-type") || ""; } catch { return ""; } });
  const [registerMode, setRegisterMode] = useState<"user" | null>(null);
  const [registerKind, setRegisterKind] = useState<"join_activity" | "new_activity">("join_activity");
  const [registerActivityName, setRegisterActivityName] = useState("");
  const [registerBusy, setRegisterBusy] = useState(false);
  const [registerError, setRegisterError] = useState("");
  const [registerName, setRegisterName] = useState("");
  const [registerEmail, setRegisterEmail] = useState("");
  const [registerPhone, setRegisterPhone] = useState("");
  const [registerPassword, setRegisterPassword] = useState("");
  const [registerConfirm, setRegisterConfirm] = useState("");
  const [registerActivity, setRegisterActivity] = useState("");
  const [registerAccountType, setRegisterAccountType] = useState("");
  const [showRegisterPassword, setShowRegisterPassword] = useState(false);
  const [showRegisterConfirm, setShowRegisterConfirm] = useState(false);

  useEffect(() => {
    const client = supabase;
    if (!client) return;
    let alive = true;
    const loadLoginCatalogs = async () => {
      const [activityResult, userTypeResult] = await Promise.all([
        client.from("activity_types").select("id,code,name,name_en,sort_order,is_active,show_in_app").eq("is_active", true).eq("show_in_app", true).order("code", { ascending: true }),
        client.from("erp_user_types").select("id,name_ar,name_en,type_code").eq("is_active", true).eq("show_at_login", true).order("type_code", { ascending: true }),
      ]);
      if (!alive) return;
      if (!activityResult.error) {
        const rows = (activityResult.data || []).map((row: any) => ({ code: String(row.code || "").trim(), name: String(row.name || "").trim() })).filter((row: ActivityOption) => row.code && row.name);
        setActivities(rows);
        if (rows.length && !rows.some((row: ActivityOption) => row.code === activity)) setActivity(rows[0].code);
      }
      if (!userTypeResult.error) {
        const options = (userTypeResult.data || []).map((row: any) => ({ id: String(row.id || ""), name: String(row.name_ar || "").trim(), typeCode: Number(row.type_code || 0) })).filter((row: UserTypeOption) => row.id && row.name);
        setUserTypes(options);
        if (options.length && !options.some((row: UserTypeOption) => row.name === accountType)) setAccountType(options[0].name);
      }
    };
    void loadLoginCatalogs();
    return () => { alive = false; };
  }, []);

  const loadCompanies = async (current: Session) => {
    const client = supabase;
    if (!client) return false;
    setBusy(true);
    const { data: memberships, error } = await client
      .from("erp_company_members")
      .select("company_id,member_role")
      .eq("user_id", current.user.id)
      .eq("is_active", true);
    if (error) {
      setMessage("تعذر تحميل عضوية المنشأة: " + error.message);
      setBusy(false);
      return false;
    }
    const { data: ownErpUsers, error: ownErpUsersError } = await client
      .from("erp_users")
      .select("company_id,user_type_id")
      .eq("auth_user_id", current.user.id)
      .eq("is_active", true);
    if (ownErpUsersError) {
      setMessage("تعذر التحقق من نوع المستخدم: " + ownErpUsersError.message);
      setBusy(false);
      return false;
    }
    const ownTypeIds = [...new Set((ownErpUsers || []).map((u: any) => u.user_type_id).filter(Boolean))];
    const { data: ownTypes, error: ownTypesError } = ownTypeIds.length
      ? await client.from("erp_user_types").select("id,company_id,name_ar,is_active").in("id", ownTypeIds)
      : { data: [], error: null };
    if (ownTypesError) {
      setMessage("تعذر التحقق من نوع المستخدم: " + ownTypesError.message);
      setBusy(false);
      return false;
    }
    const adminTypeIds = new Set((ownTypes || [])
      .filter((t: any) => t.is_active === true && /^(admin|administrator|ادمن|أدمن|مدير\s*النظام|مسؤول\s*النظام)$/i.test(String(t.name_ar || "").trim()))
      .map((t: any) => t.id));
    const adminCompanyIds = new Set((ownErpUsers || [])
      .filter((u: any) => adminTypeIds.has(u.user_type_id))
      .map((u: any) => u.company_id));
    const ids = [...new Set([
      ...(memberships || []).map((m: any) => m.company_id),
      ...adminCompanyIds,
    ])];
    if (!ids.length) {
      setMessage("تم التحقق من الحساب، لكنه غير مرتبط بعضوية نشطة أو بنوع مستخدم أدمن في منشأة ERP.");
      setBusy(false);
      return false;
    }
    const { data: orgs, error: orgError } = await client
      .from("erp_companies")
      .select("id,legal_name,trade_name")
      .in("id", ids);
    if (orgError) {
      setMessage("تعذر تحميل بيانات المنشأة: " + orgError.message);
      setBusy(false);
      return false;
    }
    const choices = (orgs || []).map((org: any) => ({
      id: org.id,
      name: org.trade_name || org.legal_name,
      role: adminCompanyIds.has(org.id) ? "admin" : (memberships || []).find((m: any) => m.company_id === org.id)?.member_role || "viewer",
    }));
    setCompanies(choices);
    const chosen = choices.find((c) => c.id === companyId) || choices[0];
    setCompanyId(chosen.id);
    sessionStorage.setItem("zed-company-id", chosen.id);
    sessionStorage.setItem("zed-user-id", current.user.id);
    const metadata = current.user.user_metadata || {};
    const profileName = String(metadata.full_name || metadata.name || metadata.display_name || "").trim();
    if (profileName) sessionStorage.setItem("zed-user-name", profileName);
    else sessionStorage.removeItem("zed-user-name");
    const profileAvatar = String(metadata.avatar_url || metadata.picture || metadata.avatar || "").trim();
    if (profileAvatar) sessionStorage.setItem("zed-user-avatar", profileAvatar);
    else sessionStorage.removeItem("zed-user-avatar");
    sessionStorage.setItem("zed-member-role", chosen.role);
    const [{ data: erpProfile }, { data: memberProfile }] = await Promise.all([
      client.from("erp_users").select("user_type_id,name_ar").eq("auth_user_id", current.user.id).eq("company_id", chosen.id).eq("is_active", true).maybeSingle(),
      client.from("erp_company_member_profiles").select("display_name").eq("user_id", current.user.id).eq("company_id", chosen.id).maybeSingle(),
    ]);
    const resolvedName = String(erpProfile?.name_ar || memberProfile?.display_name || metadata.full_name || metadata.name || metadata.display_name || current.user.email?.split("@")[0] || "").trim();
    if (resolvedName) sessionStorage.setItem("zed-user-name", resolvedName);
    else sessionStorage.removeItem("zed-user-name");
    let isPlatformAdmin = false;
    let typeName = "";
    if (erpProfile?.user_type_id) {
      const { data: typeProfile } = await client.from("erp_user_types")
        .select("name_ar").eq("id", erpProfile.user_type_id).maybeSingle();
      typeName = String(typeProfile?.name_ar || "").toLowerCase().replace(/\s+/g, "");
      isPlatformAdmin = /admin|ادمن|أدمن|مديرالنظام|مسؤولالنظام/.test(typeName);
    }
    const isPrimaryAdminEmail = Boolean(erpProfile) && String(current.user.email || "").trim().toLowerCase() === "attymanatty@gmail.com" && /admin|ادمن|أدمن|مديرالنظام|مسؤولالنظام/.test(typeName);
    isPlatformAdmin = isPrimaryAdminEmail || isPlatformAdmin;
    if (isPlatformAdmin) sessionStorage.setItem("zed-is-platform-admin", "true");
    else sessionStorage.removeItem("zed-is-platform-admin");
    setBusy(false);
    return true;
  };

  useEffect(() => {
    const client = supabase;
    if (!client) {
      sessionStorage.removeItem("zed-is-platform-admin");
      sessionStorage.removeItem("zed-member-role");
      sessionStorage.removeItem("zed-company-id");
      sessionStorage.removeItem("zed-user-id");
      sessionStorage.removeItem("zed-user-name");
      setReady(true);
      return;
    }
    let alive = true;
    client.auth.getSession().then(async ({ data, error }) => {
      if (!alive) return;
      if (error) setMessage(error.message);
      if (data.session) {
        setSession(data.session);
        const ok = await loadCompanies(data.session);
        if (!alive) return;
        if (!ok) await client.auth.signOut();
      } else {
        // Never let stale sessionStorage roles survive an expired or absent Supabase session.
        sessionStorage.removeItem("zed-is-platform-admin");
        sessionStorage.removeItem("zed-member-role");
        sessionStorage.removeItem("zed-company-id");
        sessionStorage.removeItem("zed-user-id");
        sessionStorage.removeItem("zed-user-name");
      }
      setReady(true);
    }).catch((error) => {
      if (alive) {
        setMessage(error instanceof Error ? error.message : "تعذر استعادة جلسة الدخول.");
        setReady(true);
      }
    });
    return () => { alive = false; };
  }, []);

  useEffect(() => {
    const client = supabase;
    if (!client) return;
    const { data: { subscription } } = client.auth.onAuthStateChange((event, nextSession) => {
      if (event === "PASSWORD_RECOVERY") {
        setSession(nextSession);
        setRecoveryMode(true);
        setRecoveryPassword("");
        setRecoveryConfirm("");
        setMessage("");
      }
    });
    return () => subscription.unsubscribe();
  }, []);

  const signIn = async (event: FormEvent) => {
    event.preventDefault();
    const client = supabase;
    if (!client || !isSupabaseConfigured) {
      setMessage("إعداد اتصال Supabase غير مكتمل في بيئة النشر.");
      return;
    }
    setBusy(true);
    setMessage("");
    try {
      if (rememberMe) {
        localStorage.setItem("zed-login-email", email.trim());
        localStorage.setItem("zed-login-activity", activity);
        localStorage.setItem("zed-login-account-type", accountType);
        localStorage.setItem("zed-remember-login", "true");
      } else {
        localStorage.removeItem("zed-login-email");
        localStorage.removeItem("zed-login-activity");
        localStorage.removeItem("zed-login-account-type");
        localStorage.removeItem("zed-remember-login");
      }
      const normalizedEmail = email.trim().toLowerCase();
      let data:any=null;
      let signInError:any=null;
      const direct=await client.auth.signInWithPassword({ email: normalizedEmail, password });
      data=direct.data; signInError=direct.error;
      if(signInError||!data.session||!data.user){
        const aliasResult=await client.functions.invoke("erp-auth-username",{body:{action:"login",identifier:normalizedEmail,password}});
        if(aliasResult.error||!aliasResult.data?.session?.access_token||!aliasResult.data?.session?.refresh_token)throw new Error(aliasResult.data?.message||"اسم الدخول أو كلمة المرور غير صحيحة.");
        const restored=await client.auth.setSession({access_token:aliasResult.data.session.access_token,refresh_token:aliasResult.data.session.refresh_token});
        if(restored.error||!restored.data.session||!restored.data.user)throw restored.error||new Error("تعذر إنشاء جلسة الدخول.");
        data=restored.data;
      }

      // All non-admin users must select the exact activity and user type stored
      // on their active ERP user record. The primary admin email is the only
      // account allowed to bypass these two login selectors.
      const { data: erpProfile, error: profileError } = await client.from("erp_users")
        .select("user_type_id,primary_activity_code")
        .eq("auth_user_id", data.user.id)
        .eq("is_active", true)
        .maybeSingle();
      if (profileError) throw profileError;
      if (!erpProfile) throw new Error("لا يوجد سجل مستخدم ERP نشط مرتبط بهذا الحساب.");

      const primaryAdminEmail = normalizedEmail === "attymanatty@gmail.com" || String(data.user.email||"").toLowerCase() === "attymanatty@gmail.com";
      let registeredType = "";
      if (erpProfile.user_type_id) {
        const { data: typeProfile, error: typeError } = await client.from("erp_user_types")
          .select("name_ar")
          .eq("id", erpProfile.user_type_id)
          .maybeSingle();
        if (typeError) throw typeError;
        registeredType = String(typeProfile?.name_ar || "").trim();
      }
      // Only the designated primary administrator email bypasses the two login selectors.
      // Every other account must match its registered user type and primary activity.
      const normalize = (value: unknown) => String(value ?? "").trim().toLowerCase().replace(/\s+/g, "");
      const isAdmin = primaryAdminEmail && /admin|ادمن|أدمن|مديرالنظام|مسؤولالنظام/.test(normalize(registeredType));

      if (!isAdmin) {
        if (!registeredType || normalize(accountType) !== normalize(registeredType)) {
          throw new Error("نوع المستخدم المختار لا يطابق نوع حسابك المسجل. اختر النوع الصحيح.");
        }
        const registeredActivity = String(erpProfile.primary_activity_code || "").trim();
        if (!registeredActivity || normalize(activity) !== normalize(registeredActivity)) {
          throw new Error("النشاط المختار لا يطابق النشاط الأساسي المسجل لحسابك.");
        }
      }

      setSession(data.session);
      const ok = await loadCompanies(data.session);
      if (!ok) {
        await client.auth.signOut();
        setSession(null);
      }
    } catch (error) {
      await client.auth.signOut();
      setSession(null);
      setMessage("تعذر تسجيل الدخول: " + (error instanceof Error ? error.message : "تحقق من البريد الإلكتروني وكلمة المرور."));
    } finally {
      setBusy(false);
    }
  };

  const normalizePhone = (value: string) => {
    const digits = value.replace(/[٠-٩۰-۹]/g, (digit) => String.fromCharCode(48 + (digit.charCodeAt(0) >= 0x0660 && digit.charCodeAt(0) <= 0x0669 ? digit.charCodeAt(0) - 0x0660 : digit.charCodeAt(0) - 0x06f0))).replace(/[^0-9+]/g, "");
    if (digits.startsWith("+")) return digits;
    if (digits.startsWith("00")) return "+" + digits.slice(2);
    if (digits.startsWith("20")) return "+" + digits;
    if (digits.startsWith("0") && digits.length >= 10) return "+20" + digits.slice(1);
    return "+" + digits;
  };

  const openRegistration = () => {
    setRegisterMode("user");
    setRegisterKind("join_activity");
    setRegisterActivityName("");
    setRegisterError("");
    setRegisterName("");
    setRegisterEmail("");
    setRegisterPhone("");
    setRegisterPassword("");
    setRegisterConfirm("");
    setRegisterActivity(activity || activities[0]?.code || "");
    setRegisterAccountType(userTypes.find((item) => item.name === accountType)?.id || userTypes[0]?.id || "");
  };

  const register = async (event: FormEvent) => {
    event.preventDefault();
    const client = supabase;
    if (!client || !isSupabaseConfigured) { setRegisterError("إعداد اتصال Supabase غير مكتمل."); return; }
    if (!registerMode) return;
    const phoneDigits = registerPhone.replace(/[^0-9٠-٩۰-۹]/g, "");
    const selectedType = userTypes.find((item) => item.id === registerAccountType);
    if (!registerName.trim()) { setRegisterError("اكتب اسم النشاط التجاري أو صاحب الحساب."); return; }
    if (!registerEmail.trim().includes("@") || !registerEmail.trim().includes(".")) { setRegisterError("أدخل بريدًا إلكترونيًا صحيحًا."); return; }
    if (!selectedType) { setRegisterError("اختر نوع المستخدم."); return; }
    if (registerKind === "join_activity" && !registerActivity) { setRegisterError("اختر النشاط القائم الذي تريد الانضمام إليه."); return; }
    if (registerKind === "new_activity" && registerActivityName.trim().length < 2) { setRegisterError("اكتب اسم النشاط الجديد."); return; }
    if (phoneDigits.length < 10 || phoneDigits.length > 15) { setRegisterError("أدخل رقم هاتف صحيحًا من 10 إلى 15 رقمًا."); return; }
    if (!isStrongPassword(registerPassword)) {
      setRegisterError("كلمة المرور يجب أن تحتوي على 12 حرفًا على الأقل، وحرف كبير وصغير ورقم ورمز.");
      return;
    }
    if (registerPassword !== registerConfirm) { setRegisterError("كلمتا المرور غير متطابقتين."); return; }
    setRegisterBusy(true);
    setRegisterError("");
    try {
      await assertPasswordNotBreached(registerPassword);
      const { data, error } = await client.auth.signUp({
        email: registerEmail.trim().toLowerCase(),
        password: registerPassword,
        options: { data: {
          full_name: registerName.trim(),
          contact_phone: normalizePhone(registerPhone),
          account_type: selectedType.name,
          activity_type: registerKind === "join_activity" ? registerActivity : "",
          zed_registration_kind: registerKind,
          zed_registration_name: registerName.trim(),
          zed_registration_phone: normalizePhone(registerPhone),
          zed_registration_activity_code: registerKind === "join_activity" ? registerActivity : null,
          zed_registration_activity_name: registerKind === "new_activity" ? registerActivityName.trim() : null,
          zed_registration_user_type_id: selectedType.id,
          zed_registration_user_type_name: selectedType.name,
        } },
      });
      if (error) throw error;
      if (!data.user) throw new Error("لم يتم إنشاء الحساب. تحقق من البريد الإلكتروني وحاول مرة أخرى.");
      if (data.session) {
        await client.auth.signOut();
        setSession(null);
      }
      setRegisterMode(null);
      setMessage(registerKind === "join_activity"
        ? "تم استلام طلبك. سيصل إلى صاحب المستخدم الرئيسي للنشاط للموافقة أولًا، ثم إلى الإدارة للاعتماد النهائي. ستتمكن من الدخول بعد اعتماد الطلب وتأكيد بريدك الإلكتروني."
        : "تم استلام طلب تسجيل النشاط الجديد. سيُراجع الطلب من الإدارة، وبعد اعتماده ستتمكن من الدخول باستخدام بياناتك.");
    } catch (error) {
      setRegisterError(error instanceof Error ? error.message : "تعذر إرسال طلب التسجيل. حاول مرة أخرى.");
    } finally {
      setRegisterBusy(false);
    }
  };

  const resetPassword = async () => {
    const client = supabase;
    if (!client || !email.trim()) {
      setMessage("اكتب البريد الإلكتروني أولاً.");
      return;
    }
    setBusy(true);
    const redirectTo = window.location.origin + import.meta.env.BASE_URL;
    const { data, error } = await client.functions.invoke("erp-auth-username", { body: { action: "reset", identifier: email.trim(), redirect_to: redirectTo } });
    setMessage(error ? "تعذر إرسال رابط الاستعادة: " + error.message : data?.message || "إذا كان الحساب مسجلًا، فسيصلك رابط استعادة كلمة المرور على البريد المرتبط به.");
    setBusy(false);
  };

  const saveRecoveredPassword = async (event: FormEvent) => {
    event.preventDefault();
    const client = supabase;
    if (!client) { setMessage("اتصال قاعدة البيانات غير متاح."); return; }
    if (!isStrongPassword(recoveryPassword)) { setMessage("كلمة المرور الجديدة يجب أن تحتوي على 12 حرفًا على الأقل، وحرف كبير وصغير ورقم ورمز."); return; }
    if (recoveryPassword !== recoveryConfirm) { setMessage("كلمتا المرور غير متطابقتين."); return; }
    setRecoveryBusy(true);
    setMessage("");
    try {
      await assertPasswordNotBreached(recoveryPassword);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "تعذر فحص كلمة المرور.");
      setRecoveryBusy(false);
      return;
    }
    const { error } = await client.auth.updateUser({ password: recoveryPassword });
    if (error) {
      setMessage("تعذر تغيير كلمة المرور: " + error.message);
      setRecoveryBusy(false);
      return;
    }
    await client.auth.signOut();
    setSession(null);
    setCompanies([]);
    setCompanyId("");
    setRecoveryMode(false);
    setRecoveryPassword("");
    setRecoveryConfirm("");
    setPassword("");
    sessionStorage.removeItem("zed-company-id");
    sessionStorage.removeItem("zed-user-id");
    sessionStorage.removeItem("zed-member-role");
    setMessage("تم تغيير كلمة المرور بنجاح. سجّل الدخول باستخدام كلمة المرور الجديدة.");
    setRecoveryBusy(false);
  };

  const applyCompany = (id: string) => {
    const company = companies.find((item) => item.id === id);
    if (!company) return;
    setCompanyId(company.id);
    sessionStorage.setItem("zed-company-id", company.id);
    sessionStorage.setItem("zed-member-role", company.role);
  };
  const requestCompanyChange = (id: string) => {
    if (id === companyId) return;
    if (editDirty) {
      setPendingCompanyId(id);
      window.dispatchEvent(new Event("zed:edit-request-close"));
    } else applyCompany(id);
  };
  useEffect(() => {
    const editState = (event: Event) => setEditDirty(Boolean((event as CustomEvent<{dirty?:boolean}>).detail?.dirty));
    const editClosed = () => setEditDirty(false);
    const editCancelled = () => setPendingCompanyId("");
    window.addEventListener("zed:edit-state", editState);
    window.addEventListener("zed:edit-closed", editClosed);
    window.addEventListener("zed:edit-navigation-cancel", editCancelled);
    return () => {
      window.removeEventListener("zed:edit-state", editState);
      window.removeEventListener("zed:edit-closed", editClosed);
      window.removeEventListener("zed:edit-navigation-cancel", editCancelled);
    };
  }, [companies]);
  useEffect(() => {
    if (!editDirty && pendingCompanyId) {
      applyCompany(pendingCompanyId);
      setPendingCompanyId("");
    }
  }, [editDirty, pendingCompanyId, companies]);
  const signOut = async (): Promise<boolean> => {
    if (supabase) {
      const { error } = await supabase.auth.signOut();
      if (error) { setMessage("تعذر تسجيل الخروج: " + error.message); return false; }
    }
    setMessage("");
    sessionStorage.removeItem("zed-company-id");
    sessionStorage.removeItem("zed-user-id");
    sessionStorage.removeItem("zed-user-name");
    sessionStorage.removeItem("zed-member-role");
    sessionStorage.removeItem("zed-is-platform-admin");
    setSession(null);
    setCompanies([]);
    setCompanyId("");
    setPassword("");
    return true;
  };

    if (!ready || busy && !session) {
    return <div className="login-screen" dir="rtl"><div className="login-form-heading"><h2>زد</h2><p>جارٍ تجهيز مساحة العمل الآمنة...</p></div></div>;
  }

  if (recoveryMode) {
    return <div className="login-screen" dir="rtl"><div className="login-frame"><header className="login-frame-header"><img src={zed_LOGO} alt="شعار زد"/><div className="login-frame-brand"><b>زد</b><span>استعادة الحساب</span></div></header><section className="login-form-panel" style={{maxWidth:520,margin:"40px auto",borderRadius:18}}><div className="login-form-heading"><span>تأمين حسابك</span><h2>تعيين كلمة مرور جديدة</h2><p>أدخل كلمة مرور جديدة لتتمكن من تسجيل الدخول مرة أخرى.</p></div><form className="login-form" onSubmit={saveRecoveredPassword}><label><span>كلمة المرور الجديدة</span><div className="login-input-wrap"><LockKeyhole size={17}/><input type="password" autoComplete="new-password" value={recoveryPassword} onChange={e=>setRecoveryPassword(e.target.value)} minLength={12} required/></div></label><label><span>تأكيد كلمة المرور</span><div className="login-input-wrap"><LockKeyhole size={17}/><input type="password" autoComplete="new-password" value={recoveryConfirm} onChange={e=>setRecoveryConfirm(e.target.value)} minLength={12} required/></div></label>{message&&<div className="login-message" role="alert">{message}</div>}<button className="login-submit" type="submit" disabled={recoveryBusy}>{recoveryBusy?"جارٍ حفظ كلمة المرور...":"حفظ كلمة المرور الجديدة"} <ArrowLeft size={17}/></button></form></section></div></div>;
  }

  if (session && companies.length > 0) {
    const selected = companies.find((c) => c.id === companyId) || companies[0];
    return <AuthContext.Provider value={{signOut}}><div key={selected.id}>{children}</div>{message&&<div role="alert" style={{position:"fixed",right:18,top:18,zIndex:1400,maxWidth:420,padding:"11px 14px",borderRadius:10,background:"#fff1ef",color:"#a33a31",boxShadow:"0 8px 28px #160b2b30",fontSize:12}}>{message}</div>}<div style={{position:"fixed",left:16,bottom:14,zIndex:1000,display:"flex",alignItems:"center",gap:10,padding:"9px 13px",borderRadius:14,background:"#241735",color:"#fff",boxShadow:"0 8px 28px #160b2b55",fontSize:12}}>
      <ShieldCheck size={16}/><span>{selected.name} · {selected.role}</span>
      {companies.length > 1 && <select aria-label="اختيار المنشأة" value={companyId} onChange={(e)=>requestCompanyChange(e.target.value)} style={{maxWidth:150}}>{companies.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select>}

    </div></AuthContext.Provider>;
  }

  return <div className="login-screen" dir="rtl">
    <div className="login-frame">
      <header className="login-frame-header">
        <img src={zed_LOGO} alt="شعار زد" />
        <div className="login-frame-brand"><b>زد</b><span>منظومة إدارة الأعمال المتكاملة</span></div>
        <strong className="login-frame-slogan">زد .. منظومة واحدة لإدارة أعمالك</strong>
      </header>
      <div className="login-layout">
      <section className="login-brand-panel">
        <div className="login-brand-art"><img src={ZED_LOGO_WHITE} alt="شعار زد" /></div>
        <div className="login-brand-copy"><span className="login-eyebrow"><ShieldCheck size={14}/> اتصال آمن بقاعدة بيانات المنشأة</span><h1>تجارتك اليومية<br/><em>تبدأ من هنا</em></h1><p>سجّل الدخول للوصول إلى بيانات منشأتك المشتركة، وفق عضويتك وصلاحياتك.</p></div>
        <div className="login-brand-footer">زد .. منظومة واحدة لإدارة أعمالك</div>
      </section>
      <section className="login-form-panel">
        <div className="login-mobile-brand"><img className="login-mobile-full-logo" src={zed_LOGO} alt="شعار زد الكامل"/></div>
        <div className="login-form-heading"><span>مرحبًا بعودتك</span><h2>تسجيل الدخول</h2><p>استخدم حسابك المسجل في زد.</p></div>
        <form className="login-form" onSubmit={signIn}>
          <div className="login-selectors-row">
            <label><span>نوع النشاط</span><div className="login-input-wrap"><Building2 size={17}/><select className="login-choice-select" aria-label="نوع النشاط" value={activity} onChange={e=>setActivity(e.target.value)} disabled={!activities.length}><option value="" disabled>اختر النشاط</option>{activities.map(item=><option key={item.code} value={item.code}>{item.name}</option>)}</select></div></label>
            <label><span>نوع المستخدم</span><div className="login-input-wrap"><ShieldCheck size={17}/><select className="login-choice-select" aria-label="نوع المستخدم" value={accountType} onChange={e=>setAccountType(e.target.value)} disabled={!userTypes.length}><option value="" disabled>اختر النوع</option>{userTypes.map(type=><option key={type.id} value={type.name}>{type.name}</option>)}</select></div></label>
          </div>
          <label><span>اسم الدخول أو البريد الإلكتروني</span><div className="login-input-wrap"><Mail size={17}/><input type="text" autoComplete="username" value={email} onChange={e=>setEmail(e.target.value)} placeholder="user@Silsila.com" required/></div></label>
          <label><span>كلمة المرور</span><div className="login-input-wrap"><LockKeyhole size={17}/><input type={showPassword?"text":"password"} autoComplete="current-password" value={password} onChange={e=>setPassword(e.target.value)} placeholder="أدخل كلمة المرور" required/><button type="button" onClick={()=>setShowPassword(!showPassword)} aria-label="إظهار أو إخفاء كلمة المرور">{showPassword?<EyeOff size={17}/>:<Eye size={17}/>}</button></div></label>
          <div className="login-form-meta"><label className="login-remember"><input type="checkbox" checked={rememberMe} onChange={(e)=>setRememberMe(e.target.checked)}/> تذكرني</label><button type="button" onClick={resetPassword}>نسيت كلمة المرور؟</button></div>
          <button className="login-submit" type="submit" disabled={busy}>{busy?"جارٍ التحقق...":"تسجيل الدخول"} <ArrowLeft size={17}/></button>
          {message&&<div className="login-message" role="status">{message}</div>}
        </form>
        <div className="login-registration-actions">
          <button type="button" onClick={openRegistration}>تسجيل مستخدم جديد</button>
        </div>
        <div className="login-security-note"><Building2 size={15}/> صلاحيات المنشأة تُطبّق من قاعدة البيانات</div>
        <footer>© 2026 زد · جميع الحقوق محفوظة</footer>
      </section>
      </div>
      {registerMode && <div role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget && !registerBusy) setRegisterMode(null); }} style={{position:"fixed",inset:0,zIndex:2000,background:"#160b28a8",display:"grid",placeItems:"center",padding:16}}>
        <form onSubmit={register} dir="rtl" style={{width:"min(100%,540px)",maxHeight:"90vh",overflowY:"auto",background:"#fff",borderRadius:18,padding:22,boxShadow:"0 24px 80px #12051f66",display:"grid",gap:12}}>
          <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",gap:12}}><div><span style={{fontSize:11,color:"#8b55b4"}}>زد · تسجيل آمن</span><h2 style={{margin:"4px 0",fontSize:21,color:"#3E007D"}}>تسجيل مستخدم جديد</h2></div><button type="button" disabled={registerBusy} onClick={()=>setRegisterMode(null)} aria-label="إغلاق" style={{background:"#f5effb",color:"#3E007D",borderRadius:9,width:34,height:34}}>×</button></div>
          <div className="registration-kind-switch" role="group" aria-label="نوع طلب التسجيل">
            <button type="button" className={registerKind === "join_activity" ? "active" : ""} onClick={()=>setRegisterKind("join_activity")}>مستخدم ضمن نشاط قائم</button>
            <button type="button" className={registerKind === "new_activity" ? "active" : ""} onClick={()=>setRegisterKind("new_activity")}>تسجيل نشاط جديد</button>
          </div>
          <p className="registration-approval-note">{registerKind === "join_activity" ? "طلب الانضمام يحتاج موافقة صاحب المستخدم الرئيسي للنشاط أولًا، ثم اعتماد الإدارة." : "طلب النشاط الجديد يُرسل إلى إدارة زد للمراجعة والاعتماد قبل تفعيل الحساب."}</p>
          {registerKind === "new_activity" && <label style={{display:"grid",gap:5,fontSize:12,color:"#51415f"}}>اسم النشاط الجديد<input value={registerActivityName} onChange={e=>setRegisterActivityName(e.target.value)} required autoComplete="organization" style={{height:42,border:"1px solid #e4d9ed",borderRadius:9,padding:"0 11px",font:"inherit"}}/></label>}
          {registerKind === "join_activity" && <label style={{display:"grid",gap:5,fontSize:12,color:"#51415f"}}>النشاط الأساسي<select value={registerActivity} onChange={e=>setRegisterActivity(e.target.value)} required style={{height:42,border:"1px solid #e4d9ed",borderRadius:9,padding:"0 11px",font:"inherit"}}><option value="">اختر النشاط</option>{activities.map(item=><option key={item.code} value={item.code}>{item.name}</option>)}</select></label>}
          <label style={{display:"grid",gap:5,fontSize:12,color:"#51415f"}}>{registerKind === "new_activity" ? "اسم صاحب النشاط" : "اسم المستخدم"}<input value={registerName} onChange={e=>setRegisterName(e.target.value)} required autoComplete="name" style={{height:42,border:"1px solid #e4d9ed",borderRadius:9,padding:"0 11px",font:"inherit"}}/></label>
          <label style={{display:"grid",gap:5,fontSize:12,color:"#51415f"}}>نوع المستخدم<select value={registerAccountType} onChange={e=>setRegisterAccountType(e.target.value)} required style={{height:42,border:"1px solid #e4d9ed",borderRadius:9,padding:"0 11px",font:"inherit"}}><option value="">اختر نوع المستخدم</option>{userTypes.map(type=><option key={type.id} value={type.id}>{type.name}</option>)}</select></label>
          <label style={{display:"grid",gap:5,fontSize:12,color:"#51415f"}}>البريد الإلكتروني<input type="email" value={registerEmail} onChange={e=>setRegisterEmail(e.target.value)} required autoComplete="email" style={{height:42,border:"1px solid #e4d9ed",borderRadius:9,padding:"0 11px",font:"inherit"}}/></label>
          <label style={{display:"grid",gap:5,fontSize:12,color:"#51415f"}}>رقم الهاتف<input type="tel" value={registerPhone} onChange={e=>setRegisterPhone(e.target.value)} required autoComplete="tel" style={{height:42,border:"1px solid #e4d9ed",borderRadius:9,padding:"0 11px",font:"inherit"}}/></label>
          <label style={{display:"grid",gap:5,fontSize:12,color:"#51415f"}}>كلمة المرور<div style={{display:"flex",border:"1px solid #e4d9ed",borderRadius:9,alignItems:"center",paddingInline:10}}><input type={showRegisterPassword?"text":"password"} value={registerPassword} onChange={e=>setRegisterPassword(e.target.value)} required autoComplete="new-password" style={{height:42,border:0,outline:0,flex:1,minWidth:0,font:"inherit"}}/><button type="button" onClick={()=>setShowRegisterPassword(v=>!v)} aria-label="إظهار كلمة المرور" style={{background:"transparent",color:"#7442a0"}}>{showRegisterPassword?<EyeOff size={17}/>:<Eye size={17}/>}</button></div><small style={{color:"#93859f"}}>8 أحرف على الأقل، حرف كبير وصغير ورقم ورمز</small></label>
          <label style={{display:"grid",gap:5,fontSize:12,color:"#51415f"}}>تأكيد كلمة المرور<div style={{display:"flex",border:"1px solid #e4d9ed",borderRadius:9,alignItems:"center",paddingInline:10}}><input type={showRegisterConfirm?"text":"password"} value={registerConfirm} onChange={e=>setRegisterConfirm(e.target.value)} required autoComplete="new-password" style={{height:42,border:0,outline:0,flex:1,minWidth:0,font:"inherit"}}/><button type="button" onClick={()=>setShowRegisterConfirm(v=>!v)} aria-label="إظهار تأكيد كلمة المرور" style={{background:"transparent",color:"#7442a0"}}>{showRegisterConfirm?<EyeOff size={17}/>:<Eye size={17}/>}</button></div></label>
          {registerError && <div role="alert" style={{background:"#fff0ef",color:"#a33a31",borderRadius:9,padding:10,fontSize:12,lineHeight:1.7}}>{registerError}</div>}
          <div style={{display:"flex",gap:9}}><button type="button" disabled={registerBusy} onClick={()=>setRegisterMode(null)} style={{height:43,flex:1,borderRadius:9,background:"#f5effb",color:"#3E007D"}}>إلغاء</button><button type="submit" disabled={registerBusy} style={{height:43,flex:1,borderRadius:9,background:"#3E007D",color:"#fff",fontWeight:800}}>{registerBusy?"جارٍ إرسال الطلب...":"إرسال طلب التسجيل"}</button></div>
        </form>
      </div>}
      <footer className="login-frame-footer"><span>© 2026 زد · جميع الحقوق محفوظة</span><strong>زد .. منظومة واحدة لإدارة أعمالك</strong></footer>
    </div>
  </div>;
}
