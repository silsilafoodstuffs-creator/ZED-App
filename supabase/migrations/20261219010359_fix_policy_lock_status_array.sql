CREATE OR REPLACE FUNCTION public.erp_code_policy_lock_status(p_company_id uuid)
RETURNS text[] LANGUAGE plpgsql SECURITY DEFINER SET search_path TO ''
AS $function$
DECLARE v_locked text[]; v_key text;
BEGIN
  IF auth.uid() IS NULL OR NOT public.erp_user_can_access_company(p_company_id) THEN
    RAISE EXCEPTION 'غير مصرح بقراءة حالة سياسات التكويد لهذه الشركة' USING ERRCODE='42501';
  END IF;
  v_locked:=coalesce(private.erp_code_policy_lock_status(p_company_id),'{}'::text[]);
  IF EXISTS(SELECT 1 FROM public.erp_brands b WHERE b.company_id=p_company_id AND nullif(b.brand_code,'') IS NOT NULL)
     AND NOT ('brand_code'=ANY(v_locked)) THEN v_locked:=array_append(v_locked,'brand_code'); END IF;
  IF EXISTS(SELECT 1 FROM public.erp_brand_groups g WHERE g.company_id=p_company_id AND nullif(g.group_code,'') IS NOT NULL)
     AND NOT ('code_type.brand_group'=ANY(v_locked)) THEN v_locked:=array_append(v_locked,'code_type.brand_group'); END IF;
  IF EXISTS(SELECT 1 FROM public.activity_types a WHERE a.code ~ '^Act[0-9]{2}$')
     AND NOT ('activity_code'=ANY(v_locked)) THEN v_locked:=array_append(v_locked,'activity_code'); END IF;
  IF EXISTS(SELECT 1 FROM public.erp_geographic_data g WHERE g.company_id=p_company_id AND g.level IN ('governorate','district','area') AND nullif(g.geo_code,'') IS NOT NULL) THEN
    FOREACH v_key IN ARRAY ARRAY['geo_code.country','geo_code.governorate','geo_code.district','geo_code.area'] LOOP
      IF NOT (v_key=ANY(v_locked)) THEN v_locked:=array_append(v_locked,v_key); END IF;
    END LOOP;
  END IF;
  IF EXISTS(SELECT 1 FROM public.erp_item_categories c WHERE c.company_id=p_company_id AND nullif(c.category_code,'') IS NOT NULL) THEN
    FOREACH v_key IN ARRAY ARRAY['category_code.main','category_code.sub','category_code.secondary'] LOOP
      IF NOT (v_key=ANY(v_locked)) THEN v_locked:=array_append(v_locked,v_key); END IF;
    END LOOP;
  END IF;
  IF EXISTS(SELECT 1 FROM public.erp_company_settings s WHERE s.company_id=p_company_id AND s.setting_key='company_profile_extra'
    AND nullif(s.setting_value->>'company_code','') IS NOT NULL)
     AND NOT ('code_policy.company'=ANY(v_locked)) THEN v_locked:=array_append(v_locked,'code_policy.company'); END IF;
  RETURN v_locked;
END;
$function$;