-- Preserve relationship history but deactivate links when a party loses the corresponding role.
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
  select company_id, can_be_supplier into v_supplier_company, v_can_supply
  from public.erp_parties where id = new.supplier_party_id;
  select company_id, can_be_customer into v_customer_company, v_can_buy
  from public.erp_parties where id = new.customer_party_id;

  if v_supplier_company is null or v_customer_company is null
     or v_supplier_company <> new.company_id
     or v_customer_company <> new.company_id then
    raise exception 'طرفا العلاقة التجارية يجب أن يتبعا المنشأة نفسها.';
  end if;
  if new.is_active and not coalesce(v_can_supply,false) then
    raise exception 'الطرف المحدد ليس مسموحًا له بالعمل كمورد.';
  end if;
  if new.is_active and not coalesce(v_can_buy,false) then
    raise exception 'الطرف المحدد ليس مسموحًا له بالعمل كعميل.';
  end if;
  if new.supplier_party_id = new.customer_party_id then
    raise exception 'لا يمكن إنشاء علاقة تجارية بين الطرف ونفسه.';
  end if;
  new.updated_at := now();
  return new;
end;
$$;

create or replace function public.zed_deactivate_party_trade_relationships_on_role_change()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  update public.erp_party_trade_relationships
  set is_active = false, updated_at = now()
  where company_id = new.company_id
    and is_active = true
    and (
      (supplier_party_id = new.id and not new.can_be_supplier)
      or
      (customer_party_id = new.id and not new.can_be_customer)
    );
  return new;
end;
$$;

drop trigger if exists trg_zed_deactivate_party_trade_relationships_on_role_change on public.erp_parties;
create trigger trg_zed_deactivate_party_trade_relationships_on_role_change
after update of can_be_customer, can_be_supplier on public.erp_parties
for each row
when (old.can_be_customer is distinct from new.can_be_customer
   or old.can_be_supplier is distinct from new.can_be_supplier)
execute function public.zed_deactivate_party_trade_relationships_on_role_change();
