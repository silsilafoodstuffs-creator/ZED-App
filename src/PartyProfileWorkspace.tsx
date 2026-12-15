import {useEffect,useMemo,useState} from "react";
import {ArrowDownLeft,ArrowUpRight,BookOpen,Plus,RefreshCw,Trash2,X} from "lucide-react";
import {supabase} from "./supabase";

type Party={id:string;company_id?:string;party_code:string;party_name:string;can_be_customer:boolean;can_be_supplier:boolean;party_kind:string;phone?:string|null;whatsapp?:string|null;email?:string|null;tax_number?:string|null;address?:string|null;governorate?:string|null;district?:string|null;credit_limit?:number;opening_balance?:number};
type Relationship={id:string;company_id:string;supplier_party_id:string;customer_party_id:string;is_active:boolean};
type LedgerRow={id:string;account_id:string;description:string|null;debit:number;credit:number;entry:any};
const money=(v:number)=>new Intl.NumberFormat("ar-EG",{minimumFractionDigits:2,maximumFractionDigits:2}).format(v);
const sourceLabels:Record<string,string>={sales_accounting:"بيع",purchase_accounting:"شراء",receipt:"سند قبض",payment:"سند صرف",manual:"قيد يومية",settlement:"تسوية",financial_settlement:"تسوية مالية"};
export default function PartyProfileWorkspace({party,companyId,canWrite,onClose}:{party:Party;companyId:string;canWrite:boolean;onClose:()=>void}){
 const [tab,setTab]=useState<"overview"|"relations"|"ledger">("overview");
 const [parties,setParties]=useState<Party[]>([]);
 const [relations,setRelations]=useState<Relationship[]>([]);
 const [ledger,setLedger]=useState<LedgerRow[]>([]);
 const [filter,setFilter]=useState("all");
 const [selected,setSelected]=useState("");
 const [relationshipRole,setRelationshipRole]=useState<"supplier"|"customer">(party.can_be_supplier?"supplier":"customer");
 const [loading,setLoading]=useState(true);
 const [saving,setSaving]=useState(false);
 const [message,setMessage]=useState("");
 const [error,setError]=useState("");
 const [ledgerWarning,setLedgerWarning]=useState("");
 const load=async()=>{
  if(!supabase){setError("قاعدة البيانات غير متاحة.");setLoading(false);return;}
  setLoading(true);setError("");
  const [p,r,m]=await Promise.all([
   supabase.from("erp_parties").select("id,company_id,party_code,party_name,party_kind,can_be_customer,can_be_supplier,phone,whatsapp,email,tax_number,address,governorate,district,credit_limit,opening_balance").eq("company_id",companyId).eq("is_active",true).order("party_name").limit(3000),
   supabase.from("erp_party_trade_relationships").select("id,company_id,supplier_party_id,customer_party_id,is_active").eq("company_id",companyId).eq("is_active",true).or("supplier_party_id.eq."+party.id+",customer_party_id.eq."+party.id),
   supabase.from("erp_operational_account_mappings").select("accounts_receivable_account_id,accounts_payable_account_id").eq("company_id",companyId).maybeSingle()
  ]);
  if(p.error||r.error||m.error){setError(p.error?.message||r.error?.message||m.error?.message||"تعذر تحميل الملف التجاري.");setLoading(false);return;}
  const controlAccountIds=[m.data?.accounts_receivable_account_id,m.data?.accounts_payable_account_id].filter(Boolean) as string[];
  const l=controlAccountIds.length?await supabase.from("erp_journal_lines").select("id,account_id,description,debit,credit,entry:erp_journal_entries!inner(id,company_id,entry_number_display,entry_date,description,source_type,status,source_id)").eq("party_id",party.id).in("account_id",controlAccountIds).eq("entry.company_id",companyId).eq("entry.status","posted").limit(5000):{data:[],error:null};
  if(l.error){setError(l.error.message);setLoading(false);return;}
  setLedgerWarning(controlAccountIds.length?"":"لم تُضبط بعد حسابات مراقبة العملاء والموردين في خريطة الحسابات التشغيلية؛ لذلك لم يُحتسب رصيد كشف الحساب.");
  setParties((p.data||[]) as Party[]);setRelations((r.data||[]) as Relationship[]);setLedger((l.data||[]) as unknown as LedgerRow[]);setLoading(false);
 };
 useEffect(()=>{void load();},[party.id,companyId]);
 const byId=useMemo(()=>new Map(parties.map(x=>[x.id,x])),[parties]);
 const related=useMemo(()=>relations.map(rel=>({rel,other:byId.get(rel.supplier_party_id===party.id?rel.customer_party_id:rel.supplier_party_id)})).filter(x=>x.other),[relations,byId,party.id]);
 const addRelation=async()=>{
  if(!supabase||!selected)return;
  const counterpart=byId.get(selected);if(!counterpart){setError("اختر طرفًا صحيحًا.");return;}
  const supplierId=relationshipRole==="supplier"?party.id:selected;
  const customerId=relationshipRole==="supplier"?selected:party.id;
  const supplier=byId.get(supplierId),customer=byId.get(customerId);
  if(!supplier||!customer||!supplier.can_be_supplier||!customer.can_be_customer){setError("العلاقة تتطلب موردًا مسموحًا له بالتوريد وعميلًا مسموحًا له بالشراء.");return;}
  setSaving(true);setError("");const {error:e}=await supabase.from("erp_party_trade_relationships").upsert({company_id:companyId,supplier_party_id:supplierId,customer_party_id:customerId,is_active:true},{onConflict:"company_id,supplier_party_id,customer_party_id"});
  if(e)setError(e.message);else{setMessage("تم حفظ العلاقة التجارية.");setSelected("");await load();}setSaving(false);
 };
 const removeRelation=async(id:string)=>{if(!supabase||!canWrite||!window.confirm("إيقاف العلاقة التجارية؟ لن تُحذف الفواتير أو الحركات السابقة."))return;const {error:e}=await supabase.from("erp_party_trade_relationships").update({is_active:false}).eq("id",id).eq("company_id",companyId);if(e)setError(e.message);else{setMessage("تم إيقاف العلاقة دون حذف تاريخها.");await load();}};
 const entries=useMemo(()=>{
  const grouped=new Map<string,{entry:any;debit:number;credit:number;lines:LedgerRow[]}>();
  for(const row of ledger){const e=row.entry;if(!e||!e.id)continue;const current=grouped.get(e.id)||{entry:e,debit:0,credit:0,lines:[]};current.debit+=Number(row.debit)||0;current.credit+=Number(row.credit)||0;current.lines.push(row);grouped.set(e.id,current);}
  return [...grouped.values()].sort((a,b)=>String(a.entry.entry_date).localeCompare(String(b.entry.entry_date))||String(a.entry.entry_number_display).localeCompare(String(b.entry.entry_number_display)));
 },[ledger]);
 const visible=useMemo(()=>entries.filter(x=>filter==="all"||(filter==="sales"&&x.entry.source_type==="sales_accounting")||(filter==="purchase"&&x.entry.source_type==="purchase_accounting")||(filter==="receipt"&&/receipt|قبض/i.test(x.entry.source_type||""))||(filter==="payment"&&/payment|صرف/i.test(x.entry.source_type||""))||(filter==="other"&&!["sales_accounting","purchase_accounting"].includes(x.entry.source_type))),[entries,filter]);
 const totals=useMemo(()=>visible.reduce((a,x)=>({debit:a.debit+x.debit,credit:a.credit+x.credit}),{debit:0,credit:0}),[visible]);
 const [docTypes,setDocTypes]=useState<Record<string,string>>({});
 useEffect(()=>{if(!supabase||!entries.length)return;const client=supabase;let cancelled=false;const run=async()=>{const sales=entries.filter(x=>x.entry.source_type==="sales_accounting").map(x=>x.entry.source_id).filter(Boolean);const purchases=entries.filter(x=>x.entry.source_type==="purchase_accounting").map(x=>x.entry.source_id).filter(Boolean);const [s,p]=await Promise.all([sales.length?client.from("erp_sales_documents").select("id,document_type").eq("company_id",companyId).in("id",sales):Promise.resolve({data:[],error:null}),purchases.length?client.from("erp_purchase_documents").select("id,document_type").eq("company_id",companyId).in("id",purchases):Promise.resolve({data:[],error:null})]);if(cancelled)return;setDocTypes(Object.fromEntries([...(s.data||[]).map((x:any)=>[x.id,"sale:"+x.document_type]),...(p.data||[]).map((x:any)=>[x.id,"purchase:"+x.document_type])]));};void run();return()=>{cancelled=true};},[entries,companyId]);
 const label=(e:any)=>{const d=docTypes[e.source_id];if(d==="sale:return")return "مرتجع بيع";if(d==="purchase:return")return "مرتجع شراء";if(d==="sale:invoice")return "فاتورة بيع";if(d==="purchase:invoice")return "فاتورة شراء";if(d==="sale:delivery")return "إذن تسليم";if(d==="purchase:receipt")return "إذن استلام";return sourceLabels[e.source_type]||e.description||"حركة محاسبية";};
 const running=useMemo(()=>{let balance=0;return entries.map(x=>{balance+=x.debit-x.credit;return {...x,balance};});},[entries]);
 const runningById=new Map(running.map(x=>[x.entry.id,x.balance]));
 const canAddAsSupplier=party.can_be_supplier,canAddAsCustomer=party.can_be_customer;
 const choices=parties.filter(x=>x.id!==party.id&&(relationshipRole==="supplier"?x.can_be_customer:x.can_be_supplier));
 return <div dir="rtl" style={{position:"fixed",inset:0,zIndex:1200,background:"rgba(20,10,30,.48)",display:"grid",placeItems:"center",padding:14}}>
  <section style={{width:"min(1180px,98vw)",maxHeight:"94vh",overflow:"auto",background:"#fff",borderRadius:16,padding:20,boxShadow:"0 24px 80px #0004"}}>
   <header style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:12,borderBottom:"1px solid #ddd",paddingBottom:12}}><div><small style={{color:"#76558e"}}>الملف التجاري الموحد · {party.party_code}</small><h2 style={{margin:"4px 0",color:"#3E007D"}}>{party.party_name}</h2><div style={{display:"flex",gap:8,flexWrap:"wrap"}}>{party.can_be_customer&&<span>عميل</span>}{party.can_be_supplier&&<span>مورد</span>}</div></div><button onClick={onClose} aria-label="إغلاق"><X/></button></header>
   <nav style={{display:"flex",gap:8,margin:"14px 0",flexWrap:"wrap"}}>{[["overview","البيانات التجارية"],["relations","العلاقات التجارية"],["ledger","كشف الحساب الموحد"]].map(([key,label])=><button key={key} onClick={()=>setTab(key as any)} style={{padding:"9px 15px",borderRadius:9,border:"1px solid #b9a4ca",background:tab===key?"#3E007D":"#fff",color:tab===key?"#fff":"#3E007D",fontWeight:700}}>{label}</button>)}</nav>
   {message&&<p style={{color:"#276749"}}>{message}</p>}{error&&<p role="alert" style={{color:"#b42318"}}>{error}</p>}
   {loading?<p>جارٍ تحميل بيانات الملف...</p>:tab==="overview"?<div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(190px,1fr))",gap:10}}><article style={{padding:14,border:"1px solid #ddd",borderRadius:10}}><small>الكود</small><h3>{party.party_code}</h3></article><article style={{padding:14,border:"1px solid #ddd",borderRadius:10}}><small>الصفة التجارية</small><h3>{[party.can_be_customer&&"عميل",party.can_be_supplier&&"مورد"].filter(Boolean).join(" / ")||"غير محدد"}</h3></article><article style={{padding:14,border:"1px solid #ddd",borderRadius:10}}><small>عدد العلاقات النشطة</small><h3>{related.length}</h3></article><article style={{padding:14,border:"1px solid #ddd",borderRadius:10}}><small>عدد القيود المرحلة المرتبطة</small><h3>{entries.length}</h3></article><article style={{padding:14,border:"1px solid #ddd",borderRadius:10}}><small>الهاتف / واتساب</small><h3>{party.phone||party.whatsapp||"—"}</h3></article><article style={{padding:14,border:"1px solid #ddd",borderRadius:10}}><small>البريد الإلكتروني</small><h3>{party.email||"—"}</h3></article><article style={{padding:14,border:"1px solid #ddd",borderRadius:10}}><small>الرقم الضريبي</small><h3>{party.tax_number||"—"}</h3></article><article style={{padding:14,border:"1px solid #ddd",borderRadius:10}}><small>العنوان</small><h3>{[party.governorate,party.district,party.address].filter(Boolean).join(" / ")||"—"}</h3></article></div>:tab==="relations"?<div style={{display:"grid",gap:14}}><div style={{display:"flex",gap:10,alignItems:"center",flexWrap:"wrap"}}>{canAddAsSupplier&&canAddAsCustomer&&<select aria-label="اتجاه العلاقة" value={relationshipRole} onChange={e=>{setRelationshipRole(e.target.value as "supplier"|"customer");setSelected("");}} style={{padding:10,border:"1px solid #bbb",borderRadius:8}}><option value="supplier">هذا الطرف مورد للطرف الآخر</option><option value="customer">هذا الطرف عميل لدى الطرف الآخر</option></select>}<select value={selected} onChange={e=>setSelected(e.target.value)} style={{minWidth:260,padding:10,border:"1px solid #bbb",borderRadius:8}}><option value="">اختر الطرف المقابل</option>{choices.map(x=><option key={x.id} value={x.id}>{x.party_code} — {x.party_name} ({x.can_be_supplier?"مورد":""}{x.can_be_customer?" عميل":""})</option>)}</select><button onClick={()=>void addRelation()} disabled={!canWrite||saving||!selected||!choices.length}><Plus size={15}/> إضافة علاقة</button></div><div style={{display:"grid",gap:8}}>{related.map(({rel,other})=><article key={rel.id} style={{display:"flex",justifyContent:"space-between",gap:10,alignItems:"center",padding:12,border:"1px solid #ddd",borderRadius:9}}><div><b>{other?.party_name}</b><small style={{display:"block"}}>{rel.supplier_party_id===party.id?"هذا الطرف مورد للطرف المقابل":"هذا الطرف عميل لدى الطرف المقابل"}</small></div><button onClick={()=>void removeRelation(rel.id)} disabled={!canWrite} title="إيقاف العلاقة"><Trash2 size={15}/></button></article>)}{!related.length&&<p>لا توجد علاقات تجارية مسجلة حتى الآن.</p>}</div></div>:<div>{ledgerWarning&&<p role="status" style={{color:"#8a5a00"}}>{ledgerWarning}</p>}<div style={{display:"flex",gap:10,flexWrap:"wrap",alignItems:"center",marginBottom:12}}><select value={filter} onChange={e=>setFilter(e.target.value)} style={{padding:9,border:"1px solid #bbb",borderRadius:8}}><option value="all">كل الحركات</option><option value="sales">فواتير البيع ومرتجعات البيع</option><option value="purchase">فواتير الشراء ومرتجعات الشراء</option><option value="receipt">سندات القبض</option><option value="payment">سندات الصرف</option><option value="other">التسويات والقيود الأخرى</option></select><button onClick={()=>void load()}><RefreshCw size={14}/> تحديث الكشف</button><b>مدين: {money(totals.debit)} ج.م</b><b>دائن: {money(totals.credit)} ج.م</b><b>صافي: {money(totals.debit-totals.credit)} ج.م</b></div><div style={{overflowX:"auto",border:"1px solid #ddd",borderRadius:10}}><table style={{width:"100%",borderCollapse:"collapse",minWidth:780}}><thead><tr>{["التاريخ","رقم القيد","نوع الحركة","البيان","مدين","دائن","الرصيد الجاري"].map(x=><th key={x} style={{padding:10,background:"#f4eef9",borderBottom:"1px solid #cbb9d8",textAlign:"right"}}>{x}</th>)}</tr></thead><tbody>{visible.map(x=><tr key={x.entry.id}>{[x.entry.entry_date,x.entry.entry_number_display,label(x.entry),x.entry.description,money(x.debit),money(x.credit),money(runningById.get(x.entry.id)||0)].map((v,i)=><td key={i} style={{padding:9,borderBottom:"1px solid #eee"}}>{v}</td>)}</tr>)}{!visible.length&&<tr><td colSpan={7} style={{padding:18,textAlign:"center"}}>لا توجد حركات محاسبية مرحلة لهذا الطرف وفق التصفية الحالية.</td></tr>}</tbody></table></div><p style={{color:"#76558e",fontSize:12}}>الكشف مبني على القيود المحاسبية المرحلة المرتبطة بمعرّف الطرف. لا تُعرض المسودات، ولا تُكرر المستندات الأصلية بجوار قيدها المحاسبي.</p></div>}
   <footer style={{display:"flex",justifyContent:"flex-end",marginTop:16}}><button onClick={onClose}>إغلاق</button></footer>
  </section>
 </div>;
}
