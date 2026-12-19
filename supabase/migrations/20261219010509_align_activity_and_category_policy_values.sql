UPDATE public.erp_program_policies p
SET policy_value=jsonb_set(jsonb_set(p.policy_value::jsonb,'{inherit_from}','"main"'::jsonb),'{parent_level}','"main"'::jsonb)::text,updated_at=now()
WHERE p.policy_key='category_code.sub' AND left(p.policy_value,1)='{';
UPDATE public.erp_program_policies p
SET policy_value=jsonb_set(jsonb_set(p.policy_value::jsonb,'{inherit_from}','"sub"'::jsonb),'{parent_level}','"sub"'::jsonb)::text,updated_at=now()
WHERE p.policy_key='category_code.secondary' AND left(p.policy_value,1)='{';
UPDATE public.erp_program_policies p
SET policy_value=jsonb_set(p.policy_value::jsonb,'{types}',
  jsonb_set(coalesce(p.policy_value::jsonb->'types','{}'::jsonb),'{activity}',
    jsonb_set(coalesce(p.policy_value::jsonb->'types'->'activity','{}'::jsonb),'{prefix}','"Act"'::jsonb)))::text,updated_at=now()
WHERE p.policy_key='code_generation_registry' AND left(p.policy_value,1)='{';