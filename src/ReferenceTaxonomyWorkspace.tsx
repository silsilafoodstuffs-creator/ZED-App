import { useMemo, useState } from "react";
import { ArrowRight, BookOpen, Search } from "lucide-react";
import taxonomy from "../data/egypt-retail-taxonomy.json";
import type { ReferenceItemTemplate } from "./ReferenceItemContext";

type ReferenceCategory = {
  key: string;
  name_ar: string;
  children?: ReferenceCategory[];
};

type ReferenceActivity = {
  key: string;
  name_ar: string;
  categories: ReferenceCategory[];
};

type ProductTemplate = {
  key: string;
  activity_key: string;
  category_key: string;
  name_ar: string;
  unit_group: string;
};

const activities: ReferenceActivity[] = taxonomy.activities;
const productTemplates: ProductTemplate[] = taxonomy.product_templates;
const categoryDepthLabels = ["", "رئيسية", "فرعية", "ثانوية"];
const unitGroupLabels: Record<string, string> = {
  mass: "الوزن — تُراجع الوحدة حسب العبوة",
  volume: "الحجم — تُراجع الوحدة حسب العبوة",
  count: "العدد — تُراجع العبوة قبل ضبط التحويل"
};

function filterCategories(categories: ReferenceCategory[], query: string): ReferenceCategory[] {
  if (!query) return categories;

  return categories.reduce<ReferenceCategory[]>((matches, category) => {
    const children = filterCategories(category.children || [], query);
    if (category.name_ar.includes(query) || children.length) {
      matches.push({
        ...category,
        children: category.name_ar.includes(query) ? category.children : children
      });
    }
    return matches;
  }, []);
}

function countCategories(categories: ReferenceCategory[]): number {
  return categories.reduce(
    (count, category) => count + 1 + countCategories(category.children || []),
    0
  );
}

function collectCategoryKeys(categories: ReferenceCategory[]): Set<string> {
  return categories.reduce((keys, category) => {
    keys.add(category.key);
    for (const key of collectCategoryKeys(category.children || [])) keys.add(key);
    return keys;
  }, new Set<string>());
}

function findCategoryPath(categories: ReferenceCategory[], key: string): string[] | null {
  for (const category of categories) {
    if (category.key === key) return [category.name_ar];
    const childPath = findCategoryPath(category.children || [], key);
    if (childPath) return [category.name_ar, ...childPath];
  }
  return null;
}

function CategoryTree({ categories, depth = 1 }: { categories: ReferenceCategory[]; depth?: number }) {
  return (
    <ul className="reference-tree">
      {categories.map(category => (
        <li key={category.key}>
          <article className={`reference-category level-${depth}`}>
            <span>{categoryDepthLabels[depth]}</span>
            <strong>{category.name_ar}</strong>
          </article>
          {category.children?.length ? (
            <CategoryTree categories={category.children} depth={depth + 1} />
          ) : null}
        </li>
      ))}
    </ul>
  );
}

