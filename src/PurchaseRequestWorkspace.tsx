import { useCallback, useEffect, useMemo, useState } from "react";
import { AlertCircle, CheckCircle2, ClipboardList, FilePlus, Plus, RefreshCw, Trash2 } from "lucide-react";
import { supabase } from "./supabase";

type Item = { id:string; item_code:string; item_name:string; base_unit:string; purchase_price:number; tax_rate:number };
type Party = { id:string; party_code:string; party_name:string };
type Warehouse = { id:string; warehouse_name:string; branch_id:string };
type RequestDoc = { id:string; document_number:string; document_date:string; status:string; supplier_id:string; warehouse_id:string; grand_total:number; source_document_ids:string[]|null; created_at:string };
type DraftLine = { key:string; itemId:string; quantity:string; unitPrice:string };

const money=(value:number)=>new Intl.NumberFormat("ar-EG",{maximumFractionDigits:2}).format(Number(value)||0);
const today=()=>{const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-");};
const blankLine=():DraftLine=>({key:crypto.randomUUID(),itemId:"",quantity:"1",unitPrice:"0"});

export default function PurchaseRequestWorkspace(){
 const companyId=sessionStorage.getItem("zed-company-id")||"";
 const userId=sessionStorage.getItem("zed-user-id")||"";
 const role=sessionStorage.getItem("zed-member-role")||"viewer";
 const preview=sessionStorage.getItem("zed-preview-mode")==="true";
 const live=Boolean(supabase&&companyId&&userId&&!preview);
 const canManage=live&&["owner","admin"].includes(role);
 const [items,setItems]=useState<Item[]>([]);
 const [suppliers,setSuppliers]=useState<Party[]>([]);
 const [warehouses,setWarehouses]=useState<Warehouse[]>([]);
 const [requests,setRequests]=useState<RequestDoc[]>([]);
 const [supplierId,setSupplierId]=useState("");
 const [warehouseId,setWarehouseId]=useState("");
 const [date,setDate]=useState(today());
 const [notes,setNotes]=useState("");
 const [lines,setLines]=useState<DraftLine[]>([blankLine()]);
 const [loading,setLoading]=useState(live);
 const [saving,setSaving]=useState(false);
 const [message,setMessage]=useState("");
 const [error,setError]=useState("");

 const load=useCallback(async()=>{
  if(!live||!supabase){setLoading(false);return;}
  setLoading(true);setError("");
  const [it,pa,wh,docs]=await Promise.all([
   supabase.from("erp_items").select("id,item_code,item_name,base_unit,purchase_price,tax_rate").eq("company_id",companyId).eq("is_active",true).order("item_code").limit(2000),
   supabase.from("erp_parties").select("id,party_code,party_name").eq("company_id",companyId).eq("is_active",true).eq("can_be_supplier",true).order("party_name").limit(1000),
   supabase.from("erp_warehouses").select("id,warehouse_name,branch_id").eq("company_id",companyId).eq("is_active",true).order("warehouse_name"),
   supabase.from("erp_purchase_documents").select("id,document_number,document_date,status,supplier_id,warehouse_id,grand_total,source_document_ids,created_at").eq("company_id",companyId).eq("document_type","order").order("created_at",{ascending:false}).limit(300)
  ]);
  const failure=it.error||pa.error||wh.error||docs.error;
  if(failure){setError("تعذر تحميل طلبات الشراء وبياناتها: "+failure.message);setLoading(false);return;}
  setItems((it.data||[]) as Item[]);setSuppliers((pa.data||[]) as Party[]);setWarehouses((wh.data||[]) as Warehouse[]);
  setRequests(((docs.data||[]) as RequestDoc[]).filter(doc=>!doc.source_document_ids||doc.source_document_ids.length===0));
  setSupplierId(old=>(pa.data||[]).some(x=>x.id===old)?old:"");
  setWarehouseId(old=>(wh.data||[]).some(x=>x.id===old)?old:(wh.data?.[0]?.id||""));
  setLoading(false);
 },[companyId,live]);
 useEffect(()=>{void load();},[load]);

 const supplierMap=useMemo(()=>new Map(suppliers.map(x=>[x.id,x.party_name])),[suppliers]);
 const warehouseMap=useMemo(()=>new Map(warehouses.map(x=>[x.id,x.warehouse_name])),[warehouses]);
 const lineTotals=lines.map(line=>{
  const item=items.find(x=>x.id===line.itemId),qty=Math.max(0,Number(line.quantity)||0),price=Math.max(0,Number(line.unitPrice)||0);
  const subtotal=qty*price,tax=subtotal*Math.max(0,Number(item?.tax_rate)||0)/100;
  return {subtotal,tax,total:subtotal+tax};
 });
 const total=lineTotals.reduce((sum,row)=>sum+row.total,0);
 const updateLine=(key:string,patch:Partial<DraftLine>)=>setLines(old=>old.map(line=>line.key===key?{...line,...patch}:line));

 const save=async()=>{
  if(!supabase||!canManage){setError("إنشاء طلب الشراء متاح لمالك المنشأة أو مدير النظام بعد تسجيل الدخول.");return;}
  const warehouse=warehouses.find(x=>x.id===warehouseId);
  if(!supplierId||!warehouse){setError("اختر المورد والمخزن.");return;}
  if(!date||date>today()){setError("تاريخ الطلب مطلوب ولا يجوز أن يكون مستقبليًا.");return;}
  if(!lines.length||lines.some(line=>!line.itemId||!Number.isFinite(Number(line.quantity))||Number(line.quantity)<=0||!Number.isFinite(Number(line.unitPrice))||Number(line.unitPrice)<0)){setError("أكمل الصنف والكمية الموجبة والسعر التقديري غير السالب لكل بند.");return;}
  setSaving(true);setError("");setMessage("");
  const {data:doc,error:headerError}=await supabase.from("erp_purchase_documents").insert({
   company_id:companyId,branch_id:warehouse.branch_id,warehouse_id:warehouse.id,supplier_id:supplierId,
   document_date:date,document_type:"order",status:"draft",subtotal:0,discount_total:0,tax_total:0,grand_total:0,paid_total:0,
   auto_number:Date.now(),created_by:userId,is_demo_data:false,source_document_ids:[],notes:notes.trim()||null
  }).select("id,document_number").single();
  if(headerError||!doc){setError("تعذر إنشاء طلب الشراء: "+(headerError?.message||"لم يرجع الخادم رقم الطلب."));setSaving(false);return;}
  const payload=lines.map((line,index)=>{
   const item=items.find(x=>x.id===line.itemId)!;
   return {item_id:item.id,quantity:Number(line.quantity),unit_price:Number(line.unitPrice),discount:0,tax:lineTotals[index].tax,unit_id:null,tax_rate:Number(item.tax_rate)||0};
  });
  const {data:count,error:lineError}=await supabase.rpc("erp_add_operational_document_lines_v2",{p_document_id:doc.id,p_kind:"purchase",p_lines:payload});
  if(lineError||Number(count)!==lines.length){
   const reason=lineError?.message||("لم يؤكد الخادم إضافة جميع البنود ("+String(count??0)+" من "+lines.length+").");
   const {data:removed,error:cleanupError}=await supabase.from("erp_purchase_documents").delete().eq("id",doc.id).eq("company_id",companyId).eq("document_type","order").eq("status","draft").select("id").maybeSingle();
   setError("تعذر حفظ بنود الطلب: "+reason+(cleanupError||!removed?" وتعذر تأكيد التراجع عن المسودة؛ راجع الطلب "+doc.document_number+".":" وتم التراجع عن المسودة غير المكتملة."));
   setSaving(false);return;
  }
  setLines([blankLine()]);setNotes("");setDate(today());
  setMessage("تم حفظ طلب الشراء "+doc.document_number+" كمسودة. لم تُنشأ حركة مخزنية أو فاتورة أو قيد محاسبي.");
  await load();setSaving(false);
 };

 const changeStatus=async(doc:RequestDoc,status:"approved"|"cancelled")=>{
  if(!supabase||!canManage||doc.status!=="draft")return;
  const action=status==="approved"?"اعتماد":"إلغاء";
  if(!window.confirm(action+" طلب الشراء "+doc.document_number+"؟"))return;
  setSaving(true);setError("");setMessage("");
  const {data,error:statusError}=await supabase.from("erp_purchase_documents").update({status,updated_at:new Date().toISOString()}).eq("id",doc.id).eq("company_id",companyId).eq("document_type","order").eq("status","draft").select("id").maybeSingle();
  if(statusError)setError("تعذر "+action+" الطلب: "+statusError.message);
  else if(!data)setError("لم يتم "+action+" الطلب؛ ربما تغيرت حالته أو لم تعد تملك صلاحية الإجراء.");
  else{setMessage("تم "+action+" طلب الشراء "+doc.document_number+".");await load();}
  setSaving(false);
 };
 const statusLabel=(status:string)=>status==="draft"?"مسودة":status==="approved"?"معتمد":status==="cancelled"?"ملغي":status;

 return <section className="purchase-orders" dir="rtl">
  <header><span className="purchase-orders-icon"><ClipboardList size={22}/></span><div><small>المشتريات · طلب احتياج داخلي</small><h2>طلبات الشراء</h2><p>تسجيل احتياج الأصناف ومراجعته قبل استكمال دورة التوريد.</p></div><b>{requests.length} طلب</b></header>
  <div className="purchase-orders-note"><AlertCircle size={17}/> طلب الشراء لا يحرك المخزون ولا ينشئ فاتورة أو قيدًا محاسبيًا. أمر الشراء والاستلام والفاتورة مراحل مستقلة.</div>
  {!live&&<div className="purchase-orders-guard" role="alert">{preview?"وضع المعاينة للقراءة فقط.":"سجّل الدخول إلى المنشأة لفتح طلبات الشراء الحقيقية."}</div>}
  {live&&<div className="purchase-orders-create">
   <h3><FilePlus size={17}/> إنشاء طلب شراء</h3>
   <div className="purchase-orders-source">
    <label>المورد<select value={supplierId} onChange={e=>setSupplierId(e.target.value)}><option value="">اختر المورد</option>{suppliers.map(x=><option key={x.id} value={x.id}>{x.party_code} — {x.party_name}</option>)}</select></label>
    <label>المخزن<select value={warehouseId} onChange={e=>setWarehouseId(e.target.value)}><option value="">اختر المخزن</option>{warehouses.map(x=><option key={x.id} value={x.id}>{x.warehouse_name}</option>)}</select></label>
    <label>تاريخ الطلب<input type="date" value={date} max={today()} onChange={e=>setDate(e.target.value)}/></label>
   </div>
   <div className="purchase-orders-lines"><b>الأصناف والكميات المطلوبة</b>{lines.map((line,index)=><div className="purchase-request-line" key={line.key}>
    <label>الصنف<select value={line.itemId} onChange={e=>{const item=items.find(x=>x.id===e.target.value);updateLine(line.key,{itemId:e.target.value,unitPrice:String(item?.purchase_price||0)});}}><option value="">اختر الصنف</option>{items.map(item=><option key={item.id} value={item.id}>{item.item_code} — {item.item_name}</option>)}</select></label>
    <label>الكمية المطلوبة<input type="number" min="0.001" step="0.001" value={line.quantity} onChange={e=>updateLine(line.key,{quantity:e.target.value})}/></label>
    <label>سعر تقديري للوحدة<input type="number" min="0" step="0.01" value={line.unitPrice} onChange={e=>updateLine(line.key,{unitPrice:e.target.value})}/></label>
    <span>{money(lineTotals[index].total)} ج.م</span>
    <button type="button" aria-label="حذف البند" title="حذف البند" onClick={()=>setLines(old=>old.length>1?old.filter(x=>x.key!==line.key):[blankLine()])}><Trash2 size={15}/></button>
   </div>)}
   <button type="button" onClick={()=>setLines(old=>[...old,blankLine()])}><Plus size={15}/> إضافة صنف</button>
   </div>
   <label className="purchase-request-notes">مبررات وملاحظات الطلب<textarea rows={2} value={notes} onChange={e=>setNotes(e.target.value)} placeholder="سبب الاحتياج أو الموعد المطلوب أو أي تفاصيل إضافية"/></label>
   <div className="purchase-orders-source"><b>الإجمالي التقديري: {money(total)} ج.م</b><button type="button" onClick={()=>void save()} disabled={saving||!canManage||!items.length||!suppliers.length||!warehouses.length}><FilePlus size={15}/>{saving?"جارٍ الحفظ...":"حفظ طلب الشراء"}</button></div>
  </div>}
  {error&&<div className="purchase-orders-error" role="alert">{error}</div>}
  {message&&<div className="purchase-orders-success" role="status"><CheckCircle2 size={16}/>{message}</div>}
  <div className="purchase-orders-list-head"><h3>طلبات الشراء المسجلة</h3><button type="button" onClick={()=>void load()} disabled={loading}><RefreshCw size={15}/> تحديث</button></div>
  {loading?<div className="purchase-orders-empty">جارٍ تحميل الطلبات...</div>:requests.length?<div className="purchase-orders-table-wrap"><table><thead><tr><th>رقم الطلب</th><th>التاريخ</th><th>المورد</th><th>المخزن</th><th>الإجمالي التقديري</th><th>الحالة</th><th>الإجراءات</th></tr></thead><tbody>{requests.map(doc=><tr key={doc.id}><td>{doc.document_number}</td><td>{new Date(doc.document_date+"T00:00:00").toLocaleDateString("ar-EG")}</td><td>{supplierMap.get(doc.supplier_id)||"—"}</td><td>{warehouseMap.get(doc.warehouse_id)||"—"}</td><td>{money(Number(doc.grand_total))} ج.م</td><td><span className={"purchase-order-status "+doc.status}>{statusLabel(doc.status)}</span></td><td className="purchase-orders-actions">{canManage&&doc.status==="draft"&&<><button type="button" onClick={()=>void changeStatus(doc,"approved")} disabled={saving}><CheckCircle2 size={14}/> اعتماد</button><button type="button" onClick={()=>void changeStatus(doc,"cancelled")} disabled={saving}>إلغاء</button></>}</td></tr>)}</tbody></table></div>:<div className="purchase-orders-empty">لا توجد طلبات شراء مسجلة.</div>}
 </section>;
}
