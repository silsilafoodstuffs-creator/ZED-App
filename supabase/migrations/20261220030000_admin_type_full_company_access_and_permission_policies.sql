-- Company-scoped administrator privilege model.
create or replace function public.erp_user_is_company_admin(p_company_id uuid)
returns boolean language sql stable security definer
set search_path = '' set row_security = 'off'
as $function$
  select p_company_id is not null and (select auth.uid()) is not null
    and exists (
      select 1 from public.erp_users u
      join public.erp_user_types t on t.id=u.user_type_id and t.company_id=u.company_id
      where u.company_id=p_company_id and u.auth_user_id=(select auth.uid())
        and u.is_active=true and t.is_active=true
        and lower(btrim(coalesce(t.name_ar,''))) in
          ('admin','administrator','ادمن','أدمن','مدير النظام','مسؤول النظام')
    );
$function$;

create or replace function public.erp_user_has_company_role(p_company_id uuid,p_allowed_roles text[])
returns boolean language sql stable security definer
set search_path = '' set row_security = 'off'
as $function$
  select p_company_id is not null and coalesce(array_length(p_allowed_roles,1),0)>0
    and (
      exists(select 1 from public.erp_company_members m
        where m.company_id=p_company_id and m.user_id=(select auth.uid())
          and m.is_active=true and m.member_role=any(p_allowed_roles))
      or (p_allowed_roles && array['admin','ادمن','أدمن','مدير النظام','مسؤول النظام']::text[]
          and public.erp_user_is_company_admin(p_company_id))
    );
$function$;

create or replace function public.erp_user_can_access_company(p_company_id uuid)
returns boolean language sql stable security definer
set search_path = '' set row_security = 'off'
as $function$
  select p_company_id is not null and (
    exists(select 1 from public.erp_company_members m
      where m.company_id=p_company_id and m.user_id=(select auth.uid()) and m.is_active=true)
    or public.erp_user_is_company_admin(p_company_id)
  );
$function$;

create or replace function public.erp_admin_permission_policy_enabled(p_company_id uuid,p_policy_key text)
returns boolean language sql stable security definer
set search_path = '' set row_security = 'off'
as $function$
  select exists(
    select 1 from public.erp_users u
    join public.erp_user_types t on t.id=u.user_type_id and t.company_id=u.company_id
    join public.erp_program_policies p on p.company_id=u.company_id and p.policy_key=p_policy_key
    where u.company_id=p_company_id and u.auth_user_id=(select auth.uid())
      and u.is_active=true and t.is_active=true
      and lower(btrim(coalesce(t.name_ar,''))) in
        ('admin','administrator','ادمن','أدمن','مدير النظام','مسؤول النظام')
      and p.is_enabled=true
      and (p.apply_to_all=true or coalesce(p.user_ids,'[]'::jsonb) ? u.id::text)
  );
$function$;

create or replace function public.erp_admin_can_change_permission_target(p_company_id uuid,p_target_user_id uuid)
returns boolean language plpgsql stable security definer
set search_path = '' set row_security = 'off'
as $function$
declare v_self_target boolean;
begin
  if auth.uid() is null or p_company_id is null or p_target_user_id is null then return false; end if;
  if not public.erp_user_is_company_admin(p_company_id) then
    return public.erp_user_has_company_role(p_company_id,array['owner','admin']::text[]);
  end if;
  select (p_target_user_id=auth.uid() or p_target_user_id=u.id)
    into v_self_target
  from public.erp_users u
  where u.company_id=p_company_id and u.auth_user_id=auth.uid() and u.is_active=true
  limit 1;
  if coalesce(v_self_target,false) then
    return public.erp_admin_permission_policy_enabled(p_company_id,'admin.permissions.self');
  end if;
  return public.erp_admin_permission_policy_enabled(p_company_id,'admin.permissions.others');
end;
$function$;

revoke all on function public.erp_user_is_company_admin(uuid) from public;
revoke all on function public.erp_admin_permission_policy_enabled(uuid,text) from public;
revoke all on function public.erp_admin_can_change_permission_target(uuid,uuid) from public;
grant execute on function public.erp_user_is_company_admin(uuid) to authenticated;
grant execute on function public.erp_admin_permission_policy_enabled(uuid,text) to authenticated;
grant execute on function public.erp_admin_can_change_permission_target(uuid,uuid) to authenticated;

