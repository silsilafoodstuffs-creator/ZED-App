import {useEffect,useRef,useState} from "react";
import type {ReactNode} from "react";
import {AlertTriangle,Save,X,Pencil,RotateCcw} from "lucide-react";

type Props={
 title:string;
 dirty:boolean;
 saving?:boolean;
 error?:string;
 onSave:()=>Promise<boolean>;
 onDiscard:()=>void;
 onClose:()=>void;
 onSaveError?:()=>void;
 initialMode?:"view"|"edit";
 inline?:boolean;
 canEdit?:boolean;
 children:ReactNode;
};

export default function EditDrawer({title,dirty,saving=false,onSave,onDiscard,onClose,onSaveError,initialMode="edit",canEdit=true,inline=false,children,error=""}:Props){
 const [confirmOpen,setConfirmOpen]=useState(false);
 const [confirmMode,setConfirmMode]=useState<"save"|"cancel">("save");
 const [viewMode,setViewMode]=useState(initialMode==="view");
 const [saveError,setSaveError]=useState("");
 const [internalSaving,setInternalSaving]=useState(false);
 const isSaving=saving||internalSaving;
 const busy=useRef(false);
 const requestClose=()=>{if(isSaving||busy.current)return;if(dirty){setConfirmMode("save");setConfirmOpen(true);}else onClose();};
 useEffect(()=>{window.dispatchEvent(new CustomEvent("zed:edit-state",{detail:{dirty}}));},[dirty]);
 useEffect(()=>()=>{window.dispatchEvent(new Event("zed:edit-closed"));},[]);
 useEffect(()=>{
  const key=(event:KeyboardEvent)=>{if(event.key==="Escape"){event.preventDefault();if(confirmOpen){setConfirmOpen(false);window.dispatchEvent(new Event("zed:edit-navigation-cancel"));}else requestClose();}};
  const externalClose=()=>requestClose();
  const directSave=()=>{if(!isSaving){setConfirmMode("save");setConfirmOpen(true);}};
  const beforeUnload=(event:BeforeUnloadEvent)=>{if(dirty){event.preventDefault();event.returnValue="";}};
  window.addEventListener("keydown",key);
  window.addEventListener("zed:edit-request-close",externalClose);
  window.addEventListener("zed:edit-save",directSave);
  window.addEventListener("beforeunload",beforeUnload);
  return()=>{window.removeEventListener("keydown",key);window.removeEventListener("zed:edit-request-close",externalClose);window.removeEventListener("zed:edit-save",directSave);window.removeEventListener("beforeunload",beforeUnload);};
 },[confirmOpen,dirty,isSaving,onSave,onSaveError,onClose]);
 const saveAndClose=async()=>{
  if(busy.current||isSaving)return;
  busy.current=true;setInternalSaving(true);
  try{setSaveError("");const saved=await onSave();if(saved){setConfirmOpen(false);onClose();}}
  catch(error){onSaveError?.();setSaveError(error instanceof Error?error.message:"تعذر حفظ التعديلات. النافذة ما زالت مفتوحة.");}
  finally{busy.current=false;setInternalSaving(false);}
 };
 const discardAndClose=()=>{onDiscard();setConfirmOpen(false);onClose();};
 if(inline)return <section className="zed-inline-edit" dir="rtl" aria-label={"تعديل "+title}>
  <header className="zed-inline-edit-head"><div><small>تعديل من داخل شاشة السياسات</small><h2>{title}</h2></div><div className="zed-edit-drawer-tools">{viewMode?<button type="button" className="drawer-edit-toggle" onClick={()=>setViewMode(false)} disabled={isSaving||!canEdit}><Pencil size={15}/> تعديل</button>:<><button type="button" className="drawer-edit-toggle" onClick={()=>{setConfirmMode("cancel");setConfirmOpen(true);}} disabled={isSaving}><RotateCcw size={15}/> إلغاء التعديل</button><button type="button" className="drawer-save-toggle" onClick={()=>{setConfirmMode("save");if(dirty)setConfirmOpen(true);else setViewMode(true);}} disabled={isSaving||!canEdit}><Save size={15}/> حفظ</button></>}<button type="button" aria-label="إغلاق" onClick={requestClose} disabled={isSaving}><X size={18}/></button></div></header>
  {(error||saveError)&&<div role="alert" className="zed-edit-inline-error">{error||saveError}</div>}
  <fieldset disabled={viewMode} className="zed-edit-drawer-fieldset">{children}</fieldset>
  {confirmOpen&&<div className="zed-inline-confirm-backdrop"><section className="zed-edit-confirm" role="alertdialog" aria-modal="true"><div className="zed-edit-confirm-icon"><AlertTriangle size={22}/></div><h3>{confirmMode==="cancel"?"تأكيد إلغاء التعديل":"هل ترغب في حفظ التعديلات؟"}</h3><p>{confirmMode==="cancel"?"سيتم فقد التغييرات غير المحفوظة.":"لديك تغييرات لم يتم حفظها بعد."}</p><div className="zed-edit-confirm-actions">{confirmMode==="cancel"?<><button className="danger" type="button" onClick={discardAndClose}>نعم، إلغاء التعديل</button><button className="primary" type="button" onClick={()=>setConfirmOpen(false)}>لا، متابعة التعديل</button></>:<><button className="primary" type="button" onClick={()=>void saveAndClose()} disabled={isSaving}><Save size={15}/> نعم، حفظ التعديلات</button><button className="danger" type="button" onClick={discardAndClose}>لا، تجاهل التعديلات</button></>}<button className="quiet" type="button" onClick={()=>setConfirmOpen(false)}>إلغاء الأمر</button></div></section></div>}
  <style>{".zed-inline-edit{position:relative;margin:12px 0;padding:14px;border:1px solid #d8c5e7;border-radius:13px;background:#fff;box-shadow:0 5px 20px #3e007d0d}.zed-inline-edit-head{display:flex;align-items:center;justify-content:space-between;gap:10px;margin-bottom:13px;padding-bottom:10px;border-bottom:1px solid #eee6f3}.zed-inline-edit-head h2{margin:2px 0 0;color:#3E007D;font-size:16px}.zed-inline-edit-head small{color:#806d8e;font-size:10px}.zed-inline-confirm-backdrop{position:absolute;inset:0;z-index:5;background:#160b2266;display:grid;place-items:center;padding:12px;border-radius:13px}.zed-inline-edit .zed-edit-confirm{max-height:90%;overflow:auto}.zed-inline-edit .zed-edit-drawer-tools{display:flex;align-items:center;gap:7px}.zed-inline-edit .zed-edit-drawer-tools button{min-height:34px;border-radius:8px;padding:0 9px;background:#f4edf9;color:#3E007D;display:flex;align-items:center;gap:5px;font:inherit;font-size:11px}.zed-inline-edit .zed-edit-drawer-tools .drawer-save-toggle{background:#3E007D;color:#fff;font-weight:800}.zed-inline-edit .zed-edit-drawer-tools button[aria-label=إغلاق]{width:34px;justify-content:center}.zed-inline-edit .pp-editor{border:0;padding:0;box-shadow:none}.zed-inline-edit .pp-editor-head{display:none}@media(max-width:650px){.zed-inline-edit-head{align-items:flex-start;flex-direction:column}.zed-inline-edit .zed-edit-drawer-tools{width:100%;flex-wrap:wrap}}"} </style>
 </section>;
 return <div className="zed-edit-layer" dir="rtl">
  <button className="zed-edit-scrim" aria-label="إغلاق نافذة التعديل" onClick={requestClose}/>
  <aside className="zed-edit-drawer" role="dialog" aria-modal="true" aria-label={title}>
   <header className="zed-edit-drawer-head"><div><small>زد · {viewMode?"معاينة البيانات":"تعديل البيانات"}</small><h2>{title}</h2></div><div className="zed-edit-drawer-tools">{viewMode?<button type="button" className="drawer-edit-toggle" onClick={()=>setViewMode(false)} disabled={isSaving||!canEdit}><Pencil size={15}/> تعديل</button>:<><button type="button" className="drawer-edit-toggle" onClick={()=>{setConfirmMode("cancel");setConfirmOpen(true);}} disabled={isSaving}><RotateCcw size={15}/> إلغاء التعديل</button><button type="button" className="drawer-save-toggle" onClick={()=>{setConfirmMode("save");if(dirty)setConfirmOpen(true);else setViewMode(true);}} disabled={isSaving||!canEdit}><Save size={15}/> حفظ</button></>}<button type="button" aria-label="إغلاق" onClick={requestClose} disabled={isSaving}><X size={19}/></button></div></header>
   <div className="zed-edit-drawer-body">{(error||saveError)&&<div role="alert" className="zed-edit-inline-error">{error||saveError}</div>}<fieldset disabled={viewMode} className="zed-edit-drawer-fieldset">{children}</fieldset></div>
  </aside>
  {confirmOpen&&<div className="zed-edit-confirm-backdrop" role="presentation">
   <section className="zed-edit-confirm" role="alertdialog" aria-modal="true" aria-labelledby="zed-edit-confirm-title">
    <div className="zed-edit-confirm-icon"><AlertTriangle size={22}/></div>
    <h3 id="zed-edit-confirm-title">{confirmMode==="cancel"?"تأكيد إلغاء التعديل":"هل ترغب في حفظ التعديلات؟"}</h3>
    <p>{confirmMode==="cancel"?"تنبيه: سيتم فقد جميع التغييرات التي لم يتم حفظها. هل تريد إلغاء التعديل؟":"لديك تغييرات لم يتم حفظها بعد. اختر كيف تريد المتابعة."}</p>
    {(error||saveError)&&<p role="alert" className="zed-edit-save-error">{error||saveError}</p>}
    <div className="zed-edit-confirm-actions">
     {confirmMode==="cancel"?<><button className="danger" type="button" onClick={discardAndClose} disabled={isSaving}>نعم، إلغاء التعديل</button><button className="primary" type="button" onClick={()=>setConfirmOpen(false)} disabled={isSaving}>لا، متابعة التعديل</button></>:<><button className="primary" type="button" onClick={()=>void saveAndClose()} disabled={isSaving}><Save size={15}/>{isSaving?"جارٍ الحفظ...":"نعم، حفظ التعديلات"}</button><button className="danger" type="button" onClick={discardAndClose} disabled={isSaving}>لا، تجاهل التعديلات</button></>}
     <button className="quiet" type="button" onClick={()=>{setConfirmOpen(false);window.dispatchEvent(new Event("zed:edit-navigation-cancel"));}} disabled={isSaving}>إلغاء الأمر</button>
    </div>
   </section>
  </div>}
  <style>{`.zed-edit-layer{position:fixed;inset:0;z-index:1200;direction:rtl}.zed-edit-scrim{position:absolute;inset:0;width:100%;height:100%;background:#160b22a6;cursor:default}.zed-edit-drawer{position:absolute;inset-block:0;left:0;width:min(620px,94vw);background:#fff;box-shadow:18px 0 55px #160b2240;display:flex;flex-direction:column;animation:zedDrawerIn .22s ease-out}.zed-edit-drawer-head{min-height:76px;padding:14px 18px;background:#3E007D;color:#fff;display:flex;align-items:center;justify-content:space-between;gap:12px}.zed-edit-drawer-head small{font-size:10px;color:#e8d9f7}.zed-edit-drawer-head h2{margin:2px 0 0;font-size:19px}.zed-edit-drawer-tools{display:flex;align-items:center;gap:7px}.zed-edit-drawer-tools button{min-height:36px;border-radius:8px;padding:0 10px;background:#ffffff20;color:#fff;display:flex;align-items:center;justify-content:center;gap:6px;font:inherit;font-size:12px}.zed-edit-drawer-tools .drawer-save-toggle{background:#FFA015;color:#241735;font-weight:800}.zed-edit-drawer-fieldset{display:contents;border:0;margin:0;padding:0;min-width:0}.zed-edit-drawer-fieldset:disabled{opacity:.9}.zed-edit-drawer-fieldset:disabled input,.zed-edit-drawer-fieldset:disabled select,.zed-edit-drawer-fieldset:disabled textarea{cursor:default;background:#f8f6fa;color:#51445C}.zed-edit-drawer-head button[aria-label="إغلاق"]{width:36px;height:36px;border-radius:9px;background:#ffffff20;color:#fff;display:grid;place-items:center;padding:0}.zed-edit-drawer-body{padding:16px;overflow:auto;min-height:0;flex:1}.zed-edit-drawer-body>.li-editor,.zed-edit-drawer-body>.pp-editor{border:0;border-radius:0;box-shadow:none;padding:0}.zed-edit-confirm-backdrop{position:absolute;inset:0;background:#160b2266;display:grid;place-items:center;padding:18px;z-index:2}.zed-edit-confirm{width:min(420px,100%);background:#fff;border-radius:16px;padding:22px;box-shadow:0 20px 65px #160b2255;text-align:center}.zed-edit-confirm-icon{width:46px;height:46px;border-radius:50%;background:#fff4df;color:#9a6200;display:grid;place-items:center;margin:0 auto 12px}.zed-edit-confirm h3{margin:0;color:#3E007D;font-size:18px}.zed-edit-confirm p{color:#756984;font-size:13px;line-height:1.7}.zed-edit-confirm-actions{display:grid;gap:8px;margin-top:16px}.zed-edit-confirm-actions button{min-height:40px;border-radius:9px;padding:8px 12px;display:flex;align-items:center;justify-content:center;gap:7px;font:inherit}.zed-edit-confirm-actions .primary{background:#3E007D;color:#fff}.zed-edit-confirm-actions .danger{background:#fff1ef;color:#a33a31}.zed-edit-confirm-actions .quiet{background:#f4f0f7;color:#59476a}.zed-edit-confirm-actions button:disabled{opacity:.55;cursor:wait}.zed-edit-inline-error{margin-bottom:12px;padding:10px 12px;border-radius:9px;background:#fff1ef;color:#a33a31;font-size:12px}.zed-edit-save-error{color:#a33a31;background:#fff1ef;border-radius:8px;padding:9px;font-size:12px}@keyframes zedDrawerIn{from{transform:translateX(-24px);opacity:.7}to{transform:translateX(0);opacity:1}}@media(max-width:600px){.zed-edit-drawer{width:100vw}.zed-edit-drawer-body{padding:12px}}`}</style>
 </div>;
}
