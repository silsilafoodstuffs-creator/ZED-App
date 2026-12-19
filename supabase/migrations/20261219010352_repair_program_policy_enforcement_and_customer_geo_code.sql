CREATE OR REPLACE FUNCTION public.erp_assign_customer_geo_code()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO ''
AS $function$
DECLARE
  v_geo_hierarchical_code text; v_geo_code text; v_country_code text;
  v_policy jsonb := '{}'::jsonb; v_lengths jsonb := '{}'::jsonb; v_segments jsonb := '{}'::jsonb;
  v_prefix text := 'Cus'; v_digits integer := 4; v_geo_digits integer;
  v_area_id uuid; v_max bigint; v_lock text;
BEGIN
  IF coalesce(NEW.party_kind,'') <> 'customer' THEN RETURN NEW; END IF;
  IF TG_OP='UPDATE' THEN
    IF NEW.geographic_area_id IS NOT DISTINCT FROM OLD.geographic_area_id AND nullif(NEW.party_code,'') IS NOT NULL THEN RETURN NEW; END IF;
  ELSIF nullif(NEW.party_code,'') IS NOT NULL THEN RETURN NEW;
  END IF;
  v_area_id:=NEW.geographic_area_id;
  IF v_area_id IS NULL THEN RAISE EXCEPTION 'اختيار المنطقة مطلوب لتوليد كود العميل المرتبط بالتقسيم الجغرافي'; END IF;
  SELECT CASE WHEN left(p.policy_value,1)='{' THEN p.policy_value::jsonb ELSE '{}'::jsonb END INTO v_policy
  FROM public.erp_program_policies p WHERE p.company_id=NEW.company_id AND p.policy_key='code_generation_registry' LIMIT 1;
  v_lengths:=coalesce(v_policy->'geo_segment_lengths','{}'::jsonb);
  v_segments:=coalesce(v_policy->'geo_segments','{}'::jsonb);
  SELECT right(c.country_display_code,3) INTO v_country_code
  FROM public.erp_countries c WHERE c.company_id=NEW.company_id AND c.name_ar='مصر' AND c.is_active=true
  ORDER BY c.created_at LIMIT 1;
  IF v_country_code IS NULL OR v_country_code !~ '^[0-9]{3}$' THEN
    RAISE EXCEPTION 'كود مصر الداخلي يجب أن يكون ثلاثة أرقام بعد Con لتوليد كود العميل';
  END IF;
  IF v_lengths='{}'::jsonb THEN
    v_lengths:=jsonb_build_object(
      'governorate',coalesce(nullif(v_segments->>'governorate','')::integer - length(v_country_code),2),
      'center',coalesce(nullif(v_segments->>'center','')::integer - nullif(v_segments->>'governorate','')::integer,2),
      'area',coalesce(nullif(v_segments->>'area','')::integer - nullif(v_segments->>'center','')::integer,2)
    );
  END IF;
  v_geo_digits:=length(v_country_code)+coalesce(nullif(v_lengths->>'governorate','')::integer,2)
    +coalesce(nullif(v_lengths->>'center','')::integer,2)+coalesce(nullif(v_lengths->>'area','')::integer,2);
  SELECT g.hierarchical_code INTO v_geo_hierarchical_code FROM public.erp_geographic_data g
  WHERE g.id=v_area_id AND g.company_id=NEW.company_id AND g.level='area' AND g.is_active=true;
  v_geo_code:=regexp_replace(coalesce(v_geo_hierarchical_code,''),'[^0-9]','','g');
  IF v_geo_hierarchical_code IS NULL OR v_geo_hierarchical_code !~ '^[0-9]+$'
     OR length(v_geo_code)<>v_geo_digits OR left(v_geo_code,length(v_country_code))<>v_country_code THEN
    RAISE EXCEPTION 'المنطقة المختارة لا تحتوي على كود جغرافي رقمي يبدأ بكود الدولة ويطابق أطوال السياسة (% أرقام)',v_geo_digits;
  END IF;
  SELECT c.prefix,c.digits INTO v_prefix,v_digits FROM public.erp_code_policy_config(NEW.company_id,'customer','Cus',4) c;
  IF length(v_prefix)<1 OR length(v_prefix)>10 OR v_prefix !~ '^[A-Za-z]+$' OR v_digits<1 OR v_digits>12 THEN
    RAISE EXCEPTION 'إعدادات كود العميل غير صحيحة';
  END IF;
  v_lock:=NEW.company_id::text||':customer:'||v_area_id::text;
  PERFORM pg_advisory_xact_lock(hashtextextended(v_lock,0));
  SELECT coalesce(max(substring(p.party_code from length(v_prefix||v_geo_code)+1)::bigint),0) INTO v_max
  FROM public.erp_parties p WHERE p.company_id=NEW.company_id AND p.party_kind='customer'
    AND p.geographic_area_id=v_area_id AND p.id IS DISTINCT FROM NEW.id
    AND left(p.party_code,length(v_prefix||v_geo_code))=v_prefix||v_geo_code
    AND length(p.party_code)=length(v_prefix||v_geo_code)+v_digits
    AND substring(p.party_code from length(v_prefix||v_geo_code)+1) ~ '^[0-9]+$';
  IF coalesce(v_max,0)+1>=power(10::numeric,v_digits) THEN
    RAISE EXCEPTION 'انتهت خانات تسلسل العملاء داخل هذه المنطقة؛ زد عدد الخانات من سياسات التكويد';
  END IF;
  NEW.party_code:=v_prefix||v_geo_code||lpad((coalesce(v_max,0)+1)::text,v_digits,'0');
  RETURN NEW;
