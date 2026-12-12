import { useEffect, useState, type FormEvent } from "react";
import { CheckCircle2, RefreshCw, Save, ShieldCheck } from "lucide-react";
import { supabase } from "./supabase";

type Environment = "preproduction" | "production";
type Settings = {
  taxpayer_number: string;
  branch_code: string;
  activity_code: string;
  client_id: string;
  environment: Environment;
  connection_status: string;
  updated_at: string;
};

const emptySettings: Settings = {
  taxpayer_number: "",
  branch_code: "0",
  activity_code: "",
  client_id: "",
  environment: "preproduction",
  connection_status: "not_tested",
  updated_at: ""
};

const statusLabel = (value: string) => ({
  not_tested: "لم يتم اختبار الاتصال",
  connected: "تم الاتصال",
  success: "تم الاتصال",
  failed: "فشل الاتصال",
  error: "تعذر الاتصال"
}[value] || value || "لم يتم اختبار الاتصال");

export default function EInvoiceSettingsWorkspace() {
  const companyId = sessionStorage.getItem("zed-company-id") || "";
  const userId = sessionStorage.getItem("zed-user-id") || "";
  const role = sessionStorage.getItem("zed-member-role") || "viewer";
  const live = Boolean(supabase && companyId && userId);
  const canManage = ["owner", "admin", "accountant"].includes(role);
  const [form, setForm] = useState<Settings>(emptySettings);
  const [loading, setLoading] = useState(live && canManage);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [messageType, setMessageType] = useState<"success" | "warning" | "error">("warning");

  const load = async () => {
    if (!live || !supabase || !canManage) {
      setLoading(false);
      return;
    }
    setLoading(true);
    setMessage("");
    const { data, error } = await supabase
      .from("erp_einvoice_settings")
      .select("taxpayer_number,branch_code,activity_code,client_id,environment,connection_status,updated_at")
      .eq("company_id", companyId)
      .maybeSingle();
    if (error) {
      setMessage("تعذر تحميل إعدادات التكامل: " + error.message);
      setMessageType("error");
    } else if (data) {
      setForm({
        taxpayer_number: data.taxpayer_number || "",
        branch_code: data.branch_code || "0",
        activity_code: data.activity_code || "",
        client_id: data.client_id || "",
        environment: data.environment === "production" ? "production" : "preproduction",
        connection_status: data.connection_status || "not_tested",
        updated_at: data.updated_at || ""
      });
    } else {
      setForm(emptySettings);
    }
    setLoading(false);
  };

  useEffect(() => {
    void load();
  }, [companyId, userId, role]);

  const update = (key: keyof Settings, value: string) => {
    setForm(old => ({ ...old, [key]: value }));
  };

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!live || !supabase || !canManage) return;
    if (!form.taxpayer_number.trim()) {
      setMessage("رقم التسجيل الضريبي مطلوب.");
      setMessageType("warning");
      return;
    }
    if (!/^\d+$/.test(form.branch_code.trim())) {
      setMessage("كود الفرع يجب أن يحتوي على أرقام فقط.");
      setMessageType("warning");
      return;
    }
    if (form.environment === "production" && !window.confirm("أنت على وشك حفظ إعدادات بيئة الإنتاج. تأكد من صحة بيانات المنشأة قبل المتابعة. لن يتم إرسال أي مستند ضريبي من هذه الشاشة.")) return;

    setSaving(true);
    setMessage("");
    const payload = {
      company_id: companyId,
      taxpayer_number: form.taxpayer_number.trim(),
      branch_code: form.branch_code.trim(),
      activity_code: form.activity_code.trim() || null,
      client_id: form.client_id.trim() || null,
      environment: form.environment,
      connection_status: "not_tested",
      updated_by: userId,
      updated_at: new Date().toISOString()
    };
    const { data, error } = await supabase
      .from("erp_einvoice_settings")
      .upsert(payload, { onConflict: "company_id" })
      .select("taxpayer_number,branch_code,activity_code,client_id,environment,connection_status,updated_at")
      .single();
    if (error) {
      setMessage("تعذر حفظ إعدادات التكامل: " + error.message);
      setMessageType("error");
    } else {
      setForm({
        taxpayer_number: data.taxpayer_number || "",
        branch_code: data.branch_code || "0",
        activity_code: data.activity_code || "",
        client_id: data.client_id || "",
        environment: data.environment === "production" ? "production" : "preproduction",
        connection_status: data.connection_status || "not_tested",
        updated_at: data.updated_at || ""
      });
      setMessage("تم حفظ إعدادات مصلحة الضرائب في قاعدة بيانات المنشأة المشتركة.");
      setMessageType("success");
    }
    setSaving(false);
  };

  return <section className="operation-workspace" dir="rtl">
    <div className="operation-heading">
      <div className="operation-title">
        <span className="operation-icon"><ShieldCheck size={22}/></span>
        <div>
          <small>إعدادات المنشأة والتكامل الضريبي</small>
          <h2>إعدادات الفاتورة الإلكترونية والضرائب</h2>
          <p>إعداد بيانات التسجيل والفرع وبيئة التكامل على سجل المنشأة المشترك.</p>
        </div>
      </div>
      <span className="demo-pill">{live ? (canManage ? "إعدادات المنشأة" : "صلاحية مالية مطلوبة") : "يتطلب تسجيل الدخول"}</span>
    </div>

    {!live && <div className="operation-feedback warning">سجّل الدخول بحساب المنشأة لعرض إعدادات الفاتورة الإلكترونية الفعلية أو تعديلها. لا تعرض المعاينة بيانات ضريبية تجريبية.</div>}
    {live && !canManage && <div className="operation-feedback warning">عرض وتعديل إعدادات مصلحة الضرائب متاح لمالك المنشأة أو مديرها أو المحاسب فقط.</div>}
    {live && canManage && loading && <div className="operation-empty">جارٍ تحميل إعدادات المنشأة...</div>}

    {live && canManage && !loading && <form onSubmit={save}>
      <div className="operation-form-grid">
        <label><span>رقم التسجيل الضريبي *</span><input value={form.taxpayer_number} onChange={e=>update("taxpayer_number",e.target.value)} required maxLength={80} autoComplete="off" /></label>
        <label><span>كود الفرع *</span><input value={form.branch_code} onChange={e=>update("branch_code",e.target.value)} required inputMode="numeric" maxLength={20} /></label>
        <label><span>كود النشاط الضريبي</span><input value={form.activity_code} onChange={e=>update("activity_code",e.target.value)} maxLength={80} autoComplete="off" /><small>يجب أن يطابق كود نشاط مسجلًا في البيانات الأساسية.</small></label>
        <label><span>معرّف عميل التكامل</span><input value={form.client_id} onChange={e=>update("client_id",e.target.value)} maxLength={240} autoComplete="off" /></label>
        <label><span>بيئة التكامل</span><select value={form.environment} onChange={e=>update("environment",e.target.value)}><option value="preproduction">ما قبل الإنتاج</option><option value="production">الإنتاج</option></select></label>
        <label><span>حالة الاتصال المسجلة</span><input value={statusLabel(form.connection_status)} readOnly /></label>
      </div>
      <div className="operation-feedback warning">حفظ هذه البيانات لا يختبر الاتصال ولا يرسل فواتير إلى مصلحة الضرائب. حالة الاتصال ستظل «لم يتم اختبار الاتصال» إلى أن يُستكمل موصل ETA آمن من جهة الخادم.</div>
      {form.updated_at && <div className="operation-empty">آخر تحديث: {new Date(form.updated_at).toLocaleString("ar-EG")}</div>}
      <div className="operation-actions">
        <button type="submit" className="operation-add" disabled={saving}><Save size={15}/>{saving ? "جارٍ الحفظ..." : "حفظ الإعدادات"}</button>
        <button type="button" className="operation-secondary" onClick={()=>void load()} disabled={saving}><RefreshCw size={15}/> تحديث</button>
      </div>
    </form>}

    {message && <div className={"operation-feedback "+(messageType==="success"?"success":messageType==="error"?"error":"warning")}>{messageType==="success"&&<CheckCircle2 size={16}/>}<span>{message}</span></div>}
    <div className="operation-disclaimer">تُحفظ الإعدادات في جدول erp_einvoice_settings المشترك، وتخضع لصلاحيات المنشأة الموجودة في Supabase. لا تُخزّن أسرار تكامل أو مفاتيح خاصة في المتصفح.</div>
  </section>;
}
