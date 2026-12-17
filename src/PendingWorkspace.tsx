import { useEffect, useMemo, useState } from "react";
import {
  Search, Plus, Download, RefreshCw, Pencil, Eye, X, CheckCircle2,
  SlidersHorizontal, CalendarDays, ChevronLeft, ChevronRight, BarChart3,
  Package, Users, Wallet, Truck, Building2, ClipboardList, FileText,
  TrendingUp, Factory, HardHat, UserRound, MapPin, Settings2, Database,
  Filter, ArrowUpRight
} from "lucide-react";

type Profile = {
  subtitle: string;
  icon: any;
  columns: string[];
  fields: string[];
  rows: string[][];
  metrics: { label: string; value: string; hint: string }[];
};

const profiles: { test: RegExp; profile: Profile }[] = [
  { test: /بيع|مبيعات|عميل|عروض|تسليم|تجهيز|توصيل|مندوب|ائتمان|أسعار/, profile: {
    subtitle: "متابعة مستندات البيع والعملاء وحركة الطلبات والتسليم.",
    icon: Users,
    columns: ["م","رقم المستند","التاريخ","العميل","الفرع","قيمة المستند","الحالة"],
    fields: ["رقم المستند","التاريخ","العميل","الفرع","قيمة المستند","الحالة"],
    rows: [
      ["١","SAL-1048","18/12/2026","شركة الأمل للتجارة","الفرع الرئيسي","18,450 ج.م","قيد المراجعة"],
      ["٢","SAL-1047","18/12/2026","مؤسسة المستقبل","فرع الجيزة","12,800 ج.م","معتمد"],
      ["٣","SAL-1046","17/12/2026","سوبر ماركت الهدى","الفرع الرئيسي","7,250 ج.م","مكتمل"]
    ],
    metrics: [{label:"مستندات اليوم",value:"٢٤",hint:"إجمالي المستندات"},{label:"قيمة المبيعات",value:"١٨٦٬٤٥٠",hint:"جنيه مصري"},{label:"بانتظار الاعتماد",value:"٣",hint:"تحتاج مراجعة"},{label:"عملاء نشطون",value:"١٢٨",hint:"ضمن قائمة العملاء"}]
  }},
  { test: /شراء|مشتريات|مورد|توريد|استلام/, profile: {
    subtitle: "إدارة الموردين ومستندات الشراء والتوريد والاستلام.",
    icon: Truck,
    columns: ["م","رقم المستند","التاريخ","المورد","المخزن","قيمة المستند","الحالة"],
    fields: ["رقم المستند","التاريخ","المورد","المخزن","قيمة المستند","الحالة"],
    rows: [
      ["١","PUR-0281","18/12/2026","شركة الملكة للصناعات","المخزن الرئيسي","42,500 ج.م","مفتوح"],
      ["٢","PUR-0280","17/12/2026","شركة حواء","مخزن الجيزة","28,300 ج.م","مستلم"],
      ["٣","PUR-0279","16/12/2026","شركة الضحى","المخزن الرئيسي","16,750 ج.م","معتمد"]
    ],
    metrics: [{label:"طلبات الشراء",value:"١٧",hint:"خلال الفترة"},{label:"قيمة المشتريات",value:"٢٤٨٬٠٠٠",hint:"جنيه مصري"},{label:"توريدات منتظرة",value:"٤",hint:"تحت المتابعة"},{label:"الموردون",value:"٣٦",hint:"سجلات الموردين"}]
  }},
  { test: /مخزن|مخزون|جرد|تحويل|أصناف|مستودع|سيارات|رحلات|طاقة/, profile: {
    subtitle: "متابعة أرصدة الأصناف وحركة المخازن والتحويلات والجرد.",
    icon: Package,
    columns: ["م","كود الصنف","اسم الصنف","المخزن","الوحدة","الرصيد","الحالة"],
    fields: ["كود الصنف","اسم الصنف","المخزن","الوحدة","الرصيد","الحالة"],
    rows: [
      ["١","ITM-001","مكرونة الملكة ٤٠٠ جم","المخزن الرئيسي","كرتونة","١٢٥","متاح"],
      ["٢","ITM-002","أرز الضحى ١ كجم","مخزن الجيزة","كيس","٨٠","متاح"],
      ["٣","ITM-003","سكر الأسرة ١ كجم","المخزن الرئيسي","كيس","١٢","حد الطلب"]
    ],
    metrics: [{label:"الأصناف",value:"١٬٢٤٠",hint:"إجمالي الأصناف"},{label:"قيمة المخزون",value:"٨٦٥٬٠٠٠",hint:"جنيه مصري"},{label:"حركات اليوم",value:"٣٨",hint:"وارد ومنصرف"},{label:"أصناف منخفضة",value:"١٢",hint:"تحت حد الطلب"}]
  }},
  { test: /مالية|حساب|قيود|قبض|صرف|أستاذ|ميزان|دخل|مركز مالي|خزينة|بنوك|أصول|تسويات/, profile: {
    subtitle: "إدارة الحسابات والسندات والقيود والأرصدة والتقارير المالية.",
    icon: Wallet,
    columns: ["م","رقم العملية","التاريخ","الحساب / الطرف","البيان","القيمة","الحالة"],
    fields: ["رقم العملية","التاريخ","الحساب / الطرف","البيان","القيمة","الحالة"],
    rows: [
      ["١","JV-0801","18/12/2026","إيرادات المبيعات","إثبات مبيعات يومية","١٢٬٥٠٠ ج.م","مرحل"],
      ["٢","REC-0231","18/12/2026","شركة الأمل","سند قبض نقدي","٥٬٤٠٠ ج.م","معتمد"],
      ["٣","PAY-0118","17/12/2026","شركة النقل","مصروف نقل وتوزيع","٢٬٠٠٠ ج.م","معلق"]
    ],
    metrics: [{label:"إجمالي المدين",value:"٤٨٢٬٥٠٠",hint:"جنيه مصري"},{label:"إجمالي الدائن",value:"٤٨٢٬٥٠٠",hint:"جنيه مصري"},{label:"قيود معلقة",value:"٢",hint:"تحتاج اعتماد"},{label:"الخزائن والبنوك",value:"٣",hint:"حسابات نشطة"}]
  }},
  { test: /موظف|موارد بشرية|حضور|إجاز|رواتب|تدريب|تعيين|وظائف|هيكل|تأمينات|ورديات|عهد|استقطاب|تقييم/, profile: {
    subtitle: "إدارة ملفات العاملين والهيكل الوظيفي والحضور والرواتب.",
    icon: UserRound,
    columns: ["م","كود الموظف","اسم الموظف","الإدارة","المسمى الوظيفي","تاريخ التسجيل","الحالة"],
    fields: ["كود الموظف","اسم الموظف","الإدارة","المسمى الوظيفي","تاريخ التسجيل","الحالة"],
    rows: [
      ["١","EMP-001","أحمد علي","المبيعات","مندوب مبيعات","01/03/2024","نشط"],
      ["٢","EMP-002","محمد حسن","المخازن","أمين مخزن","15/06/2023","نشط"],
      ["٣","EMP-003","محمود إبراهيم","الحسابات","محاسب","10/01/2025","إجازة"]
    ],
    metrics: [{label:"الموظفون",value:"٤٨",hint:"إجمالي العاملين"},{label:"حضور اليوم",value:"٤٣",hint:"سجل الحضور"},{label:"طلبات إجازة",value:"٣",hint:"تحت المراجعة"},{label:"وظائف شاغرة",value:"٢",hint:"فرص متاحة"}]
  }},
  { test: /علاقات|حملات|زيارة|شكوى|ولاء|نقاط|أهداف|تسويق/, profile: {
    subtitle: "متابعة تفاعل العملاء والزيارات والحملات وبرامج الولاء.",
    icon: Users,
    columns: ["م","كود السجل","العميل","نوع النشاط","المسؤول","آخر متابعة","الحالة"],
    fields: ["كود السجل","العميل","نوع النشاط","المسؤول","آخر متابعة","الحالة"],
    rows: [
      ["١","CRM-101","مؤسسة المستقبل","زيارة ميدانية","أحمد علي","18/12/2026","متابعة"],
      ["٢","CRM-100","شركة الأمل","اتصال هاتفي","محمد حسن","17/12/2026","مكتمل"],
      ["٣","CRM-099","سوبر ماركت الهدى","شكوى عميل","أحمد علي","16/12/2026","مفتوح"]
    ],
    metrics: [{label:"سجلات المتابعة",value:"٨٦",hint:"خلال الفترة"},{label:"عملاء تم التواصل",value:"٥٢",hint:"عميل"},{label:"متابعات مفتوحة",value:"٧",hint:"تحتاج إجراء"},{label:"معدل الإنجاز",value:"٨٨٪",hint:"من المستهدف"}]
  }},
  { test: /تصنيع|إنتاج|خامات|جودة|مراحل|مواد BOM|مراكز عمل/, profile: {
    subtitle: "متابعة أوامر الإنتاج ومكونات التصنيع ومراحل التشغيل والجودة.",
    icon: Factory,
    columns: ["م","رقم الأمر","المنتج","خط الإنتاج","الكمية المخططة","الكمية المنفذة","الحالة"],
    fields: ["رقم الأمر","المنتج","خط الإنتاج","الكمية المخططة","الكمية المنفذة","الحالة"],
    rows: [
      ["١","MFG-021","مكرونة ٤٠٠ جم","خط التعبئة ١","٥٬٠٠٠","٣٬٨٠٠","جارٍ التنفيذ"],
      ["٢","MFG-020","أرز ١ كجم","خط التعبئة ٢","٢٬٥٠٠","٢٬٥٠٠","مكتمل"],
      ["٣","MFG-019","سكر ١ كجم","خط التعبئة ١","٣٬٠٠٠","٢٬١٠٠","معلق"]
    ],
    metrics: [{label:"أوامر الإنتاج",value:"١٢",hint:"خلال الفترة"},{label:"وحدات مخططة",value:"٢٤٬٥٠٠",hint:"وحدة"},{label:"وحدات منفذة",value:"١٨٬٣٠٠",hint:"وحدة"},{label:"أوامر مفتوحة",value:"٤",hint:"تحت التشغيل"}]
  }},
  { test: /مشروعات|مقاولات|مستخلص|مقاول|إسناد|مواقع|مقايسات/, profile: {
    subtitle: "إدارة المشروعات والمواقع والمقايسات والمستخلصات والتكاليف.",
    icon: HardHat,
    columns: ["م","كود المشروع","اسم المشروع","الموقع","مدير المشروع","قيمة التعاقد","الحالة"],
    fields: ["كود المشروع","اسم المشروع","الموقع","مدير المشروع","قيمة التعاقد","الحالة"],
    rows: [
      ["١","PRJ-001","تجهيز مخزن أكتوبر","الجيزة","محمود حسن","٤٥٠٬٠٠٠ ج.م","جارٍ"],
      ["٢","PRJ-002","تطوير المقر الإداري","القاهرة","أحمد علي","٢٨٠٬٠٠٠ ج.م","مكتمل"],
      ["٣","PRJ-003","إنشاء نقطة توزيع","القليوبية","محمد حسن","١٧٥٬٠٠٠ ج.م","معلق"]
    ],
    metrics: [{label:"المشروعات",value:"٨",hint:"إجمالي المشروعات"},{label:"قيمة التعاقدات",value:"٢٫٤ مليون",hint:"جنيه مصري"},{label:"مستخلصات معلقة",value:"٣",hint:"تحت المراجعة"},{label:"نسبة الإنجاز",value:"٧٦٪",hint:"متوسط التنفيذ"}]
  }}
];

