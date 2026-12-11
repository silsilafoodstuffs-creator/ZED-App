import { useCallback, useEffect, useMemo, useState } from "react";
import { supabase } from "./supabase";
import { ImagePlus, Search, RefreshCw, Download, Save, ShieldCheck, AlertTriangle, CheckCircle2, Globe, ScanSearch } from "lucide-react";

type Item = { id:string; item_code:string; item_name:string; brand_name:string|null; image_url:string|null; image_mime_type:string|null };
type Candidate = { url:string; product_name?:string; context_name?:string; alt?:string; brand?:string; weight?:string; description?:string };
type ScanResult = { page?:string; images?:Candidate[]; error?:string };
type DiscoverResult = { pages?:string[]; discoveredCount?:number; scannedCount?:number; failedCount?:number; truncated?:boolean; error?:string };

const toHex = (base64:string) => {
  const binary = atob(base64);
  let output = "\\x";
  for (let i=0;i<binary.length;i++) output += binary.charCodeAt(i).toString(16).padStart(2,"0");
  return output;
};

export default function ImageCollectorWorkspace() {
  const companyId = sessionStorage.getItem("zed-company-id") || "";
  const role = sessionStorage.getItem("zed-member-role") || "viewer";
  const preview = sessionStorage.getItem("zed-preview-mode") === "true";
  const canManage = Boolean(companyId && !preview && ["owner","admin","manager"].includes(role) && supabase);
  const [items,setItems] = useState<Item[]>([]);
  const [itemQuery,setItemQuery] = useState("");
  const [selectedItem,setSelectedItem] = useState("");
  const [sourceUrl,setSourceUrl] = useState("");
  const [scanPage,setScanPage] = useState("");
  const [pages,setPages] = useState<string[]>([]);
  const [candidates,setCandidates] = useState<Candidate[]>([]);
  const [loadingItems,setLoadingItems] = useState(false);
  const [discovering,setDiscovering] = useState(false);
  const [scanning,setScanning] = useState(false);
  const [savingUrl,setSavingUrl] = useState("");
  const [confirmedRights,setConfirmedRights] = useState(false);
  const [error,setError] = useState("");
  const [notice,setNotice] = useState("");

  const loadItems = useCallback(async () => {
    if (!supabase || !canManage) return;
    setLoadingItems(true); setError("");
    const {data,error:queryError} = await supabase.from("erp_items")
      .select("id,item_code,item_name,brand_name,image_url,image_mime_type")
      .eq("company_id",companyId).eq("is_active",true)
      .is("image_data",null).is("image_url",null)
      .order("item_code",{ascending:true}).limit(1000);
    if (queryError) setError("تعذر تحميل الأصناف التي لا تحتوي على صور: "+queryError.message);
    else {
      const rows = (data||[]) as Item[];
      setItems(rows);
      if (!rows.some(row=>row.id===selectedItem)) setSelectedItem(rows[0]?.id||"");
    }
    setLoadingItems(false);
  },[canManage,companyId,selectedItem]);

  useEffect(()=>{ void loadItems(); },[loadItems]);

  const filteredItems = useMemo(()=>items.filter(item=>
    (item.item_code+" "+item.item_name+" "+(item.brand_name||"")).toLowerCase().includes(itemQuery.toLowerCase())
  ),[items,itemQuery]);

  const discover = async () => {
    if (!supabase || !sourceUrl.trim()) { setError("أدخل رابط صفحة منتجات أو تصنيف أولًا."); return; }
    setDiscovering(true); setError(""); setNotice("");
    const {data,error:invokeError} = await supabase.functions.invoke("silsila-image-collector",{body:{action:"discover",url:sourceUrl.trim(),maxPages:80}});
    if (invokeError) setError("تعذر اكتشاف صفحات الموقع: "+invokeError.message);
    else {
      const result = data as DiscoverResult;
      if (result.error) setError(result.error);
      else {
        const discovered = result.pages||[];
        setPages(discovered);
        setScanPage(sourceUrl.trim());
        setNotice("تم اكتشاف "+(result.discoveredCount||discovered.length+1)+" صفحة؛ الصفحات الإضافية المتاحة: "+discovered.length+(result.truncated?" — الاكتشاف وصل للحد المحدد.":"."));
      }
    }
    setDiscovering(false);
  };

  const scan = async (url=scanPage||sourceUrl.trim()) => {
    if (!supabase || !url) { setError("اختر صفحة لاستخراج صور المنتجات منها."); return; }
    setScanning(true); setError(""); setNotice(""); setCandidates([]);
    const {data,error:invokeError} = await supabase.functions.invoke("silsila-image-collector",{body:{action:"scan",url}});
    if (invokeError) setError("تعذر فحص الصفحة: "+invokeError.message);
    else {
      const result = data as ScanResult;
      if (result.error) setError(result.error);
      else {
        setScanPage(result.page||url);
        setCandidates(result.images||[]);
        setNotice("تم استخراج "+(result.images||[]).length+" صورة مرشحة مرتبطة بمنتجات من الصفحة.");
      }
    }
    setScanning(false);
  };

  const saveCandidate = async (candidate:Candidate) => {
    if (!supabase || !canManage || !selectedItem) { setError("اختر صنفًا من أصناف المنشأة أولًا."); return; }
    if (!confirmedRights) { setError("أكد امتلاك المنشأة حق استخدام الصورة قبل حفظها."); return; }
    setSavingUrl(candidate.url); setError(""); setNotice("");
    const {data:download,error:downloadError} = await supabase.functions.invoke("silsila-image-collector",{
      body:{action:"download",url:candidate.url,referer:scanPage}
    });
    if (downloadError) { setError("تعذر تنزيل الصورة: "+downloadError.message); setSavingUrl(""); return; }
    if (download?.error || !download?.base64 || !download?.mime) {
      setError(download?.error||"لم يرجع الخادم ملف صورة صالحًا."); setSavingUrl(""); return;
    }
    const item = items.find(row=>row.id===selectedItem);
    if (!item) { setError("الصنف المحدد لم يعد متاحًا؛ حدّث قائمة الأصناف."); setSavingUrl(""); return; }
    const attribution = "مصدر الصفحة: "+scanPage+" | رابط الصورة: "+candidate.url+" | أقر مستخدم المنشأة بامتلاك حق الاستخدام عند الاستيراد.";
    const {data:updated,error:updateError} = await supabase.from("erp_items").update({
      image_data:toHex(download.base64),
      image_mime_type:download.mime,
      image_url:null,
      image_source_url:candidate.url,
      image_attribution:attribution
    }).eq("id",item.id).eq("company_id",companyId).is("image_data",null).is("image_url",null).select("id").maybeSingle();
    if (updateError) setError("تعذر حفظ الصورة على الصنف: "+updateError.message);
    else if (!updated) setError("لم يتم الحفظ؛ ربما أضاف مستخدم آخر صورة للصنف أو لا تملك صلاحية تعديله.");
    else {
      setNotice("تم حفظ الصورة للصنف "+item.item_code+" — "+item.item_name+".");
      setItems(current=>current.filter(row=>row.id!==item.id));
      setSelectedItem(current=>current===item.id?(items.find(row=>row.id!==item.id)?.id||""):current);
      setConfirmedRights(false);
    }
    setSavingUrl("");
  };

  if (preview) return <section className="image-collector" dir="rtl"><header><ImagePlus/><div><h2>جامع صور الأصناف</h2><p>استخراج صور المنتجات وربطها بأصناف المنشأة.</p></div></header><div className="image-collector-guard" role="status"><ShieldCheck/> وضع المعاينة لا يتيح فحص مواقع خارجية أو حفظ صور في بيانات المنشأة. سجّل الدخول بحساب مخوّل.</div></section>;
  if (!canManage) return <section className="image-collector" dir="rtl"><header><ImagePlus/><div><h2>جامع صور الأصناف</h2><p>استخراج صور المنتجات وربطها بأصناف المنشأة.</p></div></header><div className="image-collector-guard" role="alert"><ShieldCheck/> هذه الوظيفة متاحة لمالك المنشأة أو مدير النظام أو المدير بعد تسجيل الدخول.</div></section>;

  return <section className="image-collector" dir="rtl">
    <header><span className="image-collector-icon"><ImagePlus size={23}/></span><div><small>جامع صور الأصناف · بيانات المنشأة</small><h2>استخراج الصور وربطها بالأصناف</h2><p>افحص صفحات الموردين والمتاجر، راجع الصور المرشحة، ثم اربط الصورة بالصنف يدويًا.</p></div><b>{items.length} صنف بلا صورة</b></header>
    <div className="image-collector-warning"><AlertTriangle size={17}/><span>لا تحفظ أي صورة إلا إذا كان لديك حق استخدامها. النظام يحفظ رابط المصدر وإقرار المستخدم مع الصورة، ولا يختار صنفًا تلقائيًا حتى لا تُربط صورة بمنتج خاطئ.</span></div>
    <div className="image-collector-source">
      <label>رابط الموقع أو صفحة المنتجات<input type="url" value={sourceUrl} onChange={e=>setSourceUrl(e.target.value)} placeholder="https://example.com/products"/></label>
      <button type="button" onClick={()=>void discover()} disabled={discovering||!sourceUrl.trim()}><Globe size={15}/>{discovering?"جارٍ اكتشاف الصفحات...":"اكتشاف صفحات المنتجات"}</button>
      <button type="button" onClick={()=>void scan(sourceUrl.trim())} disabled={scanning||!sourceUrl.trim()}><ScanSearch size={15}/>{scanning?"جارٍ الفحص...":"فحص الرابط مباشرة"}</button>
    </div>
    {pages.length>0&&<div className="image-collector-pages"><b>الصفحات المكتشفة</b><div>{pages.map(url=><button type="button" key={url} className={scanPage===url?"active":""} onClick={()=>{setScanPage(url);void scan(url);}}>{url}</button>)}</div></div>}
    <div className="image-collector-toolbar"><div><Search size={16}/><input value={itemQuery} onChange={e=>setItemQuery(e.target.value)} placeholder="ابحث عن الصنف بالكود أو الاسم أو البراند"/></div><select aria-label="الصنف المستهدف" value={selectedItem} onChange={e=>setSelectedItem(e.target.value)}><option value="">اختر الصنف المستهدف</option>{filteredItems.map(item=><option key={item.id} value={item.id}>{item.item_code} — {item.item_name}{item.brand_name?" · "+item.brand_name:""}</option>)}</select><button type="button" onClick={()=>void loadItems()} disabled={loadingItems}><RefreshCw size={15}/> تحديث الأصناف</button></div>
    {error&&<div className="image-collector-error" role="alert">{error}</div>}
    {notice&&<div className="image-collector-notice" role="status"><CheckCircle2 size={16}/>{notice}</div>}
    <div className="image-collector-results-head"><b>الصور المرشحة</b><span>{candidates.length} صورة</span></div>
    {scanning||discovering?<div className="image-collector-empty">جارٍ الاتصال بالموقع واستخراج النتائج...</div>:candidates.length?<div className="image-collector-grid">{candidates.map((candidate,index)=><article className="image-collector-card" key={candidate.url}><img src={candidate.url} alt={candidate.product_name||candidate.alt||"صورة منتج مرشحة"} loading="lazy"/><div><b>{candidate.product_name||candidate.context_name||candidate.alt||"صورة منتج"}</b><small>{candidate.brand||""}{candidate.weight?" · "+candidate.weight:""}</small><a href={candidate.url} target="_blank" rel="noreferrer">فتح مصدر الصورة</a><button type="button" onClick={()=>void saveCandidate(candidate)} disabled={!selectedItem||!confirmedRights||savingUrl===candidate.url}><Download size={14}/>{savingUrl===candidate.url?"جارٍ التنزيل والحفظ...":"حفظ للصنف المحدد"}</button></div></article>)}</div>:<div className="image-collector-empty"><ImagePlus size={22}/> لم يتم استخراج صور بعد. أدخل رابطًا ثم اختر «فحص الرابط» أو اكتشف صفحات الموقع.</div>}
    <label className="image-collector-rights"><input type="checkbox" checked={confirmedRights} onChange={e=>setConfirmedRights(e.target.checked)}/> أقر بأن لدي حق استخدام الصورة المختارة لصالح المنشأة.</label>
    <p className="image-collector-footnote">تُنزّل الصور عبر خدمة آمنة تتحقق من نوع الملف وحجمه ومسارات التحويل. تُحفظ الصورة في بيانات الصنف مع رابط المصدر وإقرار الاستخدام. لا يتم تعديل أي صنف إلا بعد اختيارك الصريح له.</p>
  </section>;
}
