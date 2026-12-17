import {useEffect,useMemo,useState} from "react";
import {supabase} from "./supabase";
import {Award,Layers3,Search,RefreshCw,Plus,Pencil,Trash2,Users,CheckCircle2,X,Save,Eye,EyeOff} from "lucide-react";

type Row=Record<string,any>;
const value=(v:any)=>v==null?"":String(v);
const codeNumber=(v:any)=>Number(value(v).replace(/\\D/g,""))||0;

export default function BrandGroupsWorkspace(){
 const companyId=sessionStorage.getItem("zed-company-id")||"";
 const userId=sessionStorage.getItem("zed-user-id")||"";
 const role=(sessionStorage.getItem("zed-member-role")||"viewer").toLowerCase();
 const [groups,setGroups]=useState<Row[]>([]);
 const [brands,setBrands]=useState<Row[]>([]);
 const [activities,setActivities]=useState<Row[]>([]);
 const [permissions,setPermissions]=useState<Row[]>([]);
 const [loading,setLoading]=useState(true),[saving,setSaving]=useState(false);
 const [error,setError]=useState(""),[notice,setNotice]=useState("");
 const [query,setQuery]=useState(""),[activityFilter,setActivityFilter]=useState("all");
 const [editor,setEditor]=useState<Row|null>(null),[form,setForm]=useState<Row>({});
 const [pickerGroup,setPickerGroup]=useState<Row|null>(null),[pickerQuery,setPickerQuery]=useState("");
 const [selectedBrands,setSelectedBrands]=useState<string[]>([]);
 const [page,setPage]=useState(0);
 const permission=permissions.find(p=>p.menu_key==="إعدادات عامة::بيانات أساسية::مجموعات البراندات")||
  permissions.find(p=>p.menu_key==="إعدادات عامة::بيانات أساسية::*")||
  permissions.find(p=>p.menu_key==="إعدادات عامة::*::*")||
  permissions.find(p=>p.menu_key==="إدارة البرنامج::بيانات أساسية::*")||
  permissions.find(p=>p.menu_key==="إدارة البرنامج::*::*");
 const roleCanWrite=["owner","admin"].includes(role);
 const canRead=permission?.allow_access!==false;
 const canAdd=canRead&&(permission?permission.can_add===true:roleCanWrite);
 const canEdit=canRead&&(permission?(permission.can_edit===true||permission.can_save===true):roleCanWrite);
 const canDelete=canRead&&(permission?permission.can_delete===true:roleCanWrite);

 const load=async()=>{
  if(!supabase||!companyId){setError("لا توجد شركة نشطة أو اتصال بقاعدة البيانات.");setLoading(false);return;}
  setLoading(true);setError("");
  try{
   if(userId){
    const {data:p,error:pe}=await supabase.from("erp_user_permissions").select("menu_key,allow_access,can_add,can_edit,can_delete,can_save").eq("company_id",companyId).eq("user_id",userId);
    if(pe)throw pe;setPermissions(p||[]);
   }
   const [g,b,a]=await Promise.all([
    supabase.from("erp_brand_groups").select("id,company_id,group_code,group_name,group_name_en,activity_code,is_active,show_in_app,created_at,updated_at").eq("company_id",companyId).order("group_code"),
    supabase.from("erp_brands").select("id,brand_code,brand_name,brand_name_en,brand_group,brand_group_id,activity_code,is_active,show_in_app,is_system").eq("company_id",companyId).order("brand_code"),
    supabase.from("activity_types").select("code,name,is_active,sort_order").eq("is_active",true).order("sort_order")
   ]);
   if(g.error)throw g.error;if(b.error)throw b.error;
   setGroups(g.data||[]);setBrands(b.data||[]);setActivities(a.data||[]);
  }catch(e:any){setError("تعذر تحميل مجموعات البراندات وبياناتها: "+(e?.message||String(e)));}
  finally{setLoading(false);}
 };
 useEffect(()=>{void load();},[companyId,userId]);
 const orderedGroups=useMemo(()=>groups.slice().sort((a,b)=>codeNumber(a.group_code)-codeNumber(b.group_code)),[groups]);
 const filtered=useMemo(()=>orderedGroups.filter(g=>
  (activityFilter==="all"||value(g.activity_code)===activityFilter)&&
  (!query.trim()||[g.group_code,g.group_name,g.group_name_en,g.activity_code].some(v=>value(v).toLowerCase().includes(query.trim().toLowerCase())))
 ),[orderedGroups,activityFilter,query]);
 const pageSize=100,pageCount=Math.max(1,Math.ceil(filtered.length/pageSize));
 const pageRows=filtered.slice(page*pageSize,(page+1)*pageSize);
 const brandCount=(id:string)=>brands.filter(b=>value(b.brand_group_id)===id).length;
 const activityName=(code:string)=>activities.find(a=>value(a.code)===code)?.name||code;
 const startNew=()=>{setEditor({});setForm({group_name:"",group_name_en:"",activity_code:value(activities[0]?.code),is_active:true,show_in_app:true});setError("");};
 const startEdit=(g:Row)=>{setEditor(g);setForm({...g});setError("");};
 const save=async()=>{
  if(!supabase||!companyId||saving)return;
  if(!canRead|| (editor?.id?!canEdit:!canAdd)){setError("لا تملك صلاحية تنفيذ هذه العملية.");return;}
  if(!value(form.group_name).trim()||!value(form.activity_code).trim()){setError("اسم المجموعة والنشاط مطلوبان.");return;}
  if(editor?.id&&brands.some(b=>value(b.brand_group_id)===value(editor.id)&&value(b.activity_code)!==value(form.activity_code))){setError("لا يمكن تغيير نشاط المجموعة قبل نقل البراندات التابعة إلى مجموعات متوافقة مع نشاطها.");return;}
  setSaving(true);setError("");setNotice("");
  try{
   const payload={group_name:value(form.group_name).trim(),group_name_en:value(form.group_name_en).trim()||null,activity_code:value(form.activity_code),is_active:form.is_active!==false,show_in_app:form.show_in_app===true};
   const result=editor?.id
    ?await supabase.from("erp_brand_groups").update(payload).eq("id",editor.id).eq("company_id",companyId).select("id").single()
    :await supabase.from("erp_brand_groups").insert({...payload,company_id:companyId}).select("id,group_code").single();
   if(result.error)throw result.error;
   setEditor(null);setNotice(editor?.id?"تم تحديث بيانات المجموعة.":"تم إنشاء المجموعة بالكود "+value((result.data as any)?.group_code)+".");await load();
  }catch(e:any){setError("تعذر حفظ المجموعة: "+(e?.message||String(e)));}
  finally{setSaving(false);}
 };
 const toggle=async(g:Row,key:"is_active"|"show_in_app")=>{
  if(!supabase||saving||!canEdit||value(g.group_code)==="Brg01")return;
  setSaving(true);setError("");try{
   const next=g[key]!==true;const {error:e}=await supabase.from("erp_brand_groups").update({[key]:next}).eq("id",g.id).eq("company_id",companyId);
   if(e)throw e;setGroups(old=>old.map(x=>x.id===g.id?{...x,[key]:next}:x));
  }catch(e:any){setError("تعذر تحديث حالة المجموعة: "+(e?.message||String(e)));}
  finally{setSaving(false);}
 };
 const remove=async(g:Row)=>{
  if(!supabase||saving||!canDelete)return;
  if(value(g.group_code)==="Brg01"){setError("مجموعة «بدون مجموعة» أساسية ومحمية من الحذف.");return;}
  const count=brandCount(value(g.id));
  if(!window.confirm("حذف مجموعة «"+value(g.group_name)+"»؟ عدد البراندات المرتبطة: "+count+". ستُنقل هذه البراندات إلى «بدون مجموعة» مع الاحتفاظ بأكوادها وبياناتها."))return;
  setSaving(true);setError("");
  try{
   const {error:e}=await supabase.from("erp_brand_groups").delete().eq("id",g.id).eq("company_id",companyId);
   if(e)throw e;
   const {error:be}=await supabase.from("erp_brands").update({brand_group_id:null,brand_group:null}).eq("company_id",companyId).eq("brand_group_id",g.id);
   if(be)throw be;
   setNotice("تم حذف المجموعة ونقل برانداتها إلى بدون مجموعة.");await load();
  }catch(e:any){setError("تعذر حذف المجموعة أو تحديث ارتباطاتها: "+(e?.message||String(e)));}
  finally{setSaving(false);}
 };
 const openPicker=(g:Row)=>{setPickerGroup(g);setPickerQuery("");setSelectedBrands([]);};
 const pickerRows=useMemo(()=>{
  if(!pickerGroup)return [];
  const term=pickerQuery.trim().toLowerCase();
  return brands.filter(b=>b.is_system!==true&&value(b.activity_code)===value(pickerGroup.activity_code)&&
   value(b.brand_group_id)!==value(pickerGroup.id)&&
   (!term||[b.brand_code,b.brand_name,b.brand_name_en].some(v=>value(v).toLowerCase().includes(term))));
 },[brands,pickerGroup,pickerQuery]);
 const assignSelected=async()=>{
  if(!supabase||!pickerGroup||!selectedBrands.length||saving||!canEdit)return;
  setSaving(true);setError("");
  try{
   for(const id of selectedBrands){
    const b=brands.find(x=>value(x.id)===id);if(!b)continue;
    const {error:e}=await supabase.from("erp_brands").update({brand_group_id:pickerGroup.id,brand_group:pickerGroup.group_name}).eq("id",id).eq("company_id",companyId);
    if(e)throw e;
   }
   setPickerGroup(null);setNotice("تم ربط "+selectedBrands.length+" براند بالمجموعة المحددة.");await load();
  }catch(e:any){setError("تعذر ربط بعض البراندات: "+(e?.message||String(e)));await load();}
  finally{setSaving(false);}
 };
 const unassign=async(b:Row)=>{
  if(!supabase||saving||!canEdit||!pickerGroup)return;
  setSaving(true);setError("");
  try{
   const {error:e}=await supabase.from("erp_brands").update({brand_group_id:null,brand_group:null}).eq("id",b.id).eq("company_id",companyId);
   if(e)throw e;await load();
  }catch(e:any){setError("تعذر إزالة البراند من المجموعة: "+(e?.message||String(e)));}
  finally{setSaving(false);}
 };
 const assigned=pickerGroup?brands.filter(b=>value(b.brand_group_id)===value(pickerGroup.id)).sort((a,b)=>codeNumber(a.brand_code)-codeNumber(b.brand_code)):[];
 return <section className="brand-groups-workspace" dir="rtl">
  <style>{`.brand-groups-workspace{display:flex;flex-direction:column;gap:12px;min-height:0;color:#241735}.bgw-head{display:flex;align-items:center;gap:12px;padding:14px;border:1px solid #e7ddf1;border-radius:12px;background:#faf8fc}.bgw-icon{width:42px;height:42px;display:grid;place-items:center;border-radius:11px;background:#3E007D;color:#fff}.bgw-head h2{margin:0;color:#3E007D;font-size:21px}.bgw-head p{margin:3px 0 0;color:#70657b;font-size:13px}.bgw-count{margin-inline-start:auto;font-weight:800;color:#3E007D;white-space:nowrap}.bgw-tools{display:flex;flex-wrap:wrap;align-items:center;gap:8px}.bgw-tools label{display:flex;align-items:center;gap:7px;flex:1;min-width:220px;border:1px solid #d9cde5;border-radius:8px;padding:7px 10px}.bgw-tools input,.bgw-tools select,.bgw-editor input,.bgw-editor select,.bgw-picker input{font:inherit}.bgw-tools label input{border:0;outline:0;flex:1;min-width:0}.bgw-tools select,.bgw-editor input,.bgw-editor select,.bgw-picker input,.bgw-picker-search input{border:1px solid #d9cde5;border-radius:7px;padding:8px;background:#fff}.bgw-btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;border:1px solid #d9cde5;border-radius:7px;padding:8px 11px;background:#fff;color:#3E007D;font:inherit;font-weight:700;cursor:pointer}.bgw-primary{background:#3E007D;color:#fff;border-color:#3E007D}.bgw-btn:disabled{opacity:.5;cursor:not-allowed}.bgw-message{padding:9px 12px;border-radius:8px;background:#fff6e7;color:#694400}.bgw-error{padding:9px 12px;border-radius:8px;background:#fff0f0;color:#9a2020}.bgw-table-wrap{overflow:auto;border:1px solid #e5ddec;border-radius:10px;max-height:calc(100vh - 350px)}.bgw-table{width:100%;border-collapse:separate;border-spacing:0;min-width:980px}.bgw-table th{position:sticky;top:0;z-index:1;background:#3E007D;color:#fff;text-align:right;padding:9px 10px;font-size:13px;white-space:nowrap}.bgw-table td{padding:8px 10px;border-bottom:1px solid #eee8f3;font-size:13px;vertical-align:middle}.bgw-table tbody tr:nth-child(even){background:#faf8fc}.bgw-code{font-weight:900;color:#3E007D;direction:ltr;text-align:right}.bgw-actions{display:flex;gap:5px;align-items:center}.bgw-check{width:17px;height:17px;accent-color:#3E007D}.bgw-pager{display:flex;justify-content:center;align-items:center;gap:8px}.bgw-editor,.bgw-picker{position:fixed;inset:0;background:#180c2570;z-index:1000;display:grid;place-items:center;padding:16px}.bgw-dialog{background:#fff;border-radius:13px;width:min(620px,96vw);max-height:90vh;overflow:auto;padding:18px;box-shadow:0 18px 60px #180c2533}.bgw-dialog h3{margin:0 0 14px;color:#3E007D}.bgw-fields{display:grid;grid-template-columns:1fr 1fr;gap:12px}.bgw-fields label{display:grid;gap:5px;font-size:13px;font-weight:700}.bgw-fields input,.bgw-fields select{width:100%;box-sizing:border-box}.bgw-dialog-actions{display:flex;justify-content:flex-start;gap:8px;margin-top:16px}.bgw-picker-search{display:flex;align-items:center;gap:7px;border:1px solid #d9cde5;border-radius:8px;padding:7px 10px}.bgw-picker-search input{border:0;outline:0;flex:1;min-width:0}.bgw-picker-list{max-height:38vh;overflow:auto;border:1px solid #eee;border-radius:8px;margin-top:10px}.bgw-picker-row{display:grid;grid-template-columns:34px 110px 1fr 90px;gap:8px;align-items:center;padding:8px;border-bottom:1px solid #eee}.bgw-picker-row:last-child{border-bottom:0}.bgw-muted{color:#766b80;font-size:12px}@media(max-width:700px){.bgw-fields{grid-template-columns:1fr}.bgw-head{align-items:flex-start}.bgw-count{font-size:12px}}`}</style>
  <header className="bgw-head"><span className="bgw-icon"><Layers3 size={22}/></span><div><small>زد · بيانات المنشأة الفعلية</small><h2>مجموعات البراندات</h2><p>إدارة المجموعات حسب النشاط، والربط المباشر بالبراندات مع حفظ الأكواد والارتباطات.</p></div><b className="bgw-count">{groups.length.toLocaleString("ar-EG")} مجموعة · {brands.length.toLocaleString("ar-EG")} براند</b></header>
  <div className="bgw-tools"><label><Search size={16}/><input value={query} onChange={e=>{setQuery(e.target.value);setPage(0)}} placeholder="بحث بكود المجموعة أو الاسم أو النشاط"/></label><select value={activityFilter} onChange={e=>{setActivityFilter(e.target.value);setPage(0)}}><option value="all">كل الأنشطة</option>{activities.map(a=><option key={a.code} value={a.code}>{a.name}</option>)}</select><button className="bgw-btn" onClick={()=>void load()}><RefreshCw size={15}/> تحديث</button><button className="bgw-btn bgw-primary" onClick={startNew} disabled={!canAdd}><Plus size={15}/> إضافة مجموعة</button></div>
  {notice&&<div className="bgw-message" role="status"><CheckCircle2 size={15}/> {notice}</div>}{error&&<div className="bgw-error" role="alert">{error}</div>}
  <div className="bgw-table-wrap"><table className="bgw-table"><thead><tr><th>م</th><th>كود مجموعة البراند</th><th>اسم المجموعة عربي</th><th>اسم المجموعة إنجليزي</th><th>النشاط</th><th>عدد البراندات</th><th>نشط أو لا</th><th>يظهر في التطبيق</th><th>الإجراءات</th></tr></thead><tbody>
   {pageRows.map((g,i)=><tr key={g.id}><td>{page*pageSize+i+1}</td><td className="bgw-code">{value(g.group_code)}</td><td><button className="bgw-btn" onClick={()=>startEdit(g)} disabled={!canEdit}>{value(g.group_name)||"—"}</button></td><td>{value(g.group_name_en)||"—"}</td><td>{activityName(value(g.activity_code))}</td><td>{brandCount(value(g.id))}</td><td><input className="bgw-check" aria-label="نشط أو لا" type="checkbox" checked={g.is_active===true} disabled={!canEdit||saving||value(g.group_code)==="Brg01"} onChange={()=>void toggle(g,"is_active")}/></td><td><input className="bgw-check" aria-label="يظهر في التطبيق" type="checkbox" checked={g.show_in_app===true} disabled={!canEdit||saving||value(g.group_code)==="Brg01"} onChange={()=>void toggle(g,"show_in_app")}/></td><td><div className="bgw-actions"><button className="bgw-btn" title="إدارة البراندات التابعة" onClick={()=>openPicker(g)}><Users size={14}/> البراندات</button><button className="bgw-btn" title="تعديل" onClick={()=>startEdit(g)} disabled={!canEdit}><Pencil size={14}/></button><button className="bgw-btn" title="حذف المجموعة" onClick={()=>void remove(g)} disabled={!canDelete||saving||value(g.group_code)==="Brg01"}><Trash2 size={14}/></button></div></td></tr>)}
   {!loading&&!pageRows.length&&<tr><td colSpan={9} style={{textAlign:"center",padding:25}}>لا توجد مجموعات مطابقة.</td></tr>}
  </tbody></table>{loading&&<p style={{padding:20,textAlign:"center"}}>جارٍ تحميل البيانات...</p>}</div>
  <div className="bgw-pager"><button className="bgw-btn" disabled={page===0} onClick={()=>setPage(0)}>الأولى</button><button className="bgw-btn" disabled={page===0} onClick={()=>setPage(p=>p-1)}>السابق</button><span>صفحة {page+1} من {pageCount}</span><button className="bgw-btn" disabled={page>=pageCount-1} onClick={()=>setPage(p=>p+1)}>التالي</button><button className="bgw-btn" disabled={page>=pageCount-1} onClick={()=>setPage(pageCount-1)}>الأخيرة</button></div>
  {editor&&<div className="bgw-editor" role="presentation" onMouseDown={e=>{if(e.target===e.currentTarget)setEditor(null)}}><section className="bgw-dialog" role="dialog" aria-modal="true" dir="rtl"><h3>{editor.id?"تعديل مجموعة البراندات":"إضافة مجموعة براندات"}</h3><div className="bgw-fields"><label>كود المجموعة (تلقائي)<input value={value(editor.group_code)||"يُنشأ تلقائيًا عند الحفظ"} readOnly disabled/></label><label>اسم المجموعة عربي *<input value={value(form.group_name)} onChange={e=>setForm(v=>({...v,group_name:e.target.value}))}/></label><label>اسم المجموعة إنجليزي<input dir="ltr" value={value(form.group_name_en)} onChange={e=>setForm(v=>({...v,group_name_en:e.target.value}))}/></label><label>النشاط *<select value={value(form.activity_code)} onChange={e=>setForm(v=>({...v,activity_code:e.target.value}))}>{activities.map(a=><option key={a.code} value={a.code}>{a.code} · {a.name}</option>)}</select></label><label>نشط أو لا<input type="checkbox" checked={form.is_active!==false} onChange={e=>setForm(v=>({...v,is_active:e.target.checked}))}/></label><label>يظهر في التطبيق<input type="checkbox" checked={form.show_in_app===true} onChange={e=>setForm(v=>({...v,show_in_app:e.target.checked}))}/></label></div><div className="bgw-dialog-actions"><button className="bgw-btn bgw-primary" onClick={()=>void save()} disabled={saving}><Save size={15}/> حفظ البيانات</button><button className="bgw-btn" onClick={()=>setEditor(null)}><X size={15}/> إلغاء</button></div></section></div>}
  {pickerGroup&&<div className="bgw-picker" role="presentation" onMouseDown={e=>{if(e.target===e.currentTarget)setPickerGroup(null)}}><section className="bgw-dialog" role="dialog" aria-modal="true" dir="rtl"><h3>إدارة براندات مجموعة «{value(pickerGroup.group_name)}»</h3><p className="bgw-muted">يمكن ربط براندات من نفس النشاط فقط. البراندات المحمية لا تظهر ضمن الاختيارات.</p><label className="bgw-picker-search"><Search size={15}/><input value={pickerQuery} onChange={e=>setPickerQuery(e.target.value)} placeholder="بحث بالكود أو اسم البراند"/></label><div className="bgw-picker-list">{pickerRows.map(b=><label className="bgw-picker-row" key={b.id}><input type="checkbox" className="bgw-check" checked={selectedBrands.includes(value(b.id))} onChange={e=>setSelectedBrands(old=>e.target.checked?[...old,value(b.id)]:old.filter(id=>id!==value(b.id)))}/><b className="bgw-code">{value(b.brand_code)}</b><span>{value(b.brand_name)}</span><small>{activityName(value(b.activity_code))}</small></label>)}{!pickerRows.length&&<p style={{padding:15}}>لا توجد براندات أخرى متاحة من نفس النشاط.</p>}</div><h4>البراندات المرتبطة حاليًا ({assigned.length})</h4><div className="bgw-picker-list">{assigned.map(b=><div className="bgw-picker-row" key={b.id}><span/><b className="bgw-code">{value(b.brand_code)}</b><span>{value(b.brand_name)}</span><button className="bgw-btn" onClick={()=>void unassign(b)} disabled={!canEdit||saving}>إزالة</button></div>)}{!assigned.length&&<p style={{padding:15}}>لا توجد براندات مرتبطة بهذه المجموعة.</p>}</div><div className="bgw-dialog-actions"><button className="bgw-btn bgw-primary" onClick={()=>void assignSelected()} disabled={!selectedBrands.length||saving||!canEdit}><Users size={15}/> ربط المحدد ({selectedBrands.length})</button><button className="bgw-btn" onClick={()=>setPickerGroup(null)}>إغلاق</button></div></section></div>}
 </section>;
}
