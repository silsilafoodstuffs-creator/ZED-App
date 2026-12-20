-- Let an active company admin manage media owned by ERP users in the same company.
-- User IDs shared across multiple companies are excluded because these buckets do not encode company_id in the object path.
create policy silsila_company_admin_media_full_access
on storage.objects
as permissive
for all
to authenticated
using (
  bucket_id = any(array['products','offers','stories','profiles','supplier-offers']::text[])
  and exists (
    select 1 from public.erp_users u
    where u.auth_user_id::text = (storage.foldername(objects.name))[1]
      and u.is_active = true
      and public.erp_user_is_company_admin(u.company_id)
      and not exists (
        select 1 from public.erp_users other_company_user
        where other_company_user.auth_user_id = u.auth_user_id
          and other_company_user.is_active = true
          and other_company_user.company_id <> u.company_id
      )
  )
)
with check (
  bucket_id = any(array['products','offers','stories','profiles','supplier-offers']::text[])
  and exists (
    select 1 from public.erp_users u
    where u.auth_user_id::text = (storage.foldername(objects.name))[1]
      and u.is_active = true
      and public.erp_user_is_company_admin(u.company_id)
      and not exists (
        select 1 from public.erp_users other_company_user
        where other_company_user.auth_user_id = u.auth_user_id
          and other_company_user.is_active = true
          and other_company_user.company_id <> u.company_id
      )
  )
);
