
create table if not exists public.erp_tax_treatment_classes (
 id uuid primary key default gen_random_uuid(),
 company_id uuid not null references public.erp_companies(id) on delete cascade,
 activity_code text not null references public.activity_types(code),
 tax_code text not null, tax_name text not null,
 tax_status text not null check (tax_status in ('taxable','exempt')),
 vat_rate numeric(8,4) not null default 0 check (vat_rate >= 0),
 table_tax_rate numeric(8,4) not null default 0 check (table_tax_rate >= 0),
 table_tax_amount numeric(12,4) not null default 0 check (table_tax_amount >= 0),
 collection_unit text not null default 'value',
 legal_reference text, effective_from date not null default date '2026-07-29',
 effective_to date, notes text, is_active boolean not null default true,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 unique(company_id,tax_code), unique(company_id,activity_code,tax_name)
);
create table if not exists public.erp_tax_treatment_category_map (
 id uuid primary key default gen_random_uuid(),
 company_id uuid not null references public.erp_companies(id) on delete cascade,
 category_id uuid not null references public.erp_item_categories(id) on delete cascade,
 tax_classification_id uuid not null references public.erp_tax_treatment_classes(id) on delete restrict,
 created_at timestamptz not null default now(), unique(company_id,category_id)
);
alter table public.erp_items add column if not exists tax_classification_id uuid;
do $$ begin
 if not exists (select 1 from pg_constraint where conname='erp_items_tax_classification_id_fkey') then
  alter table public.erp_items add constraint erp_items_tax_classification_id_fkey foreign key (tax_classification_id) references public.erp_tax_treatment_classes(id) on delete set null;
 end if;
end $$;
create index if not exists erp_tax_treatment_classes_activity_idx on public.erp_tax_treatment_classes(company_id,activity_code,is_active);
create index if not exists erp_tax_treatment_category_map_category_idx on public.erp_tax_treatment_category_map(company_id,category_id);
create index if not exists erp_items_tax_classification_idx on public.erp_items(company_id,tax_classification_id);
alter table public.erp_tax_treatment_classes enable row level security;
alter table public.erp_tax_treatment_category_map enable row level security;
drop policy if exists erp_tax_treatment_classes_select_member on public.erp_tax_treatment_classes;
create policy erp_tax_treatment_classes_select_member on public.erp_tax_treatment_classes for select to authenticated using (public.erp_user_can_access_company(company_id));
drop policy if exists erp_tax_treatment_classes_insert_operator on public.erp_tax_treatment_classes;
create policy erp_tax_treatment_classes_insert_operator on public.erp_tax_treatment_classes for insert to authenticated with check (public.erp_user_has_company_role(company_id,array['owner','admin','accountant','manager']::text[]));
drop policy if exists erp_tax_treatment_classes_update_operator on public.erp_tax_treatment_classes;
create policy erp_tax_treatment_classes_update_operator on public.erp_tax_treatment_classes for update to authenticated using (public.erp_user_has_company_role(company_id,array['owner','admin','accountant','manager']::text[])) with check (public.erp_user_has_company_role(company_id,array['owner','admin','accountant','manager']::text[]));
drop policy if exists erp_tax_treatment_classes_delete_admin on public.erp_tax_treatment_classes;
create policy erp_tax_treatment_classes_delete_admin on public.erp_tax_treatment_classes for delete to authenticated using (public.erp_user_has_company_role(company_id,array['owner','admin']::text[]));
drop policy if exists erp_tax_treatment_category_map_select_member on public.erp_tax_treatment_category_map;
create policy erp_tax_treatment_category_map_select_member on public.erp_tax_treatment_category_map for select to authenticated using (public.erp_user_can_access_company(company_id));
drop policy if exists erp_tax_treatment_category_map_write_operator on public.erp_tax_treatment_category_map;
create policy erp_tax_treatment_category_map_write_operator on public.erp_tax_treatment_category_map for all to authenticated using (public.erp_user_has_company_role(company_id,array['owner','admin','accountant','manager']::text[])) with check (public.erp_user_has_company_role(company_id,array['owner','admin','accountant','manager']::text[]));

