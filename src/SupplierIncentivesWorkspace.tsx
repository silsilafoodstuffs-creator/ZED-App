import { useCallback, useEffect, useMemo, useState, type FormEvent, type CSSProperties } from "react";
import { Award, BadgeCheck, Calculator, CheckCircle2, CircleDollarSign, FilePlus2, Plus, RefreshCw, ShieldCheck, Wallet } from "lucide-react";
import { supabase } from "./supabase";

type Party = { id: string; party_name: string };
type Program = { id: string; program_code: string; program_name: string; starts_on: string; ends_on: string; period_kind: string; reward_timing: string; calculation_method: string; tier_basis: string; default_rate: number; status: string; tax_treatment: string };
type Tier = { id:string; program_id:string; minimum_value:number; maximum_value:number|null; reward_rate:number; tier_label:string|null };
type Accrual = { id: string; program_id: string; supplier_id: string; source_kind: string; source_reference: string | null; period_start: string; period_end: string; eligible_base: number; eligible_quantity: number; applied_rate: number; accrued_amount: number; settled_amount: number; status: string; notes: string | null };
type PurchaseDoc = { id: string; document_number: string; supplier_id: string; document_date: string; document_type: string };
type BonusItem = { id: string; item_code: string; item_name: string };
type Account = { id:string; account_code:string; account_name:string; account_type:string; normal_balance:string };
type Warehouse = { id:string; warehouse_code:string; warehouse_name:string; branch_id:string|null };
type BonusReceiptLink = { bonus_line_id:string; inventory_movement_id:string; warehouse_id:string; receipt_date:string; received_quantity:number };
type CashboxOption = { id:string; cashbox_code:string; cashbox_name:string; is_bank_account:boolean };
type CashSettlementLink = { accrual_id:string; cash_voucher_id:string; cash_movement_id:string; amount:number; withholding_amount:number; withholding_certificate_number:string|null; withholding_certificate_date:string|null; withholding_journal_entry_id:string|null; status:string };
type IncentiveJournalLink = { adjustment_document_id:string; journal_entry_id:string };
type IncentiveReportRow = { supplier_id:string; supplier_name:string; program_id:string; program_name:string; period_start:string; period_end:string; eligible_purchase_value:number; eligible_quantity:number; accrued_amount:number; settled_amount:number; outstanding_amount:number; purchase_documents_count:number };

const hashSettlementRequest = async (request: Record<string,unknown>): Promise<string> => {
  if (typeof crypto === "undefined" || !crypto.subtle) throw new Error("Secure hashing unavailable");
  const bytes = new TextEncoder().encode(JSON.stringify(request));
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2,"0")).join("");
};

const money = (value: unknown) => new Intl.NumberFormat("ar-EG", { style: "currency", currency: "EGP", maximumFractionDigits: 2 }).format(Number(value || 0));
const statusName: Record<string,string> = { draft: "مسودة", active: "نشط", suspended: "موقوف", closed: "مغلق", estimated: "تقديري", confirmed: "مؤكد", partially_settled: "مسدد جزئيًا", settled: "تمت التسوية", reversed: "معكوس", approved: "معتمد", posted: "مرحّل", cancelled: "ملغي", pending: "معلق", received: "تم الاستلام", issued: "تم الصرف" };
const today = () => new Date().toISOString().slice(0,10);

