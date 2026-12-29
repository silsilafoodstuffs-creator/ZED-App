import { lazy, Suspense, useEffect, useRef, useState } from "react";
const PendingWorkspace = lazy(() => import("./PendingWorkspace"));
const BackupWorkspace = lazy(() => import("./BackupWorkspace"));
const OperationsAdminWorkspace = lazy(() => import("./OperationsAdminWorkspace"));
const AdvancedOperationsWorkspace = lazy(() => import("./AdvancedOperationsWorkspace"));
const OperationsWorkspace = lazy(() => import("./OperationsWorkspace"));
const LiveItemsWorkspace = lazy(() => import("./LiveItemsWorkspace"));
const LiveDocumentsWorkspace = lazy(() => import("./LiveDocumentsWorkspace"));
const TreasuryWorkspace = lazy(() => import("./TreasuryWorkspace"));
const FinancialAccountMappingWorkspace = lazy(() => import("./FinancialAccountMappingWorkspace"));
const ChequesWorkspace = lazy(() => import("./ChequesWorkspace"));
const CashOrdersWorkspace = lazy(() => import("./CashOrdersWorkspace"));
const LiveCashboxesWorkspace = lazy(() => import("./LiveCashboxesWorkspace"));
const SettingsWorkspace = lazy(() => import("./SettingsWorkspace"));
const EInvoiceSettingsWorkspace = lazy(() => import("./EInvoiceSettingsWorkspace"));
const ApiCredentialsWorkspace = lazy(() => import("./ApiCredentialsWorkspace"));
const ImageCollectorWorkspace = lazy(() => import("./ImageCollectorWorkspace"));
const PurchaseOrderWorkspace = lazy(() => import("./PurchaseOrderWorkspace"));
const PurchaseRequestWorkspace = lazy(() => import("./PurchaseRequestWorkspace"));
const SupplierIncentivesWorkspace = lazy(() => import("./SupplierIncentivesWorkspace"));
const SupplierItemLinksWorkspace = lazy(() => import("./SupplierItemLinksWorkspace"));
const SalesOrderWorkspace = lazy(() => import("./SalesOrderWorkspace"));
const DeliveryPeriodsWorkspace = lazy(() => import("./DeliveryPeriodsWorkspace"));
const AppAdsWorkspace = lazy(() => import("./AppAdsWorkspace"));

const UsersWorkspace = lazy(() => import("./UsersWorkspace"));
const JournalWorkspace = lazy(() => import("./JournalWorkspace"));
const AccountsWorkspace = lazy(() => import("./AccountsWorkspace"));
const InventoryWorkspace = lazy(() => import("./LiveInventoryWorkspace"));
const LiveStocktakeWorkspace = lazy(() => import("./LiveStocktakeWorkspace"));
const LiveWarehouseWorkspace = lazy(() => import("./LiveWarehouseWorkspace"));
const LiveMasterDataWorkspace = lazy(() => import("./LiveMasterDataWorkspace"));
const GeographicWorkspace = lazy(() => import("./GeographicWorkspace"));
const FoundationWorkspace = lazy(() => import("./FoundationWorkspace"));
const BrandManagementWorkspace = lazy(() => import("./BrandManagementWorkspace"));
const ProgramPoliciesWorkspace = lazy(() => import("./ProgramPoliciesWorkspace"));
const ProgramReportsWorkspace = lazy(() => import("./ProgramReportsWorkspace"));
const ProgramDataWorkspace = lazy(() => import("./ProgramDataWorkspace"));
const ApiUsageReportWorkspace = lazy(() => import("./ApiUsageReportWorkspace"));
const StudioWorkspace = lazy(() => import("./StudioWorkspace"));
const PublishedStudioWorkspace = lazy(() => import("./PublishedStudioWorkspace"));
const LivePartiesWorkspace = lazy(() => import("./LivePartiesWorkspace"));
const LiveShippingCompaniesWorkspace = lazy(() => import("./LiveShippingCompaniesWorkspace"));
const CustomerCreditWorkspace = lazy(() => import("./CustomerCreditWorkspace"));
const LiveBusinessWorkspace = lazy(() => import("./LiveBusinessWorkspace"));
const LiveEmployeeWorkspace = lazy(() => import("./LiveEmployeeWorkspace"));
const LiveHrStructureWorkspace = lazy(() => import("./LiveHrStructureWorkspace"));
const ExecutiveDashboard = lazy(() => import("./ExecutiveDashboard"));
const FinancialReportsWorkspace = lazy(() => import("./FinancialReportsWorkspace"));
const RestaurantWorkspace = lazy(() => import("./RestaurantWorkspace"));
import zed_LOGO, { ZED_LOGO_WHITE } from "./brand";
import AuthGate, { useAuth } from "./AuthGate";
import { supabase } from "./supabase";
import { ReferenceItemContext, type ReferenceItemTemplate } from "./ReferenceItemContext";
import { CheckCircle2, MapPin, Heart, LogOut, Info, PanelRightClose, PanelRightOpen, Activity, ArrowDownLeft, ArrowUpLeft, Bell, Boxes, BriefcaseBusiness, Building2, CalendarDays, ChevronDown, ChevronLeft, CircleHelp, ClipboardList, Command, CreditCard, Download, FileBarChart, Home, LayoutDashboard, LifeBuoy, Menu, Package, Plus, ReceiptText, Search, Settings2, ShoppingBag, ShoppingCart, Sparkles, Truck, Users, Wallet, X, LockKeyhole, Eye, EyeOff, Mail, ShieldCheck, GitBranch, Layers3, Tags, Award, UserRoundCog, KeyRound, SlidersHorizontal, RefreshCw, Scale, Utensils } from "lucide-react";