export default function ReferenceTaxonomyWorkspace({
  onBack,
  onUseTemplate
}: {
  onBack: () => void;
  onUseTemplate?: (template: ReferenceItemTemplate) => void;
}) {
  const [activityKey, setActivityKey] = useState(activities[0]?.key || "");
  const [search, setSearch] = useState("");
  const activity = activities.find(item => item.key === activityKey);
  const visibleCategories = useMemo(
    () => filterCategories(activity?.categories || [], search.trim()),
    [activity, search]
  );
  const visibleCount = countCategories(visibleCategories);
  const totalCount = countCategories(activity?.categories || []);
  const visibleCategoryKeys = collectCategoryKeys(visibleCategories);
  const visibleProducts = productTemplates.filter(template =>
    template.activity_key === activityKey &&
    (!search.trim() || template.name_ar.includes(search.trim()) || visibleCategoryKeys.has(template.category_key))
  );

  return (
    <section className="reference-taxonomy" dir="rtl">
      <style>{`
        .reference-taxonomy{display:grid;gap:14px;color:var(--text-primary,#241735)}
        .reference-taxonomy-head,.reference-taxonomy-tools,.reference-taxonomy-note{display:flex;align-items:center;gap:12px}
        .reference-taxonomy-head{background:linear-gradient(120deg,#3e007d,#5a1598);color:#fff;border-radius:14px;padding:16px}
        .reference-taxonomy-head h2{margin:0 0 4px;font-size:21px}
        .reference-taxonomy-head p{margin:0;color:#eadcf7;font-size:13px}
        .reference-taxonomy-head button{margin-right:auto;display:inline-flex;align-items:center;gap:6px;border:1px solid #ffffff66;border-radius:8px;padding:8px 11px;background:#ffffff16;color:#fff;cursor:pointer}
        .reference-taxonomy-tools{display:flex;gap:10px;flex-wrap:wrap}
        .reference-taxonomy-tools label{display:flex;align-items:center;gap:8px;min-width:min(100%,280px);flex:1}
        .reference-taxonomy-tools input,.reference-taxonomy-tools select{height:40px;border:1px solid var(--border,#ded6e8);border-radius:8px;background:var(--surface,#fff);color:inherit;padding:0 10px;font:inherit}
        .reference-taxonomy-tools input{flex:1;min-width:120px}
        .reference-taxonomy-note{align-items:flex-start;border:1px solid #eadcf7;border-radius:10px;background:#fbf8ff;padding:11px 13px;color:#56436a;font-size:13px}
        .reference-taxonomy-note strong{display:block;color:#3e007d;margin-bottom:3px}
        .reference-taxonomy-summary{color:#655b70;font-size:13px}
        .reference-tree{list-style:none;margin:0;padding:0 18px 0 0;display:grid;gap:7px}
        .reference-tree>li{position:relative}
        .reference-category{display:flex;align-items:center;gap:9px;min-height:38px;border:1px solid #e8e1ef;border-radius:8px;background:#fff;padding:6px 10px}
        .reference-category span{min-width:58px;color:#745b8c;font-size:11px}
        .reference-category strong{font-size:13px}
        .reference-category.level-1{border-right:4px solid #6f2ba2}
        .reference-category.level-2{border-right:4px solid #a477c2;background:#fcfaff}
        .reference-category.level-3{border-right:4px solid #c8b1d9;background:#fff}
        .reference-taxonomy-empty{padding:24px;text-align:center;border:1px dashed #d5c9e0;border-radius:10px;color:#756b80}
        .reference-product-list{margin-top:4px;border:1px solid #e8e1ef;border-radius:10px;background:#fff;padding:12px}
        .reference-product-list summary{cursor:pointer;color:#3e007d;font-weight:700}
        .reference-product-list ul{display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:7px;list-style:none;padding:12px 0 0;margin:0}
        .reference-product-list li{border:1px solid #eee8f2;border-radius:8px;padding:8px 10px}
        .reference-product-list li strong,.reference-product-list li span{display:block}
        .reference-product-list li strong{font-size:13px}
        .reference-product-list li span{font-size:11px;color:#756b80;margin-top:3px}
        .reference-product-list li button{margin-top:7px;border:1px solid #6f2ba2;border-radius:7px;background:#fff;color:#5a1598;padding:6px 9px;font:inherit;font-size:12px;cursor:pointer}
        @media(max-width:640px){.reference-taxonomy-head{align-items:flex-start;flex-wrap:wrap}.reference-taxonomy-head button{margin-right:0}.reference-taxonomy-tools{display:grid}.reference-taxonomy-tools label{min-width:0}.reference-tree{padding-right:10px}.reference-category{align-items:flex-start;flex-direction:column;gap:2px}}
      `}</style>
      <header className="reference-taxonomy-head">
        <BookOpen size={23} aria-hidden="true" />
        <div>
          <h2>الدليل المرجعي للأنشطة والفئات</h2>
          <p>تصنيف عربي هرمي للاستعراض والبحث قبل مواءمته مع بيانات المنشأة.</p>
        </div>
        <button type="button" onClick={onBack}>
          <ArrowRight size={15} />
          العودة لفئات المنشأة
        </button>
      </header>

      <div className="reference-taxonomy-tools">
        <label>
          <span>النشاط</span>
          <select
            aria-label="النشاط المرجعي"
            value={activityKey}
            onChange={event => setActivityKey(event.target.value)}
          >
            {activities.map(item => (
              <option key={item.key} value={item.key}>{item.name_ar}</option>
            ))}
          </select>
        </label>
        <label>
          <Search size={16} aria-hidden="true" />
          <input
            aria-label="البحث في الفئات المرجعية"
            value={search}
            onChange={event => setSearch(event.target.value)}
            placeholder="ابحث باسم الفئة"
          />
        </label>
      </div>

      <aside className="reference-taxonomy-note" role="note">
        <BookOpen size={17} aria-hidden="true" />
        <div>
          <strong>بيانات مرجعية فقط — لا تُحفظ في قاعدة المنشأة</strong>
          لا تحتوي هذه الشجرة على أكواد ERP أو أصناف أو أسعار أو علامات تجارية. أضف الفئات الفعلية من شاشة المنشأة بعد مراجعة الأكواد والصلاحيات.
        </div>
      </aside>

      <div className="reference-taxonomy-summary" role="status">
        {activity?.name_ar || "لا يوجد نشاط"} · {visibleCount.toLocaleString("ar-EG")} من {totalCount.toLocaleString("ar-EG")} فئة ظاهرة
      </div>

      {visibleCategories.length ? (
        <CategoryTree categories={visibleCategories} />
      ) : (
        <div className="reference-taxonomy-empty">لا توجد فئات تطابق البحث في هذا النشاط.</div>
      )}
      {visibleProducts.length ? (
        <details className="reference-product-list">
          <summary>نماذج أصناف عامة مرتبطة بالفئات الظاهرة · {visibleProducts.length.toLocaleString("ar-EG")}</summary>
          <ul>
            {visibleProducts.map(template => (
              <li key={template.key}>
                <strong>{template.name_ar}</strong>
                <span>{unitGroupLabels[template.unit_group] || "تُراجع وحدة القياس قبل إنشاء الصنف"}</span>
                {onUseTemplate ? (
                  <button
                    type="button"
                    aria-label={`استخدام نموذج الصنف ${template.name_ar}`}
                    onClick={() => onUseTemplate({
                      ...template,
                      activity_name: activity?.name_ar || "",
                      category_path: findCategoryPath(activity?.categories || [], template.category_key) || []
                    })}
                  >
                    استخدام الاسم في إنشاء صنف
                  </button>
                ) : null}
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </section>
  );
}
