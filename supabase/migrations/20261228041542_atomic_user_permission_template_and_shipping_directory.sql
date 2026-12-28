-- Atomic application of company permission templates and hardened shipping directory writes.
-- No table, RLS, or Auth changes are made by this migration.

create or replace function public.erp_apply_user_permission_template(
  p_company_id uuid,
  p_user_id uuid,
  p_template_id uuid
)
returns integer
language plpgsql
security definer
set search_path = ''
set row_security = 'off'
as $function$
declare
  v_rule_count integer;
  v_applied integer;
begin
  if auth.uid() is null
     or not public.erp_admin_can_change_permission_target(p_company_id, p_user_id) then
    raise exception 'غير مصرح بتطبيق قالب الصلاحيات على هذا المستخدم' using errcode = '42501';
  end if;

  if not exists (
    select 1 from public.erp_users u
    where u.id = p_user_id
      and u.company_id = p_company_id
      and u.is_active = true
  ) then
    raise exception 'المستخدم المستهدف غير نشط أو لا يتبع المنشأة' using errcode = '22023';
  end if;

  if not exists (
    select 1 from public.erp_permission_templates t
    where t.id = p_template_id
      and t.company_id = p_company_id
      and t.is_active = true
  ) then
    raise exception 'قالب الصلاحيات غير موجود أو غير نشط في هذه المنشأة' using errcode = '22023';
  end if;

  select count(*) into v_rule_count
  from public.erp_permission_template_rules r
  where r.company_id = p_company_id
    and r.template_id = p_template_id;

  if v_rule_count = 0 then
    raise exception 'القالب المحدد لا يحتوي على قواعد محفوظة؛ لم يتم تغيير صلاحيات المستخدم' using errcode = '22023';
  end if;

  delete from public.erp_user_permission_matrix m
  where m.company_id = p_company_id
    and m.user_id = p_user_id
    and not exists (
      select 1
      from public.erp_permission_template_rules r
      where r.company_id = p_company_id
        and r.template_id = p_template_id
        and r.menu_name = m.menu_name
        and coalesce(r.submenu_name, '') = coalesce(m.submenu_name, '')
        and r.page_name = m.page_name
    );

  insert into public.erp_user_permission_matrix (
    company_id, user_id, menu_name, submenu_name, page_name,
    can_access, can_add, can_save, can_edit, can_delete, can_refresh,
    can_preview, can_print, can_import_excel, can_export_excel,
    can_print_pdf, show_in_quick_tasks, updated_at
  )
  select
    p_company_id,
    p_user_id,
    r.menu_name,
    coalesce(r.submenu_name, ''),
    r.page_name,
    (
      r.can_access
      or r.can_add or r.can_save or r.can_edit or r.can_delete
      or r.can_refresh or r.can_preview or r.can_print
      or r.can_import_excel or r.can_export_excel
      or r.can_print_pdf or r.show_in_quick_tasks
    ),
    r.can_add,
    r.can_save,
    r.can_edit,
    r.can_delete,
    r.can_refresh,
    r.can_preview,
    r.can_print,
    r.can_import_excel,
    r.can_export_excel,
    r.can_print_pdf,
    r.show_in_quick_tasks,
    now()
  from public.erp_permission_template_rules r
  where r.company_id = p_company_id
    and r.template_id = p_template_id
  on conflict (user_id, menu_name, submenu_name, page_name)
  do update set
    company_id = excluded.company_id,
    can_access = excluded.can_access,
    can_add = excluded.can_add,
    can_save = excluded.can_save,
    can_edit = excluded.can_edit,
    can_delete = excluded.can_delete,
    can_refresh = excluded.can_refresh,
    can_preview = excluded.can_preview,
    can_print = excluded.can_print,
    can_import_excel = excluded.can_import_excel,
    can_export_excel = excluded.can_export_excel,
    can_print_pdf = excluded.can_print_pdf,
    show_in_quick_tasks = excluded.show_in_quick_tasks,
    updated_at = now();

  get diagnostics v_applied = row_count;
  return v_applied;
end;
$function$;

