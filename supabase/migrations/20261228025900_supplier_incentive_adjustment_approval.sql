create function public.erp_supplier_incentive_approve_adjustment_document(p_document_id uuid)
returns void language plpgsql security definer set search_path='' as $$
declare v_company_id uuid;
begin
 if auth.uid() is null then raise exception 'يجب تسجيل الدخول' using errcode='42501'; end if;
 select company_id into v_company_id from public.erp_supplier_adjustment_documents where id=p_document_id for update;
 if v_company_id is null then raise exception 'مستند المورد غير موجود'; end if;
 if not public.erp_user_has_company_role(v_company_id,array['owner','admin','accountant']::text[]) then raise exception 'اعتماد مستندات الموردين متاح للمالك أو مدير النظام أو المحاسب فقط' using errcode='42501'; end if;
 update public.erp_supplier_adjustment_documents set status='approved',approved_by=auth.uid(),approved_at=now(),updated_at=now() where id=p_document_id and status='draft';
 if not found then raise exception 'يمكن اعتماد المستندات التي ما زالت مسودة فقط'; end if;
 insert into public.erp_supplier_incentive_approvals(company_id,entity_kind,entity_id,action,actor_user_id) values(v_company_id,'adjustment_document',p_document_id,'approved',auth.uid());
end; $$;
revoke all on function public.erp_supplier_incentive_approve_adjustment_document(uuid) from public,anon;
grant execute on function public.erp_supplier_incentive_approve_adjustment_document(uuid) to authenticated;
