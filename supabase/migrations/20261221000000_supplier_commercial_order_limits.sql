-- Supplier trade terms shared by ZED ERP and the Silsila supplier directory.
-- Additive only: existing supplier records and security policies are preserved.
alter table public.erp_parties
  add column if not exists minimum_cartons integer
    check (minimum_cartons is null or minimum_cartons >= 0),
  add column if not exists maximum_cartons integer
    check (maximum_cartons is null or maximum_cartons >= 0);

alter table public.supplier_details
  add column if not exists minimum_cartons integer
    check (minimum_cartons is null or minimum_cartons >= 0),
  add column if not exists maximum_cartons integer
    check (maximum_cartons is null or maximum_cartons >= 0);

create or replace view public.supplier_directory as
select
  p.id,
  p.full_name,
  p.activity_type,
  coalesce(sd.classification, p.supplier_type) as supplier_type,
  p.governorate,
  p.district,
  p.account_status,
  coalesce(sd.minimum_invoice, sd.min_invoice, sd.minimum_order_amount) as minimum_invoice,
  sd.maximum_invoice,
  sd.minimum_cartons,
  sd.maximum_cartons,
  coalesce(sd.price_policy, sd.pricing_policy,
    case when coalesce(sd.accepts_negotiation, true) then 'negotiable' else 'fixed' end) as price_policy,
  coalesce(sd.accepts_negotiation,
    coalesce(sd.price_policy, sd.pricing_policy, 'negotiable') = 'negotiable') as accepts_negotiation,
  p.id as rating_profile_id
from public.profiles p
left join public.supplier_details sd on sd.user_id = p.id
where p.role = 'supplier'
  and p.account_status = any (array['approved','active','مفعل','معتمد'])
union all
select
  e.id,
  e.party_name as full_name,
  a.name as activity_type,
  e.business_classification as supplier_type,
  e.governorate,
  e.district,
  'active'::text as account_status,
  e.minimum_invoice,
  e.maximum_invoice,
  e.minimum_cartons,
  e.maximum_cartons,
  e.price_policy,
  (e.price_policy = 'negotiable') as accepts_negotiation,
  coalesce(e.linked_profile_id, e.id) as rating_profile_id
from public.erp_parties e
join public.activity_types a on a.code = e.activity_code and a.is_active = true
where e.party_kind = any (array['supplier','both'])
  and e.is_active = true
  and e.is_demo_data = false
  and not exists (
    select 1
    from public.profiles p
    where p.role = 'supplier'
      and lower(trim(p.full_name)) = lower(trim(e.party_name))
      and p.account_status = any (array['approved','active','مفعل','معتمد'])
  );
