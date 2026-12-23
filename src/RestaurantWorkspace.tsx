import { useEffect, useMemo, useState } from "react";
import { supabase, isSupabaseConfigured } from "./supabase";
import { Plus, Download, RefreshCw, Trash2, Edit3, Save, X, Search, ShoppingCart, ClipboardList, Boxes, Wallet, Clock3, CheckCircle2, AlertTriangle, Utensils, CalendarDays, Truck, ChefHat, BarChart3, Filter, Eye, FileSpreadsheet } from "lucide-react";

type RestaurantRow = { id:string; db_id?:string; [key:string]:any };
type RestaurantScreen = { name:string; group:"بيانات أساسية"|"حركات"|"تقارير"; fields:string[]; description:string; kind:"master"|"transaction"|"report"|"dashboard" };
const screens:RestaurantScreen[]=[
{name:"لوحة المطاعم",group:"بيانات أساسية",fields:[],description:"مركز متابعة تشغيل المطاعم والفروع والطلبات والمطبخ والمخزون.",kind:"dashboard"},
{name:"فروع المطاعم",group:"بيانات أساسية",fields:["اسم الفرع","الكود","العنوان","الهاتف","ساعات العمل","حالة الفرع"],description:"تعريف الفروع ومعلومات التواصل وساعات التشغيل.",kind:"master"},
{name:"الصالات والطاولات",group:"بيانات أساسية",fields:["الفرع","المنطقة","رقم الطاولة","السعة","الحالة"],description:"تنظيم الصالات ومناطق الجلوس والطاولات وحالات الإشغال.",kind:"master"},
{name:"قوائم الطعام",group:"بيانات أساسية",fields:["اسم القائمة","القسم","قناة البيع","تاريخ البداية","تاريخ النهاية","متاحة"],description:"قوائم الطعام حسب الفرع والقناة والفترة.",kind:"master"},
{name:"الأصناف والإضافات",group:"بيانات أساسية",fields:["اسم الصنف","صنف المخزون المرتبط","القائمة","التصنيف","نوع الصنف","سعر البيع","ضريبة %","الوحدة","متاح"],description:"الأطباق والمشروبات والأحجام والإضافات والاختيارات.",kind:"master"},
{name:"الوصفات والتكاليف",group:"بيانات أساسية",fields:["اسم الوصفة","الصنف","عدد الحصص","تكلفة الوحدة","سعر البيع","زمن التحضير"],description:"بطاقات الوصفات وتكلفة الحصة وهامش الربح.",kind:"master"},
{name:"مكونات الوصفات",group:"بيانات أساسية",fields:["الوصفة","المكون","الكمية","الوحدة","فاقد %"],description:"تحديد المواد الخام والكميات ونسب الفاقد لكل وصفة.",kind:"master"},
{name:"الموردون",group:"بيانات أساسية",fields:["اسم المورد","الهاتف","البريد الإلكتروني","العنوان","مدة التوريد"],description:"دليل موردي الأغذية والمشروبات والخدمات.",kind:"master"},
{name:"قواعد الضرائب والخدمة",group:"بيانات أساسية",fields:["اسم القاعدة","النوع","النسبة %","الفرع","نشطة"],description:"ضريبة القيمة المضافة ورسوم الخدمة حسب الفرع والقناة.",kind:"master"},
{name:"طرق الدفع",group:"بيانات أساسية",fields:["طريقة الدفع","نوع الوسيلة","الفرع","نشطة"],description:"النقدي والبطاقات والمحافظ والتحصيل عند التسليم.",kind:"master"},
{name:"مناطق التوصيل",group:"بيانات أساسية",fields:["اسم المنطقة","رسوم التوصيل","الحد الأدنى للطلب","زمن التوصيل","الفرع"],description:"نطاقات التوصيل ورسومها والحد الأدنى والوقت المتوقع.",kind:"master"},
{name:"الموظفون والورديات",group:"بيانات أساسية",fields:["اسم الموظف","الدور","الفرع","الوردية","الهاتف","نشط"],description:"تعريف فريق المطعم وتوزيع الأدوار والورديات.",kind:"master"},
{name:"نقطة البيع POS",group:"حركات",fields:["رقم الطلب","الفرع","قناة الطلب","الطاولة","العميل","الإجمالي","طريقة الدفع","ملاحظات","الحالة"],description:"إنشاء طلبات المطعم وتسجيل القناة والطاولة والدفع.",kind:"transaction"},
{name:"طلبات المطعم",group:"حركات",fields:["رقم الطلب","الفرع","القناة","العميل","الإجمالي","طريقة الدفع","وقت الإنشاء","الحالة"],description:"دورة حياة الطلب من التسجيل حتى الإغلاق.",kind:"transaction"},
{name:"إدارة الحجوزات",group:"حركات",fields:["رقم الحجز","الفرع","اسم العميل","الهاتف","التاريخ والوقت","عدد الضيوف","الطاولة","الحالة"],description:"الحجوزات وتأكيد الحضور وربطها بالطاولات.",kind:"transaction"},
{name:"شاشة المطبخ KDS",group:"حركات",fields:["رقم الطلب","الفرع","القناة","الأصناف","وقت الإنشاء","الأولوية","الحالة"],description:"طابور التحضير المباشر وتحديث حالات تجهيز الطلبات.",kind:"transaction"},
{name:"تذاكر وتجهيز الطلبات",group:"حركات",fields:["رقم التذكرة","رقم الطلب","محطة التحضير","المسؤول","وقت البدء","وقت الانتهاء","الحالة"],description:"تذاكر محطات التحضير ومتابعة أزمنة الإنجاز.",kind:"transaction"},
{name:"طلبات التوصيل",group:"حركات",fields:["رقم التوصيل","رقم الطلب","السائق","المنطقة","رسوم التوصيل","وقت الخروج","وقت التسليم","الحالة"],description:"إسناد السائق وتتبع التسليم والتحصيل.",kind:"transaction"},
{name:"طلبات الاستلام",group:"حركات",fields:["رقم الاستلام","رقم الطلب","العميل","موعد الاستلام","الفرع","الحالة"],description:"تنظيم طلبات الاستلام من الفرع ومواعيد الجاهزية.",kind:"transaction"},
{name:"المشتريات والاستلام",group:"حركات",fields:["رقم المستند","المورد","الفرع","التاريخ","الإجمالي","المخزن","الحالة"],description:"تسجيل طلبات الشراء واستلام المواد وفحصها.",kind:"transaction"},
{name:"تحويلات مخزون المطاعم",group:"حركات",fields:["رقم التحويل","من مخزن","إلى مخزن","التاريخ","عدد الأصناف","الحالة"],description:"تحويل المواد بين المخزن الرئيسي ومخازن الفروع والمطابخ.",kind:"transaction"},
{name:"الجرد والتسويات",group:"حركات",fields:["رقم الجرد","الفرع","المخزن","التاريخ","قيمة الفرق","المسؤول","الحالة"],description:"الجرد الدوري واعتماد الفروقات والتسويات.",kind:"transaction"},
{name:"الهدر والتالف",group:"حركات",fields:["رقم الحركة","الفرع","الصنف","الكمية","سبب الهدر","التكلفة","التاريخ","الحالة"],description:"تسجيل الهدر والتالف وأسبابه وتكلفته.",kind:"transaction"},
{name:"إقفال الورديات والخزائن",group:"حركات",fields:["رقم الوردية","الفرع","الموظف","رصيد البداية","المبيعات النقدية","المتوقع","الفعلي","العجز/الزيادة","الحالة"],description:"مطابقة النقدية والمدفوعات وإقفال عهدة الوردية.",kind:"transaction"},
{name:"المرتجعات والاسترداد",group:"حركات",fields:["رقم المرتجع","رقم الطلب","السبب","المبلغ","طريقة الاسترداد","التاريخ","الحالة"],description:"تسجيل المرتجعات وربط الاسترداد بالطلب وطريقة الدفع.",kind:"transaction"},
{name:"تقارير المطاعم",group:"تقارير",fields:[],description:"لوحة التقارير الموحدة مع التصفية حسب الفترة والفرع.",kind:"report"},
{name:"المبيعات والأصناف الأكثر طلبًا",group:"تقارير",fields:[],description:"تحليل المبيعات والأصناف والقنوات وفترات الذروة.",kind:"report"},
{name:"تكلفة الطعام وهامش الربح",group:"تقارير",fields:[],description:"مقارنة تكلفة الوصفات بالمبيعات والهامش التقديري.",kind:"report"},
{name:"تحليل الوصفات والمكونات",group:"تقارير",fields:[],description:"استهلاك المكونات وتكلفة الحصة ونسب الفاقد.",kind:"report"},
{name:"حركة المخزون والهدر",group:"تقارير",fields:[],description:"حركة المواد والهدر والتالف والفروق.",kind:"report"},
{name:"أداء الفروع والطاولات",group:"تقارير",fields:[],description:"مقارنة الفروع ومتوسط الطلب وإشغال الطاولات.",kind:"report"},
{name:"أداء التوصيل وأوقات التحضير",group:"تقارير",fields:[],description:"مؤشرات التحضير والتسليم وأداء السائقين.",kind:"report"},
{name:"إنتاجية الموظفين والورديات",group:"تقارير",fields:[],description:"مبيعات الورديات والإقفالات وفروقات الخزائن.",kind:"report"},
{name:"الضرائب وطرق الدفع",group:"تقارير",fields:[],description:"تحليل الضرائب ورسوم الخدمة والمدفوعات.",kind:"report"}
];
const groups=["بيانات أساسية","حركات","تقارير"] as const;
const statuses=["جديد","قيد التأكيد","مؤكد","قيد التحضير","جاهز","خرج للتوصيل","مكتمل","ملغي","مرفوض"];
const channels=["داخل المطعم","سفري","توصيل","استلام من الفرع"];
const pageKey="restaurants";
const cash=(v:number)=>new Intl.NumberFormat("ar-EG",{maximumFractionDigits:2}).format(Number(v)||0);
const id=()=>globalThis.crypto?.randomUUID?.()||("rst-"+Date.now()+"-"+Math.random().toString(36).slice(2,9));
const numField=(f:string)=>/سعر|تكلفة|الإجمالي|المبلغ|رسوم|الكمية|عدد|نسبة|ضريبة|رصيد|المتوقع|الفعلي|العجز|فاقد|زمن/.test(f);
const reportLabels:Record<string,string[]>={"تقارير المطاعم":["إجمالي المبيعات","عدد الطلبات","متوسط الطلب","الطلبات المفتوحة","قيمة الهدر","عدد الحجوزات"],"المبيعات والأصناف الأكثر طلبًا":["إجمالي المبيعات","عدد الطلبات","متوسط الطلب","مبيعات داخل المطعم","مبيعات التوصيل","مبيعات الاستلام"],"تكلفة الطعام وهامش الربح":["إجمالي المبيعات","تكلفة الوصفات","تكلفة الهدر","الهامش التقديري"],"تحليل الوصفات والمكونات":["عدد الوصفات","عدد المكونات","متوسط تكلفة الوصفة","متوسط زمن التحضير"],"حركة المخزون والهدر":["حركات التحويل","حركات الجرد","حركات الهدر","تكلفة الهدر"],"أداء الفروع والطاولات":["عدد الفروع","عدد الطاولات","عدد الحجوزات","عدد الطلبات"],"أداء التوصيل وأوقات التحضير":["طلبات التوصيل","طلبات مكتملة","طلبات قيد التنفيذ","متوسط زمن التحضير"],"إنتاجية الموظفين والورديات":["عدد الموظفين","عدد الورديات","إقفالات مكتملة","إجمالي العجز/الزيادة"],"الضرائب وطرق الدفع":["إجمالي المبيعات","عدد طرق الدفع","قواعد الضرائب","إجمالي الضرائب التقديري"]};
export default function RestaurantWorkspace({name}:{name:string}){
 const companyId=sessionStorage.getItem("zed-company-id")||"";
 const userId=sessionStorage.getItem("zed-user-id")||"";
 const [active,setActive]=useState(name);
 const [rows,setRows]=useState<Record<string,RestaurantRow[]>>({});
 const [loading,setLoading]=useState(true),[saving,setSaving]=useState(false);
 const [query,setQuery]=useState(""),[branchFilter,setBranchFilter]=useState("الكل"),[period,setPeriod]=useState("هذا الشهر");
 const [editor,setEditor]=useState<RestaurantRow|null>(null),[editorOpen,setEditorOpen]=useState(false),[form,setForm]=useState<Record<string,any>>({});
 const [notice,setNotice]=useState(""),[error,setError]=useState("");
 const [readOnly,setReadOnly]=useState(false);
 const [references,setReferences]=useState<{branches:any[];warehouses:any[];items:any[];parties:any[];employees:any[];payments:any[]}>({branches:[],warehouses:[],items:[],parties:[],employees:[],payments:[]});
 const current=screens.find(s=>s.name===active)||screens[0];
 useEffect(()=>setActive(name),[name]);
 const load=async()=>{
  if(!supabase||!isSupabaseConfigured||!companyId){setError("تعذر الاتصال: سجّل الدخول إلى منشأة ZED أولاً.");setLoading(false);return;}
  setLoading(true);setError("");
  try{
   const {data,error}=await supabase.from("erp_workspace_records").select("id,record_key,record_data,created_at,updated_at").eq("company_id",companyId).eq("page_key",pageKey).order("updated_at",{ascending:false}).limit(5000);
   if(error)throw error;
   const grouped:Record<string,RestaurantRow[]>={};
   (data||[]).forEach((item:any)=>{const screen=String(item.record_data?.screen||"");if(!screen)return;(grouped[screen]??=[]).push({...item.record_data,id:item.record_key,db_id:item.id});});
   setRows(grouped);
   const [branchResult,warehouseResult,itemResult,partyResult,employeeResult,paymentResult]=await Promise.all([supabase.from("erp_branches").select("id,branch_name,branch_code").eq("company_id",companyId).eq("is_active",true).order("branch_name"),supabase.from("erp_warehouses").select("id,warehouse_name,warehouse_code,branch_id").eq("company_id",companyId).eq("is_active",true).order("warehouse_name"),supabase.from("erp_items").select("id,item_name,item_code,base_unit,sale_price,purchase_price").eq("company_id",companyId).eq("is_active",true).order("item_name").limit(2000),supabase.from("erp_parties").select("id,party_name,party_kind,phone").eq("company_id",companyId).eq("is_active",true).order("party_name").limit(2000),supabase.from("erp_employees").select("id,full_name,employee_code,branch_id").eq("company_id",companyId).eq("is_active",true).order("full_name").limit(1000),supabase.from("erp_payment_methods").select("id,name_ar,method_type").eq("company_id",companyId).eq("is_active",true).order("name_ar")]);
   setReferences({branches:branchResult.data||[],warehouses:warehouseResult.data||[],items:itemResult.data||[],parties:partyResult.data||[],employees:employeeResult.data||[],payments:paymentResult.data||[]});
   const {data:member}=await supabase.from("erp_company_members").select("member_role,is_active").eq("company_id",companyId).eq("user_id",userId).maybeSingle();
   setReadOnly(Boolean(member&&!member.is_active)||member?.member_role==="viewer");
  }catch(e:any){setError("تعذر تحميل بيانات المطاعم من قاعدة البيانات: "+(e?.message||String(e)));}finally{setLoading(false);}
 };
 useEffect(()=>{void load();},[companyId,userId]);
 const records=rows[active]||[];
 const branches=Array.from(new Set([...references.branches.map(r=>String(r.branch_name)),...(rows["فروع المطاعم"]||[]).map(r=>String(r["اسم الفرع"]||""))].filter(Boolean)));
 const orders=rows["طلبات المطعم"]||[];
 const periodStart=period==="اليوم"?new Date(new Date().setHours(0,0,0,0)):period==="آخر 7 أيام"?new Date(Date.now()-7*86400000):period==="هذا الشهر"?new Date(new Date().getFullYear(),new Date().getMonth(),1):period==="هذا العام"?new Date(new Date().getFullYear(),0,1):null;
 const filteredOrders=orders.filter(r=>(branchFilter==="الكل"||r["الفرع"]===branchFilter)&&(!periodStart||new Date(r.created_at||r["وقت الإنشاء"]||0)>=periodStart));
 const total=filteredOrders.filter(r=>r["الحالة"]!=="ملغي").reduce((s,r)=>s+Number(r["الإجمالي"]||0),0);
 const openOrders=filteredOrders.filter(r=>!["مكتمل","ملغي"].includes(r["الحالة"])).length;
 const waste=(rows["الهدر والتالف"]||[]).filter(r=>branchFilter==="الكل"||r["الفرع"]===branchFilter).reduce((s,r)=>s+Number(r["التكلفة"]||0),0);
 const reportMetrics=useMemo(()=>{
  const ordersFor=filteredOrders.filter(r=>r["الحالة"]!=="ملغي");
  const recipes=rows["الوصفات والتكاليف"]||[],ingredients=rows["مكونات الوصفات"]||[];
  const delivery=rows["طلبات التوصيل"]||[],shifts=rows["إقفال الورديات والخزائن"]||[];
  const sum=(arr:RestaurantRow[],field:string)=>arr.reduce((n,r)=>n+Number(r[field]||0),0);
  const metrics:Record<string,string>={"إجمالي المبيعات":cash(sum(ordersFor,"الإجمالي"))+" ج.م","عدد الطلبات":cash(ordersFor.length),"متوسط الطلب":cash(ordersFor.length?sum(ordersFor,"الإجمالي")/ordersFor.length:0)+" ج.م","الطلبات المفتوحة":cash(openOrders),"قيمة الهدر":cash(waste)+" ج.م","عدد الحجوزات":cash((rows["إدارة الحجوزات"]||[]).length),"مبيعات داخل المطعم":cash(sum(ordersFor.filter(r=>r["القناة"]==="داخل المطعم"),"الإجمالي"))+" ج.م","مبيعات التوصيل":cash(sum(ordersFor.filter(r=>r["القناة"]==="توصيل"),"الإجمالي"))+" ج.م","مبيعات الاستلام":cash(sum(ordersFor.filter(r=>r["القناة"]==="استلام من الفرع"),"الإجمالي"))+" ج.م","تكلفة الوصفات":cash(sum(recipes,"تكلفة الوحدة"))+" ج.م","تكلفة الهدر":cash(waste)+" ج.م","الهامش التقديري":(total?((total-sum(recipes,"تكلفة الوحدة")-waste)/total*100):0).toFixed(1)+"%","عدد الوصفات":cash(recipes.length),"عدد المكونات":cash(ingredients.length),"متوسط تكلفة الوصفة":cash(recipes.length?sum(recipes,"تكلفة الوحدة")/recipes.length:0)+" ج.م","متوسط زمن التحضير":cash(recipes.length?sum(recipes,"زمن التحضير")/recipes.length:0)+" دقيقة","حركات التحويل":cash((rows["تحويلات مخزون المطاعم"]||[]).length),"حركات الجرد":cash((rows["الجرد والتسويات"]||[]).length),"حركات الهدر":cash((rows["الهدر والتالف"]||[]).length),"عدد الفروع":cash(branches.length),"عدد الطاولات":cash((rows["الصالات والطاولات"]||[]).length),"طلبات التوصيل":cash(delivery.length),"طلبات مكتملة":cash(delivery.filter(r=>r["الحالة"]==="مكتمل").length),"طلبات قيد التنفيذ":cash(delivery.filter(r=>!["مكتمل","ملغي"].includes(r["الحالة"])).length),"عدد الموظفين":cash((rows["الموظفون والورديات"]||[]).length),"عدد الورديات":cash(shifts.length),"إقفالات مكتملة":cash(shifts.filter(r=>r["الحالة"]==="مكتمل").length),"إجمالي العجز/الزيادة":cash(sum(shifts,"العجز/الزيادة"))+" ج.م","عدد طرق الدفع":cash((rows["طرق الدفع"]||[]).length),"قواعد الضرائب":cash((rows["قواعد الضرائب والخدمة"]||[]).length),"إجمالي الضرائب التقديري":cash(sum(ordersFor,"الإجمالي")*0.14)+" ج.م"};
  return metrics;
 },[rows,filteredOrders,total,openOrders,waste,branches.length]);
 const visible=useMemo(()=>records.filter(r=>(!query||Object.values(r).join(" ").toLowerCase().includes(query.toLowerCase()))&&(branchFilter==="الكل"||!r["الفرع"]||r["الفرع"]===branchFilter)),[records,query,branchFilter]);
 const startAdd=()=>{if(readOnly)return;setEditor(null);setEditorOpen(true);setForm({id:id(),...Object.fromEntries(current.fields.map(f=>[f,""])),"الحالة":"جديد","الفرع":branches[0]||""});setError("");setNotice("");};
 const persist=async(screen:string,row:RestaurantRow,existing:boolean)=>{
  if(!supabase)throw new Error("اتصال قاعدة البيانات غير متاح.");
  const payload={...row,screen};
  const record={company_id:companyId,page_key:pageKey,record_key:row.id,record_data:payload,updated_by:userId||null};
  if(existing){
   const {error}=await supabase.from("erp_workspace_records").update({record_data:payload,updated_by:userId||null,updated_at:new Date().toISOString()}).eq("company_id",companyId).eq("page_key",pageKey).eq("record_key",row.id);
   if(error)throw error;
  }else{
   const {error}=await supabase.from("erp_workspace_records").insert({...record,created_by:userId||null});
   if(error)throw error;
  }
 };
 const save=async()=>{
  if(readOnly){setError("صلاحية الحساب للعرض فقط.");return;}
  if(current.fields.some(f=>["اسم الفرع","اسم الصنف","اسم القائمة","اسم المورد","رقم الطلب","اسم الوصفة"].includes(f)&&!String(form[f]||"").trim())){setError("أكمل الحقول الأساسية المطلوبة قبل الحفظ.");return;}
  setSaving(true);setError("");
  const now=new Date().toISOString();
  const row:RestaurantRow={...form,id:editor?.id||form.id||id(),created_at:editor?.created_at||now,updated_at:now};
  try{
   await persist(active,row,Boolean(editor));
   if(active==="نقطة البيع POS"){
    const order={...row,id:id(),screen:"طلبات المطعم","رقم الطلب":row["رقم الطلب"]||"RST-"+String(orders.length+1).padStart(5,"0"),"القناة":row["قناة الطلب"],"وقت الإنشاء":new Date().toLocaleString("ar-EG"),"الحالة":"جديد"};
    await persist("طلبات المطعم",order,false);
    setRows(old=>({...old,[active]:[...(old[active]||[]),row],["طلبات المطعم"]:[order,...(old["طلبات المطعم"]||[])]}));
   }else setRows(old=>({...old,[active]:editor?(old[active]||[]).map(r=>r.id===editor.id?row:r):[row,...(old[active]||[])]}));
   setEditor(null);setEditorOpen(false);setForm({});setNotice("تم الحفظ بنجاح في قاعدة بيانات المنشأة."); 
  }catch(e:any){setError("لم يتم الحفظ: "+(e?.message||String(e)));}
  finally{setSaving(false);}
 };
 const remove=async(row:RestaurantRow)=>{
  if(readOnly||!supabase)return;
  if(!window.confirm("تأكيد حذف السجل؟"))return;
  const {error}=await supabase.from("erp_workspace_records").delete().eq("company_id",companyId).eq("page_key",pageKey).eq("record_key",row.id);
  if(error){setError("تعذر حذف السجل: "+error.message);return;}
  setRows(old=>({...old,[active]:(old[active]||[]).filter(r=>r.id!==row.id)}));setNotice("تم حذف السجل.");
 };
 const updateStatus=async(screen:string,row:RestaurantRow,status:string)=>{
  if(readOnly||!supabase)return;
  const updated={...row,"الحالة":status,updated_at:new Date().toISOString()};
  try{await persist(screen,updated,true);setRows(old=>({...old,[screen]:(old[screen]||[]).map(r=>r.id===row.id?updated:r)}));}
  catch(e:any){setError("تعذر تحديث الحالة: "+(e?.message||String(e)));}
 };
 const csv=()=>{
  const fields=current.fields;const list=records;
  const content=[["م",...fields].join(","),...list.map((r,i)=>[i+1,...fields.map(f=>'"'+String(r[f]??"").replace(/"/g,'""')+'"')].join(","))].join("\n");
  const url=URL.createObjectURL(new Blob(["\ufeff"+content],{type:"text/csv;charset=utf-8"}));const a=document.createElement("a");a.href=url;a.download="ZED-Restaurants-"+active+".csv";a.click();URL.revokeObjectURL(url);
 };
 const metric=(label:string,value:string,sub:string,Icon:any)=><article className="rz-metric" key={label}><span><Icon size={17}/></span><small>{label}</small><b>{value}</b><em>{sub}</em></article>;
 const linkedOptions=(field:string)=>field==="الفرع"?branches:field==="المخزن"||field==="من مخزن"||field==="إلى مخزن"?references.warehouses.map(r=>r.warehouse_name):field==="المكون"||field==="صنف المخزون المرتبط"?references.items.map(r=>r.item_name):field==="المورد"?references.parties.filter(r=>String(r.party_kind).toLowerCase().includes("supplier")||String(r.party_kind).includes("مورد")).map(r=>r.party_name):field==="العميل"?references.parties.filter(r=>String(r.party_kind).toLowerCase().includes("customer")||String(r.party_kind).includes("عميل")).map(r=>r.party_name):field==="الموظف"||field==="السائق"||field==="المسؤول"?references.employees.map(r=>r.full_name):field==="طريقة الدفع"||field==="طريقة الاسترداد"?references.payments.map(r=>r.name_ar):field==="الطاولة"?(rows["الصالات والطاولات"]||[]).map(r=>String(r["رقم الطاولة"]||"")):field==="القائمة"?(rows["قوائم الطعام"]||[]).map(r=>String(r["اسم القائمة"]||"")):field==="الوصفة"?(rows["الوصفات والتكاليف"]||[]).map(r=>String(r["اسم الوصفة"]||"")):field==="المنطقة"?(rows["مناطق التوصيل"]||[]).map(r=>String(r["اسم المنطقة"]||"")):[];
 const referenceId=(field:string,value:string)=>field==="الفرع"?references.branches.find(r=>r.branch_name===value)?.id:field.includes("مخزن")?references.warehouses.find(r=>r.warehouse_name===value)?.id:field==="المكون"||field==="صنف المخزون المرتبط"?references.items.find(r=>r.item_name===value)?.id:field==="المورد"||field==="العميل"?references.parties.find(r=>r.party_name===value)?.id:field==="الموظف"||field==="السائق"||field==="المسؤول"?references.employees.find(r=>r.full_name===value)?.id:field==="طريقة الدفع"||field==="طريقة الاسترداد"?references.payments.find(r=>r.name_ar===value)?.id:undefined;
 const orderRows=active==="شاشة المطبخ KDS"?(rows["طلبات المطعم"]||[]).filter(r=>!["مكتمل","ملغي"].includes(r["الحالة"])):records;
 const listRows=active==="شاشة المطبخ KDS"?orderRows.filter(r=>(!query||Object.values(r).join(" ").toLowerCase().includes(query.toLowerCase()))&&(branchFilter==="الكل"||r["الفرع"]===branchFilter)):visible;
 const reportValues=reportLabels[active]||reportLabels["تقارير المطاعم"];
 return <section className="zed-restaurants" dir="rtl">
 <style>{`.zed-restaurants{font-family:var(--zed-main-font,'Tajawal',sans-serif);color:var(--zed-body-color,#241735)}.rz-header{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-bottom:14px}.rz-title h2{margin:0;color:var(--zed-screen-title-color,#3E007D);font-size:23px;font-weight:850}.rz-title p{margin:5px 0 0;color:#82758c}.rz-actions,.rz-filters,.rz-tabs{display:flex;align-items:center;gap:7px;flex-wrap:wrap}.rz-btn{border:1px solid #e5dced;background:#fff;color:#49345f;border-radius:9px;padding:9px 12px;display:inline-flex;align-items:center;gap:7px;cursor:pointer;font:inherit}.rz-btn.primary{background:#3E007D;border-color:#3E007D;color:#fff}.rz-btn:disabled{opacity:.55;cursor:not-allowed}.rz-tabs{margin:12px 0}.rz-tab{border:1px solid #e6ddec;background:#fff;border-radius:8px;padding:8px 14px;cursor:pointer;font:inherit}.rz-tab.active{background:#f2eafa;color:#3E007D;border-color:#cdb8e1;font-weight:800}.rz-metrics{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:10px;margin:13px 0}.rz-metric,.rz-panel{border:1px solid #eee7f3;border-radius:11px;background:#fff;padding:14px;box-shadow:0 3px 12px #29123b08}.rz-metric{display:grid;gap:7px}.rz-metric span{width:33px;height:33px;border-radius:9px;background:#f2eafa;color:#3E007D;display:grid;place-items:center}.rz-metric small{color:#82758c}.rz-metric b{font-size:21px;color:#30213e}.rz-metric em{font-style:normal;font-size:12px;color:#95899d}.rz-panel{margin-top:12px}.rz-panel h3{margin:0 0 12px;color:#3E007D}.rz-input{border:1px solid #e5dced;border-radius:8px;padding:9px 11px;min-width:210px;background:white;font:inherit}.rz-table-wrap{overflow:auto;border:1px solid #eee7f3;border-radius:9px;margin-top:12px}.rz-table{width:100%;min-width:780px;border-collapse:separate;border-spacing:2px}.rz-table th{position:sticky;top:0;z-index:1;background:#3E007D;color:#fff;text-align:right;padding:10px 8px;white-space:nowrap}.rz-table td{padding:8px;background:#fff;border-bottom:1px solid #f0ebf4;white-space:nowrap}.rz-table tr:nth-child(even) td{background:#faf8fc}.rz-form-overlay{position:fixed;inset:0;background:#1b102b66;z-index:1000;display:flex;justify-content:flex-start}.rz-drawer{width:min(640px,94vw);height:100%;overflow:auto;background:#fff;box-shadow:0 0 35px #1b102b30;padding:20px}.rz-form{display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:12px}.rz-form label{display:grid;gap:5px;font-size:13px;color:#655671}.rz-form input,.rz-form select,.rz-form textarea{width:100%;min-width:0;box-sizing:border-box;border:1px solid #e5dced;border-radius:8px;padding:9px;background:#fff;font:inherit;color:#30213e}.rz-notice{padding:10px 12px;background:#f2eafa;color:#3E007D;border-radius:8px;margin:10px 0}.rz-error{padding:10px 12px;background:#fff1ed;color:#9b2d18;border-radius:8px;margin:10px 0}.rz-empty{text-align:center;padding:30px;color:#8d8295}.rz-quick{display:flex;gap:7px;flex-wrap:wrap}.rz-report-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:9px}.rz-report-line{display:flex;justify-content:space-between;gap:10px;border:1px solid #eee7f3;border-radius:8px;padding:12px}.rz-report-line b{color:#3E007D}.rz-status{border:1px solid #e4d9ed;border-radius:20px;background:#f7f2fb;padding:5px 8px;font:inherit;color:#3E007D}.rz-loading{padding:28px;text-align:center;color:#756582}@media(max-width:700px){.rz-input{min-width:0;width:100%}.rz-header{align-items:flex-start}}`}</style>
 <header className="rz-header"><div className="rz-title"><h2>{active}</h2><p>{current.description}</p></div><div className="rz-actions"><button className="rz-btn" onClick={()=>void load()}><RefreshCw size={15}/> تحديث</button>{current.kind!=="dashboard"&&current.kind!=="report"&&<button className="rz-btn" onClick={csv}><Download size={15}/> تصدير CSV</button>}{current.kind!=="dashboard"&&current.kind!=="report"&&<button className="rz-btn primary" disabled={readOnly||loading} onClick={startAdd}><Plus size={16}/> إضافة جديد</button>}</div></header>
 <nav className="rz-tabs">{groups.map(g=><button key={g} className={"rz-tab"+(current.group===g?" active":"")} onClick={()=>setActive(screens.find(s=>s.group===g)!.name)}>{g}</button>)}</nav>
 {notice&&<div className="rz-notice" role="status">{notice}</div>}{error&&<div className="rz-error" role="alert">{error}</div>}{readOnly&&<div className="rz-notice">صلاحية عرض فقط: يمكنك الاطلاع والتصدير دون تعديل.</div>}
 {loading?<div className="rz-loading">جارٍ تحميل بيانات المطاعم من قاعدة بيانات المنشأة...</div>:<>
 {current.kind==="dashboard"&&<><div className="rz-metrics">{metric("إجمالي المبيعات",cash(total)+" ج.م","الطلبات غير الملغاة",ShoppingCart)}{metric("عدد الطلبات",cash(filteredOrders.length),"جميع قنوات البيع",ClipboardList)}{metric("طلبات مفتوحة",cash(openOrders),"تحتاج متابعة",Clock3)}{metric("قيمة الهدر",cash(waste)+" ج.م","الهدر والتالف المسجل",AlertTriangle)}{metric("الفروع",cash(branches.length),"فروع المطاعم",Utensils)}{metric("الحجوزات",cash((rows["إدارة الحجوزات"]||[]).length),"سجلات الحجوزات",CalendarDays)}</div><div className="rz-panel"><h3>الوصول السريع</h3><div className="rz-quick">{["نقطة البيع POS","طلبات المطعم","شاشة المطبخ KDS","إدارة الحجوزات","المشتريات والاستلام","تحويلات مخزون المطاعم","الهدر والتالف","إقفال الورديات والخزائن","تقارير المطاعم"].map(n=><button className="rz-btn" key={n} onClick={()=>setActive(n)}>{n}</button>)}</div></div><div className="rz-panel"><h3>ملخص إعداد وتشغيل المنشأة</h3><div className="rz-metrics">{screens.filter(s=>s.kind==="master"&&s.fields.length).map(s=>metric(s.name,cash((rows[s.name]||[]).length),"سجل محفوظ",Boxes))}</div></div></>}
 {current.kind==="report"&&<><div className="rz-filters"><select className="rz-input" value={branchFilter} onChange={e=>setBranchFilter(e.target.value)}><option>الكل</option>{branches.map(b=><option key={b}>{b}</option>)}</select><select className="rz-input" value={period} onChange={e=>setPeriod(e.target.value)}><option>اليوم</option><option>آخر 7 أيام</option><option>هذا الشهر</option><option>هذا العام</option><option>كل الفترات</option></select></div><div className="rz-panel"><h3>{active}</h3><div className="rz-report-grid">{reportValues.map(label=><div className="rz-report-line" key={label}><span>{label}</span><b>{reportMetrics[label]||"—"}</b></div>)}</div><p style={{fontSize:12,color:"#8a8090",marginTop:14}}>تُحسب المؤشرات من سجلات المطاعم المسجلة في مساحة المنشأة. مؤشرات الضرائب والتكلفة تقديرية إلى حين ربط قواعد الترحيل المالي والمخزون الفعلي.</p></div></>}
 {current.kind==="transaction"&&<div className="rz-metrics">{metric("عدد السجلات",cash(records.length),"في الشاشة الحالية",ClipboardList)}{metric("مكتمل / جاهز",cash(records.filter(r=>["مكتمل","جاهز"].includes(r["الحالة"])).length),"حالات منتهية",CheckCircle2)}{metric("قيد التنفيذ",cash(records.filter(r=>["جديد","قيد التأكيد","مؤكد","قيد التحضير","خرج للتوصيل"].includes(r["الحالة"])).length),"تحتاج متابعة",Clock3)}</div>}
 {current.kind!=="dashboard"&&current.kind!=="report"&&<div className="rz-panel"><div className="rz-filters"><input className="rz-input" placeholder="بحث في السجلات..." value={query} onChange={e=>setQuery(e.target.value)}/><select className="rz-input" value={branchFilter} onChange={e=>setBranchFilter(e.target.value)}><option>الكل</option>{branches.map(b=><option key={b}>{b}</option>)}</select><span style={{color:"#85788e",fontSize:12}}>عدد السجلات: {listRows.length}</span></div><div className="rz-table-wrap"><table className="rz-table"><thead><tr><th>م</th>{current.fields.map(f=><th key={f}>{f}</th>)}<th>الإجراءات</th></tr></thead><tbody>{listRows.map((r,i)=><tr key={r.id}><td>{i+1}</td>{current.fields.map(f=><td key={f}>{f==="الحالة"?<select className="rz-status" disabled={readOnly} value={r[f]||"جديد"} onChange={e=>void updateStatus(active==="شاشة المطبخ KDS"?"طلبات المطعم":active,r,e.target.value)}>{statuses.map(s=><option key={s}>{s}</option>)}</select>:String(r[f]??"—")}</td>)}<td>{active==="شاشة المطبخ KDS"?<span style={{color:"#81758b",fontSize:12}}>تحديث الحالة من القائمة</span>:<><button className="rz-btn" title="تعديل" disabled={readOnly} onClick={()=>{setEditor(r);setEditorOpen(true);setForm({...r});setError("");}}><Edit3 size={14}/></button> <button className="rz-btn" title="عرض" onClick={()=>{setEditor(r);setEditorOpen(true);setForm({...r});}}><Eye size={14}/></button> <button className="rz-btn" title="حذف" disabled={readOnly} onClick={()=>void remove(r)}><Trash2 size={14}/></button></>}</td></tr>)}{!listRows.length&&<tr><td colSpan={current.fields.length+2} className="rz-empty">لا توجد سجلات حتى الآن.</td></tr>}</tbody></table></div></div>}
 </>}
 {editorOpen&&<div className="rz-form-overlay" onMouseDown={e=>{if(e.target===e.currentTarget){setEditor(null);setEditorOpen(false);setForm({});}}}><aside className="rz-drawer" role="dialog" aria-modal="true" aria-label="تحرير سجل المطاعم"><header className="rz-header"><div><h3>{editor?.created_at?"تعديل سجل":"إضافة سجل جديد"}</h3><p>{active}</p></div><button className="rz-btn" onClick={()=>{setEditor(null);setEditorOpen(false);setForm({});}}><X size={16}/> إغلاق</button></header><div className="rz-form">{current.fields.map(f=><label key={f}>{f}{f==="الحالة"?<select value={form[f]||"جديد"} onChange={e=>setForm(o=>({...o,[f]:e.target.value}))}>{statuses.map(s=><option key={s}>{s}</option>)}</select>:f==="قناة الطلب"||f==="القناة"||f==="قناة البيع"?<select value={form[f]||channels[0]} onChange={e=>setForm(o=>({...o,[f]:e.target.value}))}>{channels.map(c=><option key={c}>{c}</option>)}</select>:linkedOptions(f).length>0?<select value={form[f]||""} onChange={e=>setForm(o=>({...o,[f]:e.target.value,[f+"_id"]:referenceId(f,e.target.value)}))}><option value="">اختر {f}</option>{linkedOptions(f).map(v=><option key={v}>{v}</option>)}</select>:f==="متاح"||f==="نشطة"||f==="نشط"?<select value={form[f]||"نعم"} onChange={e=>setForm(o=>({...o,[f]:e.target.value}))}><option>نعم</option><option>لا</option></select>:<input type={numField(f)?"number":f.includes("تاريخ")||f.includes("موعد")?"datetime-local":"text"} min={numField(f)?"0":undefined} step={numField(f)?"any":undefined} value={form[f]??""} onChange={e=>setForm(o=>({...o,[f]:e.target.value}))} placeholder={"أدخل "+f}/>}</label>)}</div><div className="rz-actions" style={{marginTop:18}}><button className="rz-btn primary" disabled={saving||readOnly} onClick={()=>void save()}><Save size={15}/>{saving?"جارٍ الحفظ...":"حفظ السجل"}</button><button className="rz-btn" onClick={()=>{setEditor(null);setEditorOpen(false);setForm({});}}>إلغاء</button></div></aside></div>}
 <footer style={{fontSize:12,color:"#8b8094",marginTop:16}}>ZED Restaurants · تخزين المنشأة: {companyId||"غير محددة"} · حفظ مباشر في قاعدة بيانات ZED مع صلاحيات المنشأة الحالية.</footer>
 </section>;
}