const fallback: Profile = {
  subtitle: "إدارة البيانات الأساسية والإعدادات وسجلات التشغيل الخاصة بهذه الشاشة.",
  icon: Settings2,
  columns: ["م","الكود","الاسم / البيان","التصنيف","تاريخ التحديث","المسؤول","الحالة"],
  fields: ["الكود","الاسم / البيان","التصنيف","تاريخ التحديث","المسؤول","الحالة"],
  rows: [
    ["١","ZED-001","السجل التجريبي الأول","رئيسي","18/12/2026","مدير النظام","نشط"],
    ["٢","ZED-002","السجل التجريبي الثاني","فرعي","17/12/2026","مسؤول البيانات","نشط"],
    ["٣","ZED-003","السجل التجريبي الثالث","فرعي","16/12/2026","مدير النظام","موقوف"]
  ],
  metrics: [{label:"إجمالي السجلات",value:"١٢٨",hint:"سجلات المعاينة"},{label:"سجلات نشطة",value:"١١٦",hint:"ضمن الشاشة"},{label:"تحتاج مراجعة",value:"٧",hint:"للمتابعة"},{label:"آخر تحديث",value:"اليوم",hint:"وقت المعاينة"}]
};

function getProfile(name: string): Profile {
  return profiles.find(item => item.test.test(name))?.profile || fallback;
}