revoke all on function public.erp_apply_user_permission_template(uuid, uuid, uuid) from public, anon;
grant execute on function public.erp_apply_user_permission_template(uuid, uuid, uuid) to authenticated;
comment on function public.erp_apply_user_permission_template(uuid, uuid, uuid) is
'Atomically replaces one active ERP user permission matrix with an active company-owned template after validating the authenticated administrator and target user. Empty templates are rejected before any changes.';

create or replace function public.admin_list_shipping_companies_with_availability()
returns table(
  id uuid, profile_id uuid, name text, phone text, is_active boolean,
  created_at timestamptz, classification text, governorate text, district text,
  minimum_invoice numeric, maximum_invoice numeric, minimum_cartons integer,
  maximum_cartons integer, pricing_method text, is_suspended boolean,
  suspension_ends_at timestamptz, show_in_app boolean
)
language plpgsql
security definer
set search_path = ''
as $function$
begin
  if not public.erp_user_can_manage_shipping_directory() then
    raise exception 'هذه العملية متاحة لإدارة النشاط فقط' using errcode = '42501';
  end if;

  return query
  select sc.id, sc.profile_id, sc.name, sc.phone, sc.is_active, sc.created_at,
    sc.classification, sc.governorate, sc.district, sc.minimum_invoice, sc.maximum_invoice,
    sc.minimum_cartons, sc.maximum_cartons, sc.pricing_method,
    sc.is_suspended, sc.suspension_ends_at, sc.show_in_app
  from public.shipping_companies sc
  order by sc.name, sc.id;
end;
$function$;

revoke all on function public.admin_list_shipping_companies_with_availability() from public, anon;
grant execute on function public.admin_list_shipping_companies_with_availability() to authenticated;

