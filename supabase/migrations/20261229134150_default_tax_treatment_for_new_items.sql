CREATE OR REPLACE FUNCTION public.erp_create_item_with_units(p_item jsonb, p_units jsonb)
 RETURNS TABLE(id uuid, item_code text)
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_company_id uuid;
  v_item_id uuid;
  v_item_code text;
  v_image_hex text;
  v_tax_classification_id uuid;
  v_tax_status text;
  v_vat_rate numeric;
  v_table_tax_rate numeric;
  v_tax_source text;
  v_tax_effective_from date;
begin
  if auth.uid() is null then
    raise exception 'Authentication required' using errcode = '28000';
  end if;
  if jsonb_typeof(p_item) <> 'object' or jsonb_typeof(p_units) <> 'array' then
    raise exception 'Invalid item payload or units array' using errcode = '22023';
  end if;
  v_company_id := nullif(p_item->>'company_id','')::uuid;
  if v_company_id is null then
    raise exception 'Company is required' using errcode = '22023';
  end if;
  if not public.erp_user_has_company_role(
    v_company_id,
    array['owner','admin','manager','operator','accountant']::text[]
  ) then
    raise exception 'Insufficient company role to create items' using errcode = '42501';
  end if;
  if nullif(btrim(p_item->>'item_name'),'') is null then
    raise exception 'Item name is required' using errcode = '22023';
  end if;
  if nullif(p_item->>'category_id','') is null then
    raise exception 'Item category is required' using errcode = '22023';
  end if;
  if not exists (
    select 1 from public.erp_item_categories c
    where c.id = (p_item->>'category_id')::uuid
      and c.company_id = v_company_id and c.is_active = true
  ) then
    raise exception 'Selected category is unavailable for this company' using errcode = '23503';
  end if;
  if nullif(p_item->>'brand_id','') is not null and not exists (
    select 1 from public.erp_brands b
    where b.id = (p_item->>'brand_id')::uuid
      and b.company_id = v_company_id and b.is_active = true
  ) then
    raise exception 'Selected brand is unavailable for this company' using errcode = '23503';
  end if;
  if jsonb_array_length(p_units) < 1 or jsonb_array_length(p_units) > 3 then
    raise exception 'An item must define between one and three unit levels' using errcode = '22023';
  end if;
  if not exists (
    select 1 from jsonb_to_recordset(p_units) as u(unit_level smallint)
    where u.unit_level = 1
  ) then
    raise exception 'The major item unit (level 1) is required' using errcode = '22023';
  end if;
  if exists (
    select 1 from jsonb_to_recordset(p_units) as u(
      unit_level smallint, unit_name text, conversion_factor numeric
    )
    where u.unit_level not between 1 and 3
       or nullif(btrim(u.unit_name),'') is null
       or u.conversion_factor is null or u.conversion_factor <= 0
  ) then
    raise exception 'Invalid item unit definition' using errcode = '22023';
  end if;
  if (select count(distinct x.unit_level)
      from jsonb_to_recordset(p_units) as x(unit_level smallint))
     <> jsonb_array_length(p_units) then
    raise exception 'Duplicate or missing unit level' using errcode = '22023';
  end if;
  select c.activity_code into strict v_tax_source
  from public.erp_item_categories c
  where c.id = (p_item->>'category_id')::uuid and c.company_id = v_company_id;
  if nullif(p_item->>'tax_classification_id','') is not null then
    select t.id into v_tax_classification_id
    from public.erp_tax_treatment_classes t
    where t.id = (p_item->>'tax_classification_id')::uuid
      and t.company_id = v_company_id and t.activity_code = v_tax_source and t.is_active = true;
    if v_tax_classification_id is null then
      raise exception 'Selected tax treatment is unavailable or belongs to another activity' using errcode = '23503';
    end if;
  else
    select m.tax_classification_id into v_tax_classification_id
    from public.erp_tax_treatment_category_map m
    where m.company_id = v_company_id and m.category_id = (p_item->>'category_id')::uuid;
    if v_tax_classification_id is null then
      select t.id into v_tax_classification_id
      from public.erp_tax_treatment_classes t
      where t.company_id = v_company_id and t.activity_code = v_tax_source
        and t.tax_code = 'TXC'||substring(v_tax_source from '[0-9]+')||'001' and t.is_active = true;
    end if;
  end if;
  select tax_status,vat_rate,table_tax_rate,legal_reference,effective_from
    into v_tax_status,v_vat_rate,v_table_tax_rate,v_tax_source,v_tax_effective_from
  from public.erp_tax_treatment_classes where id=v_tax_classification_id and company_id=v_company_id;
  if v_tax_classification_id is null then
    raise exception 'No default tax treatment exists for the selected activity' using errcode = '23503';
  end if;
  v_image_hex := nullif(p_item->>'image_data','');
  insert into public.erp_items (
    company_id, item_code, item_name, item_name_en, category_id, brand_id,
    barcode, base_unit, purchase_price, sale_price, tax_rate, reorder_level,
    expiry_tracking, image_data, image_mime_type, image_url, is_active,
    tax_status,vat_rate,table_tax_rate,tax_source,tax_effective_from,tax_classification_id
  ) values (
    v_company_id, '', btrim(p_item->>'item_name'),
    coalesce(p_item->>'item_name_en',''),
    (p_item->>'category_id')::uuid,
    nullif(p_item->>'brand_id','')::uuid,
    nullif(btrim(p_item->>'barcode'),''),
    coalesce(nullif(btrim(p_item->>'base_unit'),''),'وحدة'),
    coalesce(nullif(p_item->>'purchase_price','')::numeric,0),
    coalesce(nullif(p_item->>'sale_price','')::numeric,0),
    coalesce(v_vat_rate,14)+coalesce(v_table_tax_rate,0),
    coalesce(nullif(p_item->>'reorder_level','')::numeric,0),
    coalesce((p_item->>'expiry_tracking')::boolean,false),
    case when v_image_hex is null then null
         else decode(replace(v_image_hex, E'\\x',''),'hex') end,
    nullif(p_item->>'image_mime_type',''), null, true,
    v_tax_status,v_vat_rate,v_table_tax_rate,v_tax_source,v_tax_effective_from,v_tax_classification_id
  )
  returning erp_items.id, erp_items.item_code into v_item_id, v_item_code;
  insert into public.erp_item_units (
    company_id, item_id, unit_code, unit_name, conversion_factor,
    is_base_unit, is_active, unit_level, inner_quantity, is_implicit, is_selectable
  )
  select v_company_id, v_item_id, u.unit_code, btrim(u.unit_name),
         u.conversion_factor, coalesce(u.is_base_unit,false), true,
         u.unit_level, u.inner_quantity, coalesce(u.is_implicit,false),
         coalesce(u.is_selectable,true)
  from jsonb_to_recordset(p_units) as u(
    unit_code text, unit_name text, conversion_factor numeric,
    is_base_unit boolean, unit_level smallint, inner_quantity numeric,
    is_implicit boolean, is_selectable boolean
  );
  return query select v_item_id, v_item_code;
end;
$function$

