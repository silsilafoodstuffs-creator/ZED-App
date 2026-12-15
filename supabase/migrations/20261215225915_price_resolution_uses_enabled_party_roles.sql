-- Price resolution must validate the enabled role, not the party's original directory classification.
do $migration$
declare
  v_signature regprocedure;
  v_definition text;
  v_updated text;
  v_sale_old text;
  v_purchase_old text;
begin
  foreach v_signature in array array[
    'public.erp_resolve_item_price(uuid,uuid,text,numeric,uuid,date)'::regprocedure,
    'public.erp_resolve_item_price(uuid,uuid,text,numeric,uuid,date,uuid)'::regprocedure
  ]
  loop
    v_definition := pg_get_functiondef(v_signature);
    v_updated := v_definition;
    v_sale_old := $old$if p_price_kind = 'sale' and v_party_kind not in ('customer','both') then$old$;
    if position(v_sale_old in v_updated) > 0 then
      v_updated := replace(v_updated,v_sale_old,$new$if p_price_kind = 'sale' and not exists (
      select 1 from public.erp_parties p
      where p.id = p_party_id and p.company_id = p_company_id and p.can_be_customer
    ) then$new$);
    end if;
    v_sale_old := $old$if p_price_kind='sale' and v_party_kind not in ('customer','both') then$old$;
    if position(v_sale_old in v_updated) > 0 then
      v_updated := replace(v_updated,v_sale_old,$new$if p_price_kind='sale' and not exists (
      select 1 from public.erp_parties p
      where p.id = p_party_id and p.company_id = p_company_id and p.can_be_customer
    ) then$new$);
    end if;
    v_purchase_old := $old$elsif p_price_kind = 'purchase' and v_party_kind not in ('supplier','both') then$old$;
    if position(v_purchase_old in v_updated) > 0 then
      v_updated := replace(v_updated,v_purchase_old,$new$elsif p_price_kind = 'purchase' and not exists (
      select 1 from public.erp_parties p
      where p.id = p_party_id and p.company_id = p_company_id and p.can_be_supplier
    ) then$new$);
    end if;
    v_purchase_old := $old$elsif p_price_kind='purchase' and v_party_kind not in ('supplier','both') then$old$;
    if position(v_purchase_old in v_updated) > 0 then
      v_updated := replace(v_updated,v_purchase_old,$new$elsif p_price_kind='purchase' and not exists (
      select 1 from public.erp_parties p
      where p.id = p_party_id and p.company_id = p_company_id and p.can_be_supplier
    ) then$new$);
    end if;
    if v_updated = v_definition then
      raise exception 'لم يتم العثور على شروط أدوار الأطراف في الدالة %؛ أوقف التحديث للمراجعة.',v_signature;
    end if;
    execute v_updated;
  end loop;
end;
$migration$;
