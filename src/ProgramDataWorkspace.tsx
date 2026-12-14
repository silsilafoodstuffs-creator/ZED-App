import {useCallback,useEffect,useMemo,useState} from "react";
import {Building2,Globe,ImagePlus,Palette,RefreshCw,Settings2,ShieldCheck,Upload} from "lucide-react";
import {supabase} from "./supabase";
import EditDrawer from "./EditDrawer";

type ProgramSettings={
 id?:string;company_id:string;program_name:string;language_code:string;logo_base64:string|null;logo_mime_type:string|null;
 identity_primary_color:string;identity_secondary_color:string;identity_accent_color:string;identity_background_color:string;
 updated_at?:string;updated_by?:string|null;
};
const defaults:Omit<ProgramSettings,"company_id">={
 program_name:"زد",language_code:"ar",logo_base64:null,logo_mime_type:null,
 identity_primary_color:"#3E007D",identity_secondary_color:"#FFA015",identity_accent_color:"#FF27C3",identity_background_color:"#FFFFFF"
};
const fieldLabels:Record<string,string>={program_name:"اسم البرنامج",language_code:"لغة البرنامج",identity_primary_color:"اللون الأساسي",identity_secondary_color:"اللون الثانوي",identity_accent_color:"لون التمييز",identity_background_color:"لون الخلفية"};
export default function ProgramDataWorkspace(){
 const companyId=sessionStorage.getItem("zed-company-id")||"";
 const userId=sessionStorage.getItem("zed-user-id")||"";
 const role=(sessionStorage.getItem("zed-member-role")||"").toLowerCase();
 const canEdit=["owner","admin","مالك","ادمن","مدير النظام"].includes(role);
 const [saved,setSaved]=useState<ProgramSettings|null>(null),[draft,setDraft]=useState<ProgramSettings|null>(null);
 const [loading,setLoading]=useState(true),[saving,setSaving]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState("");
 const [drawerOpen,setDrawerOpen]=useState(false);
 const dirty=useMemo(()=>!!saved&&!!draft&&JSON.stringify(saved)!==JSON.stringify(draft),[saved,draft]);
 const load=useCallback(async()=>{
  if(!supabase||!companyId){setError("سجّل الدخول إلى مساحة عمل الشركة لعرض بيانات البرنامج المحفوظة.");setLoading(false);return;}
  setLoading(true);setError("");setNotice("");
  try{
   const {data,error}=await supabase.from("erp_program_settings").select("id,company_id,program_name,language_code,logo_base64,logo_mime_type,identity_primary_color,identity_secondary_color,identity_accent_color,identity_background_color,updated_at,updated_by").eq("company_id",companyId).maybeSingle();
   if(error)throw error;
   const next:ProgramSettings={...defaults,...(data||{}),company_id:companyId};
   setSaved(next);setDraft({...next});setDrawerOpen(false);
  }catch(e:any){setError("تعذر تحميل بيانات البرنامج: "+(e?.message||String(e)));}
  finally{setLoading(false);}
 },[companyId]);
 useEffect(()=>{void load();},[load]);
 const update=(key:keyof ProgramSettings,value:string|null)=>setDraft(current=>current?({...current,[key]:value}):current);
 const chooseLogo=(file?:File)=>{
  if(!file||!draft)return;
  if(!file.type.startsWith("image/")){setError("اختر ملف صورة صالحًا للشعار.");return;}
  if(file.size>2*1024*1024){setError("حجم الشعار يجب ألا يتجاوز 2 ميجابايت.");return;}
  const reader=new FileReader();
  reader.onload=()=>{const result=String(reader.result||"");const parts=result.split(",");setDraft(current=>current?({...current,logo_base64:parts[1]||null,logo_mime_type:file.type}):current);setError("");};
  reader.onerror=()=>setError("تعذر قراءة ملف الشعار.");
  reader.readAsDataURL(file);
 };
 const save=async():Promise<boolean>=>{
  if(!supabase||!draft||!companyId)return false;
  if(!canEdit){setError("صلاحية تعديل بيانات البرنامج متاحة لمالك المنشأة أو مدير النظام فقط.");return false;}
  if(!draft.program_name.trim()){setError("اسم البرنامج مطلوب.");return false;}
  for(const key of ["identity_primary_color","identity_secondary_color","identity_accent_color","identity_background_color"] as const){if(!/^#[0-9a-fA-F]{6}$/.test(draft[key])){setError("قيمة اللون "+fieldLabels[key]+" غير صحيحة. استخدم HEX مثل #3E007D.");return false;}}
  setSaving(true);setError("");setNotice("");
  try{
   const payload={...draft,company_id:companyId,program_name:draft.program_name.trim(),updated_at:new Date().toISOString(),updated_by:userId||null};
   const {data,error}=await supabase.from("erp_program_settings").upsert(payload,{onConflict:"company_id"}).select("id,company_id,program_name,language_code,logo_base64,logo_mime_type,identity_primary_color,identity_secondary_color,identity_accent_color,identity_background_color,updated_at,updated_by").single();
   if(error)throw error;
   if(!data)throw new Error("لم يؤكد النظام حفظ بيانات البرنامج.");
   const next:ProgramSettings={...defaults,...data};
   setSaved(next);setDraft({...next});setNotice("تم حفظ بيانات البرنامج في قاعدة بيانات المنشأة بنجاح.");
   return true;
  }catch(e:any){setError("فشل حفظ بيانات البرنامج: "+(e?.message||String(e)));return false;}
  finally{setSaving(false);}
 };
 const discard=()=>{if(saved)setDraft({...saved});setError("");setNotice("");};
 return <section className="program-data-workspace" dir="rtl">
  <header className="program-data-head"><span><Settings2 size={23}/></span><div><small>إعدادات المنشأة</small><h2>بيانات البرنامج</h2><p>اسم البرنامج واللغة والشعار وألوان الهوية البصرية المحفوظة للشركة.</p></div><button type="button" onClick={()=>void load()} disabled={loading}><RefreshCw size={15}/> تحديث</button></header>
  {loading&&<div className="workspace-loading" role="status">جارٍ تحميل بيانات البرنامج...</div>}
  {!loading&&error&&!saved&&<div className="live-business-error" role="alert">{error}</div>}
  {saved&&draft&&<div className="program-data-grid-card">
   <div className="program-data-grid-heading"><div><b>سجل بيانات البرنامج</b><small>بيانات الهوية والإعدادات المسجلة للمنشأة الحالية</small></div><span>{saved.updated_at?"آخر تحديث: "+new Date(saved.updated_at).toLocaleString("ar-EG"):"لم يسجل تحديث سابق"}</span></div>
   <div className="program-data-grid-wrap"><table className="program-data-grid">
    <thead><tr><th>م</th><th>اسم البرنامج</th><th>اللغة</th><th>الشعار</th><th>اللون الأساسي</th><th>اللون الثانوي</th><th>لون التمييز</th><th>لون الخلفية</th><th>آخر تحديث</th><th>الإجراءات</th></tr></thead>
    <tbody><tr>
     <td>1</td><td><strong>{saved.program_name||"زد"}</strong></td><td>{saved.language_code==="ar"?"العربية":saved.language_code==="en"?"English":saved.language_code||"—"}</td>
     <td><span className="program-data-grid-logo">{saved.logo_base64?<img src={"data:"+(saved.logo_mime_type||"image/png")+";base64,"+saved.logo_base64} alt="شعار البرنامج"/>:<Building2 size={20}/>}</span></td>
     {(["identity_primary_color","identity_secondary_color","identity_accent_color","identity_background_color"] as const).map(key=><td key={key}><span className="program-data-grid-color"><i style={{backgroundColor:saved[key]}}/>{saved[key]}</span></td>)}
     <td>{saved.updated_at?new Date(saved.updated_at).toLocaleDateString("ar-EG"):"—"}</td>
     <td><button type="button" className="program-data-row-edit" onClick={()=>{setDraft({...saved});setDrawerOpen(true);}}><Settings2 size={14}/> تعديل</button></td>
    </tr></tbody>
   </table></div>
  </div>}
  {notice&&<div className="settings-feedback"><ShieldCheck size={15}/>{notice}</div>}
  {drawerOpen&&draft&&<EditDrawer title="بيانات البرنامج" initialMode="view" dirty={dirty} saving={saving} error={error} canEdit={canEdit} onSave={save} onDiscard={discard} onClose={()=>setDrawerOpen(false)}>
   <div className="pp-editor program-data-editor">
    <div className="pp-editor-section"><b><Settings2 size={16}/> البيانات الأساسية</b><label><span>اسم البرنامج *</span><input value={draft.program_name} onChange={e=>update("program_name",e.target.value)}/></label><label><span>لغة البرنامج</span><select value={draft.language_code||"ar"} onChange={e=>update("language_code",e.target.value)}><option value="ar">العربية</option><option value="en">English</option></select></label></div>
    <div className="pp-editor-section"><b><Palette size={16}/> الهوية البصرية</b>{(["identity_primary_color","identity_secondary_color","identity_accent_color","identity_background_color"] as const).map(key=><label className="program-color-field" key={key}><span>{fieldLabels[key]}</span><div><input aria-label={fieldLabels[key]} type="color" value={draft[key]} onChange={e=>update(key,e.target.value)}/><input value={draft[key]} onChange={e=>update(key,e.target.value)} placeholder="#3E007D"/></div></label>)}</div>
    <div className="pp-editor-section"><b><ImagePlus size={16}/> شعار البرنامج</b><label className="program-logo-upload"><span>ملف الشعار (PNG أو JPG)</span><input type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" onChange={e=>chooseLogo(e.target.files?.[0])}/><small><Upload size={14}/> اختر صورة حتى 2 ميجابايت</small></label>{draft.logo_base64&&<div className="program-logo-preview"><img src={"data:"+(draft.logo_mime_type||"image/png")+";base64,"+draft.logo_base64} alt="معاينة شعار البرنامج"/></div>}</div>
    <div className="program-data-hint"><Globe size={15}/> أي تعديل هنا يخص هوية البرنامج وإعداداته الافتراضية للشركة الحالية فقط.</div>
   </div>
  </EditDrawer>}
  <style>{`.program-data-grid-card{background:#fff;border:1px solid #e8e0ef;border-radius:13px;overflow:hidden;box-shadow:0 5px 18px #24173508}.program-data-grid-heading{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:14px 16px;background:#3E007D;color:#fff}.program-data-grid-heading>div{display:grid;gap:3px}.program-data-grid-heading b{font-size:14px}.program-data-grid-heading small,.program-data-grid-heading>span{font-size:10px;color:#eadcf7}.program-data-grid-wrap{width:100%;overflow-x:auto}.program-data-grid{width:100%;min-width:1050px;border-collapse:separate;border-spacing:0;text-align:center;font-size:12px}.program-data-grid th{position:sticky;top:0;padding:11px 9px;background:#3E007D;color:#fff;white-space:nowrap;border-left:1px solid #ffffff20}.program-data-grid td{padding:10px 9px;border-bottom:1px solid #eee8f3;white-space:nowrap;color:#443451;background:#fff}.program-data-grid tbody tr:hover td{background:#faf7fc}.program-data-grid td strong{color:#3E007D}.program-data-grid-logo{display:inline-grid;width:36px;height:36px;place-items:center;border:1px solid #eee6f4;border-radius:8px;color:#3E007D;overflow:hidden}.program-data-grid-logo img{width:100%;height:100%;object-fit:contain}.program-data-grid-color{display:inline-flex;align-items:center;gap:6px;direction:ltr;font-size:10px}.program-data-grid-color i{width:16px;height:16px;border:1px solid #0002;border-radius:4px}.program-data-row-edit{display:inline-flex;align-items:center;justify-content:center;gap:6px;min-height:31px;padding:0 10px;border:1px solid #e4d7ef;border-radius:7px;background:#f7f1fc;color:#3E007D;font:inherit;font-size:11px;font-weight:700;white-space:nowrap}.program-data-row-edit:hover{background:#eee2fa}`}</style>
 </section>;
}