create or replace function public.admin_save_shipping_company_with_availability(
  p_company_id uuid,
  p_profile_id uuid,
  p_name text,
  p_phone text,
  p_is_active boolean,
  p_classification text,
  p_governorate text,
  p_district text,
  p_minimum_invoice numeric,
  p_maximum_invoice numeric,
  p_minimum_cartons integer,
  p_maximum_cartons integer,
  p_pricing_method text,
  p_is_suspended boolean,
  p_suspension_ends_at timestamptz,
  p_show_in_app boolean
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_id uuid;
  v_suspended boolean := coalesce(p_is_suspended, false);
begin
  if not public.erp_user_can_manage_shipping_directory() then
    raise exception 'هذه العملية متاحة لإدارة النشاط فقط' using errcode = '42501';
  end if;
  if nullif(btrim(coalesce(p_name, '')), '') is null then
    raise exception 'اسم شركة الشحن مطلوب' using errcode = '22023';
  end if;
  if (p_minimum_invoice is not null and p_minimum_invoice < 0)
    or (p_maximum_invoice is not null and p_maximum_invoice < 0)
    or (p_minimum_cartons is not null and p_minimum_cartons < 0)
    or (p_maximum_cartons is not null and p_maximum_cartons < 0) then
    raise exception 'حدود الفاتورة والكراتين لا تقبل قيماً سالبة' using errcode = '22023';
  end if;
  if p_minimum_invoice is not null and p_maximum_invoice is not null
    and p_minimum_invoice > p_maximum_invoice then
    raise exception 'الحد الأدنى لقيمة الفاتورة يتجاوز الحد الأقصى' using errcode = '22023';
  end if;
  if p_minimum_cartons is not null and p_maximum_cartons is not null
    and p_minimum_cartons > p_maximum_cartons then
    raise exception 'الحد الأدنى للكراتين يتجاوز الحد الأقصى' using errcode = '22023';
  end if;
  if p_pricing_method is not null and p_pricing_method not in ('fixed_area', 'by_value', 'by_cartons') then
    raise exception 'طريقة احتساب الشحن غير صحيحة' using errcode = '22023';
  end if;
  if p_profile_id is not null and not exists (
    select 1 from public.profiles p where p.id = p_profile_id and p.role = 'shipping_company'
  ) then
    raise exception 'يجب ربط شركة الشحن بحساب من نوع شركة شحن' using errcode = '22023';
  end if;

  if p_company_id is not null then
    update public.shipping_companies
    set profile_id = p_profile_id,
      name = btrim(p_name),
      phone = nullif(btrim(coalesce(p_phone, '')), ''),
      is_active = coalesce(p_is_active, true),
      classification = nullif(btrim(coalesce(p_classification, '')), ''),
      governorate = nullif(btrim(coalesce(p_governorate, '')), ''),
      district = nullif(btrim(coalesce(p_district, '')), ''),
      minimum_invoice = p_minimum_invoice,
      maximum_invoice = p_maximum_invoice,
      minimum_cartons = p_minimum_cartons,
      maximum_cartons = p_maximum_cartons,
      pricing_method = p_pricing_method,
      is_suspended = v_suspended,
      suspension_ends_at = case when v_suspended then p_suspension_ends_at else null end,
      show_in_app = coalesce(p_show_in_app, true)
    where id = p_company_id
    returning id into v_id;

    if v_id is null then
      raise exception 'شركة الشحن المطلوب تعديلها غير موجودة؛ لم يتم إنشاء سجل بديل' using errcode = 'P0002';
    end if;
  end if;

  if v_id is null and p_profile_id is not null then
    insert into public.shipping_companies(
      profile_id, name, phone, is_active, classification, governorate, district,
      minimum_invoice, maximum_invoice, minimum_cartons, maximum_cartons, pricing_method,
      is_suspended, suspension_ends_at, show_in_app
    )
    values(
      p_profile_id, btrim(p_name), nullif(btrim(coalesce(p_phone, '')), ''),
      coalesce(p_is_active, true), nullif(btrim(coalesce(p_classification, '')), ''),
      nullif(btrim(coalesce(p_governorate, '')), ''), nullif(btrim(coalesce(p_district, '')), ''),
      p_minimum_invoice, p_maximum_invoice, p_minimum_cartons, p_maximum_cartons, p_pricing_method,
      v_suspended, case when v_suspended then p_suspension_ends_at else null end,
      coalesce(p_show_in_app, true)
    )
    on conflict (profile_id) where profile_id is not null
    do update set
      name = excluded.name, phone = excluded.phone, is_active = excluded.is_active,
      classification = excluded.classification, governorate = excluded.governorate,
      district = excluded.district, minimum_invoice = excluded.minimum_invoice,
      maximum_invoice = excluded.maximum_invoice, minimum_cartons = excluded.minimum_cartons,
      maximum_cartons = excluded.maximum_cartons, pricing_method = excluded.pricing_method,
      is_suspended = excluded.is_suspended, suspension_ends_at = excluded.suspension_ends_at,
      show_in_app = excluded.show_in_app
    returning id into v_id;
  end if;

  if p_profile_id is not null then
    update public.profiles
    set is_suspended = v_suspended,
        suspension_ends_at = case when v_suspended then p_suspension_ends_at else null end,
        show_in_app = (coalesce(p_show_in_app, true) and coalesce(p_is_active, true))
    where id = p_profile_id;
  end if;

  if v_id is null then
    insert into public.shipping_companies(
      name, phone, is_active, classification, governorate, district,
      minimum_invoice, maximum_invoice, minimum_cartons, maximum_cartons, pricing_method,
      is_suspended, suspension_ends_at, show_in_app
    )
    values(
      btrim(p_name), nullif(btrim(coalesce(p_phone, '')), ''), coalesce(p_is_active, true),
      nullif(btrim(coalesce(p_classification, '')), ''),
      nullif(btrim(coalesce(p_governorate, '')), ''), nullif(btrim(coalesce(p_district, '')), ''),
      p_minimum_invoice, p_maximum_invoice, p_minimum_cartons, p_maximum_cartons, p_pricing_method,
      v_suspended, case when v_suspended then p_suspension_ends_at else null end,
      coalesce(p_show_in_app, true)
    )
    returning id into v_id;
  end if;

  return (select to_jsonb(sc) from public.shipping_companies sc where sc.id = v_id);
end;
$function$;

revoke all on function public.admin_save_shipping_company_with_availability(uuid, uuid, text, text, boolean, text, text, text, numeric, numeric, integer, integer, text, boolean, timestamptz, boolean) from public, anon;
grant execute on function public.admin_save_shipping_company_with_availability(uuid, uuid, text, text, boolean, text, text, text, numeric, numeric, integer, integer, text, boolean, timestamptz, boolean) to authenticated;
