import { useCallback,useEffect,useMemo,useState } from "react";
import { supabase } from "./supabase";
import { ClipboardList,RefreshCw,CheckCircle2,AlertCircle,FilePlus,PackageCheck, Ban,Eye,ShieldCheck } from "lucide-react";

type Party={id:string;party_code:string;party_name:string;party_kind:string;can_be_customer:boolean;can_be_supplier:boolean};
type Warehouse={id:string;warehouse_name:string;branch_id:string};
type SupplyDoc={id:string;document_number:string;document_date:string;status:string;supplier_id:string;warehouse_id:string;branch_id:string;grand_total:number};
type Line={id:string;item_id:string;quantity:number;unit_price:number;discount_amount:number;tax_amount:number;unit_id:string|null;unit_code:string|null;conversion_factor:number;base_quantity:number;item_name?:string;item_code?:string};
type PurchaseOrder={id:string;document_number:string;document_date:string;status:string;supplier_id:string;warehouse_id:string;grand_total:number;source_document_ids:string[];created_at:string};

const money=(n:number)=>new Intl.NumberFormat("ar-EG",{maximumFractionDigits:2}).format(n);
const dateLabel=(s:string)=>new Date(s).toLocaleDateString("ar-EG");
const statusLabel=(s:string)=>s==="draft"?"مسودة":s==="approved"?"معتمد":s==="cancelled"?"ملغي":s;