do $$
declare v_company uuid := '47278c99-7743-4dd4-9ce6-d11f28e02504';
begin
 insert into public.erp_tax_treatment_classes(company_id,activity_code,tax_code,tax_name,tax_status,vat_rate,table_tax_rate,legal_reference,notes)
 select v_company,a.code,'TXC'||substring(a.code from '[0-9]+')||'001','ضريبة القيمة المضافة العامة 14%','taxable',14,0,
 'قانون الضريبة على القيمة المضافة 67 لسنة 2016 وتعديلاته؛ المادة 3 كما عدلها القانون 149 لسنة 2026',
 'المعاملة الافتراضية للسلع غير المدرجة ضمن الإعفاءات أو ضريبة الجدول.'
 from public.activity_types a on conflict(company_id,tax_code) do nothing;
 insert into public.erp_tax_treatment_classes(company_id,activity_code,tax_code,tax_name,tax_status,vat_rate,table_tax_rate,legal_reference,notes)
 values
 (v_company,'Act01','TXC01002','سلع غذائية معفاة بنص القانون','exempt',0,0,'قانون 67 لسنة 2016 – قائمة السلع والخدمات المعفاة، بصيغتها المعدلة حتى القانون 149 لسنة 2026','منتجات الألبان والشاي والسكر ومسحوق القهوة والحبوب والبقول والتوابل والطحينة والعسل والمولاس والمنتجات السمكية المحفوظة وفق حدود النص القانوني.'),
 (v_company,'Act01','TXC01003','زيوت ودهون غذائية – ضريبة جدول 0.5%','taxable',14,0.5,'قانون 67 لسنة 2016 – جدول السلع والخدمات، البند الخاص بالزيوت والدهون الغذائية','14% قيمة مضافة بالإضافة إلى 0.5% ضريبة جدول؛ يجب التحقق من كونها زيوتًا ودهونًا غذائية.'),
 (v_company,'Act01','TXC01004','مقرمشات ومنتجات دقيق وبطاطس مصنعة – جدول 5%','taxable',14,5,'قانون 67 لسنة 2016 – جدول السلع والخدمات، البنود الخاصة بالمقرمشات ومنتجات الدقيق والبطاطس المصنعة','14% قيمة مضافة بالإضافة إلى 5% ضريبة جدول؛ يستثنى الخبز من بند منتجات الدقيق.'),
 (v_company,'Act01','TXC01005','خبز بأنواعه – معفى','exempt',0,0,'قانون 67 لسنة 2016 – قائمة السلع والخدمات المعفاة','إعفاء الخبز بأنواعه فقط، ولا يشمل تلقائيًا البسكويت والمخبوزات المحلاة.')
 on conflict(company_id,tax_code) do nothing;

 insert into public.erp_tax_treatment_category_map(company_id,category_id,tax_classification_id)
 select v_company,c.id,
   coalesce(
    (select t.id from public.erp_tax_treatment_classes t where t.company_id=v_company and t.tax_code='TXC01003'
      and (c.category_name ilike '%زيت%' or c.category_name ilike '%سمن%' or c.category_name ilike '%زبدة%')),
    (select t.id from public.erp_tax_treatment_classes t where t.company_id=v_company and t.tax_code='TXC01004'
      and (c.category_name ilike '%شيبس%' or c.category_name ilike '%مقرمشات%' or c.category_name ilike '%ويفر%' or c.category_name ilike '%بسكويت%' or c.category_name ilike '%كيك%' or c.category_name ilike '%كرواسون%' or c.category_name ilike '%بريتزل%')),
    (select t.id from public.erp_tax_treatment_classes t where t.company_id=v_company and t.tax_code='TXC01005'
      and c.category_name ilike '%خبز%'),
    (select t.id from public.erp_tax_treatment_classes t where t.company_id=v_company and t.tax_code='TXC01002'
      and (c.category_name ilike '%لبن%' or c.category_name ilike '%جبن%' or c.category_name ilike '%زبادي%' or c.category_name ilike '%رايب%' or c.category_name ilike '%كريمة%' or c.category_name ilike '%لبنة%'
        or c.category_name ilike '%شاي%' or c.category_name ilike '%بن %' or c.category_name ilike '%قهوة%' or c.category_name ilike '%سكر%'
        or c.category_name ilike '%أرز%' or c.category_name ilike '%دقيق%' or c.category_name ilike '%برغل%' or c.category_name ilike '%شوفان%' or c.category_name ilike '%قمح%' or c.category_name ilike '%ذرة%' or c.category_name ilike '%فريك%' or c.category_name ilike '%عدس%' or c.category_name ilike '%حمص%' or c.category_name ilike '%فول%' or c.category_name ilike '%فاصوليا%' or c.category_name ilike '%لوبيا%' or c.category_name ilike '%ترمس%'
        or c.category_name ilike '%طحينة%' or c.category_name ilike '%عسل اسود%' or c.category_name ilike '%عسل نحل%' or c.category_name ilike '%تونة%' or c.category_name ilike '%توابل%' or c.category_name ilike '%بهارات%' or c.category_name ilike '%فلفل%' or c.category_name ilike '%كمون%' or c.category_name ilike '%بابريكا%' or c.category_name ilike '%كزبرة%' or c.category_name ilike '%كركم%' or c.category_name ilike '%كاري%' or c.category_name ilike '%قرفة%' or c.category_name ilike '%زنجبيل%' or c.category_name ilike '%حبهان%' or c.category_name ilike '%زعتر%' or c.category_name ilike '%قرنفل%' or c.category_name ilike '%حلبة%' or c.category_name ilike '%مستكة%' or c.category_name ilike '%ملح%')),
    (select t.id from public.erp_tax_treatment_classes t where t.company_id=v_company and t.tax_code='TXC01001')
   )
 from public.erp_item_categories c where c.company_id=v_company
 on conflict(company_id,category_id) do update set tax_classification_id=excluded.tax_classification_id;

 update public.erp_items i
 set tax_classification_id=coalesce(m.tax_classification_id,t.id),
     tax_status=coalesce(cls.tax_status,'taxable'),
     vat_rate=coalesce(cls.vat_rate,14),
     table_tax_rate=coalesce(cls.table_tax_rate,0),
     tax_rate=coalesce(cls.vat_rate,14)+coalesce(cls.table_tax_rate,0),
     tax_source=coalesce(cls.legal_reference,'المعاملة العامة وفق قانون الضريبة على القيمة المضافة'),
     tax_effective_from=date '2026-07-29'
 from public.erp_item_categories c
 left join public.erp_tax_treatment_category_map m on m.category_id=c.id and m.company_id=v_company
 left join public.erp_tax_treatment_classes cls on cls.id=m.tax_classification_id
 left join public.erp_tax_treatment_classes t on t.company_id=v_company and t.activity_code=c.activity_code and t.tax_code='TXC'||substring(c.activity_code from '[0-9]+')||'001'
 where i.category_id=c.id and i.company_id=v_company and c.company_id=v_company and i.is_demo_data=false;
end $$;

