create function public.erp_supplier_incentive_add_opening_balance(p_program_id uuid,p_supplier_id uuid,p_amount numeric,p_period_start date,p_period_end date,p_idempotency_key text,p_notes text default null)
returns uuid language plpgsql security definer set search_path='' as $$
declare v_program public.erp_supplier_incentive_programs%rowtype; v_id uuid;
begin
 if auth.uid() is null then raise exception 'يجب تسجيل الدخول' using errcode='42501'; end if;
 if p_amount is null or p_amount<=0 then raise exception 'الرصيد الافتتاحي يجب أن يكون أكبر من صفر'; end if;
 if p_period_start is null or p_period_end is null or p_period_end<p_period_start or p_period_end>=current_date then raise exception 'يجب تحديد فترة تاريخية مكتملة قبل تاريخ اليوم'; end if;
 if nullif(btrim(p_idempotency_key),'') is null then raise exception 'مفتاح منع التكرار مطلوب'; end if;
 select * into v_program from public.erp_supplier_incentive_programs where id=p_program_id;
 if not found then raise exception 'برنامج الحوافز غير موجود'; end if;
 if not public.erp_user_has_company_role(v_program.company_id,array['owner','admin','accountant']::text[]) then raise exception 'إدخال الأرصدة الافتتاحية متاح للمالك أو مدير النظام أو المحاسب فقط' using errcode='42501'; end if;
 if not exists(select 1 from public.erp_parties s where s.id=p_supplier_id and s.company_id=v_program.company_id and s.can_be_supplier=true) then raise exception 'المورد لا يتبع الشركة المحددة'; end if;
 insert into public.erp_supplier_incentive_accruals(company_id,program_id,supplier_id,source_kind,source_reference,idempotency_key,period_start,period_end,eligible_base,eligible_quantity,applied_rate,accrued_amount,settled_amount,status,confirmed_by,confirmed_at,notes)
 values(v_program.company_id,v_program.id,p_supplier_id,'opening_balance','رصيد افتتاحي للفترة '||p_period_start::text||' إلى '||p_period_end::text,p_idempotency_key,p_period_start,p_period_end,0,0,0,p_amount,0,'confirmed',auth.uid(),now(),coalesce(p_notes,'رصيد مرحل من فترة سابقة؛ لا يعاد احتسابه ضمن مشتريات الفترة الحالية'))
 returning id into v_id;
 insert into public.erp_supplier_incentive_approvals(company_id,entity_kind,entity_id,action,actor_user_id,reason) values(v_program.company_id,'accrual',v_id,'approved',auth.uid(),'إضافة رصيد افتتاحي تاريخي');
 return v_id;
exception when unique_violation then raise exception 'مفتاح الرصيد الافتتاحي مستخدم من قبل؛ تم منع التكرار';
end; $$;
revoke all on function public.erp_supplier_incentive_add_opening_balance(uuid,uuid,numeric,date,date,text,text) from public,anon;
grant execute on function public.erp_supplier_incentive_add_opening_balance(uuid,uuid,numeric,date,date,text,text) to authenticated;