export default function PurchaseOrderWorkspace(){
 const companyId=sessionStorage.getItem("zed-company-id")||"";
 const userId=sessionStorage.getItem("zed-user-id")||"";
 const role=sessionStorage.getItem("zed-member-role")||"viewer";
 const preview=sessionStorage.getItem("zed-preview-mode")==="true";
 const live=Boolean(supabase&&companyId&&userId&&!preview);
 const canManage=["owner","admin"].includes(role)&&live;
 const [suppliers,setSuppliers]=useState<Party[]>([]);
 const [warehouses,setWarehouses]=useState<Warehouse[]>([]);
 const [supplyDocs,setSupplyDocs]=useState<SupplyDoc[]>([]);
 const [orders,setOrders]=useState<PurchaseOrder[]>([]);
 const [selectedSourceId,setSelectedSourceId]=useState("");
 const [sourceLines,setSourceLines]=useState<Line[]>([]);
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
   supabase.from("erp_parties").select("id,party_code,party_name,party_kind,can_be_customer,can_be_supplier").eq("company_id",companyId).eq("is_active",true).eq("can_be_supplier",true).order("party_name"),
   supabase.from("erp_warehouses").select("id,warehouse_name,branch_id").eq("company_id",companyId).eq("is_active",true).order("warehouse_name"),
   supabase.from("erp_purchase_documents").select("id,document_number,document_date,status,supplier_id,warehouse_id,branch_id,grand_total").eq("company_id",companyId).eq("document_type","receipt").in("status",["draft","approved","posted"]).order("created_at",{ascending:false}).limit(200),
   supabase.from("erp_purchase_documents").select("id,document_number,document_date,status,supplier_id,warehouse_id,grand_total,source_document_ids,created_at").eq("company_id",companyId).eq("document_type","order").order("created_at",{ascending:false}).limit(200)
  ]);
  const failure=p.error||w.error||s.error||o.error;
  if(failure){setError("تعذر تحميل أوامر الشراء ومصادر التوريد: "+failure.message);setLoading(false);return;}
  setSuppliers((p.data||[]) as Party[]);setWarehouses((w.data||[]) as Warehouse[]);
  const sourceLinkedOrders=((o.data||[]) as PurchaseOrder[]).filter(order=>Array.isArray(order.source_document_ids)&&order.source_document_ids.length>0);
  const usedSourceIds=new Set<string>(sourceLinkedOrders.flatMap(order=>order.source_document_ids||[]));
  const availableSources=((s.data||[]) as SupplyDoc[]).filter(source=>!usedSourceIds.has(source.id));
  setSupplyDocs((s.data||[]) as SupplyDoc[]);setOrders(sourceLinkedOrders);
  setSelectedSourceId(old=>availableSources.some(source=>source.id===old)?old:(availableSources[0]?.id||""));
  setLoading(false);
 },[companyId,live]);

 useEffect(()=>{void loadData();},[loadData]);
 const usedSourceIds=useMemo(()=>new Set(orders.flatMap(order=>order.source_document_ids||[])),[orders]);
 const availableSupplyDocs=useMemo(()=>supplyDocs.filter(source=>!usedSourceIds.has(source.id)),[supplyDocs,usedSourceIds]);
 const selectedSource=availableSupplyDocs.find(x=>x.id===selectedSourceId);
 const supplierMap=useMemo(()=>new Map(suppliers.map(x=>[x.id,x.party_name])),[suppliers]);
 const warehouseMap=useMemo(()=>new Map(warehouses.map(x=>[x.id,x.warehouse_name])),[warehouses]);
 const sourceMap=useMemo(()=>new Map(supplyDocs.map(x=>[x.id,x.document_number])),[supplyDocs]);

 useEffect(()=>{
  let active=true;
  const fetchLines=async()=>{
   if(!supabase||!selectedSourceId){setSourceLines([]);return;}
   setLineLoading(true);
   const {data,error:lineError}=await supabase.from("erp_purchase_lines").select("id,item_id,quantity,unit_price,discount_amount,tax_amount,unit_id,unit_code,conversion_factor,base_quantity").eq("document_id",selectedSourceId).order("created_at");
   if(!active)return;
   if(lineError){setError("تعذر تحميل بنود مستند التوريد: "+lineError.message);setSourceLines([]);setLineLoading(false);return;}
   const rows=(data||[]) as Line[];
   const itemIds=[...new Set(rows.map(x=>x.item_id))];
   const {data:items,error:itemError}=itemIds.length?await supabase.from("erp_items").select("id,item_name,item_code").eq("company_id",companyId).in("id",itemIds):{data:[],error:null};
   if(!active)return;
   if(itemError){setError("تعذر تحميل أسماء الأصناف: "+itemError.message);setSourceLines([]);}
   else{const map=new Map((items||[]).map((x:any)=>[x.id,x]));setSourceLines(rows.map(x=>({...x,...(map.get(x.item_id)||{})})))}
   setLineLoading(false);
  };
  void fetchLines();
  return()=>{active=false;};
 },[selectedSourceId,companyId]);

 const createOrder=async()=>{
  if(!supabase||!canManage||!selectedSource){setError("اختر مستند توريد صالحًا من نفس المنشأة.");return;}
  const {data:existingOrder,error:duplicateError}=await supabase.from("erp_purchase_documents").select("id").eq("company_id",companyId).eq("document_type","order").contains("source_document_ids",[selectedSource.id]).maybeSingle();
  if(duplicateError){setError("تعذر التحقق من استخدام مستند التوريد: "+duplicateError.message);return;}
  if(existingOrder){setError("تم إنشاء أمر شراء بالفعل من مستند التوريد المحدد؛ اختر مستندًا آخر.");await loadData();return;}
  if(!sourceLines.length){setError("مستند التوريد المحدد لا يحتوي على بنود قابلة للنسخ.");return;}
  const supplier=suppliers.find(x=>x.id===selectedSource.supplier_id);
  const warehouse=warehouses.find(x=>x.id===selectedSource.warehouse_id);
  if(!supplier||!warehouse){setError("المورد أو المخزن المرتبط بمستند التوريد غير متاح.");return;}
  setSaving(true);setError("");setNotice("");
  const header={
   company_id:companyId,branch_id:selectedSource.branch_id||warehouse.branch_id,warehouse_id:selectedSource.warehouse_id,
   supplier_id:selectedSource.supplier_id,document_date:new Date().toISOString().slice(0,10),
   document_type:"order",status:"draft",subtotal:0,discount_total:0,tax_total:0,grand_total:0,paid_total:0,
   auto_number:Date.now(),created_by:userId,is_demo_data:false,source_document_ids:[selectedSource.id],notes:notes.trim()||null
  };
  const {data:doc,error:headerError}=await supabase.from("erp_purchase_documents").insert(header).select("id,document_number").single();
  if(headerError||!doc){setError("تعذر إنشاء أمر الشراء: "+(headerError?.message||"لم يرجع رقم المستند."));setSaving(false);return;}
  const payload=sourceLines.map(line=>({item_id:line.item_id,quantity:Number(line.quantity),unit_price:Number(line.unit_price),discount:Number(line.discount_amount||0),tax:Number(line.tax_amount||0),unit_id:line.unit_id||null}));
  const {data:lineCount,error:lineError}=await supabase.rpc("erp_add_operational_document_lines_v2",{p_document_id:doc.id,p_kind:"purchase",p_lines:payload});
  if(lineError||Number(lineCount)!==sourceLines.length){
   const reason=lineError?.message||"لم يؤكد الخادم إضافة جميع البنود ("+String(lineCount??0)+" من "+sourceLines.length+").";
   const {data:cleanupData,error:cleanupError}=await supabase.from("erp_purchase_documents").delete().eq("id",doc.id).eq("company_id",companyId).eq("document_type","order").eq("status","draft").select("id").maybeSingle();
   setError("تعذر نسخ بنود مستند التوريد إلى أمر الشراء: "+reason+(cleanupError||!cleanupData?" كما لم يتأكد حذف المسودة الفارغة؛ راجع المستند "+doc.document_number+".":" وتم التراجع عن المسودة الفارغة."));
   setSaving(false);return;
  }
  setNotice("تم إنشاء أمر الشراء "+doc.document_number+" كمسودة مرتبطة بمستند التوريد "+selectedSource.document_number+". لم تتغير أرصدة المخزون ولم يُنشأ قيد محاسبي.");
  setNotes("");await loadData();setSaving(false);
 };

 const approve=async(doc:PurchaseOrder)=>{
  if(!supabase||!canManage||doc.status!=="draft")return;
  if(!window.confirm("اعتماد أمر الشراء "+doc.document_number+"؟ لن يؤدي الاعتماد إلى حركة مخزنية أو قيد محاسبي."))return;
  setSaving(true);setError("");setNotice("");
  const {data,error:rpcError}=await supabase.from("erp_purchase_documents").update({status:"approved",updated_at:new Date().toISOString()}).eq("id",doc.id).eq("company_id",companyId).eq("document_type","order").eq("status","draft").select("id").maybeSingle();
  if(rpcError)setError("تعذر اعتماد أمر الشراء: "+rpcError.message);
  else if(!data)setError("لم يتم الاعتماد؛ ربما تغيرت حالة المستند أو لم تعد تملك صلاحية تعديله.");
  else{setNotice("تم اعتماد أمر الشراء "+doc.document_number+".");await loadData();}
  setSaving(false);
 };

 const cancel=async(doc:PurchaseOrder)=>{
  if(!supabase||!canManage||doc.status!=="draft")return;
  if(!window.confirm("إلغاء مسودة أمر الشراء "+doc.document_number+"؟"))return;
  setSaving(true);setError("");setNotice("");
  const {data,error:rpcError}=await supabase.from("erp_purchase_documents").update({status:"cancelled",updated_at:new Date().toISOString()}).eq("id",doc.id).eq("company_id",companyId).eq("status","draft").select("id").maybeSingle();
  if(rpcError)setError("تعذر إلغاء المسودة: "+rpcError.message);
  else if(!data)setError("لم يتم الإلغاء؛ ربما تغيرت حالة المستند.");
  else{setNotice("تم إلغاء المسودة "+doc.document_number+".");await loadData();}
  setSaving(false);
 };

 const toggleDetails=async(doc:PurchaseOrder)=>{
  if(detailsId===doc.id){setDetailsId("");return;}
  setDetailsId(doc.id);setDetails([]);setDetailsLoading(true);
  if(!supabase){setDetailsLoading(false);return;}
  const {data,error:detailError}=await supabase.from("erp_purchase_lines").select("id,item_id,quantity,unit_price,discount_amount,tax_amount,unit_code,base_quantity").eq("document_id",doc.id).order("created_at");
  if(detailError){setError("تعذر تحميل تفاصيل الأمر: "+detailError.message);setDetailsLoading(false);return;}
  const rows=(data||[]) as Line[],ids=[...new Set(rows.map(x=>x.item_id))];
  const {data:items,error:itemError}=ids.length?await supabase.from("erp_items").select("id,item_name,item_code").eq("company_id",companyId).in("id",ids):{data:[],error:null};
  if(itemError)setError("تعذر تحميل أسماء الأصناف: "+itemError.message);
  else{const map=new Map((items||[]).map((x:any)=>[x.id,x]));setDetails(rows.map(x=>({...x,...(map.get(x.item_id)||{})})))}
  setDetailsLoading(false);
 };

 if(preview)return <section className="purchase-orders" dir="rtl"><header><ClipboardList/><div><h2>أوامر الشراء</h2><p>إنشاء واعتماد أوامر الشراء المرتبطة بمستندات التوريد.</p></div></header><div className="purchase-orders-guard" role="status"><ShieldCheck/> وضع المعاينة للقراءة فقط؛ لا يمكن إنشاء أو اعتماد مستندات شراء حقيقية.</div><div className="purchase-orders-empty"><h3>أوامر الشراء المسجلة</h3><p>لا يتم تحميل بيانات المنشأة أو عرض مستنداتها الحقيقية في وضع المعاينة.</p></div></section>;
 if(!live)return <section className="purchase-orders" dir="rtl"><header><ClipboardList/><div><h2>أوامر الشراء</h2><p>إنشاء واعتماد أوامر الشراء المرتبطة بمستندات التوريد.</p></div></header><div className="purchase-orders-guard" role="alert">سجّل الدخول إلى المنشأة لفتح أوامر الشراء الحقيقية.</div></section>;

 return <section className="purchase-orders" dir="rtl">
  <header><span className="purchase-orders-icon"><ClipboardList size={22}/></span><div><small>دورة مشتريات مرتبطة بالمستندات المصدر</small><h2>أوامر الشراء</h2><p>أنشئ أمر شراء من مستند توريد قائم، ثم اعتمده دون ترحيل مخزني أو محاسبي.</p></div><b>{orders.length} أمر شراء</b></header>
  <div className="purchase-orders-note"><AlertCircle size={17}/> أمر الشراء لا يضيف مخزونًا ولا ينشئ قيدًا محاسبيًا. الاستلام والفاتورة لهما مستندات مستقلة في دورة المشتريات.</div>
  {canManage&&<div className="purchase-orders-create">
   <h3><FilePlus size={17}/> إنشاء أمر شراء من مستند توريد</h3>
   <label>مستند التوريد المصدر<select value={selectedSourceId} onChange={e=>setSelectedSourceId(e.target.value)}><option value="">اختر مستند توريد</option>{availableSupplyDocs.map(doc=><option key={doc.id} value={doc.id}>{doc.document_number} — {supplierMap.get(doc.supplier_id)||"مورد"} — {dateLabel(doc.document_date)} — {statusLabel(doc.status)}</option>)}</select></label>
   {selectedSource&&<div className="purchase-orders-source"><span>المورد: <b>{supplierMap.get(selectedSource.supplier_id)||"—"}</b></span><span>المخزن: <b>{warehouseMap.get(selectedSource.warehouse_id)||"—"}</b></span><span>الإجمالي: <b>{money(Number(selectedSource.grand_total))} ج.م</b></span><span>البنود: <b>{lineLoading?"جارٍ التحميل":sourceLines.length}</b></span></div>}
   {sourceLines.length>0&&<div className="purchase-orders-lines"><b>البنود التي سيتم نسخها</b><div>{sourceLines.map(line=><span key={line.id}>{line.item_code||"—"} — {line.item_name||"صنف"} × {money(Number(line.quantity))} = {money(Number(line.quantity)*Number(line.unit_price)-Number(line.discount_amount||0)+Number(line.tax_amount||0))} ج.م</span>)}</div></div>}
   <label>ملاحظات أمر الشراء<textarea value={notes} onChange={e=>setNotes(e.target.value)} rows={2} placeholder="ملاحظات اختيارية"/></label>
   <button type="button" onClick={()=>void createOrder()} disabled={saving||lineLoading||!selectedSource||!sourceLines.length}><FilePlus size={15}/>{saving?"جارٍ إنشاء الأمر...":"إنشاء مسودة أمر شراء"}</button>
  </div>}
  {error&&<div className="purchase-orders-error" role="alert">{error}</div>}
  {notice&&<div className="purchase-orders-success" role="status"><CheckCircle2 size={16}/>{notice}</div>}
  <div className="purchase-orders-list-head"><h3>أوامر الشراء المسجلة</h3><button type="button" onClick={()=>void loadData()} disabled={loading}><RefreshCw size={15}/> تحديث</button></div>
  {loading?<div className="purchase-orders-empty">جارٍ تحميل أوامر الشراء...</div>:orders.length?<div className="purchase-orders-table-wrap"><table><thead><tr><th>رقم الأمر</th><th>التاريخ</th><th>المورد</th><th>مستند التوريد</th><th>المخزن</th><th>الإجمالي</th><th>الحالة</th><th>الإجراءات</th></tr></thead><tbody>{orders.map(doc=><tr key={doc.id}><td>{doc.document_number}</td><td>{dateLabel(doc.document_date)}</td><td>{supplierMap.get(doc.supplier_id)||"—"}</td><td>{(doc.source_document_ids||[]).map(id=>sourceMap.get(id)||"مستند مصدر").join("، ")||"—"}</td><td>{warehouseMap.get(doc.warehouse_id)||"—"}</td><td>{money(Number(doc.grand_total))} ج.م</td><td><span className={"purchase-order-status "+doc.status}>{statusLabel(doc.status)}</span></td><td className="purchase-orders-actions"><button type="button" onClick={()=>void toggleDetails(doc)}><Eye size={14}/> البنود</button>{canManage&&doc.status==="draft"&&<><button type="button" onClick={()=>void approve(doc)} disabled={saving}><PackageCheck size={14}/> اعتماد</button><button type="button" onClick={()=>void cancel(doc)} disabled={saving}><Ban size={14}/> إلغاء</button></>}</td></tr>)}</tbody></table>
   {detailsId&&<div className="purchase-orders-detail"><b>تفاصيل الأمر</b>{detailsLoading?"جارٍ تحميل البنود...":details.length?<ul>{details.map(x=><li key={x.id}>{x.item_code||"—"} — {x.item_name||"صنف"} · {money(Number(x.quantity))} × {money(Number(x.unit_price))} ج.م</li>)}</ul>:"لا توجد بنود."}</div>}
  </div>:<div className="purchase-orders-empty">لا توجد أوامر شراء مسجلة حتى الآن.</div>}
  {!availableSupplyDocs.length&&<div className="purchase-orders-empty">لا توجد مستندات توريد غير مستخدمة مصدر متاحة. أنشئ مستند التوريد أولًا من دورة المشتريات.</div>}
  {!canManage&&<p className="purchase-orders-footnote">عرض أوامر الشراء متاح حسب صلاحيات المنشأة؛ الإنشاء والاعتماد والإلغاء متاحة لمالك المنشأة أو مدير النظام فقط.</p>}
 </section>;
}
