import { useCallback,useEffect,useMemo,useState } from "react";
import { supabase } from "./supabase";
import { ClipboardList,RefreshCw,CheckCircle2,AlertCircle,FilePlus,PackageCheck, Ban,Eye,ShieldCheck } from "lucide-react";

type Party={id:string;party_code:string;party_name:string;party_kind:string;can_be_customer:boolean;can_be_supplier:boolean};
type Warehouse={id:string;warehouse_name:string;branch_id:string};
type QuotationDoc={id:string;document_number:string;document_date:string;status:string;customer_id:string;warehouse_id:string;branch_id:string;grand_total:number};
type Line={id:string;item_id:string;quantity:number;unit_price:number;discount_amount:number;tax_amount:number;unit_id:string|null;unit_code:string|null;conversion_factor:number;base_quantity:number;item_name?:string;item_code?:string};
type SalesOrder={id:string;document_number:string;document_date:string;status:string;customer_id:string;warehouse_id:string;grand_total:number;source_document_ids:string[];created_at:string};

const money=(n:number)=>new Intl.NumberFormat("ar-EG",{maximumFractionDigits:2}).format(n);
const dateLabel=(s:string)=>new Date(s).toLocaleDateString("ar-EG");
const statusLabel=(s:string)=>s==="draft"?"مسودة":s==="approved"?"معتمد":s==="cancelled"?"ملغي":s;

