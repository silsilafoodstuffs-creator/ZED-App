import { useCallback, useEffect, useMemo, useState } from "react";
import { Activity, RefreshCw, Search, Download, Database, CheckCircle2, AlertCircle, Power, ShieldCheck, Clock3 } from "lucide-react";
import { supabase } from "./supabase";

type Row = Record<string, any>;
const companyId = () => sessionStorage.getItem("zed-company-id") || "";
const userId = () => sessionStorage.getItem("zed-user-id") || "";
const role = () => (sessionStorage.getItem("zed-member-role") || "").toLowerCase();
const canManage = () => ["owner", "admin"].includes(role());
const dateTime = (v: any) => v ? new Date(v).toLocaleString("ar-EG") : "—";
const jsonDownload = (name: string, value: unknown) => {
 const blob = new Blob(["\\uFEFF", JSON.stringify(value, null, 2)], { type: "application/json;charset=utf-8" });
 const url = URL.createObjectURL(blob); const a = document.createElement("a"); a.href = url; a.download = name; a.click(); URL.revokeObjectURL(url);
};

export default function OperationsAdminWorkspace({ name }: { name: string }) {
 const [rows, setRows] = useState<Row[]>([]);
 const [loading, setLoading] = useState(true);
 const [busy, setBusy] = useState("");
 const [query, setQuery] = useState("");
 const [message, setMessage] = useState("");
 const [error, setError] = useState("");
 const company = companyId();
 const load = useCallback(async () => {
  if (!supabase || !company) { setRows([]); setLoading(false); setError("سجّل الدخول إلى المنشأة لعرض بياناتها."); return; }
  setLoading(true); setError(""); setMessage("");
  let result: any;
  if (name === "مركز النشاط") {
   result = await supabase.from("activity_types").select("id,code,name,name_en,sort_order,is_active,show_in_app,created_at").order("sort_order").order("name");
  } else if (name === "تشغيل النشاط") {
   result = await supabase.from("erp_business_workspaces").select("id,workspace_name,activity_type,account_kind,is_active,created_at,updated_at").eq("platform_company_id", company).order("created_at", { ascending: false }).limit(500);
  } else if (name === "قائمة اعتماد القيود") {
   result = await supabase.from("erp_journal_entries").select("id,entry_number_display,entry_number,entry_date,description,status,source_type,created_at").eq("company_id", company).in("status", ["pending", "pending_approval", "submitted"]).order("created_at", { ascending: false }).limit(500);
  } else if (name === "مراجعة الحركات") {
   result = await supabase.from("erp_app_activity_log").select("id,app_id,actor_id,action,entity_type,entity_id,details,created_at").eq("company_id", company).order("created_at", { ascending: false }).limit(500);
  } else {
   result = await supabase.from("erp_data_backups").select("id,backup_id,backup_type,selected_pages,record_count,created_by,created_at").eq("company_id", company).order("created_at", { ascending: false }).limit(200);
  }
  if (result.error) { setRows([]); setError(name === "النسخ الاحتياطي" ? "تعذر قراءة erp_data_backups: " + result.error.message : "تعذر تحميل البيانات: " + result.error.message); }
  else setRows(result.data || []);
  setLoading(false);
 }, [name, company]);
 useEffect(() => { void load(); }, [load]);
 const visible = useMemo(() => rows.filter(r => JSON.stringify(r).toLowerCase().includes(query.toLowerCase())), [rows, query]);
 const toggleWorkspace = async (row: Row) => {
  if (!canManage() || !supabase) return;
  if (!window.confirm((row.is_active ? "إيقاف" : "تشغيل") + " النشاط «" + row.workspace_name + "»؟")) return;
  setBusy(row.id); setError(""); setMessage("");
  const { error } = await supabase.from("erp_business_workspaces").update({ is_active: !row.is_active, updated_at: new Date().toISOString() }).eq("id", row.id).eq("platform_company_id", company);
  setBusy("");
  if (error) setError("تعذر تغيير حالة النشاط: " + error.message);
  else { setMessage("تم تحديث حالة النشاط."); await load(); }
 };
 const approveEntry = async (row: Row) => {
  if (!canManage() || !supabase) return;
  if (!window.confirm("اعتماد وترحيل القيد " + (row.entry_number_display || row.entry_number) + "؟ سيؤثر ذلك على دفتر الأستاذ.")) return;
  setBusy(row.id); setError(""); setMessage("");
  const { error } = await supabase.rpc("erp_post_journal_entry", { p_entry_id: row.id });
  setBusy("");
  if (error) setError("تعذر اعتماد القيد: " + error.message);
  else { setMessage("تم اعتماد وترحيل القيد."); await load(); }
 };
 const createBackup = async () => {
  if (!supabase || !company || !canManage()) { setError("إنشاء النسخ الاحتياطية متاح لمالك المنشأة أو مدير النظام فقط."); return; }
  setBusy("backup"); setError(""); setMessage("");
  const tables = ["erp_company_settings", "erp_branches", "erp_journal_entries", "erp_journal_lines"];
  const payload: Record<string, Row[]> = {};
  for (const table of tables) {
   if (table === "erp_journal_lines") {
    const entryIds = (payload.erp_journal_entries || []).map(entry => entry.id);
    if (!entryIds.length) { payload[table] = []; continue; }
    const { data, error } = await supabase.from(table).select("*").in("entry_id", entryIds).limit(1000);
    if (error) { setBusy(""); setError("توقف إنشاء النسخة عند " + table + ": " + error.message); return; }
    payload[table] = data || [];
    continue;
   }
   const { data, error } = await supabase.from(table).select("*").eq("company_id", company).limit(1000);
   if (error) { setBusy(""); setError("توقف إنشاء النسخة عند " + table + ": " + error.message); return; }
   payload[table] = data || [];
  }
  const recordCount = Object.values(payload).reduce((sum, list) => sum + list.length, 0);
  const backupId = "ZED-" + new Date().toISOString().replace(/[-:.TZ]/g, "").slice(0, 14);
  const backup = { version: 1, company_id: company, created_at: new Date().toISOString(), scope: "selected_operational_tables", tables: payload };
  const { data, error } = await supabase.from("erp_data_backups").insert({ company_id: company, backup_id: backupId, backup_type: "manual", selected_pages: tables, record_count: recordCount, payload: backup, created_by: userId() || null }).select("id").single();
  setBusy("");
  if (error) { setError("تعذر حفظ النسخة في قاعدة زد: " + error.message); return; }
  jsonDownload(backupId + ".json", backup);
  setMessage("تم إنشاء نسخة تشغيلية مختارة وحفظها في قاعدة زد، كما تم تنزيل ملف JSON. هذه ليست نسخة كاملة من كل جداول المنشأة.");
  await load();
 };
 const downloadBackup = async (row: Row) => {
  if (!supabase) return;
  setBusy(row.id); const { data, error } = await supabase.from("erp_data_backups").select("payload").eq("id", row.id).eq("company_id", company).single(); setBusy("");
  if (error) { setError("تعذر تنزيل النسخة: " + error.message); return; }
  jsonDownload((row.backup_id || "zed-backup") + ".json", data?.payload || {});
 };
 const title = name === "النسخ الاحتياطي" ? "سجل النسخ الاحتياطية" : name;
 const description = name === "مركز النشاط" ? "دليل أنواع الأنشطة المسجلة في المنظومة." :
  name === "تشغيل النشاط" ? "متابعة مساحات الأنشطة التابعة للمنشأة وتشغيلها أو إيقافها." :
  name === "قائمة اعتماد القيود" ? "القيود المقدمة للاعتماد؛ الاعتماد يرحّل القيد إلى دفتر الأستاذ." :
  name === "مراجعة الحركات" ? "سجل مراجعة حركات التطبيقات المرتبط بالمنشأة — للعرض والتدقيق فقط." :
  "إنشاء نسخ تشغيلية مختارة وتنزيل النسخ السابقة.";
 return <section dir="rtl" style={{display:"grid",gap:16,color:"var(--zed-body-color,#241735)"}}>
  <header style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:12,flexWrap:"wrap",background:"#fff",border:"1px solid #eee",borderRadius:14,padding:18}}>
   <div style={{display:"flex",gap:12,alignItems:"center"}}><span style={{background:"#f2eafa",color:"#3E007D",borderRadius:12,padding:12}}>{name==="النسخ الاحتياطي"?<Database/>:name==="قائمة اعتماد القيود"?<ShieldCheck/>:name==="مراجعة الحركات"?<Clock3/>:<Activity/>}</span><div><h2 style={{margin:0,color:"#3E007D"}}>{title}</h2><p style={{margin:"5px 0 0",color:"#766b80"}}>{description}</p></div></div>
   <div style={{display:"flex",gap:8,flexWrap:"wrap"}}><button onClick={()=>void load()} disabled={loading||!!busy} style={{padding:"9px 13px",borderRadius:8,border:"1px solid #ddd",background:"#fff",display:"flex",gap:7,alignItems:"center"}}><RefreshCw size={15}/> تحديث</button>{name==="النسخ الاحتياطي"&&<button onClick={()=>void createBackup()} disabled={!!busy||!canManage()} style={{padding:"9px 13px",borderRadius:8,border:0,background:"#3E007D",color:"#fff",display:"flex",gap:7,alignItems:"center"}}><Database size={15}/>{busy==="backup"?"جارٍ إنشاء النسخة...":"إنشاء نسخة تشغيلية"}</button>}</div>
  </header>
  {(message||error)&&<div role={error?"alert":"status"} style={{padding:12,borderRadius:9,background:error?"#fff1f0":"#effaf2",color:error?"#a12622":"#176b35",display:"flex",gap:8,alignItems:"center"}}>{error?<AlertCircle size={17}/>:<CheckCircle2 size={17}/>}{error||message}</div>}
  <div style={{display:"flex",gap:10,alignItems:"center",background:"#fff",border:"1px solid #eee",padding:10,borderRadius:10}}><Search size={17}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="بحث في السجلات..." style={{border:0,outline:0,flex:1,minWidth:120}}/><span style={{color:"#766b80",fontSize:12}}>{visible.length} سجل</span></div>
  <div style={{background:"#fff",border:"1px solid #eee",borderRadius:12,overflowX:"auto"}}>
   <table style={{width:"100%",borderCollapse:"collapse",minWidth:760}}><thead><tr>{(name==="مركز النشاط"?["م","كود النشاط","اسم النشاط","الترتيب","الحالة","إتاحته بالتطبيق"]:name==="تشغيل النشاط"?["م","اسم مساحة النشاط","نوع النشاط","نوع الحساب","الحالة","تاريخ الإنشاء","إجراء"]:name==="قائمة اعتماد القيود"?["م","رقم القيد","التاريخ","البيان","المصدر","الحالة","إجراء"]:name==="مراجعة الحركات"?["م","التاريخ","الإجراء","نوع السجل","معرف السجل","التفاصيل"]:["م","معرف النسخة","النوع","الجداول","عدد السجلات","تاريخ الإنشاء","إجراء"]).map(h=><th key={h} style={{background:"#3E007D",color:"#fff",padding:11,textAlign:"right",whiteSpace:"nowrap"}}>{h}</th>)}</tr></thead><tbody>
   {visible.map((r,i)=><tr key={r.id} style={{borderTop:"1px solid #eee"}}>
    <td style={{padding:10}}>{i+1}</td>
    {name==="مركز النشاط"?<><td style={{padding:10}}>{r.code}</td><td style={{padding:10}}>{r.name}</td><td style={{padding:10}}>{r.sort_order}</td><td style={{padding:10}}>{r.is_active?"نشط":"غير نشط"}</td><td style={{padding:10}}>{r.show_in_app?"ظاهر":"مخفي"}</td></>:
    name==="تشغيل النشاط"?<><td style={{padding:10}}>{r.workspace_name}</td><td style={{padding:10}}>{r.activity_type||"—"}</td><td style={{padding:10}}>{r.account_kind}</td><td style={{padding:10}}>{r.is_active?"نشط":"متوقف"}</td><td style={{padding:10}}>{dateTime(r.created_at)}</td><td style={{padding:10}}>{canManage()?<button onClick={()=>void toggleWorkspace(r)} disabled={!!busy} title={r.is_active?"إيقاف النشاط":"تشغيل النشاط"} style={{border:0,background:"transparent",color:r.is_active?"#a12622":"#176b35"}}><Power size={17}/></button>:"—"}</td></>:
    name==="قائمة اعتماد القيود"?<><td style={{padding:10}}>{r.entry_number_display||r.entry_number}</td><td style={{padding:10}}>{r.entry_date}</td><td style={{padding:10}}>{r.description}</td><td style={{padding:10}}>{r.source_type}</td><td style={{padding:10}}>{r.status}</td><td style={{padding:10}}>{canManage()?<button onClick={()=>void approveEntry(r)} disabled={!!busy} style={{border:0,borderRadius:7,padding:"7px 10px",background:"#3E007D",color:"#fff"}}>{busy===r.id?"جارٍ الاعتماد":"اعتماد وترحيل"}</button>:"—"}</td></>:
    name==="مراجعة الحركات"?<><td style={{padding:10}}>{dateTime(r.created_at)}</td><td style={{padding:10}}>{r.action}</td><td style={{padding:10}}>{r.entity_type}</td><td style={{padding:10}}>{r.entity_id}</td><td style={{padding:10,maxWidth:280,whiteSpace:"pre-wrap"}}>{JSON.stringify(r.details||{})}</td></>:
    <><td style={{padding:10}}>{r.backup_id}</td><td style={{padding:10}}>{r.backup_type}</td><td style={{padding:10}}>{(r.selected_pages||[]).join("، ")}</td><td style={{padding:10}}>{r.record_count}</td><td style={{padding:10}}>{dateTime(r.created_at)}</td><td style={{padding:10}}><button onClick={()=>void downloadBackup(r)} disabled={!!busy} style={{border:0,background:"transparent",color:"#3E007D"}}><Download size={17}/></button></td></>}
   </tr>)}
   {!visible.length&&<tr><td colSpan={7} style={{padding:28,textAlign:"center",color:"#766b80"}}>{loading?"جارٍ تحميل البيانات...":error?"تعذر تحميل البيانات.":"لا توجد سجلات مطابقة."}</td></tr>}
   </tbody></table>
  </div>
  {name==="مركز النشاط"&&<p style={{margin:0,color:"#766b80",fontSize:13}}>هذا الدليل مركزي مشترك بين التطبيقات؛ العرض هنا لا يغيّر بيانات الأنشطة العامة.</p>}
  {name==="النسخ الاحتياطي"&&<p style={{margin:0,color:"#766b80",fontSize:13}}>النسخة التشغيلية الحالية تشمل بيانات الشركة والفروع وقيود اليومية وسطورها بحد أقصى 1,000 سجل لكل جدول، ولا تتضمن الملفات أو كل وحدات النظام. لا تستخدمها كبديل عن نسخة قاعدة بيانات كاملة.</p>}
 </section>;
}