export default function SupplierIncentivesWorkspace() {
  const companyId = typeof window !== "undefined" ? sessionStorage.getItem("zed-company-id") || "" : "";
  const userId = typeof window !== "undefined" ? sessionStorage.getItem("zed-user-id") || "" : "";
  const role = typeof window !== "undefined" ? sessionStorage.getItem("zed-member-role") || "" : "";
  const canApprovePrograms = ["owner","admin"].includes(role);
  const canApproveFinancial = ["owner","admin","accountant"].includes(role);
  const [tab,setTab] = useState<"programs"|"accruals"|"settlements"|"bonuses"|"notices"|"report">("programs");
  const [programs,setPrograms] = useState<Program[]>([]);
  const [tiers,setTiers] = useState<Tier[]>([]);
  const [tierForm,setTierForm] = useState({program_id:"",minimum_value:"0",maximum_value:"",reward_rate:"",tier_label:""});
  const [accruals,setAccruals] = useState<Accrual[]>([]);
  const [suppliers,setSuppliers] = useState<Party[]>([]);
  const [purchaseDocs,setPurchaseDocs] = useState<PurchaseDoc[]>([]);
  const [items,setItems] = useState<BonusItem[]>([]);
  const [bonuses,setBonuses] = useState<any[]>([]);
  const [warehouses,setWarehouses] = useState<Warehouse[]>([]);
  const [bonusReceiptLinks,setBonusReceiptLinks] = useState<BonusReceiptLink[]>([]);
  const [cashboxes,setCashboxes] = useState<CashboxOption[]>([]);
  const [cashSettlementLinks,setCashSettlementLinks] = useState<CashSettlementLink[]>([]);
  const [settlementCashboxId,setSettlementCashboxId] = useState("");
  const settlementKeyStorageKey = `zed:supplier-incentive:settlement-keys:${companyId}:${userId}`;
  const [settlementIdempotencyKeys,setSettlementIdempotencyKeys] = useState<Record<string,{fingerprint:string;key:string}>>(() => {
    if (typeof window === "undefined") return {};
    try {
      const stored = window.sessionStorage.getItem(settlementKeyStorageKey);
      return stored ? JSON.parse(stored) as Record<string,{fingerprint:string;key:string}> : {};
    } catch {
      return {};
    }
  });
  const [bonusReceiptForm,setBonusReceiptForm] = useState({warehouse_id:"",receipt_date:today(),batch_number:"",expiry_date:"",notes:""});
  const [adjustments,setAdjustments] = useState<any[]>([]);
  const [accounts,setAccounts] = useState<Account[]>([]);
  const [journalLinks,setJournalLinks] = useState<IncentiveJournalLink[]>([]);
  const [noticeRebateAccountId,setNoticeRebateAccountId] = useState("");
  const [reportRows,setReportRows] = useState<IncentiveReportRow[]>([]);
  const [reportFrom,setReportFrom] = useState(today().slice(0,7)+"-01");
  const [reportTo,setReportTo] = useState(today());
  const [loading,setLoading] = useState(true);
  const [saving,setSaving] = useState(false);
  const [error,setError] = useState("");
  const [message,setMessage] = useState("");
  const [programForm,setProgramForm] = useState({program_code:"",program_name:"",supplier_id:"",starts_on:today(),ends_on:today(),period_kind:"monthly",reward_timing:"deferred",calculation_method:"percent_of_net",tier_basis:"net_value",default_rate:"1",tax_treatment:"unconfigured"});
  const [accrualDocId,setAccrualDocId] = useState("");
  const [settlementAmounts,setSettlementAmounts] = useState<Record<string,string>>({});
  const [settlementWithholdingAmounts,setSettlementWithholdingAmounts] = useState<Record<string,string>>({});
  const [settlementCertificateNumbers,setSettlementCertificateNumbers] = useState<Record<string,string>>({});
  const [settlementCertificateDates,setSettlementCertificateDates] = useState<Record<string,string>>({});
  const [settlementWithholdingAccounts,setSettlementWithholdingAccounts] = useState<Record<string,string>>({});
  const [settlementDocIds,setSettlementDocIds] = useState<Record<string,string>>({});
  const [opening,setOpening] = useState({program_id:"",supplier_id:"",amount:"",period_start:"2025-01-01",period_end:"2025-12-31",notes:""});
  const [bonusForm,setBonusForm] = useState({purchase_document_id:"",supplier_id:"",item_id:"",bonus_quantity:"1",estimated_unit_cost:"0",reward_timing:"immediate",notes:""});
  const [noticeForm,setNoticeForm] = useState({supplier_id:"",document_number:"",document_kind:"incentive_notice",description:"إشعار حافز مورد",amount:"0",tax_amount:"0",withholding_tax_amount:"0"});

  const load = useCallback(async () => {
    if (!supabase || !companyId) { setError("تعذر تحديد المنشأة أو الاتصال بقاعدة البيانات."); setLoading(false); return; }
    setLoading(true); setError("");
    const [p,a,s,d,i,b,n,t,ac,jl,w,br,cb,cs] = await Promise.all([
      supabase.from("erp_supplier_incentive_programs").select("*").eq("company_id",companyId).order("created_at",{ascending:false}),
      supabase.from("erp_supplier_incentive_accruals").select("*").eq("company_id",companyId).order("created_at",{ascending:false}).limit(500),
      supabase.from("erp_parties").select("id,party_name").eq("company_id",companyId).eq("can_be_supplier",true).eq("is_active",true).order("party_name").limit(3000),
      supabase.from("erp_purchase_documents").select("id,document_number,supplier_id,document_date,document_type").eq("company_id",companyId).eq("status","posted").in("document_type",["receipt","invoice"]).order("document_date",{ascending:false}).limit(500),
      supabase.from("erp_items").select("id,item_code,item_name").eq("company_id",companyId).eq("is_active",true).order("item_code").limit(3000),
      supabase.from("erp_purchase_bonus_lines").select("*").eq("company_id",companyId).order("created_at",{ascending:false}).limit(500),
      supabase.from("erp_supplier_adjustment_documents").select("*").eq("company_id",companyId).order("document_date",{ascending:false}).limit(500),
      supabase.from("erp_supplier_incentive_tiers").select("*").eq("company_id",companyId).order("minimum_value",{ascending:true}),
      supabase.from("erp_accounts").select("id,account_code,account_name,account_type,normal_balance").eq("company_id",companyId).eq("is_active",true).eq("is_postable",true).order("account_code").limit(2000),
      supabase.from("erp_supplier_incentive_journal_links").select("adjustment_document_id,journal_entry_id").eq("company_id",companyId),
      supabase.from("erp_warehouses").select("id,warehouse_code,warehouse_name,branch_id").eq("company_id",companyId).eq("is_active",true).order("warehouse_name").limit(1000),
      supabase.from("erp_supplier_bonus_receipt_links").select("bonus_line_id,inventory_movement_id,warehouse_id,receipt_date,received_quantity").eq("company_id",companyId),
      supabase.from("erp_cashboxes").select("id,cashbox_code,cashbox_name,is_bank_account").eq("company_id",companyId).eq("is_active",true).order("cashbox_name").limit(500),
      supabase.from("erp_supplier_incentive_cash_settlements").select("accrual_id,cash_voucher_id,cash_movement_id,amount,withholding_amount,withholding_certificate_number,withholding_certificate_date,withholding_journal_entry_id,status").eq("company_id",companyId).order("created_at",{ascending:false})
    ]);
    const failed = [p,a,s,d,i,b,n,t,ac,jl,w,br,cb,cs].find(x=>x.error);
    if (failed?.error) setError(failed.error.message);
    setPrograms((p.data||[]) as Program[]); setTiers((t.data||[]) as Tier[]); setAccruals((a.data||[]) as Accrual[]); setSuppliers((s.data||[]) as Party[]);
    setPurchaseDocs((d.data||[]) as PurchaseDoc[]); setItems((i.data||[]) as BonusItem[]); setBonuses(b.data||[]); setAdjustments(n.data||[]); setAccounts((ac.data||[]) as Account[]); setJournalLinks((jl.data||[]) as IncentiveJournalLink[]); setWarehouses((w.data||[]) as Warehouse[]); setBonusReceiptLinks((br.data||[]) as BonusReceiptLink[]); if (w.data?.length) setBonusReceiptForm(v=>({...v,warehouse_id:v.warehouse_id||w.data[0].id})); setCashboxes((cb.data||[]) as CashboxOption[]); setCashSettlementLinks((cs.data||[]) as CashSettlementLink[]); if (cb.data?.length) setSettlementCashboxId(v=>v||cb.data[0].id);
    setLoading(false);
  },[companyId]);

  useEffect(()=>{ void load(); },[load]);
  useEffect(()=>{
    if (typeof window === "undefined") return;
    try {
      if (Object.keys(settlementIdempotencyKeys).length) {
        window.sessionStorage.setItem(settlementKeyStorageKey, JSON.stringify(settlementIdempotencyKeys));
      } else {
        window.sessionStorage.removeItem(settlementKeyStorageKey);
      }
    } catch {
      // Keep the in-memory retry key if browser storage is unavailable or full.
    }
  },[settlementIdempotencyKeys,settlementKeyStorageKey]);
  const supplierName = useMemo(()=>new Map(suppliers.map(x=>[x.id,x.party_name])),[suppliers]);
  const programName = useMemo(()=>new Map(programs.map(x=>[x.id,x.program_name])),[programs]);

  const createProgram = async (event:FormEvent) => {
    event.preventDefault(); if (!supabase) return;
    setSaving(true); setError(""); setMessage("");
    const payload = {company_id:companyId,program_code:programForm.program_code.trim(),program_name:programForm.program_name.trim(),starts_on:programForm.starts_on,ends_on:programForm.ends_on,period_kind:programForm.period_kind,reward_timing:programForm.reward_timing,calculation_method:programForm.calculation_method,tier_basis:programForm.tier_basis,default_rate:Number(programForm.default_rate),tax_treatment:programForm.tax_treatment,status:"draft",created_by:userId||null};
    const {data,error:saveError}=await supabase.from("erp_supplier_incentive_programs").insert(payload).select("id").single();
    if (saveError) {setError(saveError.message);setSaving(false);return;}
    if (programForm.supplier_id) {
      const {error:scopeError}=await supabase.from("erp_supplier_incentive_scopes").insert({company_id:companyId,program_id:data.id,supplier_id:programForm.supplier_id});
      if (scopeError) {setError("تم إنشاء البرنامج، لكن تعذر حفظ نطاق المورد: "+scopeError.message);setSaving(false);await load();return;}
    }
    setMessage("تم إنشاء برنامج الحوافز كمسودة. يلزم اعتماده قبل بدء الاحتساب."); setProgramForm(v=>({...v,program_code:"",program_name:""})); setSaving(false); await load();
  };

  const createTier = async (event:FormEvent) => {
    event.preventDefault(); if(!supabase)return; setSaving(true);setError("");setMessage("");
    const {error:e}=await supabase.from("erp_supplier_incentive_tiers").insert({company_id:companyId,program_id:tierForm.program_id,minimum_value:Number(tierForm.minimum_value),maximum_value:tierForm.maximum_value?Number(tierForm.maximum_value):null,reward_rate:Number(tierForm.reward_rate),tier_label:tierForm.tier_label.trim()||null});
    if(e)setError(e.message);else {setMessage("تمت إضافة شريحة احتساب.");setTierForm(v=>({...v,minimum_value:"0",maximum_value:"",reward_rate:"",tier_label:""}));} setSaving(false);await load();
  };
  const approveProgram = async (id:string) => {
    if (!supabase) return; setSaving(true); setError(""); const {error:e}=await supabase.rpc("erp_supplier_incentive_approve_program",{p_program_id:id});
    if(e) setError(e.message); else setMessage("تم اعتماد برنامج الحوافز وتفعيله."); setSaving(false); await load();
  };
  const runAccrual = async () => {
    if (!supabase||!accrualDocId) return; setSaving(true); setError(""); setMessage("");
    const {data,error:e}=await supabase.rpc("erp_supplier_incentive_accrue_purchase",{p_document_id:accrualDocId});
    if(e) setError(e.message); else setMessage("تم إنشاء "+Number(data||0)+" استحقاق جديد. المستندات المكررة تم تجاهلها تلقائيًا.");
    setSaving(false); await load();
  };
  const confirmAccrual = async (id:string) => {
    if(!supabase)return; setSaving(true); setError(""); const {error:e}=await supabase.rpc("erp_supplier_incentive_confirm_accrual",{p_accrual_id:id});
    if(e)setError(e.message);else setMessage("تم تأكيد الاستحقاق."); setSaving(false); await load();
  };
  const settleAccrual = async (row:Accrual) => {
    if(!supabase)return;
    const amount=Number(settlementAmounts[row.id]||0);
    if(!settlementDocIds[row.id]){setError("اختر مستند تسوية معتمدًا أولًا. للتحصيل النقدي استخدم «إنشاء سند قبض» حتى يرتبط السداد بحركة الخزينة.");return;}
    if(!amount||amount<=0){setError("أدخل قيمة تسوية صحيحة.");return;}
    setSaving(true);setError("");setMessage("");
    const {error:e}=await supabase.rpc("erp_supplier_incentive_allocate_settlement",{p_accrual_id:row.id,p_amount:amount,p_idempotency_key:"zed-settlement-"+crypto.randomUUID(),p_adjustment_document_id:settlementDocIds[row.id]});
    if(e)setError(e.message);else setMessage("تم تخصيص الاستحقاق على مستند التسوية المعتمد.");setSaving(false);await load();
  };
  const addOpening = async (event:FormEvent) => {
    event.preventDefault(); if(!supabase)return; setSaving(true);setError("");setMessage("");
    const {error:e}=await supabase.rpc("erp_supplier_incentive_add_opening_balance",{p_program_id:opening.program_id,p_supplier_id:opening.supplier_id,p_amount:Number(opening.amount),p_period_start:opening.period_start,p_period_end:opening.period_end,p_idempotency_key:"opening:"+opening.program_id+":"+opening.supplier_id+":"+opening.period_start+":"+opening.period_end,p_notes:opening.notes||null});
    if(e)setError(e.message);else setMessage("تم تسجيل الرصيد الافتتاحي كاستحقاق مؤكد مستقل عن مشتريات الفترة الحالية.");setSaving(false);await load();
  };
  const addBonus = async (event:FormEvent) => {
    event.preventDefault(); if(!supabase)return; setSaving(true);setError("");setMessage("");
    const doc=purchaseDocs.find(x=>x.id===bonusForm.purchase_document_id);
    if(!doc){setError("اختر مستند مشتريات مرحّلًا.");setSaving(false);return;}
    const {error:e}=await supabase.from("erp_purchase_bonus_lines").insert({company_id:companyId,purchase_document_id:doc.id,supplier_id:doc.supplier_id,item_id:bonusForm.item_id,bonus_quantity:Number(bonusForm.bonus_quantity),estimated_unit_cost:Number(bonusForm.estimated_unit_cost),reward_timing:bonusForm.reward_timing,idempotency_key:"zed-bonus-"+crypto.randomUUID(),notes:bonusForm.notes||null,created_by:userId||null});
    if(e)setError(e.message);else setMessage("تم تسجيل البونص في سجل مستقل. لم تُنشأ حركة مخزنية تلقائية ولم يُعدّل مستند الشراء الأصلي.");setSaving(false);await load();
  };
  const createNotice = async (event:FormEvent) => {
    event.preventDefault(); if(!supabase)return; setSaving(true);setError("");setMessage("");
    const amount=Number(noticeForm.amount),tax=Number(noticeForm.tax_amount),withholding=Number(noticeForm.withholding_tax_amount);
    if(amount<0||tax<0||withholding<0||amount+tax<withholding){setError("راجع المبالغ؛ لا يمكن أن يصبح صافي الإشعار سالبًا.");setSaving(false);return;}
    const {error:e}=await supabase.rpc("erp_supplier_incentive_create_adjustment_document",{
      p_company_id:companyId,p_supplier_id:noticeForm.supplier_id,p_document_number:noticeForm.document_number.trim(),
      p_document_kind:noticeForm.document_kind,p_document_date:today(),p_subtotal:amount,p_tax_amount:tax,
      p_withholding_tax_amount:withholding,p_description:noticeForm.description.trim()
    });
    if(e)setError(e.message);
    else setMessage("تم إنشاء مستند المورد وبنوده في معاملة واحدة كمسودة. الضرائب والاستقطاعات مدخلة يدويًا دون افتراض نسبة قانونية.");
    setSaving(false);await load();
  };
  const approveBonus = async (id:string) => {
    if(!supabase)return;setSaving(true);setError("");const {error:e}=await supabase.rpc("erp_supplier_incentive_approve_bonus_line",{p_bonus_line_id:id});
    if(e)setError(e.message);else setMessage("تم اعتماد سجل البونص. لم تُنشأ حركة مخزنية تلقائية.");setSaving(false);await load();
  };
  const createCashSettlement = async (row:Accrual) => {
    if(!supabase)return;
    if(!settlementCashboxId){setError("لا توجد خزينة أو بنك نشط متاح للتسوية.");return;}
    const amount=Number(settlementAmounts[row.id]||0);
    const withholding=Number(settlementWithholdingAmounts[row.id]||0);
    const certificateNumber=settlementCertificateNumbers[row.id]?.trim()||"";
    const certificateDate=settlementCertificateDates[row.id]||"";
    const withholdingAccountId=settlementWithholdingAccounts[row.id]||"";
    if(!amount||amount<=0){setError("أدخل صافي المبلغ النقدي المقبوض بشكل صحيح.");return;}
    if(withholding<0){setError("قيمة الضريبة المستقطعة لا يمكن أن تكون سالبة.");return;}
    if(withholding>0&&(!certificateNumber||!certificateDate||!withholdingAccountId)){setError("إثبات الخصم يتطلب رقم الشهادة وتاريخها وحساب الضريبة المستحقة.");return;}
    if(withholding===0&&(certificateNumber||certificateDate||withholdingAccountId)){setError("احذف بيانات الشهادة والحساب إذا لم يوجد مبلغ ضريبة مستقطع.");return;}
    const withholdingAccount=accounts.find(a=>a.id===withholdingAccountId);
    if(withholding>0&&(!withholdingAccount||withholdingAccount.account_type!=="asset"||withholdingAccount.normal_balance!=="debit")){setError("اختر حساب أصل ضريبي ذي رصيد مدين.");return;}
    const request = {p_accrual_id:row.id,p_cashbox_id:settlementCashboxId,p_amount:amount,p_movement_date:today(),p_description:"تحصيل حافز مستحق من المورد - "+(row.source_reference||row.id),p_withholding_amount:withholding,p_withholding_certificate_number:withholding>0?certificateNumber:null,p_withholding_certificate_date:withholding>0?certificateDate:null,p_withholding_account_id:withholding>0?withholdingAccountId:null};
    let fingerprint:string;
    try {
      fingerprint = await hashSettlementRequest(request);
    } catch {
      setError("تعذر تأمين بصمة طلب التسوية على هذا الجهاز؛ لم يتم إنشاء سند. حاول مرة أخرى في متصفح يدعم التشفير الآمن.");
      return;
    }
    const cachedKey=settlementIdempotencyKeys[row.id];
    const idempotencyKey=cachedKey?.fingerprint===fingerprint?cachedKey.key:"zed-cash-incentive-"+crypto.randomUUID();
    setSettlementIdempotencyKeys(current=>({...current,[row.id]:{fingerprint,key:idempotencyKey}}));
    setSaving(true);setError("");setMessage("");
    const {data,error:e}=await supabase.rpc("erp_supplier_incentive_create_cash_settlement_with_withholding",{...request,p_idempotency_key:idempotencyKey});
    if(e)setError(e.message);else {
      setSettlementIdempotencyKeys(current=>{const next={...current};delete next[row.id];return next;});
      setMessage("تم إنشاء سند قبض من المورد كمسودة. صافي المقبوض: "+money(amount)+"، والضريبة المستقطعة بشهادة: "+money(withholding)+". لن تُسوى قيمة الحافز إلا بعد ترحيل السند محاسبيًا. رقم السند: "+data);
    }
    setSaving(false);
    await load();
    // load() clears stale alerts before refreshing; restore the RPC failure afterward
    // so the user can see it and retry with the same idempotency key.
    if(e)setError(e.message);
  };
  const receiveBonus = async (id:string) => {
    if(!supabase)return;
    if(!bonusReceiptForm.warehouse_id){setError("اختر مخزن الاستلام أولًا.");return;}
    setSaving(true);setError("");setMessage("");
    const {data,error:e}=await supabase.rpc("erp_supplier_incentive_receive_bonus",{p_bonus_line_id:id,p_warehouse_id:bonusReceiptForm.warehouse_id,p_receipt_date:bonusReceiptForm.receipt_date,p_batch_number:bonusReceiptForm.batch_number||null,p_expiry_date:bonusReceiptForm.expiry_date||null,p_notes:bonusReceiptForm.notes||null});
    if(e)setError(e.message);else setMessage("تم استلام البونص في المخزن وإنشاء حركة وارد مستقلة. رقم الحركة: "+data);
    setSaving(false);await load();
  };
  const loadReport = async () => {
    if(!supabase)return;setSaving(true);setError("");setMessage("");
    const {data,error:e}=await supabase.rpc("erp_supplier_incentive_report",{p_company_id:companyId,p_period_from:reportFrom,p_period_to:reportTo});
    if(e)setError(e.message);else setReportRows((data||[]) as IncentiveReportRow[]);
    setSaving(false);
  };
  const postNotice = async (id:string) => {
    if(!supabase)return;
    if(!noticeRebateAccountId){setError("اختر حساب حوافز/خصومات الموردين من دليل الحسابات أولًا.");return;}
    setSaving(true);setError("");setMessage("");
    const {error:e}=await supabase.rpc("erp_supplier_incentive_post_adjustment_document",{p_document_id:id,p_rebate_account_id:noticeRebateAccountId});
    if(e)setError(e.message);else setMessage("تم ترحيل إشعار الحافز وربط قيده بالأستاذ العام. تم استخدام حساب الحافز الذي اخترته وحسابات الموردين والضريبة من إعدادات الشركة.");
    setSaving(false);await load();
  };
  const approveNotice = async (id:string) => {
    if(!supabase)return;setSaving(true);setError("");const {error:e}=await supabase.rpc("erp_supplier_incentive_approve_adjustment_document",{p_document_id:id});
    if(e)setError(e.message);else setMessage("تم اعتماد المستند. الاعتماد لا يرحّل قيدًا محاسبيًا تلقائيًا.");setSaving(false);await load();
  };

  const tabs=[["programs","برامج الحوافز"],["accruals","الاستحقاقات"],["settlements","التسويات"],["bonuses","البونص العيني"],["notices","إشعارات الموردين"],["report","التقارير"]] as const;
  return <section dir="rtl" style={{background:"#fff",border:"1px solid #e9e1f1",borderRadius:16,padding:18,boxShadow:"0 8px 28px #3e007d0d",color:"#241b2b"}}>
    <header style={{display:"flex",alignItems:"center",justifyContent:"space-between",gap:12,flexWrap:"wrap",marginBottom:16}}>
      <div style={{display:"flex",alignItems:"center",gap:12}}><span style={{width:44,height:44,borderRadius:13,display:"grid",placeItems:"center",background:"#f1eafa",color:"#3E007D"}}><Award size={24}/></span><div><h2 style={{margin:0,color:"#3E007D",fontSize:22}}>حوافز الموردين والمؤجلات</h2><p style={{margin:"4px 0 0",color:"#766b80",fontSize:13}}>برامج الحوافز · احتساب من المشتريات المرحلة · أرصدة افتتاحية · تسويات وبونص</p></div></div>
      <button type="button" onClick={()=>void load()} disabled={loading||saving} style={buttonStyle("soft")}><RefreshCw size={15}/> تحديث البيانات</button>
    </header>
    <div style={{display:"flex",gap:7,flexWrap:"wrap",borderBottom:"1px solid #eee",paddingBottom:12,marginBottom:16}}>
      {tabs.map(([key,label])=><button type="button" key={key} onClick={()=>setTab(key)} style={{...buttonStyle(tab===key?"primary":"soft"),fontSize:13}}>{label}</button>)}
    </div>
    {error&&<p role="alert" style={alertStyle("error")}>{error}</p>}{message&&<p role="status" style={alertStyle("success")}>{message}</p>}
    {loading?<p style={{padding:20}}>جارٍ تحميل بيانات الحوافز...</p>:<>
      {tab==="programs"&&<div style={{display:"grid",gridTemplateColumns:"minmax(300px, .9fr) minmax(420px,1.4fr)",gap:16}}>
        <form onSubmit={createProgram} style={panelStyle}><h3 style={headingStyle}><Plus size={17}/> إنشاء برنامج حوافز</h3>
          <label style={labelStyle}>كود البرنامج<input required value={programForm.program_code} onChange={e=>setProgramForm(v=>({...v,program_code:e.target.value}))} style={inputStyle} placeholder="SUP-INC-001"/></label>
          <label style={labelStyle}>اسم البرنامج<input required value={programForm.program_name} onChange={e=>setProgramForm(v=>({...v,program_name:e.target.value}))} style={inputStyle} placeholder="حافز مشتريات الربع"/></label>
          <label style={labelStyle}>المورد (اختياري؛ اتركه فارغًا لتطبيق النطاق العام)<select value={programForm.supplier_id} onChange={e=>setProgramForm(v=>({...v,supplier_id:e.target.value}))} style={inputStyle}><option value="">كل الموردين حسب النطاق</option>{suppliers.map(s=><option key={s.id} value={s.id}>{s.party_name}</option>)}</select></label>
          <div style={twoCol}><label style={labelStyle}>من تاريخ<input type="date" required value={programForm.starts_on} onChange={e=>setProgramForm(v=>({...v,starts_on:e.target.value}))} style={inputStyle}/></label><label style={labelStyle}>إلى تاريخ<input type="date" required value={programForm.ends_on} onChange={e=>setProgramForm(v=>({...v,ends_on:e.target.value}))} style={inputStyle}/></label></div>
          <label style={labelStyle}>دورية الاحتساب<select value={programForm.period_kind} onChange={e=>setProgramForm(v=>({...v,period_kind:e.target.value}))} style={inputStyle}><option value="per_document">لكل مستند</option><option value="monthly">شهري</option><option value="quarterly">ربع سنوي</option><option value="annual">سنوي</option></select></label>
          <label style={labelStyle}>نوع الحافز<select value={programForm.reward_timing} onChange={e=>setProgramForm(v=>({...v,reward_timing:e.target.value}))} style={inputStyle}><option value="deferred">مؤجل</option><option value="immediate">فوري – يسجل يدويًا في سجل البونص</option></select></label>
          <label style={labelStyle}>طريقة الاحتساب<select value={programForm.calculation_method} onChange={e=>setProgramForm(v=>({...v,calculation_method:e.target.value}))} style={inputStyle}><option value="percent_of_net">نسبة من صافي قيمة الشراء قبل الضريبة</option><option value="amount_per_unit">مبلغ عن كل وحدة</option><option value="fixed_per_invoice">مبلغ ثابت لكل فاتورة</option></select></label>
          <label style={labelStyle}>أساس الشرائح خلال الفترة<select value={programForm.tier_basis} onChange={e=>setProgramForm(v=>({...v,tier_basis:e.target.value}))} style={inputStyle}><option value="net_value">إجمالي صافي المشتريات</option><option value="quantity">إجمالي الكميات</option></select></label>
          <label style={labelStyle}>قيمة الحافز الافتراضية<input type="number" min="0" step="0.000001" required value={programForm.default_rate} onChange={e=>setProgramForm(v=>({...v,default_rate:e.target.value}))} style={inputStyle}/><small style={{color:"#756b7d"}}>النسبة المئوية أو قيمة الوحدة أو المبلغ الثابت حسب طريقة الاحتساب.</small></label>
          <label style={labelStyle}>المعالجة الضريبية<select value={programForm.tax_treatment} onChange={e=>setProgramForm(v=>({...v,tax_treatment:e.target.value}))} style={inputStyle}><option value="unconfigured">غير محددة – تحتاج مراجعة محاسب</option><option value="accountant_review">مراجعة محاسب مطلوبة</option><option value="taxable">خاضع للضريبة (بعد تحديد الحسابات)</option><option value="non_taxable">غير خاضع (بعد التحقق)</option></select></label>
          <button disabled={saving} style={buttonStyle("primary")}><Plus size={16}/> حفظ كمسودة</button>
        </form>
        <div style={panelStyle}><h3 style={headingStyle}><Award size={17}/> البرامج المسجلة ({programs.length})</h3>{programs.length===0?<p style={emptyStyle}>لا توجد برامج حوافز بعد.</p>:<div style={{overflowX:"auto"}}><table style={tableStyle}><thead><tr><th>الكود</th><th>البرنامج</th><th>الفترة</th><th>الطريقة</th><th>القيمة</th><th>الحالة</th><th>الإجراء</th></tr></thead><tbody>{programs.map(p=><tr key={p.id}><td>{p.program_code}</td><td>{p.program_name}</td><td>{p.starts_on} – {p.ends_on}</td><td>{p.calculation_method==="percent_of_net"?"نسبة":p.calculation_method==="amount_per_unit"?"للوحدة":"ثابت"}</td><td>{p.default_rate}</td><td>{statusName[p.status]||p.status}</td><td>{p.status==="draft"&&canApprovePrograms?<button type="button" disabled={saving} onClick={()=>void approveProgram(p.id)} style={buttonStyle("soft")}><BadgeCheck size={14}/> اعتماد وتفعيل</button>: "—"}</td></tr>)}</tbody></table></div>}
          <div style={{borderTop:"1px solid #eee",marginTop:18,paddingTop:14}}><h4 style={headingStyle}>شرائح الحوافز المتغيرة</h4><form onSubmit={createTier} style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(130px,1fr))",gap:8,alignItems:"end"}}><label style={labelStyle}>البرنامج<select required value={tierForm.program_id} onChange={e=>setTierForm(v=>({...v,program_id:e.target.value}))} style={inputStyle}><option value="">اختر البرنامج</option>{programs.filter(p=>p.status==="draft").map(p=><option key={p.id} value={p.id}>{p.program_name}</option>)}</select></label><label style={labelStyle}>من قيمة/كمية<input required type="number" min="0" step="0.0001" value={tierForm.minimum_value} onChange={e=>setTierForm(v=>({...v,minimum_value:e.target.value}))} style={inputStyle}/></label><label style={labelStyle}>إلى (اختياري)<input type="number" min="0" step="0.0001" value={tierForm.maximum_value} onChange={e=>setTierForm(v=>({...v,maximum_value:e.target.value}))} style={inputStyle}/></label><label style={labelStyle}>قيمة الحافز<input required type="number" min="0" step="0.000001" value={tierForm.reward_rate} onChange={e=>setTierForm(v=>({...v,reward_rate:e.target.value}))} style={inputStyle}/></label><label style={labelStyle}>اسم الشريحة<input value={tierForm.tier_label} onChange={e=>setTierForm(v=>({...v,tier_label:e.target.value}))} style={inputStyle}/></label><button disabled={saving||!tierForm.program_id} style={buttonStyle("primary")}>إضافة الشريحة</button></form><div style={{overflowX:"auto",marginTop:10}}><table style={tableStyle}><thead><tr><th>البرنامج</th><th>من</th><th>إلى</th><th>قيمة الحافز</th><th>اسم الشريحة</th></tr></thead><tbody>{tiers.map(t=><tr key={t.id}><td>{programName.get(t.program_id)||"—"}</td><td>{t.minimum_value}</td><td>{t.maximum_value??"مفتوح"}</td><td>{t.reward_rate}</td><td>{t.tier_label||"—"}</td></tr>)}</tbody></table></div></div>
          <div style={{marginTop:16,padding:12,background:"#fff8e9",borderRadius:10,fontSize:12,color:"#75531b"}}><ShieldCheck size={15} style={{verticalAlign:"middle",marginLeft:6}}/> لا يبدأ الاحتساب إلا بعد اعتماد البرنامج من المالك أو مدير النظام. الاحتساب الآلي للمؤجلات فقط. الشرائح الشهرية والربع سنوية والسنوية تُحسب على إجمالي مشتريات المورد في الفترة، ويسجل النظام فرق الاستحقاق فقط عند الانتقال لشريحة أعلى لمنع التكرار. الحافز الفوري يسجل عبر تبويب البونص العيني. لا توجد نسبة ضريبية افتراضية.</div>
        </div>
      </div>}
      {tab==="accruals"&&<div style={panelStyle}>
        <h3 style={headingStyle}><Calculator size={17}/> احتساب الاستحقاقات</h3>
        <div style={{display:"flex",gap:10,flexWrap:"wrap",alignItems:"end",marginBottom:14}}><label style={{...labelStyle,flex:1,minWidth:260}}>مستند مشتريات مرحّل<select value={accrualDocId} onChange={e=>setAccrualDocId(e.target.value)} style={inputStyle}><option value="">اختر مستندًا مرحّلًا</option>{purchaseDocs.map(d=><option key={d.id} value={d.id}>{d.document_number} · {d.document_date} · {supplierName.get(d.supplier_id)||"مورد"}</option>)}</select></label><button type="button" disabled={saving||!accrualDocId} onClick={()=>void runAccrual()} style={buttonStyle("primary")}><Calculator size={15}/> احتساب الحوافز</button></div>
        <div style={{overflowX:"auto"}}><table style={tableStyle}><thead><tr><th>المورد</th><th>البرنامج</th><th>المصدر</th><th>الفترة</th><th>أساس الاحتساب</th><th>الاستحقاق</th><th>المحصل</th><th>الحالة</th><th>الإجراء</th></tr></thead><tbody>{accruals.map(a=><tr key={a.id}><td>{supplierName.get(a.supplier_id)||a.supplier_id.slice(0,8)}</td><td>{programName.get(a.program_id)||"—"}</td><td>{a.source_reference||a.source_kind}</td><td>{a.period_start} – {a.period_end}</td><td>{money(a.eligible_base)}</td><td>{money(a.accrued_amount)}</td><td>{money(a.settled_amount)}</td><td>{statusName[a.status]||a.status}</td><td>{a.status==="estimated"?<button type="button" disabled={saving} onClick={()=>void confirmAccrual(a.id)} style={buttonStyle("soft")}><CheckCircle2 size={14}/> تأكيد</button>:"—"}</td></tr>)}</tbody></table></div>
        <p style={footnote}>يستبعد الاحتساب ضريبة القيمة المضافة ويستخدم قيمة البنود بعد الخصم. إعادة تشغيل المستند لا تنشئ استحقاقًا مكررًا.</p>
      </div>}
      {tab==="settlements"&&<div style={panelStyle}><h3 style={headingStyle}><Wallet size={17}/> التسويات الجزئية وأرصدة السنوات السابقة</h3>
        <h4 style={{margin:"8px 0"}}>تسوية الاستحقاقات المؤكدة</h4><div style={{display:"flex",gap:10,alignItems:"end",flexWrap:"wrap",marginBottom:12}}><label style={{...labelStyle,minWidth:260}}>الخزينة / البنك لاستلام الحافز<select value={settlementCashboxId} onChange={e=>setSettlementCashboxId(e.target.value)} style={inputStyle}><option value="">اختر الخزينة أو البنك</option>{cashboxes.map(cb=><option key={cb.id} value={cb.id}>{cb.cashbox_code} · {cb.cashbox_name} ({cb.is_bank_account?"بنك":"خزينة"})</option>)}</select></label><small style={{color:"#756b7d"}}>أدخل صافي المبلغ الذي وصل فعليًا، وإذا خصم المورد ضريبة فأدخل بيانات الشهادة والحساب. التسوية لا تُثبت إلا بعد ترحيل سند القبض.</small></div><div style={{overflowX:"auto"}}><table style={tableStyle}><thead><tr><th>المورد</th><th>البرنامج</th><th>الاستحقاق</th><th>المحصل سابقًا</th><th>المتبقي</th><th>مستند التسوية</th><th>صافي المقبوض نقدًا</th><th>الضريبة المستقطعة</th><th>رقم الشهادة</th><th>تاريخ الشهادة</th><th>حساب الضريبة المستحقة</th><th>سند القبض</th><th>الإجراء</th></tr></thead><tbody>{accruals.filter(a=>["confirmed","partially_settled"].includes(a.status)).map(a=><tr key={a.id}><td>{supplierName.get(a.supplier_id)||"—"}</td><td>{programName.get(a.program_id)||"—"}</td><td>{money(a.accrued_amount)}</td><td>{money(a.settled_amount)}</td><td>{money(Number(a.accrued_amount)-Number(a.settled_amount))}</td><td><select aria-label="مستند التسوية" value={settlementDocIds[a.id]||""} onChange={e=>setSettlementDocIds(v=>({...v,[a.id]:e.target.value}))} style={{...inputStyle,minWidth:150}}><option value="">بدون مستند</option>{adjustments.filter(d=>d.document_kind==="supplier_settlement"&&d.status==="approved"&&d.supplier_id===a.supplier_id).map(d=><option key={d.id} value={d.id}>{d.document_number}</option>)}</select></td><td><input aria-label="صافي المقبوض نقدًا" type="number" min="0.01" step="0.01" value={settlementAmounts[a.id]||""} onChange={e=>setSettlementAmounts(v=>({...v,[a.id]:e.target.value}))} style={{...inputStyle,width:120}}/></td><td><input aria-label="الضريبة المستقطعة" type="number" min="0" step="0.01" value={settlementWithholdingAmounts[a.id]||""} onChange={e=>setSettlementWithholdingAmounts(v=>({...v,[a.id]:e.target.value}))} style={{...inputStyle,width:120}}/></td><td><input aria-label="رقم شهادة الخصم" value={settlementCertificateNumbers[a.id]||""} onChange={e=>setSettlementCertificateNumbers(v=>({...v,[a.id]:e.target.value}))} style={{...inputStyle,width:145}} placeholder="رقم الشهادة"/></td><td><input aria-label="تاريخ شهادة الخصم" type="date" value={settlementCertificateDates[a.id]||""} onChange={e=>setSettlementCertificateDates(v=>({...v,[a.id]:e.target.value}))} style={{...inputStyle,width:145}}/></td><td><select aria-label="حساب الضريبة المستحقة" value={settlementWithholdingAccounts[a.id]||""} onChange={e=>setSettlementWithholdingAccounts(v=>({...v,[a.id]:e.target.value}))} style={{...inputStyle,minWidth:220}}><option value="">اختر حساب الأصل الضريبي</option>{accounts.filter(ac=>ac.account_code==="11502"&&ac.account_type==="asset"&&ac.normal_balance==="debit").map(ac=><option key={ac.id} value={ac.id}>{ac.account_code} · {ac.account_name}</option>)}</select></td><td>{cashSettlementLinks.filter(x=>x.accrual_id===a.id).map(x=><div key={x.cash_voucher_id}>{x.status==="settled"?"مرحل ومسدد":"مسودة بانتظار الترحيل"} · نقدًا {money(x.amount)}{Number(x.withholding_amount)>0?<div>خصم {money(x.withholding_amount)} · شهادة {x.withholding_certificate_number||"—"}{x.withholding_journal_entry_id?" · قيد الضريبة مرحّل":""}</div>:null}</div>)}</td><td><div style={{display:"flex",gap:5,flexWrap:"wrap"}}><button type="button" disabled={saving||!settlementDocIds[a.id]} onClick={()=>void settleAccrual(a)} style={buttonStyle("soft")}>تخصيص بمستند معتمد</button><button type="button" disabled={saving||!settlementCashboxId} onClick={()=>void createCashSettlement(a)} style={buttonStyle("primary")}>إنشاء سند قبض</button></div></td></tr>)}</tbody></table></div>
        <div style={{borderTop:"1px solid #eee",marginTop:18,paddingTop:16}}><h4 style={headingStyle}><CircleDollarSign size={17}/> ترحيل رصيد افتتاحي من سنة سابقة</h4><form onSubmit={addOpening} style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(180px,1fr))",gap:10}}>
          <label style={labelStyle}>البرنامج<select required value={opening.program_id} onChange={e=>setOpening(v=>({...v,program_id:e.target.value}))} style={inputStyle}><option value="">اختر البرنامج</option>{programs.map(p=><option key={p.id} value={p.id}>{p.program_name}</option>)}</select></label>
          <label style={labelStyle}>المورد<select required value={opening.supplier_id} onChange={e=>setOpening(v=>({...v,supplier_id:e.target.value}))} style={inputStyle}><option value="">اختر المورد</option>{suppliers.map(s=><option key={s.id} value={s.id}>{s.party_name}</option>)}</select></label>
          <label style={labelStyle}>قيمة الرصيد<input required type="number" min="0.01" step="0.01" value={opening.amount} onChange={e=>setOpening(v=>({...v,amount:e.target.value}))} style={inputStyle}/></label>
          <label style={labelStyle}>بداية الفترة<input required type="date" value={opening.period_start} onChange={e=>setOpening(v=>({...v,period_start:e.target.value}))} style={inputStyle}/></label>
          <label style={labelStyle}>نهاية الفترة<input required type="date" value={opening.period_end} onChange={e=>setOpening(v=>({...v,period_end:e.target.value}))} style={inputStyle}/></label>
          <label style={{...labelStyle,gridColumn:"1/-1"}}>ملاحظات / مرجع مستند الرصيد<input value={opening.notes} onChange={e=>setOpening(v=>({...v,notes:e.target.value}))} style={inputStyle}/></label>
          <button disabled={saving} style={buttonStyle("primary")}>تسجيل رصيد افتتاحي</button>
        </form><p style={footnote}>الرصيد الافتتاحي يسجل كمصدر مستقل ولا يدخل مرة أخرى ضمن احتساب مشتريات الفترة الحالية. استخدم مرجعًا موثقًا؛ لا يتم إنشاء بيانات تاريخية تلقائيًا.</p></div>
      </div>}
      {tab==="bonuses"&&<div style={{display:"grid",gridTemplateColumns:"minmax(280px,.8fr) minmax(420px,1.2fr)",gap:16}}>
        <form onSubmit={addBonus} style={panelStyle}><h3 style={headingStyle}><Plus size={17}/> تسجيل بونص عيني</h3>
          <label style={labelStyle}>مستند المشتريات المرحّل<select required value={bonusForm.purchase_document_id} onChange={e=>{const d=purchaseDocs.find(x=>x.id===e.target.value);setBonusForm(v=>({...v,purchase_document_id:e.target.value,supplier_id:d?.supplier_id||""}));}} style={inputStyle}><option value="">اختر المستند</option>{purchaseDocs.map(d=><option key={d.id} value={d.id}>{d.document_number} · {d.document_date}</option>)}</select></label>
          <label style={labelStyle}>الصنف المجاني<select required value={bonusForm.item_id} onChange={e=>setBonusForm(v=>({...v,item_id:e.target.value}))} style={inputStyle}><option value="">اختر الصنف</option>{items.map(i=><option key={i.id} value={i.id}>{i.item_code} · {i.item_name}</option>)}</select></label>
          <div style={twoCol}><label style={labelStyle}>كمية البونص<input type="number" min="0.0001" step="0.0001" required value={bonusForm.bonus_quantity} onChange={e=>setBonusForm(v=>({...v,bonus_quantity:e.target.value}))} style={inputStyle}/></label><label style={labelStyle}>تكلفة الوحدة التقديرية<input type="number" min="0" step="0.0001" value={bonusForm.estimated_unit_cost} onChange={e=>setBonusForm(v=>({...v,estimated_unit_cost:e.target.value}))} style={inputStyle}/></label></div>
          <label style={labelStyle}>نوع البونص<select value={bonusForm.reward_timing} onChange={e=>setBonusForm(v=>({...v,reward_timing:e.target.value}))} style={inputStyle}><option value="immediate">فوري</option><option value="deferred">مؤجل</option></select></label>
          <label style={labelStyle}>ملاحظات<input value={bonusForm.notes} onChange={e=>setBonusForm(v=>({...v,notes:e.target.value}))} style={inputStyle}/></label><button disabled={saving} style={buttonStyle("primary")}>حفظ سجل البونص</button>
        </form>
        <div style={panelStyle}><h3 style={headingStyle}>سجل البونص ({bonuses.length})</h3>
          <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(145px,1fr))",gap:8,marginBottom:12,padding:12,background:"#faf8fc",borderRadius:10}}>
            <label style={labelStyle}>مخزن الاستلام<select value={bonusReceiptForm.warehouse_id} onChange={e=>setBonusReceiptForm(v=>({...v,warehouse_id:e.target.value}))} style={inputStyle}><option value="">اختر المخزن</option>{warehouses.map(w=><option key={w.id} value={w.id}>{w.warehouse_code} · {w.warehouse_name}</option>)}</select></label>
            <label style={labelStyle}>تاريخ الاستلام<input type="date" value={bonusReceiptForm.receipt_date} onChange={e=>setBonusReceiptForm(v=>({...v,receipt_date:e.target.value}))} style={inputStyle}/></label>
            <label style={labelStyle}>رقم التشغيلة<input value={bonusReceiptForm.batch_number} onChange={e=>setBonusReceiptForm(v=>({...v,batch_number:e.target.value}))} style={inputStyle}/></label>
            <label style={labelStyle}>تاريخ الصلاحية<input type="date" value={bonusReceiptForm.expiry_date} onChange={e=>setBonusReceiptForm(v=>({...v,expiry_date:e.target.value}))} style={inputStyle}/></label>
            <label style={{...labelStyle,gridColumn:"1/-1"}}>ملاحظات الاستلام<input value={bonusReceiptForm.notes} onChange={e=>setBonusReceiptForm(v=>({...v,notes:e.target.value}))} style={inputStyle}/></label>
          </div>
          <div style={{overflowX:"auto"}}><table style={tableStyle}><thead><tr><th>المستند</th><th>المورد</th><th>الصنف</th><th>الكمية</th><th>النوع</th><th>الحالة</th><th>الاستلام المخزني</th><th>الإجراء</th></tr></thead><tbody>{bonuses.map(b=>{const receipt=bonusReceiptLinks.find(x=>x.bonus_line_id===b.id);return <tr key={b.id}><td>{purchaseDocs.find(d=>d.id===b.purchase_document_id)?.document_number||b.purchase_document_id.slice(0,8)}</td><td>{supplierName.get(b.supplier_id)||"—"}</td><td>{items.find(i=>i.id===b.item_id)?.item_name||b.item_id.slice(0,8)}</td><td>{b.bonus_quantity}</td><td>{b.reward_timing==="immediate"?"فوري":"مؤجل"}</td><td>{statusName[b.status]||b.status}</td><td>{receipt?<>تم الاستلام · {warehouses.find(w=>w.id===receipt.warehouse_id)?.warehouse_name||"المخزن"} · {receipt.receipt_date}</>:"لم يُستلم"}</td><td>{receipt?"—":b.status==="approved"?<button type="button" disabled={saving||!bonusReceiptForm.warehouse_id} onClick={()=>void receiveBonus(b.id)} style={buttonStyle("primary")}>استلام بالمخزن</button>:b.status==="pending"&&canApproveFinancial?<button type="button" disabled={saving} onClick={()=>void approveBonus(b.id)} style={buttonStyle("soft")}><BadgeCheck size={14}/> اعتماد</button>:"بانتظار الاعتماد"}</td></tr>})}</tbody></table></div>
          <p style={footnote}>الاستلام ينشئ حركة وارد مخزنية مستقلة مرتبطة بسجل البونص، ولا يعدّل فاتورة الشراء أو بنودها. لا يمكن استلام سجل واحد مرتين. أدخل بيانات التشغيلة والصلاحية عند الحاجة.</p>
        </div>
      </div>}
      {tab==="report"&&<div style={panelStyle}>
        <div style={{display:"flex",alignItems:"end",gap:10,flexWrap:"wrap",marginBottom:14}}>
          <label style={{...labelStyle,minWidth:170}}>من تاريخ الفترة<input type="date" value={reportFrom} onChange={e=>setReportFrom(e.target.value)} style={inputStyle}/></label>
          <label style={{...labelStyle,minWidth:170}}>إلى تاريخ الفترة<input type="date" value={reportTo} onChange={e=>setReportTo(e.target.value)} style={inputStyle}/></label>
          <button type="button" disabled={saving} onClick={()=>void loadReport()} style={buttonStyle("primary")}><Calculator size={15}/> عرض التقرير</button>
          <button type="button" disabled={!reportRows.length} onClick={()=>{const rows=[["المورد","البرنامج","بداية الفترة","نهاية الفترة","صافي المشتريات المؤهلة","الكمية","الاستحقاق","المسدد","المتبقي","عدد مستندات الشراء"],...reportRows.map(r=>[r.supplier_name,r.program_name,r.period_start,r.period_end,r.eligible_purchase_value,r.eligible_quantity,r.accrued_amount,r.settled_amount,r.outstanding_amount,r.purchase_documents_count])];const csv="\uFEFF"+rows.map(row=>row.map(v=>'"'+String(v??"").split('"').join('""')+'"').join(",")).join("\r\n");const url=URL.createObjectURL(new Blob([csv],{type:"text/csv;charset=utf-8;"}));const a=document.createElement("a");a.href=url;a.download="supplier-incentives-report.csv";a.click();URL.revokeObjectURL(url);}} style={buttonStyle("soft")}>تصدير Excel CSV</button>
        </div>
        <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(170px,1fr))",gap:9,marginBottom:14}}>
          <div style={panelStyle}><small>إجمالي الاستحقاقات</small><h3 style={{color:"#3E007D",margin:"7px 0"}}>{money(reportRows.reduce((s,r)=>s+Number(r.accrued_amount),0))}</h3></div>
          <div style={panelStyle}><small>إجمالي المسدد</small><h3 style={{color:"#3E007D",margin:"7px 0"}}>{money(reportRows.reduce((s,r)=>s+Number(r.settled_amount),0))}</h3></div>
          <div style={panelStyle}><small>الرصيد المتبقي</small><h3 style={{color:"#3E007D",margin:"7px 0"}}>{money(reportRows.reduce((s,r)=>s+Number(r.outstanding_amount),0))}</h3></div>
          <div style={panelStyle}><small>مستندات الشراء</small><h3 style={{color:"#3E007D",margin:"7px 0"}}>{reportRows.reduce((s,r)=>s+Number(r.purchase_documents_count),0)}</h3></div>
        </div>
        <div style={{overflowX:"auto"}}><table style={tableStyle}><thead><tr><th>المورد</th><th>برنامج الحافز</th><th>الفترة</th><th>صافي المشتريات المؤهلة</th><th>الكمية</th><th>الاستحقاق</th><th>المسدد</th><th>المتبقي</th><th>مستندات الشراء</th></tr></thead><tbody>{reportRows.map((r,i)=><tr key={r.supplier_id+":"+r.program_id+":"+r.period_start+":"+i}><td>{r.supplier_name}</td><td>{r.program_name}</td><td>{r.period_start} — {r.period_end}</td><td>{money(r.eligible_purchase_value)}</td><td>{Number(r.eligible_quantity).toLocaleString("ar-EG")}</td><td>{money(r.accrued_amount)}</td><td>{money(r.settled_amount)}</td><td>{money(r.outstanding_amount)}</td><td>{r.purchase_documents_count}</td></tr>)}</tbody></table></div>
        {!reportRows.length&&<p style={emptyStyle}>لا توجد نتائج محملة. حدد الفترة واضغط «عرض التقرير»؛ لن تُنشأ أي بيانات تلقائيًا.</p>}
        <p style={footnote}>يعرض التقرير الفترات التي لها استحقاقات فعلية مسجلة فقط، ويستبعد الاستحقاقات المعكوسة. قيمة المشتريات المؤهلة مأخوذة من محرك الحوافز وليست بديلًا عن تقرير الأستاذ أو ميزان المراجعة.</p>
      </div>}
      {tab==="notices"&&<div style={{display:"grid",gridTemplateColumns:"minmax(280px,.8fr) minmax(420px,1.2fr)",gap:16}}>
        <form onSubmit={createNotice} style={panelStyle}><h3 style={headingStyle}><FilePlus2 size={17}/> إشعار / مستند تسوية مورد</h3>
          <label style={labelStyle}>المورد<select required value={noticeForm.supplier_id} onChange={e=>setNoticeForm(v=>({...v,supplier_id:e.target.value}))} style={inputStyle}><option value="">اختر المورد</option>{suppliers.map(s=><option key={s.id} value={s.id}>{s.party_name}</option>)}</select></label>
          <label style={labelStyle}>رقم المستند<input required value={noticeForm.document_number} onChange={e=>setNoticeForm(v=>({...v,document_number:e.target.value}))} style={inputStyle}/></label>
          <label style={labelStyle}>نوع المستند<select value={noticeForm.document_kind} onChange={e=>setNoticeForm(v=>({...v,document_kind:e.target.value}))} style={inputStyle}><option value="incentive_notice">إشعار حافز</option><option value="supplier_settlement">مستند تسوية</option><option value="normal_adjustment">تسوية عادية</option></select></label>
          <label style={labelStyle}>البيان<input required value={noticeForm.description} onChange={e=>setNoticeForm(v=>({...v,description:e.target.value}))} style={inputStyle}/></label>
          <div style={twoCol}><label style={labelStyle}>المبلغ قبل الضريبة<input type="number" min="0" step="0.01" value={noticeForm.amount} onChange={e=>setNoticeForm(v=>({...v,amount:e.target.value}))} style={inputStyle}/></label><label style={labelStyle}>ضريبة القيمة المضافة<input type="number" min="0" step="0.01" value={noticeForm.tax_amount} onChange={e=>setNoticeForm(v=>({...v,tax_amount:e.target.value}))} style={inputStyle}/></label></div>
          <label style={labelStyle}>ضريبة الخصم والتحصيل (مدخل يدوي)<input type="number" min="0" step="0.01" value={noticeForm.withholding_tax_amount} onChange={e=>setNoticeForm(v=>({...v,withholding_tax_amount:e.target.value}))} style={inputStyle}/></label>
          <label style={labelStyle}>حساب الحافز / خصم المشتريات (دائن)<select value={noticeRebateAccountId} onChange={e=>setNoticeRebateAccountId(e.target.value)} style={inputStyle}><option value="">اختر الحساب من دليل حسابات الشركة عند الترحيل</option>{accounts.map(a=><option key={a.id} value={a.id}>{a.account_code} · {a.account_name}</option>)}</select></label>
          <button disabled={saving} style={buttonStyle("primary")}>حفظ مستند مسودة</button><p style={footnote}>لا توجد نسب ضريبية ثابتة هنا؛ يجب إدخال المعالجة المعتمدة من المحاسب.</p>
        </form>
        <div style={panelStyle}><h3 style={headingStyle}>مستندات الموردين ({adjustments.length})</h3><div style={{overflowX:"auto"}}><table style={tableStyle}><thead><tr><th>رقم المستند</th><th>المورد</th><th>النوع</th><th>الصافي</th><th>الحالة</th><th></th></tr></thead><tbody>{adjustments.map(d=><tr key={d.id}><td>{d.document_number}</td><td>{supplierName.get(d.supplier_id)||"—"}</td><td>{d.document_kind==="incentive_notice"?"إشعار حافز":d.document_kind==="supplier_settlement"?"تسوية مورد":"تسوية عادية"}</td><td>{money(d.net_amount)}</td><td>{statusName[d.status]||d.status}</td><td>{journalLinks.some(x=>x.adjustment_document_id===d.id)?<span style={{color:"#24713a",fontWeight:700}}>مرحل محاسبيًا</span>:<div style={{display:"flex",gap:6,flexWrap:"wrap"}}>{d.status==="draft"&&canApproveFinancial?<button type="button" disabled={saving} onClick={()=>void approveNotice(d.id)} style={buttonStyle("soft")}><BadgeCheck size={14}/> اعتماد</button>:null}{d.status==="approved"&&d.document_kind==="incentive_notice"&&canApproveFinancial?<button type="button" disabled={saving||!noticeRebateAccountId} onClick={()=>void postNotice(d.id)} style={buttonStyle("primary")}><Calculator size={14}/> ترحيل القيد</button>:null}{d.status==="draft"?"—":null}</div>}</td></tr>)}</tbody></table></div><p style={footnote}>بعد الاعتماد، اختر حساب خصم/حافز الموردين ثم رحّل القيد. يُستخدم حساب الموردين وحساب ضريبة المدخلات من خريطة الحسابات التشغيلية للشركة. إشعارات ضريبة الخصم والتحصيل لا تُرحّل آليًا قبل ضبط معالجتها المحاسبية المعتمدة.</p></div>
      </div>}
    </>}
  </section>;
}

