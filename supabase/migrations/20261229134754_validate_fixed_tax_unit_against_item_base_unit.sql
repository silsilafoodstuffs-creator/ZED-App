create or replace function public.erp_items_apply_tax_treatment()
returns trigger
language plpgsql
set search_path=public,pg_temp
as $$
declare
 v_activity_code text;
 v_class public.erp_tax_treatment_classes%rowtype;
 v_base_unit text;
begin
 if new.category_id is null then
  if new.tax_classification_id is not null then
   raise exception 'A tax treatment class requires an item category' using errcode='23514';
  end if;
  return new;
 end if;
 select c.activity_code into v_activity_code
 from public.erp_item_categories c
 where c.id=new.category_id and c.company_id=new.company_id and c.is_active=true;
 if v_activity_code is null then
  raise exception 'The item category is unavailable for this company' using errcode='23503';
 end if;
 if new.tax_classification_id is null then
  select m.tax_classification_id into new.tax_classification_id
  from public.erp_tax_treatment_category_map m
  where m.company_id=new.company_id and m.category_id=new.category_id;
 end if;
 if new.tax_classification_id is null then
  select t.id into new.tax_classification_id
  from public.erp_tax_treatment_classes t
  where t.company_id=new.company_id and t.activity_code=v_activity_code
   and t.tax_code='TXC'||substring(v_activity_code from '[0-9]+')||'001'
   and t.is_active=true;
 end if;
 select * into v_class
 from public.erp_tax_treatment_classes t
 where t.id=new.tax_classification_id and t.company_id=new.company_id
  and t.activity_code=v_activity_code and t.is_active=true;
 if not found then
  raise exception 'No valid tax treatment class is configured for this item category and activity' using errcode='23503';
 end if;
 v_base_unit:=lower(coalesce(new.base_unit,''));
 if v_class.table_tax_amount>0 and v_class.collection_unit='kg'
   and v_base_unit not in ('كجم','كيلوجرام','كيلو جرام','kg') then
  raise exception 'Fixed tax is per kilogram; the item base unit must be kilogram' using errcode='23514';
 end if;
 if v_class.table_tax_amount>0 and v_class.collection_unit='liter'
   and v_base_unit not in ('لتر','liter','litre','l') then
  raise exception 'Fixed tax is per liter; the item base unit must be liter' using errcode='23514';
 end if;
 new.tax_status:=v_class.tax_status;
 new.vat_rate:=v_class.vat_rate;
 new.table_tax_rate:=v_class.table_tax_rate;
 new.table_tax_amount:=v_class.table_tax_amount;
 new.collection_unit:=v_class.collection_unit;
 new.tax_rate:=v_class.vat_rate+v_class.table_tax_rate;
 new.tax_source:=v_class.legal_reference;
 new.tax_effective_from:=v_class.effective_from;
 return new;
end;
$$;
