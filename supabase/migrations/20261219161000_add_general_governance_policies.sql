-- Seed the reviewed policy-governance catalogue without enabling rules that are not yet enforced.
-- Existing policy identifiers and user settings are preserved. Missing rows are added idempotently.
with definitions(policy_key,category,name_ar,name_en,description) as (
 values
 ('general.governance.data_integrity','عامة','سلامة البيانات والتحقق من العلاقات','Data integrity and relationship validation','منع حفظ السجلات الناقصة أو المتعارضة والتحقق من العلاقات والقيود المرجعية قبل اعتماد العملية.'),
 ('general.governance.retention','عامة','الاحتفاظ بالسجلات ومنع الحذف النهائي','Record retention and deletion controls','استخدام الإيقاف والأرشفة بدل حذف السجلات المرتبطة بحركات مالية أو مخزنية، مع الاحتفاظ بأثرها.'),
 ('general.governance.document_lifecycle','عامة','دورة حياة المستندات','Document lifecycle','تحديد المسودة والحفظ والمراجعة والاعتماد والترحيل والإلغاء والمرتجعات وما يسمح به في كل حالة.'),
 ('general.governance.segregation','عامة','الفصل بين الإنشاء والمراجعة والاعتماد','Segregation of duties','منع تعارض المهام في العمليات الحساسة وتحديد مستويات الاعتماد حسب نوع العملية وقيمتها.'),
 ('general.governance.least_privilege','عامة','أقل صلاحية لازمة','Least privilege access','منح كل مستخدم الحد الأدنى من صلاحيات العرض والإضافة والتعديل والحفظ والحذف والطباعة والتصدير.'),
 ('general.governance.tenant_isolation','عامة','عزل بيانات المنشآت','Tenant data isolation','حصر كل قراءة وكتابة في المنشأة النشطة ومنع تسرب البيانات بين المنشآت والفروع والمستخدمين.'),
 ('general.governance.audit_trail','عامة','سجل المراجعة والتغييرات','Audit trail and change history','توثيق المنفذ والوقت والعملية والسجل والقيم السابقة واللاحقة وسبب التعديل للعمليات الحساسة.'),
 ('general.governance.posted_documents','عامة','حماية المستندات والقيود المرحلة','Posted document protection','منع تعديل المستند أو القيد بعد الترحيل، واستخدام مستند عكسي أو تصحيحي مرتبط بالأصل.'),
 ('general.governance.numbering','عامة','تفرد أرقام المستندات والتسلسل','Unique document numbering','ضمان عدم تكرار أرقام المستندات عند العمل المتزامن، وعدم إعادة استخدام الأرقام الملغاة.'),
 ('general.governance.error_handling','عامة','معالجة الأخطاء ومنع تكرار التنفيذ','Error handling and idempotency','عدم إعلان نجاح غير مؤكد، وربط إعادة المحاولة بمفاتيح تمنع تكرار العمليات المالية والمخزنية.'),
 ('general.governance.backup','عامة','النسخ الاحتياطي والاستعادة','Backup and recovery','تحديد دورية النسخ والاحتفاظ والتشفير والصلاحيات واختبارات الاستعادة وأهداف الاسترجاع.'),
 ('general.governance.privacy','عامة','خصوصية البيانات وتقليل الاطلاع','Data privacy and minimization','تقييد عرض وتصدير البيانات الشخصية والمالية وفق الدور والغرض والاحتياج.'),
 ('general.governance.integrations','عامة','أمن التكاملات والواجهات البرمجية','Integration and API security','حماية مفاتيح الربط والتحقق من التوقيعات والصلاحيات وتسجيل الطلبات والاستجابات ومنع التكرار.'),
 ('general.governance.settings_control','عامة','حوكمة إعدادات البرنامج','Program settings governance','تحديد من يغير الإعدادات المؤثرة، والتحقق من القيم، وتسجيل التغيير وأثره وإمكانية الرجوع الآمن.'),
 ('general.governance.branch_scope','عامة','نطاق الفروع والمخازن','Branch and warehouse scope','تحديد نطاق الرؤية والحركة بحسب المنشأة والفرع والمخزن، ومنع تجاوز النطاق عبر التقارير والتصدير.'),
 ('general.governance.period_lock','عامة','الفترات المالية والتواريخ','Financial periods and backdating','منع الترحيل أو التعديل داخل فترة مغلقة، وضبط التاريخ بأثر رجعي والاستثناءات المعتمدة.'),
 ('general.governance.import_export','عامة','الاستيراد والتصدير','Import and export controls','فحص الملفات قبل الاستيراد، ومعاينة الأخطاء، ومنع التكرار، وتقييد التصدير والطباعة.'),
 ('general.governance.sync','عامة','المزامنة بين البرنامج والتطبيق','ERP and mobile app synchronization','تحديد مصدر الحقيقة وحل التعارضات وإعادة المحاولة وتسجيل حالات فشل المزامنة.'),
 ('general.governance.notifications','عامة','الإشعارات والتنبيهات','Notifications and alerts','تحديد الأحداث والمستلمين وقنوات الإرسال والتكرار وحالة القراءة والتصعيد.'),
 ('general.governance.sandbox','عامة','فصل المعاينة والبيانات التجريبية','Sandbox and production separation','منع أي عملية تجريبية من التأثير على بيانات الإنتاج أو إرسال تكاملات حقيقية دون تصريح.'),
 ('general.governance.concurrency','عامة','منع تعارض التعديلات المتزامنة','Concurrent edit conflict prevention','اكتشاف تغير السجل منذ فتحه وإيقاف الحفظ المتعارض مع إظهار أحدث نسخة للمستخدم.'),
 ('general.governance.attachments','عامة','إدارة المرفقات','Attachment management','تحديد الأنواع والأحجام والفحص الأمني وحقوق العرض والتنزيل والاحتفاظ بالمرفقات.'),
 ('general.governance.policy_versioning','عامة','إصدارات السياسات وسجل تعديلها','Policy versioning and change history','حفظ رقم الإصدار وتاريخ السريان والمراجع والقيم السابقة واللاحقة وسبب التغيير لكل سياسة.'),
 ('governance_migrated.session','برمجية','الجلسات واستعادة الوصول','Sessions and access recovery','ضبط انتهاء الجلسة وإبطالها وسحب الصلاحيات بعد إيقاف العضوية وحماية استعادة كلمة المرور.'),
 ('governance_migrated.pricing','بيعية','أولوية الأسعار والعروض والخصومات','Pricing, offers, and discounts priority','تحديد ترتيب قوائم الأسعار والعروض والخصومات وحدودها وصلاحيات الاستثناء.'),
 ('governance_migrated.credit','بيعية','البيع الآجل وحدود الائتمان','Credit sales and credit limits','تحديد منع أو تحذير تجاوز حد الائتمان وفترات السداد والاستثناءات وصلاحية اعتمادها.'),
 ('governance_migrated.stock_reservation','مخزنية','حجز المخزون وإتاحته','Stock reservation and availability','احتساب المتاح بعد الحجوزات وتحرير الحجز عند الإلغاء أو الانتهاء ومنع الصرف المزدوج.'),
 ('governance_migrated.stocktake','مخزنية','الجرد وفروق الجرد','Stocktaking and stock variances','اعتماد الجرد وفروق الكميات والقيمة وتوثيق سبب التسوية وربطها بالمستندات.'),
 ('governance_migrated.settlement','محاسبية','المقاصة والتسويات المالية','Financial offsetting and settlements','اشتراط مراجعة واعتماد المقاصة والتسويات والتحقق من الأرصدة وعدم إنشاء قيد مكرر.'),
 ('governance_migrated.purchase_match','شرائية','مطابقة الشراء والاستلام والفاتورة','Purchase, receipt, and invoice matching','مطابقة أمر الشراء وإذن الاستلام وفاتورة المورد والكميات والأسعار والفروق قبل الاعتماد.')
),
companies as (
 select distinct company_id from public.erp_program_policies
),
max_codes as (
 select c.company_id,
   coalesce(max((substring(p.policy_code from '^Pol([0-9]+)$'))::integer),0) as max_code
 from companies c
 left join public.erp_program_policies p on p.company_id=c.company_id
 group by c.company_id
),
numbered as (
 select m.company_id,d.*,
   row_number() over(partition by m.company_id order by d.policy_key) as rn,
   m.max_code
 from max_codes m cross join definitions d
)
insert into public.erp_program_policies
 (company_id,policy_code,policy_key,category,name_ar,name_en,policy_value,is_enabled,is_mandatory,apply_to_all,user_ids)
select company_id,
       'Pol'||lpad((max_code+rn)::text,3,'0'),
       policy_key,category,name_ar,name_en,
       'غير مفعّلة تشغيليًا — مقترحة وتحتاج ربطًا بالتنفيذ واختبارًا قبل اعتمادها. '||description,
       false,false,true,'[]'::jsonb
from numbered
on conflict (company_id,policy_key) do nothing;