END;
$function$;

CREATE OR REPLACE FUNCTION public.erp_preview_next_customer_geo_code(p_company_id uuid,p_geo_area_id uuid)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path TO ''
AS $function$
DECLARE
  v_geo_hierarchical_code text; v_geo_code text; v_country_code text;
  v_policy jsonb := '{}'::jsonb; v_lengths jsonb := '{}'::jsonb; v_segments jsonb := '{}'::jsonb;
  v_geo_digits integer; v_prefix text := 'Cus'; v_digits integer := 4; v_max bigint;
BEGIN
  IF auth.uid() IS NULL OR NOT public.erp_user_can_access_company(p_company_id) THEN
    RAISE EXCEPTION 'غير مصرح بمعاينة أكواد هذه الشركة';
  END IF;
  SELECT CASE WHEN left(p.policy_value,1)='{' THEN p.policy_value::jsonb ELSE '{}'::jsonb END INTO v_policy
  FROM public.erp_program_policies p WHERE p.company_id=p_company_id AND p.policy_key='code_generation_registry' LIMIT 1;
  v_lengths:=coalesce(v_policy->'geo_segment_lengths','{}'::jsonb);
  v_segments:=coalesce(v_policy->'geo_segments','{}'::jsonb);
  SELECT right(c.country_display_code,3) INTO v_country_code FROM public.erp_countries c
  WHERE c.company_id=p_company_id AND c.name_ar='مصر' AND c.is_active=true ORDER BY c.created_at LIMIT 1;
  IF v_country_code IS NULL OR v_country_code !~ '^[0-9]{3}$' THEN
    RAISE EXCEPTION 'كود مصر الداخلي يجب أن يكون ثلاثة أرقام بعد Con لمعاينة كود العميل';
  END IF;
  IF v_lengths='{}'::jsonb THEN
    v_lengths:=jsonb_build_object(
      'governorate',coalesce(nullif(v_segments->>'governorate','')::integer - length(v_country_code),2),
      'center',coalesce(nullif(v_segments->>'center','')::integer - nullif(v_segments->>'governorate','')::integer,2),
      'area',coalesce(nullif(v_segments->>'area','')::integer - nullif(v_segments->>'center','')::integer,2)
    );
  END IF;
  v_geo_digits:=length(v_country_code)+coalesce(nullif(v_lengths->>'governorate','')::integer,2)
    +coalesce(nullif(v_lengths->>'center','')::integer,2)+coalesce(nullif(v_lengths->>'area','')::integer,2);
  SELECT g.hierarchical_code INTO v_geo_hierarchical_code FROM public.erp_geographic_data g
  WHERE g.id=p_geo_area_id AND g.company_id=p_company_id AND g.level='area' AND g.is_active=true;
  v_geo_code:=regexp_replace(coalesce(v_geo_hierarchical_code,''),'[^0-9]','','g');
  IF v_geo_hierarchical_code IS NULL OR v_geo_hierarchical_code !~ '^[0-9]+$'
     OR length(v_geo_code)<>v_geo_digits OR left(v_geo_code,length(v_country_code))<>v_country_code THEN
    RAISE EXCEPTION 'اختر منطقة فعالة ذات كود جغرافي رقمي يبدأ بكود الدولة ويطابق أطوال السياسة';
  END IF;
  SELECT c.prefix,c.digits INTO v_prefix,v_digits FROM public.erp_code_policy_config(p_company_id,'customer','Cus',4) c;
  SELECT coalesce(max(substring(p.party_code from length(v_prefix||v_geo_code)+1)::bigint),0) INTO v_max
  FROM public.erp_parties p WHERE p.company_id=p_company_id AND p.party_kind='customer' AND p.geographic_area_id=p_geo_area_id
    AND left(p.party_code,length(v_prefix||v_geo_code))=v_prefix||v_geo_code
    AND length(p.party_code)=length(v_prefix||v_geo_code)+v_digits
    AND substring(p.party_code from length(v_prefix||v_geo_code)+1) ~ '^[0-9]+$';
  RETURN v_prefix||v_geo_code||lpad((coalesce(v_max,0)+1)::text,v_digits,'0');
END;
$function$;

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

UPDATE public.erp_program_policies SET policy_value='{"prefix":"Act","digits":2,"automatic":true,"composite":false}',updated_at=now()
WHERE policy_key='activity_code' AND left(policy_value,1)='{';
UPDATE public.erp_program_policies SET policy_value='{"prefix":"Brg","digits":2}',updated_at=now()
WHERE policy_key='code_type.brand_group' AND policy_value NOT LIKE '{%';
UPDATE public.erp_program_policies SET policy_value=jsonb_set(
  jsonb_set(jsonb_set(policy_value::jsonb,'{parent_digits}','4'::jsonb),'{parent_level}','"main"'::jsonb),
  '{inherit_parent_digits}','true'::jsonb)::text,updated_at=now()
WHERE policy_key='category_code.sub' AND left(policy_value,1)='{';
UPDATE public.erp_program_policies p SET policy_value=jsonb_set(p.policy_value::jsonb,'{types}',
  coalesce(p.policy_value::jsonb->'types','{}'::jsonb)
  || jsonb_build_object('storage_location',jsonb_build_object('prefix','Loc','digits',3),'section',jsonb_build_object('prefix','Sec','digits',3)))::text,
  updated_at=now()
WHERE p.policy_key='code_generation_registry' AND left(p.policy_value,1)='{';
