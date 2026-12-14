import {useEffect,useMemo,useState} from "react";
import {Activity,Database,RefreshCw,Search} from "lucide-react";
import {supabase} from "./supabase";
type Credential=Record<string,any>;
type Usage=Record<string,any>;
export default function ApiUsageReportWorkspace(){
 const companyId=sessionStorage.getItem("zed-company-id")||"";
 const [rows,setRows]=useState<Credential[]>([]),[loading,setLoading]=useState(true),[error,setError]=useState(""),[query,setQuery]=useState(""),[usageAvailable,setUsageAvailable]=useState(true);
 const load=async()=>{
  if(!supabase||!companyId){setError("سجّل الدخول إلى المنشأة لعرض استهلاك API الفعلي.");setLoading(false);return;}
  setLoading(true);setError("");
  try{
   const {data:keys,error:keyError}=await supabase.from("erp_api_credentials").select("id,label,key_prefix,scopes,expires_at,last_used_at,revoked_at,created_at").eq("company_id",companyId).order("created_at",{ascending:false});
   if(keyError)throw keyError;
   const ids=(keys||[]).map((key:any)=>key.id).filter(Boolean);
   let usage:Usage[]=[];
   if(ids.length){
    const result=await supabase.from("erp_api_usage_buckets").select("key_id,window_start,request_count").in("key_id",ids);
    if(result.error){setUsageAvailable(false);}else{usage=(result.data||[]) as Usage[];setUsageAvailable(true);}
   }
   const totals=new Map<string,{requests:number;lastWindow:string|null}>();
   for(const bucket of usage){const id=String(bucket.key_id),current=totals.get(id)||{requests:0,lastWindow:null};current.requests+=Number(bucket.request_count)||0;if(!current.lastWindow||String(bucket.window_start)>current.lastWindow)current.lastWindow=String(bucket.window_start);totals.set(id,current);}
   setRows((keys||[]).map((key:any)=>({...key,request_count_total:totals.get(String(key.id))?.requests??null,last_window:totals.get(String(key.id))?.lastWindow??null})));
  }catch(e:any){setError("تعذر تحميل تقرير استهلاك API: "+(e?.message||String(e)));setRows([]);}
  finally{setLoading(false);}
 };
 useEffect(()=>{void load();},[companyId]);
 const visible=useMemo(()=>rows.filter(r=>[r.label,r.key_prefix,r.scopes].join(" ").toLowerCase().includes(query.toLowerCase())),[rows,query]);
 const number=(v:any)=>v==null?"غير متاح":Number(v).toLocaleString("ar-EG");
 const date=(v:any)=>v?new Date(v).toLocaleString("ar-EG"):"—";
 return <section className="live-business" dir="rtl">
  <header className="live-business-head"><span><Activity size={23}/></span><div><small>تقرير مرتبط بسجلات استخدام مفاتيح API</small><h2>تقرير استهلاك API</h2><p>إجمالي عدد الطلبات المسجلة لكل مفتاح، وآخر فترة استخدام. لا يعرض أي قيمة سرية للمفتاح.</p></div><b>{rows.length.toLocaleString("ar-EG")} مفتاح</b></header>
  <div className="live-business-tools"><div><Search size={16}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="ابحث باسم المفتاح أو البادئة أو النطاق..."/></div><button onClick={()=>void load()} disabled={loading}><RefreshCw size={15}/> تحديث</button></div>
  {error&&<div className="live-business-error" role="alert">{error}</div>}
  {!usageAvailable&&!error&&<div className="live-business-error" role="status">تعذر قراءة مجاميع الطلبات من سجل الاستخدام؛ بيانات المفاتيح متاحة لكن أعداد الطلبات غير متاحة وفق صلاحيات قاعدة البيانات.</div>}
  <div className="live-business-caption"><span><Database size={14}/> سجلات المنشأة الفعلية — قراءة فقط</span><span>عرض {visible.length} من {rows.length}</span></div>
  <div className="live-business-table"><table><thead><tr><th>اسم المفتاح</th><th>البادئة</th><th>النطاقات</th><th>إجمالي الطلبات</th><th>آخر فترة استخدام</th><th>آخر استخدام</th><th>ينتهي في</th><th>الحالة</th></tr></thead><tbody>{visible.map(r=><tr key={r.id}><td>{r.label||"—"}</td><td>{r.key_prefix||"—"}</td><td>{Array.isArray(r.scopes)?r.scopes.join("، "):String(r.scopes||"—")}</td><td>{number(r.request_count_total)}</td><td>{date(r.last_window)}</td><td>{date(r.last_used_at)}</td><td>{date(r.expires_at)}</td><td>{r.revoked_at?"ملغى":r.expires_at&&new Date(r.expires_at)<new Date()?"منتهي":"نشط"}</td></tr>)}{!loading&&!visible.length&&<tr><td colSpan={8} className="live-business-empty">لا توجد مفاتيح API مسجلة مطابقة.</td></tr>}</tbody></table>{loading&&<div className="live-business-empty">جارٍ تحميل تقرير الاستخدام...</div>}</div>
  <p className="live-business-guard">يعرض التقرير عدد الطلبات الموجودة في جداول الاستخدام فقط؛ ولا يقدّر طلبات غير مسجلة أو أحداثًا لم تصل إلى قاعدة البيانات.</p>
 </section>;
}
