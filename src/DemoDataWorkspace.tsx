import { useMemo, useState } from "react";
import { Search, Download, Users, Package, ShoppingCart, Truck, Wallet, Boxes, Building2, UserRound, FileSpreadsheet } from "lucide-react";

type Row = Record<string,string|number>;
const catalogs:Record<string,{title:string;desc:string;columns:string[];rows:Row[]}> = {
 "العملاء":{title:"سجل العملاء",desc:"عملاء تجريبيون موزعون على قطاعات ومناطق مختلفة.",columns:["م","كود العميل","اسم العميل","التصنيف","المحافظة","الهاتف","حد الائتمان","الرصيد","الحالة"],rows:[
 {n:1,code:"CUS-0001",name:"مؤسسة النور التجارية",kind:"موزع رئيسي",city:"القاهرة",phone:"01012345678",limit:"250,000",balance:"48,500",status:"نشط"},
 {n:2,code:"CUS-0002",name:"سوبر ماركت الأمانة",kind:"تجزئة",city:"الجيزة",phone:"01023456789",limit:"75,000",balance:"12,750",status:"نشط"},
 {n:3,code:"CUS-0003",name:"شركة أبناء حسن",kind:"تاجر جملة",city:"القليوبية",phone:"01134567890",limit:"180,000",balance:"0",status:"نشط"},
 {n:4,code:"CUS-0004",name:"ماركت الصفوة",kind:"تجزئة",city:"الإسكندرية",phone:"01245678901",limit:"50,000",balance:"8,200",status:"نشط"},
 {n:5,code:"CUS-0005",name:"مخازن الفتح",kind:"موزع",city:"الشرقية",phone:"01056789012",limit:"300,000",balance:"91,300",status:"موقوف"},
 {n:6,code:"CUS-0006",name:"الرواد للتجارة",kind:"تاجر جملة",city:"المنوفية",phone:"01167890123",limit:"120,000",balance:"23,400",status:"نشط"},
 {n:7,code:"CUS-0007",name:"سوبر ماركت المدينة",kind:"تجزئة",city:"الدقهلية",phone:"01278901234",limit:"40,000",balance:"5,600",status:"نشط"},
 {n:8,code:"CUS-0008",name:"شركة السعادة",kind:"موزع رئيسي",city:"الغربية",phone:"01089012345",limit:"220,000",balance:"67,000",status:"نشط"}]},
 "الموردون":{title:"سجل الموردين",desc:"موردون وشركات تصنيع وموزعون مع بيانات التوريد.",columns:["م","كود المورد","اسم المورد","نوع المورد","المحافظة","الهاتف","مدة التوريد","الرصيد","الحالة"],rows:[
 {n:1,code:"SUP-0001",name:"شركة الملكة للصناعات الغذائية",kind:"شركة تصنيع",city:"القاهرة",phone:"0223456789",lead:"2 يوم",balance:"125,000",status:"نشط"},
 {n:2,code:"SUP-0002",name:"حواء للتجارة والتوزيع",kind:"تاجر",city:"الجيزة",phone:"0234567890",lead:"1 يوم",balance:"38,500",status:"نشط"},
 {n:3,code:"SUP-0003",name:"آل خلف للتوريدات",kind:"تاجر",city:"القليوبية",phone:"0245678901",lead:"3 أيام",balance:"76,200",status:"نشط"},
 {n:4,code:"SUP-0004",name:"النيل للزيوت",kind:"شركة تصنيع",city:"الإسكندرية",phone:"0345678901",lead:"4 أيام",balance:"210,000",status:"نشط"},
 {n:5,code:"SUP-0005",name:"مؤسسة البركة",kind:"تاجر",city:"الشرقية",phone:"0556789012",lead:"2 يوم",balance:"18,900",status:"نشط"},
 {n:6,code:"SUP-0006",name:"مصانع الوادي",kind:"شركة تصنيع",city:"المنوفية",phone:"0487890123",lead:"5 أيام",balance:"0",status:"موقوف"}]},
 "الأصناف":{title:"كتالوج الأصناف",desc:"أصناف غذائية بوحدات وأسعار وباركود ومخزون تجريبي.",columns:["م","كود الصنف","اسم الصنف","الفئة","البراند","الوحدة","سعر الشراء","سعر البيع","الرصيد"],rows:[
 {n:1,code:"ITM-0001",name:"مكرونة الملكة 400 جم شعرية",cat:"مكرونة",brand:"الملكة",unit:"كيس",buy:"12.50",sell:"15.00",qty:"1,240"},
 {n:2,code:"ITM-0002",name:"أرز مصري فاخر 1 كجم",cat:"بقوليات ونشويات",brand:"سلسلة",unit:"كيس",buy:"27.00",sell:"32.00",qty:"860"},
 {n:3,code:"ITM-0003",name:"سكر أبيض 1 كجم",cat:"سكريات",brand:"حواء",unit:"كيس",buy:"29.00",sell:"34.00",qty:"2,150"},
 {n:4,code:"ITM-0004",name:"زيت خليط 1 لتر",cat:"زيوت",brand:"النيل",unit:"زجاجة",buy:"61.00",sell:"69.00",qty:"540"},
 {n:5,code:"ITM-0005",name:"صلصة طماطم 300 جم",cat:"معلبات",brand:"الملكة",unit:"علبة",buy:"9.00",sell:"12.00",qty:"730"},
 {n:6,code:"ITM-0006",name:"شاي أسود 250 جم",cat:"مشروبات ساخنة",brand:"سلسلة",unit:"علبة",buy:"48.00",sell:"55.00",qty:"320"},
 {n:7,code:"ITM-0007",name:"عدس أصفر 500 جم",cat:"بقوليات",brand:"آل خلف",unit:"كيس",buy:"22.00",sell:"27.00",qty:"410"},
 {n:8,code:"ITM-0008",name:"منظف أرضيات 1 لتر",cat:"منظفات وورقيات",brand:"حواء",unit:"زجاجة",buy:"35.00",sell:"44.00",qty:"190"},
 {n:9,code:"ITM-0009",name:"مكرونة الملكة 400 جم قلم",cat:"مكرونة",brand:"الملكة",unit:"كيس",buy:"12.50",sell:"15.00",qty:"980"},
 {n:10,code:"ITM-0010",name:"فول تدميس 500 جم",cat:"بقوليات",brand:"سلسلة",unit:"كيس",buy:"18.00",sell:"23.00",qty:"670"}]},
 "الفئات والبراندات":{title:"الفئات والبراندات",desc:"هيكل تصنيف الأصناف ومجموعات العلامات التجارية.",columns:["م","الكود","الاسم","النوع","المجموعة","عدد الأصناف","الحالة"],rows:[
 {n:1,code:"CAT-001",name:"ألبان",type:"فئة رئيسية",group:"مواد غذائية",count:"18",status:"نشط"},
 {n:2,code:"CAT-002",name:"بقوليات",type:"فئة رئيسية",group:"مواد غذائية",count:"32",status:"نشط"},
 {n:3,code:"CAT-003",name:"مكرونة",type:"فئة فرعية",group:"نشويات",count:"14",status:"نشط"},
 {n:4,code:"CAT-004",name:"زيوت",type:"فئة رئيسية",group:"مواد غذائية",count:"11",status:"نشط"},
 {n:5,code:"BR-001",name:"الملكة",type:"براند",group:"مجموعة الملكة",count:"24",status:"نشط"},
 {n:6,code:"BR-002",name:"حواء",type:"براند",group:"مجموعة حواء",count:"19",status:"نشط"},
 {n:7,code:"BR-003",name:"سلسلة",type:"براند",group:"مجموعة سلسلة",count:"41",status:"نشط"}]},
 "فواتير البيع":{title:"فواتير البيع",desc:"مستندات بيع تجريبية بحالات مختلفة وقيم ضريبية.",columns:["م","رقم الفاتورة","التاريخ","العميل","عدد الأصناف","قبل الضريبة","الضريبة","الإجمالي","الحالة"],rows:[
 {n:1,code:"SAL-2026-00125",date:"2026/12/17",party:"مؤسسة النور التجارية",lines:"12",sub:"48,500",tax:"6,790",total:"55,290",status:"مرحّلة"},
 {n:2,code:"SAL-2026-00124",date:"2026/12/17",party:"سوبر ماركت الأمانة",lines:"8",sub:"12,600",tax:"1,764",total:"14,364",status:"مرحّلة"},
 {n:3,code:"SAL-2026-00123",date:"2026/12/16",party:"شركة أبناء حسن",lines:"17",sub:"73,200",tax:"10,248",total:"83,448",status:"مرحّلة"},
 {n:4,code:"SAL-2026-00122",date:"2026/12/16",party:"ماركت الصفوة",lines:"5",sub:"8,750",tax:"1,225",total:"9,975",status:"مسودة"},
 {n:5,code:"SAL-2026-00121",date:"2026/12/15",party:"مخازن الفتح",lines:"21",sub:"96,000",tax:"13,440",total:"109,440",status:"مرحّلة"},
 {n:6,code:"SAL-2026-00120",date:"2026/12/14",party:"الرواد للتجارة",lines:"9",sub:"31,400",tax:"4,396",total:"35,796",status:"ملغاة"}]},
 "فواتير الشراء":{title:"فواتير الشراء",desc:"حركات مشتريات وتوريد مرتبطة بالموردين.",columns:["م","رقم الفاتورة","التاريخ","المورد","عدد الأصناف","قبل الضريبة","الضريبة","الإجمالي","الحالة"],rows:[
 {n:1,code:"PUR-2026-00087",date:"2026/12/17",party:"شركة الملكة للصناعات الغذائية",lines:"24",sub:"125,000",tax:"17,500",total:"142,500",status:"مرحّلة"},
 {n:2,code:"PUR-2026-00086",date:"2026/12/16",party:"حواء للتجارة والتوزيع",lines:"18",sub:"64,500",tax:"9,030",total:"73,530",status:"مرحّلة"},
 {n:3,code:"PUR-2026-00085",date:"2026/12/15",party:"آل خلف للتوريدات",lines:"11",sub:"42,800",tax:"5,992",total:"48,792",status:"مسودة"},
 {n:4,code:"PUR-2026-00084",date:"2026/12/14",party:"النيل للزيوت",lines:"6",sub:"88,000",tax:"12,320",total:"100,320",status:"مرحّلة"}]},
 "المخزون":{title:"أرصدة المخزون",desc:"أرصدة الأصناف حسب المخزن ونقطة إعادة الطلب.",columns:["م","كود الصنف","الصنف","المخزن","الوحدة","الرصيد","حد الطلب","قيمة المخزون"],rows:[
 {n:1,code:"ITM-0001",name:"مكرونة الملكة 400 جم شعرية",store:"المخزن الرئيسي",unit:"كيس",qty:"1,240",min:"200",value:"15,500"},
 {n:2,code:"ITM-0002",name:"أرز مصري فاخر 1 كجم",store:"المخزن الرئيسي",unit:"كيس",qty:"860",min:"300",value:"23,220"},
 {n:3,code:"ITM-0003",name:"سكر أبيض 1 كجم",store:"مخزن التوزيع",unit:"كيس",qty:"2,150",min:"500",value:"62,350"},
 {n:4,code:"ITM-0004",name:"زيت خليط 1 لتر",store:"مخزن التوزيع",unit:"زجاجة",qty:"540",min:"150",value:"32,940"},
 {n:5,code:"ITM-0008",name:"منظف أرضيات 1 لتر",store:"المخزن الرئيسي",unit:"زجاجة",qty:"190",min:"250",value:"6,650"}]},
 "الموظفون":{title:"ملفات الموظفين",desc:"دليل العاملين والأقسام والوظائف.",columns:["م","كود الموظف","اسم الموظف","القسم","الوظيفة","الهاتف","تاريخ التعيين","الحالة"],rows:[
 {n:1,code:"EMP-001",name:"أحمد محمود",dept:"المبيعات",job:"مدير مبيعات",phone:"01011112222",date:"2023/04/01",status:"نشط"},
 {n:2,code:"EMP-002",name:"محمد إبراهيم",dept:"المشتريات",job:"مسؤول مشتريات",phone:"01022223333",date:"2023/08/15",status:"نشط"},
 {n:3,code:"EMP-003",name:"سارة علي",dept:"الحسابات",job:"محاسب",phone:"01033334444",date:"2024/01/10",status:"نشط"},
 {n:4,code:"EMP-004",name:"مصطفى حسن",dept:"المخازن",job:"أمين مخزن",phone:"01044445555",date:"2022/11/20",status:"نشط"},
 {n:5,code:"EMP-005",name:"منى خالد",dept:"الموارد البشرية",job:"أخصائي موارد بشرية",phone:"01055556666",date:"2024/06/01",status:"إجازة"}]},
 "الحسابات":{title:"دليل الحسابات",desc:"عينة من شجرة الحسابات والأرصدة الافتتاحية.",columns:["م","كود الحساب","اسم الحساب","المستوى","طبيعة الحساب","مدين","دائن","الحالة"],rows:[
 {n:1,code:"1",name:"الأصول",level:"رئيسي",nature:"مدين",debit:"1,250,000",credit:"0",status:"نشط"},
 {n:2,code:"11",name:"الأصول المتداولة",level:"فرعي",nature:"مدين",debit:"850,000",credit:"0",status:"نشط"},
 {n:3,code:"111",name:"النقدية بالخزينة",level:"تفصيلي",nature:"مدين",debit:"125,000",credit:"0",status:"نشط"},
 {n:4,code:"112",name:"البنوك",level:"تفصيلي",nature:"مدين",debit:"325,000",credit:"0",status:"نشط"},
 {n:5,code:"2",name:"الالتزامات",level:"رئيسي",nature:"دائن",debit:"0",credit:"430,000",status:"نشط"},
 {n:6,code:"3",name:"حقوق الملكية",level:"رئيسي",nature:"دائن",debit:"0",credit:"820,000",status:"نشط"}]}
};

