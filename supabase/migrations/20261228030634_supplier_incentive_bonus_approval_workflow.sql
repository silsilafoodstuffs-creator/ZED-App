create function public.erp_supplier_incentive_approve_bonus_line(p_bonus_line_id uuid)
returns void language plpgsql security definer set search_path='' as $$
declare v_company_id uuid;
begin
 if auth.uid() is null then raise exception 'يجب تسجيل الدخول' using errcode='42501'; end if;
 select company_id into v_company_id from public.erp_purchase_bonus_lines where id=p_bonus_line_id for update;
 if v_company_id is null then raise exception 'سجل البونص غير موجود'; end if;
 if not public.erp_user_has_company_role(v_company_id,array['owner','admin','accountant']::text[]) then
  raise exception 'اعتماد البونص متاح للمالك أو مدير النظام أو المحاسب فقط' using errcode='42501';
 end if;
 update public.erp_purchase_bonus_lines set status='approved',approved_by=auth.uid(),updated_at=now() where id=p_bonus_line_id and status='pending';
 if not found then raise exception 'يمكن اعتماد سجلات البونص المعلقة فقط'; end if;
 insert into public.erp_supplier_incentive_approvals(company_id,entity_kind,entity_id,action,actor_user_id) values(v_company_id,'bonus_line',p_bonus_line_id,'approved',auth.uid());
end; $$;
revoke all on function public.erp_supplier_incentive_approve_bonus_line(uuid) from public,anon;
grant execute on function public.erp_supplier_incentive_approve_bonus_line(uuid) to authenticated;

create function public.erp_supplier_incentive_guard_bonus_status()
returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if new.status='approved' and old.status is distinct from 'approved' then
  if auth.uid() is null or new.approved_by is distinct from auth.uid()
   or not public.erp_user_has_company_role(new.company_id,array['owner','admin','accountant']::text[]) then
   raise exception 'اعتماد البونص يتطلب المالك أو مدير النظام أو المحاسب عبر إجراء الاعتماد';
  end if;
 end if;
 if new.status in ('received','issued','cancelled') and old.status is distinct from new.status then
  raise exception 'استلام أو صرف أو إلغاء البونص يحتاج ربط دورة المخزون والعكس أولًا';
 end if;
 if old.status<>'pending' and (
  new.purchase_document_id is distinct from old.purchase_document_id or new.purchase_line_id is distinct from old.purchase_line_id
  or new.supplier_id is distinct from old.supplier_id or new.item_id is distinct from old.item_id
  or new.bonus_quantity is distinct from old.bonus_quantity or new.estimated_unit_cost is distinct from old.estimated_unit_cost
  or new.reward_timing is distinct from old.reward_timing or new.notes is distinct from old.notes
 ) then raise exception 'سجل البونص المعتمد غير قابل للتعديل؛ استخدم حركة عكس مستقلة'; end if;
 return new;
end; $$;
create trigger erp_supplier_incentive_bonus_status_guard before update on public.erp_purchase_bonus_lines for each row execute function public.erp_supplier_incentive_guard_bonus_status();
revoke all on function public.erp_supplier_incentive_guard_bonus_status() from public,anon,authenticated;
