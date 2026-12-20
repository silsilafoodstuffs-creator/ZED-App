-- Restore company-admin visibility for the shared user administration workspace.
-- Preserve the existing permissive policies: read remains scoped to company members,
-- while insert/update/delete continue to require owner/admin roles.

drop policy if exists erp_scope_guard_erp_users on public.erp_users;
create policy erp_scope_guard_erp_users
on public.erp_users
as restrictive
for all
to authenticated
using (
  public.erp_user_has_company_role(company_id, array['owner','admin']::text[])
  or ((auth_user_id = (select auth.uid())) and is_active = true)
  or ((employee_id is not null) and public.erp_user_can_access_employee_scope(company_id, employee_id))
)
with check (
  public.erp_user_has_company_role(company_id, array['owner','admin']::text[])
  or ((auth_user_id = (select auth.uid())) and is_active = true)
  or ((employee_id is not null) and public.erp_user_can_access_employee_scope(company_id, employee_id))
);

drop policy if exists erp_scope_guard_erp_company_member_profiles on public.erp_company_member_profiles;
create policy erp_scope_guard_erp_company_member_profiles
on public.erp_company_member_profiles
as restrictive
for all
to authenticated
using (
  public.erp_user_has_company_role(company_id, array['owner','admin']::text[])
  or ((branch_id is not null) and public.erp_user_can_access_branch_scope(company_id, branch_id))
)
with check (
  public.erp_user_has_company_role(company_id, array['owner','admin']::text[])
  or ((branch_id is not null) and public.erp_user_can_access_branch_scope(company_id, branch_id))
);