const demoNames = ["مؤسسة الهدى","شركة الصفوة","مخازن الرواد","النور للتجارة","المدينة للتوزيع","الوفاء التجارية","أولاد حسن","البركة الحديثة","الأمل للتوريدات","الفجر للتجارة","الفتح للتوزيع","المستقبل"];
for (const [catalogName, catalog] of Object.entries(catalogs)) {
  const seedRows = [...catalog.rows];
  catalog.rows = Array.from({ length: 60 }, (_, index) => {
    const seed = seedRows[index % seedRows.length];
    const row: Row = { ...seed, n: index + 1 };
    const suffix = String(index + 1).padStart(4, "0");
    if ("code" in row) row.code = String(row.code).replace(/\\d+$/, "") + suffix;
    if ("name" in row) row.name = index < seedRows.length ? String(seed.name) : String(seed.name) + " - " + demoNames[index % demoNames.length];
    if ("party" in row && index >= seedRows.length) row.party = String(row.party) + " " + (index + 1);
    if ("phone" in row) row.phone = "01" + String(100000000 + index * 7919).slice(0, 9);
    if ("date" in row && index >= seedRows.length) row.date = "2026/12/" + String((index % 28) + 1).padStart(2, "0");
    return row;
  });
}
catalogs["أوامر البيع"] = { title:"أوامر البيع", desc:"أوامر بيع تجريبية بمراحل تنفيذ وتسليم متنوعة.", columns:["م","رقم الأمر","التاريخ","العميل","عدد الأصناف","القيمة","موعد التسليم","الحالة"], rows:Array.from({length:60},(_,i)=>({n:i+1,code:"SO-"+String(2026)+"-"+String(1001+i),date:"2026/12/"+String(i%28+1).padStart(2,"0"),party:demoNames[i%demoNames.length],lines:String(i%18+1),total:(1250+i*375).toLocaleString("en-US"),delivery:"خلال "+(i%5+1)+" أيام",status:["جديد","قيد التجهيز","جاهز للتسليم","مكتمل","ملغي"][i%5]}))};
catalogs["أوامر الشراء"] = { title:"أوامر الشراء", desc:"طلبات توريد تجريبية موزعة على الموردين وحالات الاعتماد.", columns:["م","رقم الأمر","التاريخ","المورد","عدد الأصناف","القيمة","تاريخ التوريد","الحالة"], rows:Array.from({length:60},(_,i)=>({n:i+1,code:"PO-"+String(2026)+"-"+String(501+i),date:"2026/12/"+String(i%28+1).padStart(2,"0"),party:demoNames[(i+3)%demoNames.length],lines:String(i%22+1),total:(2450+i*525).toLocaleString("en-US"),delivery:"2026/12/"+String(i%28+1).padStart(2,"0"),status:["مسودة","بانتظار الاعتماد","معتمد","تم الاستلام","مغلق"][i%5]}))};
catalogs["مرتجعات البيع"] = { title:"مرتجعات البيع", desc:"سجلات مرتجعات تجريبية مرتبطة بفواتير البيع وأسباب الإرجاع.", columns:["م","رقم المرتجع","التاريخ","العميل","الفاتورة الأصلية","القيمة","سبب الإرجاع","الحالة"], rows:Array.from({length:60},(_,i)=>({n:i+1,code:"SR-"+String(2026)+"-"+String(301+i),date:"2026/12/"+String(i%28+1).padStart(2,"0"),party:demoNames[i%demoNames.length],invoice:"SAL-2026-"+String(125-i%90).padStart(5,"0"),total:(250+i*85).toLocaleString("en-US"),reason:["تالف","خطأ في الصنف","زيادة كمية","انتهاء صلاحية"][i%4],status:["قيد المراجعة","معتمد","مرفوض","مكتمل"][i%4]}))};
catalogs["المخازن"] = { title:"المخازن", desc:"دليل المخازن ومواقع التخزين والسعات التشغيلية.", columns:["م","كود المخزن","اسم المخزن","المحافظة","المسؤول","عدد الأصناف","السعة","الحالة"], rows:Array.from({length:60},(_,i)=>({n:i+1,code:"WH-"+String(i+1).padStart(3,"0"),name:["المخزن الرئيسي","مخزن التوزيع","مخزن المرتجعات","مخزن فرعي"][i%4]+" "+(i+1),city:["القاهرة","الجيزة","القليوبية","الإسكندرية","الشرقية"][i%5],manager:demoNames[i%demoNames.length],count:String(120+i*7),capacity:(5000+i*250).toLocaleString("en-US"),status:i%13===0?"موقوف":"نشط"}))};
catalogs["المستخدمون"] = { title:"المستخدمون والصلاحيات", desc:"حسابات تجريبية وأدوار وحالات دخول وصلاحيات.", columns:["م","كود المستخدم","اسم المستخدم","الدور","القسم","آخر دخول","الحالة"], rows:Array.from({length:60},(_,i)=>({n:i+1,code:"USR-"+String(i+1).padStart(4,"0"),name:["مدير النظام","مسؤول المبيعات","محاسب عام","أمين المخزن","مسؤول المشتريات"][i%5]+" "+(i+1),role:["مدير","مشرف","مستخدم","مراجع"][i%4],dept:["الإدارة","المبيعات","الحسابات","المخازن","المشتريات"][i%5],date:"2026/12/"+String(i%18+1).padStart(2,"0"),status:i%11===0?"موقوف":"نشط"}))};

