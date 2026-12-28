-- Tighten newly added supplier-incentive policies; no existing policies are changed.
drop policy supplier_incentive_programs_write on public.erp_supplier_incentive_programs;
create policy supplier_incentive_programs_insert on public.erp_supplier_incentive_programs for insert to authenticated with check(public.erp_user_has_company_role(company_id,array['owner','admin','manager','accountant']::text[]));
create policy supplier_incentive_programs_update on public.erp_supplier_incentive_programs for update to authenticated using(public.erp_user_has_company_role(company_id,array['owner','admin','manager','accountant']::text[])) with check(public.erp_user_has_company_role(company_id,array['owner','admin','manager','accountant']::text[]));
drop policy supplier_incentive_scopes_write on public.erp_supplier_incentive_scopes;
create policy supplier_incentive_scopes_insert on public.erp_supplier_incentive_scopes for insert to authenticated with check(public.erp_user_has_company_role(company_id,array['owner','admin','manager','accountant']::text[]));
create policy supplier_incentive_scopes_update on public.erp_supplier_incentive_scopes for update to authenticated using(public.erp_user_has_company_role(company_id,array['owner','admin','manager','accountant']::text[])) with check(public.erp_user_has_company_role(company_id,array['owner','admin','manager','accountant']::text[]));
drop policy supplier_incentive_tiers_write on public.erp_supplier_incentive_tiers;
create policy supplier_incentive_tiers_insert on public.erp_supplier_incentive_tiers for insert to authenticated with check(public.erp_user_has_company_role(company_id,array['owner','admin','manager','accountant']::text[]));
create policy supplier_incentive_tiers_update on public.erp_supplier_incentive_tiers for update to authenticated using(public.erp_user_has_company_role(company_id,array['owner','admin','manager','accountant']::text[])) with check(public.erp_user_has_company_role(company_id,array['owner','admin','manager','accountant']::text[]));
drop policy supplier_adjustment_documents_write on public.erp_supplier_adjustment_documents;
create policy supplier_adjustment_documents_insert on public.erp_supplier_adjustment_documents for insert to authenticated with check(public.erp_user_has_company_role(company_id,array['owner','admin','manager','accountant']::text[]));
create policy supplier_adjustment_documents_update on public.erp_supplier_adjustment_documents for update to authenticated using(public.erp_user_has_company_role(company_id,array['owner','admin','manager','accountant']::text[])) with check(public.erp_user_has_company_role(company_id,array['owner','admin','manager','accountant']::text[]));
drop policy supplier_adjustment_lines_write on public.erp_supplier_adjustment_lines;
create policy supplier_adjustment_lines_insert on public.erp_supplier_adjustment_lines for insert to authenticated with check(public.erp_user_has_company_role(company_id,array['owner','admin','manager','accountant']::text[]));
create policy supplier_adjustment_lines_update on public.erp_supplier_adjustment_lines for update to authenticated using(public.erp_user_has_company_role(company_id,array['owner','admin','manager','accountant']::text[])) with check(public.erp_user_has_company_role(company_id,array['owner','admin','manager','accountant']::text[]));
drop policy supplier_bonus_lines_write on public.erp_purchase_bonus_lines;
create policy supplier_bonus_lines_insert on public.erp_purchase_bonus_lines for insert to authenticated with check(public.erp_user_has_company_role(company_id,array['owner','admin','manager','accountant']::text[]));
create policy supplier_bonus_lines_update on public.erp_purchase_bonus_lines for update to authenticated using(public.erp_user_has_company_role(company_id,array['owner','admin','manager','accountant']::text[])) with check(public.erp_user_has_company_role(company_id,array['owner','admin','manager','accountant']::text[]));
create function public.erp_supplier_incentive_guard_program_activation() returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if new.status='active' and (tg_op='INSERT' or old.status is distinct from 'active') then
  if auth.uid() is null or new.approved_by is distinct from auth.uid() or new.approved_at is null
   or not public.erp_user_has_company_role(new.company_id,array['owner','admin']::text[]) then
   raise exception 'تفعيل برنامج الحوافز يتطلب اعتماد المالك أو مدير النظام عبر إجراء الاعتماد';
  end if;
 end if;
 return new;
end; $$;
create trigger erp_supplier_incentive_program_activation_guard before insert or update of status,approved_by,approved_at on public.erp_supplier_incentive_programs for each row execute function public.erp_supplier_incentive_guard_program_activation();
revoke all on function public.erp_supplier_incentive_guard_program_activation() from public,anon,authenticated;
