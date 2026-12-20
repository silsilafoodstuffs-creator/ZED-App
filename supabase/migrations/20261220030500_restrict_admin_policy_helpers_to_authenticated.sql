-- Keep the SECURITY DEFINER authorization helpers callable only by signed-in users.
revoke all on function public.erp_user_is_company_admin(uuid) from anon, public;
revoke all on function public.erp_admin_permission_policy_enabled(uuid,text) from anon, public;
revoke all on function public.erp_admin_can_change_permission_target(uuid,uuid) from anon, public;
grant execute on function public.erp_user_is_company_admin(uuid) to authenticated;
grant execute on function public.erp_admin_permission_policy_enabled(uuid,text) to authenticated;
grant execute on function public.erp_admin_can_change_permission_target(uuid,uuid) to authenticated;
