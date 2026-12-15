import {useEffect,useMemo,useState} from "react";
import {Save,RefreshCw,Search,ShieldCheck} from "lucide-react";
import {supabase} from "./supabase";

type Customer={id:string;party_code:string;party_name:string;transaction_type:string|null;credit_limit:number|null;credit_days:number|null;credit_method:string|null;credit_invoice_count:number|null;credit_notes:string|null};
const methods=[
 {value:"full_settlement",label:"السماح بعد سداد المديونية بالكامل"},
 {value:"last_installment",label:"السماح في آخر دفعة حسب مدة الائتمان"},
 {value:"oldest_invoice_first",label:"سداد الفاتورة القديمة وبقاء الجديدة"},
 {value:"keep_last_n_invoices",label:"السماح ببقاء عدد محدد من الفواتير"}
];
const money=(v:number)=>new Intl.NumberFormat("ar-EG",{maximumFractionDigits:2}).format(v||0);
export default function CustomerCreditWorkspace(){
 const companyId=sessionStorage.getItem("zed-company-id")||"",userId=sessionStorage.getItem("zed-user-id")||"",role=sessionStorage.getItem("zed-member-role")||"viewer";
 const [rows,setRows]=useState<Customer[]>([]),[selectedId,setSelectedId]=useState(""),[query,setQuery]=useState("");
 const [transactionType,setTransactionType]=useState("نقدي"),[limit,setLimit]=useState("0"),[days,setDays]=useState("0"),[method,setMethod]=useState("full_settlement"),[invoiceCount,setInvoiceCount]=useState("0"),[notes,setNotes]=useState("");
 const [canEdit,setCanEdit]=useState(["owner","admin"].includes(role)),[loading,setLoading]=useState(true),[saving,setSaving]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState("");
 const selected=rows.find(x=>x.id===selectedId);
 const visible=useMemo(()=>rows.filter(x=>(x.party_code+" "+x.party_name+" "+(x.credit_notes||"")).toLowerCase().includes(query.toLowerCase())),[rows,query]);
 const load=async()=>{
  if(!supabase||!companyId||!userId){setError("يلزم تسجيل الدخول إلى المنشأة لفتح بيانات ائتمان العملاء.");setLoading(false);return;}
  setLoading(true);setError("");
  const [customers,permission]=await Promise.all([
   supabase.from("erp_parties").select("id,party_code,party_name,transaction_type,credit_limit,credit_days,credit_method,credit_invoice_count,credit_notes").eq("company_id",companyId).in("party_kind",["customer","both"]).order("party_code").limit(3000),
   supabase.from("erp_user_permissions").select("allow_access,can_edit").eq("company_id",companyId).eq("user_id",userId).eq("menu_key","مبيعات::بيانات أساسية::ائتمان العملاء").maybeSingle()
  ]);
  if(customers.error){setError("تعذر تحميل بيانات ائتمان العملاء: "+customers.error.message);setLoading(false);return;}
  setRows((customers.data||[]) as Customer[]);
  if(permission.data?.allow_access&&permission.data?.can_edit)setCanEdit(true);
  setLoading(false);
 };
 useEffect(()=>{void load();},[companyId,userId]);
 useEffect(()=>{if(!selected)return;setTransactionType(selected.transaction_type||"نقدي");setLimit(String(selected.credit_limit??0));setDays(String(selected.credit_days??0));setMethod(selected.credit_method||"full_settlement");setInvoiceCount(String(selected.credit_invoice_count??0));setNotes(selected.credit_notes||"");setError("");setNotice("");},[selectedId]);
 const save=async()=>{
  if(!supabase||!selected||!canEdit)return;
  const n=Number(limit),d=Number(days),count=Number(invoiceCount);
  if(!Number.isFinite(n)||n<0||!Number.isInteger(d)||d<0||!Number.isInteger(count)||count<0){setError("أدخل قيمة ائتمان ومدة وعدد فواتير صحيحة وغير سالبة.");return;}
  if(transactionType==="نقدي"&&(n>0||d>0)){setError("العميل النقدي لا يحتاج إلى حد أو مدة ائتمان؛ اجعل القيم صفرًا.");return;}
  setSaving(true);setError("");setNotice("");
  const {error:e}=await supabase.from("erp_parties").update({transaction_type:transactionType,credit_limit:n,credit_days:d,credit_method:method,credit_invoice_count:count,credit_notes:notes.trim()||null}).eq("id",selected.id).eq("company_id",companyId);
  if(e)setError("تعذر حفظ سياسة الائتمان: "+e.message);
  else{setRows(old=>old.map(x=>x.id===selected.id?{...x,transaction_type:transactionType,credit_limit:n,credit_days:d,credit_method:method,credit_invoice_count:count,credit_notes:notes.trim()||null}:x));setNotice("تم حفظ سياسة ائتمان العميل.");}
  setSaving(false);
 };
 const labelStyle={display:"block",width:"100%",padding:10,border:"1px solid #d9cce5",borderRadius:8,boxSizing:"border-box" as const};
 return <section dir="rtl" style={{display:"grid",gap:14,color:"#2c2035"}}>
  <header style={{background:"#3E007D",color:"white",borderRadius:14,padding:16,display:"flex",justifyContent:"space-between",alignItems:"center",gap:12,flexWrap:"wrap"}}>
   <div><h2 style={{margin:0,fontSize:21}}>ائتمان العملاء</h2><small>تعديل نوع التعامل وشروط الائتمان من هذه الشاشة فقط.</small></div>
   <button onClick={()=>void load()} disabled={loading} style={{background:"white",color:"#3E007D",border:0,borderRadius:9,padding:"9px 14px",fontWeight:800,display:"flex",gap:7,alignItems:"center"}}><RefreshCw size={15}/> تحديث</button>
  </header>
  {error&&<div role="alert" style={{background:"#fff0f0",color:"#9a2020",padding:10,borderRadius:8}}>{error}</div>}
  {notice&&<div role="status" style={{background:"#edf8f0",color:"#216b37",padding:10,borderRadius:8}}>{notice}</div>}
  {loading?<p>جارٍ تحميل العملاء...</p>:<div style={{display:"grid",gridTemplateColumns:"minmax(280px,1fr) minmax(320px,1.4fr)",gap:14}}>
   <div style={{border:"1px solid #e8dff0",borderRadius:12,padding:12,minWidth:0}}>
    <label style={{display:"flex",gap:7,alignItems:"center",border:"1px solid #ddd2e7",borderRadius:8,padding:8}}><Search size={16}/><input aria-label="بحث العملاء" value={query} onChange={e=>setQuery(e.target.value)} placeholder="بحث بكود أو اسم العميل أو الملاحظات" style={{border:0,outline:0,width:"100%"}}/></label>
    <div style={{maxHeight:580,overflow:"auto",marginTop:8}}>{visible.map(x=><button key={x.id} onClick={()=>setSelectedId(x.id)} style={{display:"block",width:"100%",textAlign:"right",padding:11,marginBottom:6,borderRadius:9,border:selectedId===x.id?"2px solid #3E007D":"1px solid #e8dff0",background:selectedId===x.id?"#f7f1fc":"white",color:"#30233b"}}>
     <b>{x.party_code} — {x.party_name}</b><small style={{display:"block",marginTop:4}}>{x.transaction_type||"نقدي"} · حد {money(Number(x.credit_limit)||0)} ج.م · {x.credit_days||0} يوم</small>
     <small style={{display:"block",marginTop:3,color:"#765d82"}}>ملاحظات مسؤول الائتمان: {x.credit_notes||"لا توجد ملاحظات"}</small>
    </button>)}</div>
   </div>
   <div style={{border:"1px solid #e8dff0",borderRadius:12,padding:14,minWidth:0}}>
    {selected?<><h3 style={{marginTop:0}}>{selected.party_code} — {selected.party_name}</h3>
     {!canEdit&&<p style={{color:"#9a2020"}}>لديك صلاحية العرض فقط. يلزم منح صلاحية تعديل ائتمان العملاء.</p>}
     <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(180px,1fr))",gap:10}}>
      <label>نوع العميل<select disabled={!canEdit} value={transactionType} onChange={e=>setTransactionType(e.target.value)} style={labelStyle}><option>نقدي</option><option>آجل</option></select></label>
      <label>قيمة الائتمان (ج.م)<input disabled={!canEdit||transactionType==="نقدي"} type="number" min="0" step="0.01" value={limit} onChange={e=>setLimit(e.target.value)} style={labelStyle}/></label>
      <label>مدة الائتمان (يوم)<input disabled={!canEdit||transactionType==="نقدي"} type="number" min="0" step="1" value={days} onChange={e=>setDays(e.target.value)} style={labelStyle}/></label>
      <label>طريقة الائتمان<select disabled={!canEdit||transactionType==="نقدي"} value={method} onChange={e=>setMethod(e.target.value)} style={labelStyle}>{methods.map(m=><option key={m.value} value={m.value}>{m.label}</option>)}</select></label>
      <label>عدد الفواتير القديمة المسموح ببقائها<input disabled={!canEdit||transactionType==="نقدي"||method!=="keep_last_n_invoices"} type="number" min="0" step="1" value={invoiceCount} onChange={e=>setInvoiceCount(e.target.value)} style={labelStyle}/></label>
     </div>
     <label style={{display:"block",marginTop:12}}>ملاحظات مسؤول الائتمان<textarea disabled={!canEdit} value={notes} onChange={e=>setNotes(e.target.value)} rows={3} style={{...labelStyle,resize:"vertical"}}/></label>
     <p style={{fontSize:12,color:"#75647f"}}><ShieldCheck size={14} style={{verticalAlign:"middle"}}/> تظهر هذه البيانات للقراءة فقط في فاتورة البيع، ويكون تعديلها من شاشة ائتمان العملاء.</p>
     <button onClick={()=>void save()} disabled={!canEdit||saving} style={{background:"#3E007D",color:"white",border:0,borderRadius:9,padding:"10px 18px",fontWeight:800,marginTop:10}}><Save size={15} style={{verticalAlign:"middle"}}/> {saving?"جارٍ الحفظ...":"حفظ سياسة الائتمان"}</button>
    </>:<p>اختر عميلًا من القائمة لعرض أو تعديل بيانات ائتمانه.</p>}
   </div>
  </div>}
 </section>;
}