-- Grant company-scoped admin access, while preserving the owner-membership table,
-- permission controls, credential vault and historical recovery snapshots.
do $$
declare r record;
begin
  for r in
    select c.relname from pg_class c join pg_namespace n on n.oid=c.relnamespace
    where n.nspname='public' and c.relkind='r' and c.relrowsecurity=true
      and exists(select 1 from information_schema.columns x
        where x.table_schema='public' and x.table_name=c.relname and x.column_name='company_id')
      and c.relname not in (
        'erp_api_credentials','erp_company_members','erp_user_permissions','erp_user_permission_matrix',
        'erp_item_categories_archive_20261028','erp_item_categories_pre_activity_recode_20261118',
        'erp_item_categories_pre_recovery_20261118','erp_item_category_assignments_backup_20261028'
      )
  loop
    if not exists(select 1 from pg_policies p where p.schemaname='public'
      and p.tablename=r.relname and p.policyname='erp_admin_type_full_access') then
      execute format(
        'create policy %I on public.%I as permissive for all to authenticated using (public.erp_user_is_company_admin(company_id)) with check (public.erp_user_is_company_admin(company_id))',
        'erp_admin_type_full_access',r.relname);
    end if;
  end loop;
end;
$$;

-- Bypass restrictive company/branch/employee/project/warehouse scope guards for admin type.
do $$
declare r record; v_sql text; v_using text; v_check text;
begin
  for r in
    select p.polname,c.relname,
      pg_get_expr(p.polqual,p.polrelid) as using_expr,
      pg_get_expr(p.polwithcheck,p.polrelid) as check_expr
    from pg_policy p join pg_class c on c.oid=p.polrelid
    join pg_namespace n on n.oid=c.relnamespace
    where n.nspname='public' and p.polpermissive=false
      and exists(select 1 from information_schema.columns x
        where x.table_schema='public' and x.table_name=c.relname and x.column_name='company_id')
  loop
    v_using:=case when r.using_expr is null then null
      else 'public.erp_user_is_company_admin(company_id) OR ('||r.using_expr||')' end;
    v_check:=case when r.check_expr is null then null
      else 'public.erp_user_is_company_admin(company_id) OR ('||r.check_expr||')' end;
    v_sql:=format('alter policy %I on public.%I',r.polname,r.relname);
    if v_using is not null then v_sql:=v_sql||' using ('||v_using||')'; end if;
    if v_check is not null then v_sql:=v_sql||' with check ('||v_check||')'; end if;
    execute v_sql;
  end loop;
end;
$$;

alter policy erp_program_policies_manager_write on public.erp_program_policies
using (public.erp_user_has_company_role(company_id,array['owner','admin']::text[]))
with check (public.erp_user_has_company_role(company_id,array['owner','admin']::text[]));

alter policy erp_user_permission_matrix_admin_insert on public.erp_user_permission_matrix
with check (public.erp_admin_can_change_permission_target(company_id,user_id));
alter policy erp_user_permission_matrix_admin_update on public.erp_user_permission_matrix
using (public.erp_admin_can_change_permission_target(company_id,user_id))
with check (public.erp_admin_can_change_permission_target(company_id,user_id));
alter policy erp_user_permission_matrix_admin_delete on public.erp_user_permission_matrix
using (public.erp_admin_can_change_permission_target(company_id,user_id));

alter policy erp_user_permissions_member_insert on public.erp_user_permissions
with check (public.erp_admin_can_change_permission_target(company_id,user_id));
alter policy erp_user_permissions_member_update on public.erp_user_permissions
using (public.erp_admin_can_change_permission_target(company_id,user_id))
with check (public.erp_admin_can_change_permission_target(company_id,user_id));
alter policy erp_user_permissions_member_select on public.erp_user_permissions
using (public.erp_user_has_company_role(company_id,array['owner','admin']::text[]));
create policy erp_user_permissions_admin_delete on public.erp_user_permissions
as permissive for delete to authenticated
using (public.erp_admin_can_change_permission_target(company_id,user_id));

insert into public.erp_program_policies
(company_id,policy_code,policy_key,category,name_ar,name_en,is_enabled,apply_to_all,user_ids,policy_value,is_mandatory,updated_at)
select c.id,v.policy_code,v.policy_key,'عامة',v.name_ar,v.name_en,true,false,
  coalesce((
    select jsonb_agg(u.id::text order by u.id)
    from public.erp_users u
    join public.erp_user_types t on t.id=u.user_type_id and t.company_id=u.company_id
    where u.company_id=c.id and u.is_active=true and t.is_active=true
      and lower(btrim(coalesce(t.name_ar,''))) in
        ('admin','administrator','ادمن','أدمن','مدير النظام','مسؤول النظام')
  ),'[]'::jsonb),
  'مفعّلة للأدمن فقط',false,now()
from public.erp_companies c
cross join (values
 ('Pol195','admin.permissions.self','السماح للأدمن بتغيير صلاحياته لنفسه','Allow admin to change own permissions'),
 ('Pol196','admin.permissions.others','السماح للأدمن بتغيير صلاحيات المستخدمين الآخرين','Allow admin to change other users permissions')
) as v(policy_code,policy_key,name_ar,name_en)
where c.id='47278c99-7743-4dd4-9ce6-d11f28e02504'
on conflict(company_id,policy_key) do update
set is_enabled=true,apply_to_all=false,user_ids=excluded.user_ids,
    policy_value=excluded.policy_value,updated_at=now();
