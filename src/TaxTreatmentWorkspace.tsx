import {useCallback,useEffect,useMemo,useState} from "react";
import {supabase} from "./supabase";
import {Plus,RefreshCw,Save,Pencil,Tags,ShieldCheck,Link2,AlertCircle} from "lucide-react";
type Activity={code:string;name:string;sort_order:number};
type TaxClass={id:string;activity_code:string;tax_code:string;tax_name:string;tax_status:"taxable"|"exempt";vat_rate:number;table_tax_rate:number;table_tax_amount:number;collection_unit:string;legal_reference:string|null;effective_from:string;effective_to:string|null;notes:string|null;is_active:boolean};
type Category={id:string;category_code:string;category_name:string;activity_code:string};
const fmt=(v:number)=>new Intl.NumberFormat("ar-EG",{maximumFractionDigits:3}).format(Number(v)||0);
const empty={activity_code:"Act01",tax_name:"",tax_status:"taxable" as "taxable"|"exempt",vat_rate:"14",table_tax_rate:"0",table_tax_amount:"0",collection_unit:"value",legal_reference:"",effective_from:"2026-07-29",effective_to:"",notes:"",is_active:true};
export default function TaxTreatmentWorkspace(){
 const companyId=sessionStorage.getItem("zed-company-id");
 const [activities,setActivities]=useState<Activity[]>([]),[classes,setClasses]=useState<TaxClass[]>([]),[categories,setCategories]=useState<Category[]>([]),[maps,setMaps]=useState<Record<string,string>>({});
 const [loading,setLoading]=useState(true),[saving,setSaving]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState("");
 const [editing,setEditing]=useState<string|null>(null),[draft,setDraft]=useState({...empty}),[mapCategory,setMapCategory]=useState(""),[mapClass,setMapClass]=useState("");
 const load=useCallback(async()=>{
  if(!supabase||!companyId){setLoading(false);setError("سجّل الدخول إلى المنشأة لعرض الفئات الضريبية.");return;}
  setLoading(true);setError("");
  const [a,t,c,m]=await Promise.all([
   supabase.from("activity_types").select("code,name,sort_order").eq("is_active",true).order("sort_order"),
   supabase.from("erp_tax_treatment_classes").select("*").eq("company_id",companyId).order("activity_code").order("tax_code"),
   supabase.from("erp_item_categories").select("id,category_code,category_name,activity_code").eq("company_id",companyId).order("category_code"),
   supabase.from("erp_tax_treatment_category_map").select("category_id,tax_classification_id").eq("company_id",companyId)
  ]);
  const e=a.error||t.error||c.error||m.error;if(e){setError("تعذر تحميل بيانات المعاملات الضريبية: "+e.message);setLoading(false);return;}
  setActivities((a.data||[]) as Activity[]);setClasses((t.data||[]) as TaxClass[]);setCategories((c.data||[]) as Category[]);setMaps(Object.fromEntries((m.data||[]).map((x:any)=>[x.category_id,x.tax_classification_id])));setLoading(false);
 },[companyId]);
 useEffect(()=>{void load();},[load]);
 const nextCode=useMemo(()=>{const digits=draft.activity_code.replace(/\D/g,"");const serial=classes.filter(x=>x.activity_code===draft.activity_code).reduce((max,x)=>Math.max(max,Number(x.tax_code.slice(-3))||0),0)+1;return "TXC"+digits+String(serial).padStart(3,"0");},[draft.activity_code,classes]);
 const saveClass=async()=>{
  if(!supabase||!companyId)return;if(!draft.tax_name.trim()){setError("اسم فئة المعاملة الضريبية مطلوب.");return;}
  const vat=draft.tax_status==="exempt"?0:Math.max(0,Number(draft.vat_rate)||0),table=Math.max(0,Number(draft.table_tax_rate)||0);
  if(draft.tax_status==="exempt"&&(vat>0||table>0||Number(draft.table_tax_amount)>0)){setError("الفئة المعفاة لا يجوز أن تحمل نسب أو مبالغ ضريبية.");return;}
  if(Number(draft.table_tax_amount)>0&&!["unit","liter","kg"].includes(draft.collection_unit)){setError("الضريبة الثابتة تتطلب وحدة تحصيل مدعومة: وحدة أو لتر أو كيلوجرام.");return;}
  setSaving(true);setError("");setNotice("");
  const payload={company_id:companyId,activity_code:draft.activity_code,tax_code:editing?(classes.find(x=>x.id===editing)?.tax_code||nextCode):nextCode,tax_name:draft.tax_name.trim(),tax_status:draft.tax_status,vat_rate:vat,table_tax_rate:table,table_tax_amount:Math.max(0,Number(draft.table_tax_amount)||0),collection_unit:draft.collection_unit,legal_reference:draft.legal_reference.trim()||null,effective_from:draft.effective_from,effective_to:draft.effective_to||null,notes:draft.notes.trim()||null,is_active:draft.is_active,updated_at:new Date().toISOString()};
  const result=editing?await supabase.from("erp_tax_treatment_classes").update(payload).eq("id",editing).eq("company_id",companyId).select("id").single():await supabase.from("erp_tax_treatment_classes").insert(payload).select("id").single();
  setSaving(false);if(result.error){setError("لم يتم حفظ الفئة: "+result.error.message);return;}
  if(editing){const {error:itemSyncError}=await supabase.from("erp_items").update({tax_status:draft.tax_status,vat_rate:vat,table_tax_rate:table,table_tax_amount:Math.max(0,Number(draft.table_tax_amount)||0),collection_unit:draft.collection_unit,tax_rate:vat+table,tax_source:draft.legal_reference.trim()||null,tax_effective_from:draft.effective_from}).eq("company_id",companyId).eq("tax_classification_id",editing).eq("is_demo_data",false);if(itemSyncError){setError("تم حفظ الفئة لكن تعذر مزامنة ضرائب الأصناف المرتبطة: "+itemSyncError.message);return;}}
  setNotice(editing?"تم تحديث الفئة ومزامنة ضرائب الأصناف المرتبطة.":"تم إنشاء الفئة الضريبية بالكود "+nextCode+".");setEditing(null);setDraft({...empty});await load();
 };
 const editClass=(t:TaxClass)=>{setEditing(t.id);setDraft({activity_code:t.activity_code,tax_name:t.tax_name,tax_status:t.tax_status,vat_rate:String(t.vat_rate),table_tax_rate:String(t.table_tax_rate),table_tax_amount:String(t.table_tax_amount),collection_unit:t.collection_unit,legal_reference:t.legal_reference||"",effective_from:t.effective_from,effective_to:t.effective_to||"",notes:t.notes||"",is_active:t.is_active});setError("");};
 const saveMapping=async()=>{
  if(!supabase||!companyId||!mapCategory||!mapClass)return;const t=classes.find(x=>x.id===mapClass),c=categories.find(x=>x.id===mapCategory);
  if(!t||!c||t.activity_code!==c.activity_code){setError("الفئة الضريبية يجب أن تتبع نفس نشاط فئة الصنف.");return;}
  setSaving(true);setError("");setNotice("");
  const {error:e}=await supabase.from("erp_tax_treatment_category_map").upsert({company_id:companyId,category_id:mapCategory,tax_classification_id:mapClass},{onConflict:"company_id,category_id"});
  if(e){setSaving(false);setError("تعذر حفظ ربط الفئة: "+e.message);return;}
  const {data,error:updateError}=await supabase.from("erp_items").update({tax_classification_id:t.id,tax_status:t.tax_status,vat_rate:t.vat_rate,table_tax_rate:t.table_tax_rate,table_tax_amount:t.table_tax_amount,collection_unit:t.collection_unit,tax_rate:Number(t.vat_rate)+Number(t.table_tax_rate),tax_source:t.legal_reference,tax_effective_from:t.effective_from}).eq("company_id",companyId).eq("category_id",mapCategory).eq("is_demo_data",false).select("id");
  setSaving(false);if(updateError){setError("تم حفظ الربط لكن تعذر تحديث الأصناف: "+updateError.message);return;}
  setNotice("تم ربط الفئة وتحديث "+(data||[]).length+" صنفًا تابعًا لها.");setMaps(v=>({...v,[mapCategory]:mapClass}));
 };
 const grouped=useMemo(()=>activities.map(a=>({activity:a,rows:classes.filter(t=>t.activity_code===a.code)})),[activities,classes]);
 const selectedCategory=categories.find(c=>c.id===mapCategory);
 return <section dir="rtl" style={{display:"grid",gap:14,color:"var(--text-primary,#241735)"}}>
  <style>{".taxw-head{display:flex;align-items:center;gap:12px;padding:16px;border-radius:14px;background:linear-gradient(120deg,#3e007d,#5a1598);color:#fff}.taxw-head h2{margin:0 0 4px;font-size:21px}.taxw-head p{margin:0;color:#eee0ff;font-size:13px}.taxw-panel{background:var(--surface,#fff);border:1px solid var(--border,#e7dfed);border-radius:13px;padding:13px}.taxw-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:9px}.taxw-grid label{display:grid;gap:5px;font-size:12px;color:#62576d}.taxw-grid input,.taxw-grid select,.taxw-grid textarea,.taxw-toolbar select{min-width:0;width:100%;height:39px;border:1px solid #ded6e6;border-radius:8px;padding:0 9px;background:#fff;color:#241735;font:inherit}.taxw-grid textarea{height:68px;padding:8px}.taxw-btn{border:1px solid #ddd4e7;border-radius:8px;background:#fff;color:#3e007d;padding:8px 12px;display:inline-flex;align-items:center;gap:6px;cursor:pointer;font:inherit}.taxw-primary{background:#3e007d;color:#fff;border-color:#3e007d}.taxw-table-wrap{overflow:auto}.taxw-table{width:100%;border-collapse:collapse;min-width:760px}.taxw-table th{background:#3e007d;color:#fff;text-align:right;padding:9px}.taxw-table td{padding:9px;border-bottom:1px solid #eee8f2}.taxw-muted{color:#766d80;font-size:12px}.taxw-badge{display:inline-block;padding:3px 8px;border-radius:20px;background:#eaf6ef;color:#187349;font-size:11px}.taxw-exempt{background:#f0eafa;color:#60349a}.taxw-notice{padding:10px;border-radius:9px;background:#eff8f2;color:#17653e}.taxw-error{padding:10px;border-radius:9px;background:#fff2e8;color:#8a4a00}.taxw-toolbar{display:flex;gap:8px;align-items:center;flex-wrap:wrap}.taxw-toolbar select{width:auto;min-width:220px}@media(max-width:700px){.taxw-grid{grid-template-columns:1fr 1fr}.taxw-head h2{font-size:18px}}"} </style>
  <header className="taxw-head"><ShieldCheck size={28}/><div><h2>فئات المعاملات الضريبية</h2><p>التصنيف الضريبي حسب النشاط وفق قانون الضريبة على القيمة المضافة المصري وتعديلاته</p></div></header>
  {error&&<div className="taxw-error"><AlertCircle size={15}/> {error}</div>}{notice&&<div className="taxw-notice">{notice}</div>}
  <section className="taxw-panel">
   <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:8,flexWrap:"wrap"}}><h3 style={{margin:"0 0 12px"}}>{editing?"تعديل فئة ضريبية":"إضافة فئة ضريبية جديدة"}</h3><span className="taxw-muted">الكود التالي: <b dir="ltr">{nextCode}</b></span></div>
   <div className="taxw-grid">
    <label>النشاط<select value={draft.activity_code} disabled={!!editing} onChange={e=>setDraft(v=>({...v,activity_code:e.target.value}))}>{activities.map(a=><option key={a.code} value={a.code}>{a.name} · {a.code}</option>)}</select></label>
    <label>اسم فئة المعاملة الضريبية *<input value={draft.tax_name} onChange={e=>setDraft(v=>({...v,tax_name:e.target.value}))} placeholder="مثال: سلع غذائية معفاة"/></label>
    <label>الحالة الضريبية<select value={draft.tax_status} onChange={e=>setDraft(v=>({...v,tax_status:e.target.value as "taxable"|"exempt",vat_rate:e.target.value==="exempt"?"0":v.vat_rate,table_tax_rate:e.target.value==="exempt"?"0":v.table_tax_rate}))}><option value="taxable">خاضع للضريبة</option><option value="exempt">معفى</option></select></label>
    <label>ضريبة القيمة المضافة %<input type="number" min="0" step="0.01" disabled={draft.tax_status==="exempt"} value={draft.vat_rate} onChange={e=>setDraft(v=>({...v,vat_rate:e.target.value}))}/></label>
    <label>ضريبة الجدول %<input type="number" min="0" step="0.001" disabled={draft.tax_status==="exempt"} value={draft.table_tax_rate} onChange={e=>setDraft(v=>({...v,table_tax_rate:e.target.value}))}/></label>
    <label>ضريبة جدول مبلغ ثابت<input type="number" min="0" step="0.01" value={draft.table_tax_amount} onChange={e=>setDraft(v=>({...v,table_tax_amount:e.target.value}))}/></label>
    <label>وحدة التحصيل<select value={draft.collection_unit} onChange={e=>setDraft(v=>({...v,collection_unit:e.target.value}))}><option value="value">القيمة</option><option value="unit">الوحدة</option><option value="liter">اللتر</option><option value="kg">الكيلوجرام</option><option value="other">أخرى</option></select></label>
    <label>تاريخ بدء السريان<input type="date" value={draft.effective_from} onChange={e=>setDraft(v=>({...v,effective_from:e.target.value}))}/></label>
    <label>تاريخ انتهاء السريان<input type="date" value={draft.effective_to} onChange={e=>setDraft(v=>({...v,effective_to:e.target.value}))}/></label>
    <label>المرجع القانوني<input value={draft.legal_reference} onChange={e=>setDraft(v=>({...v,legal_reference:e.target.value}))} placeholder="القانون / المادة / البند"/></label>
    <label style={{gridColumn:"span 2"}}>ملاحظات واستثناءات<textarea value={draft.notes} onChange={e=>setDraft(v=>({...v,notes:e.target.value}))}/></label>
   </div>
   <div style={{display:"flex",gap:8,marginTop:12}}><button className="taxw-btn taxw-primary" disabled={saving} onClick={()=>void saveClass()}><Save size={15}/>{saving?"جارٍ الحفظ":"حفظ الفئة"}</button><button className="taxw-btn" onClick={()=>{setEditing(null);setDraft({...empty});setError("");}}>جديد / إلغاء التعديل</button></div>
  </section>
  <section className="taxw-panel">
   <h3 style={{marginTop:0}}>ربط فئات الأصناف بالمعاملة الضريبية</h3><p className="taxw-muted">عند تغيير الربط يتم تحديث الحالة الضريبية ونسب الضريبة لجميع الأصناف التابعة للفئة المحددة.</p>
   <div className="taxw-toolbar"><select value={mapCategory} onChange={e=>{setMapCategory(e.target.value);setMapClass(maps[e.target.value]||"");}}><option value="">اختر فئة صنف</option>{categories.map(c=><option key={c.id} value={c.id}>{c.category_code} · {c.category_name}</option>)}</select><select value={mapClass} onChange={e=>setMapClass(e.target.value)}><option value="">اختر المعاملة الضريبية</option>{classes.filter(t=>t.is_active&&(!selectedCategory||t.activity_code===selectedCategory.activity_code)).map(t=><option key={t.id} value={t.id}>{t.tax_code} · {t.tax_name}</option>)}</select><button className="taxw-btn taxw-primary" disabled={saving||!mapCategory||!mapClass} onClick={()=>void saveMapping()}><Link2 size={15}/> حفظ الربط وتحديث الأصناف</button></div>
  </section>
  {loading?<div className="taxw-panel">جارٍ تحميل الفئات الضريبية...</div>:grouped.map(({activity,rows})=><section className="taxw-panel" key={activity.code}><h3 style={{margin:"0 0 10px"}}>{activity.name} <span className="taxw-muted">· {activity.code} · {rows.length} فئة</span></h3><div className="taxw-table-wrap"><table className="taxw-table"><thead><tr><th>الكود</th><th>فئة المعاملة</th><th>الحالة</th><th>قيمة مضافة</th><th>جدول %</th><th>جدول مبلغ</th><th>السريان</th><th>تعديل</th></tr></thead><tbody>{rows.map(t=><tr key={t.id}><td dir="ltr">{t.tax_code}</td><td><b>{t.tax_name}</b><small className="taxw-muted" style={{display:"block"}}>{t.legal_reference||"لا يوجد مرجع مسجل"}</small></td><td><span className={"taxw-badge"+(t.tax_status==="exempt"?" taxw-exempt":"")}>{t.tax_status==="exempt"?"معفى":"خاضع"}</span></td><td>{fmt(t.vat_rate)}%</td><td>{fmt(t.table_tax_rate)}%</td><td>{fmt(t.table_tax_amount)}</td><td>{t.effective_from}</td><td><button className="taxw-btn" onClick={()=>editClass(t)}><Pencil size={14}/> تعديل</button></td></tr>)}</tbody></table></div></section>)}
  <div className="taxw-muted">المصدر القانوني المرجعي: قانون 67 لسنة 2016 وتعديلاته المنشورة على موقع مصلحة الضرائب المصرية. راجع نطاق الإعفاء أو ضريبة الجدول لكل وصف سلعي قبل اعتماد معاملة استثنائية.</div>
 </section>;
}
