-- Company owners and administrators may manage the shared shipping directory.
-- The directory is global (shipping_companies has no company_id), so access is
-- granted only to active owner/admin memberships or platform administrators.
create or replace function public.erp_user_can_manage_shipping_directory()
returns boolean
language sql
stable
security definer
set search_path = ''
set row_security = 'off'
as $function$
  select (select auth.uid()) is not null and (
    exists (
      select 1 from public.profiles p
      where p.id = (select auth.uid()) and p.role = 'admin'
    )
    or exists (
      select 1 from public.erp_company_members m
      where m.user_id = (select auth.uid())
        and m.is_active = true
        and lower(btrim(coalesce(m.member_role, ''))) in
          ('owner','admin','مالك المنشأة','مدير النظام','مسؤول النظام')
    )
    or exists (
      select 1
      from public.erp_users u
      join public.erp_user_types t on t.id = u.user_type_id and t.company_id = u.company_id
      where u.auth_user_id = (select auth.uid())
        and u.is_active = true
        and t.is_active = true
        and lower(btrim(coalesce(t.name_ar,''))) in
          ('admin','administrator','ادمن','أدمن','مدير النظام','مسؤول النظام')
    )
  );
$function$;

revoke all on function public.erp_user_can_manage_shipping_directory() from public, anon;
grant execute on function public.erp_user_can_manage_shipping_directory() to authenticated;

-- Admin controls for shipping-company temporary suspension and app visibility.
-- This is additive and uses the availability columns introduced by the shared migration.
begin;

create or replace function public.admin_list_shipping_companies_with_availability()
returns table(
  id uuid, profile_id uuid, name text, phone text, is_active boolean, created_at timestamptz,
  classification text, governorate text, district text, minimum_invoice numeric, maximum_invoice numeric,
  minimum_cartons integer, maximum_cartons integer, pricing_method text,
  is_suspended boolean, suspension_ends_at timestamptz, show_in_app boolean
)
language plpgsql
security definer
set search_path to 'public'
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
  order by sc.name
  limit 500;
end;
$function$;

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
set search_path to 'public'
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

revoke all on function public.admin_list_shipping_companies_with_availability() from public, anon;
grant execute on function public.admin_list_shipping_companies_with_availability() to authenticated;
revoke all on function public.admin_save_shipping_company_with_availability(uuid, uuid, text, text, boolean, text, text, text, numeric, numeric, integer, integer, text, boolean, timestamptz, boolean) from public, anon;
grant execute on function public.admin_save_shipping_company_with_availability(uuid, uuid, text, text, boolean, text, text, text, numeric, numeric, integer, integer, text, boolean, timestamptz, boolean) to authenticated;

comment on function public.admin_save_shipping_company_with_availability(uuid, uuid, text, text, boolean, text, text, text, numeric, numeric, integer, integer, text, boolean, timestamptz, boolean)
is 'Owner/admin shipping-directory trade terms, activity, temporary suspension and app visibility controls.';

commit;

notify pgrst, 'reload schema';
