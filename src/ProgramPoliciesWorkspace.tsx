import {useCallback,useEffect,useMemo,useState} from "react";
import {AlertTriangle,CheckCircle2,Database,Eye,FileDown,FileText,LockKeyhole,Palette,Printer,RefreshCw,Save,Search,Settings2,ShieldCheck,SlidersHorizontal,X,Pencil,Plus,ToggleLeft,ToggleRight} from "lucide-react";
import {supabase} from "./supabase";

type Policy=Record<string,any>;
const categories=["الكل","عامة","برمجية","تكويدية","محاسبية","مخزنية","بيعية","شرائية","إدارية","الخطوط والألوان","الهوية البصرية","حوكمة السياسات"];
const hiddenKeys=new Set<string>(["code_generation_registry","code_type.cash_voucher","code_type.sales_representative","code_type.sales_campaign","code_type.customer_monthly_goal","code_type.employee_monthly_target"]);

const governancePolicies=[
 {id:"data-integrity",name:"سلامة البيانات والتحقق من العلاقات",group:"حوكمة البيانات",priority:"حرجة",destination:"عامة",description:"منع حفظ السجلات الناقصة أو المتعارضة والتحقق من العلاقات والقيود المرجعية قبل اعتماد العملية.",evidence:"قاعدة مشتركة مطلوبة عبر جميع الوحدات"},
 {id:"retention",name:"الاحتفاظ بالسجلات ومنع الحذف النهائي",group:"حماية السجلات",priority:"حرجة",destination:"عامة",description:"استخدام الإيقاف والأرشفة بدل حذف السجلات المرتبطة بحركات مالية أو مخزنية، مع الاحتفاظ بأثرها.",evidence:"إيقاف المستخدم مع الاحتفاظ بسجله مطبق في إدارة المستخدمين"},
 {id:"document-lifecycle",name:"دورة حياة المستندات",group:"المعاملات والاعتمادات",priority:"حرجة",destination:"عامة",description:"تحديد المسودة والحفظ والمراجعة والاعتماد والترحيل والإلغاء والمرتجعات وما يسمح به في كل حالة.",evidence:"حالات المستندات موجودة في الوحدات وتحتاج توحيدًا"},
 {id:"segregation",name:"الفصل بين الإنشاء والمراجعة والاعتماد",group:"المعاملات والاعتمادات",priority:"حرجة",destination:"عامة",description:"منع تعارض المهام في العمليات الحساسة وتحديد مستويات الاعتماد حسب نوع العملية وقيمتها.",evidence:"اعتماد التسجيل وبعض التسويات له مراحل موافقة"},
 {id:"least-privilege",name:"أقل صلاحية لازمة",group:"الأمن والصلاحيات",priority:"حرجة",destination:"عامة",description:"منح كل مستخدم الحد الأدنى من صلاحيات العرض والإضافة والتعديل والحفظ والحذف والطباعة والتصدير.",evidence:"قوالب ومصفوفة صلاحيات موجودة؛ يلزم توحيد التحقق في الخادم"},
 {id:"tenant-isolation",name:"عزل بيانات المنشآت",group:"الأمن والصلاحيات",priority:"حرجة",destination:"عامة",description:"حصر كل قراءة وكتابة في المنشأة النشطة ومنع تسرب البيانات بين المنشآت والفروع والمستخدمين.",evidence:"تصفية company_id ظاهرة في وحدات كثيرة؛ يلزم اختبار شامل"},
 {id:"audit-trail",name:"سجل المراجعة والتغييرات",group:"حماية السجلات",priority:"حرجة",destination:"عامة",description:"توثيق المنفذ والوقت والعملية والسجل والقيم السابقة واللاحقة وسبب التعديل للعمليات الحساسة.",evidence:"توجد وظائف سجل ومراجعة في أجزاء من النظام؛ يلزم توحيد النطاق"},
 {id:"posted-documents",name:"حماية المستندات والقيود المرحلة",group:"المعاملات والاعتمادات",priority:"حرجة",destination:"عامة",description:"منع تعديل المستند أو القيد بعد الترحيل، واستخدام مستند عكسي أو تصحيحي مرتبط بالأصل.",evidence:"بعض الوحدات تمنع تعديل السجلات بعد الإرسال أو الترحيل"},
 {id:"numbering",name:"تفرد أرقام المستندات والتسلسل",group:"حوكمة البيانات",priority:"عالية",destination:"عامة",description:"ضمان عدم تكرار أرقام المستندات عند العمل المتزامن، وعدم إعادة استخدام الأرقام الملغاة.",evidence:"سياسات التكويد موجودة في التبويب التكويدي"},
 {id:"error-handling",name:"معالجة الأخطاء ومنع تكرار التنفيذ",group:"استمرارية التشغيل",priority:"عالية",destination:"عامة",description:"عدم إعلان نجاح غير مؤكد، وربط إعادة المحاولة بمفاتيح تمنع تكرار العمليات المالية والمخزنية.",evidence:"بعض الشاشات تتحقق من تأكيد الخادم؛ يلزم معيار عام"},
 {id:"backup",name:"النسخ الاحتياطي والاستعادة",group:"استمرارية التشغيل",priority:"حرجة",destination:"عامة",description:"تحديد دورية النسخ والاحتفاظ والتشفير والصلاحيات واختبارات الاستعادة وأهداف الاسترجاع.",evidence:"تحتاج مطابقة إعدادات النسخ الفعلية واختبارات الاستعادة"},
 {id:"privacy",name:"خصوصية البيانات وتقليل الاطلاع",group:"الأمن والصلاحيات",priority:"عالية",destination:"عامة",description:"تقييد عرض وتصدير البيانات الشخصية والمالية وفق الدور والغرض والاحتياج.",evidence:"صلاحيات العرض والتصدير موزعة بين الوحدات"},
 {id:"integrations",name:"أمن التكاملات والواجهات البرمجية",group:"التكامل",priority:"عالية",destination:"عامة",description:"حماية مفاتيح الربط والتحقق من التوقيعات والصلاحيات وتسجيل الطلبات والاستجابات ومنع التكرار.",evidence:"تكاملات الفاتورة الإلكترونية موجودة وتحتاج معيارًا موحدًا"},
 {id:"settings-control",name:"حوكمة إعدادات البرنامج",group:"الإدارة",priority:"عالية",destination:"عامة",description:"تحديد من يغير الإعدادات المؤثرة، والتحقق من القيم، وتسجيل التغيير وأثره وإمكانية الرجوع الآمن.",evidence:"محرر السياسات قائم؛ سجل الإصدارات والوصف يحتاجان استكمالًا"},
 {id:"branch-scope",name:"نطاق الفروع والمخازن",group:"حوكمة البيانات",priority:"عالية",destination:"عامة",description:"تحديد نطاق الرؤية والحركة بحسب المنشأة والفرع والمخزن، ومنع تجاوز النطاق عبر التقارير والتصدير.",evidence:"الفرع والمخزن يدخلان في تصفية بعض العمليات"},
 {id:"period-lock",name:"الفترات المالية والتواريخ",group:"المعاملات والاعتمادات",priority:"حرجة",destination:"عامة",description:"منع الترحيل أو التعديل داخل فترة مغلقة، وضبط التاريخ بأثر رجعي والاستثناءات المعتمدة.",evidence:"تحتاج اختبار وجود قفل فترات موحد"},
 {id:"import-export",name:"الاستيراد والتصدير",group:"التقارير والمخرجات",priority:"عالية",destination:"عامة",description:"فحص الملفات قبل الاستيراد، ومعاينة الأخطاء، ومنع التكرار، وتقييد التصدير والطباعة.",evidence:"تصدير CSV وExcel موجود في وحدات متعددة"},
 {id:"sync",name:"المزامنة بين البرنامج والتطبيق",group:"التكامل",priority:"عالية",destination:"عامة",description:"تحديد مصدر الحقيقة وحل التعارضات وإعادة المحاولة وتسجيل حالات فشل المزامنة.",evidence:"تحتاج مراجعة شاملة لمسارات المزامنة"},
 {id:"notifications",name:"الإشعارات والتنبيهات",group:"التشغيل",priority:"متوسطة",destination:"عامة",description:"تحديد الأحداث والمستلمين وقنوات الإرسال والتكرار وحالة القراءة والتصعيد.",evidence:"تحتاج حصرًا موحدًا لمصادر الإشعارات"},
 {id:"sandbox",name:"فصل المعاينة والبيانات التجريبية",group:"استمرارية التشغيل",priority:"حرجة",destination:"عامة",description:"منع أي عملية تجريبية من التأثير على بيانات الإنتاج أو إرسال تكاملات حقيقية دون تصريح.",evidence:"يلزم اختبار الفصل بين بيئة المعاينة والإنتاج"},
 {id:"concurrency",name:"منع تعارض التعديلات المتزامنة",group:"حوكمة البيانات",priority:"عالية",destination:"عامة",description:"اكتشاف تغير السجل منذ فتحه وإيقاف الحفظ المتعارض مع إظهار أحدث نسخة للمستخدم.",evidence:"يلزم توحيد آلية optimistic concurrency"},
 {id:"attachments",name:"إدارة المرفقات",group:"الأمن والصلاحيات",priority:"متوسطة",destination:"عامة",description:"تحديد الأنواع والأحجام والفحص الأمني وحقوق العرض والتنزيل والاحتفاظ بالمرفقات.",evidence:"مرفقات وملفات موجودة في عدة وحدات"},
 {id:"session",name:"الجلسات واستعادة الوصول",group:"الأمن والصلاحيات",priority:"عالية",destination:"برمجية",description:"ضبط انتهاء الجلسة وإبطالها وسحب الصلاحيات بعد إيقاف العضوية وحماية استعادة كلمة المرور.",evidence:"تحتاج مراجعة موحدة لمسارات المصادقة والجلسات"},
 {id:"pricing",name:"أولوية الأسعار والعروض والخصومات",group:"المعاملات والاعتمادات",priority:"عالية",destination:"بيعية",description:"تحديد ترتيب قوائم الأسعار والعروض والخصومات وحدودها وصلاحيات الاستثناء.",evidence:"أولوية العروض وحدود خصم المستخدم موجودة بالفعل"},
 {id:"credit",name:"البيع الآجل وحدود الائتمان",group:"المعاملات والاعتمادات",priority:"عالية",destination:"بيعية",description:"تحديد منع أو تحذير تجاوز حد الائتمان وفترات السداد والاستثناءات وصلاحية اعتمادها.",evidence:"بيانات ائتمان وأرصدة موجودة؛ يلزم التحقق من الإنفاذ"},
 {id:"stock-reservation",name:"حجز المخزون وإتاحته",group:"المعاملات والاعتمادات",priority:"حرجة",destination:"مخزنية",description:"احتساب المتاح بعد الحجوزات وتحرير الحجز عند الإلغاء أو الانتهاء ومنع الصرف المزدوج.",evidence:"حساب المتاح بعد استبعاد الحجوزات مطبق في البيع والتحويل"},
 {id:"stocktake",name:"الجرد وفروق الجرد",group:"المعاملات والاعتمادات",priority:"عالية",destination:"مخزنية",description:"اعتماد الجرد وفروق الكميات والقيمة وتوثيق سبب التسوية وربطها بالمستندات.",evidence:"خيارات الجرد والتقييم موجودة؛ دورة الاعتماد تحتاج مطابقة"},
 {id:"settlement",name:"المقاصة والتسويات المالية",group:"المعاملات والاعتمادات",priority:"عالية",destination:"محاسبية",description:"اشتراط مراجعة واعتماد المقاصة والتسويات والتحقق من الأرصدة وعدم إنشاء قيد مكرر.",evidence:"مسارات مقاصة وتسويات موجودة في أجزاء من البرنامج"},
 {id:"purchase-match",name:"مطابقة الشراء والاستلام والفاتورة",group:"المعاملات والاعتمادات",priority:"عالية",destination:"شرائية",description:"مطابقة أمر الشراء وإذن الاستلام وفاتورة المورد والكميات والأسعار والفروق قبل الاعتماد.",evidence:"يلزم التحقق من اكتمال الربط في دورة المشتريات"},
 {id:"policy-versioning",name:"إصدارات السياسات وسجل تعديلها",group:"الإدارة",priority:"عالية",destination:"عامة",description:"حفظ رقم الإصدار وتاريخ السريان والمراجع والقيم السابقة واللاحقة وسبب التغيير لكل سياسة.",evidence:"غير ظاهر كإدارة إصدارات مكتملة في محرر السياسات الحالي"}
];
const codePolicy=(p:Policy)=>p.category==="تكويدية"||String(p.policy_key||"").startsWith("code_")||String(p.policy_key||"").startsWith("geo_code.")||String(p.policy_key||"").startsWith("category_code.")||String(p.policy_key||"").startsWith("item_code");
const text=(v:any)=>v==null?"":String(v);
const parseObject=(v:any)=>{try{const x=JSON.parse(text(v));return x&&typeof x==="object"&&!Array.isArray(x)?x:null;}catch{return null;}};
export default function ProgramPoliciesWorkspace(){
 const companyId=sessionStorage.getItem("zed-company-id")||"";
 const userId=sessionStorage.getItem("zed-user-id")||"";
 const role=sessionStorage.getItem("zed-member-role")||"viewer";
 const [rows,setRows]=useState<Policy[]>([]),[category,setCategory]=useState("الكل"),[query,setQuery]=useState(""),[columnFilters,setColumnFilters]=useState<Record<string,string>>({});
 const [selected,setSelected]=useState<Policy|null>(null),[selectedOriginal,setSelectedOriginal]=useState<Policy|null>(null),[draft,setDraft]=useState<Policy>({});
 const [loading,setLoading]=useState(true),[saving,setSaving]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState("");
 const [permissionsReady,setPermissionsReady]=useState(false),[canRead,setCanRead]=useState(true),[canEdit,setCanEdit]=useState(false);
 const [lockedCodes,setLockedCodes]=useState<Set<string>>(new Set()),[lockCheckReady,setLockCheckReady]=useState(false);
 const [users,setUsers]=useState<Policy[]>([]);
 const [programSettings,setProgramSettings]=useState<Policy>({});
 const [programName,setProgramName]=useState("زد"),[logoBase64,setLogoBase64]=useState(""),[logoMime,setLogoMime]=useState("");
 const [editMode,setEditMode]=useState(true),[previewOpen,setPreviewOpen]=useState(false),[addOpen,setAddOpen]=useState(false),[newPolicyName,setNewPolicyName]=useState(""),[newPolicyCategory,setNewPolicyCategory]=useState("عامة");
 const load=useCallback(async()=>{
  if(!supabase){setError("اتصال قاعدة البيانات غير مهيأ.");setLoading(false);return;}
  if(!companyId||!userId){setError("جلسة الدخول لا تحتوي على الشركة والمستخدم النشطين.");setLoading(false);return;}
  setLoading(true);setError("");setNotice("");
  try{
   const {data:perms,error:permError}=await supabase.from("erp_user_permissions").select("menu_key,allow_access,can_edit,can_save").eq("company_id",companyId).eq("user_id",userId);
   if(permError)throw permError;
   const keys=["إعدادات عامة::بيانات أساسية::سياسات البرنامج","إدارة البرنامج::بيانات أساسية::إعدادات البرنامج","إعدادات عامة::بيانات أساسية::*","إعدادات عامة::*::*","إدارة البرنامج::بيانات أساسية::*","إدارة البرنامج::*::*"];
   const permission=(perms||[]).find((p:any)=>keys.includes(p.menu_key));
   setCanRead(permission?.allow_access!==false);setCanEdit(["owner","مالك","admin","ادمن","مدير النظام","مدير"].includes(role.trim().toLowerCase()));setPermissionsReady(true);
   if(permission?.allow_access===false)throw new Error("لا تملك صلاحية عرض سياسات البرنامج.");
   const {data,error}=await supabase.from("erp_program_policies").select("*").eq("company_id",companyId).order("category",{ascending:true}).order("policy_code",{ascending:true});
   if(error)throw error;
   const {data:settings,error:settingsError}=await supabase.from("erp_program_settings").select("*").eq("company_id",companyId).maybeSingle();
   if(!settingsError){
    const saved=settings||{};
    setProgramSettings(saved);
    setProgramName(text(saved.program_name)||"زد");
    setLogoBase64(text(saved.logo_base64));
    setLogoMime(text(saved.logo_mime_type));
   }
   let policyRows=(data||[]).filter((p:any)=>!hiddenKeys.has(text(p.policy_key)));
   const reclassified=[
    {key:"governance_migrated.session",name:"الجلسات واستعادة الوصول",category:"برمجية"},
    {key:"governance_migrated.pricing",name:"أولوية الأسعار والعروض والخصومات",category:"بيعية"},
    {key:"governance_migrated.credit",name:"البيع الآجل وحدود الائتمان",category:"بيعية"},
    {key:"governance_migrated.stock_reservation",name:"حجز المخزون وإتاحته",category:"مخزنية"},
    {key:"governance_migrated.stocktake",name:"الجرد وفروق الجرد",category:"مخزنية"},
    {key:"governance_migrated.settlement",name:"المقاصة والتسويات المالية",category:"محاسبية"},
    {key:"governance_migrated.purchase_match",name:"مطابقة الشراء والاستلام والفاتورة",category:"شرائية"}
   ];
   const missing=reclassified.filter((p:any)=>!policyRows.some((r:any)=>text(r.policy_key)===p.key||((text(r.name_ar)===p.name)&&text(r.category)===p.category)));
   if(missing.length&&["owner","مالك","admin","ادمن","مدير النظام","مدير"].includes(role.trim().toLowerCase())){
    try{
     let nextCode=policyRows.reduce((max:number,p:any)=>{const m=text(p.policy_code).match(/^Pol[-_ ]?(\\d{3})$/i);return m?Math.max(max,Number(m[1])):max;},0);
     const inserts=missing.map((p:any)=>({company_id:companyId,policy_code:"Pol"+String(++nextCode).padStart(3,"0"),policy_key:p.key,category:p.category,name_ar:p.name,policy_value:"",is_enabled:true,is_mandatory:false,apply_to_all:true,user_ids:[]}));
     const {data:inserted,error:insertError}=await supabase.from("erp_program_policies").insert(inserts).select("*");
     if(insertError)throw insertError;
     policyRows=[...policyRows,...(inserted||inserts)];
    }catch(migrationError:any){setNotice("تعذر استكمال نقل بعض السياسات: "+(migrationError?.message||String(migrationError)));}
   }
   setRows(policyRows.map((p:any)=>{
    if(p.policy_key==="visual_identity.program_name")return {...p,policy_value:text(settings?.program_name)||"زد"};
    if(p.policy_key==="visual_identity.logo")return {...p,policy_value:settings?.logo_base64?"تم تحديد الشعار":"لم يتم تحديد شعار"};
    return p;
   }));
   const {data:userRows,error:userError}=await supabase.from("erp_users").select("id,user_code,name_ar,employee_id").eq("company_id",companyId).order("name_ar");
   if(!userError){
    const baseUsers=userRows||[],employeeIds=baseUsers.map((u:any)=>u.employee_id).filter(Boolean);
    let employeeMap:Record<string,any>={},branchMap:Record<string,string>={},departmentMap:Record<string,string>={},jobMap:Record<string,string>={};
    if(employeeIds.length){
     const {data:employeeRows}=await supabase.from("erp_employees").select("id,branch_id,administration_id,department_id,job_id").eq("company_id",companyId).in("id",employeeIds);
     const employees=employeeRows||[];
     employeeMap=Object.fromEntries(employees.map((e:any)=>[e.id,e]));
     const branchIds=[...new Set(employees.map((e:any)=>e.branch_id).filter(Boolean))];
     const departmentIds=[...new Set(employees.flatMap((e:any)=>[e.administration_id,e.department_id]).filter(Boolean))];
     const jobIds=[...new Set(employees.map((e:any)=>e.job_id).filter(Boolean))];
     const [branches,depts,jobs]=await Promise.all([
      branchIds.length?supabase.from("erp_branches").select("id,branch_name").eq("company_id",companyId).in("id",branchIds):Promise.resolve({data:[]}),
      departmentIds.length?supabase.from("erp_hr_departments").select("id,name_ar").eq("company_id",companyId).in("id",departmentIds):Promise.resolve({data:[]}),
      jobIds.length?supabase.from("erp_hr_jobs").select("id,name_ar").eq("company_id",companyId).in("id",jobIds):Promise.resolve({data:[]})
     ]);
     branchMap=Object.fromEntries((branches.data||[]).map((x:any)=>[x.id,x.branch_name]));
     departmentMap=Object.fromEntries((depts.data||[]).map((x:any)=>[x.id,x.name_ar]));
     jobMap=Object.fromEntries((jobs.data||[]).map((x:any)=>[x.id,x.name_ar]));
    }
    setUsers(baseUsers.map((u:any)=>{const e=employeeMap[u.employee_id]||{};return {...u,branch_name:branchMap[e.branch_id]||"—",administration_name:departmentMap[e.administration_id]||"—",department_name:departmentMap[e.department_id]||"—",section_name:"—",job_name:jobMap[e.job_id]||"—"};}));
   }
   try{
    const {data:locks,error:lockError}=await supabase.rpc("erp_code_policy_lock_status",{p_company_id:companyId});
    if(lockError)throw lockError;
    setLockedCodes(new Set((Array.isArray(locks)?locks:[]).map((x:any)=>String(x))));
    setLockCheckReady(true);
   }catch{setLockedCodes(new Set(["__ALL_CODE_POLICIES_LOCKED_UNTIL_CHECK__"]));setLockCheckReady(false);}
  }catch(e:any){setError("تعذر تحميل سياسات البرنامج: "+(e?.message||String(e)));setRows([]);}
  finally{setLoading(false);}
 },[companyId,userId,role]);
 useEffect(()=>{void load();},[load]);
 useEffect(()=>{
  const get=(key:string,fallback:any)=>{const row=rows.find(p=>p.policy_key===key);return parseObject(row?.policy_value)||fallback;};
  const root=document.documentElement.style;
  const fontName=(value:any)=>["Tajawal","Kufam","Romman"].includes(text(value))?text(value):"Tajawal";
  const size=(value:any,fallback:number,min=12,max=32)=>Math.min(max,Math.max(min,Number.isFinite(Number(value))?Number(value):fallback));
  const color=(value:any,fallback:string)=>/^#[0-9a-fA-F]{6}$/.test(text(value))?text(value):fallback;
  const main=get("appearance.main_heading",{font:"Tajawal",size:24,color:"#3E007D"});
  const sub1=get("appearance.subheading_1",{font:"Tajawal",size:17,color:"#3E007D"});
  const sub2=get("appearance.subheading_2",{font:"Tajawal",size:15,color:"#3E007D"});
  const sub3=get("appearance.subheading_3",{font:"Tajawal",size:15,color:"#3E007D"});
  const body=get("appearance.body_text",{font:"Tajawal",size:14,color:"#241735"});
  const header=get("appearance.header_text",{font:"Tajawal",size:15,color:"#FFFFFF"});
  root.setProperty("--zed-policy-font","'"+fontName(body.font)+"',sans-serif");
  root.setProperty("--zed-main-font","'"+fontName(main.font)+"',sans-serif");
  root.setProperty("--zed-subheading-font","'"+fontName(sub1.font)+"',sans-serif");
  root.setProperty("--zed-secondary-font","'"+fontName(sub2.font)+"',sans-serif");
  root.setProperty("--zed-screen-title-size",size(main.size,24,22,32)+"px");
  root.setProperty("--zed-title-color",color(main.color,"#3E007D"));
  root.setProperty("--zed-section-title-size",size(sub1.size,17,14,22)+"px");
  root.setProperty("--zed-subheading-size",size(sub2.size,15,12,18)+"px");
  root.setProperty("--zed-table-head-size",size(sub1.size,15,14,18)+"px");
  root.setProperty("--zed-topbar-size",size(header.size,15,12,20)+"px");
  root.setProperty("--zed-table-body-size",size(body.size,14,12,18)+"px");
  root.setProperty("--zed-body-size",size(body.size,14,12,18)+"px");
  root.setProperty("--zed-body-color",color(body.color,"#241735"));
  root.setProperty("--zed-subheading-color",color(sub1.color,"#3E007D"));
  root.setProperty("--zed-secondary-heading-color",color(sub2.color,"#51445C"));
  root.setProperty("--zed-tertiary-heading-color",color(sub3.color,"#51445C"));
  root.setProperty("--zed-header-font","'"+fontName(header.font)+"',sans-serif");
 },[rows]);
 const visible=useMemo(()=>rows.filter((p,index)=>{
  if(category!=="الكل"&&p.category!==category)return false;
  if(query.trim()&&![p.policy_code,p.policy_key,p.name_ar,p.category,p.policy_value].some(v=>text(v).toLowerCase().includes(query.trim().toLowerCase())))return false;
  const cfg=parseObject(p.policy_value)||{},key=text(p.policy_key);
  const prefix=text(cfg.prefix)||(key==="customer_code"?"Cus":key==="item_code"?"Itm":key.startsWith("geo_code.")?({"geo_code.country":"Con","geo_code.governorate":"Gov","geo_code.district":"Dis","geo_code.area":"Rig"}[key]||""):"");
  const digits=key==="customer_code"?Number(cfg.geo_digits??8)+Number(cfg.serial_digits??4):key==="item_code"?Number(cfg.category_digits??8)+Number(cfg.brand_digits??4)+Number(cfg.serial_digits??3):Number(cfg.parent_digits??0)+Number(cfg.digits??0);
  const values=[String(index+1),p.policy_code,p.name_ar||p.policy_key,p.policy_value];
  if(category==="تكويدية")values.push(prefix,prefix?prefix+"0".repeat(Math.max(0,digits-1))+"1":"");
  values.push(p.is_enabled?"مفعّلة":"متوقفة",p.apply_to_all?"كل المستخدمين":"مستخدمون محددون",(p.user_ids||[]).length);
  return values.every((v,n)=>String(v??"").toLowerCase().includes((columnFilters[String(n)]||"").toLowerCase()));
 }),[rows,category,query,columnFilters]);
 const counts=useMemo(()=>Object.fromEntries(categories.map(c=>[c,c==="الكل"?rows.length:c==="حوكمة السياسات"?governancePolicies.length:rows.filter(p=>p.category===c).length])),[rows]);
 const isLocked=(p:Policy)=>{if(!codePolicy(p))return false;const key=text(p.policy_key);return !lockCheckReady||lockedCodes.has("__ALL_CODE_POLICIES_LOCKED_UNTIL_CHECK__")||lockedCodes.has(key);}; // Honor the database lock registry: protect issued-code policies, but allow unlocked policies to use the existing central coding rules.
 const openEditor=(p:Policy)=>{const next={...p,is_mandatory:p.is_mandatory===true,is_enabled:p.is_mandatory===true?true:p.is_enabled===true,apply_to_all:p.is_mandatory===true?true:p.apply_to_all===true,user_ids:p.is_mandatory===true?[]:(Array.isArray(p.user_ids)?p.user_ids:[])};setSelected(p);setSelectedOriginal({...next});setDraft(next);setError("");setNotice("");};
 const closeEditor=()=>{setSelected(null);setSelectedOriginal(null);setDraft({});};
 const update=async():Promise<boolean>=>{
  if(!supabase||!selected)return false;
  if(!canEdit){setError("لا تملك صلاحية تعديل السياسات.");return false;}
  if(isLocked(selected)){setError("سياسة التكويد محمية حاليًا لضمان عدم تغيير الأكواد الصادرة. لم يتم تعديل أي قيمة.");return false;}
  const key=text(selected.policy_key),value=text(draft.policy_value);
  if(key==="visual_identity.program_name"&&!programName.trim()){setError("اسم المشروع مطلوب.");return false;}
  if(key.startsWith("visual_identity.")&&key.endsWith("_color")&&!/^#[0-9a-fA-F]{6}$/.test(value)){setError("قيمة اللون غير صحيحة. استخدم صيغة HEX مثل #FFA015.");return false;}
  if(["appearance.header_text","appearance.main_heading","appearance.subheading_1","appearance.subheading_2","appearance.subheading_3","appearance.body_text","visual_identity.heading_1"].includes(key)){const font=parseObject(value)||{};if(!["Tajawal","Kufam","Romman"].includes(text(font.font)||"Tajawal")){setError("اختر خطًا معتمدًا: Tajawal أو Kufam أو Romman.");return false;}if(!Number.isFinite(Number(font.size))||Number(font.size)<12||Number(font.size)>72){setError("حجم الخط يجب أن يكون بين 12 و72px لضمان وضوح القراءة.");return false;}if(font.color&&!/^#[0-9a-fA-F]{6}$/.test(text(font.color))){setError("لون الخط غير صحيح. استخدم صيغة HEX.");return false;}}
  if(key==="appearance.header_background"||key==="appearance.screen_background"){if(!/^#[0-9a-fA-F]{6}$/.test(value)){setError("أدخل لونًا صحيحًا بصيغة HEX.");return false;}}
  setSaving(true);setError("");setNotice("");
  try{
   if(key==="visual_identity.program_name"||key==="visual_identity.logo"){
    const nextSettings={...programSettings,company_id:companyId,program_name:programName.trim()||"زد",logo_base64:logoBase64||null,logo_mime_type:logoMime||null,updated_at:new Date().toISOString()};
    const {error:settingsError}=await supabase.from("erp_program_settings").upsert(nextSettings,{onConflict:"company_id"});
    if(settingsError)throw settingsError;
    setProgramSettings(nextSettings);
   }
   if(codePolicy(selected)&&json){
    const codeKey=key,cfg=parseObject(draft.policy_value)||{};
    if(codeKey==="customer_code"){
     if(!/^[A-Za-z]{1,10}$/.test(text(cfg.prefix))||Number(cfg.geo_digits)!==8||Number(cfg.serial_digits)<1||Number(cfg.serial_digits)>12)throw new Error("كود العميل يتطلب بادئة صحيحة و8 أرقام جغرافية وتسلسلًا من 1 إلى 12.");
    }else if(codeKey==="item_code"){
     if(!/^[A-Za-z]{3}$/.test(text(cfg.prefix))||Number(cfg.category_digits)!==8||Number(cfg.brand_digits)!==4||Number(cfg.serial_digits)<1||Number(cfg.serial_digits)>8)throw new Error("كود الصنف يحتفظ بـ8 أرقام للفئات (النشاط + 3 مستويات) و4 للبراند، مع بادئة من 3 أحرف وتسلسل من 1 إلى 8.");
    }else if(codeKey.startsWith("code_policy.")||codeKey.startsWith("code_type.")){
     if(!/^[A-Za-z]{3}$/.test(text(cfg.prefix))||Number(cfg.digits)<1||Number(cfg.digits)>12)throw new Error("بادئة الكود يجب أن تكون 3 أحرف إنجليزية وعدد الأرقام من 1 إلى 12.");
    }
    const registryRow=await supabase.from("erp_program_policies").select("id,policy_value").eq("company_id",companyId).eq("policy_key","code_generation_registry").maybeSingle();
    if(registryRow.error)throw registryRow.error;
    if(!registryRow.data)throw new Error("سجل التكويد المركزي غير موجود؛ تم إلغاء الحفظ لحماية الأكواد الحالية.");
    if(registryRow.data){
     let payload=parseObject(registryRow.data.policy_value)||{},types=parseObject(payload.types)||{};
     const legacy:Record<string,string>={"code_policy.employee":"employee","code_policy.user":"user","code_policy.supplier":"supplier","code_policy.representative":"delegate","code_policy.branch":"branch","code_policy.department":"department","code_policy.work_location":"work_location","code_policy.job":"job","code_policy.grade":"grade","code_policy.salary_element":"salary_element"};
     if(codeKey.startsWith("code_type.")){
      const typeKey=codeKey.slice("code_type.".length);types[typeKey]={...(parseObject(types[typeKey])||{}),prefix:cfg.prefix,digits:cfg.digits};
     }else if(legacy[codeKey]){
      const typeKey=legacy[codeKey];types[typeKey]={...(parseObject(types[typeKey])||{}),prefix:cfg.prefix,digits:cfg.digits};
     }else if(codeKey==="customer_code"){
      types.customer={...(parseObject(types.customer)||{}),prefix:cfg.prefix,digits:cfg.serial_digits,serial_digits:cfg.serial_digits,geo_digits:8,fields:[{name:"كود الدولة والمحافظة والحي/المركز والمنطقة بدون حروف",digits:8},{name:"تسلسل العميل",digits:cfg.serial_digits}]};
     }else if(codeKey==="item_code"){
      payload.item_prefix=cfg.prefix;payload.item_segments={...(parseObject(payload.item_segments)||{}),main:2,sub:2,secondary:2,serial:cfg.serial_digits};
     }
     payload.types=types;
     const {error:registryError}=await supabase.from("erp_program_policies").update({policy_value:JSON.stringify(payload),updated_at:new Date().toISOString()}).eq("id",registryRow.data.id).eq("company_id",companyId);
     if(registryError)throw registryError;
    }
   }
   const mandatory=draft.is_mandatory===true;
   const {data,error}=await supabase.from("erp_program_policies").update({name_ar:text(draft.name_ar).trim()||text(selected.name_ar),policy_value:key==="visual_identity.program_name"?programName.trim():key==="visual_identity.logo"?(logoBase64?"تم تحديد الشعار":""):value,is_mandatory:mandatory,is_enabled:mandatory?true:draft.is_enabled===true,apply_to_all:mandatory?true:draft.apply_to_all===true,user_ids:mandatory?[]:(Array.isArray(draft.user_ids)?draft.user_ids:[]),updated_at:new Date().toISOString()}).eq("id",selected.id).eq("company_id",companyId).select("id").single();
   if(error)throw error;if(!data)throw new Error("لم يؤكد النظام حفظ السياسة.");
   setNotice("تم حفظ السياسة بنجاح في قاعدة البيانات المشتركة.");
   await load();closeEditor();return true;
  }catch(e:any){setError("فشل حفظ السياسة: "+(e?.message||String(e)));return false;}
  finally{setSaving(false);}
 };
 const addPolicy=async()=>{
  if(!supabase||!canEdit||!newPolicyName.trim())return;
  const maxCode=rows.reduce((max,p)=>{const match=text(p.policy_code).match(/^Pol[-_ ]?(\d{3})$/i);return match?Math.max(max,Number(match[1])):max;},0);
  if(maxCode>=999){setError("وصلت السياسات إلى الحد الأقصى للأكواد Pol999.");return;}
  const code="Pol"+String(maxCode+1).padStart(3,"0"),key="custom_policy."+code.toLowerCase();
  setSaving(true);setError("");
  try{
   const {error:insertError}=await supabase.from("erp_program_policies").insert({company_id:companyId,policy_code:code,policy_key:key,category:newPolicyCategory,name_ar:newPolicyName.trim(),policy_value:"",is_enabled:true,is_mandatory:false,apply_to_all:true,user_ids:[]});
   if(insertError)throw insertError;
   setNotice("تمت إضافة السياسة "+code+" بنجاح.");setAddOpen(false);setNewPolicyName("");await load();
  }catch(e:any){setError("تعذر إضافة السياسة: "+(e?.message||String(e)));}
  finally{setSaving(false);}
 };
 const displayPolicyCode=(p:Policy)=>{const raw=text(p.policy_code).replace(/[-_ ]/g,"");const m=raw.match(/^pol(\d{3})$/i);return m?"Pol"+m[1]:text(p.policy_code)||"—";};
 const cleanPolicyName=(value:any)=>text(value).replace(/\s*\([^)]*يرث[^)]*\)/g,"").replace(/\s*[-–—:،]?\s*يرث\b.*$/i,"").replace(/\s{2,}/g," ").replace(/[\s،:؛-]+$/g,"").trim();
 const fieldLabel=(p:Policy)=>cleanPolicyName(p.name_ar)||p.policy_key||"سياسة بدون اسم";
 const codeDetails=(p:Policy)=>{
  const key=text(p.policy_key),cfg=parseObject(p.policy_value)||{};
  if(key==="customer_code")return {prefix:text(cfg.prefix)||"Cus",structure:`${cfg.geo_digits??8} أرقام جغرافية + ${cfg.serial_digits??4} تسلسلية`,example:`${text(cfg.prefix)||"Cus"}000000000001`};
  if(key==="item_code")return {prefix:text(cfg.prefix)||"Itm",structure:`${cfg.category_digits??8} أرقام فئات + ${cfg.brand_digits??4} للبراند + ${cfg.serial_digits??3} للتسلسل`,example:`${text(cfg.prefix)||"Itm"}${"0".repeat(Math.max(0,Number(cfg.category_digits??8)+Number(cfg.brand_digits??4)+Number(cfg.serial_digits??3)-1))}1`};
  if(key.startsWith("geo_code.")||key.startsWith("category_code.")||key==="brand_code"){
   const own=Number(cfg.digits??(key==="brand_code"?4:2)),parent=Number(cfg.parent_digits??0),prefix=text(cfg.prefix);
   return {prefix,structure:parent?`${parent} موروثة + ${own} خاصة`:`${own} أرقام`,example:prefix+"0".repeat(Math.max(0,parent+own-1))+"1"};
  }
  if(key.startsWith("code_policy.")||key.startsWith("code_type.")){
   const prefix=text(cfg.prefix),digits=Number(cfg.digits??3);
   return {prefix,structure:`${digits} أرقام تسلسلية`,example:prefix+"0".repeat(Math.max(0,digits-1))+"1"};
  }
  return null;
 };
 const exportExcel=()=>{
  const headers=["م","كود السياسة","اسم السياسة","القيمة","الحالة","نطاق التطبيق","عدد المستخدمين"];
  const lines=[headers,...visible.map((p,i)=>[String(i+1),text(p.policy_code),fieldLabel(p),text(p.policy_value),p.is_enabled?"مفعلة":"متوقفة",p.apply_to_all?"كل المستخدمين":"مستخدمون محددون",String((p.user_ids||[]).length)])];
  const html="<html><head><meta charset='utf-8'></head><body><table border='1'>"+lines.map(row=>"<tr>"+row.map(v=>"<td>"+String(v).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;")+"</td>").join("")+"</tr>").join("")+"</table></body></html>";
  const url=URL.createObjectURL(new Blob([html],{type:"application/vnd.ms-excel;charset=utf-8"}));
  const a=document.createElement("a");a.href=url;a.download="zed_Program_Policies.xls";a.click();URL.revokeObjectURL(url);
 };
 const printPolicies=()=>window.print();
 const updateInlineCodeConfig=async(p:Policy,patch:Record<string,any>)=>{
  if(!canEdit||isLocked(p))return;
  const cfg=parseObject(p.policy_value)||{};
  const next={...cfg,...patch};
  await updatePolicyFlags(p,{policy_value:JSON.stringify(next)});
 };
 const inheritanceOptions=(p:Policy)=>{
  const key=text(p.policy_key).toLowerCase(),name=cleanPolicyName(p.name_ar);
  const has=(...terms:string[])=>terms.some(term=>key.includes(term)||name.includes(term));
  const make=(items:Array<[string,string,number]>)=>[{v:"none",l:"بدون مستوي",n:0},{v:"previous",l:"مستوي سابق",n:-1},...items.map(([v,l,n])=>({v,l,n}))];
  const geo=[["activity","نشاط",2],["country","دولة",5],["governorate","محافظة",7],["district","حي او مركز",9],["village","منطقة او قرية",11]] as Array<[string,string,number]>;
  const general=[["activity","نشاط",2],["company","شركة",4],["administration","ادارة",6],["department","قسم",8],...geo] as Array<[string,string,number]>;
  if(key.startsWith("geo_code.")||has("البيانات الجغرافية","كود الدولة","كود المحافظة","كود الحي","كود المنطقة","المحافظات","مراكز وأحياء","مناطق وقرى"))return make(geo);
  if(key==="customer_code"||has("customer","العملاء","عميل"))return make([["activity","نشاط",2],["classification","تصنيف",4],["country","دولة",7],["governorate","محافظة",9],["district","حي او مركز",11],["village","منطقة او قرية",13]]);
  if(key.includes("employee")||has("الموظفين","موظف"))return make([["activity","نشاط",2],["company","شركة",4],["administration","ادارة",6],["department","قسم",8],["work_location","موقع عمل",10],["job","وظيفة",12],["job_title","مسمي وظيفي",14],["country","دولة",17],["governorate","محافظة",19],["district","حي او مركز",21],["village","منطقة او قرية",23]]);
  if(key.includes("administration")||has("الادارة","ادارة"))return make([["activity","نشاط",2],["company","شركة",4],["country","دولة",7],["governorate","محافظة",9],["district","حي او مركز",11],["village","منطقة او قرية",13]]);
  if(key.includes("department")||has("القسم","قسم"))return make([["activity","نشاط",2],["company","شركة",4],["administration","ادارة",6],["country","دولة",9],["governorate","محافظة",11],["district","حي او مركز",13],["village","منطقة او قرية",15]]);
  if(key.includes("work_location")||has("موقع العمل","موقع عمل"))return make([["activity","نشاط",2],["company","شركة",4],["administration","ادارة",6],["department","قسم",8],["country","دولة",11],["governorate","محافظة",13],["district","حي او مركز",15],["village","منطقة او قرية",17]]);
  if(key.includes("supplier")||has("الموردين","مورد"))return make([["activity","نشاط",2],["company","شركة",4],["administration","ادارة",6],["classification","تصنيف",8],["country","دولة",11],["governorate","محافظة",13],["district","حي او مركز",15],["village","منطقة او قرية",17]]);
  if(key.includes("user_type")||has("انواع المستخدمين","نوع مستخدم"))return make([["activity","نشاط",2],["company","شركة",4],["administration","ادارة",6],["department","قسم",8],["user_type","نوع مستخدم",10],["country","دولة",13],["governorate","محافظة",15],["district","حي او مركز",17],["village","منطقة او قرية",19]]);
  if(key.includes("sales_representative")||key.includes("sales_rep")||key.includes("representative_type")||has("مندوب بيع","نوع مندوب","مندوب"))return make([["activity","نشاط",2],["company","شركة",4],["administration","ادارة",6],["department","قسم",8],["employee","موظف",10],["job","وظيفة",12],["job_title","مسمي وظيفي",14],["representative_type","نوع مندوب",16],["country","دولة",19],["governorate","محافظة",21],["district","حي او مركز",23],["village","منطقة او قرية",25]]);
  if(key.startsWith("category_code.")||key==="item_code"||key==="brand_code"||key.includes("brand_group")||has("فئة","الصنف","الاصناف","براند","مجموعة البراند"))return make([["activity","نشاط",2],["main_category","فئة رئيسية",4],["subcategory","فئة فرعية",6],["secondary_category","فئة ثانوية",8],["brand_group","مجموعة البراند",10],["brand","براند",12]]);
  if(key.includes("activity")||key.includes("company")||key.includes("branch")||key.includes("warehouse")||key.includes("storage")||has("النشاط","شركة","فرع","مخزن","موقع التخزين"))return make([["activity","نشاط",2],["company","شركة",4],["branch","فرع",6],["warehouse","مخزن",8]]);
  return make(general);
 };
 const updatePolicyFlags=async(p:Policy,patch:Record<string,any>)=>{
  if(!supabase||!canEdit)return;
  const mandatory=patch.is_mandatory===true||(patch.is_mandatory===undefined&&p.is_mandatory===true);
  const values={...patch,...(mandatory?{is_mandatory:true,is_enabled:true,apply_to_all:true,user_ids:[]}:{}) ,updated_at:new Date().toISOString()};
  const {error:saveError}=await supabase.from("erp_program_policies").update(values).eq("id",p.id).eq("company_id",companyId);
  if(saveError){setError("تعذر تحديث السياسة: "+saveError.message);return;}
  setRows(old=>old.map(row=>row.id===p.id?{...row,...values}:row));
 };
 const valueKind=(p:Policy)=>{const key=text(p.policy_key);if(codePolicy(p)&&parseObject(p.policy_value))return "codeConfig";if(key==="visual_identity.program_name")return "programName";if(key==="visual_identity.logo")return "logo";if(["appearance.header_text","appearance.main_heading","appearance.subheading_1","appearance.subheading_2","appearance.subheading_3","appearance.body_text","visual_identity.heading_1"].includes(key))return "fontStyle";if(key==="ui_layout_standard")return "layout";if(key==="appearance.dark_mode")return "boolean";if(key==="appearance.theme_preset")return "theme";if(key==="appearance.language")return "language";if(key==="appearance.header_background"||key==="appearance.screen_background"||key.startsWith("visual_identity.")&&key.endsWith("_color"))return "color";if(["inventory_valuation","inventory_count","depreciation","inventory.stocktake.valuation_basis","trader_market.story_duration_unit"].includes(key))return "choice";return "text";};
 const optionsFor=(p:Policy)=>{const k=text(p.policy_key);if(k==="appearance.theme_preset")return ["glossy","classic"];if(k==="appearance.language")return ["العربية","الإنجليزية"];if(k==="inventory_valuation")return ["المتوسط المرجح","الوارد أولاً صادر أولاً (FIFO)","التحديد المحدد"];if(k==="inventory_count")return ["الجرد المستمر","الجرد الدوري"];if(k==="depreciation")return ["القسط الثابت","القسط المتناقص","وحدات الإنتاج"];if(k==="inventory.stocktake.valuation_basis")return ["sale","purchase"];if(k==="trader_market.story_duration_unit")return ["دقيقة","ساعة"];return [];};
 const json=parseObject(draft.policy_value);
 const setJson=(key:string,value:any)=>setDraft((old:Policy)=>{const obj=parseObject(old.policy_value)||{};return {...old,policy_value:JSON.stringify({...obj,[key]:value})};});
 const s:Record<string,any>={};
 return <section className="program-policies" dir="rtl">
  <style>{`
  .program-policies{color:#241735;display:flex;flex-direction:column;gap:14px;min-width:0}.pp-head{display:flex;align-items:center;gap:13px;padding:18px 20px;border:1px solid #eadff4;border-radius:18px;background:linear-gradient(120deg,#fff 0%,#faf6ff 100%)}.pp-head-icon{width:46px;height:46px;border-radius:14px;background:#3E007D;color:#fff;display:grid;place-items:center}.pp-head h2{margin:0;color:#3E007D;font-size:22px;font-weight:900}.pp-head p{margin:4px 0 0;color:#756984;font-size:13px}.pp-count{margin-inline-start:auto;display:flex;align-items:center;gap:7px;color:#3E007D;font-weight:800;white-space:nowrap}.pp-alert,.pp-notice{display:flex;align-items:center;gap:8px;padding:10px 13px;border-radius:10px;font-size:13px}.pp-alert{background:#fff1ef;color:#a52b20}.pp-notice{background:#eefaf2;color:#176b38}.pp-toolbar{display:flex;gap:10px;align-items:center;flex-wrap:wrap}.pp-search{display:flex;align-items:center;gap:8px;flex:1;min-width:210px;background:#fff;border:1px solid #e7ddec;border-radius:10px;padding:0 12px;height:42px}.pp-search input{border:0;outline:0;flex:1;min-width:0;font:inherit}.pp-refresh,.pp-btn{height:40px;border:1px solid #e5d9ec;border-radius:10px;background:#fff;color:#49345d;padding:0 13px;display:inline-flex;align-items:center;justify-content:center;gap:7px;font:inherit;cursor:pointer}.pp-tabs{display:flex;gap:7px;overflow-x:auto;padding:2px 0 6px;scrollbar-width:thin}.pp-tab{border:1px solid #e8ddec;border-radius:999px;background:#fff;padding:9px 14px;white-space:nowrap;color:#5b4a69;font:inherit;cursor:pointer}.pp-tab.active{background:#3E007D;color:#fff;border-color:#3E007D}.pp-tab small{margin-inline-start:7px;opacity:.75}.pp-list{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,330px),1fr));gap:10px}.pp-card{border:1px solid #eadff0;border-radius:13px;background:#fff;padding:13px;display:flex;flex-direction:column;gap:9px;min-width:0}.pp-card-top{display:flex;align-items:flex-start;gap:8px}.pp-card h3{margin:0;font-size:14px;color:#38234e;line-height:1.6}.pp-card code{font-size:12px;color:#51445C;direction:ltr;overflow-wrap:anywhere}.pp-card-value{background:#faf8fc;border-radius:8px;padding:8px 10px;color:#655574;font-size:12px;white-space:pre-wrap;overflow-wrap:anywhere;max-height:76px;overflow:hidden}.pp-card-foot{display:flex;align-items:center;gap:7px;flex-wrap:wrap;font-size:12px;color:#51445C}.pp-state{border-radius:999px;padding:4px 8px;background:#f1edf5}.pp-state.on{background:#eaf8ef;color:#237445}.pp-state.off{background:#fff1ef;color:#a33a31}.pp-state.lock{background:#fff5e5;color:#8a5a10}.pp-edit{margin-inline-start:auto;border:0;background:#f4edf9;color:#3E007D;border-radius:8px;padding:7px 10px;display:flex;align-items:center;gap:6px;font:inherit;cursor:pointer}.pp-edit:disabled{opacity:.45;cursor:not-allowed}.pp-empty{padding:34px;text-align:center;color:#84758f;background:#faf8fc;border-radius:12px}.pp-editor{border:1px solid #d8c5e7;border-radius:16px;background:#fff;padding:16px;display:flex;flex-direction:column;gap:13px;box-shadow:0 12px 35px #3e007d12}.pp-editor-head{display:flex;align-items:center;gap:10px}.pp-editor-head h3{margin:0;color:#3E007D;font-size:17px}.pp-editor-head button{margin-inline-start:auto;border:0;background:#f5effb;border-radius:8px;padding:7px;cursor:pointer}.pp-fields{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}.pp-field{display:flex;flex-direction:column;gap:6px;min-width:0}.pp-field.full{grid-column:1/-1}.pp-field label{font-size:12px;font-weight:800;color:#574365}.pp-field input,.pp-field select,.pp-field textarea{width:100%;box-sizing:border-box;border:1px solid #e3d8ea;border-radius:9px;padding:10px 11px;font:inherit;color:#38244c;background:#fff;min-height:40px}.pp-field textarea{min-height:90px;resize:vertical}.pp-color{display:flex;gap:9px;align-items:center}.pp-color input[type=color]{width:52px;padding:3px;min-height:40px}.pp-toggle{display:flex;gap:8px;align-items:center;font-size:13px;color:#4e3b5d}.pp-toggle input{accent-color:#3E007D;width:17px;height:17px}.pp-meta{display:flex;gap:14px;flex-wrap:wrap;color:#7d6c89;font-size:11px}.pp-meta code{direction:ltr}.pp-actions{display:flex;gap:8px;justify-content:flex-start}.pp-save{background:#3E007D;color:#fff;border:0;border-radius:10px;padding:10px 18px;font:inherit;font-weight:800;display:flex;align-items:center;gap:8px;cursor:pointer}.pp-save:disabled{opacity:.5;cursor:not-allowed}.pp-row-editing{background:#fbf8ff}.pp-row-value-editor{width:100%;min-width:150px;min-height:38px;box-sizing:border-box;border:1px solid #bda6d0;border-radius:7px;padding:7px 9px;font:inherit;color:#38244c;background:#fff;resize:vertical}.pp-row-code-editor{min-width:280px}.pp-row-scope{display:flex;align-items:center;gap:6px;white-space:nowrap}.pp-row-users{display:flex;flex-direction:column;gap:4px;max-height:115px;min-width:140px;overflow:auto;padding:6px;border:1px solid #e8ddec;border-radius:7px;background:#fff}.pp-row-users label{display:flex;align-items:center;gap:5px;font-size:10px;white-space:nowrap}.pp-row-users input{accent-color:#3E007D}.pp-row-scope input{accent-color:#3E007D}.pp-row-actions{display:flex;align-items:center;gap:5px;white-space:nowrap}.pp-row-save,.pp-row-cancel{display:inline-flex;align-items:center;gap:5px;border:0;border-radius:7px;padding:7px 9px;font:inherit;font-size:11px;cursor:pointer}.pp-row-save{background:#3E007D;color:#fff}.pp-row-cancel{background:#f1edf5;color:#584568}.pp-row-save:disabled,.pp-row-cancel:disabled{opacity:.5;cursor:not-allowed}.pp-inline-code-readonly .pp-inline-code-row>span{display:inline-flex;padding:5px 7px;border:1px solid #e7ddec;border-radius:6px;background:#fff;font-size:11px;color:#4f3b60}.pp-code-editor{display:grid;grid-template-columns:minmax(0,1fr);gap:9px;padding:12px;border:1px solid #e7d9ef;border-radius:12px;background:#fbf9fd}.pp-code-editor>div:not(.pp-code-segment-preview):not(.pp-code-preview){display:grid;grid-template-columns:minmax(125px,180px) minmax(0,1fr);align-items:center;gap:10px;min-width:0}.pp-code-editor>div>label{margin:0;color:#574365;font-size:12px;font-weight:800}.pp-code-editor>div>input,.pp-code-editor>div>select{min-width:0;width:100%;height:38px;min-height:38px;padding:6px 10px;border:1px solid #d9c9e4;border-radius:8px;background:#fff;color:#38244c;font:inherit;font-size:13px;outline:none;transition:border-color .16s,box-shadow .16s}.pp-code-editor>div>input:focus,.pp-code-editor>div>select:focus{border-color:#3E007D;box-shadow:0 0 0 3px #3e007d14}.pp-code-editor>div>input[readonly]{background:#f2eef5;color:#6f607b}.pp-code-segment-preview{display:flex;align-items:center;gap:12px;flex-wrap:wrap;padding:10px 12px;border:1px solid #e5d9ec;border-radius:9px;background:#f5f0f9}.pp-code-segment-preview>b,.pp-code-preview>b{color:#3E007D;font-size:12px;white-space:nowrap}.pp-code-segment-preview>div{display:flex;align-items:center;gap:8px;flex-wrap:wrap;min-width:0}.pp-code-segment-preview code{display:inline-flex;align-items:center;min-height:30px;padding:4px 10px;border:1px solid #dfd0e9;border-radius:7px;background:#fff;color:#3E007D;font-family:ui-monospace,Consolas,monospace;font-size:12px;direction:ltr}.pp-code-segment-preview strong{color:#FFA015;font-size:17px;line-height:1}.pp-code-preview{display:grid;grid-template-columns:auto minmax(0,1fr);align-items:center;gap:7px 12px;padding:11px 12px;border:1px solid #d8c5e7;border-right:4px solid #3E007D;border-radius:9px;background:#fff}.pp-code-preview>b{color:#3E007D;font-size:12px}.pp-code-preview>code{justify-self:start;display:inline-flex;align-items:center;min-height:32px;padding:4px 12px;border-radius:7px;background:#3E007D;color:#fff;font-family:ui-monospace,Consolas,monospace;font-size:14px;font-weight:800;direction:ltr;letter-spacing:.4px}.pp-code-preview>small{grid-column:1/-1;color:#80718c;font-size:10px;line-height:1.6}.pp-field input:disabled,.pp-field select:disabled{background:#f3f0f5;color:#857990;cursor:not-allowed}@media(max-width:680px){.pp-code-editor{padding:9px}.pp-code-editor>div:not(.pp-code-segment-preview):not(.pp-code-preview){grid-template-columns:1fr;gap:5px}.pp-code-segment-preview{align-items:flex-start;flex-direction:column}.pp-code-preview{grid-template-columns:1fr}.pp-code-preview>code{justify-self:stretch;justify-content:center}}@media(max-width:680px){.pp-head{padding:13px}.pp-head h2{font-size:18px}.pp-count{font-size:11px}.pp-fields{grid-template-columns:1fr}.pp-editor{padding:12px}.pp-list{grid-template-columns:1fr}}`}</style>
  <header className="pp-head"><div className="pp-head-icon"><SlidersHorizontal size={23}/></div><div><h2>سياسات البرنامج</h2><p>إدارة إعدادات التشغيل والتكويد والهوية والصلاحيات</p></div><div className="pp-count"><Database size={16}/>{rows.length.toLocaleString("ar-EG")} سياسة</div></header>
  {error&&<div className="pp-alert"><AlertTriangle size={16}/>{error}</div>}{notice&&<div className="pp-notice"><CheckCircle2 size={16}/>{notice}</div>}
  <div className="pp-toolbar"><label className="pp-search"><Search size={16}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="ابحث باسم السياسة أو الكود أو القيمة"/></label><button className="pp-add" disabled={!canEdit} onClick={()=>setAddOpen(true)}><Plus size={15}/> إضافة</button><button className="pp-refresh" onClick={()=>void load()} disabled={loading}><RefreshCw size={15}/> تحديث</button></div>
  <nav className="pp-tabs" aria-label="تصنيفات سياسات البرنامج">{categories.map(c=><button key={c} className={"pp-tab"+(category===c?" active":"")} onClick={()=>{setCategory(c);setSelected(null);}}>{c}<small>{counts[c]||0}</small></button>)}</nav>
  {category==="حوكمة السياسات"?<section className="pp-governance">
    <div className="pp-governance-intro"><div><h3>حوكمة السياسات ومصفوفة الفجوات</h3><p>سجل مراجعة يفرق بين السياسات الموجودة في تبويباتها، والقواعد التي لها شواهد تنفيذية، والسياسات المقترحة التي تحتاج اعتمادًا واختبارًا.</p></div><span>مراجعة 18 ديسمبر 2026</span></div>
    <div className="pp-governance-stats"><article><b>{rows.length.toLocaleString("ar-EG")}</b><span>سياسة مسجلة حاليًا</span></article><article><b>{governancePolicies.length.toLocaleString("ar-EG")}</b><span>موضوعًا ضمن سجل الحوكمة</span></article><article><b>{governancePolicies.filter(p=>p.evidence.includes("موجود")||p.evidence.includes("مطبق")||p.evidence.includes("مطبقة")).length.toLocaleString("ar-EG")}</b><span>موضوعًا له شواهد أو إعدادات قائمة</span></article></div>
    <div className="pp-governance-note"><ShieldCheck size={17}/><span>هذا السجل توثيقي ولا يفعّل قواعد تشغيلية من تلقاء نفسه. لا تُعد السياسة مطبقة بالكامل إلا بعد ربطها بالتنفيذ واختبارها على الشاشات والخادم.</span></div>
    <div className="pp-governance-list">{governancePolicies.filter(p=>!query.trim()||[p.name,p.group,p.destination,p.description,p.evidence].join(" ").toLowerCase().includes(query.trim().toLowerCase())).map((p,i)=><article className="pp-governance-card" key={p.id}>
     <div className="pp-governance-card-head"><span className="pp-governance-number">{i+1}</span><div><h4>{p.name}</h4><small>{p.group} · مكان التوثيق: {p.destination}</small></div><span className={"pp-governance-priority "+(p.priority==="حرجة"?"critical":p.priority==="عالية"?"high":"normal")}>{p.priority}</span></div>

     <div className="pp-governance-card-foot"><span>تصنيف الإجراء: {p.destination==="عامة"?"سياسة عامة أو إحالة":"استكمال في التبويب المتخصص"}</span><button type="button" onClick={()=>{setCategory(p.destination);setQuery("");window.scrollTo({top:0,behavior:"smooth"});}}>فتح التبويب المختص</button></div>
    </article>)}</div>
    <p className="pp-governance-footnote">تنبيه تدقيقي: الشواهد البرمجية لا تثبت وحدها أن القاعدة مطبقة في كل المسارات أو مفعّلة في بيانات المنشأة. يلزم اختبار وظيفي وأمني ومطابقة سجلات المنشأة قبل اعتماد حالة «مطبقة بالكامل».</p>
   </section>:loading?<div className="pp-empty">جارٍ تحميل السياسات المحفوظة...</div>:!canRead?<div className="pp-empty">لا تملك صلاحية عرض هذه الشاشة.</div>:visible.length===0?<div className="pp-empty">لا توجد سياسات مطابقة.</div>:<div className="pp-table-wrap"><table className="pp-table"><thead><tr><th className="pp-no-col">م</th><th className="pp-code-col">كود سياسة</th><th>بيانات السياسة</th><th>القيمة / التركيب</th>{category==="تكويدية"&&}<th className="pp-mandatory-col">إلزامي</th><th className="pp-activation-col">تفعيل</th><th className="pp-scope-col">نطاق المستخدمين</th><th className="pp-action-col">الإجراء</th></tr></thead><tbody>{visible.map((p,i)=>{const details=codeDetails(p),editing=selected?.id===p.id,working=editing?draft:p,cfg=parseObject(working.policy_value)||{},opts=inheritanceOptions(p),inherit=text(cfg.inherit_from)||"none";return <tr key={p.id} className={editing?"pp-row-editing":""}>
<td>{i+1}</td>
<td className="pp-code-cell" dir="ltr">{displayPolicyCode(p)}</td>
<td>{editing?<input className="pp-row-value-editor" aria-label="بيانات السياسة" value={cleanPolicyName(working.name_ar)} onChange={e=>setDraft(x=>({...x,name_ar:e.target.value}))}/>:<strong>{fieldLabel(p)}</strong>}</td>
<td className="pp-value-cell">
{editing?codePolicy(p)&&details&&!["customer_code","item_code"].includes(text(p.policy_key))?<div className="pp-inline-code pp-row-code-editor" dir="rtl">
<div className="pp-inline-code-row"><input aria-label="البادئة" dir="ltr" maxLength={5} value={text(cfg.prefix)} disabled={isLocked(p)} onChange={e=>setDraft(x=>({...x,policy_value:JSON.stringify({...cfg,prefix:e.target.value.toUpperCase()})}))}/><b>+</b><select aria-label="يرث الأرقام من" value={opts.some(o=>o.v===inherit)?inherit:"none"} disabled={isLocked(p)} onChange={e=>{const opt=opts.find(o=>o.v===e.target.value)||opts[0];setDraft(x=>({...x,policy_value:JSON.stringify({...cfg,inherit_from:opt.v,parent_digits:opt.n<0?Number(cfg.parent_digits??0):opt.n})}));}}>{opts.map(o=><option key={o.v} value={o.v}>{o.l}</option>)}</select><b>+</b><input aria-label="أرقام التسلسل" type="number" min="1" max="12" value={Number(cfg.digits??3)} disabled={isLocked(p)} onChange={e=>setDraft(x=>({...x,policy_value:JSON.stringify({...cfg,digits:Math.max(1,Math.min(12,Number(e.target.value)||1))})}))}/></div>
</div>
:<textarea className="pp-row-value-editor" aria-label={"قيمة "+fieldLabel(p)} value={text(working.policy_value)} onChange={e=>setDraft(x=>({...x,policy_value:e.target.value}))} disabled={isLocked(p)}/>
:details&&codePolicy(p)&&!["customer_code","item_code"].includes(text(p.policy_key))?(()=>{const c=parseObject(p.policy_value)||{};return <div className="pp-inline-code pp-inline-code-readonly"><div className="pp-inline-code-row"><span dir="ltr">{text(c.prefix)||"—"}</span><b>+</b><span>{text(c.inherit_from)||"بدون توريث"}</span><b>+</b><span>{Number(c.digits??3)} أرقام تسلسل</span></div></div>})():details?details.structure:(text(p.policy_value)||"—")}
</td>

<td className="pp-check-cell"><input aria-label={"إلزامي "+fieldLabel(p)} type="checkbox" checked={working.is_mandatory===true} disabled={!editing||!canEdit} onChange={e=>setDraft(x=>({...x,is_mandatory:e.target.checked,is_enabled:e.target.checked?true:x.is_enabled,apply_to_all:e.target.checked?true:x.apply_to_all,user_ids:e.target.checked?[]:(x.user_ids||[])}))}/></td>
<td className="pp-activation-cell"><button className={"pp-toggle-icon "+(working.is_enabled?"on":"off")} title={working.is_enabled?"إيقاف السياسة":"تفعيل السياسة"} aria-label={working.is_enabled?"إيقاف السياسة":"تفعيل السياسة"} disabled={!editing||!canEdit||working.is_mandatory===true} onClick={()=>setDraft(x=>({...x,is_enabled:!x.is_enabled}))}>{working.is_enabled?<ToggleRight size={25}/>:<ToggleLeft size={25}/>}</button></td>
<td className="pp-scope-cell"><div className="pp-scope-control">{editing?<><label className="pp-row-scope"><input type="checkbox" checked={working.apply_to_all===true||working.is_mandatory===true} disabled={working.is_mandatory===true} onChange={e=>setDraft(x=>({...x,apply_to_all:e.target.checked,user_ids:e.target.checked?[]:(x.user_ids||[])}))}/> كل المستخدمين</label>{!working.apply_to_all&&working.is_mandatory!==true&&<div className="pp-row-users">{users.map(u=><label key={u.id}><input type="checkbox" checked={(working.user_ids||[]).includes(u.id)} onChange={e=>setDraft(x=>({...x,user_ids:e.target.checked?[...(x.user_ids||[]),u.id]:(x.user_ids||[]).filter((id:string)=>id!==u.id)}))}/>{u.name_ar||u.user_code}</label>)}</div>}</>:<span>{working.apply_to_all||working.is_mandatory?"كل المستخدمين":(working.user_ids||[]).length+" مستخدم محدد"}</span>}</div></td>
<td className="pp-action-cell">{editing?<div className="pp-row-actions"><button className="pp-row-save" disabled={saving||!canEdit||isLocked(p)} onClick={()=>void update()}><Save size={15}/> حفظ</button><button className="pp-row-cancel" disabled={saving} onClick={closeEditor}>إلغاء</button></div>:<button className="pp-edit-icon" title={isLocked(p)?"محمية بعد بدء التكويد ولا يمكن التعديل":"تعديل"} aria-label={isLocked(p)?"محمية بعد بدء التكويد ولا يمكن التعديل":"تعديل "+fieldLabel(p)} disabled={!canEdit||isLocked(p)||!!selected} onClick={()=>openEditor(p)}><Pencil size={16}/></button>}</td></tr>})}</tbody></table></div>}
  {addOpen&&<div className="pp-modal-backdrop" onClick={()=>setAddOpen(false)}><div className="pp-preview-modal pp-add-modal" onClick={e=>e.stopPropagation()}><div className="pp-editor-head"><h3>إضافة سياسة جديدة</h3><button onClick={()=>setAddOpen(false)} aria-label="إغلاق"><X size={17}/></button></div><div className="pp-field"><label>اسم السياسة</label><input autoFocus value={newPolicyName} onChange={e=>setNewPolicyName(e.target.value)} placeholder="اكتب اسم السياسة"/></div><div className="pp-field"><label>تصنيف السياسة</label><select value={newPolicyCategory} onChange={e=>setNewPolicyCategory(e.target.value)}>{categories.filter(c=>c!=="الكل").map(c=><option key={c}>{c}</option>)}</select></div><div className="pp-meta"><span>سيتم إنشاء كود تلقائي بالصيغة <b dir="ltr">Pol + 3 digits</b></span></div><div className="pp-actions"><button className="pp-save" disabled={saving||!newPolicyName.trim()} onClick={()=>void addPolicy()}><Plus size={15}/> إضافة</button><button className="pp-btn" onClick={()=>setAddOpen(false)}>إلغاء</button></div></div></div>}
  {previewOpen&&<div className="pp-modal-backdrop" onClick={()=>setPreviewOpen(false)}><div className="pp-preview-modal" onClick={e=>e.stopPropagation()}><div className="pp-editor-head"><h3>معاينة سياسات البرنامج — {category}</h3><button onClick={()=>setPreviewOpen(false)}><X size={17}/></button></div><p>عدد السياسات المعروضة: {visible.length} من إجمالي {rows.length} سياسة.</p><div className="pp-preview-list">{visible.map(p=><div key={p.id}><b>{text(p.policy_code)} · {fieldLabel(p)}</b><span>{text(p.policy_value)||"—"}</span></div>)}</div><div className="pp-actions"><button className="pp-btn" onClick={printPolicies}>طباعة المعاينة</button><button className="pp-save" onClick={()=>setPreviewOpen(false)}>إغلاق</button></div></div></div>}
  
  <style>{`.pp-inline-code{min-width:250px;display:grid;gap:5px}.pp-inline-code-row{display:flex;align-items:center;gap:5px}.pp-inline-code-row input{width:58px;min-width:0;height:27px;border:1px solid #dfd4e8;border-radius:7px;text-align:center;padding:2px 5px;font:inherit;font-size:11px}.pp-inline-code-row select{flex:1;min-width:90px;height:28px;border:1px solid #dfd4e8;border-radius:7px;background:#fff;padding:2px 5px;font:inherit;font-size:10px}.pp-inline-code-row b{color:#3E007D;font-size:13px}.pp-inline-code-meta{display:flex;align-items:center;gap:7px;color:#766783;font-size:10px}.pp-inline-code-meta input{accent-color:#3E007D}.pp-inline-code-meta code{margin-inline-start:auto;color:#3E007D;background:#f5effa;border-radius:5px;padding:2px 5px;font-size:10px;direction:ltr}.pp-inline-code input:disabled,.pp-inline-code select:disabled{background:#f7f5f8;color:#82778b;cursor:not-allowed}..pp-code-editor{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:9px}.pp-code-editor>div:not(.pp-code-preview){display:flex;flex-direction:column;gap:5px}.pp-code-editor label{font-size:12px;font-weight:800}.pp-code-editor input{min-height:40px;border:1px solid #e3d8ea;border-radius:8px;padding:8px;font:inherit}.pp-code-segment-preview{grid-column:1/-1;background:#faf7fd;border:1px solid #e6d9ef;border-radius:10px;padding:10px 12px}.pp-code-segment-preview>div{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-top:7px}.pp-code-segment-preview code{direction:ltr;background:#fff;border:1px solid #e7ddec;border-radius:7px;padding:7px 10px;color:#3E007D;font-weight:800}.pp-code-segment-preview strong{color:#FFA015;font-size:18px}.pp-code-preview{grid-column:1/-1;display:flex;align-items:center;gap:12px;padding:10px;background:#faf8fc;border-radius:9px}.pp-code-preview code{direction:ltr;color:#3E007D;font-weight:900}.pp-code-preview small{color:#8b7a98}.pp-logo-editor{display:flex;align-items:center;gap:12px}.pp-logo-editor img{width:70px;height:70px;object-fit:contain;border:1px solid #eadff0;border-radius:10px;padding:5px}.pp-font-editor{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}.pp-font-editor label{display:flex;flex-direction:column;gap:5px}.pp-font-editor input:not([type=checkbox]){min-height:40px;border:1px solid #e3d8ea;border-radius:8px;padding:8px;font:inherit}.pp-font-editor input[type=color]{width:100%;padding:3px}.pp-layout-values{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}.pp-layout-values label{display:flex;flex-direction:column;gap:6px;padding:9px;background:#faf8fc;border-radius:8px;font-size:12px}.pp-layout-values label div{display:flex;align-items:center;gap:6px}.pp-layout-values input{width:88px;min-height:36px;border:1px solid #e3d8ea;border-radius:8px;padding:5px 8px;font:inherit}.pp-layout-values small{grid-column:1/-1;color:#806f8e}.pp-add-modal{max-width:520px}.pp-add-modal .pp-field input,.pp-add-modal .pp-field select{width:100%;box-sizing:border-box;min-height:40px;border:1px solid #e3d8ea;border-radius:9px;padding:9px 11px;font:inherit}.pp-toolbar{display:flex;align-items:center;gap:8px}.pp-toolbar .pp-search{flex:1;max-width:390px;min-width:220px}.pp-add{height:40px;padding:0 13px;border:1px solid #3E007D;border-radius:9px;background:#3E007D;color:#fff;display:inline-flex;align-items:center;gap:7px;font:inherit;font-size:12px;font-weight:800;white-space:nowrap}.pp-add:disabled{opacity:.65;cursor:not-allowed}.pp-refresh{height:40px;padding:0 12px;white-space:nowrap}.pp-table{min-width:1020px;table-layout:auto}.pp-table th.pp-code-col,.pp-table td.pp-code-cell{width:100px;min-width:100px;max-width:100px;text-align:center;white-space:nowrap}.pp-table td.pp-code-cell{font-size:12px;font-weight:800;letter-spacing:.2px}.pp-table th.pp-no-col{width:46px}.pp-table th.pp-mandatory-col,.pp-table td.pp-check-cell{width:74px;min-width:74px;text-align:center}.pp-table th.pp-activation-col,.pp-table td.pp-activation-cell{width:72px;min-width:72px;text-align:center}.pp-table th.pp-action-col,.pp-table td.pp-action-cell{width:64px;min-width:64px;text-align:center}.pp-check-cell input{width:16px;height:16px;accent-color:#3E007D;cursor:pointer}.pp-scope-cell{min-width:150px}.pp-scope-control{display:flex;align-items:center;gap:8px;white-space:nowrap}.pp-scope-toggle{min-width:100px;height:32px;padding:3px 9px;border:1px solid #e4d8ec;border-radius:999px;background:#f6f1fa;color:#624d70;display:inline-flex;align-items:center;justify-content:center;gap:7px;font:inherit;font-size:12px;font-weight:800;cursor:pointer}.pp-scope-toggle.on{background:#edf8f0;border-color:#bfe5ca;color:#207343}.pp-scope-toggle.off{background:#fff7e9;border-color:#f0dfbd;color:#875a13}.pp-scope-toggle:disabled{opacity:.65;cursor:not-allowed}.pp-scope-knob{width:10px;height:10px;border-radius:50%;background:currentColor;display:inline-block}.pp-choose-users{height:30px;padding:0 12px;border:1px solid #3E007D;border-radius:8px;background:#fff;color:#3E007D;font:inherit;font-size:12px;font-weight:800;cursor:pointer}.pp-choose-users:disabled{opacity:.45;cursor:not-allowed}.pp-toggle-icon{border:0;background:transparent;padding:2px;display:inline-flex;align-items:center;justify-content:center;cursor:pointer}.pp-toggle-icon.on{color:#269653}.pp-toggle-icon.off{color:#aaa}.pp-toggle-icon:disabled{opacity:.6;cursor:not-allowed}.pp-edit-icon{width:31px;height:31px;border:1px solid #e8ddec;border-radius:8px;background:#f8f3fc;color:#3E007D;display:inline-grid;place-items:center;cursor:pointer}.pp-edit-icon:hover:not(:disabled){background:#eee3f8}.pp-edit-icon:disabled{opacity:.45;cursor:not-allowed}.pp-users-grid-wrap{max-height:265px;overflow:auto;border:1px solid #e9e0ef;border-radius:10px;background:#fff}.pp-users-grid{width:100%;min-width:780px;border-collapse:collapse;font-size:12px}.pp-users-grid th{position:sticky;top:0;z-index:1;background:#3E007D;color:#fff;text-align:right;padding:9px 10px;white-space:nowrap}.pp-users-grid td{padding:8px 10px;border-bottom:1px solid #f0ebf4;white-space:nowrap}.pp-users-grid tbody tr:nth-child(even){background:#faf8fc}.pp-users-grid input{width:15px;height:15px;accent-color:#3E007D}.pp-mandatory-note{display:block;margin-top:7px;color:#287747;font-size:11px}.pp-toolbar .pp-search input{font-size:13px}@media(max-width:680px){.pp-toolbar{flex-wrap:wrap}.pp-toolbar .pp-search{max-width:none;min-width:100%;flex-basis:100%}.pp-add,.pp-refresh{flex:1}}.pp-governance{display:flex;flex-direction:column;gap:13px}.pp-governance-intro{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;padding:16px;border:1px solid #e8ddec;border-radius:13px;background:#faf8fc}.pp-governance-intro h3{margin:0 0 5px;color:#3E007D;font-size:17px}.pp-governance-intro p{margin:0;color:#685878;font-size:12px;line-height:1.8}.pp-governance-intro>span{white-space:nowrap;font-size:11px;color:#776687}.pp-governance-stats{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:9px}.pp-governance-stats article{display:flex;flex-direction:column;gap:4px;padding:13px;border:1px solid #e8ddec;border-radius:11px;background:#fff}.pp-governance-stats b{font-size:22px;color:#3E007D}.pp-governance-stats span{font-size:12px;color:#6e5e7a}.pp-governance-note{display:flex;align-items:flex-start;gap:9px;padding:11px 13px;border:1px solid #d9e9df;border-radius:10px;background:#f4faf6;color:#285b3d;font-size:12px;line-height:1.8}.pp-governance-note svg{flex:0 0 auto;margin-top:2px}.pp-governance-list{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(100%,390px),1fr));gap:6px}.pp-governance-card{display:flex;flex-direction:column;gap:4px;padding:7px;border:1px solid #e8ddec;border-radius:12px;background:#fff;min-width:0}.pp-governance-card-head{display:flex;align-items:flex-start;gap:9px}.pp-governance-number{display:grid;place-items:center;flex:0 0 27px;height:27px;border-radius:8px;background:#f1eafa;color:#3E007D;font-size:12px;font-weight:900}.pp-governance-card h4{margin:0;color:#38234e;font-size:12px;line-height:1.3}.pp-governance-card-head small{display:block;margin-top:3px;color:#84758f;font-size:10px}.pp-governance-priority{margin-inline-start:auto;padding:4px 8px;border-radius:999px;white-space:nowrap;font-size:10px;font-weight:800}.pp-governance-priority.critical{background:#fff0ee;color:#a33a31}.pp-governance-priority.high{background:#fff6e8;color:#875a13}.pp-governance-priority.normal{background:#f1edf5;color:#655574}.pp-governance-evidence b{color:#3E007D}.pp-governance-card-foot{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;color:#81728b;font-size:10px}.pp-governance-card-foot button{border:1px solid #e3d8ea;border-radius:7px;background:#fff;color:#3E007D;padding:6px 9px;font:inherit;font-size:11px;font-weight:800;cursor:pointer}.pp-governance-footnote{margin:0;color:#82748b;font-size:11px;line-height:1.8}@media(max-width:680px){.pp-governance-stats{grid-template-columns:1fr}.pp-governance-intro{flex-direction:column}.pp-governance-list{grid-template-columns:1fr}}.pp-table-wrap{width:100%;overflow:auto;border:1px solid #eadff0;border-radius:12px;background:#fff}.pp-table{width:100%;border-collapse:collapse;min-width:900px;white-space:normal}.pp-table th{background:#3E007D;color:#FFFFFF;font-size:13px;font-weight:800;padding:3px 6px;text-align:right;white-space:nowrap;height:30px;box-sizing:border-box}.pp-table td{border-bottom:1px solid #f0eaf4;padding:4px 6px;font-size:12px;line-height:1.25;vertical-align:middle}.pp-table tbody tr:nth-child(even){background:#FAF8FC}.pp-table tbody tr:hover{background:#F5EFFB}.pp-table td small{display:none}.pp-value-cell{max-width:330px;overflow-wrap:anywhere}.pp-lock-note{color:#95651a!important}.pp-user-picker{display:grid;grid-template-columns:repeat(auto-fill,minmax(180px,1fr));gap:7px;max-height:190px;overflow:auto;padding:9px;border:1px solid #eadff0;border-radius:9px}.pp-user-picker label{display:flex;align-items:center;gap:7px;font-size:12px}.pp-modal-backdrop{position:fixed;inset:0;background:#1a0c28a8;z-index:1000;display:grid;place-items:center;padding:18px}.pp-preview-modal{width:min(900px,100%);max-height:85vh;overflow:auto;background:white;border-radius:16px;padding:18px;display:flex;flex-direction:column;gap:12px}.pp-preview-list{display:flex;flex-direction:column;gap:7px}.pp-preview-list>div{display:flex;justify-content:space-between;gap:12px;padding:9px;background:#faf8fc;border-radius:8px;font-size:12px}.pp-preview-list span{max-width:55%;overflow-wrap:anywhere;color:#756984}@media print{.pp-quick-actions,.pp-toolbar,.pp-tabs,.pp-edit,.pp-editor{display:none!important}.program-policies{color:#000}.pp-table-wrap{overflow:visible}.pp-table{min-width:0}} .pp-table th.pp-code-col,.pp-table td.pp-code-cell{width:68px;min-width:68px;max-width:68px;padding-inline:3px}.pp-table th.pp-code-col{font-size:11px}.pp-inline-code-row>input[aria-label="البادئة"]{box-sizing:border-box;width:5ch;min-width:5ch;max-width:5ch;padding-inline:2px;text-align:center}.pp-table th.pp-mandatory-col,.pp-table td.pp-check-cell,.pp-table th.pp-activation-col,.pp-table td.pp-activation-cell,.pp-table th.pp-scope-col,.pp-table td.pp-scope-cell{padding-inline:1px!important;box-sizing:border-box}.pp-table th.pp-mandatory-col,.pp-table td.pp-check-cell{width:52px;min-width:52px;max-width:52px}.pp-table th.pp-activation-col,.pp-table td.pp-activation-cell{width:48px;min-width:48px;max-width:48px}.pp-table th.pp-scope-col,.pp-table td.pp-scope-cell{min-width:150px}.pp-scope-control{gap:2px}.pp-example-cell{white-space:nowrap;direction:ltr;text-align:center}`}</style>
 </section>;
}
