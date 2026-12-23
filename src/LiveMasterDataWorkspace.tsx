import {useEffect,useMemo,useState,type FormEvent} from "react";
import {supabase} from "./supabase";
import {Search,RefreshCw,MapPin,Tags,Award,Layers3,ChevronLeft,Database,CheckCircle2,Download,Plus,Pencil,Trash2,Save,X,BookOpen,ImagePlus,Camera} from "lucide-react";
import ReferenceTaxonomyWorkspace from "./ReferenceTaxonomyWorkspace";
import {useReferenceItemContext} from "./ReferenceItemContext";

type Kind="geo"|"categories"|"brands"|"groups";
type Row=Record<string,any>;
type Draft=Record<string,any>;
const config:Record<Kind,{title:string;table:string;fields:string;search:string[];icon:any;subtitle:string;code:string;name:string}> = {
 geo:{title:"بيانات جغرافية",table:"erp_geographic_data",fields:"id,parent_id,geo_code,name_ar,level,is_active,hierarchical_code,admin_type,country_id,show_in_app",search:["geo_code","name_ar"],icon:MapPin,subtitle:"الشجرة الجغرافية: محافظة ومركز / حي ومنطقة / قرية",code:"geo_code",name:"name_ar"},
 categories:{title:"فئات الأصناف",table:"erp_item_categories",fields:"id,parent_id,category_code,category_name,activity_code,is_active,show_in_app",search:["category_code","category_name"],icon:Tags,subtitle:"الفئات الرئيسية والفرعية المرتبطة بالأصناف",code:"category_code",name:"category_name"},
 brands:{title:"البراندات",table:"erp_brands",fields:"id,brand_code,brand_name,brand_group,brand_group_id,activity_code,is_active,show_in_app,display_order,logo_data,logo_mime_type",search:["brand_code","brand_name","brand_group"],icon:Award,subtitle:"العلامات التجارية وربطها بالمجموعات والأنشطة",code:"brand_code",name:"brand_name"},
 groups:{title:"مجموعات البراندات",table:"erp_brand_groups",fields:"id,group_code,group_name,activity_code,is_active,show_in_app",search:["group_code","group_name"],icon:Layers3,subtitle:"مجموعات العلامات التجارية حسب النشاط",code:"group_code",name:"group_name"}
};
const brandLogoSrc=(row:Row)=>{const raw=String(row.logo_data||"");if(!raw)return "";const hex=raw.startsWith("\\x")?raw.slice(2):raw;if(!hex||hex.length%2)return "";try{let binary="";for(let i=0;i<hex.length;i+=2)binary+=String.fromCharCode(parseInt(hex.slice(i,i+2),16));return "data:"+(row.logo_mime_type||"image/png")+";base64,"+btoa(binary);}catch{return "";}};
const displayGeoLevel=(value:string)=>({governorate:"محافظة",district:"حي / مركز",area:"منطقة / قرية"} as Record<string,string>)[value]||value;
const displayAdminType=(value:string)=>({
 governorate:"محافظة",markaz:"مركز",qism:"قسم",neighborhood:"حي",city:"مدينة",
 outlying_area:"بدون حي أو مركز",administrative_unit:"وحدة إدارية",shiyakha:"شياخة",
 urban_locality:"منطقة حضرية",rural_locality:"قرية",local_area:"منطقة محلية","منطقة محلية":"منطقة محلية"
} as Record<string,string>)[value]||value;
const blankDraft=(kind:Kind):Draft=>kind==="geo"?{geo_code:"",name_ar:"بدون محافظة",level:"governorate",country_id:"",parent_id:"",is_active:true,show_in_app:false}:kind==="categories"?{category_code:"",category_name:"",activity_code:"Act01",parent_id:"",is_active:true,show_in_app:true}:kind==="brands"?{brand_code:"",brand_name:"",activity_code:"Act01",brand_group_id:"",is_active:true,show_in_app:true,display_order:1000}:{group_code:"",group_name:"",activity_code:"Act01",is_active:true,show_in_app:true};
export default function LiveMasterDataWorkspace({kind,initialLevel}:{kind:Kind;initialLevel?:string}){
 const {useReferenceItem}=useReferenceItemContext();
 const cfg=config[kind],Icon=cfg.icon,companyId=sessionStorage.getItem("zed-company-id");
 const [rows,setRows]=useState<Row[]>([]),[query,setQuery]=useState(""),[columnFilters,setColumnFilters]=useState<Record<string,string>>({}),[level,setLevel]=useState(initialLevel||"الكل"),[loading,setLoading]=useState(true),[error,setError]=useState(""),[total,setTotal]=useState(0),[page,setPage]=useState(0),[pageInput,setPageInput]=useState('1');
 const [draft,setDraft]=useState<Draft>(()=>blankDraft(kind)),[editingId,setEditingId]=useState<string|null>(null),[saving,setSaving]=useState(false),[formOpen,setFormOpen]=useState(false),[activities,setActivities]=useState<Row[]>([]),[parents,setParents]=useState<Row[]>([]),[groups,setGroups]=useState<Row[]>([]),[countries,setCountries]=useState<Row[]>([]),[permissions,setPermissions]=useState<Row[]>([]),[permissionsReady,setPermissionsReady]=useState(false),[categoryTab,setCategoryTab]=useState("الكل");
 const [referenceOpen,setReferenceOpen]=useState(false),[brandImageBusy,setBrandImageBusy]=useState<string|null>(null);
 const userId=sessionStorage.getItem("zed-user-id"),role=sessionStorage.getItem("zed-member-role")||"viewer";
 const permissionKeys=kind==="geo"?["إعدادات عامة::بيانات أساسية::البيانات الجغرافية"]:["المخازن::بيانات أساسية::فئات الأصناف","إعدادات عامة::بيانات أساسية::فئات الأصناف"];
 const permission=permissions.find(p=>permissionKeys.includes(p.menu_key))||permissions.find(p=>["إعدادات عامة::بيانات أساسية::*","إعدادات عامة::*::*","إدارة البرنامج::بيانات أساسية::*","إدارة البرنامج::*::*"].includes(p.menu_key));
 const roleCanWrite=["owner","admin","manager"].includes(role);
 const canRead=permissionsReady&&(permission?permission.allow_access!==false:true);
 const canAdd=canRead&&(permission?permission.can_add===true:roleCanWrite);
 const canEdit=canRead&&(permission?(permission.can_edit===true||permission.can_save===true):roleCanWrite);
 const canDelete=canRead&&(permission?permission.can_delete===true:["owner","admin"].includes(role));
 const load=async()=>{if(!supabase||!companyId){setError("سجّل الدخول إلى المنشأة لعرض البيانات الفعلية وتعديلها.");setLoading(false);return;}setLoading(true);setError("");
 let q=supabase.from(cfg.table).select(cfg.fields,{count:"exact"}).eq("company_id",companyId).order(cfg.code);
 if(query.trim()){const term=query.trim().replace(/[\\%_(),]/g,ch=> "\\"+ch);q=q.or(cfg.search.map(k=>`${k}.ilike.%${term}%`).join(","));}
 if(kind==="geo"&&level!=="الكل")q=q.eq("level",level);
 const {data,error,count}=await q.range(page*100,page*100+99);if(error){setError("تعذر تحميل البيانات من "+cfg.table+": "+error.message);setRows([]);}else{setRows(data||[]);setTotal(count||0);}setLoading(false);
 };
 const fetchAllGeoParents=async()=>{
  if(!supabase||!companyId)return {data:[],error:null};
  const all:Row[]=[];
  for(let offset=0;;offset+=1000){
   const {data,error}=await supabase.from("erp_geographic_data").select("id,geo_code,name_ar,level,country_id,parent_id").eq("company_id",companyId).order("geo_code").range(offset,offset+999);
   if(error)return {data:null,error};
   all.push(...(data||[]));
   if(!data||data.length<1000)break;
  }
  return {data:all,error:null};
 };
 const loadOptions=async()=>{if(!supabase||!companyId||!userId){setPermissionsReady(false);return;}
 const [a,p,g,c,perms]=await Promise.all([
  supabase.from("activity_types").select("code,name").eq("is_active",true).order("sort_order"),
  kind==="geo"?fetchAllGeoParents():kind==="categories"?supabase.from("erp_item_categories").select("id,category_code,category_name,parent_id").eq("company_id",companyId).order("category_code"):Promise.resolve({data:[],error:null}),
  kind==="brands"?supabase.from("erp_brand_groups").select("id,group_code,group_name").eq("company_id",companyId).order("group_code"):Promise.resolve({data:[],error:null}),
  kind==="geo"?supabase.from("erp_countries").select("id,country_code,country_display_code,name_ar").eq("company_id",companyId).order("country_code"):Promise.resolve({data:[],error:null}),
  supabase.from("erp_user_permissions").select("menu_key,allow_access,can_add,can_edit,can_delete,can_save").eq("company_id",companyId).eq("user_id",userId)
 ]);
 if(a.data)setActivities(a.data);if(p.data)setParents(p.data);if(g.data)setGroups(g.data);if(c.data)setCountries(c.data);if(perms.data)setPermissions(perms.data);setPermissionsReady(!perms.error);
 const optionError=a.error||p.error||g.error||c.error||perms.error;if(optionError)setError("تعذر تحميل القوائم أو صلاحيات المستخدم: "+optionError.message);
 };
 useEffect(()=>{void load();},[companyId,kind,page,query,level]);
 useEffect(()=>{if(kind==="geo") {setLevel(initialLevel||"الكل");setPage(0);}},[kind,initialLevel]);
 useEffect(()=>{void loadOptions();},[companyId,kind]);
 useEffect(()=>{setPageInput(String(page+1));},[page]);
 const childCount=useMemo(()=>{const m=new Map<string,number>();for(const r of rows)if(r.parent_id)m.set(r.parent_id,(m.get(r.parent_id)||0)+1);return m;},[rows]);
 const columns=kind==="geo"?[{key:"number",label:"م"},{key:"code",label:"الكود"},{key:"name",label:"الاسم بالعربية"},{key:"country",label:"الدولة"},{key:"level",label:"المستوى"},{key:"admin",label:"التقسيم الإداري"},{key:"active",label:"نشط أو لا"}]:kind==="brands"?[{key:"code",label:"الكود"},{key:"name",label:"البراند"},{key:"group",label:"المجموعة"},{key:"activity",label:"النشاط"},{key:"active",label:"نشط أو لا"},{key:"app",label:"عرض بالتطبيق"}]:[{key:"code",label:"الكود"},{key:"name",label:kind==="categories"?"اسم الفئة":"المجموعة"},{key:"activity",label:"النشاط"},{key:"active",label:"نشط أو لا"},{key:"app",label:"عرض بالتطبيق"}];
 const cellValue=(r:Row,key:string)=>key==="number"?String(page*100+rows.indexOf(r)+1):key==="code"?(kind==="geo"?((r.level==="governorate"?"Gov":r.level==="district"?"Dis":"Rig")+(r.geo_code||"")):(r.category_code||r.brand_code||r.group_code||"")):key==="name"?(r.name_ar||r.category_name||r.brand_name||r.group_name||""):key==="country"?(countries.find(c=>c.id===r.country_id)?.name_ar||"—"):key==="level"?displayGeoLevel(String(r.level||"")):key==="admin"?displayAdminType(String(r.admin_type||"")):key==="group"?r.brand_group||groups.find(g=>g.id===r.brand_group_id)?.group_name||"":key==="activity"?r.activity_code||"":key==="active"?(r.is_active?"نشط":"لا"):key==="app"?(r.show_in_app?"نعم":"لا"):"";
 const categoryDepth=(row:Row)=>{let depth=1,current:Row|undefined=row;const seen=new Set<string>();while(current&&current.parent_id&&!seen.has(current.id)){seen.add(current.id);depth++;const parentId:string=String(current.parent_id);current=parents.find(p=>p.id===parentId);}return depth;};
 const visibleRows=useMemo(()=>rows.filter(r=>(kind!=="categories"||categoryTab==="الكل"||categoryDepth(r)===(categoryTab==="فئات رئيسية"?1:categoryTab==="فئات فرعية"?2:3))&&columns.every(col=>String(cellValue(r,col.key)).toLowerCase().includes((columnFilters[col.key]||"").toLowerCase()))),[rows,columns,columnFilters,groups,countries,parents,kind,categoryTab]);
 const pageCount=Math.max(1,Math.ceil(total/100));
 const jumpToPage=()=>{const requested=Number.parseInt(pageInput,10)||1;setPage(Math.max(0,Math.min(pageCount-1,requested-1)));};
 const exportCsv=()=>{const csv=[columns.map(c=>c.label),...visibleRows.map(r=>columns.map(c=>cellValue(r,c.key)))].map(row=>row.map(v=>'"'+String(v??"").replace(/"/g,'""')+'"').join(",")).join("\n");const url=URL.createObjectURL(new Blob(["\\uFEFF",csv],{type:"text/csv;charset=utf-8"}));const a=document.createElement("a");a.href=url;a.download="zed-master-data.csv";a.click();URL.revokeObjectURL(url);};
 const openNew=()=>{const next=blankDraft(kind);if(kind==="geo"){next.country_id=countries.find(c=>c.country_display_code==="Con001")?.id||"";}setDraft(next);setEditingId(null);setFormOpen(true);setError("");};
 const openEdit=(row:Row)=>{const keys=kind==="geo"?["geo_code","name_ar","level","country_id","parent_id","is_active","show_in_app"]:kind==="categories"?["category_code","category_name","activity_code","parent_id","is_active","show_in_app"]:kind==="brands"?["brand_code","brand_name","activity_code","brand_group_id","is_active","show_in_app","display_order","logo_data","logo_mime_type"]:["group_code","group_name","activity_code","is_active","show_in_app"];const next:Draft={};keys.forEach(k=>next[k]=row[k]??(k==="is_active"||k==="show_in_app"?false:""));setDraft(next);setEditingId(row.id);setFormOpen(true);setError("");};
 const uploadBrandImage=async(row:Row,file?:File)=>{if(!file||!supabase||!companyId||!row?.id)return;if(!canEdit){setError("لا تملك صلاحية تعديل صورة البراند.");return;}if(!["image/jpeg","image/png","image/webp","image/gif"].includes(file.type)){setError("نوع الصورة غير مدعوم. استخدم JPG أو PNG أو WEBP أو GIF.");return;}if(file.size>8*1024*1024){setError("حجم صورة البراند يجب ألا يتجاوز 8 ميجابايت.");return;}setBrandImageBusy(row.id);setError("");try{const bytes=new Uint8Array(await file.arrayBuffer());let hex="";for(let i=0;i<bytes.length;i++)hex+=bytes[i].toString(16).padStart(2,"0");const logoData="\\x"+hex;const {data,error}=await supabase.from("erp_brands").update({logo_data:logoData,logo_mime_type:file.type}).eq("id",row.id).eq("company_id",companyId).select("id").single();if(error)throw error;if(!data)throw new Error("لم يؤكد النظام حفظ الصورة.");setRows(old=>old.map(x=>x.id===row.id?{...x,logo_data:logoData,logo_mime_type:file.type}:x));setDraft(old=>editingId===row.id?({...old,logo_data:logoData,logo_mime_type:file.type}):old);setError("");}catch(e:any){setError("تعذر حفظ صورة البراند: "+(e?.message||String(e)));}finally{setBrandImageBusy(null);}};
 const deleteBrandImage=async(row:Row)=>{if(!supabase||!companyId||!row?.id)return;if(!canEdit){setError("لا تملك صلاحية حذف صورة البراند.");return;}if(!row.logo_data){setError("لا توجد صورة محفوظة لهذا البراند.");return;}if(!window.confirm("حذف صورة البراند «"+String(row.brand_name||"")+"»؟ لن يتم حذف بيانات البراند."))return;setBrandImageBusy(row.id);setError("");const {data,error}=await supabase.from("erp_brands").update({logo_data:null,logo_mime_type:null}).eq("id",row.id).eq("company_id",companyId).select("id").single();setBrandImageBusy(null);if(error){setError("تعذر حذف صورة البراند: "+error.message);return;}if(!data){setError("لم يؤكد النظام حذف الصورة.");return;}setRows(old=>old.map(x=>x.id===row.id?{...x,logo_data:null,logo_mime_type:null}:x));setDraft(old=>editingId===row.id?({...old,logo_data:null,logo_mime_type:null}):old);};
 const save=async(e:FormEvent)=>{e.preventDefault();if(!supabase||!companyId)return;if(editingId?!canEdit:!canAdd){setError("لا تملك صلاحية تنفيذ هذه العملية.");return;}setSaving(true);setError("");
 const code=String(draft[cfg.code]||"").trim(),name=String(draft[cfg.name]||"").trim();if((kind!=="geo"&&!code)||!name){setError(kind==="geo"?"الاسم العربي مطلوب، وسيتم توليد الكود الجغرافي آليًا وفق سياسة التكويد.":"الكود والاسم العربي مطلوبان.");setSaving(false);return;}
 if(kind==="groups"&&!/^Brg[0-9]{2}$/.test(code)){setError("كود المجموعة يجب أن يكون Brg متبوعًا برقمين.");setSaving(false);return;}
 const payload:Draft={company_id:companyId,is_active:draft.is_active!==false,show_in_app:draft.show_in_app===true};
 if(kind==="geo"){payload.geo_code=code||null;payload.name_ar=name;payload.level=draft.level;payload.parent_id||=null;payload.country_id=draft.level==="governorate"?(draft.country_id||null):(parents.find(p=>p.id===draft.parent_id)?.country_id||null);if(!["governorate","district","area"].includes(payload.level)){setError("المستوى الجغرافي غير صالح.");setSaving(false);return;}if(payload.level==="governorate"&&!payload.country_id){setError("اختر الدولة التابعة لها المحافظة.");setSaving(false);return;}if(payload.level!=="governorate"&&!payload.parent_id){setError("اختر المحافظة أو المركز التابع له السجل.");setSaving(false);return;}}
 if(kind==="categories"){payload.category_code=code;payload.category_name=name;payload.activity_code=draft.activity_code||"Act01";payload.parent_id=draft.parent_id||null;}
 if(kind==="brands"){payload.brand_code=code;payload.brand_name=name;payload.activity_code=draft.activity_code||"Act01";payload.brand_group_id=draft.brand_group_id||null;payload.brand_group=groups.find(g=>g.id===draft.brand_group_id)?.group_name||null;payload.display_order=Number(draft.display_order)||1000;}
 if(kind==="groups"){payload.group_code=code;payload.group_name=name;payload.activity_code=draft.activity_code||"Act01";}
 const result=editingId?await supabase.from(cfg.table).update(payload).eq("id",editingId).eq("company_id",companyId):await supabase.from(cfg.table).insert(payload);
 if(result.error)setError("لم يتم حفظ التعديل: "+result.error.message);else{setFormOpen(false);setEditingId(null);await load();await loadOptions();}
 setSaving(false);
 };
 const remove=async(row:Row)=>{if(!supabase||!companyId||!canDelete){setError("لا تملك صلاحية حذف السجلات.");return;}if(!window.confirm(`تأكيد حذف "${cellValue(row,"name")}"؟ إذا كان السجل مرتبطًا بأصناف أو سجلات تابعة سيرفض النظام الحذف.`))return;setError("");const {error}=await supabase.from(cfg.table).delete().eq("id",row.id).eq("company_id",companyId);if(error)setError("تعذر الحذف بسبب صلاحيات أو ارتباطات قائمة: "+error.message);else{await load();await loadOptions();}};
 const field=(label:string,key:string,control:"text"|"activity"|"parent"|"country"|"level"|"group"|"boolean"="text")=><label className="live-master-field"><span>{label}</span>{control==="activity"?<select value={draft[key]||"Act01"} onChange={e=>setDraft(v=>({...v,[key]:e.target.value}))}>{activities.map(a=><option key={a.code} value={a.code}>{a.name} · {a.code}</option>)}</select>:control==="parent"?<select value={draft[key]||""} onChange={e=>setDraft(v=>({...v,[key]:e.target.value}))}><option value="">بدون أب</option>{parents.filter(p=>p.id!==editingId&&(kind!=="geo"||(draft.level==="district"?p.level==="governorate":draft.level==="area"?p.level==="district":false))).map(p=><option key={p.id} value={p.id}>{p.geo_code||p.category_code} · {p.name_ar||p.category_name}</option>)}</select>:control==="country"?<select value={draft[key]||""} onChange={e=>setDraft(v=>({...v,[key]:e.target.value}))}><option value="">اختر الدولة</option>{countries.map(c=><option key={c.id} value={c.id}>{c.country_display_code} · {c.name_ar}</option>)}</select>:control==="group"?<select value={draft[key]||""} onChange={e=>setDraft(v=>({...v,[key]:e.target.value}))}><option value="">بدون مجموعة</option>{groups.map(g=><option key={g.id} value={g.id}>{g.group_code} · {g.group_name}</option>)}</select>:control==="level"?<select value={draft[key]} onChange={e=>setDraft(v=>({...v,[key]:e.target.value,parent_id:"",name_ar:e.target.value==="governorate"?"بدون محافظة":e.target.value==="district"?"بدون حي أو مركز":"بدون منطقة أو قرية"}))}><option value="governorate">محافظة</option><option value="district">حي / مركز</option><option value="area">منطقة / قرية</option></select>:control==="boolean"?<input type="checkbox" checked={draft[key]===true} onChange={e=>setDraft(v=>({...v,[key]:e.target.checked}))}/>:<input value={draft[key]??""} onChange={e=>setDraft(v=>({...v,[key]:e.target.value}))} required={key===cfg.code||key===cfg.name}/>}</label>;
 if(kind==="categories"&&referenceOpen)return <ReferenceTaxonomyWorkspace onBack={()=>setReferenceOpen(false)} onUseTemplate={useReferenceItem}/>;
 return <section className="live-master" dir="rtl">
  <div className="live-master-head"><div className="live-master-icon"><Icon size={22}/></div><div><small>بيانات المنشأة الحقيقية · Supabase</small><h2>{cfg.title}</h2><p>{cfg.subtitle}</p></div><span className="live-master-count"><Database size={15}/>{total.toLocaleString("ar-EG")} سجل</span></div>
  <div className="live-master-toolbar"><div className="live-master-search"><Search size={16}/><input value={query} onChange={e=>{setPage(0);setQuery(e.target.value)}} placeholder="ابحث بالكود أو الاسم..."/></div>{kind==="geo"&&<select value={level} onChange={e=>{setPage(0);setLevel(e.target.value)}}><option>الكل</option><option value="governorate">محافظة</option><option value="district">حي / مركز</option><option value="area">منطقة / قرية</option></select>}{kind==="categories"&&<button type="button" onClick={()=>setReferenceOpen(true)}><BookOpen size={15}/> الدليل المرجعي الهرمي</button>}{kind!=="geo"&&<button onClick={()=>void load()}><RefreshCw size={15}/> تحديث</button>}{kind!=="geo"&&canAdd&&<button className="live-master-primary" onClick={openNew}><Plus size={15}/> إضافة سجل</button>}{kind!=="geo"&&<button onClick={exportCsv} disabled={!visibleRows.length}><Download size={15}/> تصدير CSV</button>}</div>
  {kind==="categories"&&<nav className="live-master-category-tabs" role="tablist" aria-label="تصنيف فئات الأصناف">{["الكل","فئات رئيسية","فئات فرعية","فئات ثانوية"].map(tab=><button key={tab} type="button" role="tab" aria-selected={categoryTab===tab} className={categoryTab===tab?"active":""} onClick={()=>{setCategoryTab(tab);setPage(0);}}>{tab}</button>)}</nav>}
  {kind==="categories"&&<style>{`.live-master-category-tabs{display:flex;gap:6px;flex-wrap:wrap;border-bottom:1px solid var(--border,#e9e2f0);padding:0 2px 8px}.live-master-category-tabs button{border:1px solid var(--border,#e3dbea);border-radius:8px;background:var(--surface,#fff);color:var(--text-primary,#3b2b49);padding:8px 15px;font:inherit;font-size:13px;cursor:pointer}.live-master-category-tabs button.active{background:#3e007d;color:#fff;border-color:#3e007d;font-weight:700}.live-master-category-tabs button:focus-visible{outline:2px solid #ffa015;outline-offset:2px}`}</style>}
  {kind==="geo"&&<div className="zed-geo-quick-actions">
   <button onClick={()=>void load()}>تحديث</button><button disabled={!canAdd} title={!canAdd?"لا تملك صلاحية الإضافة":"إضافة سجل"} onClick={openNew}>إضافة سجل</button>
   <button onClick={()=>setPage(0)}>أول صفحة</button><button onClick={()=>setPage(p=>Math.max(0,p-1))}>السابق</button>
   <button onClick={()=>setPage(p=>Math.min(pageCount-1,p+1))}>التالي</button><button onClick={()=>setPage(pageCount-1)}>آخر صفحة</button>
   <button onClick={()=>{setQuery("");setPage(0)}}>مسح البحث</button>
   <button onClick={()=>{setColumnFilters({});setQuery("");setLevel("الكل");setPage(0)}}>إعادة الفلاتر</button>
   <button onClick={()=>{setLevel("الكل");setPage(0)}}>كل المستويات</button><button onClick={exportCsv} disabled={!visibleRows.length}>تصدير</button>
  </div>}
  {error&&<div className="live-master-error" role="alert">{error}</div>}
  {formOpen&&(
   <form className="live-master-editor zed-grid-editor-panel" onSubmit={save}>
    <div className="live-master-editor-head">
     <strong>{editingId?"تعديل سجل":"إضافة سجل جديد"}</strong>
     <button type="button" onClick={()=>setFormOpen(false)} aria-label="إغلاق"><X size={16}/></button>
    </div>
    <div className="live-master-editor-grid">
     {kind==="brands"&&editingId&&<section className="live-master-brand-image"><b>صورة البراند</b><div className="live-master-brand-preview">{brandLogoSrc(draft)?<img src={brandLogoSrc(draft)} alt={"صورة "+String(draft.brand_name||"البراند")}/>:<span><Award size={24}/>لا توجد صورة محفوظة</span>}</div><div className="live-master-brand-image-actions"><label><ImagePlus size={15}/> رفع من الجهاز<input type="file" accept="image/jpeg,image/png,image/webp,image/gif" disabled={!canEdit||brandImageBusy===editingId} onChange={e=>{void uploadBrandImage({id:editingId,brand_name:draft.brand_name},e.target.files?.[0]);e.currentTarget.value="";}}/></label><label><Camera size={15}/> من الكاميرا<input type="file" accept="image/*" capture="environment" disabled={!canEdit||brandImageBusy===editingId} onChange={e=>{void uploadBrandImage({id:editingId,brand_name:draft.brand_name},e.target.files?.[0]);e.currentTarget.value="";}}/></label>{draft.logo_data&&<button type="button" disabled={!canEdit||brandImageBusy===editingId} onClick={()=>void deleteBrandImage({id:editingId,brand_name:draft.brand_name,logo_data:draft.logo_data})}><Trash2 size={14}/> حذف الصورة</button>}{brandImageBusy===editingId&&<small>جارٍ تنفيذ العملية...</small>}</div></section>}
     {field("الكود",cfg.code)}
     {field(kind==="geo"?"الاسم بالعربية":kind==="brands"?"اسم البراند":kind==="groups"?"اسم المجموعة":"اسم الفئة",cfg.name)}
     {kind==="geo"?(
      <>
       {field("المستوى","level","level")}
       {draft.level==="governorate"?field("الدولة","country_id","country"):field(draft.level==="district"?"المحافظة":"المركز / الحي","parent_id","parent")}
      </>
     ):(
      <>
       {field("النشاط","activity_code","activity")}
       {kind==="categories"&&field("الفئة الرئيسية","parent_id","parent")}
       {kind==="brands"&&(
        <>
         {field("مجموعة البراند","brand_group_id","group")}
         <label className="live-master-field"><span>ترتيب العرض</span><input type="number" min="0" value={draft.display_order??1000} onChange={e=>setDraft(v=>({...v,display_order:e.target.value}))}/></label>
        </>
       )}
      </>
     )}
     {field("نشط","is_active","boolean")}
     {field("عرض بالتطبيق","show_in_app","boolean")}
    </div>
    <div className="live-master-editor-actions">
     <button type="submit" disabled={saving}><Save size={15}/>{saving?"جارٍ الحفظ...":"حفظ"}</button>
     <button type="button" onClick={()=>setFormOpen(false)}>إلغاء</button>
    </div>
   </form>
  )}
  <div className="live-master-summary"><span><CheckCircle2 size={15}/> البيانات محفوظة في قاعدة المنشأة</span><span>عرض {rows.length.toLocaleString("ar-EG")} من {total.toLocaleString("ar-EG")}</span></div>
  <div className={kind==="geo"?"live-master-table-wrap zed-geo-master-wrap":"live-master-table-wrap"}><table><thead><tr className="column-filter-row">{columns.map(col=><th key={col.key}>{col.key==="number"||(kind==="geo"&&col.key==="active")?null:<input aria-label={"بحث "+col.label} placeholder={"بحث "+col.label} value={columnFilters[col.key]||""} onChange={e=>{setColumnFilters(v=>({...v,[col.key]:e.target.value}));setPage(0)}}/>}</th>)}{(canEdit||canDelete)&&<th>إجراءات</th>}</tr><tr>{kind==="brands"&&<th>الصورة</th>}{columns.map(col=><th key={col.key}>{col.label}</th>)}{(canEdit||canDelete)&&<th>إجراءات</th>}</tr></thead><tbody>{visibleRows.map(r=><tr key={r.id}>{kind==="brands"&&<td><div className="live-master-brand-cell">{brandLogoSrc(r)?<img src={brandLogoSrc(r)} alt={"صورة "+String(r.brand_name||"")}/>:<span><Award size={15}/></span>}</div></td>}{columns.map(col=><td key={col.key} className={col.key==="code"?"code-cell":""}>{col.key==="active"?<input className="zed-bool-check" type="checkbox" checked={r.is_active===true} disabled readOnly aria-label={r.is_active===true?"نشط":"لا"}/>:col.key==="admin"?<>{cellValue(r,col.key)||"—"}{childCount.get(r.id)?<small> · {childCount.get(r.id)} تابع بالصفحة الحالية</small>:""}</>:cellValue(r,col.key)||"—"}</td>)}{(canEdit||canDelete)&&<td><div className="live-master-row-actions">{canEdit&&<button onClick={()=>openEdit(r)} title="تعديل" aria-label={"تعديل "+cellValue(r,"name")}><Pencil size={14}/></button>}{kind==="brands"&&canEdit&&<><label className="live-master-brand-upload" title="رفع صورة البراند"><ImagePlus size={14}/><input type="file" accept="image/jpeg,image/png,image/webp,image/gif" disabled={brandImageBusy===r.id} onChange={e=>{void uploadBrandImage(r,e.target.files?.[0]);e.currentTarget.value="";}}/></label>{r.logo_data&&<button type="button" title="حذف الصورة" aria-label={"حذف صورة "+cellValue(r,"name")} disabled={brandImageBusy===r.id} onClick={()=>void deleteBrandImage(r)}><Trash2 size={14}/></button>}{brandImageBusy===r.id&&<small>...</small>}</>}{canDelete&&<button onClick={()=>void remove(r)} title="حذف" aria-label={"حذف "+cellValue(r,"name")}><Trash2 size={14}/></button>}</div></td>}</tr>)}{!loading&&!visibleRows.length&&<tr><td colSpan={columns.length+((canEdit||canDelete)?1:0)+(kind==="brands"?1:0)} className="live-master-empty">لا توجد سجلات مطابقة.</td></tr>}</tbody></table>{loading&&<div className="live-master-empty">جارٍ تحميل البيانات...</div>}</div>
  <div className="live-master-pagination">
   <button disabled={page===0} onClick={()=>setPage(0)}>الأولى</button><button disabled={page===0} onClick={()=>setPage(p=>Math.max(0,p-1))}>السابق</button>
   <form className="zed-geo-page-jump" onSubmit={e=>{e.preventDefault();jumpToPage();}}><span>صفحة</span><input type="number" min={1} max={pageCount} value={pageInput} onChange={e=>setPageInput(e.target.value)}/><span>من {pageCount}</span><button type="submit">انتقال</button></form>
   <button disabled={page>=pageCount-1} onClick={()=>setPage(p=>Math.min(pageCount-1,p+1))}>التالي <ChevronLeft size={14}/></button><button disabled={page>=pageCount-1} onClick={()=>setPage(pageCount-1)}>الأخيرة</button>
  </div>
  <style>{`.live-master-brand-cell{width:42px;height:42px;display:grid;place-items:center;border:1px solid #e6ddec;border-radius:8px;background:#faf8fc;overflow:hidden}.live-master-brand-cell img{width:100%;height:100%;object-fit:contain}.live-master-brand-cell span{color:#8c7b9c}.live-master-brand-upload{position:relative;width:30px;height:30px;display:inline-grid;place-items:center;border:1px solid #d9cde5;border-radius:7px;color:#3e007d;background:#fff;cursor:pointer;overflow:hidden}.live-master-brand-upload input,.live-master-brand-image-actions input{position:absolute;inset:0;width:100%;height:100%;opacity:0;cursor:pointer}.live-master-brand-image{grid-column:1/-1;display:grid;gap:9px;padding:12px;border:1px solid #e5ddec;border-radius:10px;background:#faf8fc}.live-master-brand-preview{min-height:112px;display:grid;place-items:center;border:1px dashed #cfc1dd;border-radius:9px;background:#fff;overflow:hidden}.live-master-brand-preview img{width:112px;height:112px;object-fit:contain}.live-master-brand-preview span{display:grid;justify-items:center;gap:5px;color:#80748c;font-size:12px}.live-master-brand-image-actions{display:flex;flex-wrap:wrap;gap:8px}.live-master-brand-image-actions label,.live-master-brand-image-actions button{position:relative;display:inline-flex;align-items:center;gap:6px;border:1px solid #d9cde5;border-radius:7px;padding:8px 10px;background:#fff;color:#3e007d;font:inherit;font-size:12px;font-weight:700;cursor:pointer}.live-master-brand-image-actions button{color:#a12c3b}`}</style>
  <p className="live-master-note">عمليات الإضافة والتعديل والحذف تستخدم صلاحيات المنشأة المطبقة في Supabase. يمنع النظام الحذف عند وجود سجلات مرتبطة وفق قيود قاعدة البيانات.</p>
 </section>;
}
