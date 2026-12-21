-- Synchronize ERP customer/supplier status and commercial terms with linked Silsila profiles.
-- All changes are additive. No RLS policies or Auth settings are changed.
begin;

alter table public.erp_parties
  add column if not exists linked_profile_id uuid null references public.profiles(id) on delete set null,
  add column if not exists is_suspended boolean not null default false,
  add column if not exists suspension_ends_at timestamptz,
  add column if not exists show_in_app boolean not null default true;

create index if not exists erp_parties_linked_profile_id_idx
  on public.erp_parties(linked_profile_id)
  where linked_profile_id is not null;

alter table public.profiles
  add column if not exists minimum_invoice numeric,
  add column if not exists maximum_invoice numeric,
  add column if not exists minimum_cartons integer,
  add column if not exists maximum_cartons integer,
  add column if not exists customer_credit_preference text,
  add column if not exists is_suspended boolean not null default false,
  add column if not exists suspension_ends_at timestamptz,
  add column if not exists show_in_app boolean not null default true;

alter table public.supplier_details
  add column if not exists minimum_invoice numeric,
  add column if not exists maximum_invoice numeric,
  add column if not exists price_policy text not null default 'fixed',
  add column if not exists accepts_negotiation boolean not null default false,
  add column if not exists is_active boolean not null default true,
  add column if not exists is_suspended boolean not null default false,
  add column if not exists suspension_ends_at timestamptz,
  add column if not exists show_in_app boolean not null default true;

create or replace function public.admin_sync_party_app_availability(
  p_company_id uuid,
  p_party_id uuid,
  p_is_active boolean,
  p_is_suspended boolean,
  p_suspension_ends_at timestamptz,
  p_show_in_app boolean,
  p_minimum_invoice numeric,
  p_maximum_invoice numeric,
  p_minimum_cartons integer,
  p_maximum_cartons integer,
  p_price_policy text,
  p_customer_credit_preference text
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
  v_price_policy text := coalesce(p_price_policy, 'fixed');
  v_credit_preference text := coalesce(p_customer_credit_preference, 'cash_only');
begin
  if auth.uid() is null or not exists (
    select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin'
  ) then
    raise exception 'هذه العملية متاحة لإدارة النشاط فقط' using errcode = '42501';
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
  if v_price_policy not in ('fixed', 'negotiable') then
    raise exception 'سياسة السعر غير صحيحة' using errcode = '22023';
  end if;
  if v_credit_preference not in ('simple_credit', 'cash_only') then
    raise exception 'تفضيل السداد غير صحيح' using errcode = '22023';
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
        show_in_app = (v_show and v_active),
        minimum_invoice = p_minimum_invoice,
        maximum_invoice = p_maximum_invoice,
        minimum_cartons = p_minimum_cartons,
        maximum_cartons = p_maximum_cartons,
        customer_credit_preference = v_credit_preference
    where id = v_profile_id;

    if v_party_kind in ('supplier', 'both') then
      update public.supplier_details
      set is_active = v_active,
          is_suspended = v_suspended,
          suspension_ends_at = case when v_suspended then p_suspension_ends_at else null end,
          show_in_app = (v_show and v_active),
          minimum_invoice = p_minimum_invoice,
          maximum_invoice = p_maximum_invoice,
          price_policy = v_price_policy,
          accepts_negotiation = (v_price_policy = 'negotiable')
      where supplier_id = v_profile_id;
    end if;
  end if;

  return jsonb_build_object(
    'party_id', p_party_id,
    'linked_profile_id', v_profile_id,
    'is_active', v_active,
    'is_suspended', v_suspended,
    'suspension_ends_at', case when v_suspended then p_suspension_ends_at else null end,
    'show_in_app', v_show and v_active,
    'minimum_invoice', p_minimum_invoice,
    'maximum_invoice', p_maximum_invoice,
    'minimum_cartons', p_minimum_cartons,
    'maximum_cartons', p_maximum_cartons,
    'price_policy', v_price_policy,
    'customer_credit_preference', v_credit_preference
  );
end;
$function$;

revoke all on function public.admin_sync_party_app_availability(uuid, uuid, boolean, boolean, timestamptz, boolean, numeric, numeric, integer, integer, text, text) from public, anon;
grant execute on function public.admin_sync_party_app_availability(uuid, uuid, boolean, boolean, timestamptz, boolean, numeric, numeric, integer, integer, text, text) to authenticated;

comment on function public.admin_sync_party_app_availability(uuid, uuid, boolean, boolean, timestamptz, boolean, numeric, numeric, integer, integer, text, text)
is 'Synchronizes active state, temporary suspension, app visibility and commercial terms for ERP suppliers/customers and linked marketplace profiles.';

commit;
