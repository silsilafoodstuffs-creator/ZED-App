-- Dual commercial roles for ERP parties and explicit supplier/customer relationships.
-- Additive only: existing party IDs, documents, journals, and balances are preserved.

alter table public.erp_parties
  add column if not exists can_be_customer boolean not null default false,
  add column if not exists can_be_supplier boolean not null default false;

update public.erp_parties
set can_be_customer = (party_kind in ('customer','both')),
    can_be_supplier = (party_kind in ('supplier','both'))
where can_be_customer = false or can_be_supplier = false;

create table if not exists public.erp_party_trade_relationships (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null,
  supplier_party_id uuid not null references public.erp_parties(id) on delete restrict,
  customer_party_id uuid not null references public.erp_parties(id) on delete restrict,
  is_active boolean not null default true,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint erp_party_trade_relationships_distinct_parties check (supplier_party_id <> customer_party_id),
  constraint erp_party_trade_relationships_unique_pair unique (company_id, supplier_party_id, customer_party_id)
);

create index if not exists erp_party_trade_relationships_supplier_idx
  on public.erp_party_trade_relationships(company_id, supplier_party_id, is_active);
create index if not exists erp_party_trade_relationships_customer_idx
  on public.erp_party_trade_relationships(company_id, customer_party_id, is_active);

alter table public.erp_party_trade_relationships enable row level security;
grant select, insert, update, delete on public.erp_party_trade_relationships to authenticated;

drop policy if exists erp_party_trade_relationships_select_member on public.erp_party_trade_relationships;
create policy erp_party_trade_relationships_select_member
  on public.erp_party_trade_relationships for select to authenticated
  using (public.erp_user_can_access_company(company_id));

drop policy if exists erp_party_trade_relationships_insert_operator on public.erp_party_trade_relationships;
create policy erp_party_trade_relationships_insert_operator
  on public.erp_party_trade_relationships for insert to authenticated
  with check (public.erp_user_has_company_role(company_id, array['owner','admin','manager','operator','accountant']::text[]));

drop policy if exists erp_party_trade_relationships_update_operator on public.erp_party_trade_relationships;
create policy erp_party_trade_relationships_update_operator
  on public.erp_party_trade_relationships for update to authenticated
  using (public.erp_user_has_company_role(company_id, array['owner','admin','manager','operator','accountant']::text[]))
  with check (public.erp_user_has_company_role(company_id, array['owner','admin','manager','operator','accountant']::text[]));

drop policy if exists erp_party_trade_relationships_delete_operator on public.erp_party_trade_relationships;
create policy erp_party_trade_relationships_delete_operator
  on public.erp_party_trade_relationships for delete to authenticated
  using (public.erp_user_has_company_role(company_id, array['owner','admin','manager','operator','accountant']::text[]));

create or replace function public.zed_validate_party_trade_relationship()
returns trigger
language plpgsql
set search_path = public
as $$
declare
  v_supplier_company uuid;
  v_customer_company uuid;
  v_can_supply boolean;
  v_can_buy boolean;
begin
  select company_id, can_be_supplier
    into v_supplier_company, v_can_supply
  from public.erp_parties
  where id = new.supplier_party_id;

  select company_id, can_be_customer
    into v_customer_company, v_can_buy
  from public.erp_parties
  where id = new.customer_party_id;

  if v_supplier_company is null or v_customer_company is null
     or v_supplier_company <> new.company_id
     or v_customer_company <> new.company_id then
    raise exception 'طرفا العلاقة التجارية يجب أن يتبعا المنشأة نفسها.';
  end if;
  if not coalesce(v_can_supply,false) then
    raise exception 'الطرف المحدد ليس مسموحًا له بالعمل كمورد.';
  end if;
  if not coalesce(v_can_buy,false) then
    raise exception 'الطرف المحدد ليس مسموحًا له بالعمل كعميل.';
  end if;
  if new.supplier_party_id = new.customer_party_id then
    raise exception 'لا يمكن إنشاء علاقة تجارية بين الطرف ونفسه.';
  end if;
  new.updated_at := now();
  return new;
end;
$$;

drop trigger if exists trg_zed_validate_party_trade_relationship on public.erp_party_trade_relationships;
create trigger trg_zed_validate_party_trade_relationship
before insert or update on public.erp_party_trade_relationships
for each row execute function public.zed_validate_party_trade_relationship();
