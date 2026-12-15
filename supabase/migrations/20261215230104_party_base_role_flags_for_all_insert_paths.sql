-- Keep the original directory role enabled for every inserted or reclassified party.
-- The optional opposite role remains controlled only by its checkbox.
create or replace function public.zed_sync_party_base_role_flags()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.party_kind = 'customer' then
    new.can_be_customer := true;
  elsif new.party_kind = 'supplier' then
    new.can_be_supplier := true;
  elsif new.party_kind = 'both' then
    new.can_be_customer := true;
    new.can_be_supplier := true;
  end if;
  return new;
end;
$$;

drop trigger if exists a_erp_parties_base_role_flags on public.erp_parties;
create trigger a_erp_parties_base_role_flags
before insert or update of party_kind on public.erp_parties
for each row execute function public.zed_sync_party_base_role_flags();