const nav = [
 { title:"إعدادات عامة",icon:Settings2,sections:[
  {title:"بيانات أساسية",items:[{name:"بيانات البرنامج",icon:Settings2},{name:"سياسات البرنامج",icon:SlidersHorizontal},{name:"بيانات جغرافية",icon:MapPin},{name:"بيانات الشركة",icon:Building2},{name:"فروع الشركة",icon:GitBranch},{name:"شركات الشحن",icon:Building2},{name:"الأنشطة",icon:Layers3},{name:"فئات الأنشطة",icon:Tags},{name:"المستخدمين",icon:Users},{name:"زد ستوديو",icon:Sparkles},{name:"شاشات الاستوديو المنشورة",icon:Eye}]},
  {title:"حركات",items:[{name:"إدارة التطبيقات",icon:Layers3},{name:"الربط مع برامج أخرى (API)",icon:GitBranch},{name:"إعلانات التطبيق",icon:Sparkles},{name:"مراجعة الحركات",icon:ClipboardList},{name:"قائمة اعتماد القيود",icon:ShieldCheck},{name:"النسخ الاحتياطي",icon:Download}]},
  {title:"تقارير",items:[{name:"الملخص التنفيذي",icon:LayoutDashboard},{name:"تقرير بيانات الشركة",icon:Building2},{name:"تقرير فروع الشركة",icon:GitBranch},{name:"تقرير سياسات البرنامج",icon:SlidersHorizontal},{name:"تقرير المستخدمين",icon:Users},{name:"تقرير نشاط النظام",icon:Activity},{name:"تقرير استهلاك API",icon:FileBarChart},{name:"تقرير أخطاء التكامل",icon:FileBarChart},{name:"تقرير صلاحيات المستخدمين",icon:ShieldCheck}]}
 ]},
 { title:"إدارة النشاط",icon:Activity,sections:[{title:"بيانات أساسية",items:[{name:"مركز النشاط",icon:Activity},{name:"فروع النشاط",icon:GitBranch},{name:"نقاط التشغيل",icon:Building2}]},{title:"حركات",items:[{name:"تشغيل النشاط",icon:Activity}]},{title:"تقارير",items:[{name:"تقارير النشاط",icon:FileBarChart}]}]},
 { title:"المبيعات",icon:ShoppingCart,sections:[
  {title:"بيانات أساسية",items:[{name:"العملاء",icon:Users},{name:"ائتمان العملاء",icon:CreditCard},{name:"تصنيفات العملاء",icon:Tags},{name:"أهداف العملاء",icon:Award},{name:"نقاط العملاء",icon:Award},{name:"نقاط الأصناف",icon:Package},{name:"قوائم الأسعار",icon:FileBarChart},{name:"فترات التوصيل",icon:Truck}]},
  {title:"حركات",items:[{name:"عروض العملاء",icon:FileBarChart},{name:"عروض المناديب",icon:Users},{name:"عروض الرواكد الداخلية",icon:Package},{name:"العروض الترويجية الخارجية",icon:Sparkles},{name:"عروض الأسعار",icon:FileBarChart},{name:"أوامر البيع",icon:ClipboardList},{name:"أذون التجهيز",icon:ClipboardList},{name:"أذون التسليم",icon:Truck},{name:"فواتير البيع",icon:ShoppingCart},{name:"مرتجعات البيع",icon:ReceiptText}]},
  {title:"تقارير",items:[{name:"تقارير المبيعات",icon:FileBarChart}]}
 ]},
 { title:"المشتريات",icon:ShoppingBag,sections:[
  {title:"بيانات أساسية",items:[{name:"الموردون",icon:Building2},{name:"ربط الأصناف بالموردين",icon:Building2},{name:"حوافز الموردين",icon:Award}]},
  {title:"حركات",items:[{name:"طلب شراء",icon:ClipboardList},{name:"أوامر التوريد",icon:Truck},{name:"أوامر الشراء",icon:ClipboardList},{name:"أذون الاستلام",icon:Package},{name:"فواتير الشراء",icon:ShoppingBag},{name:"مرتجعات الشراء",icon:ReceiptText}]},
  {title:"تقارير",items:[{name:"تقارير المشتريات",icon:FileBarChart}]}
 ]},
 { title:"المخازن",icon:Boxes,sections:[
  {title:"بيانات أساسية",items:[{name:"المخازن والأصناف",icon:Boxes},{name:"أرصدة المخزون",icon:Boxes},{name:"إدارة المخازن",icon:Building2},{name:"فئات الأصناف",icon:Tags},{name:"البراندات",icon:Award},{name:"جامع صور الأصناف",icon:Package}]},
  {title:"حركات",items:[{name:"التحويلات المخزنية",icon:GitBranch},{name:"الجرد المخزني",icon:ClipboardList},{name:"طاقة السيارات",icon:Truck},{name:"إدارة رحلات السيارات",icon:Truck},{name:"أذون التجهيز",icon:ClipboardList},{name:"أذون التسليم",icon:Truck}]},
  {title:"تقارير",items:[{name:"تقارير المخازن",icon:FileBarChart}]}
 ]},
 { title:"الإدارة المالية",icon:Wallet,sections:[
  {title:"بيانات أساسية",items:[{name:"دليل الحسابات",icon:Wallet},{name:"الحسابات المالية",icon:Wallet},{name:"الربط المحاسبي",icon:GitBranch},{name:"مراكز التكلفة",icon:Building2},{name:"الخزينة والبنوك",icon:CreditCard}]},
  {title:"حركات",items:[{name:"قيود اليومية",icon:ReceiptText},{name:"سندات القبض والصرف",icon:ReceiptText},{name:"دفاتر الشيكات ومتابعتها",icon:ReceiptText},{name:"أوامر الصرف والتوريد",icon:ClipboardList},{name:"التسويات المالية",icon:Scale},{name:"الأصول الثابتة",icon:Building2},{name:"فئات الأصول",icon:Tags},{name:"تشغيل إهلاك الأصول",icon:Wallet},{name:"استبعاد الأصول",icon:ReceiptText},{name:"حركات الأصول",icon:GitBranch}]},
  {title:"تقارير",items:[{name:"التقارير والتحليلات",icon:FileBarChart},{name:"ميزان المراجعة",icon:Scale},{name:"الأستاذ العام",icon:FileBarChart},{name:"قائمة الدخل",icon:FileBarChart},{name:"المركز المالي",icon:FileBarChart}]}
 ]},
 { title:"علاقات العملاء",icon:Users,sections:[{title:"بيانات أساسية",items:[{name:"علاقات العملاء",icon:Users},{name:"تصنيفات العملاء",icon:Tags},{name:"أهداف العملاء",icon:Award}]},{title:"حركات",items:[{name:"الحملات التسويقية",icon:Sparkles},{name:"الزيارات والمتابعات",icon:CalendarDays},{name:"زيارات الخدمة الميدانية",icon:MapPin},{name:"شكاوى وملاحظات العملاء",icon:ClipboardList},{name:"ولاء العملاء",icon:Award}]},{title:"تقارير",items:[{name:"تقارير علاقات العملاء",icon:FileBarChart}]}]},
 { title:"الموارد البشرية",icon:BriefcaseBusiness,sections:[
  {title:"بيانات أساسية",items:[{name:"الموارد البشرية",icon:BriefcaseBusiness},{name:"ملفات الموظفين",icon:Users},{name:"الهيكل التنظيمي",icon:GitBranch},{name:"الوظائف والتعيينات",icon:BriefcaseBusiness},{name:"أجهزة البصمة",icon:Activity}]},
  {title:"حركات",items:[{name:"الحضور والانصراف",icon:CalendarDays},{name:"الورديات",icon:CalendarDays},{name:"توزيع الورديات",icon:Users},{name:"سجل أحداث البصمة",icon:FileBarChart},{name:"العمل الإضافي",icon:Activity},{name:"الإجازات",icon:CalendarDays},{name:"العقود والتراخيص",icon:FileBarChart},{name:"التدريب",icon:Award},{name:"التأمينات",icon:ShieldCheck},{name:"العهد",icon:BriefcaseBusiness},{name:"الرواتب",icon:Wallet},{name:"عناصر المرتبات",icon:Wallet},{name:"مسيرات الرواتب",icon:Wallet},{name:"تفاصيل مسير الرواتب",icon:ClipboardList}]},
  {title:"تقارير",items:[{name:"التقييم الوظيفي",icon:Award},{name:"مؤشرات KPI للموارد البشرية",icon:FileBarChart},{name:"الاستقطاب والمرشحون",icon:Users}]}
 ]},
 { title:"الفاتورة الإلكترونية",icon:ReceiptText,sections:[{title:"بيانات أساسية",items:[{name:"إعدادات مصلحة الضرائب",icon:Settings2},{name:"حالة الربط والتكامل",icon:GitBranch}]},{title:"حركات",items:[{name:"الفاتورة الإلكترونية",icon:ReceiptText},{name:"الإيصال الإلكتروني",icon:ReceiptText}]},{title:"تقارير",items:[{name:"تقارير الفاتورة الإلكترونية",icon:FileBarChart}]}]},
 { title:"التصنيع",icon:Layers3,sections:[{title:"بيانات أساسية",items:[{name:"قوائم المواد BOM",icon:Boxes},{name:"مكونات قوائم المواد",icon:Boxes},{name:"مراحل التشغيل",icon:GitBranch},{name:"مراكز العمل",icon:Building2}]},{title:"حركات",items:[{name:"أوامر الإنتاج",icon:ClipboardList},{name:"صرف خامات الإنتاج",icon:Package},{name:"استلام الإنتاج التام",icon:Package},{name:"تكاليف الإنتاج",icon:Wallet},{name:"جودة الإنتاج",icon:ShieldCheck},{name:"انحرافات الإنتاج",icon:FileBarChart}]},{title:"تقارير",items:[{name:"تقارير التصنيع",icon:FileBarChart}]}]},
 { title:"المقاولات",icon:Building2,sections:[{title:"بيانات أساسية",items:[{name:"المشروعات",icon:Building2},{name:"المواقع والمراحل",icon:GitBranch},{name:"المقايسات وجداول الكميات",icon:ClipboardList},{name:"المقاولين والموردين",icon:Users}]},{title:"حركات",items:[{name:"المستخلصات",icon:ReceiptText},{name:"تكاليف المشروعات",icon:Wallet},{name:"أوامر الإسناد",icon:BriefcaseBusiness},{name:"المشتريات والمخازن للمشروعات",icon:Boxes},{name:"طلبات مواد المشروعات",icon:ClipboardList},{name:"تفاصيل طلبات المواد",icon:ClipboardList},{name:"حركات مواد المشروعات",icon:Package}]},{title:"تقارير",items:[{name:"تقارير المقاولات",icon:FileBarChart}]}]},
 { title:"المطاعم",icon:Utensils,sections:[
  {title:"بيانات أساسية",items:[{name:"لوحة المطاعم",icon:LayoutDashboard},{name:"فروع المطاعم",icon:GitBranch},{name:"الصالات والطاولات",icon:Building2},{name:"قوائم الطعام",icon:Utensils},{name:"الأصناف والإضافات",icon:Package},{name:"الوصفات والتكاليف",icon:ClipboardList},{name:"مكونات الوصفات",icon:Boxes},{name:"الموردون",icon:Truck},{name:"قواعد الضرائب والخدمة",icon:Scale},{name:"طرق الدفع",icon:CreditCard},{name:"مناطق التوصيل",icon:MapPin},{name:"الموظفون والورديات",icon:Users}]},
  {title:"حركات",items:[{name:"نقطة البيع POS",icon:ShoppingCart},{name:"طلبات المطعم",icon:ClipboardList},{name:"إدارة الحجوزات",icon:CalendarDays},{name:"شاشة المطبخ KDS",icon:Activity},{name:"تذاكر وتجهيز الطلبات",icon:ClipboardList},{name:"طلبات التوصيل",icon:Truck},{name:"طلبات الاستلام",icon:Package},{name:"المشتريات والاستلام",icon:ShoppingBag},{name:"تحويلات مخزون المطاعم",icon:GitBranch},{name:"الجرد والتسويات",icon:Scale},{name:"الهدر والتالف",icon:Boxes},{name:"إقفال الورديات والخزائن",icon:Wallet},{name:"المرتجعات والاسترداد",icon:ReceiptText}]},
  {title:"تقارير",items:[{name:"تقارير المطاعم",icon:FileBarChart},{name:"المبيعات والأصناف الأكثر طلبًا",icon:ShoppingCart},{name:"تكلفة الطعام وهامش الربح",icon:Scale},{name:"تحليل الوصفات والمكونات",icon:ClipboardList},{name:"حركة المخزون والهدر",icon:Boxes},{name:"أداء الفروع والطاولات",icon:Building2},{name:"أداء التوصيل وأوقات التحضير",icon:Truck},{name:"إنتاجية الموظفين والورديات",icon:Users},{name:"الضرائب وطرق الدفع",icon:CreditCard}]}
 ]},
 { title:"عن البرنامج",icon:Info,sections:[{title:"معلومات البرنامج",items:[{name:"عن البرنامج",icon:Info}]}]}
];
const money = (n:number) => new Intl.NumberFormat("ar-EG").format(n);
const roleLabels:Record<string,string>={owner:"مالك المنشأة",admin:"مدير النظام",accountant:"محاسب",manager:"مدير",operator:"مشغّل",viewer:"مشاهدة فقط"};
function AppContent(){
 const auth=useAuth();
 const memberRole=sessionStorage.getItem("zed-member-role")||"";
 const authenticated=Boolean(sessionStorage.getItem("zed-user-id"));
 const displayUserName=sessionStorage.getItem("zed-user-name")||"اسم المستخدم غير مسجل";
 const displayUserInitial=displayUserName.trim().charAt(0)||"؟";
 const canViewExecutive=memberRole.toLowerCase()==="admin"||sessionStorage.getItem("zed-is-platform-admin")==="true"; const [active,setActiveState]=useState(()=>{try{const saved=sessionStorage.getItem("zed-active-screen");const normalizedSaved=saved==="مجموعات البراندات"?"البراندات":saved==="الفئات"?"فئات الأصناف":saved;return normalizedSaved&&((canViewExecutive)||normalizedSaved!=="الملخص التنفيذي")?normalizedSaved:(canViewExecutive?"الملخص التنفيذي":"عن البرنامج");}catch{return canViewExecutive?"الملخص التنفيذي":"عن البرنامج";}}); const [editDirty,setEditDirty]=useState(false); const [pendingActive,setPendingActive]=useState<string|null>(null); const setActive=(next:string)=>{if(next==="الملخص التنفيذي"&&!canViewExecutive)return;if(editDirty){setPendingActive(next);window.dispatchEvent(new Event("zed:edit-request-close"));}else setActiveState(next);}; useEffect(()=>{try{sessionStorage.setItem("zed-active-screen",active);}catch{}},[active]); const [collapsed,setCollapsed]=useState(false); const [mobileMenuOpen,setMobileMenuOpen]=useState(false); const [period,setPeriod]=useState("آخر 30 يومًا"); const [expandedMain,setExpandedMain]=useState<string>("إعدادات عامة"); const [expandedSub,setExpandedSub]=useState<string>("إعدادات عامة::بيانات أساسية");
 useEffect(()=>{const group=nav.find(entry=>entry.sections.some(section=>section.items.some(item=>item.name===active)));if(!group)return;const section=group.sections.find(entry=>entry.items.some(item=>item.name===active));setExpandedMain(group.title);if(section)setExpandedSub(group.title+"::"+section.title);},[active]);
 const [referenceItem,setReferenceItem]=useState<ReferenceItemTemplate|null>(null);
 const selectReferenceItem=(template:ReferenceItemTemplate)=>{setReferenceItem(template);setActive("المخازن والأصناف");};
 const clearReferenceItem=()=>setReferenceItem(null);
 const [globalSearchOpen,setGlobalSearchOpen]=useState(false);
 const [globalSearchQuery,setGlobalSearchQuery]=useState("");
 useEffect(()=>{
  const handleGlobalSearch=(event:KeyboardEvent)=>{
   if((event.ctrlKey||event.metaKey)&&event.key.toLowerCase()==="k"){event.preventDefault();setGlobalSearchOpen(true);}
   if(event.key==="F1"){event.preventDefault();setGlobalSearchOpen(true);}
   if(event.key==="Escape")setGlobalSearchOpen(false);
  };
  const openGlobalSearch=()=>setGlobalSearchOpen(true);
  window.addEventListener("keydown",handleGlobalSearch);
  window.addEventListener("zed:open-global-search",openGlobalSearch);
  return ()=>{
   window.removeEventListener("keydown",handleGlobalSearch);
   window.removeEventListener("zed:open-global-search",openGlobalSearch);
  };
 },[]);
 const [notificationOpen,setNotificationOpen]=useState(false);
 const [helpOpen,setHelpOpen]=useState(false);
 const [notifications,setNotifications]=useState<Array<{id:number;title:string;body:string;notification_type:string|null;is_read:boolean;created_at:string;related_id:string|null}>>([]);
 const [notificationsLoading,setNotificationsLoading]=useState(false);
 const [notificationsError,setNotificationsError]=useState("");
 const notificationUserId=sessionStorage.getItem("zed-user-id")||"";
 const unreadNotifications=notifications.filter(item=>!item.is_read).length;
 const globalSearchItems=nav.flatMap(group=>group.sections.flatMap(section=>section.items.map(item=>({name:item.name,section:section.title,group:group.title}))));
 const filteredGlobalSearchItems=globalSearchItems.filter(item=>(canViewExecutive||item.name!=="الملخص التنفيذي")&&`${item.name} ${item.section} ${item.group}`.toLowerCase().includes(globalSearchQuery.trim().toLowerCase())).slice(0,10);

 const loadNotifications=async()=>{
  if(!supabase||!authenticated||!notificationUserId){setNotifications([]);setNotificationsError("سجّل الدخول إلى المنشأة لعرض إشعارات حسابك.");return;}
  setNotificationsLoading(true);setNotificationsError("");
  try{
   const {data,error}=await supabase.from("notifications").select("id,title,body,notification_type,is_read,created_at,related_id").eq("user_id",notificationUserId).order("created_at",{ascending:false}).limit(30);
   if(error)throw error;
   setNotifications((data||[]) as Array<{id:number;title:string;body:string;notification_type:string|null;is_read:boolean;created_at:string;related_id:string|null}>);
  }catch(error:any){setNotificationsError("تعذر تحميل الإشعارات: "+(error?.message||String(error)));setNotifications([]);}
  finally{setNotificationsLoading(false);}
 };
 useEffect(()=>{void loadNotifications();},[authenticated,notificationUserId]);
 const markNotificationRead=async(id:number)=>{
  if(!supabase||!notificationUserId)return;
  const {error}=await supabase.from("notifications").update({is_read:true,read_at:new Date().toISOString()}).eq("id",id).eq("user_id",notificationUserId);
  if(error){setNotificationsError("تعذر تحديث حالة الإشعار: "+error.message);return;}
  setNotifications(items=>items.map(item=>item.id===id?{...item,is_read:true}:item));
 };
 const markAllNotificationsRead=async()=>{
  if(!supabase||!notificationUserId||!unreadNotifications)return;
  const {error}=await supabase.from("notifications").update({is_read:true,read_at:new Date().toISOString()}).eq("user_id",notificationUserId).eq("is_read",false);
  if(error){setNotificationsError("تعذر تعليم الإشعارات كمقروءة: "+error.message);return;}
  setNotifications(items=>items.map(item=>({...item,is_read:true})));
 };
 useEffect(()=>{
  const root=document.documentElement;
  const defaults:Record<string,string>={
   "--zed-topbar-bg":"#FFFFFF",
   "--zed-topbar-text":"#38244C",
   "--zed-screen-bg":"#FFFFFF",
   "--zed-screen-title-color":"#3E007D",
   "--zed-screen-title-size":"24px",
   "--zed-main-font":"'Tajawal',sans-serif",
   "--zed-subheading-font":"'Tajawal',sans-serif",
   "--zed-header-font":"'Tajawal',sans-serif",
   "--zed-policy-font":"'Tajawal',sans-serif",
   "--zed-body-color":"#241735",
   "--zed-screen-title-font":"'Tajawal',sans-serif",
   "--zed-screen-title-weight":"800",
   "--zed-body-size":"14px",
   "--zed-topbar-size":"14px",
   "--zed-section-title-size":"17px",
   "--zed-subheading-size":"15px",
   "--zed-table-head-size":"15px",
   "--zed-table-body-size":"14px",
   "--zed-table-header-bg":"#3E007D",
   "--zed-table-header-color":"#FFFFFF",
   "--zed-table-row-alt":"#FAF8FC",
   "--zed-table-row-hover":"#F5EFFB"
  };
  Object.entries(defaults).forEach(([key,value])=>root.style.setProperty(key,value));
  const companyId=sessionStorage.getItem("zed-company-id")||"";
  if(!authenticated||!companyId||!supabase)return;
  const policyVars:Record<string,string>={
   "visual_identity.primary_color":"--zed-primary",
   "visual_identity.secondary_color":"--zed-secondary",
   "visual_identity.accent_color":"--zed-accent",
   "visual_identity.screen_title_color":"--zed-screen-title-color",
   "visual_identity.table_header_color":"--zed-table-header-bg",
   "visual_identity.table_header_text_color":"--zed-table-header-color",
   "visual_identity.table_row_alt_color":"--zed-table-row-alt",
   "visual_identity.table_row_hover_color":"--zed-table-row-hover"
  };
  const fontPolicyKeys=["appearance.header_text","appearance.main_heading","appearance.subheading_1","appearance.subheading_2","appearance.subheading_3","appearance.body_text","visual_identity.heading_1","visual_identity.heading_2","visual_identity.heading_3","visual_identity.heading_4","visual_identity.heading_5"];
  const policyKeys=[...Object.keys(policyVars),"appearance.header_background","appearance.screen_background","visual_identity.background_color",...fontPolicyKeys];
  let cancelled=false;
  void supabase.from("erp_program_policies").select("policy_key,policy_value,is_enabled")
   .eq("company_id",companyId).in("policy_key",policyKeys)
   .then(({data,error})=>{
    if(cancelled||error||!data)return;
    const enabled=data.filter((row:any)=>row.is_enabled===true);
    const hex=(value:any)=>/^#[0-9a-fA-F]{6}$/.test(String(value||""));
    const parseStyle=(value:any)=>{try{const parsed=JSON.parse(String(value||"{}"));return parsed&&typeof parsed==="object"?parsed:{};}catch{return {};}};
    const appearanceHeader=enabled.find((row:any)=>row.policy_key==="appearance.header_background");
    if(appearanceHeader&&hex(appearanceHeader.policy_value))root.style.setProperty("--zed-topbar-bg",appearanceHeader.policy_value);
    const legacyScreen=enabled.find((row:any)=>row.policy_key==="appearance.screen_background");
    const identityScreen=enabled.find((row:any)=>row.policy_key==="visual_identity.background_color");
    const screenBackground=identityScreen||legacyScreen;
    if(screenBackground&&hex(screenBackground.policy_value))root.style.setProperty("--zed-screen-bg",screenBackground.policy_value);
    const applyFontPolicy=(key:string,target:string,min:number,max:number,fallback:number)=>{const row=enabled.find((item:any)=>item.policy_key===key);if(!row)return;const style=parseStyle(row.policy_value);const size=Number(style.size??fallback);if(Number.isFinite(size))root.style.setProperty(target,Math.min(max,Math.max(min,size))+"px");if(["Tajawal","Kufam","Romman"].includes(style.font)){const family="'"+style.font+"',sans-serif";const fontTarget=key==="appearance.header_text"?"--zed-header-font":key==="appearance.main_heading"||key==="visual_identity.heading_1"?"--zed-main-font":key==="appearance.subheading_1"?"--zed-subheading-font":key==="appearance.subheading_2"||key==="appearance.subheading_3"?"--zed-secondary-font":"--zed-policy-font";root.style.setProperty(fontTarget,family);if(key==="appearance.body_text")root.style.setProperty("--zed-policy-font",family);}if(style.bold!==undefined)root.style.setProperty(key==="appearance.main_heading"?"--zed-screen-title-weight":"--zed-policy-weight",style.bold?"900":"600");if(hex(style.color)){if(key==="appearance.header_text")root.style.setProperty("--zed-topbar-text",style.color);else if(key==="appearance.main_heading"||key==="visual_identity.heading_1")root.style.setProperty("--zed-screen-title-color",style.color);else if(key==="appearance.body_text"||key==="visual_identity.heading_5")root.style.setProperty("--zed-body-color",style.color);else root.style.setProperty("--zed-subheading-color",style.color);}};
    applyFontPolicy("appearance.header_text","--zed-topbar-size",12,18,14);
    applyFontPolicy("appearance.main_heading","--zed-screen-title-size",20,28,24);
    applyFontPolicy("visual_identity.heading_1","--zed-screen-title-size",20,28,24);
    applyFontPolicy("appearance.subheading_1","--zed-section-title-size",15,22,17);
    applyFontPolicy("appearance.subheading_2","--zed-subheading-size",14,20,15);
    applyFontPolicy("appearance.subheading_3","--zed-subheading-size",13,18,14);
    applyFontPolicy("appearance.body_text","--zed-body-size",8,18,14);
    applyFontPolicy("visual_identity.heading_2","--zed-section-title-size",8,22,20);
    applyFontPolicy("visual_identity.heading_3","--zed-subheading-size",8,20,17);
    applyFontPolicy("visual_identity.heading_4","--zed-table-head-size",8,18,15);
    applyFontPolicy("visual_identity.heading_5","--zed-table-body-size",8,16,13);
    enabled.forEach((row:any)=>{
     const cssVar=policyVars[row.policy_key];
     if(cssVar&&hex(row.policy_value)){
      root.style.setProperty(cssVar,row.policy_value);
      if(row.policy_key==="visual_identity.primary_color"){root.style.setProperty("--zed-primary-deep",row.policy_value);root.style.setProperty("--zed-neon-purple",row.policy_value);}
      if(row.policy_key==="visual_identity.secondary_color")root.style.setProperty("--zed-orange",row.policy_value);
      if(row.policy_key==="visual_identity.accent_color"){root.style.setProperty("--zed-pink",row.policy_value);root.style.setProperty("--zed-neon-pink",row.policy_value);}
     }
    });
   });
  return ()=>{cancelled=true;};
 },[authenticated]); const [exitDialog,setExitDialog]=useState(false); const [pendingExit,setPendingExit]=useState(false); const [toastMessage,setToastMessage]=useState("");
 useEffect(()=>{
  let timer:ReturnType<typeof window.setTimeout>|undefined;
  const showToast=(event:Event)=>{const detail=(event as CustomEvent<{message?:string}>).detail;if(!detail?.message)return;setToastMessage(detail.message);if(timer)window.clearTimeout(timer);timer=window.setTimeout(()=>setToastMessage(""),3000);};
  window.addEventListener("zed:toast",showToast);
  return()=>{window.removeEventListener("zed:toast",showToast);if(timer)window.clearTimeout(timer);};
 },[]);
 useEffect(()=>{
  const editState=(event:Event)=>setEditDirty(Boolean((event as CustomEvent<{dirty?:boolean}>).detail?.dirty));
  const editClosed=()=>setEditDirty(false);
  const editCancelled=()=>{setPendingActive(null);setPendingExit(false);};
  window.addEventListener("zed:edit-state",editState);window.addEventListener("zed:edit-closed",editClosed);window.addEventListener("zed:edit-navigation-cancel",editCancelled);
  return()=>{window.removeEventListener("zed:edit-state",editState);window.removeEventListener("zed:edit-closed",editClosed);window.removeEventListener("zed:edit-navigation-cancel",editCancelled);};
 },[]);
 useEffect(()=>{if(!editDirty&&pendingActive!==null){setActiveState(pendingActive);setPendingActive(null);}},[editDirty,pendingActive]);
 useEffect(()=>{if(!editDirty&&pendingExit){setExitDialog(true);setPendingExit(false);}},[editDirty,pendingExit]);
 const [quickOpen,setQuickOpen]=useState(false); const [favorites,setFavorites]=useState<string[]>(()=>{try{return JSON.parse(localStorage.getItem("zed-favorites")||"[]")}catch{return []}}); const toggleFavorite=(name:string)=>setFavorites(current=>{const next=current.includes(name)?current.filter(x=>x!==name):[...current,name];try{localStorage.setItem("zed-favorites",JSON.stringify(next))}catch{}return next;}); const [dashboardFilters,setDashboardFilters]=useState<string[]>(Array(5).fill(""));
 const lastContentTarget=useRef<HTMLElement|null>(null);
 useEffect(()=>{
  const rememberTarget=(event:FocusEvent)=>{
   const target=event.target;
   if(!(target instanceof HTMLElement))return;
   if(target.closest(".quick-task-toolbar"))return;
   if(target.closest(".main .content"))lastContentTarget.current=target;
  };
  document.addEventListener("focusin",rememberTarget,true);
  document.addEventListener("pointerdown",rememberTarget,true);
  return()=>{document.removeEventListener("focusin",rememberTarget,true);document.removeEventListener("pointerdown",rememberTarget,true);};
 },[]);
 const runQuickTask=async(task:"add"|"delete"|"save"|"edit"|"preview"|"refresh"|"excel"|"pdf"|"cancel-preview"|"print")=>{
  const root=document.querySelector<HTMLElement>(".main .content");
  const notify=(message:string)=>window.dispatchEvent(new CustomEvent("zed:toast",{detail:{message}}));
  if(!root){notify("لا توجد شاشة نشطة لتنفيذ المهمة.");return;}
  const normalize=(value:string)=>value.replace(/\s+/g," ").trim();
  const visible=(element:HTMLElement)=>element.isConnected&&element.getClientRects().length>0&&!element.hasAttribute("disabled")&&element.getAttribute("aria-disabled")!=="true";
  const remembered=lastContentTarget.current&&root.contains(lastContentTarget.current)?lastContentTarget.current:null;
  const rememberedRow=remembered?.closest<HTMLElement>("tr,[role=row],.data-row,.grid-row");
  const selectedRow=root.querySelector<HTMLElement>('tr[aria-selected="true"],tr.selected,tr.is-selected,tr.row-selected,[role="row"][aria-selected="true"],.data-row.selected,.grid-row.selected');
  const preferredRow=rememberedRow||selectedRow;
  const actionValue=(button:HTMLElement)=>button.dataset.quickAction||"";
  const aliases:Record<string,string[]>={
   add:["add","create","new"],delete:["delete","remove"],save:["save","submit"],edit:["edit","update"],preview:["preview","view"],refresh:["refresh","reload"],"cancel-preview":["cancel-preview","close-preview"],excel:["excel","export-excel"],pdf:["pdf","export-pdf"],print:["print"]
  };
  const explicit=(key:string)=>{
   const keys=aliases[key]||[key];
   let items=Array.from(root.querySelectorAll<HTMLButtonElement>("[data-quick-action]")).filter(button=>visible(button)&&keys.includes(actionValue(button)));
   if(preferredRow){const inRow=items.filter(button=>preferredRow.contains(button));if(inRow.length)items=inRow;}
   return items;
  };
  const clickUnique=(key:string,labels:string[],options:{preferRow?:boolean;preferForm?:boolean}={})=>{
   let items=explicit(key);
   if(!items.length){
    const matches=(button:HTMLButtonElement)=>{
     const label=normalize(button.innerText||button.getAttribute("aria-label")||button.title||"");
     if(labels.includes(label))return true;
     if(key==="add")return !label.startsWith("إضافة كل ")&&/^(إضافة|إنشاء)(\s|$)/.test(label);
     if(key==="save")return /^(حفظ|تسجيل)(\s|$)/.test(label);
     if(key==="edit")return /^(تعديل|تحرير)(\s|$)/.test(label);
     if(key==="refresh")return /^(تحديث|إعادة تحميل)(\s|$)/.test(label);
     if(key==="preview")return /^(معاينة|عرض التفاصيل)(\s|$)/.test(label);
     return false;
    };
    items=Array.from(root.querySelectorAll<HTMLButtonElement>("button")).filter(button=>visible(button)&&matches(button));
   }
   if(options.preferRow&&preferredRow){const inRow=items.filter(button=>preferredRow.contains(button));if(inRow.length)items=inRow;}
   if(options.preferForm){
    const dialog=remembered?.closest<HTMLElement>('[role="dialog"]')||root.querySelector<HTMLElement>('[role="dialog"]');
    const form=remembered?.closest<HTMLElement>("form")||dialog?.querySelector<HTMLElement>("form")||dialog;
    if(form){const inForm=items.filter(button=>form.contains(button));if(inForm.length)items=inForm;}
   }
   if(key==="add"&&items.length>1){const primary=items.filter(button=>button.classList.contains("primary")||button.classList.contains("btn-primary")||button.classList.contains("module-primary"));if(primary.length)items=primary;}
   if(items.length!==1){notify(items.length>1?"يوجد أكثر من إجراء مطابق. حدّد السجل أو افتح نموذج التعديل أولاً لتنفيذ المهمة على الشاشة الحالية بأمان.":"لا يوجد إجراء مطابق متاح في الشاشة الحالية.");return false;}
   items[0].click();return true;
  };
  if(task==="add"){clickUnique("add",["إضافة","إضافة مستخدم","إضافة سجل مستخدم","قيد جديد","إصدار","فتح المحضر","موظف جديد","جديد","إضافة جديد","إضافة بند","إنشاء","سجل جديد"]);return;}
  if(task==="delete"){
   const row=preferredRow;
   const remove=row?.querySelector<HTMLButtonElement>('[data-quick-action="delete"],button[title*="حذف"],button[aria-label*="حذف"],button[title*="إزالة"],button[aria-label*="إزالة"]');
   if(remove&&visible(remove)){remove.click();return;}
   notify("حدد السجل المطلوب من الجدول أولاً، ثم اضغط حذف.");return;
  }
  if(task==="save"){clickUnique("save",["حفظ","حفظ التغييرات","حفظ السجل","تسجيل"],{preferForm:true});return;}
  if(task==="edit"){clickUnique("edit",["تعديل","تحرير","تعديل السجل"],{preferRow:true});return;}
  if(task==="preview"){clickUnique("preview",["معاينة","عرض التفاصيل"],{preferRow:true});return;}
  if(task==="refresh"){clickUnique("refresh",["تحديث","تحديث البيانات","تحديث القائمة","إعادة تحميل","تحديث الشاشة"]);return;}
  if(task==="cancel-preview"){
   const dialogs=Array.from(root.querySelectorAll<HTMLElement>('[role="dialog"],.invoice-picker-backdrop,.preview-modal,.modal-backdrop')).filter(visible);
   const dialog=dialogs[dialogs.length-1];
   const close=dialog?.querySelector<HTMLButtonElement>('button[aria-label*="إغلاق"],button[title*="إغلاق"],button[data-quick-action="cancel-preview"]');
   if(close&&visible(close)){close.click();return;}
   notify("لا توجد نافذة معاينة أو نافذة مفتوحة يمكن إغلاقها.");return;
  }
  if(task==="excel"){
   const table=Array.from(root.querySelectorAll<HTMLTableElement>("table")).find(visible);
   const {default:ExcelJS}=await import("exceljs");
   if(!table){notify("لا يوجد جدول ظاهر لتصديره إلى Excel.");return;}
   const workbook=new ExcelJS.Workbook();
   const worksheet=workbook.addWorksheet("تصدير زد");
   const rows=Array.from(table.querySelectorAll("tr")).map(row=>Array.from(row.querySelectorAll("th,td")).map(cell=>normalize(cell.textContent||"")));
   worksheet.addRows(rows);
   if(rows.length){worksheet.getRow(1).font={bold:true};worksheet.views=[{state:"frozen",ySplit:1,rightToLeft:true}];}
   const buffer=await workbook.xlsx.writeBuffer();
   const blob=new Blob([buffer as BlobPart],{type:"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"});
   const url=URL.createObjectURL(blob);const link=document.createElement("a");link.href=url;link.download="zed-export.xlsx";link.click();URL.revokeObjectURL(url);
   notify("تم تصدير جدول الشاشة الحالية إلى ملف Excel بصيغة XLSX.");return;
  }
  if(task==="pdf"||task==="print"){window.print();return;}
 };
 const showQuickTasks=active!=="الملخص التنفيذي"&&active!=="شركات الشحن"&&active!=="الشحن والنقل";

 return <ReferenceItemContext.Provider value={{referenceItem,useReferenceItem:selectReferenceItem,clearReferenceItem}}><div className="shell">
  <aside className={"sidebar"+(collapsed?" collapsed":"")+(mobileMenuOpen?" mobile-open":"")}>
   <div className="brand"><div className="brand-mark"><img src={ZED_LOGO_WHITE} alt="شعار زد"/></div><div className="brand-copy"><b>زد</b><span>ERP • BUSINESS OS</span><i>منظومة واحدة لإدارة أعمالك</i></div><button className="collapse" onClick={()=>{if(window.matchMedia("(max-width: 800px)").matches)setMobileMenuOpen(false);else setCollapsed(!collapsed)}} title={collapsed?"إظهار القوائم":"إخفاء القوائم"} aria-label={collapsed?"إظهار القوائم":"إخفاء القوائم"}>{collapsed?<PanelRightOpen size={18}/>:<PanelRightClose size={18}/>}</button></div>
   <div className="workspace"><div className="workspace-icon">س</div><div className="workspace-copy"><b>زد للتجارة</b><span>المقر الرئيسي · مصر</span></div><ChevronDown size={15}/></div>
   <div className="nav-scroll">
    {nav.map(group=><section className="nav-group" key={group.title}><button type="button" className={"nav-main-toggle"+(expandedMain===group.title?" expanded":"")} title={group.title} aria-label={group.title} aria-expanded={expandedMain===group.title} onClick={()=>{const opening=collapsed||expandedMain!==group.title;if(collapsed)setCollapsed(false);setExpandedMain(opening?group.title:"");if(opening&&group.sections[0])setExpandedSub(group.title+"::"+group.sections[0].title);}}><group.icon size={18}/><span>{group.title}</span><ChevronDown className="nav-main-chevron" size={16}/></button>{expandedMain===group.title&&<div className="nav-main-content">{group.sections.map(section=>{const subKey=group.title+"::"+section.title;return <div className="nav-subgroup" key={subKey}><button type="button" className={"nav-subgroup-toggle"+(expandedSub===subKey?" expanded":"")} aria-expanded={expandedSub===subKey} onClick={()=>setExpandedSub(current=>current===subKey?"":subKey)}><span>{section.title}</span><ChevronDown size={14}/></button>{expandedSub===subKey&&<div className="nav-subgroup-items">{section.items.filter(item=>item.name!=="الملخص التنفيذي"||canViewExecutive).length?section.items.filter(item=>item.name!=="الملخص التنفيذي"||canViewExecutive).map(item=><div className="nav-entry" key={item.name}><button className={active===item.name?"nav-item active":"nav-item"} onClick={()=>{setActive(item.name);setMobileMenuOpen(false)}}><item.icon size={18}/><span>{item.name}</span>{item.name==="المبيعات"&&<i>12</i>}</button><button className={favorites.includes(item.name)?"nav-favorite active":"nav-favorite"} title={favorites.includes(item.name)?"إزالة من المفضلة":"إضافة إلى الوصول السريع"} aria-label={(favorites.includes(item.name)?"إزالة ":"إضافة ")+item.name+(favorites.includes(item.name)?" من المفضلة":" إلى المفضلة")} onClick={()=>toggleFavorite(item.name)}><Heart size={15} fill={favorites.includes(item.name)?"currentColor":"none"}/></button></div>):<div className="nav-empty">لا توجد شاشات مضافة حاليًا</div>}</div>}</div>})}</div>}</section>)}
   </div>
   <div className="sidebar-bottom"><div className="help-card"><div className="help-icon"><LifeBuoy size={18}/></div><b>تحتاج إلى مساعدة؟</b><span>فريق زد معك خطوة بخطوة</span><button onClick={()=>setHelpOpen(true)}>تواصل مع الدعم <ChevronLeft size={14}/></button></div></div>
  </aside>
  {mobileMenuOpen&&<button className="mobile-menu-backdrop" aria-label="إغلاق القوائم" onClick={()=>setMobileMenuOpen(false)}/>}
  <main className="main">
   <header className="topbar"><button type="button" className="mobile-menu-trigger header-icon-action" aria-label="فتح القوائم" aria-expanded={mobileMenuOpen} onClick={()=>setMobileMenuOpen(true)}><Menu size={18}/><span>القائمة</span></button><div className="crumb"><img className="topbar-brand-logo" src={zed_LOGO} alt="شعار زد"/><span>زد</span><ChevronLeft size={14}/><b>{active}</b><button type="button" className="icon-btn header-icon-action refresh-screen screen-title-refresh" title="تحديث الشاشة" aria-label="تحديث الشاشة" onClick={()=>window.location.reload()}><RefreshCw size={17}/><span>تحديث</span></button></div><div className="top-actions"><button type="button" className="search" aria-label="بحث عام في شاشات زد" onClick={()=>{setGlobalSearchOpen(true);setGlobalSearchQuery("");}}><Search size={17}/><span>ابحث عن أي شاشة...</span><kbd>Ctrl K / ⌘ K</kbd></button>{canViewExecutive&&<button className="icon-btn header-icon-action executive-shortcut" title="الملخص التنفيذي" aria-label="الملخص التنفيذي" onClick={()=>setActive("الملخص التنفيذي")}><LayoutDashboard size={17}/><span>الملخص</span></button>}<div className="quick-access-wrap"><button className={"icon-btn header-icon-action quick-access-trigger"+(quickOpen?" active":"")} title="الوصول السريع" aria-label="إظهار الوصول السريع" aria-expanded={quickOpen} onClick={()=>setQuickOpen(!quickOpen)}><Sparkles size={17}/><span>الوصول السريع</span></button>{quickOpen&&<div className="quick-access-popover"><div className="quick-access-head"><div><b>الوصول السريع</b><span>شاشاتك المفضلة</span></div><Heart size={17} fill="currentColor"/></div>{favorites.length?favorites.map(name=><button className="quick-access-item" key={"quick-"+name} onClick={()=>{setActive(name);setQuickOpen(false)}}><span>{name}</span><ChevronLeft size={15}/></button>):<div className="quick-access-empty">لم تضف شاشات للمفضلة بعد. استخدم علامة القلب بجوار أي شاشة.</div>}</div>}</div><div className="top-action-anchor"><button type="button" className={"icon-btn header-icon-action"+(notificationOpen?" active":"")} title="الإشعارات" aria-label="الإشعارات" aria-expanded={notificationOpen} onClick={()=>{setNotificationOpen(v=>!v);setHelpOpen(false);}}><Bell size={17}/><span>الإشعارات</span>{unreadNotifications>0&&<em className="notification-count">{Math.min(99,unreadNotifications)}</em>}</button>
 {notificationOpen&&<section className="top-action-popover notification-popover" role="dialog" aria-label="مركز الإشعارات" dir="rtl">
  <header><div><b>مركز الإشعارات</b><small>{unreadNotifications?unreadNotifications+" إشعار غير مقروء":"الإشعارات الخاصة بحسابك"}</small></div><button type="button" title="تحديث" aria-label="تحديث الإشعارات" onClick={()=>void loadNotifications()} disabled={notificationsLoading}><RefreshCw size={15}/></button><button type="button" title="إغلاق" aria-label="إغلاق الإشعارات" onClick={()=>setNotificationOpen(false)}><X size={16}/></button></header>
  {notificationsError&&<p className="top-popover-message" role="status">{notificationsError}</p>}
  {authenticated&&notifications.length>0&&<div className="notification-toolbar"><span>{notifications.length} إشعار</span><button type="button" onClick={()=>void markAllNotificationsRead()} disabled={!unreadNotifications}>تعليم الكل كمقروء</button></div>}
  <div className="notification-list">{notificationsLoading?<div className="top-popover-empty">جارٍ تحميل الإشعارات...</div>:notifications.length?notifications.map(item=><article key={item.id} className={"notification-item"+(item.is_read?" read":"")}><button type="button" className="notification-item-main" onClick={()=>void markNotificationRead(item.id)}><i/><span><b>{item.title||"إشعار جديد"}</b><small>{item.body||"لا توجد تفاصيل إضافية."}</small><time>{new Date(item.created_at).toLocaleString("ar-EG")}</time></span></button>{!item.is_read&&<button type="button" className="notification-mark-read" aria-label="تعليم كمقروء" title="تعليم كمقروء" onClick={()=>void markNotificationRead(item.id)}>✓</button>}</article>):<div className="top-popover-empty"><Bell size={22}/><b>لا توجد إشعارات لعرضها</b><span>{authenticated?"ستظهر هنا الإشعارات المرتبطة بحسابك عند وصولها.":"سجّل الدخول لعرض إشعارات المنشأة."}</span></div>}</div>
 </section>}
 </div>
 <div className="top-action-anchor"><button type="button" className={"icon-btn header-icon-action"+(helpOpen?" active":"")} title="المساعدة" aria-label="المساعدة" aria-expanded={helpOpen} onClick={()=>{setHelpOpen(v=>!v);setNotificationOpen(false);}}><CircleHelp size={17}/><span>المساعدة</span></button>
 {helpOpen&&<section className="top-action-popover help-popover" role="dialog" aria-label="مركز المساعدة" dir="rtl">
  <header><div><b>مركز المساعدة</b><small>إرشادات سريعة لاستخدام زد</small></div><button type="button" title="إغلاق" aria-label="إغلاق المساعدة" onClick={()=>setHelpOpen(false)}><X size={16}/></button></header>
  <div className="help-intro"><LifeBuoy size={21}/><span>اختر الموضوع الذي تريد المساعدة فيه، وسنفتح لك الشاشة المرتبطة به.</span></div>
  <div className="help-links">
   <button type="button" onClick={()=>{setActive("بيانات البرنامج");setHelpOpen(false);}}><Settings2 size={17}/><span><b>إعداد البرنامج</b><small>بيانات البرنامج والهوية البصرية</small></span><ChevronLeft size={15}/></button>
   <button type="button" onClick={()=>{setActive("المستخدمين");setHelpOpen(false);}}><Users size={17}/><span><b>المستخدمون والصلاحيات</b><small>الحسابات والعضويات وصلاحيات الوصول</small></span><ChevronLeft size={15}/></button>
   <button type="button" onClick={()=>{setActive("سياسات البرنامج");setHelpOpen(false);}}><ShieldCheck size={17}/><span><b>سياسات البرنامج</b><small>التفعيل والتكويد وضوابط التشغيل</small></span><ChevronLeft size={15}/></button>
   <button type="button" onClick={()=>{setActive("التقارير والتحليلات");setHelpOpen(false);}}><Info size={17}/><span><b>التقارير والتحليلات</b><small>متابعة التقارير والمؤشرات التشغيلية</small></span><ChevronLeft size={15}/></button>
  </div>
  <footer>زد ERP · مركز المساعدة والإرشادات</footer>
 </section>}
 </div></div><div className="top-user" title={displayUserName} aria-label={displayUserName}><div className="avatar top-user-avatar">{sessionStorage.getItem("zed-user-avatar")||sessionStorage.getItem("zed-user-photo")?<img src={sessionStorage.getItem("zed-user-avatar")||sessionStorage.getItem("zed-user-photo")||""} alt="صورة المستخدم"/>:displayUserInitial}</div><div className="top-user-details"><span className="top-user-name">{displayUserName}</span><span className="top-user-role">{roleLabels[memberRole]||"استكشاف الواجهة"}</span><button type="button" className="top-user-logout" aria-label="خروج من البرنامج" title="خروج من البرنامج" onClick={()=>{if(editDirty){setPendingExit(true);window.dispatchEvent(new Event("zed:edit-request-close"));}else setExitDialog(true);}}><LogOut size={12}/><span>تسجيل الخروج</span></button></div><ChevronDown size={13}/></div></header>
   {showQuickTasks&&<nav className="quick-task-toolbar" aria-label="المهام السريعة">
    <button type="button" onClick={()=>runQuickTask("add")} aria-label="مهمة سريعة: إضافة">إضافة</button><button type="button" onClick={()=>runQuickTask("delete")} aria-label="مهمة سريعة: حذف">حذف</button><button type="button" onClick={()=>runQuickTask("save")} aria-label="مهمة سريعة: حفظ">حفظ</button><button type="button" onClick={()=>runQuickTask("edit")} aria-label="مهمة سريعة: تعديل">تعديل</button><button type="button" onClick={()=>runQuickTask("preview")} aria-label="مهمة سريعة: معاينة">معاينة</button><button type="button" onClick={()=>runQuickTask("refresh")} aria-label="مهمة سريعة: تحديث">تحديث</button><button type="button" onClick={()=>runQuickTask("excel")} aria-label="مهمة سريعة: Excel">Excel</button><button type="button" onClick={()=>runQuickTask("pdf")} aria-label="مهمة سريعة: PDF">PDF</button><button type="button" onClick={()=>runQuickTask("cancel-preview")} aria-label="مهمة سريعة: إلغاء المعاينة">إلغاء المعاينة</button><button type="button" onClick={()=>runQuickTask("print")} aria-label="مهمة سريعة: طباعة">طباعة</button>
   </nav>}
   <div className="content">
    <div className="welcome-row"><div><div className="eyebrow"><Sparkles size={14}/> الأربعاء، ٢٥ نوفمبر ٢٠٢٦</div><h1>صباح الخير، <span>أهلاً بعودتك</span> 👋</h1><p>إليك نظرة شاملة على أداء أعمالك وما يحدث في زد اليوم.</p></div><div className="welcome-actions"><label className="executive-period"><CalendarDays size={16}/><select value={period} onChange={e=>setPeriod(e.target.value)}><option>اليوم</option><option>آخر 7 أيام</option><option>آخر 30 يومًا</option><option>هذا الشهر</option><option>هذا الربع</option><option>هذا العام</option><option>العام السابق</option></select><ChevronDown size={14}/></label><button className="btn-primary" onClick={()=>setActive("المبيعات")}><Plus size={17}/> عملية جديدة</button></div></div>
    <Suspense fallback={<div className="workspace-loading" role="status">جارٍ تحميل الشاشة...</div>}>{expandedMain==="المطاعم"&&nav.some(group=>group.title==="المطاعم"&&group.sections.some(section=>section.items.some(item=>item.name===active)))?<RestaurantWorkspace name={active}/>:active==="عن البرنامج"?<section className="about-program"><div className="about-program-brand"><img src={zed_LOGO} alt="شعار زد"/><div><h2>زد</h2><p>منظومة واحدة لإدارة أعمالك</p></div></div><h3>منظومة إدارة الأعمال المتكاملة</h3><p>زد منصة لإدارة وربط العمليات التجارية والمخزون والحسابات والموارد البشرية وعلاقات العملاء في مساحة عمل موحدة.</p><div className="about-program-grid"><article><small>اسم البرنامج</small><b>زد ERP</b></article><article><small>النسخة</small><b>ZED React</b></article><article><small>تاريخ الإصدار</small><b>15 ديسمبر 2026</b></article></div><p className="about-program-note">إصدار زد بتقنية React، مرتبط بقاعدة البيانات المشتركة مع سلسلة. تُستكمل وظائف الشاشات تدريجيًا مع الحفاظ على تكامل البيانات بين النظامين.</p></section>:active==="الملخص التنفيذي"&&canViewExecutive?<ExecutiveDashboard period={period} onNavigate={setActive}/>:active==="الملخص التنفيذي"?<section className="executive-live-empty" role="alert">لا تملك صلاحية عرض الملخص التنفيذي.</section>:active==="إدارة التطبيقات"?<UsersWorkspace initialTab="types" managementMode/>:active==="الحضور والانصراف"?<LiveBusinessWorkspace name={active}/>:(["المقايسات وجداول الكميات","طلبات مواد المشروعات","تفاصيل طلبات المواد","حركات مواد المشروعات","تكاليف المشروعات","قوائم المواد BOM","مكونات قوائم المواد","أوامر الإنتاج","صرف خامات الإنتاج","جودة الإنتاج","انحرافات الإنتاج","الأصول الثابتة","فئات الأصول","تشغيل إهلاك الأصول","استبعاد الأصول","حركات الأصول","الحملات التسويقية","حملات تسويقية","نقاط التشغيل","طاقة السيارات","نقاط العملاء","نقاط الأصناف","التسويات المالية","مراحل التشغيل","ولاء العملاء","المقاولين والموردين","أوامر الإسناد","إدارة رحلات السيارات","مراكز التكلفة","مراكز العمل","علاقات العملاء","شكاوى وملاحظات العملاء","الزيارات والمتابعات","زيارات الخدمة الميدانية","المشروعات","أهداف العملاء","الحضور والانصراف","الإجازات","الورديات","توزيع الورديات","أجهزة البصمة","سجل أحداث البصمة","عناصر المرتبات","مسيرات الرواتب","تفاصيل مسير الرواتب","قوائم الأسعار"].includes(active))?<AdvancedOperationsWorkspace name={active}/>:active==="النسخ الاحتياطي"?<BackupWorkspace/>:["مركز النشاط","تشغيل النشاط","مراجعة الحركات","قائمة اعتماد القيود"].includes(active)?<OperationsAdminWorkspace name={active}/>:active==="أوامر التوريد"||active==="أذون التجهيز"?<LiveBusinessWorkspace name={active}/>:active==="إعلانات التطبيق"?<AppAdsWorkspace/>:active==="فترات التوصيل"?<DeliveryPeriodsWorkspace/>:active==="أوامر البيع"?<SalesOrderWorkspace/>:active==="ربط الأصناف بالموردين"?<SupplierItemLinksWorkspace/>:active==="حوافز الموردين"?<SupplierIncentivesWorkspace/>:active==="طلب شراء"?<PurchaseRequestWorkspace/>:active==="أوامر الشراء"?<PurchaseOrderWorkspace/>:((active==="العملاء"?<LivePartiesWorkspace kind="customer"/>:active==="ائتمان العملاء"?<CustomerCreditWorkspace/>:active==="الموردون"?<LivePartiesWorkspace kind="supplier"/>:active==="عروض الأسعار"?<LiveDocumentsWorkspace kind="sale" documentType="quotation"/>:active==="فواتير البيع"?<LiveDocumentsWorkspace kind="sale" documentType="invoice"/>:active==="فواتير الشراء"?<LiveDocumentsWorkspace kind="purchase" documentType="invoice"/>:active==="مرتجعات البيع"?<LiveDocumentsWorkspace kind="sale" documentType="return"/>:active==="مرتجعات الشراء"?<LiveDocumentsWorkspace kind="purchase" documentType="return"/>: (active==="المبيعات"||active==="أذون التسليم")?<LiveDocumentsWorkspace kind="sale"/>:(active==="المشتريات"||active==="أذون الاستلام")?<LiveDocumentsWorkspace kind="purchase"/>:active==="المخازن والأصناف"?<LiveItemsWorkspace/>:active==="الربط المحاسبي"?<FinancialAccountMappingWorkspace/>:active==="سندات القبض والصرف"?<TreasuryWorkspace/>:active==="دفاتر الشيكات ومتابعتها"?<ChequesWorkspace/>:active==="أوامر الصرف والتوريد"?<CashOrdersWorkspace/>:active==="الخزينة والبنوك"?<LiveCashboxesWorkspace/>:active==="قيود اليومية"?<JournalWorkspace/>:active==="ميزان المراجعة"?<FinancialReportsWorkspace report="trial_balance"/>:active==="الأستاذ العام"?<FinancialReportsWorkspace report="general_ledger"/>:active==="قائمة الدخل"?<FinancialReportsWorkspace report="income_statement"/>:active==="المركز المالي"?<FinancialReportsWorkspace report="balance_sheet"/>:(active==="دليل الحسابات"||active==="الحسابات المالية")?<AccountsWorkspace/>:active==="التقارير والتحليلات"?<FinancialReportsWorkspace/>:active==="إعدادات مصلحة الضرائب"?<EInvoiceSettingsWorkspace/>:active==="بيانات البرنامج"||active==="إعدادات عامة"?<ProgramDataWorkspace/>:active==="تقرير بيانات الشركة"?<ProgramReportsWorkspace kind="company"/>:active==="تقرير فروع الشركة"?<ProgramReportsWorkspace kind="branches"/>:active==="تقرير سياسات البرنامج"?<ProgramReportsWorkspace kind="policies"/>:active==="تقرير المستخدمين"?<ProgramReportsWorkspace kind="users"/>:active==="الدول"?<GeographicWorkspace/>:active==="تقرير استهلاك API"?<ApiUsageReportWorkspace/>:["علاقات العملاء","الحملات التسويقية","عروض العملاء","عروض المناديب","عروض الرواكد الداخلية","العروض الترويجية الخارجية","الزيارات والمتابعات","تصنيفات العملاء","أهداف العملاء","إعلانات التطبيق","الموارد البشرية","ملفات الموظفين","الهيكل التنظيمي","الوظائف والتعيينات","التأمينات","الورديات","العمل الإضافي","العهد","الحضور والانصراف","الإجازات","العقود والتراخيص","التدريب","التقييم الوظيفي","مؤشرات KPI للموارد البشرية","الاستقطاب والمرشحون","الرواتب","أوامر الإنتاج","قوائم المواد BOM","مراكز العمل","صرف خامات الإنتاج","استلام الإنتاج التام","تكاليف الإنتاج","جودة الإنتاج","تقارير التصنيع","الأصول الثابتة","شكاوى وملاحظات العملاء","حملات تسويقية","الأستاذ العام","تقارير المبيعات","تقارير المشتريات","تقارير المخازن","إدارة التطبيقات","الإيصال الإلكتروني","مركز النشاط","قائمة الدخل","المركز المالي","الشحن والنقل","مراكز التكلفة","عروض الأسعار","تقارير علاقات العملاء","تقارير الفاتورة الإلكترونية","تقارير النشاط","تشغيل النشاط","إعدادات عامة","حالة الربط والتكامل","مراجعة الحركات","قائمة اعتماد القيود","النسخ الاحتياطي","تقرير المستخدمين","تقرير نشاط النظام","تقرير استهلاك API","تقرير أخطاء التكامل","تقرير صلاحيات المستخدمين","أوامر البيع","مرتجعات البيع","أوامر الشراء","مرتجعات الشراء","المشروعات","المواقع والمراحل","المقايسات وجداول الكميات","تكاليف المشروعات","المشتريات والمخازن للمشروعات","تكاليف المشروعات","تقارير المقاولات","المستخلصات","الفاتورة الإلكترونية"].includes(active)?(active==="ملفات الموظفين"?<LiveEmployeeWorkspace/>:active==="الهيكل التنظيمي"?<LiveHrStructureWorkspace kind="department"/>:active==="الوظائف والتعيينات"?<LiveHrStructureWorkspace kind="job"/>:<LiveBusinessWorkspace name={active}/>):active==="جامع صور الأصناف"?<ImageCollectorWorkspace/>:active==="الربط مع برامج أخرى (API)"?<ApiCredentialsWorkspace/>:active==="زد ستوديو"?<StudioWorkspace/>:active==="شاشات الاستوديو المنشورة"?<PublishedStudioWorkspace/>:active==="سياسات البرنامج"?<ProgramPoliciesWorkspace/>:active==="بيانات الشركة"?<FoundationWorkspace kind="company"/>:(active==="فروع الشركة"||active==="فروع النشاط")?<FoundationWorkspace kind="branches"/>:(active==="الأنشطة"||active==="أنواع الأنشطة")?<FoundationWorkspace kind="activities"/>:active==="فئات الأنشطة"?<FoundationWorkspace kind="activity-categories"/>:active==="مجموعات البراندات"?<LiveMasterDataWorkspace kind="groups"/>:active==="البراندات"?<LiveMasterDataWorkspace kind="brands"/>:(active==="بيانات جغرافية"||active==="البيانات الجغرافية")?<GeographicWorkspace/>:active==="فئات الأصناف"||active==="الفئات"?<LiveMasterDataWorkspace kind="categories"/>:active==="البراندات"?<LiveMasterDataWorkspace kind="brands"/>:active==="مجموعات البراندات"?<LiveMasterDataWorkspace kind="groups"/>:active==="إدارة المخازن"?<LiveWarehouseWorkspace/>:active==="أرصدة المخزون"?<InventoryWorkspace/>:active==="التحويلات المخزنية"?<InventoryWorkspace mode="transfers"/>:active==="الجرد المخزني"?<LiveStocktakeWorkspace/>:(active==="المستخدمين"?<UsersWorkspace/>:["بيانات الشركة","فروع الشركة","أنواع الأنشطة","فئات الأنشطة","مجموعات براندات الانشطة","براندات الانشطة"].includes(active)?<SettingsWorkspace key={active} name={active} onNavigate={setActive}/>:(active==="الشحن والنقل"||active==="شركات الشحن")?<LiveShippingCompaniesWorkspace/>:["مركز النشاط","العملاء","الموردون","الشحن والنقل","شركات الشحن","الحسابات المالية","الخزينة والبنوك","التقارير والتحليلات","الموارد البشرية","ملفات الموظفين","الهيكل التنظيمي","الحضور والانصراف","الإجازات","العقود والتراخيص","التدريب","التأمينات","الرواتب","التقييم الوظيفي","مؤشرات KPI للموارد البشرية","الاستقطاب والمرشحون","علاقات العملاء","الفاتورة الإلكترونية","الإيصال الإلكتروني","إعدادات مصلحة الضرائب","حالة الربط والتكامل","إدارة التطبيقات","الربط مع برامج أخرى (API)","إعلانات التطبيق","البيانات الجغرافية","الفئات","البراندات","إدارة المخازن","فئات الأصناف","التحويلات المخزنية","الجرد المخزني","طاقة السيارات","أذون التجهيز","عروض العملاء","عروض المناديب","عروض الرواكد الداخلية","العروض الترويجية الخارجية","تصنيفات العملاء","أهداف العملاء","نقاط العملاء","نقاط الأصناف","حملات تسويقية","الزيارات والمتابعات","شكاوى وملاحظات العملاء","ولاء العملاء","أوامر الإنتاج","قوائم المواد BOM","مراحل التشغيل","مراكز العمل","صرف خامات الإنتاج","استلام الإنتاج التام","تكاليف الإنتاج","جودة الإنتاج","تقارير التصنيع","المشروعات","المواقع والمراحل","المقايسات وجداول الكميات","المستخلصات","أوامر الإسناد","المشتريات والمخازن للمشروعات","تكاليف المشروعات","المقاولين والموردين","تقارير المقاولات","فروع النشاط","نقاط التشغيل","تقارير المبيعات","تقارير المشتريات","تقارير المخازن","التقارير والتحليلات","التسويات المالية","الأصول الثابتة","الأستاذ العام","قائمة الدخل","المركز المالي"].includes(active)?<PendingWorkspace name={active}/>:<PendingWorkspace name={active}/>)))}</Suspense>
    <footer>© 2026 زد — منظومة واحدة لإدارة أعمالك <span>إصدار React التجريبي · تختلف مصادر البيانات حسب الشاشة</span></footer>
   </div>
  </main>
  {globalSearchOpen&&<div className="command-palette-backdrop" role="presentation" onMouseDown={event=>{if(event.target===event.currentTarget)setGlobalSearchOpen(false);}}>
   <section className="command-palette" role="dialog" aria-modal="true" aria-label="البحث العام في شاشات زد" dir="rtl">
    <header><Search size={19}/><input autoFocus value={globalSearchQuery} onChange={event=>setGlobalSearchQuery(event.target.value)} placeholder="اكتب اسم الشاشة أو القسم..." onKeyDown={event=>{if(event.key==="Enter"&&filteredGlobalSearchItems[0]){setActive(filteredGlobalSearchItems[0].name);setGlobalSearchOpen(false);}}}/><button type="button" onClick={()=>setGlobalSearchOpen(false)} aria-label="إغلاق البحث"><X size={17}/></button></header>
    <div className="command-palette-results">{filteredGlobalSearchItems.length?filteredGlobalSearchItems.map(item=><button type="button" key={item.name} onClick={()=>{setExpandedMain(item.group);setExpandedSub(item.group+"::"+item.section);setActive(item.name);setGlobalSearchOpen(false);setGlobalSearchQuery("");}}><span className="command-palette-result-icon"><Search size={15}/></span><span><b>{item.name}</b><small>{item.group} · {item.section}</small></span><kbd>فتح</kbd></button>):<p>لا توجد شاشات مطابقة لبحثك.</p>}</div>
    <footer><span>Enter للفتح · Esc للإغلاق</span><kbd>Ctrl K / ⌘ K</kbd></footer>
   </section>
  </div>}
  {toastMessage&&<div className="toast" role="status" aria-live="polite"><CheckCircle2 size={17}/><span>{toastMessage}</span><button type="button" aria-label="إغلاق الإشعار" onClick={()=>setToastMessage("")}><X size={14}/></button></div>}
  {exitDialog&&<div className="dialog-backdrop" role="presentation" onMouseDown={e=>{if(e.target===e.currentTarget)setExitDialog(false)}}><section className="exit-dialog" role="dialog" aria-modal="true" aria-labelledby="exit-dialog-title"><p id="exit-dialog-title" className="exit-dialog-question">هل ترغب في تسجيل الخروج من البرنامج؟</p><div className="exit-dialog-actions"><button className="exit-confirm" onClick={()=>{void (async()=>{const signedOut=await auth?.signOut();if(signedOut!==false)setExitDialog(false);})();}}>نعم</button><button className="exit-no" onClick={()=>setExitDialog(false)}>لا</button><button className="exit-cancel" onClick={()=>setExitDialog(false)}>إلغاء</button></div></section></div>}
 </div></ReferenceItemContext.Provider>
}
export default function App(){return <AuthGate><AppContent/></AuthGate>; }
