import {useEffect,useState} from "react";
import {supabase} from "./supabase";
import {Plus,RefreshCw,Save,Sparkles,Pencil,Trash2} from "lucide-react";
import EditDrawer from "./EditDrawer";

type Ad={id:string;app_id:string;activity_code:string|null;slot_no:number;brand_id:string};
type Option={value:string;label:string};

const arabicError=(e:{code?:string;message:string})=>e.code==="23505"?"هذا الموضع محجوز بالفعل لنفس التطبيق والنشاط.":e.code==="42501"?"لا تملك صلاحية إدارة الإعلانات.":"تعذر تنفيذ العملية: "+e.message;

export default function AppAdsWorkspace(){
 const companyId=sessionStorage.getItem("zed-company-id")||"";
 const [rows,setRows]=useState<Ad[]>([]),[apps,setApps]=useState<Option[]>([]),[brands,setBrands]=useState<Option[]>([]),[activities,setActivities]=useState<Option[]>([]);
 const [loading,setLoading]=useState(true),[saving,setSaving]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState("");
 const [editing,setEditing]=useState<Ad|null>(null),[open,setOpen]=useState(false),[removing,setRemoving]=useState<Ad|null>(null);
 const [appId,setAppId]=useState(""),[activity,setActivity]=useState(""),[slot,setSlot]=useState("1"),[brandId,setBrandId]=useState("");

 const load=async()=>{
  if(!supabase||!companyId){setError("جلسة الشركة غير متاحة.");setLoading(false);return;}
  setLoading(true);setError("");
  const [ads,a,b,t]=await Promise.all([
   supabase.from("erp_app_ticker_ads").select("id,app_id,activity_code,slot_no,brand_id").eq("company_id",companyId).order("slot_no"),
   supabase.from("erp_managed_apps").select("id,display_name").eq("company_id",companyId).order("display_name"),
   supabase.from("erp_brands").select("id,brand_name").eq("company_id",companyId).eq("is_active",true).order("brand_name"),
   supabase.from("activity_types").select("code,name").eq("is_active",true).order("sort_order"),
  ]);
  const failed=ads.error||a.error||b.error||t.error;
  if(failed)setError(arabicError(failed));
  setRows((ads.data||[]) as Ad[]);
  setApps((a.data||[]).map(x=>({value:x.id,label:x.display_name})));
  setBrands((b.data||[]).map(x=>({value:x.id,label:x.brand_name})));
  setActivities((t.data||[]).filter(x=>x.code).map(x=>({value:x.code,label:x.name})));
  setLoading(false);
 };
 useEffect(()=>{void load();},[companyId]);

 const label=(list:Option[],value:string|null)=>list.find(o=>o.value===value)?.label||"—";
 const reset=()=>{setEditing(null);setAppId("");setActivity("");setSlot("1");setBrandId("");};
 const close=()=>{setOpen(false);setError("");reset();};
 const edit=(row?:Ad)=>{reset();setError("");setNotice("");setOpen(true);if(row){setEditing(row);setAppId(row.app_id);setActivity(row.activity_code||"");setSlot(String(row.slot_no));setBrandId(row.brand_id);}};

 const save=async():Promise<boolean>=>{
  if(!supabase||!companyId)return false;
  const slotNo=Number(slot);
  if(!appId||!brandId||!Number.isInteger(slotNo)||slotNo<1){setError("اختر التطبيق والبراند وأدخل رقم موضع صحيحًا أكبر من صفر.");return false;}
  setSaving(true);setError("");
  const payload={company_id:companyId,app_id:appId,activity_code:activity||null,slot_no:slotNo,brand_id:brandId,updated_at:new Date().toISOString()};
  const result=editing
   ?await supabase.from("erp_app_ticker_ads").update(payload).eq("id",editing.id).eq("company_id",companyId).select("id")
   :await supabase.from("erp_app_ticker_ads").insert(payload).select("id");
  setSaving(false);
  if(result.error){setError(arabicError(result.error));return false;}
  if(!result.data?.length){setError("لم يتم الحفظ. تأكد من صلاحيتك.");return false;}
  close();setNotice("تم حفظ الإعلان.");await load();return true;
 };

 const remove=async()=>{
  if(!supabase||!removing)return;
  setSaving(true);setError("");setNotice("");
  const {data,error}=await supabase.from("erp_app_ticker_ads").delete().eq("id",removing.id).eq("company_id",companyId).select("id");
  setSaving(false);setRemoving(null);
  if(error){setError(arabicError(error));return;}
  if(!data?.length){setError("لم يتم الحذف. تأكد من صلاحيتك.");return;}
  setNotice("تم حذف الإعلان.");await load();
 };

 const select=(title:string,value:string,set:(v:string)=>void,list:Option[],empty:string)=><label><span>{title}</span><select value={value} onChange={e=>set(e.target.value)}><option value="">{empty}</option>{list.map(o=><option key={o.value} value={o.value}>{o.label}</option>)}</select></label>;

 return <section className="workspace-card">
  <header className="workspace-heading"><div><Sparkles/><div><h2>إعلانات التطبيق</h2><p>مواضع الإعلانات وربطها بالتطبيق والنشاط والبراند</p></div></div><div style={{display:"flex",gap:7}}><button className="operation-add" type="button" onClick={()=>void load()}><RefreshCw size={15}/> تحديث</button><button className="operation-add" type="button" onClick={()=>edit()}><Plus size={15}/> إضافة إعلان</button></div></header>
  {error&&!open&&<div className="operation-feedback warning" role="alert">{error}</div>}{notice&&<div className="operation-feedback" role="status">{notice}</div>}
  {removing&&<div className="operation-feedback warning" role="alertdialog" aria-label="تأكيد الحذف">حذف إعلان الموضع {removing.slot_no}؟ <button className="operation-save" type="button" disabled={saving} onClick={()=>void remove()}>تأكيد الحذف</button> <button className="operation-reset" type="button" onClick={()=>setRemoving(null)}>إلغاء</button></div>}
  <div className="operation-table-scroll"><table><thead><tr><th>م</th><th>موضع الإعلان</th><th>التطبيق</th><th>النشاط</th><th>البراند</th><th>إجراءات</th></tr></thead><tbody>
   {loading?<tr><td colSpan={6}>جارٍ التحميل...</td></tr>:!rows.length?<tr><td colSpan={6}>لا توجد إعلانات.</td></tr>:rows.map((r,i)=><tr key={r.id}><td>{i+1}</td><td>{r.slot_no}</td><td>{label(apps,r.app_id)}</td><td>{r.activity_code?label(activities,r.activity_code):"كل الأنشطة"}</td><td>{label(brands,r.brand_id)}</td><td><button className="operation-grid-edit" type="button" title="تعديل" aria-label={"تعديل الموضع "+r.slot_no} onClick={()=>edit(r)}><Pencil size={15}/></button> <button className="operation-grid-edit" type="button" title="حذف" aria-label={"حذف الموضع "+r.slot_no} onClick={()=>setRemoving(r)}><Trash2 size={15}/></button></td></tr>)}
  </tbody></table></div>
  {open&&<EditDrawer title={editing?"تعديل إعلان":"إضافة إعلان"} initialMode="edit" dirty={true} saving={saving} error={error} onSave={save} onDiscard={reset} onClose={close}>
   <div className="operation-form-grid">{select("التطبيق",appId,setAppId,apps,"اختر التطبيق")}{select("النشاط",activity,setActivity,activities,"كل الأنشطة")}{select("البراند",brandId,setBrandId,brands,"اختر البراند")}<label><span>موضع الإعلان</span><input type="number" min={1} step={1} value={slot} onChange={e=>setSlot(e.target.value)}/></label></div>
   <div className="operation-actions"><button className="operation-save" type="button" disabled={saving} onClick={()=>window.dispatchEvent(new Event("zed:edit-save"))}><Save size={15}/>{saving?"جارٍ الحفظ...":"حفظ الإعلان"}</button><button className="operation-reset" type="button" onClick={close}>إلغاء</button></div>
  </EditDrawer>}
 </section>;
}