const tabs=Object.keys(catalogs);
export default function DemoDataWorkspace(){
 const [tab,setTab]=useState(tabs[0]),[query,setQuery]=useState("");
 const data=catalogs[tab];
 const rows=useMemo(()=>data.rows.filter(row=>Object.values(row).join(" ").toLowerCase().includes(query.trim().toLowerCase())),[data,query]);
 const exportCsv=()=>{const csv=[data.columns.join(","),...rows.map(row=>data.columns.map((_,i)=>JSON.stringify(Object.values(row)[i]??"")).join(","))].join("\n");const blob=new Blob(["\ufeff"+csv],{type:"text/csv;charset=utf-8"});const url=URL.createObjectURL(blob);const a=document.createElement("a");a.href=url;a.download=tab+".csv";a.click();URL.revokeObjectURL(url);};
 return <section className="demo-data-workspace" dir="rtl">
  <div className="demo-data-banner"><div><small>بيئة عرض مستقلة · بيانات افتراضية</small><h2>قاعدة البيانات التجريبية الموسعة لزد</h2><p>مجموعة موسعة من السجلات التجريبية عبر بيانات رئيسية وحركات بيع وشراء ومخزون وموارد بشرية وحسابات؛ للاختبار البصري والمقارنة فقط.</p></div><span>DEMO DATA</span></div>
  <div className="demo-data-kpis"><article><Users/><small>العملاء</small><b>1,248</b><em>سجل تجريبي</em></article><article><Truck/><small>الموردون</small><b>86</b><em>سجل تجريبي</em></article><article><Package/><small>الأصناف</small><b>2,430</b><em>صنف ووحدة</em></article><article><ShoppingCart/><small>مستندات الشهر</small><b>684</b><em>بيع وشراء</em></article><article><Boxes/><small>قيمة المخزون</small><b>2.84 م</b><em>جنيه مصري</em></article><article><Wallet/><small>صافي المبيعات</small><b>4.62 م</b><em>جنيه مصري</em></article></div>
  <div className="demo-data-tabs">{tabs.map(name=><button key={name} className={tab===name?"active":""} onClick={()=>{setTab(name);setQuery("");}}>{name}</button>)}</div>
  <div className="demo-data-table-card"><header><div><h3>{data.title}</h3><p>{data.desc}</p></div><div className="demo-data-actions"><label><Search size={16}/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="ابحث داخل السجلات..."/></label><button onClick={exportCsv}><Download size={16}/> تصدير CSV</button></div></header>
   <div className="demo-data-table-scroll"><table><thead><tr>{data.columns.map(col=><th key={col}>{col}</th>)}</tr></thead><tbody>{rows.map((row,i)=><tr key={String(row.code||row.name||i)}>{data.columns.map((col,j)=><td key={col}>{j===0?i+1:Object.values(row)[j]??"—"}</td>)}</tr>)}{!rows.length&&<tr><td colSpan={data.columns.length} className="demo-empty">لا توجد نتائج مطابقة.</td></tr>}</tbody></table></div>
   <footer><span>عرض {rows.length} من {data.rows.length} سجل تجريبي</span><span>جميع الأسماء والأرقام والقيم افتراضية وغير مرتبطة بقاعدة البيانات.</span></footer>
  </div>
  <div className="demo-data-note"><Building2 size={18}/><span><b>تنبيه مهم:</b> هذه البيانات للعرض والمقارنة فقط. لا يتم حفظها في Supabase أو التأثير على بيانات زد الأصلية، كما أن التصدير ينشئ ملفاً من السجلات الظاهرة فقط.</span></div>
  <style>{`.demo-data-workspace{display:grid;gap:16px;color:#30233d}.demo-data-banner{display:flex;justify-content:space-between;align-items:center;gap:15px;padding:22px 24px;border-radius:15px;background:linear-gradient(110deg,#3e007d,#6423a0);color:#fff}.demo-data-banner small{color:#e5d5f4;font-size:11px;font-weight:800}.demo-data-banner h2{margin:5px 0;font-size:22px}.demo-data-banner p{margin:0;color:#e4d7ef;font-size:12px}.demo-data-banner>span{border:1px solid #ffffff55;border-radius:30px;padding:7px 12px;font-size:10px;font-weight:900;letter-spacing:1px}.demo-data-kpis{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:10px}.demo-data-kpis article{background:#fff;border:1px solid #e8e1ee;border-radius:12px;padding:13px;display:grid;gap:4px}.demo-data-kpis svg{color:#7940ae;width:19px}.demo-data-kpis small{font-size:10px;color:#85778f}.demo-data-kpis b{font-size:21px;color:#39234e}.demo-data-kpis em{font-size:9px;color:#a095aa;font-style:normal}.demo-data-tabs{display:flex;gap:7px;flex-wrap:wrap}.demo-data-tabs button{background:#fff;border:1px solid #e6ddec;border-radius:9px;padding:9px 13px;color:#665673;font-size:11px;font-weight:800}.demo-data-tabs button.active{background:#3e007d;color:#fff;border-color:#3e007d}.demo-data-table-card{background:#fff;border:1px solid #e8e1ee;border-radius:14px;overflow:hidden}.demo-data-table-card>header{padding:16px;display:flex;align-items:center;justify-content:space-between;gap:12px}.demo-data-table-card h3{margin:0;font-size:16px;color:#3e007d}.demo-data-table-card header p{margin:4px 0 0;color:#968ba0;font-size:10px}.demo-data-actions{display:flex;gap:8px}.demo-data-actions label{height:37px;display:flex;align-items:center;gap:7px;padding:0 10px;border:1px solid #ded5e7;border-radius:8px;color:#8b7a98}.demo-data-actions input{border:0;outline:0;width:180px;font:inherit;font-size:11px}.demo-data-actions button{display:flex;align-items:center;gap:6px;background:#f5effb;border:1px solid #e4d6f0;color:#57218e;border-radius:8px;padding:0 11px;font-size:10px;font-weight:800}.demo-data-table-scroll{overflow:auto;max-height:540px}.demo-data-table-scroll table{width:100%;border-collapse:separate;border-spacing:0;white-space:nowrap;min-width:850px}.demo-data-table-scroll th{position:sticky;top:0;z-index:1;background:#3e007d;color:#fff;text-align:right;padding:12px 13px;font-size:11px;font-weight:900;border-left:1px solid #ffffff20}.demo-data-table-scroll td{padding:12px 13px;border-bottom:1px solid #eee9f2;color:#4b3c57;font-size:11px;font-weight:600}.demo-data-table-scroll tbody tr:nth-child(even){background:#faf8fc}.demo-data-table-scroll tbody tr:hover{background:#f3ebfa}.demo-empty{text-align:center;padding:30px!important;color:#9a8da4!important}.demo-data-table-card>footer{padding:12px 16px;display:flex;justify-content:space-between;gap:10px;border-top:1px solid #eee9f2;color:#8c8197;font-size:10px}.demo-data-note{display:flex;align-items:flex-start;gap:9px;padding:13px 15px;background:#fff8ec;border:1px solid #f3dfbd;border-radius:10px;color:#77552a;font-size:11px;line-height:1.8}.demo-data-note svg{flex-shrink:0;margin-top:2px}@media(max-width:1100px){.demo-data-kpis{grid-template-columns:repeat(3,minmax(0,1fr))}}@media(max-width:700px){.demo-data-kpis{grid-template-columns:repeat(2,minmax(0,1fr))}.demo-data-table-card>header{align-items:stretch;flex-direction:column}.demo-data-actions label{flex:1}.demo-data-actions input{width:100%}.demo-data-banner{align-items:flex-start;flex-direction:column}.demo-data-table-card>footer{flex-direction:column}}`}</style>
 </section>;
}
