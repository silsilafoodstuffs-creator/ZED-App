import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "./supabase";
import { KeyRound, Plus, RefreshCw, Copy, Ban, ShieldCheck, AlertTriangle, CheckCircle2, Clock3 } from "lucide-react";

type ApiKeyRow = {
  id: string;
  label: string;
  key_prefix: string;
  scopes: string[];
  expires_at: string | null;
  last_used_at: string | null;
  revoked_at: string | null;
  created_at: string;
};

const scopeOptions = [
  { value: "company:read", label: "بيانات المنشأة" },
  { value: "items:read", label: "الأصناف" },
  { value: "customers:read", label: "العملاء" },
  { value: "suppliers:read", label: "الموردون" },
  { value: "inventory:read", label: "المخزون" },
  { value: "orders:read", label: "الطلبات" },
] as const;
const dateLabel = (value: string | null) => value ? new Date(value).toLocaleString("ar-EG") : "بدون تاريخ انتهاء";

export default function ApiCredentialsWorkspace() {
  const companyId = sessionStorage.getItem("zed-company-id") || "";
  const role = sessionStorage.getItem("zed-member-role") || "viewer";
  const preview = sessionStorage.getItem("zed-preview-mode") === "true";
  const canManage = ["owner", "admin"].includes(role) && Boolean(companyId) && !preview;
  const [rows, setRows] = useState<ApiKeyRow[]>([]);
  const [label, setLabel] = useState("");
  const [scopes, setScopes] = useState<string[]>(["company:read"]);
  const [expiresOn, setExpiresOn] = useState("");
  const [newKey, setNewKey] = useState("");
  const [newKeyNotice, setNewKeyNotice] = useState("");
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const load = useCallback(async () => {
    if (!supabase || !canManage) return;
    setLoading(true);
    setError("");
    const { data, error: rpcError } = await supabase.rpc("erp_api_key_list", { p_company_id: companyId });
    if (rpcError) setError("تعذر تحميل مفاتيح API: " + rpcError.message);
    else setRows((Array.isArray(data) ? data : []) as ApiKeyRow[]);
    setLoading(false);
  }, [canManage, companyId]);

  useEffect(() => { void load(); }, [load]);

  const toggleScope = (scope: string) => setScopes(current =>
    current.includes(scope) ? current.filter(item => item !== scope) : [...current, scope]
  );

  const issue = async () => {
    if (!supabase || !canManage) return;
    if (label.trim().length < 2 || label.trim().length > 80) {
      setError("اسم المفتاح يجب أن يكون من حرفين إلى 80 حرفًا.");
      return;
    }
    if (!scopes.length) {
      setError("اختر نطاق صلاحية واحدًا على الأقل.");
      return;
    }
    setSaving(true);
    setError("");
    setMessage("");
    setNewKey("");
    const expiresAt = expiresOn ? new Date(expiresOn + "T23:59:59.000Z").toISOString() : null;
    const { data, error: rpcError } = await supabase.rpc("erp_api_key_issue", {
      p_company_id: companyId,
      p_label: label.trim(),
      p_scopes: scopes,
      p_expires_at: expiresAt,
    });
    if (rpcError) {
      setError("تعذر إصدار المفتاح: " + rpcError.message);
    } else {
      const issued = data as { api_key?: string; key_prefix?: string } | null;
      if (issued?.api_key) {
        setNewKey(issued.api_key);
        setNewKeyNotice("انسخ المفتاح الآن؛ لن يظهر كاملًا مرة أخرى بعد مغادرة هذه الشاشة.");
      } else {
        setError("تمت الاستجابة دون إرجاع المفتاح لمرة واحدة؛ لم يتم عرض قيمة غير مؤكدة.");
      }
      setLabel("");
      setScopes(["company:read"]);
      setExpiresOn("");
      await load();
    }
    setSaving(false);
  };

  const revoke = async (row: ApiKeyRow) => {
    if (!supabase || !canManage || row.revoked_at) return;
    if (!window.confirm("إلغاء المفتاح " + row.key_prefix + "؟ لن يستطيع استخدامه بعد الإلغاء.")) return;
    setError("");
    setMessage("");
    const { data, error: rpcError } = await supabase.rpc("erp_api_key_revoke", {
      p_company_id: companyId,
      p_key_id: row.id,
    });
    if (rpcError) setError("تعذر إلغاء المفتاح: " + rpcError.message);
    else if (data === true) {
      setMessage("تم إلغاء المفتاح " + row.key_prefix + ".");
      await load();
    } else setError("لم يتم العثور على المفتاح المطلوب ضمن هذه المنشأة.");
  };

  const activeCount = useMemo(() => rows.filter(row => !row.revoked_at && (!row.expires_at || new Date(row.expires_at).getTime() > Date.now())).length, [rows]);

  if (preview) return <section className="api-credentials" dir="rtl"><header><KeyRound/><div><h2>الربط مع برامج أخرى (API)</h2><p>إدارة مفاتيح الربط الآمن للمنشأة.</p></div></header><div role="status" className="api-credentials-guard"><ShieldCheck/> وضع المعاينة لا يتيح إنشاء مفاتيح أو عرض بيانات اعتماد حقيقية. سجّل الدخول بحساب مالك المنشأة أو مدير النظام.</div></section>;
  if (!companyId || !canManage) return <section className="api-credentials" dir="rtl"><header><KeyRound/><div><h2>الربط مع برامج أخرى (API)</h2><p>إدارة مفاتيح الربط الآمن للمنشأة.</p></div></header><div role="alert" className="api-credentials-guard"><ShieldCheck/> هذه الشاشة متاحة لمالك المنشأة أو مدير النظام بعد تسجيل الدخول إلى المنشأة.</div></section>;

  return <section className="api-credentials" dir="rtl">
    <header><span className="api-credentials-icon"><KeyRound size={23}/></span><div><small>إدارة آمنة على مستوى المنشأة</small><h2>الربط مع برامج أخرى (API)</h2><p>إصدار مفاتيح قراءة محدودة النطاق، متابعة استخدامها، وإلغاؤها.</p></div><b>{activeCount} مفتاح نشط</b></header>
    <div className="api-credentials-security"><ShieldCheck size={18}/><span>المفتاح الكامل لا يظهر إلا مرة واحدة. لا يتم عرض أو قراءة key_hash أو تخزين المفتاح في المتصفح بعد مغادرة هذه الشاشة.</span></div>
    <div className="api-credentials-create">
      <h3><Plus size={17}/> إصدار مفتاح جديد</h3>
      <label>اسم المفتاح<input value={label} onChange={event => setLabel(event.target.value)} maxLength={80} placeholder="مثال: ربط برنامج المخازن"/></label>
      <div className="api-credentials-scopes"><b>نطاقات القراءة المسموحة</b><div>{scopeOptions.map(option => <label key={option.value}><input type="checkbox" checked={scopes.includes(option.value)} onChange={() => toggleScope(option.value)}/>{option.label}</label>)}</div></div>
      <label>تاريخ الانتهاء (اختياري)<input type="date" min={new Date().toISOString().slice(0,10)} value={expiresOn} onChange={event => setExpiresOn(event.target.value)}/></label>
      <button type="button" onClick={() => void issue()} disabled={saving || !label.trim() || !scopes.length}>{saving ? "جارٍ الإصدار..." : "إصدار مفتاح API"}</button>
    </div>
    {newKey && <div className="api-credentials-once" role="alert"><div><AlertTriangle size={19}/><b>انسخ المفتاح الآن — لن يظهر مرة أخرى</b></div><code>{newKey}</code><button type="button" onClick={() => { void navigator.clipboard.writeText(newKey).then(() => setMessage("تم نسخ المفتاح."), () => setError("تعذر النسخ تلقائيًا؛ انسخ المفتاح يدويًا.")); }}><Copy size={15}/> نسخ المفتاح</button><p>{newKeyNotice}</p></div>}
    {error && <div className="api-credentials-error" role="alert">{error}</div>}
    {message && <div className="api-credentials-message" role="status"><CheckCircle2 size={16}/>{message}</div>}
    <div className="api-credentials-list-head"><h3>مفاتيح المنشأة</h3><button type="button" onClick={() => void load()} disabled={loading}><RefreshCw size={15}/> تحديث</button></div>
    {loading ? <p>جارٍ تحميل المفاتيح...</p> : rows.length ? <div className="api-credentials-table-wrap"><table><thead><tr><th>الاسم</th><th>بادئة المفتاح</th><th>النطاقات</th><th>تاريخ الإصدار</th><th>آخر استخدام</th><th>الانتهاء</th><th>الحالة</th><th>إجراء</th></tr></thead><tbody>{rows.map(row => { const expired = Boolean(row.expires_at && new Date(row.expires_at).getTime() <= Date.now()); const disabled = Boolean(row.revoked_at) || expired; return <tr key={row.id}><td>{row.label}</td><td><code>{row.key_prefix}…</code></td><td>{row.scopes.join("، ")}</td><td>{dateLabel(row.created_at)}</td><td>{dateLabel(row.last_used_at)}</td><td>{dateLabel(row.expires_at)}</td><td><span className={disabled ? "api-key-status off" : "api-key-status on"}>{row.revoked_at ? "ملغي" : expired ? "منتهي" : "نشط"}</span></td><td>{row.revoked_at ? "—" : <button type="button" className="api-key-revoke" onClick={() => void revoke(row)}><Ban size={14}/> إلغاء</button>}</td></tr>; })}</tbody></table></div> : <div className="api-credentials-empty"><Clock3 size={20}/> لا توجد مفاتيح API مسجلة لهذه المنشأة.</div>}
    <p className="api-credentials-footnote">لا تُمنح صلاحيات كتابة من هذه الشاشة. إصدار المفتاح وإلغاؤه يتحقق منهما Supabase على مستوى المستخدم ودور المنشأة.</p>
  </section>;
}
