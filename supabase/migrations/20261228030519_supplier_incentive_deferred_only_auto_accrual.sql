-- Automatic purchase accruals are for deferred programs only; immediate awards are registered separately.
do $$
declare v_definition text;
begin
 select pg_get_functiondef('public.erp_supplier_incentive_accrue_purchase(uuid)'::regprocedure) into v_definition;
 if position('and (p.reward_timing=''deferred'' or p.reward_timing=''immediate'')' in v_definition)=0 then
  raise exception 'Expected reward timing condition was not found; refusing to replace an unexpected RPC definition.';
 end if;
 v_definition:=replace(v_definition,'and (p.reward_timing=''deferred'' or p.reward_timing=''immediate'')','and p.reward_timing=''deferred''');
 execute v_definition;
end $$;