export default function PendingWorkspace({ name }: { name: string }) {
  const profile = useMemo(() => getProfile(name), [name]);
  const [rows, setRows] = useState<string[][]>(profile.rows);
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("الكل");
  const [page, setPage] = useState(1);
  const [drawer, setDrawer] = useState(false);
  const [editing, setEditing] = useState<number | null>(null);
  const [draft, setDraft] = useState<string[]>([]);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    setRows(profile.rows);
    setQuery("");
    setStatus("الكل");
    setPage(1);
    setDrawer(false);
  }, [name]);

  const filtered = useMemo(() => rows.filter(row =>
    row.join(" ").toLowerCase().includes(query.toLowerCase()) &&
    (status === "الكل" || row[row.length - 1] === status)
  ), [rows, query, status]);
  const pageSize = 8;
  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const shown = filtered.slice((page - 1) * pageSize, page * pageSize);
  const Icon = profile.icon;

  const openAdd = () => {
    setEditing(null);
    setDraft(profile.fields.map(() => ""));
    setDrawer(true);
  };
  const openEdit = (index: number) => {
    const row = filtered[index];
    setEditing(rows.indexOf(row));
    setDraft(row.slice(1));
    setDrawer(true);
  };
  const save = () => {
    const next = [String(rows.length + 1), ...draft.map(value => value.trim() || "—")];
    if (editing === null) setRows(current => [...current, next]);
    else setRows(current => current.map((row, index) => index === editing ? [row[0], ...draft.map(value => value.trim() || "—")] : row));
    setDrawer(false);
    setNotice("تم تحديث سجل المعاينة محلياً فقط");
    window.setTimeout(() => setNotice(""), 2600);
  };
  const exportCsv = () => {
    const csv = [profile.columns, ...filtered].map(row => row.map(value => '"' + String(value).replace(/"/g, '""') + '"').join(",")).join("\n");
    const blob = new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8" });
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = "zed-preview-" + name.replace(/\s+/g, "-") + ".csv";
    link.click();
    URL.revokeObjectURL(link.href);
  };

  return <section className="preview-module" dir="rtl">
    <div className="preview-module-head">
      <div className="preview-module-title">
        <span className="preview-module-icon"><Icon size={22}/></span>
        <div><div className="preview-module-eyebrow">منظومة زد · مساحة عمل تجريبية</div><h2>{name}</h2><p>{profile.subtitle}</p></div>
      </div>
      <div className="preview-module-actions">
        <button className="preview-btn preview-btn-light" onClick={() => { setRows(profile.rows); setQuery(""); setPage(1); }}><RefreshCw size={15}/> تحديث</button>
        <button className="preview-btn preview-btn-light" onClick={exportCsv}><Download size={15}/> تصدير</button>
        <button className="preview-btn preview-btn-primary" onClick={openAdd}><Plus size={16}/> إضافة جديد</button>
      </div>
    </div>

    <div className="preview-module-metrics">
      {profile.metrics.map((metric,index)=><article className="preview-metric" key={metric.label}>
        <div className="preview-metric-top"><span>{metric.label}</span><i>{index===0?<BarChart3 size={17}/>:index===1?<TrendingUp size={17}/>:index===2?<ClipboardList size={17}/>:<CalendarDays size={17}/>}</i></div>
        <strong>{metric.value}</strong><small>{metric.hint}</small>
      </article>)}
    </div>

    <div className="preview-module-table-card">
      <div className="preview-module-table-head"><div><h3>سجلات {name}</h3><p>عرض توضيحي لشكل الجدول وأدوات البحث والإدارة</p></div><span className="preview-demo-tag"><Database size={13}/> بيانات تجريبية</span></div>
      <div className="preview-module-toolbar">
        <label className="preview-search"><Search size={16}/><input value={query} onChange={event=>{setQuery(event.target.value);setPage(1);}} placeholder="ابحث داخل السجلات..."/></label>
        <label className="preview-filter"><Filter size={15}/><select value={status} onChange={event=>{setStatus(event.target.value);setPage(1);}}><option>الكل</option>{[...new Set(rows.map(row=>row[row.length-1]))].map(value=><option key={value}>{value}</option>)}</select></label>
        <button className="preview-btn preview-btn-light" onClick={()=>{setQuery("");setStatus("الكل");setPage(1);}}><SlidersHorizontal size={15}/> تصفية</button>
      </div>
      <div className="preview-module-table-scroll"><table className="preview-module-table"><thead><tr>{profile.columns.map(column=><th key={column}>{column}</th>)}<th>الإجراءات</th></tr></thead>
        <tbody>{shown.length ? shown.map((row,index)=><tr key={rows.indexOf(row)}>{row.map((cell,cellIndex)=><td key={cellIndex}>{cellIndex===row.length-1?<span className={"preview-status "+(/نشط|معتمد|مكتمل|مرحل|متاح/.test(cell)?"good":/معلق|مراجعة|طلب|حد الطلب|مفتوح|جار/.test(cell)?"pending":"neutral")}>{cell}</span>:cellIndex===0?<b className="preview-row-number">{cell}</b>:cell}</td>)}<td><div className="preview-row-actions"><button title="عرض" onClick={()=>{setEditing(rows.indexOf(row));setDraft(row.slice(1));setDrawer(true);}}><Eye size={15}/></button><button title="تعديل" onClick={()=>openEdit(index)}><Pencil size={15}/></button></div></td></tr>) : <tr><td colSpan={profile.columns.length+1} className="preview-empty">لا توجد سجلات مطابقة لبحثك</td></tr>}</tbody>
      </table></div>
      <div className="preview-module-table-footer"><span>عرض {filtered.length ? (page-1)*pageSize+1 : 0} إلى {Math.min(page*pageSize,filtered.length)} من {filtered.length} سجل</span><div className="preview-pagination"><button disabled={page===1} onClick={()=>setPage(value=>Math.max(1,value-1))}><ChevronRight size={16}/></button><span>{page} / {pageCount}</span><button disabled={page===pageCount} onClick={()=>setPage(value=>Math.min(pageCount,value+1))}><ChevronLeft size={16}/></button></div></div>
    </div>

    <div className="preview-module-footnote"><CheckCircle2 size={15}/> هذه شاشة معاينة لتوضيح تصميم الوحدة. البيانات والإضافة والتعديل والتصدير تجريبية داخل المتصفح فقط، ولا يتم الاتصال بقاعدة بيانات زد أو حفظ بيانات حقيقية.</div>
    {notice&&<div className="preview-module-notice" role="status"><CheckCircle2 size={16}/>{notice}</div>}
    {drawer&&<div className="preview-drawer-overlay" onMouseDown={event=>{if(event.target===event.currentTarget)setDrawer(false);}}>
      <aside className="preview-drawer" dir="rtl"><div className="preview-drawer-head"><div><small>زد · معاينة السجل</small><h3>{editing===null?"إضافة سجل جديد":"تعديل بيانات السجل"}</h3></div><button onClick={()=>setDrawer(false)} aria-label="إغلاق"><X size={19}/></button></div>
        <div className="preview-drawer-fields">{profile.fields.map((field,index)=><label key={field}>{field}<input value={draft[index]||""} onChange={event=>setDraft(current=>current.map((value,i)=>i===index?event.target.value:value))} placeholder={"أدخل "+field}/></label>)}</div>
        <div className="preview-drawer-note"><Database size={15}/> حفظ تجريبي محلي داخل المعاينة فقط.</div>
        <div className="preview-drawer-actions"><button className="preview-btn preview-btn-light" onClick={()=>setDrawer(false)}>إلغاء</button><button className="preview-btn preview-btn-primary" onClick={save}>حفظ المعاينة</button></div>
      </aside>
    </div>}
  </section>;
}
