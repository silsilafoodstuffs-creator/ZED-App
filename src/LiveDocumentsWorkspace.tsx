import { Fragment,useEffect,useMemo,useState } from "react";
import { CheckCircle2,Eye,FileText,Package,Plus,RefreshCw,RotateCcw,Save,ShoppingCart,ShoppingBag,Trash2 } from "lucide-react";
import { supabase } from "./supabase";
import { bindDocumentKeyboardShortcuts } from "./documentKeyboardShortcuts";
import { calculateLineTax } from "./taxCalculation";

type Kind="sale"|"purchase";
type Item={id:string;item_code:string;item_name:string;base_unit:string;purchase_price:number;sale_price:number;tax_rate:number;tax_status:'taxable'|'exempt'|'under_review';vat_rate:number;table_tax_rate:number;table_tax_amount:number;collection_unit:string;tax_source?:string|null;tax_effective_from?:string|null;discount_limit?:number};
type Unit={id:string;item_id:string;unit_code:string;unit_name:string;conversion_factor:number;is_base_unit:boolean;is_selectable:boolean};
type Party={id:string;party_code:string;party_name:string;party_kind:string;can_be_customer:boolean;can_be_supplier:boolean;transaction_type?:string;credit_limit?:number;credit_days?:number;credit_method?:string;credit_invoice_count?:number;credit_notes?:string;opening_balance?:number};
type Wh={id:string;warehouse_code:string;warehouse_name:string;branch_id:string;branchName:string};
type Line={id:string;itemId:string;unitId:string;qty:string;price:string;discount:string;policyPrice?:number;pricingLimit?:number;sourceLineId?:string};
type ReturnSourceLine={id:string;item_id:string;quantity:number;unit_price:number;discount_amount:number;tax_amount:number;tax_rate?:number;tax_status:string;vat_rate:number;table_tax_rate:number;vat_amount:number;table_tax_amount:number;unit_id:string|null;unit_code:string;conversion_factor:number;base_quantity:number|null};
type Doc={id:string;document_number:string;document_date:string;document_type:string;status:string;subtotal:number;discount_total:number;tax_total:number;grand_total:number;customer_id?:string;supplier_id?:string;warehouse_id:string;branch_id:string;notes?:string;created_at:string;document_timestamp?:string;posted_at?:string;delivery_period_id?:string;delivery_date?:string;invoice_expenses?:number;fiscal_year?:string|number;paid_total?:number};
type DeliveryPeriod={id:string;period_code:string;period_name:string;starts_at:string;ends_at:string};
type PurchaseOrderSource={id:string;document_number:string;supplier_id:string;status:string};
type SourceDocument={id:string;document_number:string;document_date:string;document_type:string;grand_total:number};
type Balance={warehouse_id:string;item_id:string;quantity_on_hand:number;average_unit_cost:number};
type Reservation={warehouse_id:string;item_id:string;quantity_base:number;status:string};
type DocLine={id:string;item_id:string;quantity:number;unit_price:number;discount_amount:number;tax_amount:number;vat_rate:number;table_tax_rate:number;vat_amount:number;table_tax_amount:number;tax_status:string;line_total:number;unit_code:string|null;conversion_factor:number;base_quantity:number;batch_number:string|null;expiry_date:string|null;item_code?:string;item_name?:string;base_unit?:string};
const money=(n:number)=>new Intl.NumberFormat("ar-EG",{maximumFractionDigits:2}).format(n);
const today=()=>{const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-");};
const round2=(n:number)=>Math.round((n+Number.EPSILON)*100)/100;
const blankLine=():Line=>({id:crypto.randomUUID(),itemId:"",unitId:"",qty:"1",price:"0",discount:"0"});

export default function LiveDocumentsWorkspace({kind,documentType:requestedDocumentType}:{kind:Kind;documentType?:"delivery"|"receipt"|"quotation"|"invoice"|"return"}){
 const companyId=sessionStorage.getItem("zed-company-id")||"";
 const userId=sessionStorage.getItem("zed-user-id")||"";
 const role=sessionStorage.getItem("zed-member-role")||"viewer";
 const live=Boolean(supabase&&companyId&&userId);
 const canCreate=["owner","admin"].includes(role);
 const [items,setItems]=useState<Item[]>([]);
 const [units,setUnits]=useState<Unit[]>([]);
 const [parties,setParties]=useState<Party[]>([]);
 const [warehouses,setWarehouses]=useState<Wh[]>([]);
 const [balances,setBalances]=useState<Balance[]>([]);
 const [reservations,setReservations]=useState<Reservation[]>([]);
 const [docs,setDocs]=useState<Doc[]>([]);
 const [docPage,setDocPage]=useState(0);
 const [docTotal,setDocTotal]=useState(0);
 const [docPageSize,setDocPageSize]=useState(100);
 const [journalIds,setJournalIds]=useState<Record<string,string>>({});
 const [expandedDocId,setExpandedDocId]=useState("");
 const [detailRows,setDetailRows]=useState<Record<string,DocLine[]>>({});
 const [detailLoadingId,setDetailLoadingId]=useState("");
 const [detailErrors,setDetailErrors]=useState<Record<string,string>>({});
 const [warehouseId,setWarehouseId]=useState("");
 const [partyId,setPartyId]=useState("");
 const [purchaseOrderSources,setPurchaseOrderSources]=useState<PurchaseOrderSource[]>([]);
 const [sourceDocuments,setSourceDocuments]=useState<SourceDocument[]>([]);
 const [sourceDocumentId,setSourceDocumentId]=useState("");
 const [sourceLines,setSourceLines]=useState<ReturnSourceLine[]>([]);
 const [purchaseOrderId,setPurchaseOrderId]=useState("");
 const [date,setDate]=useState(today());
 const [deliveryDate,setDeliveryDate]=useState(today());
 const [deliveryPeriods,setDeliveryPeriods]=useState<DeliveryPeriod[]>([]);
 const [deliveryPeriodId,setDeliveryPeriodId]=useState("");
 const [invoiceDiscount,setInvoiceDiscount]=useState("0");
 const [isTaxInvoice,setIsTaxInvoice]=useState(false);
 const [invoiceDiscountPercent,setInvoiceDiscountPercent]=useState("0");
 const [invoiceExpenses,setInvoiceExpenses]=useState("0");
 const [customerBalance,setCustomerBalance]=useState(0);
 const [invoiceSource,setInvoiceSource]=useState("manual");
 const [canEditInvoiceDate,setCanEditInvoiceDate]=useState(false);
 const [campaignCounts,setCampaignCounts]=useState<Record<string,number>>({});
 const [openCampaign,setOpenCampaign]=useState("");
 const [campaignRows,setCampaignRows]=useState<any[]>([]);
 const [customerOffers,setCustomerOffers]=useState<any[]>([]);
 const [salesOfferPriority,setSalesOfferPriority]=useState(true);
 const [itemPickerOpen,setItemPickerOpen]=useState(false);
 const [itemPickerQuery,setItemPickerQuery]=useState("");
 const [itemPickerSelected,setItemPickerSelected]=useState<Record<string,{qty:string;unitId:string}>>({});
 const [pickerPolicyPrices,setPickerPolicyPrices]=useState<Record<string,number>>({});
 const [invoiceDiscountLimits,setInvoiceDiscountLimits]=useState({item:0,invoice:0,monthly:0});
 const [shortageCount,setShortageCount]=useState(0);
 const [stockTodayCount,setStockTodayCount]=useState(0);
 const [shortageItems,setShortageItems]=useState<any[]>([]);
 const [notes,setNotes]=useState("");
 const [lines,setLines]=useState<Line[]>([blankLine()]);
 const [loading,setLoading]=useState(live);
 const [saving,setSaving]=useState(false);
 const [message,setMessage]=useState("");
 const [query,setQuery]=useState(""); const [docColumnFilters,setDocColumnFilters]=useState<Record<string,string>>({});
 const documentType=requestedDocumentType||(kind==="sale"?"delivery":"receipt");
 const isQuotation=documentType==="quotation";
 const isReturn=documentType==="return";
 const partyKind=kind==="sale"?"customer":"supplier";
 const docTable=kind==="sale"?"erp_sales_documents":"erp_purchase_documents";
 const title=isReturn?(kind==="sale"?"مرتجعات المبيعات":"مرتجعات المشتريات"):isQuotation?"عروض أسعار البيع":documentType==="invoice"?(kind==="sale"?"فاتورة مبيعات":"فاتورة مشتريات"):kind==="sale"?"إذن تسليم مبيعات":"إذن استلام مشتريات";
 const documentLabel=isReturn?(kind==="sale"?"مرتجع المبيعات":"مرتجع المشتريات"):isQuotation?"عرض السعر":documentType==="invoice"?(kind==="sale"?"فاتورة المبيعات":"فاتورة المشتريات"):kind==="sale"?"إذن التسليم":"إذن الاستلام";
 const Icon=kind==="sale"?ShoppingCart:ShoppingBag;
 const partyOptions=parties.filter(p=>kind==="sale"?p.can_be_customer:p.can_be_supplier);
 const selectedWarehouse=warehouses.find(w=>w.id===warehouseId);
 const selectedParty=partyOptions.find(p=>p.id===partyId);
 const availablePurchaseOrders=purchaseOrderSources.filter(p=>p.supplier_id===partyId);
 const requiresPurchaseOrder=kind==="purchase"&&documentType==="invoice";
 const selectedItems=lines.map(l=>items.find(i=>i.id===l.itemId));
 const invoiceDiscountValue=Math.max(0,Number(invoiceDiscount)||0);
 const invoiceExpensesValue=Math.max(0,Number(invoiceExpenses)||0);
 const rawSubtotal=round2(lines.reduce((sum,l)=>sum+Math.max(0,Number(l.qty)||0)*Math.max(Number(l.policyPrice??l.price)||0,Number(l.price)||0),0));
 const lineTotals=lines.map((l,index)=>{
  const item=selectedItems[index];
  const unit=units.find(u=>u.id===l.unitId);
  const sourceLine=isReturn?sourceLines.find(source=>source.id===l.sourceLineId):undefined;
  if(isReturn){
   const qty=Math.max(0,Number(l.qty)||0),factor=Number(sourceLine?.conversion_factor)||1;
   const sourceBase=Number(sourceLine?.base_quantity)||Number(sourceLine?.quantity||0)*factor;
   const ratio=sourceBase>0?Math.min(1,qty*factor/sourceBase):0;
   const base=round2(qty*Number(sourceLine?.unit_price||0));
   const discount=round2(Number(sourceLine?.discount_amount||0)*ratio);
   const vatAmount=round2(Number(sourceLine?.vat_amount||0)*ratio);
   const tableTaxAmount=round2(Number(sourceLine?.table_tax_amount||0)*ratio);
   const tax=round2(vatAmount+tableTaxAmount);
   return {base,discount,invoiceShare:0,tax,vatAmount,tableTaxAmount,vatRate:Number(sourceLine?.vat_rate)||0,tableRate:Number(sourceLine?.table_tax_rate)||0,taxStatus:sourceLine?.tax_status||"under_review",total:round2(base-discount+tax),baseQty:qty*factor,unitName:sourceLine?.unit_code||item?.base_unit||"وحدة"};
  }
  const qty=Math.max(0,Number(l.qty)||0),price=Math.max(0,Number(l.price)||0),policyPrice=Math.max(0,Number(l.policyPrice??l.price)||0),manualDiscount=Math.max(0,Number(l.discount)||0);
  const saleBase=round2(qty*price),base=round2(qty*Math.max(policyPrice,price));
  const priceDiscount=Math.max(0,base-saleBase),disc=Math.min(base,priceDiscount+manualDiscount);
  const invoiceShare=rawSubtotal>0?round2(index===lines.length-1?Math.max(0,invoiceDiscountValue-lines.slice(0,index).reduce((sum,prior)=>sum+(Math.max(0,Number(prior.qty)||0)*Math.max(Number(prior.policyPrice??prior.price)||0,Number(prior.price)||0)/rawSubtotal*invoiceDiscountValue),0)):base/rawSubtotal*invoiceDiscountValue):0;
  const taxBase=Math.max(0,saleBase-manualDiscount-invoiceShare);
  const taxEnabled=!(kind==="sale"&&documentType==="invoice"&&!isTaxInvoice);
  const status=item?.tax_status||'under_review';
  const taxResult=calculateLineTax({
   taxBase,quantity:qty,conversionFactor:Number(unit?.conversion_factor)||1,
   collectionUnit:item?.collection_unit,baseUnit:item?.base_unit,taxStatus:status,
   vatRate:item?.vat_rate,tableRate:item?.table_tax_rate,
   fixedTableAmount:item?.table_tax_amount,legacyTaxRate:item?.tax_rate,taxEnabled
  });
  const {vatRate,tableRate,vatAmount,tableTaxAmount,totalTax:tax,baseQuantity:baseQty}=taxResult;
  return {base,discount:disc,invoiceShare,tax,vatAmount,tableTaxAmount,vatRate,tableRate,taxStatus:status,total:round2(taxBase+tax),baseQty,unitName:unit?.unit_name||unit?.unit_code||item?.base_unit||"وحدة"};
 });
 const subtotal=round2(lineTotals.reduce((s,l)=>s+l.base,0));
 const discountTotal=round2(lineTotals.reduce((s,l)=>s+l.discount,0));
 const taxTotal=round2(lineTotals.reduce((s,l)=>s+l.tax,0));
 const vatTotal=round2(lineTotals.reduce((s,l)=>s+l.vatAmount,0));
 const tableTaxTotal=round2(lineTotals.reduce((s,l)=>s+l.tableTaxAmount,0));
 const grandTotal=round2(lineTotals.reduce((s,l)=>s+l.total,0)+invoiceExpensesValue);
 const loadData=async(showSpinner=true)=>{
  if(!live||!supabase){setLoading(false);return;}
  if(showSpinner)setLoading(true);
  let documentsRequest=supabase.from(docTable).select("id,document_number,document_date,document_timestamp,posted_at,delivery_period_id,delivery_date,invoice_expenses,fiscal_year,document_type,status,subtotal,discount_total,tax_total,grand_total,paid_total,customer_id,supplier_id,warehouse_id,branch_id,notes,created_at",{count:"exact"}).eq("company_id",companyId).eq("document_type",documentType);
  const safeFilter=(value:string)=>value.trim().replace(/[\\%_(),]/g,ch=>"\\"+ch);
  const partyField=kind==="sale"?"customer_id":"supplier_id";
  const filterConditions:string[]=[];
  if(query.trim()){
   const term=safeFilter(query);
   filterConditions.push(`document_number.ilike.%${term}%`,`notes.ilike.%${term}%`);
   const [matchingParties,matchingWarehouses]=await Promise.all([
    supabase.from("erp_parties").select("id").eq("company_id",companyId).ilike("party_name",`%${term}%`),
    supabase.from("erp_warehouses").select("id").eq("company_id",companyId).ilike("warehouse_name",`%${term}%`)
   ]);
   if(matchingParties.error||matchingWarehouses.error){setMessage("تعذر البحث في أسماء الأطراف أو المخازن: "+(matchingParties.error||matchingWarehouses.error)?.message);setLoading(false);return;}
   const partyIds=(matchingParties.data||[]).map((row:any)=>row.id).filter(Boolean),warehouseIds=(matchingWarehouses.data||[]).map((row:any)=>row.id).filter(Boolean);
   if(partyIds.length)filterConditions.push(`${partyField}.in.(${partyIds.join(",")})`);
   if(warehouseIds.length)filterConditions.push(`warehouse_id.in.(${warehouseIds.join(",")})`);
   documentsRequest=documentsRequest.or(filterConditions.join(","));
  }
  const docColumnFields=["document_number",partyField,"warehouse_id","document_date","grand_total","status"];
  for(const [index,rawValue] of Object.entries(docColumnFilters)){const term=String(rawValue||"").trim();if(!term)continue;const field=docColumnFields[Number(index)];if(!field)continue;
   if(index==="1"||index==="2"){const table=index==="1"?"erp_parties":"erp_warehouses",labelField=index==="1"?"party_name":"warehouse_name";const matched=await supabase.from(table).select("id").eq("company_id",companyId).ilike(labelField,`%${safeFilter(term)}%`);if(matched.error){setMessage("تعذر تطبيق بحث "+(index==="1"?"الطرف":"المخزن")+": "+matched.error.message);setLoading(false);return;}const ids=(matched.data||[]).map((row:any)=>row.id).filter(Boolean);documentsRequest=ids.length?documentsRequest.in(field,ids):documentsRequest.eq(field,"00000000-0000-0000-0000-000000000000");}
   else if(index==="3"){if(/^\d{4}-\d{2}-\d{2}$/.test(term))documentsRequest=documentsRequest.gte(field,term).lte(field,term+"T23:59:59.999Z");else documentsRequest=documentsRequest.eq(field,term);}
   else if(index==="4"){const amount=Number(term.replace(/[,،]/g,""));if(Number.isFinite(amount))documentsRequest=documentsRequest.eq(field,amount);else documentsRequest=documentsRequest.eq(field,-1);}
   else if(index==="5"){const statusValue=term.includes("مسودة")?"draft":term.includes("ملغي")?"cancelled":term.includes("معتمد")?"approved":term.includes("مرحل")?"posted":term;documentsRequest=documentsRequest.eq(field,statusValue);}
   else documentsRequest=documentsRequest.ilike(field,`%${safeFilter(term)}%`);
  }
  documentsRequest=documentsRequest.order("created_at",{ascending:false}).range(docPage*docPageSize,(docPage+1)*docPageSize-1);
  const [br,wh,it,un,pa,bal,res,documents,journals,purchaseOrders,deliveryRows,campaignRowsResult,discountLimitResult,shortageRows,datePermissionResult,stockRows]=await Promise.all([
   supabase.from("erp_branches").select("id,branch_name").eq("company_id",companyId).eq("is_active",true),
   supabase.from("erp_warehouses").select("id,warehouse_code,warehouse_name,branch_id").eq("company_id",companyId).eq("is_active",true).order("warehouse_code"),
   supabase.from("erp_items").select("id,item_code,item_name,base_unit,purchase_price,sale_price,tax_rate,tax_status,vat_rate,table_tax_rate,table_tax_amount,collection_unit,tax_source,tax_effective_from,discount_limit").eq("company_id",companyId).eq("is_active",true).order("item_code"),
   supabase.from("erp_item_units").select("id,item_id,unit_code,unit_name,conversion_factor,is_base_unit,is_selectable").eq("company_id",companyId).eq("is_active",true).eq("is_selectable",true).order("conversion_factor"),
   supabase.from("erp_parties").select("id,party_code,party_name,party_kind,can_be_customer,can_be_supplier,transaction_type,credit_limit,credit_days,credit_method,credit_invoice_count,credit_notes,opening_balance").eq("company_id",companyId).eq("is_active",true).order("party_name"),
   supabase.from("erp_stock_balances").select("warehouse_id,item_id,quantity_on_hand,average_unit_cost").eq("company_id",companyId),
   supabase.from("erp_stock_reservations").select("warehouse_id,item_id,quantity_base,status").eq("company_id",companyId).eq("status","active"),
   documentsRequest,
   supabase.from("erp_journal_entries").select("id,source_id,source_type,status").eq("company_id",companyId).eq("source_type",kind==="sale"?"sales_accounting":"purchase_accounting").eq("status","posted").limit(500),
   requiresPurchaseOrder?supabase.from("erp_purchase_documents").select("id,document_number,supplier_id,status").eq("company_id",companyId).eq("document_type","order").in("status",["draft","approved","posted"]).order("created_at",{ascending:false}).limit(500):Promise.resolve({data:[],error:null}),
   kind==="sale"&&documentType==="invoice"?supabase.from("erp_delivery_periods").select("id,period_code,period_name,starts_at,ends_at").eq("company_id",companyId).eq("is_active",true).order("starts_at"):Promise.resolve({data:[],error:null}),
   kind==="sale"&&documentType==="invoice"?supabase.from("erp_sales_campaigns").select("id,campaign_type,title,owner_party_id,target_customer_ids,target_warehouse_ids,target_branch_ids,target_customer_types").eq("company_id",companyId).eq("is_active",true).lte("start_date",today()).gte("end_date",today()):Promise.resolve({data:[],error:null}),
   kind==="sale"&&documentType==="invoice"?supabase.from("erp_sales_user_discount_limits").select("max_item_discount_percent,max_invoice_discount_percent,max_monthly_discount_percent").eq("company_id",companyId).eq("user_id",userId).eq("is_active",true).maybeSingle():Promise.resolve({data:null,error:null}),
   kind==="sale"&&documentType==="invoice"?supabase.from("erp_customer_shortages").select("id",{count:"exact",head:true}).eq("company_id",companyId).in("status",["open","partial"]):Promise.resolve({data:[],error:null}),
   kind==="sale"&&documentType==="invoice"?supabase.from("erp_user_permissions").select("allow_access,can_edit").eq("company_id",companyId).eq("user_id",userId).eq("menu_key","مبيعات::حركات::فاتورة بيع").maybeSingle():Promise.resolve({data:null,error:null}),
   kind==="sale"&&documentType==="invoice"?supabase.from("erp_inventory_movements").select("id",{count:"exact",head:true}).eq("company_id",companyId).gte("movement_date",today()+"T00:00:00").gt("quantity_in",0):Promise.resolve({data:[],error:null})
  ]);
  const error=br.error||wh.error||it.error||un.error||pa.error||bal.error||res.error||documents.error||journals.error||purchaseOrders.error||deliveryRows.error||campaignRowsResult.error||discountLimitResult.error||shortageRows.error||datePermissionResult.error||stockRows.error;
  if(error){setMessage("تعذر تحميل بيانات التشغيل: "+error.message);setLoading(false);return;}
  const campaigns=(campaignRowsResult.data||[]) as any[];
  const campaignIds=campaigns.map(x=>x.id);
  const campaignItemsResult=campaignIds.length?await supabase.from("erp_sales_campaign_items").select("campaign_id,item_id,offer_price,min_quantity,max_quantity").in("campaign_id",campaignIds).eq("is_active",true):{data:[],error:null};
  if(campaignItemsResult.error){setMessage("تعذر التحقق من عروض الأصناف: "+campaignItemsResult.error.message);setLoading(false);return;}
  const campaignItemCounts=(campaignItemsResult.data||[]).reduce((acc:any,row:any)=>{acc[row.campaign_id]=(acc[row.campaign_id]||0)+1;return acc;},{});
  const countCampaignItems=(type:string)=>campaigns.filter(x=>x.campaign_type===type&&(campaignItemCounts[x.id]||0)>0).reduce((sum,x)=>sum+campaignItemCounts[x.id],0);
  const branchMap=new Map<string,string>((br.data||[]).map((b:any)=>[b.id,b.branch_name]));
  const warehouseRows=(wh.data||[]).map((w:any)=>({...w,branchName:branchMap.get(w.branch_id)||"فرع غير محدد"}));
  setWarehouses(warehouseRows);setItems((it.data||[]) as Item[]);setUnits((un.data||[]) as Unit[]);setParties((pa.data||[]) as Party[]);
  setBalances((bal.data||[]) as Balance[]);setReservations((res.data||[]) as Reservation[]);setDocs((documents.data||[]) as Doc[]);setDocTotal(documents.count||0);setPurchaseOrderSources((purchaseOrders.data||[]) as PurchaseOrderSource[]);
  setDeliveryPeriods((deliveryRows.data||[]) as DeliveryPeriod[]);
  setCampaignCounts({customer_magazine:countCampaignItems("customer_magazine"),promotion:countCampaignItems("promotion"),slow_moving:countCampaignItems("slow_moving")});
  setCustomerOffers((campaignItemsResult.data||[]).map((row:any)=>({...row,campaign:campaigns.find((x:any)=>x.id===row.campaign_id)})).filter((row:any)=>row.campaign?.campaign_type==="customer_magazine"));
  const {data:offerPriorityRow}=await supabase.from("erp_program_policies").select("is_enabled,policy_value").eq("company_id",companyId).eq("policy_key","sales_offer_priority_over_price_policy").maybeSingle();
  setSalesOfferPriority(!offerPriorityRow?true:Boolean(offerPriorityRow.is_enabled)&&String(offerPriorityRow.policy_value??"true").toLowerCase()!=="false");
  const dp=discountLimitResult.data as any;setInvoiceDiscountLimits({item:Number(dp?.max_item_discount_percent)||0,invoice:Number(dp?.max_invoice_discount_percent)||0,monthly:Number(dp?.max_monthly_discount_percent)||0});setShortageCount((shortageRows as any).count||(shortageRows.data||[]).length);setCanEditInvoiceDate(Boolean(datePermissionResult.data?.allow_access&&datePermissionResult.data?.can_edit));setStockTodayCount((stockRows as any).count||(stockRows.data||[]).length);
  const jm:Record<string,string>={};for(const j of journals.data||[])if(j.source_id)jm[j.source_id]=j.id;setJournalIds(jm);
  setWarehouseId(old=>warehouseRows.some((w:any)=>w.id===old)?old:(warehouseRows[0]?.id||""));
  setPartyId(old=>(pa.data||[]).some((p:any)=>p.id===old&&(kind==="sale"?p.can_be_customer:p.can_be_supplier))?old:"");
  setPurchaseOrderId(old=>(purchaseOrders.data||[]).some((p:any)=>p.id===old)?old:"");
  setLoading(false);
 };
 useEffect(()=>{void loadData();},[companyId,live,kind,documentType,docPage,docPageSize,query,docColumnFilters]);
 useEffect(()=>{let active=true;if(!isReturn||!live||!supabase||!companyId||!partyId){setSourceDocuments([]);setSourceDocumentId("");return()=>{active=false;};}const partyColumn=kind==="sale"?"customer_id":"supplier_id";const sourceTypes=kind==="sale"?["delivery","invoice"]:["receipt","invoice"];void supabase.from(docTable).select("id,document_number,document_date,document_type,grand_total").eq("company_id",companyId).eq(partyColumn,partyId).eq("status","posted").in("document_type",sourceTypes).order("document_date",{ascending:false}).limit(500).then(({data,error})=>{if(!active)return;if(error){setSourceDocuments([]);setSourceDocumentId("");setMessage("تعذر تحميل المستندات الأصلية للمرتجع: "+error.message);return;}const rows=(data||[]) as SourceDocument[];setSourceDocuments(rows);setSourceDocumentId(old=>rows.some(row=>row.id===old)?old:"");});return()=>{active=false;};},[isReturn,live,companyId,kind,docTable,partyId]);
 useEffect(()=>{let active=true;if(!isReturn||!live||!supabase||!sourceDocumentId){setSourceLines([]);if(isReturn)setLines([blankLine()]);return()=>{active=false;};}const table=kind==="sale"?"erp_sales_lines":"erp_purchase_lines";const fields=kind==="sale"?"id,item_id,quantity,unit_price,discount_amount,tax_amount,tax_rate,tax_status,vat_rate,table_tax_rate,vat_amount,table_tax_amount,unit_id,unit_code,conversion_factor,base_quantity":"id,item_id,quantity,unit_price,discount_amount,tax_amount,tax_status,vat_rate,table_tax_rate,vat_amount,table_tax_amount,unit_id,unit_code,conversion_factor,base_quantity";void supabase.from(table).select(fields).eq("document_id",sourceDocumentId).order("created_at",{ascending:true}).then(({data,error})=>{if(!active)return;if(error){setSourceLines([]);setMessage("تعذر تحميل بنود المستند الأصلي: "+error.message);return;}const rows=(data||[]) as ReturnSourceLine[];setSourceLines(rows);setLines(rows.map(source=>({...blankLine(),itemId:source.item_id,unitId:source.unit_id||"",qty:String(source.quantity),price:String(source.unit_price),policyPrice:source.unit_price,discount:String(source.discount_amount),sourceLineId:source.id})));});return()=>{active=false;};},[isReturn,live,kind,sourceDocumentId]);
 useEffect(()=>{const lastPage=Math.max(0,Math.ceil(docTotal/docPageSize)-1);if(docPage>lastPage)setDocPage(lastPage);},[docTotal,docPage,docPageSize]);
 useEffect(()=>{
  let active=true;
  const loadBalance=async()=>{
   if(!live||!supabase||kind!=="sale"||!partyId){setCustomerBalance(0);return;}
   const party=partyOptions.find(p=>p.id===partyId);
   const {data,error}=await supabase.rpc("erp_get_customer_current_balance",{p_company_id:companyId,p_customer_id:partyId});
   if(!active)return;
   if(error){setCustomerBalance(Number((party as any)?.opening_balance)||0);return;}
   setCustomerBalance(round2(Number(data)||0));
  };void loadBalance();return()=>{active=false;};
 },[partyId,live,companyId,kind]);

 const availableAll=(itemId:string)=>{
  const onHand=balances.filter(b=>b.item_id===itemId).reduce((s,b)=>s+Number(b.quantity_on_hand||0),0);
  const reserved=reservations.filter(r=>r.item_id===itemId).reduce((s,r)=>s+Number(r.quantity_base||0),0);
  return Math.max(0,onHand-reserved);
 };
 const resolveCustomerOfferPrice=(itemId:string,unitId:string,qty:number)=>{
  if(!salesOfferPriority||!partyId)return null;
  const target=(value:any)=>Array.isArray(value)?value.map(String):[];
  const offer=customerOffers.filter((row:any)=>{
   const campaign=row.campaign||{};
   const customers=target(campaign.target_customer_ids),warehouseTargets=target(campaign.target_warehouse_ids),branches=target(campaign.target_branch_ids);
   return row.item_id===itemId&&(!campaign.owner_party_id||campaign.owner_party_id===partyId)&&(!customers.length||customers.includes(partyId))&&(!warehouseTargets.length||warehouseTargets.includes(warehouseId))&&(!branches.length||branches.includes(warehouses.find((w:any)=>w.id===warehouseId)?.branch_id||""))&&qty>=Number(row.min_quantity||1)&&(row.max_quantity==null||qty<=Number(row.max_quantity));
  }).sort((a:any,b:any)=>Number(b.min_quantity||0)-Number(a.min_quantity||0))[0];
  if(!offer)return null;
  const factor=Number(units.find(u=>u.id===unitId)?.conversion_factor)||1;
  return round2(Number(offer.offer_price||0)*factor);
 };
 const loadPickerPolicyPrice=async(itemId:string,unitId:string,qty:string)=>{
  if(!supabase)return;
  const {data,error}=await supabase.rpc("erp_resolve_item_price",{p_company_id:companyId,p_item_id:itemId,p_price_kind:"sale",p_quantity:Math.max(0.001,Number(qty)||1),p_party_id:partyId||null,p_price_date:date,p_item_unit_id:unitId||null});
  const row=Array.isArray(data)?data[0]:data;
  if(!error&&row){const offer=resolveCustomerOfferPrice(itemId,unitId,Math.max(0.001,Number(qty)||1));setPickerPolicyPrices(old=>({...old,[itemId]:offer??(Number(row.net_unit_price)||Number(row.base_unit_price)||0)}));}
 };
 const available=(itemId:string)=>{
  if(!warehouseId||!itemId)return 0;
  const onHand=Number(balances.find(b=>b.warehouse_id===warehouseId&&b.item_id===itemId)?.quantity_on_hand||0);
  const reserved=reservations.filter(r=>r.warehouse_id===warehouseId&&r.item_id===itemId).reduce((s,r)=>s+Number(r.quantity_base),0);
  return Math.max(0,onHand-reserved);
 };


 const openIncomingStock=async()=>{
  if(!live||!supabase)return;setOpenCampaign("stock_today");
  const start=new Date();start.setHours(0,0,0,0);
  const {data,error}=await supabase.from("erp_inventory_movements").select("item_id,quantity_in").eq("company_id",companyId).gte("movement_date",start.toISOString()).gt("quantity_in",0);
  if(error){setMessage("تعذر تحميل وارد المخزون: "+error.message);return;}
  const ids=[...new Set((data||[]).map((x:any)=>x.item_id))];
  setCampaignRows(ids.map(id=>({id:"stock-"+id,item_id:id,offer_price:Number(items.find(i=>i.id===id)?.sale_price)||0,min_quantity:1})));
 };
 const openShortageArchive=async()=>{
  if(!live||!supabase)return;setOpenCampaign("shortages");setShortageItems([]);
  let q=supabase.from("erp_customer_shortages").select("id,item_id,source_document_number,source_date,requested_quantity,fulfilled_quantity,status").eq("company_id",companyId).in("status",["open","partial"]).order("source_date",{ascending:false}).limit(500);
  if(partyId)q=q.eq("customer_id",partyId);
  const {data,error}=await q;
  if(error){setMessage("تعذر تحميل أرشيف النواقص: "+error.message);return;}
  setShortageItems(data||[]);
 };
 const addShortageItem=(row:any)=>{
  const item=items.find(x=>x.id===row.item_id);if(!item)return;
  const unit=units.find(x=>x.item_id===item.id&&x.is_base_unit)||units.find(x=>x.item_id===item.id);
  const qty=Math.max(0,Number(row.requested_quantity)-Number(row.fulfilled_quantity));
  setLines(old=>[...old,{...blankLine(),itemId:item.id,unitId:unit?.id||"",qty:String(qty||1),price:String(item.sale_price)}]);
  setOpenCampaign("");
 };
 const openCampaignPicker=async(type:string)=>{
  if(!live||!supabase)return;
  setOpenCampaign(type);setCampaignRows([]);
  const {data,error}=await supabase.from("erp_sales_campaigns").select("id,title,target_customer_ids").eq("company_id",companyId).eq("campaign_type",type).eq("is_active",true).lte("start_date",today()).gte("end_date",today()).order("start_date",{ascending:false});
  if(error){setMessage("تعذر تحميل العروض: "+error.message);return;}
  const allowed=(data||[]).filter((x:any)=>!Array.isArray(x.target_customer_ids)||!x.target_customer_ids.length||!partyId||x.target_customer_ids.includes(partyId));
  const ids=allowed.map((x:any)=>x.id);if(!ids.length)return;
  const {data:rows,error:rowsError}=await supabase.from("erp_sales_campaign_items").select("id,campaign_id,item_id,offer_price,min_quantity,remaining_quantity").eq("company_id",companyId).in("campaign_id",ids).eq("is_active",true);
  if(rowsError){setMessage("تعذر تحميل أصناف العروض: "+rowsError.message);return;}
  setCampaignRows((rows||[]).filter((x:any)=>Number(x.remaining_quantity??1)>0));
 };
 useEffect(()=>{if(kind!=="sale"||documentType!=="invoice")return;const handler=(event:KeyboardEvent)=>{if(event.key==="F11"){event.preventDefault();setItemPickerOpen(true);}};window.addEventListener("keydown",handler);return()=>window.removeEventListener("keydown",handler);},[kind,documentType]);

 const updateLine=(id:string,patch:Partial<Line>)=>setLines(old=>old.map(l=>{
  if(l.id!==id)return l;
  const next={...l,...patch};
  if(kind==="sale"&&patch.price!==undefined&&Number.isFinite(Number(patch.price))&&next.policyPrice!==undefined){
   const minimum=Math.max(0,next.policyPrice-(Number(next.pricingLimit)||0));
   next.price=String(Math.min(next.policyPrice,Math.max(minimum,Number(patch.price))));
  }
  return next;
 }));
 const chooseSourceLine=(line:Line,sourceLineId:string)=>{const source=sourceLines.find(row=>row.id===sourceLineId);if(!source){updateLine(line.id,{itemId:"",unitId:"",qty:"1",price:"0",discount:"0",sourceLineId:undefined});return;}updateLine(line.id,{itemId:source.item_id,unitId:source.unit_id||"",qty:String(source.quantity),price:String(source.unit_price),policyPrice:source.unit_price,discount:String(source.discount_amount),sourceLineId:source.id});};
 const chooseItem=async(line:Line,itemId:string)=>{
  const item=items.find(i=>i.id===itemId);if(!item){updateLine(line.id,{itemId:"",unitId:"",price:"0",policyPrice:0,pricingLimit:0});return;}
  const itemUnits=units.filter(u=>u.item_id===itemId);
  const unit=itemUnits.find(u=>u.is_base_unit)||itemUnits.slice().sort((a,b)=>Number(a.conversion_factor)-Number(b.conversion_factor))[0];
  const factor=Number(unit?.conversion_factor)||1;
  const basePrice=kind==="sale"?Number(item.sale_price):Number(item.purchase_price);
  let policyPrice=basePrice,salePrice=basePrice;
  if(kind==="sale"&&supabase&&partyId){
   const {data,error}=await supabase.rpc("erp_resolve_item_price",{p_company_id:companyId,p_item_id:itemId,p_price_kind:"sale",p_quantity:1,p_party_id:partyId,p_price_date:date,p_item_unit_id:unit?.id||null});
   const resolved=Array.isArray(data)?data[0]:data;
   if(!error&&resolved){policyPrice=Number(resolved.net_unit_price)||Number(resolved.base_unit_price)||basePrice;salePrice=policyPrice;}
  }
  let effectivePolicyPrice=round2(policyPrice*factor),effectiveSalePrice=round2(salePrice*factor);
  const offer=kind==="sale"?resolveCustomerOfferPrice(itemId,unit?.id||"",1):null;
  if(offer!==null){effectivePolicyPrice=offer;effectiveSalePrice=offer;}
  updateLine(line.id,{itemId,unitId:unit?.id||"",price:String(effectiveSalePrice),policyPrice:effectivePolicyPrice,pricingLimit:Number(item.discount_limit)||0,discount:"0"});
 };
 const chooseUnit=(line:Line,unitId:string)=>{
  const item=items.find(i=>i.id===line.itemId),oldUnit=units.find(u=>u.id===line.unitId),nextUnit=units.find(u=>u.id===unitId);
  if(!item||!nextUnit){updateLine(line.id,{unitId});return;}
  const oldFactor=Number(oldUnit?.conversion_factor)||1,nextFactor=Number(nextUnit.conversion_factor)||1;
  const currentPrice=Number(line.price)||0;
  updateLine(line.id,{unitId,price:String(round2(currentPrice*nextFactor/oldFactor)),policyPrice:line.policyPrice===undefined?undefined:round2(line.policyPrice*nextFactor/oldFactor),pricingLimit:line.pricingLimit===undefined?undefined:line.pricingLimit*nextFactor/oldFactor,qty:String(Number(line.qty)||1),discount:String(round2((Number(line.discount)||0)*nextFactor/oldFactor))});
 };
 const saveDraft=async()=>{
  if(!live||!supabase){setMessage("يجب تسجيل الدخول إلى المنشأة لكتابة مستندات التشغيل.");return;}
  if(!canCreate){setMessage("إنشاء مستندات التشغيل في هذه المرحلة متاح لمالك المنشأة أو مدير النظام فقط، وفق سياسات قاعدة البيانات الحالية.");return;}
  if(!selectedParty){setMessage("أضف واختر "+(kind==="sale"?"عميلًا":"موردًا")+" فعليًا من شاشة "+(kind==="sale"?"العملاء":"الموردين")+" أولًا.");return;}
  if(isReturn&&!sourceDocuments.some(source=>source.id===sourceDocumentId)){setMessage("اختر مستندًا أصليًا مرحّلًا لنفس "+(kind==="sale"?"العميل":"المورد")+" قبل حفظ المرتجع.");return;}
  if(isReturn&&(lines.some(line=>!line.sourceLineId)||lines.some(line=>!sourceLines.some(source=>source.id===line.sourceLineId)))){setMessage("كل بند مرتجع يجب أن يكون مربوطًا بسطر محدد من المستند الأصلي.");return;}
  if(requiresPurchaseOrder&&!availablePurchaseOrders.some(p=>p.id===purchaseOrderId)){setMessage("اختر أمر شراء معتمدًا أو مسودة من نفس المورد قبل إنشاء فاتورة الشراء؛ لا يمكن تخطي أمر الشراء.");return;}
  if(!selectedWarehouse){setMessage("لا يوجد مخزن نشط متاح في نطاق صلاحيتك.");return;}
  if(!date||date>today()){setMessage("تاريخ المستند مطلوب ولا يجوز أن يكون مستقبليًا.");return;}
  if(!lines.length||lines.some(l=>!l.itemId||!Number.isFinite(Number(l.qty))||Number(l.qty)<=0||!Number.isFinite(Number(l.price))||Number(l.price)<0||!Number.isFinite(Number(l.discount))||Number(l.discount)<0)){setMessage("أكمل الصنف والكمية الصحيحة والسعر غير السالب والخصم الصحيح في كل البنود.");return;}
  if(kind==="sale"&&documentType==="invoice"){
   const itemDiscountPercent=lines.reduce((max,l,i)=>Math.max(max,lineTotals[i].base>0?lineTotals[i].discount*100/lineTotals[i].base:0),0);
   const invoicePercent=subtotal>0?invoiceDiscountValue*100/subtotal:0;
   if(itemDiscountPercent>invoiceDiscountLimits.item+0.0001){setMessage("تجاوز خصم أحد الأصناف الحد المسموح لهذا المستخدم ("+invoiceDiscountLimits.item+"%).");return;}
   if(invoicePercent>invoiceDiscountLimits.invoice+0.0001){setMessage("تجاوز خصم الفاتورة الحد المسموح لهذا المستخدم ("+invoiceDiscountLimits.invoice+"%).");return;}
   if(invoiceDiscountValue>Math.max(0,subtotal-discountTotal)){setMessage("خصم الفاتورة أكبر من صافي الأصناف.");return;}
   const monthStart=new Date();monthStart.setDate(1);monthStart.setHours(0,0,0,0);
   const {data:monthlyRows,error:monthlyError}=await supabase.from(docTable).select("subtotal,discount_total").eq("company_id",companyId).eq("created_by",userId).eq("status","posted").gte("document_date",monthStart.toISOString().slice(0,10));
   if(monthlyError){setMessage("تعذر التحقق من حد الخصم الشهري: "+monthlyError.message);return;}
   const usedBase=(monthlyRows||[]).reduce((sum:any,row:any)=>sum+(Number(row.subtotal)||0),0);
   const usedDiscount=(monthlyRows||[]).reduce((sum:any,row:any)=>sum+(Number(row.discount_total)||0),0);
   const projectedMonthly=(usedBase+subtotal)>0?(usedDiscount+discountTotal+invoiceDiscountValue)*100/(usedBase+subtotal):0;
   if(projectedMonthly>invoiceDiscountLimits.monthly+0.0001){setMessage("تجاوز إجمالي خصومات الشهر الحد المسموح لهذا المستخدم ("+invoiceDiscountLimits.monthly+"%).");return;}
  }
  const requestedByItem=new Map<string,number>();
  for(let i=0;i<lines.length;i++){
   const line=lines[i],item=items.find(x=>x.id===line.itemId);
   if(!item){setMessage("أحد الأصناف لم يعد متاحًا.");return;}
   requestedByItem.set(line.itemId,(requestedByItem.get(line.itemId)||0)+lineTotals[i].baseQty);
  }
  if(kind==="sale"&&!isQuotation&&!isReturn){
   for(const [itemId,required] of requestedByItem){
    const item=items.find(x=>x.id===itemId)!;
    const availableQty=available(itemId);
    if(availableQty<required){setMessage("إجمالي الكمية المطلوبة للصنف "+item.item_name+" ("+money(required)+" "+item.base_unit+") أكبر من المتاح ("+money(availableQty)+" "+item.base_unit+"). قلّل الكمية أو راجع الحجوزات.");return;}
   }
  }
  setSaving(true);setMessage("");
  const now=Date.now();
  const header:any={company_id:companyId,branch_id:selectedWarehouse.branch_id,warehouse_id:warehouseId,document_date:date,document_type:documentType,status:"draft",subtotal:0,discount_total:0,tax_total:0,grand_total:0,paid_total:0,auto_number:now,created_by:userId,is_demo_data:false,notes:notes.trim()||null};
  if(isReturn)header.source_document_ids=[sourceDocumentId];
  if(kind==="sale"){header.customer_id=partyId;header.source_channel=invoiceSource;header.is_tax_invoice=false;header.payment_type=selectedParty?.transaction_type||"آجل";if(documentType==="invoice"){header.is_tax_invoice=isTaxInvoice;header.delivery_period_id=deliveryPeriodId||null;header.delivery_date=deliveryDate||null;header.invoice_expenses=invoiceExpensesValue;header.invoice_discount_amount=invoiceDiscountValue;header.invoice_discount_percent=subtotal?invoiceDiscountValue*100/subtotal:0;}}
  else {header.supplier_id=partyId;if(requiresPurchaseOrder)header.source_document_ids=[purchaseOrderId];}
  const {data:doc,error:headerError}=await supabase.from(docTable).insert(header).select("id,document_number").single();
  if(headerError||!doc){setMessage("تعذر إنشاء المسودة: "+(headerError?.message||"لم يتم إرجاع رقم المستند."));setSaving(false);return;}
  const payload=lines.map((l,i)=>({item_id:l.itemId,quantity:Number(l.qty),unit_price:Number(l.policyPrice??l.price),discount:lineTotals[i].discount+lineTotals[i].invoiceShare,tax:lineTotals[i].tax,unit_id:l.unitId||null,policy_unit_price:Number(l.policyPrice??l.price),pricing_limit:Number(l.pricingLimit)||0,tax_rate:Number(items.find(x=>x.id===l.itemId)?.tax_rate)||0,tax_status:lineTotals[i].taxStatus,vat_rate:lineTotals[i].vatRate,table_tax_rate:lineTotals[i].tableRate,vat_amount:lineTotals[i].vatAmount,table_tax_amount:lineTotals[i].tableTaxAmount,discount_percent:lineTotals[i].base?lineTotals[i].discount*100/lineTotals[i].base:0,invoice_discount_share:lineTotals[i].invoiceShare}));
  const {data:lineCount,error:linesError}=isReturn
   ?await supabase.rpc("erp_add_return_document_lines_v1",{p_document_id:doc.id,p_kind:kind==="sale"?"sales":"purchase",p_source_document_id:sourceDocumentId,p_lines:lines.map(line=>({source_line_id:line.sourceLineId,item_id:line.itemId,quantity:Number(line.qty),unit_id:line.unitId||null}))})
   :await supabase.rpc("erp_add_operational_document_lines_v2",{p_document_id:doc.id,p_kind:kind==="sale"?"sales":"purchase",p_lines:payload});
  if(linesError||Number(lineCount)!==lines.length){
   const reason=linesError?.message||"لم يؤكد الخادم إضافة جميع البنود ("+String(lineCount??0)+" من "+lines.length+").";
   const {data:cleanupData,error:cleanupError}=await supabase.from(docTable).delete().eq("id",doc.id).eq("company_id",companyId).eq("document_type",documentType).eq("status","draft").select("id").maybeSingle();
   setMessage("لم تُحفظ بنود المستند: "+reason+(cleanupError||!cleanupData?" وتعذر تأكيد تنظيف المسودة الفارغة؛ راجع المستند "+doc.document_number+".":" وتم التراجع عن المسودة الفارغة."));setSaving(false);return;
  }
  if(kind==="sale"&&documentType==="invoice"){const {error:totalsError}=await supabase.from(docTable).update({subtotal,discount_total:discountTotal+invoiceDiscountValue,tax_total:taxTotal,vat_total:vatTotal,table_tax_total:tableTaxTotal,grand_total:grandTotal,invoice_expenses:invoiceExpensesValue,invoice_discount_amount:invoiceDiscountValue,invoice_discount_percent:subtotal?invoiceDiscountValue*100/subtotal:0}).eq("id",doc.id).eq("company_id",companyId);if(totalsError){setMessage("تم حفظ البنود لكن تعذر تحديث إجمالي الفاتورة ومصاريفها: "+totalsError.message);setSaving(false);return;}}
  if(!(kind==="sale"&&documentType==="invoice")){const {error:taxTotalsError}=await supabase.from(docTable).update({vat_total:vatTotal,table_tax_total:tableTaxTotal}).eq("id",doc.id).eq("company_id",companyId);if(taxTotalsError){setMessage("تم حفظ المستند لكن تعذر تحديث إجماليات تفصيل الضرائب: "+taxTotalsError.message);setSaving(false);return;}}
  setLines([blankLine()]);setNotes("");setInvoiceDiscount("0");setInvoiceDiscountPercent("0");setInvoiceExpenses("0");setMessage("تم حفظ "+documentLabel+" "+doc.document_number+" كمسودة في قاعدة زد. لم تتغير أرصدة المخزون بعد.");
  await loadData(false);setSaving(false);
 };
 const postDocument=async(doc:Doc)=>{
  if(isQuotation||!live||!supabase||doc.status!=="draft")return;
  if(!window.confirm("ترحيل "+doc.document_number+"؟ سيتم إنشاء حركات المخزون أولًا ثم القيد المحاسبي وفق خريطة الحسابات المعتمدة."))return;
  setSaving(true);setMessage("");
  const {data:stockMovementId,error}=await supabase.rpc(kind==="sale"?"erp_post_sales_document":"erp_post_purchase_document",{p_document_id:doc.id});
  if(error||!stockMovementId){setMessage("لم يتم تأكيد ترحيل حركة المخزون: "+(error?.message||"لم يرجع الخادم رقم حركة المخزون."));setSaving(false);return;}
  let incentiveMessage="";
  if(kind==="purchase"&&["receipt","invoice"].includes(doc.document_type)){
   const {data:incentiveCount,error:incentiveError}=await supabase.rpc("erp_supplier_incentive_accrue_purchase",{p_document_id:doc.id});
   incentiveMessage=incentiveError
    ?" تعذر احتساب حوافز المورد تلقائيًا: "+incentiveError.message+"؛ يمكنك إعادة المحاولة من شاشة حوافز الموردين."
    :" تم فحص برامج المورد المؤجلة وتسجيل "+Number(incentiveCount||0)+" استحقاق جديد.";
  }
  const {data:journalId,error:accountingError}=await supabase.rpc("erp_post_operational_document_accounting",{p_document_id:doc.id,p_kind:kind==="sale"?"sales":"purchase"});
  await loadData(false);
  if(accountingError||!journalId){setMessage("تم ترحيل حركة المخزون للمستند "+doc.document_number+"، لكن القيد المحاسبي لم يكتمل: "+(accountingError?.message||"لم يرجع الخادم رقم قيد اليومية.")+"؛ استخدم «إعادة محاولة المحاسبة» بعد معالجة السبب."+incentiveMessage);setSaving(false);return;}
  setMessage("تم ترحيل "+doc.document_number+" مخزنيًا ومحاسبيًا. رقم قيد اليومية: "+String(journalId||"—")+"."+incentiveMessage);setSaving(false);
 };
 const toggleDetails=async(doc:Doc)=>{
  if(expandedDocId===doc.id){setExpandedDocId("");return;}
  setExpandedDocId(doc.id);
  if(detailRows[doc.id])return;
  if(!live||!supabase){setDetailErrors(old=>({...old,[doc.id]:"سجّل الدخول لعرض بنود المستند المحفوظة."}));return;}
  setDetailLoadingId(doc.id);setDetailErrors(old=>({...old,[doc.id]:""}));
  const lineTable=kind==="sale"?"erp_sales_lines":"erp_purchase_lines";
  const {data,error}=await supabase.from(lineTable).select("id,item_id,quantity,unit_price,discount_amount,tax_amount,vat_rate,table_tax_rate,vat_amount,table_tax_amount,tax_status,line_total,unit_code,conversion_factor,base_quantity,batch_number,expiry_date").eq("document_id",doc.id).order("created_at");
  if(error){setDetailErrors(old=>({...old,[doc.id]:"تعذر تحميل بنود المستند: "+error.message}));setDetailLoadingId("");return;}
  const rows=(data||[]) as DocLine[];
  const itemIds=[...new Set(rows.map(line=>line.item_id).filter(Boolean))];
  const {data:itemData,error:itemError}=itemIds.length?await supabase.from("erp_items").select("id,item_code,item_name,base_unit").in("id",itemIds):{data:[],error:null};
  if(itemError){setDetailErrors(old=>({...old,[doc.id]:"تم تحميل البنود لكن تعذر تحميل أسماء الأصناف: "+itemError.message}));setDetailLoadingId("");return;}
  const itemMap=new Map((itemData||[]).map((item:any)=>[item.id,item]));
  setDetailRows(old=>({...old,[doc.id]:rows.map(line=>({...line,...(itemMap.get(line.item_id)||{})}))}));
  setDetailLoadingId("");
 };
 const retryAccounting=async(doc:Doc)=>{
  if(!live||!supabase||doc.status!=="posted")return;
  setSaving(true);const {data,error}=await supabase.rpc("erp_post_operational_document_accounting",{p_document_id:doc.id,p_kind:kind==="sale"?"sales":"purchase"});
  if(error)setMessage("تعذرت إعادة المحاسبة: "+error.message);
  else{
   let incentiveMessage="";
   if(kind==="purchase"&&["receipt","invoice"].includes(doc.document_type)){
    const {data:incentiveCount,error:incentiveError}=await supabase.rpc("erp_supplier_incentive_accrue_purchase",{p_document_id:doc.id});
    incentiveMessage=incentiveError
     ?" تعذر احتساب حوافز المورد تلقائيًا: "+incentiveError.message+"؛ يمكنك إعادة المحاولة من شاشة حوافز الموردين."
     :" تم فحص برامج المورد المؤجلة وتسجيل "+Number(incentiveCount||0)+" استحقاق جديد.";
   }
   setMessage("تم إنشاء القيد المحاسبي وربطه بالمستند. رقم القيد: "+String(data||"—")+"."+incentiveMessage);
   await loadData(false);
  }
  setSaving(false);
 };
 const approveQuotation=async(doc:Doc)=>{
  if(!isQuotation||!live||!supabase||doc.status!=="draft"||!canCreate)return;
  if(!window.confirm("اعتماد عرض السعر "+doc.document_number+"؟ لن ينشئ الاعتماد حركة مخزنية أو قيدًا محاسبيًا."))return;
  setSaving(true);setMessage("");
  const {data,error}=await supabase.from("erp_sales_documents").update({status:"approved",updated_at:new Date().toISOString()}).eq("id",doc.id).eq("company_id",companyId).eq("document_type","quotation").eq("status","draft").select("id").maybeSingle();
  if(error)setMessage("تعذر اعتماد عرض السعر: "+error.message);
  else if(!data)setMessage("لم يتم الاعتماد؛ ربما تغيرت حالة العرض أو لا تملك صلاحية تعديله.");
  else{setMessage("تم اعتماد عرض السعر "+doc.document_number+" ويمكن استخدامه مصدرًا لأمر البيع.");await loadData(false);}
  setSaving(false);
 };
 const cancelDraft=async(doc:Doc)=>{
  if(!live||!supabase||doc.status!=="draft")return;
  if(!window.confirm(isQuotation?"إلغاء عرض السعر "+doc.document_number+"؟":"إلغاء المسودة "+doc.document_number+"؟ سيتم تحرير أي كميات محجوزة لها."))return;
  setSaving(true);const {data,error}=await supabase.from(docTable).update({status:"cancelled"}).eq("id",doc.id).eq("company_id",companyId).eq("document_type",documentType).eq("status","draft").select("id").maybeSingle();
  if(error)setMessage("تعذر إلغاء المسودة: "+error.message);else if(!data)setMessage("لم يؤكد الخادم إلغاء المستند؛ ربما تغيرت حالته أو لا تملك الصلاحية.");else{setMessage("تم إلغاء المسودة وتحرير الحجوزات المرتبطة بها.");await loadData(false);}
  setSaving(false);
 };
 useEffect(()=>bindDocumentKeyboardShortcuts({
  kind,
  focusSearch:()=>window.dispatchEvent(new Event("zed:open-global-search")),
  cycleUnit:()=>{
   const row=(document.activeElement as HTMLElement|null)?.closest("tr");
   const select=row?.querySelector<HTMLSelectElement>("select.cell-input:not(.item-name)");
   if(!select||select.disabled||select.options.length<2)return;
   select.selectedIndex=(select.selectedIndex+1)%select.options.length;
   select.dispatchEvent(new Event("change",{bubbles:true}));
   select.focus();
  },
  preview:()=>{
   const selected=docs.find(doc=>doc.id===expandedDocId)||docs[0];
   if(selected)void toggleDetails(selected);
  },
  post:()=>{
   const selected=docs.find(doc=>doc.id===expandedDocId)||docs.find(doc=>doc.status==="draft");
   if(selected)void postDocument(selected);
  },
  addLine:()=>{
   if(!live||isQuotation)return;
   setLines(old=>[...old,blankLine()]);
   window.setTimeout(()=>{
    const rows=document.querySelectorAll(".sales-invoice-lines tbody tr");
    rows[rows.length-1]?.querySelector<HTMLElement>("select")?.focus();
   },0);
  },
  openMultiPicker:()=>{if(live&&!isQuotation)setItemPickerOpen(true);},
  removeCurrentLine:()=>{
   const row=(document.activeElement as HTMLElement|null)?.closest("tr");
   const remove=row?.querySelector<HTMLButtonElement>('button[title="حذف البند"]');
   if(remove&&!remove.disabled)remove.click();
  },
  openShortages:()=>{
   if(kind==="sale"&&documentType==="invoice")void openShortageArchive();
   else setMessage("أرشيف نواقص العملاء متاح من فاتورة المبيعات.");
  },
  closeOverlay:()=>{
   if(itemPickerOpen)setItemPickerOpen(false);
   else if(openCampaign)setOpenCampaign("");
  },
 }),[kind,documentType,live,isQuotation,docs,expandedDocId,itemPickerOpen,openCampaign,postDocument,toggleDetails,openShortageArchive]);
 const filteredDocs=docs.filter(d=>{const statusText=d.status==="cancelled"?"ملغي":d.status==="draft"?"مسودة":d.status==="approved"?"معتمد":journalIds[d.id]?"مرحل مخزنيًا ومحاسبيًا":"مرحل مخزنيًا · محاسبة معلقة";const values=[d.document_number,partyOptions.find(p=>p.id===(kind==="sale"?d.customer_id:d.supplier_id))?.party_name||"",warehouses.find(w=>w.id===d.warehouse_id)?.warehouse_name||"",d.document_date,money(Number(d.grand_total)),statusText];return [...values,d.notes||""].join(" ").toLowerCase().includes(query.toLowerCase())&&values.every((v,i)=>String(v??"").toLowerCase().includes((docColumnFilters[String(i)]||"").toLowerCase()));});
 const statusLabel=(d:Doc)=>d.status==="cancelled"?"ملغي":d.status==="draft"?"مسودة":d.status==="approved"?"معتمد":journalIds[d.id]?"مرحل مخزنيًا ومحاسبيًا":"مرحل مخزنيًا · محاسبة معلقة";
 return <section className="operation-workspace" dir="rtl">
  <div className="operation-heading"><div className="operation-title"><span className="operation-icon"><Icon size={22}/></span><div><small>دورة تشغيل مرتبطة بقاعدة البيانات</small><h2>{title}</h2><p>{isReturn?(kind==="sale"?"مرتجع مبيعات مرتبط بمستند بيع أصلي مرحّل؛ التحقق من المتبقي يتم خادميًا قبل اعتماد حركة رد المخزون.":"مرتجع مشتريات مرتبط بمستند شراء أصلي مرحّل؛ التحقق من المتبقي يتم خادميًا قبل اعتماد حركة رد المورد."):isQuotation?"عرض سعر مرتبط بالعميل وبنود الأصناف؛ الاعتماد لا ينشئ حركة مخزنية أو قيدًا محاسبيًا.":documentType==="invoice"?(kind==="sale"?"فاتورة مبيعات تحفظ كمسودة، ثم ترحّل حركة الصرف والقيد المحاسبي للعميل.":"فاتورة مشتريات تحفظ كمسودة، ثم ترحّل حركة الاستلام والقيد المحاسبي للمورد."):kind==="sale"?"إذن تسليم فعلي يحجز الكمية عند حفظ المسودة، ثم يرحّل حركة الصرف والقيد المحاسبي.":"إذن استلام فعلي يضيف المخزون عند الترحيل، ثم ينشئ القيد المحاسبي للمورد."}</p></div></div><span className="demo-pill">{live?"متصل بقاعدة زد":"يتطلب تسجيل الدخول"}</span></div>
  {!live&&<div className="operation-feedback warning">سجّل الدخول بحساب المنشأة لفتح مستندات التشغيل الحقيقية.</div>}
  {live&&<>
{isReturn&&<div className="operation-form-grid return-source-panel"><label><span>المستند الأصلي المرحّل (إلزامي)</span><select aria-label="المستند الأصلي" value={sourceDocumentId} onChange={e=>setSourceDocumentId(e.target.value)} disabled={!partyId||!sourceDocuments.length}><option value="">اختر مستندًا أصليًا</option>{sourceDocuments.map(source=><option key={source.id} value={source.id}>{source.document_number} — {source.document_date} — {money(Number(source.grand_total)||0)} ج.م</option>)}</select></label><span>لن يقبل الخادم الترحيل إذا تجاوزت كميات المرتجع الكميات الأصلية المتبقية أو اختلف العميل/المورد.</span>{partyId&&!sourceDocuments.length&&<div className="operation-feedback warning">لا توجد مستندات أصلية مرحلة لهذا الطرف يمكن إنشاء مرتجع عليها.</div>}</div>}
{kind==="sale"&&documentType==="invoice"&&<div className="sales-invoice-header">
 <div className="invoice-side invoice-side-right">
  <label>تاريخ المستند<input type="date" value={date} max={today()} disabled={!canCreate&&!canEditInvoiceDate} onChange={e=>setDate(e.target.value)}/></label>
  <label>تاريخ الترحيل<input value={docs.find(d=>d.id===expandedDocId)?.posted_at?new Date(docs.find(d=>d.id===expandedDocId)!.posted_at!).toLocaleString("ar-EG"):"غير مرحلة — يُسجل تلقائيًا من الخادم"} readOnly/></label>
  <div className="invoice-customer-row"><label>كود العميل<select value={partyId} onChange={e=>setPartyId(e.target.value)}><option value="">اختر الكود</option>{partyOptions.map(p=><option key={p.id} value={p.id}>{p.party_code}</option>)}</select></label><label>اسم العميل<input value={selectedParty?.party_name||""} readOnly/></label></div>
  <div className="invoice-customer-row"><label>الرصيد الحالي<input value={money(customerBalance)+" ج.م"} readOnly/></label><label>نوع العميل<input value={selectedParty?.transaction_type||"—"} readOnly/></label></div>
  <div className="invoice-customer-row"><label>مدة الائتمان (يوم)<input value={String(selectedParty?.credit_days||0)} readOnly/></label><label>قيمة الائتمان<input value={money(Number(selectedParty?.credit_limit)||0)+" ج.م"} readOnly/></label></div>
  {selectedParty&&<><label>طريقة الائتمان<input value={selectedParty.credit_method==="full_settlement"?"السماح بعد سداد المديونية بالكامل":selectedParty.credit_method==="last_installment"?"السماح في آخر دفعة حسب مدة الائتمان":selectedParty.credit_method==="oldest_invoice_first"?"سداد الفاتورة القديمة وبقاء الجديدة":selectedParty.credit_method==="keep_last_n_invoices"?"السماح ببقاء عدد محدد من الفواتير":"—"} readOnly/></label><label>عدد الفواتير المسموح ببقائها<input value={String(selectedParty.credit_invoice_count||0)} readOnly/></label>{selectedParty.credit_notes&&<label>ملاحظات مسؤول الائتمان<input value={selectedParty.credit_notes} readOnly/></label>}</>}
 </div>
 <div className="invoice-side invoice-side-center">
  <div className="invoice-number">{docs.find(d=>d.id===expandedDocId)?.document_number||"مسلسل الفاتورة يُنشأ عند الحفظ"} <span>/</span> {docs.find(d=>d.id===expandedDocId)?.fiscal_year||new Date(date+"T00:00:00").getFullYear()}</div>
  <label>مصدر الفاتورة<select value={invoiceSource} onChange={e=>setInvoiceSource(e.target.value)}><option value="manual">يدوي</option><option value="order">من أمر بيع</option><option value="quotation">من عرض سعر</option><option value="app">من تطبيق سلسلة</option><option value="external_app">من تطبيق خارجي</option><option value="follow_up">من شاشة متابعة العملاء</option><option value="call_center">من شاشة كول سنتر</option></select></label>
  <div className={`invoice-status ${docs.find(d=>d.id===expandedDocId)?.status==="posted"?"posted":"draft"}`}>{docs.find(d=>d.id===expandedDocId)?.status==="posted"?"مرحلة":"غير مرحلة"}</div>
  <label>فترة التوصيل المفضلة<select value={deliveryPeriodId} disabled={!canCreate&&!canEditInvoiceDate} onChange={e=>setDeliveryPeriodId(e.target.value)}><option value="">اختر فترة التوصيل</option>{deliveryPeriods.map(p=><option key={p.id} value={p.id}>{p.period_name} ({p.starts_at}–{p.ends_at})</option>)}</select></label>
  <label>تاريخ التوصيل<input type="date" value={deliveryDate} min={date} disabled={!canCreate&&!canEditInvoiceDate} onChange={e=>setDeliveryDate(e.target.value)}/></label>
 </div>
 <div className="invoice-side invoice-side-left">
  <div><span>قيمة الأصناف</span><b>{money(subtotal)} ج.م</b></div><div><span>خصم الأصناف</span><b>{money(discountTotal)} ج.م</b></div><div><span>نسبة خصم الأصناف</span><b>{subtotal>0?money(discountTotal*100/subtotal)+"%":"0%"}</b></div>
  <label>نسبة خصم الفاتورة<input type="number" min="0" max={invoiceDiscountLimits.invoice} value={invoiceDiscountPercent} onChange={e=>{setInvoiceDiscountPercent(e.target.value);setInvoiceDiscount(String(round2(subtotal*(Number(e.target.value)||0)/100)));}}/></label>
  <label>قيمة خصم الفاتورة<input type="number" min="0" value={invoiceDiscount} onChange={e=>{setInvoiceDiscount(e.target.value);setInvoiceDiscountPercent(subtotal?String(round2(Number(e.target.value)*100/subtotal)):"0");}}/></label>
  <div><span>القيمة المضافة</span><b>{money(vatTotal)} ج.م</b></div><div><span>ضريبة الجدول</span><b>{money(tableTaxTotal)} ج.م</b></div><div><span>إجمالي الضرائب</span><b>{money(taxTotal)} ج.م</b></div><div><span>نسبة الضريبة</span><b>{subtotal?money(taxTotal/subtotal*100)+"%":"0%"}</b></div>
  <div><span>المدفوع مقدمًا</span><b>{money(Number(docs.find(d=>d.id===expandedDocId)?.paid_total)||0)} ج.م</b></div><label>مصاريف الفاتورة<input type="number" min="0" value={invoiceExpenses} onChange={e=>setInvoiceExpenses(e.target.value)}/></label>
  <div className="invoice-total"><span>قيمة الفاتورة</span><strong>{money(grandTotal)} ج.م</strong></div>
 </div>
</div>}
<div className="operation-form-grid">
   {!(kind==="sale"&&documentType==="invoice")&&<label><span>{kind==="sale"?"العميل":"المورد"}</span><select value={partyId} onChange={e=>{setPartyId(e.target.value);setSourceDocumentId("");}}><option value="">اختر {kind==="sale"?"عميلًا":"موردًا"}</option>{partyOptions.map(p=><option key={p.id} value={p.id}>{p.party_code} — {p.party_name}</option>)}</select></label>}
   <label><span>المخزن</span><select value={warehouseId} onChange={e=>setWarehouseId(e.target.value)}>{warehouses.map(w=><option key={w.id} value={w.id}>{w.warehouse_name} — {w.branchName}</option>)}</select></label>
   {requiresPurchaseOrder&&<label><span>أمر الشراء السابق (إلزامي)</span><select value={purchaseOrderId} onChange={e=>setPurchaseOrderId(e.target.value)}><option value="">اختر أمر شراء من نفس المورد</option>{availablePurchaseOrders.map(p=><option key={p.id} value={p.id}>{p.document_number} — {p.status==="draft"?"مسودة":p.status==="approved"?"معتمد":p.status}</option>)}</select></label>}
   {!(kind==="sale"&&documentType==="invoice")&&<><label><span>تاريخ المستند</span><input type="date" value={date} max={today()} onChange={e=>setDate(e.target.value)}/></label><label><span>رقم المستند</span><input value="يولّد تلقائيًا حسب سياسة التكويد" readOnly/></label></>}
  </div>
  {partyOptions.length===0&&<div className="operation-feedback warning">لا يوجد {kind==="sale"?"عملاء":"موردون"} مسجلون في قاعدة المنشأة حاليًا. أضف الطرف أولًا من شاشة {kind==="sale"?"العملاء":"الموردين"}.</div>}
  {warehouses.length===0&&<div className="operation-feedback warning">لا توجد مخازن نشطة ضمن نطاق صلاحيتك.</div>}
  <div className="operation-table-card"><div className="operation-table-head"><div><b><Package size={16}/> بنود المستند</b><small>{lines.length} بند · الوحدات والأسعار تُقرأ من بيانات الصنف</small></div><div className="treasury-row-actions">{!isReturn&&<button className="operation-add" onClick={()=>setItemPickerOpen(true)}>اختيار متعدد الأصناف F11</button>}<button className="operation-add" onClick={()=>setLines(old=>[...old,blankLine()])}><Plus size={16}/> {isReturn?"إضافة سطر مصدر":"إضافة صنف"}</button></div></div>
   <div className="operation-table-scroll"><table className="invoice-grid-totals"><tbody><tr><th colSpan={2}>الإجماليات</th><th>عدد الأصناف: {lines.filter(x=>x.itemId).length}</th><th>—</th><th>{money(lines.reduce((s,l)=>s+(Number(l.qty)||0),0))}</th><th>{money(lines.reduce((s,l)=>{const i=items.find(x=>x.id===l.itemId),u=units.find(x=>x.id===l.unitId);return s+(Number(i?.sale_price)||0)*(Number(u?.conversion_factor)||1)*(Number(l.qty)||0);},0))}</th><th>{money(lines.reduce((s,l)=>s+(Number(l.policyPrice??l.price)||0)*(Number(l.qty)||0),0))}</th><th>—</th><th>{money(lines.reduce((s,l)=>s+(Number(l.price)||0)*(Number(l.qty)||0),0))}</th><th>—</th><th>{money(taxTotal)}</th><th>—</th><th>{money(discountTotal)}</th><th>{money(lineTotals.reduce((s,l)=>s+l.total,0))}</th><th colSpan={2}>—</th></tr></tbody></table></div><div className="operation-table-scroll"><table className="sales-invoice-lines">
   <thead><tr><th>م</th><th>كود صنف</th><th>اسم صنف</th><th>الوحدة</th><th>الكمية</th><th>سعر الصنف</th><th>سعر سياسة</th><th>حد التسعير</th><th>سعر البيع</th><th>نسبة ضريبة</th><th>قيمة ضريبة</th><th>خصم %</th><th>قيمة خصم</th><th>إجمالي القيمة</th><th>رصيد المخزن</th><th></th></tr></thead>
   <tbody>{lines.map((l,i)=>{const item=items.find(x=>x.id===l.itemId),unitList=units.filter(u=>u.item_id===l.itemId),selectedUnit=units.find(u=>u.id===l.unitId),factor=Number(selectedUnit?.conversion_factor)||1,baseItemPrice=Number(item?.sale_price)||0,policyPrice=Number(l.policyPrice??baseItemPrice*factor),discountPercent=lineTotals[i].base>0?lineTotals[i].discount*100/lineTotals[i].base:0;return <tr key={l.id}>
    <td>{i+1}</td>
    <td>{item?.item_code||"—"}</td>
    <td>{isReturn?<select className="cell-input item-name" value={l.sourceLineId||""} onChange={e=>chooseSourceLine(l,e.target.value)}><option value="">اختر سطرًا أصليًا</option>{sourceLines.map(source=>{const sourceItem=items.find(x=>x.id===source.item_id);return <option key={source.id} value={source.id}>{sourceItem?.item_code||"—"} — {sourceItem?.item_name||"صنف"} · {source.quantity} {source.unit_code}</option>;})}</select>:<select className="cell-input item-name" value={l.itemId} onChange={e=>void chooseItem(l,e.target.value)}><option value="">اختر الصنف</option>{items.map(it=><option key={it.id} value={it.id}>{it.item_code} — {it.item_name}</option>)}</select>}</td>
    <td><select className="cell-input" value={l.unitId} onChange={e=>chooseUnit(l,e.target.value)} disabled={!item||isReturn}><option value="">الوحدة الأساسية</option>{unitList.map(u=><option key={u.id} value={u.id}>{u.unit_name||u.unit_code} × {u.conversion_factor}</option>)}</select></td>
    <td><input className="cell-input number-input" type="number" min="0.001" step="0.001" value={l.qty} onChange={e=>updateLine(l.id,{qty:e.target.value})} disabled={isReturn&&!l.sourceLineId}/></td>
    <td>{money(baseItemPrice*factor)}</td><td>{money(policyPrice)}</td><td>{money(l.pricingLimit||item?.discount_limit||0)}</td>
    <td><input className="cell-input number-input" type="number" min={Math.max(0,policyPrice-(Number(l.pricingLimit)||Number(item?.discount_limit)||0))} step="0.01" value={l.price} disabled={isReturn||(!canCreate&&!canEditInvoiceDate)} onChange={e=>updateLine(l.id,{price:e.target.value})}/></td>
    <td>{money(Number(item?.tax_rate)||0)}%</td><td>{money(lineTotals[i].tax)}</td>
    <td><span>{money(discountPercent)}%</span></td>
    <td><span>{money(lineTotals[i].discount)}</span></td>
    <td className="operation-amount">{money(lineTotals[i].total)} ج.م</td><td>{item?money(available(item.id))+" "+item.base_unit:"—"}</td>
    <td><button className="remove-line" title="حذف البند" onClick={()=>setLines(old=>old.filter(x=>x.id!==l.id))}><Trash2 size={14}/></button></td>
   </tr>})}</tbody>
   <tfoot><tr><th colSpan={4}>الإجماليات · {lines.filter(x=>x.itemId).length} صنف</th><th>{money(lines.reduce((s,l)=>s+(Number(l.qty)||0),0))}</th><th>{money(lineTotals.reduce((s,l)=>s+l.base,0))}</th><th>{money(lines.reduce((s,l)=>s+(Number(l.policyPrice)||0)*(Number(l.qty)||0),0))}</th><th colSpan={2}>—</th><th>{money(lines.reduce((s,l)=>s+(Number(items.find(x=>x.id===l.itemId)?.tax_rate)||0),0))}%</th><th>{money(taxTotal)}</th><th>—</th><th>{money(discountTotal)}</th><th>{money(lineTotals.reduce((s,l)=>s+l.total,0))}</th><th colSpan={2}>—</th></tr></tfoot>
  </table></div>
  </div>
  <div className="operation-bottom"><div className="operation-notes"><label>ملاحظات المستند<textarea value={notes} onChange={e=>setNotes(e.target.value)} rows={3} placeholder="ملاحظات التشغيل أو رقم فاتورة المورد..."/></label><div className="operation-feedback">الوحدة الأساسية: الكمية المخزنية تُحوّل تلقائيًا حسب معامل الوحدة. {kind==="sale"?"البيع لا يتجاوز المتاح بعد الحجوزات.":"الاستلام يضيف الكميات عند الترحيل فقط."}</div></div><div className="operation-totals"><div><span>الإجمالي قبل الخصم</span><b>{money(subtotal)} ج.م</b></div><div><span>الخصم</span><b>{money(discountTotal)} ج.م</b></div><div><span>الضريبة</span><b>{money(taxTotal)} ج.م</b></div><div className="grand-total"><span>صافي المستند</span><strong>{money(grandTotal)} <small>ج.م</small></strong></div></div></div>
  <div className="operation-actions"><button className="operation-save" onClick={()=>void saveDraft()} disabled={saving||loading||!canCreate||!selectedParty||!selectedWarehouse}><Save size={16}/> {saving?"جارٍ التنفيذ...":"حفظ مسودة فعلية"}</button><button className="operation-reset" onClick={()=>{setLines([blankLine()]);setNotes("");setDate(today());}}><RotateCcw size={15}/> تفريغ النموذج</button></div></>}
  
{kind==="sale"&&documentType==="invoice"&&<><label className="invoice-tax-toggle"><input type="checkbox" checked={isTaxInvoice} onChange={e=>setIsTaxInvoice(e.target.checked)}/> فاتورة ضريبية</label>
<div className="invoice-source-actions">
 <button className={campaignCounts.customer_magazine>0?"has-data":""} onClick={()=>void openCampaignPicker("customer_magazine")}>عروض عملاء <b>{campaignCounts.customer_magazine}</b></button>
 <button className={campaignCounts.promotion>0?"has-data":""} onClick={()=>void openCampaignPicker("promotion")}>عروض ترويج خارجية <b>{campaignCounts.promotion}</b></button>
 <button className={campaignCounts.slow_moving>0?"has-data":""} onClick={()=>void openCampaignPicker("slow_moving")}>عروض رواكد داخلية <b>{campaignCounts.slow_moving}</b></button>
 <button className={stockTodayCount>0?"has-data":""} onClick={()=>void openIncomingStock()}>وارد مخزون اليوم <b>{stockTodayCount}</b></button>
 <button className={shortageCount>0?"has-data":""} onClick={()=>void openShortageArchive()}>أرشيف نواقص العملاء <b>{shortageCount}</b></button>
</div></>}
{openCampaign&&<div className="invoice-picker-backdrop" onClick={()=>setOpenCampaign("")}><div className="invoice-picker-modal" role="dialog" aria-modal="true" onClick={e=>e.stopPropagation()}><h3>{openCampaign==="shortages"?"أرشيف نواقص العملاء":openCampaign==="stock_today"?"وارد مخزون اليوم":"العروض المتاحة"}</h3>{openCampaign==="shortages"?shortageItems.map(row=>{const item=items.find(x=>x.id===row.item_id);return <div className="invoice-picker-row" key={row.id}><span>{item?.item_code} — {item?.item_name||"صنف"} · {row.source_document_number||""}</span><b>متبقي {money(Number(row.requested_quantity)-Number(row.fulfilled_quantity))}</b><button onClick={()=>addShortageItem(row)}>إضافة</button></div>}):campaignRows.length?campaignRows.map(row=>{const item=items.find(x=>x.id===row.item_id);return <div className="invoice-picker-row" key={row.id}><span>{item?.item_code} — {item?.item_name||"صنف"}</span><b>{money(Number(row.offer_price)||0)} ج.م</b><button onClick={()=>{if(item){const unit=units.find(x=>x.item_id===item.id&&x.is_base_unit)||units.find(x=>x.item_id===item.id);setLines(old=>[...old,{...blankLine(),itemId:item.id,unitId:unit?.id||"",price:String(Number(row.offer_price)||item.sale_price),policyPrice:Number(row.offer_price)||item.sale_price,pricingLimit:Number(item.discount_limit)||0}]);}setOpenCampaign("");}}>إضافة</button></div>}):<p>لا توجد بيانات متاحة حاليًا.</p>}<button onClick={()=>setOpenCampaign("")}>إغلاق</button></div></div>}
{itemPickerOpen&&<div className="invoice-picker-backdrop" onClick={()=>setItemPickerOpen(false)}><div className="invoice-picker-modal invoice-item-picker" role="dialog" aria-modal="true" onClick={e=>e.stopPropagation()}><h3>اختيار متعدد الأصناف — F11</h3><input autoFocus placeholder="بحث بكود أو اسم الصنف" value={itemPickerQuery} onChange={e=>setItemPickerQuery(e.target.value)}/><div className="invoice-picker-list">{items.filter(i=>(i.item_code+" "+i.item_name).toLowerCase().includes(itemPickerQuery.toLowerCase())).map(item=>{const selected=itemPickerSelected[item.id],opts=units.filter(u=>u.item_id===item.id);return <div className="invoice-picker-row" key={item.id}><label><input type="checkbox" checked={Boolean(selected)} onChange={e=>setItemPickerSelected(old=>{const next={...old};if(e.target.checked){const unitId=opts.find(u=>u.is_base_unit)?.id||opts[0]?.id||"";next[item.id]={qty:"1",unitId};void loadPickerPolicyPrice(item.id,unitId,"1");}else{delete next[item.id];setPickerPolicyPrices(old=>{const p={...old};delete p[item.id];return p;});}return next;})}/>{item.item_code} — {item.item_name}</label><small>سعر الصنف {money(item.sale_price)} · سعر سياسة العميل {pickerPolicyPrices[item.id]!==undefined?money(pickerPolicyPrices[item.id]):"—"} · رصيد المخزن {money(available(item.id))} · إجمالي أرصدة المخازن {money(availableAll(item.id))}</small></div>})}</div><div className="invoice-picker-selected-grid"><h4>الأصناف المحددة ({Object.keys(itemPickerSelected).length})</h4><div className="operation-table-scroll"><table><thead><tr><th>الصنف</th><th>الوحدة</th><th>الكمية</th><th>سعر السياسة</th></tr></thead><tbody>{items.filter(item=>itemPickerSelected[item.id]).map(item=>{const selected=itemPickerSelected[item.id],opts=units.filter(u=>u.item_id===item.id);return <tr key={item.id}><td>{item.item_code} — {item.item_name}</td><td><select value={selected.unitId} onChange={e=>{setItemPickerSelected(old=>({...old,[item.id]:{...old[item.id],unitId:e.target.value}}));void loadPickerPolicyPrice(item.id,e.target.value,selected.qty);}}>{opts.map(u=><option key={u.id} value={u.id}>{u.unit_name||u.unit_code}</option>)}</select></td><td><input type="number" min="0.001" value={selected.qty} onChange={e=>{setItemPickerSelected(old=>({...old,[item.id]:{...old[item.id],qty:e.target.value}}));void loadPickerPolicyPrice(item.id,selected.unitId,e.target.value);}}/></td><td>{pickerPolicyPrices[item.id]!==undefined?money(pickerPolicyPrices[item.id]):"—"}</td></tr>})}</tbody></table></div></div><div className="invoice-picker-actions"><button onClick={()=>setItemPickerOpen(false)}>إلغاء</button><button onClick={()=>{const chosen=items.filter(i=>itemPickerSelected[i.id]);const added=chosen.map(item=>({...blankLine(),itemId:item.id,unitId:itemPickerSelected[item.id].unitId,qty:itemPickerSelected[item.id].qty,price:String(item.sale_price)}));setLines(old=>[...old,...added]);added.forEach(line=>{void chooseItem(line,line.itemId);});setItemPickerSelected({});setPickerPolicyPrices({});setItemPickerOpen(false);setItemPickerQuery("");}}>موافق وتنزيل الأصناف</button></div></div></div>}
{message&&<div className="operation-feedback">{message}</div>}
  <div className="operation-history"><div className="operation-table-head"><div><b><FileText size={16}/> سجل المستندات</b><small>عرض {docPageSize} مستندًا في الصفحة من قاعدة زد · الترحيل المخزني منفصل عن المحاسبي</small></div><div className="treasury-row-actions"><input value={query} onChange={e=>{setDocPage(0);setQuery(e.target.value);}} placeholder="بحث في المستندات"/><button className="operation-add" onClick={()=>void loadData()} disabled={loading}><RefreshCw size={14}/> تحديث</button></div></div>
   {loading?<div className="operation-empty">جارٍ تحميل السجلات...</div>:filteredDocs.length?<div className="table-wrap"><table><thead><tr className="column-filter-row">{["رقم المستند","الطرف","المخزن","التاريخ","الصافي","الحالة"].map((label,i)=><th key={label}><input aria-label={"بحث "+label} placeholder={"بحث "+label} value={docColumnFilters[String(i)]||""} onChange={e=>{setDocPage(0);setDocColumnFilters(v=>({...v,[String(i)]:e.target.value}));}}/></th>)}<th aria-hidden="true">—</th></tr><tr><th>رقم المستند</th><th>الطرف</th><th>المخزن</th><th>التاريخ</th><th>الصافي</th><th>الحالة</th><th>إجراء</th></tr></thead><tbody>{filteredDocs.map(d=><Fragment key={d.id}><tr><td><b>{d.document_number}</b></td><td>{partyOptions.find(p=>p.id===(kind==="sale"?d.customer_id:d.supplier_id))?.party_name||"—"}</td><td>{warehouses.find(w=>w.id===d.warehouse_id)?.warehouse_name||"—"}</td><td>{d.document_date}</td><td className="operation-amount">{money(Number(d.grand_total))} ج.م</td><td><span className={d.status==="posted"?"treasury-status posted":d.status==="cancelled"?"treasury-status":"treasury-status draft"}>{statusLabel(d)}</span></td><td><div className="treasury-row-actions"><button className="operation-add" onClick={()=>void toggleDetails(d)}><Eye size={14}/> تفاصيل البنود</button>{d.status==="draft"?<>{isQuotation?<button className="operation-add" onClick={()=>void approveQuotation(d)} disabled={saving}><CheckCircle2 size={14}/> اعتماد عرض السعر</button>:<button className="operation-add" onClick={()=>void postDocument(d)} disabled={saving}><CheckCircle2 size={14}/> ترحيل المخزون والمحاسبة</button>}<button className="remove-line" title="إلغاء المسودة" onClick={()=>void cancelDraft(d)} disabled={saving}><Trash2 size={14}/></button></>:d.status==="posted"&&!journalIds[d.id]?<button className="operation-add" onClick={()=>void retryAccounting(d)} disabled={saving}>إعادة محاولة المحاسبة</button>:journalIds[d.id]?<small className="treasury-ref">قيد: {journalIds[d.id].slice(0,8)}</small>:<span>—</span>}</div></td></tr>{expandedDocId===d.id&&<tr className="document-detail-row"><td colSpan={7}><div className="operation-table-card"><div className="operation-table-head"><b>تفاصيل {d.document_number}</b><small>{detailRows[d.id]?.length||0} بند</small></div>{detailLoadingId===d.id?<div className="operation-empty">جارٍ تحميل البنود...</div>:detailErrors[d.id]?<div className="operation-feedback warning">{detailErrors[d.id]}</div>:detailRows[d.id]?.length?<div className="operation-table-scroll"><table><thead><tr><th>كود الصنف</th><th>الصنف</th><th>الكمية</th><th>الوحدة</th><th>معامل التحويل</th><th>الكمية الأساسية</th><th>سعر الوحدة</th><th>الخصم</th><th>القيمة المضافة</th><th>ضريبة الجدول</th><th>إجمالي الضرائب</th><th>الإجمالي</th><th>التشغيلة</th><th>الصلاحية</th></tr></thead><tbody>{detailRows[d.id].map(line=><tr key={line.id}><td>{line.item_code||"—"}</td><td>{line.item_name||"صنف غير متاح"}</td><td>{money(Number(line.quantity))}</td><td>{line.unit_code||line.base_unit||"—"}</td><td>{money(Number(line.conversion_factor)||1)}</td><td>{money(Number(line.base_quantity)||Number(line.quantity)*(Number(line.conversion_factor)||1))} {line.base_unit||""}</td><td>{money(Number(line.unit_price))} ج.م</td><td>{money(Number(line.discount_amount))} ج.م</td><td>{money(Number(line.vat_amount))} ج.م</td><td>{money(Number(line.table_tax_amount))} ج.م</td><td>{money(Number(line.tax_amount))} ج.م</td><td className="operation-amount">{money(Number(line.line_total))} ج.م</td><td>{line.batch_number||"—"}</td><td>{line.expiry_date||"—"}</td></tr>)}</tbody></table></div>:<div className="operation-empty">لا توجد بنود مسجلة لهذا المستند.</div>}</div></td></tr>}</Fragment>)}</tbody></table></div>:<div className="operation-empty">لا توجد مستندات محفوظة في قاعدة المنشأة حتى الآن.</div>}
  </div>
  <div className="operation-actions document-pagination"><label>عدد الصفوف <select aria-label="عدد الصفوف في الصفحة" value={docPageSize} onChange={e=>{setDocPageSize(Number(e.target.value));setDocPage(0);}}><option value={25}>25</option><option value={50}>50</option><option value={100}>100</option></select></label><span>عرض {docTotal?Math.min(docPage*docPageSize+1,docTotal):0}–{Math.min((docPage+1)*docPageSize,docTotal)} من {docTotal} مستند</span><div className="treasury-row-actions"><button className="operation-add" onClick={()=>setDocPage(page=>Math.max(0,page-1))} disabled={docPage===0||loading}>السابق</button><span>صفحة {docPage+1} من {Math.max(1,Math.ceil(docTotal/docPageSize))}</span><button className="operation-add" onClick={()=>setDocPage(page=>Math.min(Math.ceil(docTotal/docPageSize)-1,page+1))} disabled={(docPage+1)*docPageSize>=docTotal||loading||docTotal===0}>التالي</button></div></div>
  <div className="operation-disclaimer">{isQuotation?"عروض الأسعار لا تُرحّل مخزنيًا أو محاسبيًا. بعد اعتماد العرض يمكن إنشاء أمر بيع مرتبط به؛ الفاتورة وإذن التسليم لكل منهما مستند مستقل.":documentType==="invoice"?(kind==="sale"?"الفاتورة تنشئ مستند مبيعات مستقلًا؛ عند الترحيل تتحرك الكميات ويُنشأ القيد المحاسبي مرة واحدة.":"الفاتورة تنشئ مستند مشتريات مستقلًا؛ عند الترحيل تضاف الكميات ويُنشأ القيد المحاسبي مرة واحدة."):kind==="sale"?"هذه المرحلة تنشئ إذن تسليم مبيعات مرتبطًا بحركة المخزون والقيد الآلي؛ إصدار فاتورة ضريبية نهائية وأمر البيع ما زالت مراحل مستقلة.":"هذه المرحلة تنشئ إذن استلام مشتريات يضيف المخزون ويرحّل أثره المحاسبي وفق خريطة الحسابات؛ ربط أمر التوريد وأمر الشراء والفاتورة الموردية يُستكمل ضمن دورة المستندات."} التحصيل والسداد النقدي يُسجلان بسندات الخزينة المرتبطة.</div>
 </section>;
}