const buttonStyle = (kind:"primary"|"soft"):CSSProperties => ({display:"inline-flex",alignItems:"center",justifyContent:"center",gap:7,border:kind==="primary"?"1px solid #3E007D":"1px solid #e5dced",background:kind==="primary"?"#3E007D":"#faf7fd",color:kind==="primary"?"#fff":"#3E007D",borderRadius:9,padding:"9px 12px",fontWeight:700,cursor:"pointer",whiteSpace:"nowrap"});
const panelStyle:CSSProperties = {border:"1px solid #eee7f3",borderRadius:13,padding:14,background:"#fff"};
const headingStyle:CSSProperties = {display:"flex",alignItems:"center",gap:8,color:"#3E007D",fontSize:16,margin:"0 0 14px"};
const labelStyle:CSSProperties = {display:"flex",flexDirection:"column",gap:5,fontSize:12,fontWeight:700,color:"#51445c",marginBottom:10};
const inputStyle:CSSProperties = {border:"1px solid #ded5e8",borderRadius:8,padding:"9px 10px",minHeight:38,fontFamily:"inherit",fontSize:13,background:"#fff",color:"#251b2b",width:"100%",boxSizing:"border-box"};
const twoCol:CSSProperties = {display:"grid",gridTemplateColumns:"1fr 1fr",gap:8};
const tableStyle:CSSProperties = {width:"100%",borderCollapse:"collapse",fontSize:12,minWidth:680};
const emptyStyle:CSSProperties = {padding:22,color:"#887d91",textAlign:"center"};
const footnote:CSSProperties = {fontSize:11,color:"#81768a",lineHeight:1.7,marginTop:12};
const alertStyle = (kind:"error"|"success"):CSSProperties => ({background:kind==="error"?"#fff0f0":"#eef9f0",border:"1px solid "+(kind==="error"?"#f2caca":"#cfe9d2"),color:kind==="error"?"#9b2525":"#276238",padding:10,borderRadius:9,fontSize:13});
