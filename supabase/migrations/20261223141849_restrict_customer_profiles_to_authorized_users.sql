create schema if not exists private;
create or replace function private.can_view_customer_profile(target uuid)
returns boolean language sql stable security definer set search_path = '' as $f$
  select exists (select 1 from public.profiles me
           where me.id = (select auth.uid()) and me.role in ('admin','management')
             and me.account_status in ('approved','active','مفعل','معتمد'))
      or exists (select 1 from public.supplier_app_customer_directory d
           where d.supplier_id = (select auth.uid()) and d.customer_profile_id = target);
$f$;
revoke all on function private.can_view_customer_profile(uuid) from public, anon;
grant execute on function private.can_view_customer_profile(uuid) to authenticated;
alter policy profiles_public_approved_directory_select on public.profiles
using (account_status = any (array['approved','active','مفعل','معتمد'])
  and role <> all (array['management','admin','platform_admin','super_admin','customer']));
create policy profiles_customer_restricted_select on public.profiles for select to authenticated
using (role = 'customer' and account_status = any (array['approved','active','مفعل','معتمد'])
  and private.can_view_customer_profile(id));
