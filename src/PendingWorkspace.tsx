import { AlertCircle, CheckCircle2, Construction, Database } from "lucide-react";

export default function PendingWorkspace({name}:{name:string}){
 return <section className="pending-workspace" dir="rtl">
  <div className="pending-workspace-icon"><Construction size={25}/></div>
  <div className="pending-workspace-copy">
   <small>زد · مسار الشاشة متصل بالقائمة الرئيسية</small>
   <h2>{name}</h2>
   <p>تم ربط عنصر القائمة بهذه الشاشة داخل ZED، ويمكن فتحه والتنقل إليه بصورة مستقلة.</p>
   <div className="pending-workspace-status"><CheckCircle2 size={16}/> مسار القائمة متصل</div>
   <div className="pending-workspace-note"><Database size={15}/> الوظائف التشغيلية لهذه الوحدة ما زالت قيد الاستكمال: لم يكتمل بعد ربط جداولها وعملياتها وصلاحياتها واختبارها على بيانات المنشأة. لن نعرض سجلات افتراضية أو نحفظ بيانات محلية على أنها بيانات فعلية.</div>
  </div>
 </section>;
}
