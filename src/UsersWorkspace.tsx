import { useEffect,useMemo,useState } from "react";
import { Users,UserRoundCog,Tags,ShieldCheck,KeyRound,Search,Download,RefreshCw,LockKeyhole,Database } from "lucide-react";
import { supabase } from "./supabase";

type UserRow={id:string;auth_user_id:string|null;user_code:string;name_ar:string;is_active:boolean;user_type_id:string|null;classification_id:string|null;primary_activity_code:string|null};
type TypeRow={id:string;type_code_display:string;name_ar:string;description:string;is_active:boolean};
type ClassRow={id:string;classification_code_display:string;name_ar:string;user_type_id:string;is_active:boolean};
type TemplateRow={id:string;template_code_display:string;name_ar:string;is_active:boolean};
type Member={user_id:string;member_role:string;is_active:boolean};
type Profile={user_id:string;display_name:string;job_title:string|null;permission_template_id:string|null};
type Rule={id:string;template_id:string;menu_name:string;submenu_name:string;page_name:string;can_access:boolean;can_add:boolean;can_save:boolean;can_edit:boolean;can_delete:boolean;can_refresh:boolean;can_preview:boolean;can_print:boolean;can_import_excel:boolean;can_export_excel:boolean;can_print_pdf:boolean;show_in_quick_tasks:boolean};
type Matrix=Omit<Rule,"template_id"> & {user_id:string};
type Tab="users"|"types"|"classes"|"templates"|"permissions";
const tabs:{id:Tab;label:string;icon:any}[]=[{id:"users",label:"المستخدمون",icon:Users},{id:"types",label:"أنواع المستخدمين",icon:UserRoundCog},{id:"classes",label:"التصنيفات",icon:Tags},{id:"templates",label:"قوالب الصلاحيات",icon:ShieldCheck},{id:"permissions",label:"مصفوفة الصلاحيات",icon:KeyRound}];
const roleNames:Record<string,string>={owner:"مالك المنشأة",admin:"مدير النظام",accountant:"محاسب",manager:"مدير",operator:"مشغّل",viewer:"مشاهدة فقط"};
const permissionLabels:[keyof Rule,string][]=[["can_access","دخول"],["can_add","إضافة"],["can_save","حفظ"],["can_edit","تعديل"],["can_delete","حذف"],["can_refresh","تحديث"],["can_preview","معاينة"],["can_print","طباعة"],["can_import_excel","استيراد Excel"],["can_export_excel","تصدير Excel"],["can_print_pdf","PDF"],["show_in_quick_tasks","مهام سريعة"]];
export default function UsersWorkspace(){
 const companyId=sessionStorage.getItem("zed-company-id")||"";
 const [tab,setTab]=useState<Tab>("users"),[query,setQuery]=useState(""),[loading,setLoading]=useState(false),[error,setError]=useState(""),[partial,setPartial]=useState(""),[updated,setUpdated]=useState("");
 const [users,setUsers]=useState<UserRow[]>([]),[types,setTypes]=useState<TypeRow[]>([]),[classes,setClasses]=useState<ClassRow[]>([]),[templates,setTemplates]=useState<TemplateRow[]>([]),[members,setMembers]=useState<Member[]>([]),[profiles,setProfiles]=useState<Profile[]>([]),[rules,setRules]=useState<Rule[]>([]),[matrix,setMatrix]=useState<Matrix[]>([]);
 const load=async()=>{
  if(!supabase||!companyId){setError("سجّل الدخول إلى المنشأة لعرض بيانات المستخدمين الفعلية. وضع المعاينة لا يعرض سجلات إنتاج.");return;}
  setLoading(true);setError("");setPartial("");
  const requests=await Promise.all([
   supabase.from("erp_users").select("id,auth_user_id,user_code,name_ar,is_active,user_type_id,classification_id,primary_activity_code").eq("company_id",companyId).order("user_code"),
   supabase.from("erp_user_types").select("id,type_code_display,name_ar,description,is_active").eq("company_id",companyId).order("type_code"),
   supabase.from("erp_user_classifications").select("id,classification_code_display,name_ar,user_type_id,is_active").eq("company_id",companyId).order("classification_code"),
   supabase.from("erp_permission_templates").select("id,template_code_display,name_ar,is_active").eq("company_id",companyId).order("template_code"),
   supabase.from("erp_company_members").select("user_id,member_role,is_active").eq("company_id",companyId),
   supabase.from("erp_company_member_profiles").select("user_id,display_name,job_title,permission_template_id").eq("company_id",companyId),
   supabase.from("erp_permission_template_rules").select("id,template_id,menu_name,submenu_name,page_name,can_access,can_add,can_save,can_edit,can_delete,can_refresh,can_preview,can_print,can_import_excel,can_export_excel,can_print_pdf,show_in_quick_tasks").eq("company_id",companyId).order("menu_name"),
   supabase.from("erp_user_permission_matrix").select("id,user_id,menu_name,submenu_name,page_name,can_access,can_add,can_save,can_edit,can_delete,can_refresh,can_preview,can_print,can_import_excel,can_export_excel,can_print_pdf,show_in_quick_tasks").eq("company_id",companyId).order("menu_name")
  ] as const);
  const labels=["المستخدمون","أنواع المستخدمين","التصنيفات","قوالب الصلاحيات","العضويات","ملفات الأعضاء","قواعد القوالب","مصفوفة الصلاحيات"];
  const failures=requests.map((r,i)=>r.error?labels[i]+": "+r.error.message:"").filter(Boolean);
  setUsers((requests[0].data||[]) as UserRow[]);setTypes((requests[1].data||[]) as TypeRow[]);setClasses((requests[2].data||[]) as ClassRow[]);setTemplates((requests[3].data||[]) as TemplateRow[]);setMembers((requests[4].data||[]) as Member[]);setProfiles((requests[5].data||[]) as Profile[]);setRules((requests[6].data||[]) as Rule[]);setMatrix((requests[7].data||[]) as Matrix[]);
  if(failures.length===labels.length)setError("تعذر قراءة سجلات المستخدمين. تحقق من عضوية المنشأة وسياسات الوصول.");else if(failures.length)setPartial(failures.join(" · "));
  setUpdated(new Date().toLocaleString("ar-EG"));setLoading(false);
 };
 useEffect(()=>{void load();},[companyId]);
 const typeMap=useMemo(()=>new Map(types.map(x=>[x.id,x.name_ar])),[types]),classMap=useMemo(()=>new Map(classes.map(x=>[x.id,x.name_ar])),[classes]),templateMap=useMemo(()=>new Map(templates.map(x=>[x.id,x.name_ar])),[templates]),memberMap=useMemo(()=>new Map(members.map(x=>[x.user_id,x])),[members]),profileMap=useMemo(()=>new Map(profiles.map(x=>[x.user_id,x])),[profiles]);
 const filteredUsers=users.filter(x=>[x.user_code,x.name_ar,typeMap.get(x.user_type_id||"")||"",classMap.get(x.classification_id||"")||"",x.primary_activity_code||""].join(" ").toLowerCase().includes(query.toLowerCase()));
 const filteredTypes=types.filter(x=>(x.type_code_display+" "+x.name_ar+" "+x.description).toLowerCase().includes(query.toLowerCase()));
 const filteredClasses=classes.filter(x=>(x.classification_code_display+" "+x.name_ar+" "+(typeMap.get(x.user_type_id)||"")).toLowerCase().includes(query.toLowerCase()));
 const filteredTemplates=templates.filter(x=>(x.template_code_display+" "+x.name_ar).toLowerCase().includes(query.toLowerCase()));
 const filteredMatrix=matrix.filter(x=>(x.menu_name+" "+x.submenu_name+" "+x.page_name+" "+(users.find(u=>u.auth_user_id===x.user_id)?.name_ar||"")).toLowerCase().includes(query.toLowerCase()));
 const title=tab==="users"?"سجل المستخدمين":tab==="types"?"أنواع الحسابات":tab==="classes"?"تصنيفات المستخدمين":tab==="templates"?"قوالب الصلاحيات":"الصلاحيات الفعلية حسب المستخدم والشاشة";
 const exportCsv=()=>{
  let rows:string[][]=[],headers:string[]=[];
  if(tab==="users"){headers=["الكود","اسم المستخدم","النوع","التصنيف","الوظيفة","دور العضوية","الحالة"];rows=filteredUsers.map(x=>{const m=memberMap.get(x.auth_user_id||"");const p=profileMap.get(x.auth_user_id||"");return [x.user_code,p?.display_name||x.name_ar,typeMap.get(x.user_type_id||"")||"",classMap.get(x.classification_id||"")||"",p?.job_title||"",m?roleNames[m.member_role]||m.member_role:"",x.is_active&&m?.is_active!==false?"نشط":"موقوف"];});}
  else if(tab==="types"){headers=["الكود","النوع","الوصف","الحالة"];rows=filteredTypes.map(x=>[x.type_code_display,x.name_ar,x.description,x.is_active?"نشط":"موقوف"]);}
  else if(tab==="classes"){headers=["الكود","التصنيف","نوع المستخدم","الحالة"];rows=filteredClasses.map(x=>[x.classification_code_display,x.name_ar,typeMap.get(x.user_type_id)||"",x.is_active?"نشط":"موقوف"]);}
  else if(tab==="templates"){headers=["الكود","القالب","عدد القواعد","الحالة"];rows=filteredTemplates.map(x=>[x.template_code_display,x.name_ar,String(rules.filter(r=>r.template_id===x.id).length),x.is_active?"نشط":"موقوف"]);}
  else {headers=["المستخدم","القائمة","القائمة الفرعية","الشاشة","الصلاحيات"];rows=filteredMatrix.map(x=>[users.find(u=>u.auth_user_id===x.user_id)?.name_ar||x.user_id,x.menu_name,x.submenu_name,x.page_name,permissionLabels.filter(([k])=>Boolean(x[k as keyof Matrix])).map(([,v])=>v).join("، ")]);}
  const csv=[headers,...rows].map(row=>row.map(v=>'"'+String(v??"").replace(/"/g,'""')+'"').join(",")).join("\n");const url=URL.createObjectURL(new Blob(["\uFEFF",csv],{type:"text/csv;charset=utf-8"}));const a=document.createElement("a");a.href=url;a.download="zed-"+tab+".csv";a.click();URL.revokeObjectURL(url);
 };
 return <div className="users-center" dir="rtl">
  <section className="users-hero"><div className="users-hero-icon"><Users size={25}/></div><div className="users-hero-copy"><small>بيانات المنشأة المباشرة · Supabase</small><h2>المستخدمين والصلاحيات</h2><p>عرض مترابط لحسابات المنشأة وأنواعها وتصنيفاتها وقوالبها وصلاحيات الوصول الفعلية</p></div><span className="users-hero-glow"><Database size={27}/></span></section>
  <div className="users-summary"><div><span>إجمالي المستخدمين</span><b>{users.length}</b><small>من قاعدة بيانات المنشأة</small></div><div><span>مستخدمون نشطون</span><b>{users.filter(x=>x.is_active).length}</b><small>حسابات مفعلة</small></div><div><span>أنواع المستخدمين</span><b>{types.length}</b><small>أنواع الحسابات</small></div><div><span>قوالب الصلاحيات</span><b>{templates.length}</b><small>{rules.length} قاعدة صلاحية</small></div></div>
  <nav className="users-tabs" aria-label="أقسام المستخدمين">{tabs.map(t=>{const I=t.icon;return <button key={t.id} className={tab===t.id?"active":""} onClick={()=>{setTab(t.id);setQuery("");}}><I size={16}/>{t.label}{t.id==="users"&&<em>{users.length}</em>}</button>})}</nav>
  <section className="users-list-panel"><div className="users-list-head"><div><h3>{title}</h3><span>{tab==="users"?"الحسابات وعضوياتها وبيانات الوظيفة المرتبطة بها":tab==="types"?"أنواع الحسابات المسجلة للمنشأة":tab==="classes"?"كل تصنيف مرتبط بنوع المستخدم الأصلي":tab==="templates"?"قوالب الصلاحيات وعدد قواعد كل قالب":"تفاصيل الصلاحيات المخزنة فعليًا في قاعدة المنشأة"}</span></div><div className="users-actions"><button className="users-action secondary" onClick={()=>void load()} disabled={loading}><RefreshCw size={14}/> تحديث</button><button className="users-action secondary" onClick={exportCsv}><Download size={14}/> Excel / CSV</button></div></div>
   <div className="users-filters"><div className="users-search"><Search size={15}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="ابحث بالكود أو الاسم أو الشاشة..."/></div><span>{updated?"آخر تحديث: "+updated:"لم يتم التحميل بعد"}</span></div>
   {error&&<div className="users-feedback">{error}</div>}{partial&&<div className="users-hint">{partial}</div>}
   <div className="users-table-scroll">
   {tab==="users"?<table><thead><tr><th>الكود</th><th>اسم المستخدم</th><th>نوع المستخدم</th><th>التصنيف</th><th>الوظيفة</th><th>دور العضوية</th><th>الحالة</th></tr></thead><tbody>{filteredUsers.map(x=>{const m=memberMap.get(x.auth_user_id||"");const p=profileMap.get(x.auth_user_id||"");return <tr key={x.id}><td className="users-code">{x.user_code}</td><td><b>{p?.display_name||x.name_ar}</b></td><td>{typeMap.get(x.user_type_id||"")||"—"}</td><td>{classMap.get(x.classification_id||"")||"—"}</td><td>{p?.job_title||"—"}</td><td>{m?roleNames[m.member_role]||m.member_role:"—"}</td><td><span className={x.is_active&&m?.is_active!==false?"users-status on":"users-status off"}>{x.is_active&&m?.is_active!==false?"نشط":"موقوف"}</span></td></tr>})}{!loading&&!filteredUsers.length&&<tr><td colSpan={7} className="users-empty">لا توجد سجلات مطابقة.</td></tr>}</tbody></table>
   :tab==="types"?<table><thead><tr><th>الكود</th><th>نوع المستخدم</th><th>الوصف</th><th>الحالة</th></tr></thead><tbody>{filteredTypes.map(x=><tr key={x.id}><td className="users-code">{x.type_code_display}</td><td><b>{x.name_ar}</b></td><td>{x.description||"—"}</td><td>{x.is_active?"نشط":"موقوف"}</td></tr>)}{!loading&&!filteredTypes.length&&<tr><td colSpan={4} className="users-empty">لا توجد سجلات مطابقة.</td></tr>}</tbody></table>
   :tab==="classes"?<table><thead><tr><th>الكود</th><th>التصنيف</th><th>نوع المستخدم</th><th>الحالة</th></tr></thead><tbody>{filteredClasses.map(x=><tr key={x.id}><td className="users-code">{x.classification_code_display}</td><td><b>{x.name_ar}</b></td><td>{typeMap.get(x.user_type_id)||"—"}</td><td>{x.is_active?"نشط":"موقوف"}</td></tr>)}{!loading&&!filteredClasses.length&&<tr><td colSpan={4} className="users-empty">لا توجد سجلات مطابقة.</td></tr>}</tbody></table>
   :tab==="templates"?<table><thead><tr><th>الكود</th><th>قالب الصلاحيات</th><th>عدد القواعد</th><th>الحالة</th></tr></thead><tbody>{filteredTemplates.map(x=><tr key={x.id}><td className="users-code">{x.template_code_display}</td><td><b>{x.name_ar}</b></td><td>{rules.filter(r=>r.template_id===x.id).length}</td><td>{x.is_active?"نشط":"موقوف"}</td></tr>)}{!loading&&!filteredTemplates.length&&<tr><td colSpan={4} className="users-empty">لا توجد سجلات مطابقة.</td></tr>}</tbody></table>
   :<table><thead><tr><th>المستخدم</th><th>القائمة</th><th>القائمة الفرعية</th><th>الشاشة</th><th>الصلاحيات الممنوحة</th></tr></thead><tbody>{filteredMatrix.map(x=><tr key={x.id}><td>{users.find(u=>u.auth_user_id===x.user_id)?.name_ar||"مستخدم"}</td><td>{x.menu_name}</td><td>{x.submenu_name||"—"}</td><td>{x.page_name}</td><td>{permissionLabels.filter(([k])=>Boolean(x[k as keyof Matrix])).map(([,v])=>v).join("، ")||"لا توجد صلاحيات مفعلة"}</td></tr>)}{!loading&&!filteredMatrix.length&&<tr><td colSpan={5} className="users-empty">لا توجد سجلات مطابقة.</td></tr>}</tbody></table>}
   {loading&&<div className="users-empty">جارٍ تحميل بيانات المنشأة...</div>}</div></section>
  <div className="users-footnote"><LockKeyhole size={16}/><span>الشاشة متصلة ببيانات المنشأة للقراءة والتصدير فقط. لا توجد إضافة أو تعديل أو حذف؛ سيُفتح ذلك بعد استكمال ربط الموظف والفرع والتحقق من صلاحيات المصادقة وسياسات RLS.</span></div>
 </div>;
}
