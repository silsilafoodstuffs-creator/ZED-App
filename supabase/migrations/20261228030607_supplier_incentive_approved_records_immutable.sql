-- Freeze approved program configuration and approved supplier adjustment records.
create function public.erp_supplier_incentive_freeze_approved_data()
returns trigger language plpgsql security invoker set search_path='' as $$
declare v_program_status text; v_doc_status text;
begin
 if tg_table_name='erp_supplier_incentive_programs' then
  if old.status<>'draft' and (
   new.program_code is distinct from old.program_code or new.program_name is distinct from old.program_name
   or new.description is distinct from old.description or new.starts_on is distinct from old.starts_on
   or new.ends_on is distinct from old.ends_on or new.period_kind is distinct from old.period_kind
   or new.reward_timing is distinct from old.reward_timing or new.calculation_method is distinct from old.calculation_method
   or new.tier_basis is distinct from old.tier_basis or new.default_rate is distinct from old.default_rate
   or new.maximum_reward is distinct from old.maximum_reward or new.tax_treatment is distinct from old.tax_treatment
  ) then raise exception 'لا يمكن تعديل شروط برنامج حوافز بعد اعتماده؛ أنشئ برنامجًا جديدًا بإصدار جديد'; end if;
 elsif tg_table_name='erp_supplier_incentive_scopes' or tg_table_name='erp_supplier_incentive_tiers' then
  select status into v_program_status from public.erp_supplier_incentive_programs where id=new.program_id and company_id=new.company_id;
  if v_program_status is distinct from 'draft' then raise exception 'لا يمكن تعديل نطاقات أو شرائح برنامج بعد اعتماده'; end if;
 elsif tg_table_name='erp_supplier_adjustment_documents' then
  if old.status<>'draft' and (
   new.supplier_id is distinct from old.supplier_id or new.document_number is distinct from old.document_number
   or new.document_kind is distinct from old.document_kind or new.document_date is distinct from old.document_date
   or new.subtotal is distinct from old.subtotal or new.tax_amount is distinct from old.tax_amount
   or new.withholding_tax_amount is distinct from old.withholding_tax_amount or new.net_amount is distinct from old.net_amount
   or new.currency_code is distinct from old.currency_code or new.journal_entry_id is distinct from old.journal_entry_id
   or new.notes is distinct from old.notes
  ) then raise exception 'مستند المورد المعتمد غير قابل للتعديل؛ استخدم مستند تسوية عكسي مستقل'; end if;
 elsif tg_table_name='erp_supplier_adjustment_lines' then
  select status into v_doc_status from public.erp_supplier_adjustment_documents where id=new.adjustment_document_id and company_id=new.company_id;
  if v_doc_status is distinct from 'draft' then raise exception 'لا يمكن تعديل بنود مستند مورد بعد اعتماده'; end if;
 end if;
 return new;
end; $$;
create trigger erp_supplier_incentive_program_freeze before update on public.erp_supplier_incentive_programs for each row execute function public.erp_supplier_incentive_freeze_approved_data();
create trigger erp_supplier_incentive_scope_freeze before insert or update on public.erp_supplier_incentive_scopes for each row execute function public.erp_supplier_incentive_freeze_approved_data();
create trigger erp_supplier_incentive_tier_freeze before insert or update on public.erp_supplier_incentive_tiers for each row execute function public.erp_supplier_incentive_freeze_approved_data();
create trigger erp_supplier_adjustment_document_freeze before update on public.erp_supplier_adjustment_documents for each row execute function public.erp_supplier_incentive_freeze_approved_data();
create trigger erp_supplier_adjustment_line_freeze before insert or update on public.erp_supplier_adjustment_lines for each row execute function public.erp_supplier_incentive_freeze_approved_data();
revoke all on function public.erp_supplier_incentive_freeze_approved_data() from public,anon,authenticated;

create or replace function public.erp_supplier_incentive_guard_adjustment_status()
returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if new.status='approved' and old.status is distinct from 'approved' then
  if auth.uid() is null or new.approved_by is distinct from auth.uid() or new.approved_at is null
   or not public.erp_user_has_company_role(new.company_id,array['owner','admin','accountant']::text[]) then
   raise exception 'اعتماد مستند المورد يتطلب المالك أو مدير النظام أو المحاسب عبر إجراء الاعتماد';
  end if;
 end if;
 if new.status='posted' and old.status is distinct from 'posted' then
  raise exception 'لا يمكن ترحيل المستند محاسبيًا قبل ربط دورة الترحيل المعتمدة؛ احفظه معتمدًا فقط';
 end if;
 if new.status='cancelled' and old.status is distinct from 'cancelled' then
  raise exception 'إلغاء مستند معتمد يحتاج إجراء عكس مستقل للحفاظ على الأثر المالي';
 end if;
 return new;
end; $$;
