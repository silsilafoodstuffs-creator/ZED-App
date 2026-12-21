-- Keep ERP supplier/customer availability controls synchronized with linked Silsila app profiles.
-- No RLS or Auth policies are changed.
begin;

alter table public.erp_parties
  add column if not exists linked_profile_id uuid null
  references public.profiles(id) on delete set null;

create index if not exists erp_parties_linked_profile_id_idx
  on public.erp_parties(linked_profile_id)
  where linked_profile_id is not null;

create or replace function public.admin_sync_party_app_availability(
  p_company_id uuid,
  p_party_id uuid,
  p_is_active boolean,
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
  v_profile_id uuid;
  v_party_kind text;
  v_active boolean := coalesce(p_is_active, true);
  v_suspended boolean := coalesce(p_is_suspended, false);
  v_show boolean := coalesce(p_show_in_app, true);
begin
  if auth.uid() is null or not exists (
    select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin'
  ) then
    raise exception 'هذه العملية متاحة لإدارة النشاط فقط' using errcode = '42501';
  end if;

  select ep.linked_profile_id, ep.party_kind
    into v_profile_id, v_party_kind
  from public.erp_parties ep
  where ep.id = p_party_id and ep.company_id = p_company_id
  for update;

  if not found then
    raise exception 'ملف العميل أو المورد غير موجود داخل المنشأة' using errcode = 'P0002';
  end if;

  update public.erp_parties
  set is_active = v_active,
      is_suspended = v_suspended,
      suspension_ends_at = case when v_suspended then p_suspension_ends_at else null end,
      show_in_app = v_show
  where id = p_party_id and company_id = p_company_id;

  if v_profile_id is not null then
    update public.profiles
    set is_suspended = v_suspended,
        suspension_ends_at = case when v_suspended then p_suspension_ends_at else null end,
        show_in_app = (v_show and v_active)
    where id = v_profile_id;

    if v_party_kind in ('supplier', 'both') then
      update public.supplier_details
      set is_active = v_active,
          is_suspended = v_suspended,
          suspension_ends_at = case when v_suspended then p_suspension_ends_at else null end,
          show_in_app = (v_show and v_active)
      where supplier_id = v_profile_id;
    end if;
  end if;

  return jsonb_build_object(
    'party_id', p_party_id,
    'linked_profile_id', v_profile_id,
    'is_active', v_active,
    'is_suspended', v_suspended,
    'suspension_ends_at', case when v_suspended then p_suspension_ends_at else null end,
    'show_in_app', v_show and v_active
  );
end;
$function$;

revoke all on function public.admin_sync_party_app_availability(uuid, uuid, boolean, boolean, timestamptz, boolean) from public, anon;
grant execute on function public.admin_sync_party_app_availability(uuid, uuid, boolean, boolean, timestamptz, boolean) to authenticated;

comment on function public.admin_sync_party_app_availability(uuid, uuid, boolean, boolean, timestamptz, boolean)
is 'Synchronizes active, temporary suspension and app visibility for an ERP supplier/customer and its linked marketplace profile.';

commit;