export default function SalesOrderWorkspace(){
 const companyId=sessionStorage.getItem("zed-company-id")||"";
 const userId=sessionStorage.getItem("zed-user-id")||"";
 const role=sessionStorage.getItem("zed-member-role")||"viewer";
 const preview=sessionStorage.getItem("zed-preview-mode")==="true";
 const live=Boolean(supabase&&companyId&&userId&&!preview);
 const canManage=["owner","admin"].includes(role)&&live;
 const [customers,setCustomers]=useState<Party[]>([]);
 const [warehouses,setWarehouses]=useState<Warehouse[]>([]);
 const [quotations,setQuotations]=useState<QuotationDoc[]>([]);
 const [orders,setOrders]=useState<SalesOrder[]>([]);
 const [selectedQuoteId,setSelectedQuoteId]=useState("");
 const [quoteLines,setQuoteLines]=useState<Line[]>([]);
 const [lineLoading,setLineLoading]=useState(false);
 const [loading,setLoading]=useState(true);
 const [saving,setSaving]=useState(false);
 const [error,setError]=useState("");
 const [notice,setNotice]=useState("");
 const [notes,setNotes]=useState("");
 const [detailsId,setDetailsId]=useState("");
 const [details,setDetails]=useState<Line[]>([]);
 const [detailsLoading,setDetailsLoading]=useState(false);

 const loadData=useCallback(async()=>{
  if(!supabase||!live){setLoading(false);return;}
  setLoading(true);setError("");
  const [p,w,s,o]=await Promise.all([
   supabase.from("erp_parties").select("id,party_code,party_name,party_kind,can_be_customer,can_be_supplier").eq("company_id",companyId).eq("is_active",true).eq("can_be_customer",true).order("party_name"),
   supabase.from("erp_warehouses").select("id,warehouse_name,branch_id").eq("company_id",companyId).eq("is_active",true).order("warehouse_name"),
   supabase.from("erp_sales_documents").select("id,document_number,document_date,status,customer_id,warehouse_id,branch_id,grand_total").eq("company_id",companyId).eq("document_type","quotation").eq("status","approved").order("created_at",{ascending:false}).limit(200),
   supabase.from("erp_sales_documents").select("id,document_number,document_date,status,customer_id,warehouse_id,grand_total,source_document_ids,created_at").eq("company_id",companyId).eq("document_type","order").order("created_at",{ascending:false}).limit(200)
  ]);
  const failure=p.error||w.error||s.error||o.error;
  if(failure){setError("تعذر تحميل أوامر البيع ومصادر عرض السعر: "+failure.message);setLoading(false);return;}
  setCustomers((p.data||[]) as Party[]);setWarehouses((w.data||[]) as Warehouse[]);
  setQuotations((s.data||[]) as QuotationDoc[]);setOrders((o.data||[]) as SalesOrder[]);
  const usedQuoteIds=new Set<string>((o.data||[]).flatMap((order:any)=>order.source_document_ids||[]));
  const availableQuotes=((s.data||[]) as QuotationDoc[]).filter(quote=>!usedQuoteIds.has(quote.id));
  setSelectedQuoteId(old=>availableQuotes.some(quote=>quote.id===old)?old:(availableQuotes[0]?.id||""));
  setLoading(false);
 },[companyId,live]);

 useEffect(()=>{void loadData();},[loadData]);
 const usedQuoteIds=useMemo(()=>new Set(orders.flatMap(order=>order.source_document_ids||[])),[orders]);
 const availableQuotations=useMemo(()=>quotations.filter(quote=>!usedQuoteIds.has(quote.id)),[quotations,usedQuoteIds]);
 const selectedQuote=availableQuotations.find(x=>x.id===selectedQuoteId);
 const customerMap=useMemo(()=>new Map(customers.map(x=>[x.id,x.party_name])),[customers]);
 const warehouseMap=useMemo(()=>new Map(warehouses.map(x=>[x.id,x.warehouse_name])),[warehouses]);
 const quoteMap=useMemo(()=>new Map(quotations.map(x=>[x.id,x.document_number])),[quotations]);

 useEffect(()=>{
  let active=true;
  const fetchLines=async()=>{
   if(!supabase||!selectedQuoteId){setQuoteLines([]);return;}
   setLineLoading(true);
   const {data,error:lineError}=await supabase.from("erp_sales_lines").select("id,item_id,quantity,unit_price,discount_amount,tax_amount,unit_id,unit_code,conversion_factor,base_quantity").eq("document_id",selectedQuoteId).order("created_at");
   if(!active)return;
   if(lineError){setError("تعذر تحميل بنود عرض السعر: "+lineError.message);setQuoteLines([]);setLineLoading(false);return;}
   const rows=(data||[]) as Line[];
   const itemIds=[...new Set(rows.map(x=>x.item_id))];
   const {data:items,error:itemError}=itemIds.length?await supabase.from("erp_items").select("id,item_name,item_code").eq("company_id",companyId).in("id",itemIds):{data:[],error:null};
   if(!active)return;
   if(itemError){setError("تعذر تحميل أسماء الأصناف: "+itemError.message);setQuoteLines([]);}
   else{const map=new Map((items||[]).map((x:any)=>[x.id,x]));setQuoteLines(rows.map(x=>({...x,...(map.get(x.item_id)||{})})))}
   setLineLoading(false);
  };
  void fetchLines();
  return()=>{active=false;};
 },[selectedQuoteId,companyId]);

 const createOrder=async()=>{
  if(!supabase||!canManage||!selectedQuote){setError("اختر عرض سعر صالحًا من نفس المنشأة.");return;}
  const {data:verifiedQuote,error:quoteError}=await supabase.from("erp_sales_documents").select("id,customer_id,warehouse_id,branch_id,status,document_type").eq("id",selectedQuote.id).eq("company_id",companyId).eq("document_type","quotation").eq("status","approved").maybeSingle();
  if(quoteError||!verifiedQuote){setError("عرض السعر لم يعد معتمدًا أو لم يعد متاحًا لهذه المنشأة.");return;}
  if(verifiedQuote.customer_id!==selectedQuote.customer_id||verifiedQuote.warehouse_id!==selectedQuote.warehouse_id){setError("تغير العميل أو المخزن المرتبط بعرض السعر؛ أعد تحميل البيانات.");return;}
  if(!quoteLines.length){setError("عرض السعر المحدد لا يحتوي على بنود قابلة للنسخ.");return;}
  const customer=customers.find(x=>x.id===selectedQuote.customer_id);
  const warehouse=warehouses.find(x=>x.id===selectedQuote.warehouse_id);
  if(!customer||!warehouse){setError("العميل أو المخزن المرتبط بعرض السعر غير متاح.");return;}
  const {data:existingOrder,error:duplicateError}=await supabase.from("erp_sales_documents").select("id").eq("company_id",companyId).eq("document_type","order").contains("source_document_ids",[selectedQuote.id]).maybeSingle();
  if(duplicateError){setError("تعذر التحقق من استخدام عرض السعر: "+duplicateError.message);return;}
  if(existingOrder||orders.some(order=>(order.source_document_ids||[]).includes(selectedQuote.id))){setError("تم إنشاء أمر بيع بالفعل من عرض السعر المحدد؛ اختر عرضًا آخر.");await loadData();return;}
  setSaving(true);setError("");setNotice("");
  const header={
   company_id:companyId,branch_id:selectedQuote.branch_id||warehouse.branch_id,warehouse_id:selectedQuote.warehouse_id,
   customer_id:selectedQuote.customer_id,document_date:new Date().toISOString().slice(0,10),
   document_type:"order",source_channel:"manual",is_tax_invoice:false,payment_type:"آجل",status:"draft",subtotal:0,discount_total:0,tax_total:0,grand_total:0,paid_total:0,
   auto_number:Date.now(),created_by:userId,is_demo_data:false,source_document_ids:[selectedQuote.id],notes:notes.trim()||null
  };
  const {data:doc,error:headerError}=await supabase.from("erp_sales_documents").insert(header).select("id,document_number").single();
  if(headerError||!doc){setError("تعذر إنشاء أمر البيع: "+(headerError?.message||"لم يرجع رقم المستند."));setSaving(false);return;}
  const payload=quoteLines.map(line=>({item_id:line.item_id,quantity:Number(line.quantity),unit_price:Number(line.unit_price),discount:Number(line.discount_amount||0),tax:Number(line.tax_amount||0),unit_id:line.unit_id||null}));
  const {data:lineCount,error:lineError}=await supabase.rpc("erp_add_operational_document_lines_v2",{p_document_id:doc.id,p_kind:"sales",p_lines:payload});
  if(lineError||Number(lineCount)!==quoteLines.length){
   const reason=lineError?.message||"لم يؤكد الخادم إضافة جميع البنود ("+String(lineCount??0)+" من "+quoteLines.length+").";
   const {data:cleanupData,error:cleanupError}=await supabase.from("erp_sales_documents").delete().eq("id",doc.id).eq("company_id",companyId).eq("document_type","order").eq("status","draft").select("id").maybeSingle();
   setError("تعذر نسخ بنود عرض السعر إلى أمر البيع: "+reason+(cleanupError||!cleanupData? " كما لم يتأكد حذف المسودة الفارغة؛ راجع المستند "+doc.document_number+".":" وتم التراجع عن المسودة الفارغة."));
   setSaving(false);return;
  }
  setNotice("تم إنشاء أمر البيع "+doc.document_number+" كمسودة مرتبطة بعرض السعر "+selectedQuote.document_number+". لم تتغير أرصدة المخزون ولم يُنشأ قيد محاسبي.");
  setNotes("");await loadData();setSaving(false);
 };

 const approve=async(doc:SalesOrder)=>{
  if(!supabase||!canManage||doc.status!=="draft")return;
  if(!window.confirm("اعتماد أمر البيع "+doc.document_number+"؟ لن يؤدي الاعتماد إلى حركة مخزنية أو قيد محاسبي."))return;
  setSaving(true);setError("");setNotice("");
  const {data,error:rpcError}=await supabase.from("erp_sales_documents").update({status:"approved",updated_at:new Date().toISOString()}).eq("id",doc.id).eq("company_id",companyId).eq("document_type","order").eq("status","draft").select("id").maybeSingle();
  if(rpcError)setError("تعذر اعتماد أمر البيع: "+rpcError.message);
  else if(!data)setError("لم يتم الاعتماد؛ ربما تغيرت حالة المستند أو لم تعد تملك صلاحية تعديله.");
  else{setNotice("تم اعتماد أمر البيع "+doc.document_number+".");await loadData();}
  setSaving(false);
 };

 const cancel=async(doc:SalesOrder)=>{
  if(!supabase||!canManage||doc.status!=="draft")return;
  if(!window.confirm("إلغاء مسودة أمر البيع "+doc.document_number+"؟"))return;
  setSaving(true);setError("");setNotice("");
  const {data,error:rpcError}=await supabase.from("erp_sales_documents").update({status:"cancelled",updated_at:new Date().toISOString()}).eq("id",doc.id).eq("company_id",companyId).eq("document_type","order").eq("status","draft").select("id").maybeSingle();
  if(rpcError)setError("تعذر إلغاء المسودة: "+rpcError.message);
  else if(!data)setError("لم يتم الإلغاء؛ ربما تغيرت حالة المستند.");
  else{setNotice("تم إلغاء المسودة "+doc.document_number+".");await loadData();}
  setSaving(false);
 };

 const toggleDetails=async(doc:SalesOrder)=>{
  if(detailsId===doc.id){setDetailsId("");return;}
  setDetailsId(doc.id);setDetails([]);setDetailsLoading(true);
  if(!supabase){setDetailsLoading(false);return;}
  const {data,error:detailError}=await supabase.from("erp_sales_lines").select("id,item_id,quantity,unit_price,discount_amount,tax_amount,unit_code,base_quantity").eq("document_id",doc.id).order("created_at");
  if(detailError){setError("تعذر تحميل تفاصيل الأمر: "+detailError.message);setDetailsLoading(false);return;}
  const rows=(data||[]) as Line[],ids=[...new Set(rows.map(x=>x.item_id))];
  const {data:items,error:itemError}=ids.length?await supabase.from("erp_items").select("id,item_name,item_code").eq("company_id",companyId).in("id",ids):{data:[],error:null};
  if(itemError)setError("تعذر تحميل أسماء الأصناف: "+itemError.message);
  else{const map=new Map((items||[]).map((x:any)=>[x.id,x]));setDetails(rows.map(x=>({...x,...(map.get(x.item_id)||{})})))}
  setDetailsLoading(false);
 };

 if(preview)return <section className="purchase-orders sales-orders" dir="rtl"><header><ClipboardList/><div><h2>أوامر البيع المسجلة</h2><p>إنشاء واعتماد أوامر البيع المرتبطة بعروض الأسعار.</p></div></header><div className="purchase-orders-guard" role="status"><ShieldCheck/> وضع المعاينة للقراءة فقط؛ لا يمكن إنشاء أو اعتماد مستندات بيع حقيقية.</div><div className="purchase-orders-empty"><h3>أوامر البيع المسجلة</h3><p>لا يتم تحميل بيانات المنشأة أو عرض مستنداتها الحقيقية في وضع المعاينة.</p></div></section>;
 if(!live)return <section className="purchase-orders sales-orders" dir="rtl"><header><ClipboardList/><div><h2>أوامر البيع المسجلة</h2><p>إنشاء واعتماد أوامر البيع المرتبطة بعروض أسعار معتمدة.</p></div></header><div className="purchase-orders-guard" role="alert">سجّل الدخول إلى المنشأة لفتح أوامر البيع الحقيقية.</div></section>;

 return <section className="purchase-orders sales-orders" dir="rtl">
  <header><span className="purchase-orders-icon"><ClipboardList size={22}/></span><div><small>دورة مبيعات مرتبطة بالمستندات المصدر</small><h2>أوامر البيع المسجلة</h2><p>أنشئ أمر بيع من عرض سعر قائم، ثم اعتمده دون ترحيل مخزني أو محاسبي.</p></div><b>{orders.length} أمر بيع</b></header>
  <div className="purchase-orders-note"><AlertCircle size={17}/> أمر البيع لا يضيف مخزونًا ولا ينشئ قيدًا محاسبيًا. إذن التسليم والفاتورة لهما مستندات مستقلة في دورة المبيعات.</div>
  {canManage&&<div className="purchase-orders-create">
   <h3><FilePlus size={17}/> إنشاء أمر بيع من عرض سعر معتمد</h3>
   <label>عرض السعر المصدر<select value={selectedQuoteId} onChange={e=>setSelectedQuoteId(e.target.value)}><option value="">اختر عرض سعر</option>{availableQuotations.map(doc=><option key={doc.id} value={doc.id}>{doc.document_number} — {customerMap.get(doc.customer_id)||"عميل"} — {dateLabel(doc.document_date)} — {statusLabel(doc.status)}</option>)}</select></label>
   {selectedQuote&&<div className="purchase-orders-source"><span>العميل: <b>{customerMap.get(selectedQuote.customer_id)||"—"}</b></span><span>المخزن: <b>{warehouseMap.get(selectedQuote.warehouse_id)||"—"}</b></span><span>الإجمالي: <b>{money(Number(selectedQuote.grand_total))} ج.م</b></span><span>البنود: <b>{lineLoading?"جارٍ التحميل":quoteLines.length}</b></span></div>}
   {quoteLines.length>0&&<div className="purchase-orders-lines"><b>البنود التي سيتم نسخها</b><div>{quoteLines.map(line=><span key={line.id}>{line.item_code||"—"} — {line.item_name||"صنف"} × {money(Number(line.quantity))} = {money(Number(line.quantity)*Number(line.unit_price)-Number(line.discount_amount||0)+Number(line.tax_amount||0))} ج.م</span>)}</div></div>}
   <label>ملاحظات أمر البيع<textarea value={notes} onChange={e=>setNotes(e.target.value)} rows={2} placeholder="ملاحظات اختيارية"/></label>
   <button type="button" onClick={()=>void createOrder()} disabled={saving||lineLoading||!selectedQuote||!quoteLines.length}><FilePlus size={15}/>{saving?"جارٍ إنشاء الأمر...":"إنشاء مسودة أمر بيع"}</button>
  </div>}
  {error&&<div className="purchase-orders-error" role="alert">{error}</div>}
  {notice&&<div className="purchase-orders-success" role="status"><CheckCircle2 size={16}/>{notice}</div>}
  <div className="purchase-orders-list-head"><h3>أوامر البيع المسجلة</h3><button type="button" onClick={()=>void loadData()} disabled={loading}><RefreshCw size={15}/> تحديث</button></div>
  {loading?<div className="purchase-orders-empty">جارٍ تحميل أوامر البيع...</div>:orders.length?<div className="purchase-orders-table-wrap"><table><thead><tr><th>رقم الأمر</th><th>التاريخ</th><th>العميل</th><th>عرض السعر</th><th>المخزن</th><th>الإجمالي</th><th>الحالة</th><th>الإجراءات</th></tr></thead><tbody>{orders.map(doc=><tr key={doc.id}><td>{doc.document_number}</td><td>{dateLabel(doc.document_date)}</td><td>{customerMap.get(doc.customer_id)||"—"}</td><td>{(doc.source_document_ids||[]).map(id=>quoteMap.get(id)||"عرض سعر مصدر").join("، ")||"—"}</td><td>{warehouseMap.get(doc.warehouse_id)||"—"}</td><td>{money(Number(doc.grand_total))} ج.م</td><td><span className={"purchase-order-status "+doc.status}>{statusLabel(doc.status)}</span></td><td className="purchase-orders-actions"><button type="button" onClick={()=>void toggleDetails(doc)}><Eye size={14}/> البنود</button>{canManage&&doc.status==="draft"&&<><button type="button" onClick={()=>void approve(doc)} disabled={saving}><PackageCheck size={14}/> اعتماد</button><button type="button" onClick={()=>void cancel(doc)} disabled={saving}><Ban size={14}/> إلغاء</button></>}</td></tr>)}</tbody></table>
   {detailsId&&<div className="purchase-orders-detail"><b>تفاصيل الأمر</b>{detailsLoading?"جارٍ تحميل البنود...":details.length?<ul>{details.map(x=><li key={x.id}>{x.item_code||"—"} — {x.item_name||"صنف"} · {money(Number(x.quantity))} × {money(Number(x.unit_price))} ج.م</li>)}</ul>:"لا توجد بنود."}</div>}
  </div>:<div className="purchase-orders-empty">لا توجد أوامر بيع مسجلة حتى الآن.</div>}
  {!availableQuotations.length&&<div className="purchase-orders-empty">لا توجد عروض أسعار معتمدة غير مستخدمة. أنشئ واعتمد عرض سعر أولًا من شاشة عروض الأسعار.</div>}
  {!canManage&&<p className="purchase-orders-footnote">عرض أوامر البيع متاح حسب صلاحيات المنشأة؛ الإنشاء والاعتماد والإلغاء متاحة لمالك المنشأة أو مدير النظام فقط.</p>}
 </section>;
}
