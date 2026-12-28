import {useEffect,useState} from "react";
import {Database,Download,RefreshCw,ShieldCheck,Upload} from "lucide-react";
import {supabase} from "./supabase";
import {createBackup,simulateRestore,verifyBackup,type Backup,type Plan,type Report} from "./backup/engine";
import {supabaseSource} from "./backup/supabaseSource";
import {restoreData,restoreFiles,type RestoreResult} from "./backup/restore";

type Saved={id:string;backup_id:string;record_count:number;created_at:string;summary:{bytes?:number;files?:number;complete?:boolean;stored?:boolean}|null};
const STORE_LIMIT=5_000_000;
const size=(n?:number)=>n==null?"—":n<1048576?Math.ceil(n/1024)+" KB":(n/1048576).toFixed(1)+" MB";
const download=(name:string,data:unknown)=>{const url=URL.createObjectURL(new Blob([JSON.stringify(data)],{type:"application/json"}));const a=document.createElement("a");a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);};

export default function BackupWorkspace(){
 const company=sessionStorage.getItem("zed-company-id")||"";
 const [rows,setRows]=useState<Saved[]>([]),[busy,setBusy]=useState(""),[error,setError]=useState(""),[message,setMessage]=useState("");
 const [backup,setBackup]=useState<Backup|null>(null),[report,setReport]=useState<Report|null>(null),[plan,setPlan]=useState<Plan[]|null>(null);
 const [preview,setPreview]=useState<RestoreResult|null>(null),[confirmText,setConfirmText]=useState(""),[outcome,setOutcome]=useState<string[]>([]);

 const load=async()=>{
  if(!supabase||!company){setError("جلسة الشركة غير متاحة.");return;}
  const {data,error}=await supabase.from("erp_data_backups").select("id,backup_id,record_count,created_at,summary:payload->summary").eq("company_id",company).order("created_at",{ascending:false}).limit(50);
  if(error)setError("تعذر تحميل البيانات.");else setRows((data||[]) as unknown as Saved[]);
 };
 useEffect(()=>{void load();},[company]);

 const run=async(label:string,task:()=>Promise<void>)=>{
  setBusy(label);setError("");setMessage("");
  try{await task();}catch(e){setError(e instanceof Error?e.message:String(e));}
  setBusy("");
 };
 const inspect=async(data:unknown)=>{const result=await verifyBackup(data,company);setReport(result);setPlan(null);setPreview(null);setConfirmText("");setOutcome([]);setBackup(result.valid?data as Backup:null);return result;};

 const create=()=>run("جارٍ إنشاء النسخة...",async()=>{
  if(!supabase||!company)throw new Error("جلسة الشركة غير متاحة.");
  if(!["owner","admin"].includes(sessionStorage.getItem("zed-member-role")||""))throw new Error("إنشاء النسخ متاح لمالك المنشأة أو مدير النظام فقط.");
  const made=await createBackup(supabaseSource(supabase),company,setBusy);
  const result=await inspect(made);
  const name="ZED-"+made.created_at.replace(/[-:.TZ]/g,"").slice(0,14);
  download(name+".json",made);
  const bytes=new TextEncoder().encode(JSON.stringify(made)).length,stored=bytes<=STORE_LIMIT;
  const summary={bytes,files:result.files,complete:result.complete,stored};
  const {error}=await supabase.from("erp_data_backups").insert({company_id:company,backup_id:name,backup_type:"manual",selected_pages:Object.keys(made.tables),record_count:result.records,payload:stored?{...made,summary}:{summary}});
  if(error)throw new Error("تم تنزيل الملف لكن تعذر تسجيله: "+error.message);
  await load();
  setMessage(stored?"تم إنشاء النسخة وتنزيلها وحفظها.":"تم تنزيل النسخة. حجمها كبير فسُجلت بياناتها فقط؛ احتفظ بالملف.");
 });

 const fetchSaved=async(row:Saved)=>{
  const {data,error}=await supabase!.from("erp_data_backups").select("payload").eq("id",row.id).eq("company_id",company).single();
  if(error)throw new Error("تعذر قراءة النسخة: "+error.message);
  const {summary:_summary,...payload}=data.payload as Record<string,unknown>;
  return payload;
 };
 const open=(file?:File)=>{if(file)void run("جارٍ فحص الملف...",async()=>{let data:unknown;try{data=JSON.parse(await file.text());}catch{setBackup(null);setReport(null);throw new Error("الملف تالف أو ليس JSON.");}await inspect(data);});};
 const simulate=()=>run("جارٍ محاكاة الاستعادة...",async()=>{setPlan(await simulateRestore(supabaseSource(supabase!),backup!,company));});

 const isOwner=(sessionStorage.getItem("zed-member-role")||"").toLowerCase()==="owner";
 const total=(r:RestoreResult)=>Object.values(r.inserted).reduce((a,b)=>a+b,0);
 const check=()=>run("جارٍ فحص الاستعادة على الخادم...",async()=>{setPreview(null);setOutcome([]);setPreview(await restoreData(supabase!,backup!,company,false));});
 const restore=()=>run("جارٍ الاستعادة...",async()=>{
  const data=await restoreData(supabase!,backup!,company,true);
  setPreview(null);setConfirmText("");
  const files=await restoreFiles(supabase!,backup!,company);
  setOutcome([`سجلات أضيفت: ${total(data)}`,...Object.entries(data.inserted).map(([t,n])=>`${t}: ${n}`),`سجلات موجودة لم تتغير: ${data.existing}`,...data.skipped_tables.map(t=>`لم يُستعد: ${t}`),`ملفات رُفعت: ${files.uploaded}، موجودة: ${files.existing}`,...files.failed.map(x=>`تعذر رفع ${x}`)]);
  setMessage(files.failed.length?"اكتملت استعادة السجلات، وتعذر رفع بعض الملفات.":"اكتملت الاستعادة.");
 });

 return <section className="workspace-card">
  <header className="workspace-heading"><div><Database/><div><h2>النسخ الاحتياطي</h2><p>نسخ بيانات الشركة وملفاتها، والتحقق منها ومعاينتها</p></div></div><div style={{display:"flex",gap:7,flexWrap:"wrap"}}>
   <button className="operation-add" type="button" disabled={!!busy} onClick={()=>void create()}><Database size={15}/> إنشاء نسخة</button>
   <label className="operation-add"><Upload size={15}/> فحص ملف<input type="file" accept="application/json,.json" style={{width:1,height:1,opacity:0}} disabled={!!busy} onChange={e=>{open(e.target.files?.[0]);e.target.value="";}}/></label>
   <button className="operation-add" type="button" disabled={!!busy} onClick={()=>void load()}><RefreshCw size={15}/> تحديث</button></div></header>
  {busy&&<div className="operation-feedback" role="status">{busy}</div>}{error&&<div className="operation-feedback warning" role="alert">{error}</div>}{message&&<div className="operation-feedback" role="status">{message}</div>}
  <div className="operation-feedback warning">الاستعادة لمالك المنشأة فقط: تضيف السجلات الناقصة ولا تحذف أو تستبدل. لا تستعيد المستخدمين والصلاحيات ومساحات الأنشطة. نفّذها وقت توقف العمل. هذه نسخة على مستوى التطبيق وليست نسخة كاملة لقاعدة البيانات.</div>
  {report&&<div style={{margin:"10px 0"}}>
   <h3><ShieldCheck size={16}/> {!report.valid?"النسخة غير صالحة":report.complete?"النسخة سليمة":"النسخة سليمة لكنها غير مكتملة"}</h3>
   <p>السجلات: {report.records} — الملفات: {report.files}</p>
   {[...report.errors,...report.warnings].length>0&&<ul>{[...report.errors,...report.warnings].map(x=><li key={x}>{x}</li>)}</ul>}
   {backup&&<><details><summary>غير مشمول في النسخة</summary><ul>{backup.excluded.map(x=><li key={x}>{x}</li>)}</ul></details>
    <details><summary>محتويات النسخة</summary><ul>{Object.entries(backup.tables).filter(([,r])=>r.length).map(([t,r])=><li key={t}>{t}: {r.length}</li>)}{backup.files.map(f=><li key={f.bucket+f.path}>{f.bucket}/{f.path} ({size(f.size)})</li>)}</ul></details>
    <button className="operation-save" type="button" disabled={!!busy} onClick={()=>void simulate()}>محاكاة الاستعادة (بدون كتابة)</button>{isOwner&&<> <button className="operation-save" type="button" disabled={!!busy} onClick={()=>void check()}>فحص الاستعادة</button></>}</>}
   {preview&&<div className="operation-feedback warning">ستضاف {total(preview)} سجل، وموجود {preview.existing}. {preview.skipped_tables.length>0&&`لن تُستعاد: ${preview.skipped_tables.join("، ")}. `}للتنفيذ اكتب كلمة «استعادة»: <input aria-label="تأكيد الاستعادة" value={confirmText} onChange={e=>setConfirmText(e.target.value)}/> <button className="operation-save" type="button" disabled={!!busy||confirmText.trim()!=="استعادة"} onClick={()=>void restore()}>تنفيذ الاستعادة</button></div>}
   {outcome.length>0&&<ul aria-label="نتيجة الاستعادة">{outcome.map(x=><li key={x}>{x}</li>)}</ul>}
  </div>}
  {plan&&<div className="operation-table-scroll"><table aria-label="نتيجة المحاكاة"><thead><tr><th>الجدول</th><th>في النسخة</th><th>ستُضاف</th><th>متطابقة</th><th>تعارض</th><th>موجودة حاليًا فقط</th></tr></thead><tbody>{plan.filter(p=>p.error||p.inBackup||p.onlyCurrent).map(p=><tr key={p.table}><td>{p.table}</td>{p.error?<td colSpan={5}>{p.error}</td>:<><td>{p.inBackup}</td><td>{p.missing}</td><td>{p.identical}</td><td>{p.conflicts}</td><td>{p.onlyCurrent}</td></>}</tr>)}</tbody></table></div>}
  <div className="operation-table-scroll"><table><thead><tr><th>النسخة</th><th>التاريخ</th><th>الحجم</th><th>النطاق</th><th>الحالة</th><th>إجراءات</th></tr></thead><tbody>
   {!rows.length?<tr><td colSpan={6}>{error==="تعذر تحميل البيانات."?error:"لا توجد نسخ."}</td></tr>:rows.map(r=><tr key={r.id}><td>{r.backup_id}</td><td>{new Date(r.created_at).toLocaleString("ar-EG")}</td><td>{size(r.summary?.bytes)}</td><td>{r.summary?`${r.record_count} سجل، ${r.summary.files??0} ملف`:`${r.record_count} سجل (نسخة قديمة جزئية)`}</td><td>{!r.summary?"جزئية":r.summary.complete?"سليمة":"غير مكتملة"}</td><td>{r.summary?.stored===false?"الملف عندك فقط":<><button className="operation-grid-edit" type="button" disabled={!!busy} aria-label={"تنزيل "+r.backup_id} title="تنزيل" onClick={()=>void run("جارٍ التنزيل...",async()=>download(r.backup_id+".json",await fetchSaved(r)))}><Download size={15}/></button>{r.summary&&<button className="operation-grid-edit" type="button" disabled={!!busy} aria-label={"تحقق "+r.backup_id} title="تحقق" onClick={()=>void run("جارٍ التحقق...",async()=>{await inspect(await fetchSaved(r));})}><ShieldCheck size={15}/></button>}</>}</td></tr>)}
  </tbody></table></div>
 </section>;
}
