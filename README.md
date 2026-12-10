# ZED — منظومة إدارة الأعمال

نسخة React مستقلة من مشروع ERP السابق، مستكملة من ملفات التطوير الموجودة في مستودع Silsila-App، وتعمل بالتوازي مع تطبيق Flutter دون استبداله أو تعديل مستودعه.

## المعمارية
- واجهة React + TypeScript + Vite.
- قاعدة البيانات المشتركة: مشروع Supabase الحالي نفسه المستخدم بواسطة Silsila.
- تسجيل الدخول والصلاحيات عبر Supabase Auth وRLS؛ لا يوجد مفتاح Service Role داخل المتصفح.
- ZED تطبيق مستقل ومستودعه ورابطه منفصلان، لكنه يتعامل مع البيانات الحقيقية المشتركة. أي تعديل تشغيلي ناجح على البيانات المشتركة قد يظهر في تطبيق Flutter أيضًا.

## التشغيل المحلي
```bash
npm install
npm run dev
```

## البناء والاختبارات
```bash
npm run build
npx playwright install chromium
npm run test:e2e
```

## GitHub Pages
يتم البناء والنشر تلقائيًا من فرع `main` عبر GitHub Actions إلى:
https://silsilafoodstuffs-creator.github.io/ZED-App/

من إعدادات المستودع: Settings → Pages → Build and deployment → Source: GitHub Actions.

## إعداد أسرار Supabase
أضف القيمتين التاليتين في Settings → Secrets and variables → Actions:
- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_PUBLISHABLE_KEY`

استخدم نفس مشروع Supabase الحالي ومفتاح Publishable/Anon المخصص للواجهة. لا تضع Service Role Key أو أي سر إداري في ملفات الواجهة أو GitHub Pages.

## حالة الوظائف
هذا نقل لاستكمال العمل السابق، وليس إعلانًا بأن جميع وحدات ERP اكتملت. بعض الوحدات مرتبطة فعليًا بقاعدة البيانات، وبعض الشاشات ما زالت واجهات/CRUD محليًا وتحتاج استكمالًا واختبارات تشغيلية منفصلة. لا تُجرى تغييرات على مخطط قاعدة الإنتاج أو حذف/إعادة تهيئة بياناتها ضمن هذا النقل.

## أمان البيانات
- لا توجد migrations أو عمليات حذف أو reset ضمن عملية النقل.
- تُحترم سياسات RLS الحالية في Supabase.
- اختبارات CI لا تستخدم حسابات حقيقية ولا تنشئ معاملات إنتاجية.
