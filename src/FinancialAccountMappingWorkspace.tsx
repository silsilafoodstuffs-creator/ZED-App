import { useEffect, useMemo, useState } from "react";
import { RefreshCw, AlertTriangle, CheckCircle2, Plus, Pencil } from "lucide-react";
import { supabase } from "./supabase";
import EditDrawer from "./EditDrawer";

type Account={id:string;account_code:string;account_name:string;account_type:string;is_active:boolean;is_postable:boolean};
type Branch={id:string;branch_name:string};
type Checkbook={id:string;book_no:string|null;book_number:string|null;bank_cashbox_id:string|null;first_check_number:string|null;sheet_count:number|null;registered:boolean;registered_at:string|null};
type Cashbox={id:string;cashbox_code:string;cashbox_name:string;is_bank_account:boolean;bank_name:string|null;is_active:boolean;account_id:string|null;branch_id:string|null};
type Mapping={
 id:string;company_id:string;accounts_receivable_account_id:string;accounts_payable_account_id:string;
 sales_revenue_account_id:string;sales_returns_account_id:string;inventory_account_id:string;
 cost_of_goods_sold_account_id:string;sales_tax_payable_account_id:string|null;
 purchase_tax_credit_account_id:string|null;purchase_return_variance_account_id:string;
};
const fields:Array<{key:keyof Omit<Mapping,"id"|"company_id">;label:string;required:boolean}>= [
 {key:"accounts_receivable_account_id",label:"حساب العملاء (المدينون)",required:true},
 {key:"accounts_payable_account_id",label:"حساب الموردين (الدائنون)",required:true},
 {key:"sales_revenue_account_id",label:"إيرادات المبيعات",required:true},
 {key:"sales_returns_account_id",label:"مردودات المبيعات",required:true},
 {key:"inventory_account_id",label:"المخزون",required:true},
 {key:"cost_of_goods_sold_account_id",label:"تكلفة البضاعة المباعة",required:true},
 {key:"sales_tax_payable_account_id",label:"ضريبة المبيعات المستحقة",required:false},
 {key:"purchase_tax_credit_account_id",label:"ضريبة المشتريات القابلة للخصم",required:false},
 {key:"purchase_return_variance_account_id",label:"فروق مردودات المشتريات",required:true}
];
const roles=["owner","admin","manager","accountant"];
const accountLabel=(a:Account)=>a.account_code+" — "+a.account_name;
export default function FinancialAccountMappingWorkspace(){
 const companyId=sessionStorage.getItem("zed-company-id")||"";
 const role=sessionStorage.getItem("zed-member-role")||"viewer";
 const canEdit=roles.includes(role);
 const [accounts,setAccounts]=useState<Account[]>([]);
 const [cashboxes,setCashboxes]=useState<Cashbox[]>([]);
 const [branches,setBranches]=useState<Branch[]>([]);
 const [checkbooks,setCheckbooks]=useState<Checkbook[]>([]);
 const [mapping,setMapping]=useState<Mapping|null>(null);
 const [draft,setDraft]=useState<Partial<Mapping>>({});
 const [editingCashbox,setEditingCashbox]=useState<Cashbox|null>(null);
 const [cashboxAccount,setCashboxAccount]=useState("");
 const [drawer,setDrawer]=useState<"mapping"|"cashbox"|null>(null);
 const [query,setQuery]=useState("");
 const [branchFilter,setBranchFilter]=useState("");
 const [kindFilter,setKindFilter]=useState("all");
 const [statusFilter,setStatusFilter]=useState("all");
 const [loading,setLoading]=useState(true);
 const [saving,setSaving]=useState(false);
 const [error,setError]=useState("");
 const [message,setMessage]=useState("");
 const live=Boolean(supabase&&companyId);
 const load=async()=>{
  if(!live||!supabase){setLoading(false);setError("سجّل الدخول إلى المنشأة لعرض إعدادات الربط.");return;}
  setLoading(true);setError("");setMessage("");
  const [a,c,b,k,m]=await Promise.all([
   supabase.from("erp_accounts").select("id,account_code,account_name,account_type,is_active,is_postable").eq("company_id",companyId).order("account_code"),
   supabase.from("erp_cashboxes").select("id,cashbox_code,cashbox_name,is_bank_account,bank_name,is_active,account_id,branch_id").eq("company_id",companyId).order("cashbox_code"),
   supabase.from("erp_branches").select("id,branch_name").eq("company_id",companyId).order("branch_name"),
   supabase.from("erp_checkbooks").select("id,book_no,book_number,bank_cashbox_id,first_check_number,sheet_count,registered,registered_at").eq("company_id",companyId).order("created_at",{ascending:false}),
   supabase.from("erp_operational_account_mappings").select("id,company_id,accounts_receivable_account_id,accounts_payable_account_id,sales_revenue_account_id,sales_returns_account_id,inventory_account_id,cost_of_goods_sold_account_id,sales_tax_payable_account_id,purchase_tax_credit_account_id,purchase_return_variance_account_id").eq("company_id",companyId).limit(2)
  ]);
  const problem=a.error||c.error||b.error||k.error||m.error;
  if(problem){setError("تعذر تحميل بيانات الربط: "+problem.message);setLoading(false);return;}
  setAccounts((a.data||[]) as Account[]);setCashboxes((c.data||[]) as Cashbox[]);setBranches((b.data||[]) as Branch[]);setCheckbooks((k.data||[]) as Checkbook[]);
  const rows=(m.data||[]) as Mapping[];
  if(rows.length>1)setError("تنبيه: توجد أكثر من خريطة ربط للشركة. أوقفنا الحفظ التلقائي لحين مراجعة التكرار.");
  const current=rows[0]||null;setMapping(current);setDraft(current?{...current}:{});
  setLoading(false);
 };
 useEffect(()=>{void load();},[companyId]);
 const activePostable=useMemo(()=>accounts.filter(a=>a.is_active&&a.is_postable),[accounts]);
 const byId=(id:string|null|undefined)=>accounts.find(a=>a.id===id);
 const branchName=(id:string|null|undefined)=>branches.find(b=>b.id===id)?.branch_name||"—";
 const cashboxRows=useMemo(()=>cashboxes.filter(c=>[c.cashbox_code,c.cashbox_name,c.bank_name||"",c.is_bank_account?"بنك":"خزينة"].join(" ").toLowerCase().includes(query.trim().toLowerCase())),[cashboxes,query]);
 const cashboxHealth=(c:Cashbox)=>{const a=byId(c.account_id);return !c.account_id?"ناقص الربط":!a?"الحساب غير موجود":!a.is_active?"الحساب غير نشط":!a.is_postable?"الحساب غير قابل للترحيل":"سليم";};
 const beginMapping=()=>{setDraft(mapping?{...mapping}:{ });setDrawer("mapping");setError("");};
 const saveMapping=async():Promise<boolean>=>{
  if(!supabase||!companyId||!canEdit){setError("لا تملك صلاحية تعديل الربط.");return false;}
  if(mapping&&error.includes("أكثر من خريطة"))return false;
  for(const f of fields){const id=draft[f.key] as string|null|undefined;if(f.required&&!id){setError("الحقل مطلوب: "+f.label);return false;}if(id){const account=byId(id);if(!account||account.is_active!==true||account.is_postable!==true){setError("اختر حساباً نشطاً قابلاً للترحيل في: "+f.label);return false;}}}
  const payload=Object.fromEntries(fields.map(f=>[f.key,(draft[f.key] as string|null|undefined)||null]));
  setSaving(true);setError("");
  const result=mapping
   ?await supabase.from("erp_operational_account_mappings").update(payload).eq("id",mapping.id).eq("company_id",companyId).select("id").maybeSingle()
   :await supabase.from("erp_operational_account_mappings").insert({company_id:companyId,...payload}).select("id").single();
  setSaving(false);
  if(result.error){setError("تعذر حفظ الربط التشغيلي: "+result.error.message);return false;}
  if(!result.data){setError("لم يؤكد الخادم حفظ الربط. تحقق من صلاحيات قاعدة البيانات ثم أعد التحميل.");return false;}
  setMessage("تم حفظ الربط التشغيلي بنجاح.");setDrawer(null);await load();return true;
 };
 const openCashbox=(c:Cashbox)=>{setEditingCashbox(c);setCashboxAccount(c.account_id||"");setDrawer("cashbox");setError("");};
 const saveCashbox=async():Promise<boolean>=>{
  if(!supabase||!editingCashbox||!canEdit)return false;
  const selected=byId(cashboxAccount);
  if(!selected||!selected.is_active||!selected.is_postable){setError("اختر حساباً نشطاً قابلاً للترحيل.");return false;}
  setSaving(true);setError("");
  const {data,error}=await supabase.from("erp_cashboxes").update({account_id:selected.id}).eq("id",editingCashbox.id).eq("company_id",companyId).select("id").maybeSingle();
  setSaving(false);
  if(error||!data){setError("تعذر تحديث ربط الخزينة: "+(error?.message||"لم يؤكد الخادم الحفظ."));return false;}
  setMessage("تم تحديث الحساب المرتبط بالخزينة.");setDrawer(null);setEditingCashbox(null);await load();return true;
 };
 const healthyCashboxes=cashboxes.filter(c=>cashboxHealth(c)==="سليم").length;
 const invalidCashboxes=cashboxes.length-healthyCashboxes;
 const mappingComplete=Boolean(mapping)&&fields.filter(f=>f.required).every(f=>Boolean(mapping?.[f.key]));
 const mappingInvalid=fields.filter(f=>{const id=mapping?.[f.key] as string|null|undefined;const a=byId(id);return Boolean(id)&&(!a||!a.is_active||!a.is_postable);}).length;
 const selectAccount=(value:string,onChange:(v:string)=>void,includeEmpty=false)=><select value={value} onChange={e=>onChange(e.target.value)}><option value="">{includeEmpty?"— غير محدد —":"اختر الحساب"}</option>{activePostable.map(a=><option key={a.id} value={a.id}>{accountLabel(a)}</option>)}</select>;
 return <section className="zed-account-mapping" dir="rtl">
  <style>{`.zed-account-mapping{color:#30223c}.zam-head{display:flex;justify-content:space-between;align-items:flex-start;gap:12px;margin-bottom:16px}.zam-head h2{margin:2px 0;color:#3E007D;font-size:22px}.zam-head p{margin:4px 0;color:#756782;font-size:12px}.zam-head small{color:#8b7898}.zam-btn{border:0;border-radius:8px;padding:9px 13px;background:#3E007D;color:#fff;display:inline-flex;align-items:center;gap:7px;font:inherit;font-size:12px;cursor:pointer}.zam-btn.secondary{background:#f2eaf8;color:#3E007D}.zam-btn:disabled{opacity:.5;cursor:not-allowed}.zam-summary{display:grid;grid-template-columns:repeat(5,minmax(0,1fr));gap:9px;margin-bottom:16px}.zam-stat{border:1px solid #e9e1ef;border-radius:11px;padding:12px;background:#fff}.zam-stat span{display:block;color:#786987;font-size:11px}.zam-stat b{display:block;margin-top:4px;color:#3E007D;font-size:22px}.zam-panel{background:#fff;border:1px solid #e9e1ef;border-radius:12px;margin:12px 0;overflow:hidden}.zam-panel-head{display:flex;justify-content:space-between;align-items:center;gap:10px;padding:12px 14px;border-bottom:1px solid #eee8f3}.zam-panel-head h3{margin:0;color:#3E007D;font-size:15px}.zam-panel-head p{margin:3px 0 0;color:#887a94;font-size:11px}.zam-tools{display:flex;gap:8px;align-items:center}.zam-tools input,.zam-tools select{border:1px solid #ded4e7;border-radius:8px;padding:8px 10px;min-width:135px;background:#fff;font:inherit;font-size:12px}.zam-table-wrap{overflow:auto}.zam-table{width:100%;border-collapse:collapse;min-width:650px}.zam-table th{position:sticky;top:0;background:#3E007D;color:white;text-align:right;padding:9px 10px;font-size:11px;white-space:nowrap}.zam-table td{padding:8px 10px;border-bottom:1px solid #f0ebf4;font-size:12px}.zam-table tbody tr:nth-child(even){background:#fcfaff}.zam-status{display:inline-flex;align-items:center;gap:5px;padding:4px 7px;border-radius:20px;background:#eaf7ef;color:#176b3b;font-size:10px;white-space:nowrap}.zam-status.bad{background:#fff0ed;color:#a43a2b}.zam-muted{color:#82748e}.zam-empty,.zam-error,.zam-success{padding:12px;margin:10px;border-radius:9px;font-size:12px}.zam-error{background:#fff0ed;color:#9f3327}.zam-success{background:#edf8f0;color:#21643b}.zam-note{padding:11px 13px;background:#fff8e9;border:1px solid #f3dfb5;border-radius:9px;color:#75551b;font-size:11px;margin:12px 0}.zam-form{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}.zam-form label{display:grid;gap:5px;color:#5f506d;font-size:12px}.zam-form select{width:100%;min-width:0;border:1px solid #ddd2e7;border-radius:8px;padding:9px;background:#fff;color:#342443;font:inherit;font-size:12px}.zam-drawer-actions{display:flex;gap:8px;margin-top:16px}.zam-field-note{font-size:10px;color:#8b7c96}.zam-account-name{font-weight:700;color:#463354}@media(max-width:750px){.zam-summary{grid-template-columns:repeat(2,minmax(0,1fr))}.zam-head{flex-direction:column}.zam-form{grid-template-columns:1fr}.zam-panel-head{align-items:flex-start;flex-direction:column}.zam-tools{width:100%}.zam-tools input,.zam-tools select{width:100%;min-width:0}}`}</style>
  <header className="zam-head"><div><small>الإدارة المالية · بيانات أساسية</small><h2>الربط المحاسبي</h2><p>مركز مستقل لمراجعة وربط الخزائن والدورات التشغيلية بالحسابات الفعلية للشركة.</p></div><button className="zam-btn secondary" onClick={()=>void load()} disabled={loading}><RefreshCw size={15}/> تحديث البيانات</button></header>
  <div className="zam-summary">
   <article className="zam-stat"><span>إجمالي الخزائن والبنوك</span><b>{cashboxes.length}</b></article>
   <article className="zam-stat"><span>روابط خزائن سليمة</span><b>{healthyCashboxes}</b></article>
   <article className="zam-stat"><span>دفاتر الشيكات المسجلة</span><b>{checkbooks.length}</b></article>
   <article className="zam-stat"><span>روابط خزائن تحتاج مراجعة</span><b>{invalidCashboxes}</b></article>
   <article className="zam-stat"><span>حقول الربط التشغيلي الناقصة/غير الصالحة</span><b>{mapping?fields.filter(f=>f.required&&!mapping[f.key]).length+mappingInvalid:fields.filter(f=>f.required).length}</b></article>
  </div>
  {error&&!drawer&&<div className="zam-error" role="alert">{error}</div>}
  {message&&<div className="zam-success" role="status">{message}</div>}
  <section className="zam-panel"><header className="zam-panel-head"><div><h3>ربط الخزائن والبنوك</h3><p>كل خزينة ترتبط بحساب نشط قابل للترحيل داخل الشركة نفسها.</p></div><div className="zam-tools"><input aria-label="بحث الخزائن والبنوك" value={query} onChange={e=>setQuery(e.target.value)} placeholder="بحث بالكود أو اسم الخزينة أو البنك"/><select aria-label="تصفية الفرع" value={branchFilter} onChange={e=>setBranchFilter(e.target.value)}><option value="">كل الفروع</option>{branches.map(b=><option key={b.id} value={b.id}>{b.branch_name}</option>)}</select><select aria-label="تصفية النوع" value={kindFilter} onChange={e=>setKindFilter(e.target.value)}><option value="all">كل الأنواع</option><option value="bank">حسابات بنكية</option><option value="cash">خزائن نقدية</option></select><select aria-label="تصفية حالة الربط" value={statusFilter} onChange={e=>setStatusFilter(e.target.value)}><option value="all">كل حالات الربط</option><option value="healthy">روابط سليمة</option><option value="review">تحتاج مراجعة</option></select></div></header>
   {loading?<div className="zam-empty">جارٍ تحميل الخزائن والحسابات...</div>:<div className="zam-table-wrap"><table className="zam-table"><thead><tr><th>م</th><th>الكود</th><th>الخزينة / البنك</th><th>الفرع</th><th>نوع الحساب</th><th>الحساب المحاسبي الحالي</th><th>الحالة</th><th>الإجراء</th></tr></thead><tbody>{cashboxRows.map((c,i)=>{const a=byId(c.account_id);const health=cashboxHealth(c);return <tr key={c.id}><td>{i+1}</td><td>{c.cashbox_code}</td><td>{c.cashbox_name}{c.bank_name?" · "+c.bank_name:""}</td><td>{branchName(c.branch_id)}</td><td>{c.is_bank_account?"حساب بنكي":"خزينة نقدية"}</td><td className="zam-account-name">{a?accountLabel(a):"—"}</td><td><span className={"zam-status"+(health==="سليم"?"":" bad")}>{health==="سليم"?<CheckCircle2 size={12}/>:<AlertTriangle size={12}/>} {health}</span></td><td><button className="zam-btn secondary" disabled={!canEdit||!c.is_active} onClick={()=>openCashbox(c)}><Pencil size={13}/> تعديل الربط</button></td></tr>})}{!cashboxRows.length&&<tr><td colSpan={8} className="zam-muted">لا توجد خزائن مطابقة.</td></tr>}</tbody></table></div>}
  </section>
  <section className="zam-panel"><header className="zam-panel-head"><div><h3>إعدادات دفاتر الشيكات</h3><p>عرض ومراجعة الدفاتر المسجلة فقط؛ الإضافة والإدارة تظلان في شاشة دفاتر الشيكات.</p></div></header>
   <div className="zam-table-wrap"><table className="zam-table"><thead><tr><th>م</th><th>رقم الدفتر</th><th>البنك / الخزينة المرتبطة</th><th>الحساب المحاسبي</th><th>أول رقم شيك</th><th>عدد الأوراق</th><th>حالة التسجيل</th><th>سلامة الربط</th></tr></thead><tbody>{checkbooks.map((book,i)=>{const cashbox=cashboxes.find(c=>c.id===book.bank_cashbox_id);const account=byId(cashbox?.account_id);const valid=Boolean(cashbox&&cashbox.is_bank_account&&cashbox.is_active&&account&&account.is_active&&account.is_postable);return <tr key={book.id}><td>{i+1}</td><td>{book.book_no||book.book_number||"—"}</td><td>{cashbox?cashbox.cashbox_name+(cashbox.bank_name?" · "+cashbox.bank_name:""):"الخزينة المرتبطة غير موجودة"}</td><td className="zam-account-name">{account?accountLabel(account):"—"}</td><td>{book.first_check_number||"—"}</td><td>{book.sheet_count??"—"}</td><td>{book.registered?"مسجل":"غير مسجل"}</td><td><span className={"zam-status"+(valid?"":" bad")}>{valid?"سليم":"يحتاج مراجعة"}</span></td></tr>})}{!checkbooks.length&&<tr><td colSpan={8} className="zam-muted">لا توجد دفاتر شيكات مسجلة حالياً. أضف الدفاتر من شاشة «دفاتر الشيكات ومتابعتها» بعد تسجيل بيانات البنك الفعلية.</td></tr>}</tbody></table></div>
  </section>
  <section className="zam-panel"><header className="zam-panel-head"><div><h3>ربط الدورات التشغيلية</h3><p>إعداد الحسابات التي تستخدمها عمليات البيع والشراء والمخزون والضرائب.</p></div><button className="zam-btn" disabled={!canEdit||loading} onClick={beginMapping}>{mapping?<Pencil size={14}/>:<Plus size={14}/>} {mapping?"تعديل الربط التشغيلي":"إضافة ربط تشغيلي"}</button></header>
   {mapping?<div className="zam-table-wrap"><table className="zam-table"><thead><tr><th>م</th><th>الوحدة / الوظيفة</th><th>الحساب المرتبط</th><th>التحقق</th></tr></thead><tbody>{fields.map((f,i)=>{const id=mapping[f.key] as string|null;const a=byId(id);const ok=Boolean(a&&a.is_active&&a.is_postable);return <tr key={f.key}><td>{i+1}</td><td>{f.label}{f.required?" *":" (اختياري)"}</td><td className="zam-account-name">{a?accountLabel(a):"غير محدد"}</td><td><span className={"zam-status"+(ok||(!id&&!f.required)?"":" bad")}>{ok?"سليم":!id&&!f.required?"اختياري غير محدد":"مطلوب مراجعة"}</span></td></tr>})}</tbody></table></div>:<div className="zam-empty">لم يتم إعداد خريطة ربط تشغيلية لهذه الشركة بعد. أضف الربط بعد مراجعة الحسابات المناسبة.</div>}
  </section>
  <div className="zam-note"><b>ضوابط مهمة:</b> لا تنشئ هذه الشاشة حسابات أو خزائن أو دفاتر شيكات، ولا تُرحّل قيوداً أو تغيّر أرصدة. لا يتم تعديل الربط إلا بعد اختيار حساب نشط قابل للترحيل تابع للشركة الحالية.</div>
  {drawer&&<EditDrawer title={drawer==="mapping"?"إعداد الربط التشغيلي":"تعديل حساب الخزينة"} dirty={drawer==="mapping"?fields.some(f=>(draft[f.key]||null)!==(mapping?.[f.key]||null)):cashboxAccount!==(editingCashbox?.account_id||"")} saving={saving} error={error} onSave={drawer==="mapping"?saveMapping:saveCashbox} onDiscard={()=>{setDraft(mapping?{...mapping}:{});setCashboxAccount(editingCashbox?.account_id||"");setError("");}} onClose={()=>{setDrawer(null);setError("");}} canEdit={canEdit}>
   {drawer==="mapping"?<div className="zam-form">{fields.map(f=><label key={f.key}>{f.label}{f.required?" *":""}{selectAccount((draft[f.key] as string|null|undefined)||"",v=>setDraft(old=>({...old,[f.key]:v||null})),!f.required)}<span className="zam-field-note">{f.required?"حساب إلزامي":"يمكن تركه دون تحديد إذا لم ينطبق على نشاط الشركة."}</span></label>)}</div>:<div className="zam-form"><label>الخزينة{editingCashbox?.cashbox_name}</label><label>الحساب المحاسبي{selectAccount(cashboxAccount,setCashboxAccount)}</label></div>}
  </EditDrawer>}
 </section>;
}
