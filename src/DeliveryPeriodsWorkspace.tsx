import {useEffect,useState} from "react";
import {supabase} from "./supabase";
import {Plus,RefreshCw,Save,Clock3,Edit3} from "lucide-react";
type Period={id:string;period_code:string;period_name:string;starts_at:string;ends_at:string;is_active:boolean};
export default function DeliveryPeriodsWorkspace(){
 const companyId=sessionStorage.getItem("zed-company-id")||"";
 const [rows,setRows]=useState<Period[]>([]),[loading,setLoading]=useState(true),[saving,setSaving]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState("");
 const [editing,setEditing]=useState<Period|null>(null);
 const [code,setCode]=useState(""),[name,setName]=useState(""),[start,setStart]=useState("08:00"),[end,setEnd]=useState("12:00"),[active,setActive]=useState(true);
 const load=async()=>{if(!supabase||!companyId){setError("جلسة الشركة غير متاحة.");setLoading(false);return;}setLoading(true);const {data,error}=await supabase.from("erp_delivery_periods").select("id,period_code,period_name,starts_at,ends_at,is_active").eq("company_id",companyId).order("starts_at");if(error)setError(error.message);else setRows((data||[]) as Period[]);setLoading(false);};
 useEffect(()=>{void load();},[companyId]);
 const reset=()=>{setEditing(null);setCode("");setName("");setStart("08:00");setEnd("12:00");setActive(true);};
 const edit=(row?:Period)=>{if(!row){reset();return;}setEditing(row);setCode(row.period_code);setName(row.period_name);setStart(row.starts_at.slice(0,5));setEnd(row.ends_at.slice(0,5));setActive(row.is_active);};
 const save=async()=>{if(!supabase||!companyId)return;if(!code.trim()||!name.trim()||start>=end){setError("أدخل كودًا واسمًا صحيحين، ويجب أن يكون وقت النهاية بعد البداية.");return;}setSaving(true);setError("");setNotice("");const payload={company_id:companyId,period_code:code.trim(),period_name:name.trim(),starts_at:start+":00",ends_at:end+":00",is_active:active,updated_at:new Date().toISOString()};const result=editing?await supabase.from("erp_delivery_periods").update(payload).eq("id",editing.id).eq("company_id",companyId):await supabase.from("erp_delivery_periods").insert(payload);if(result.error)setError(result.error.message);else{setNotice("تم حفظ فترة التوصيل.");reset();await load();}setSaving(false);};
 return <section className="workspace-card"><header className="workspace-heading"><div><Clock3/><div><h2>فترات التوصيل</h2><p>تعريف الفترات التي يمكن اختيارها في فاتورة البيع</p></div></div><button className="operation-add" onClick={()=>void load()}><RefreshCw size={15}/> تحديث</button></header>
 {error&&<div className="operation-feedback warning">{error}</div>}{notice&&<div className="operation-feedback">{notice}</div>}
 <div className="operation-form-grid"><label><span>كود الفترة</span><input value={code} onChange={e=>setCode(e.target.value)}/></label><label><span>اسم الفترة</span><input value={name} onChange={e=>setName(e.target.value)}/></label><label><span>من</span><input type="time" value={start} onChange={e=>setStart(e.target.value)}/></label><label><span>إلى</span><input type="time" value={end} onChange={e=>setEnd(e.target.value)}/></label><label className="invoice-tax-toggle"><input type="checkbox" checked={active} onChange={e=>setActive(e.target.checked)}/> نشطة</label></div>
 <div className="operation-actions"><button className="operation-save" disabled={saving} onClick={()=>void save()}><Save size={15}/>{saving?"جارٍ الحفظ...":editing?"حفظ التعديل":"إضافة الفترة"}</button><button className="operation-reset" onClick={reset}>جديد</button></div>
 <div className="operation-table-scroll"><table><thead><tr><th>م</th><th>كود الفترة</th><th>اسم الفترة</th><th>من</th><th>إلى</th><th>الحالة</th><th>تعديل</th></tr></thead><tbody>{loading?<tr><td colSpan={7}>جارٍ التحميل...</td></tr>:rows.map((r,i)=><tr key={r.id}><td>{i+1}</td><td>{r.period_code}</td><td>{r.period_name}</td><td>{r.starts_at.slice(0,5)}</td><td>{r.ends_at.slice(0,5)}</td><td>{r.is_active?"نشطة":"غير نشطة"}</td><td><button className="operation-grid-edit" type="button" title="تعديل" aria-label={"تعديل "+r.period_name} onClick={()=>edit(r)}><Edit3 size={15}/></button></td></tr>)}</tbody></table></div>
 </section>;
}
