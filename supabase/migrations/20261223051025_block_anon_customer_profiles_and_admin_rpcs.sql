alter policy profiles_public_approved_directory_select on public.profiles
using (
  account_status = any (array['approved','active','مفعل','معتمد'])
  and role <> all (array['management','admin','platform_admin','super_admin'])
  and (role <> 'customer' or (select auth.uid()) is not null)
);
grant execute on function public.admin_list_shipping_companies_with_terms() to authenticated;
grant execute on function public.admin_save_shipping_company_with_terms(uuid,uuid,text,text,boolean,text,text,text,numeric,numeric,integer,integer,text) to authenticated;
revoke execute on function public.admin_list_shipping_companies_with_terms() from public, anon;
revoke execute on function public.admin_save_shipping_company_with_terms(uuid,uuid,text,text,boolean,text,text,text,numeric,numeric,integer,integer,text) from public, anon;
