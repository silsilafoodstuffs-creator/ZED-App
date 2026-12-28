-- List only Silsila public-ad objects belonging to a company managed by the caller.
-- Uses a narrowly scoped SECURITY DEFINER read instead of widening Storage RLS.
create or replace function public.erp_list_company_silsila_ad_files(p_company_id uuid)
returns table(name text, mime_type text, size bigint)
language plpgsql
stable
security definer
set search_path = ''
set row_security = 'off'
as $function$
begin
  if auth.uid() is null then
    raise exception 'يجب تسجيل الدخول' using errcode = '42501';
  end if;

  if p_company_id is null
     or not public.erp_user_has_company_role(p_company_id, array['owner','admin']::text[]) then
    raise exception 'عرض ملفات إعلانات المنشأة متاح للمالك أو مدير النظام فقط' using errcode = '42501';
  end if;

  return query
  select
    substring(o.name from char_length(p_company_id::text) + 2),
    coalesce(nullif(o.metadata ->> 'mimetype', ''), 'application/octet-stream'),
    case when coalesce(o.metadata ->> 'size', '') ~ '^[0-9]+$'
      then (o.metadata ->> 'size')::bigint else null end
  from storage.objects o
  join public.erp_managed_apps a
    on a.id::text = (storage.foldername(o.name))[2]
   and a.company_id = p_company_id
   and a.app_key = 'silsila'
  where o.bucket_id = 'silsila-public-ads'
    and (storage.foldername(o.name))[1] = p_company_id::text
    and (storage.foldername(o.name))[3] = any(array['banner_ad','popup_ad','intro_ad']::text[])
  order by o.name;
end;
$function$;

revoke all on function public.erp_list_company_silsila_ad_files(uuid) from public, anon;
grant execute on function public.erp_list_company_silsila_ad_files(uuid) to authenticated;
comment on function public.erp_list_company_silsila_ad_files(uuid) is
'Lists only Silsila public-ad object paths and safe metadata for an authenticated owner/admin of the specified company. Does not change Storage RLS policies or expose user media.';
