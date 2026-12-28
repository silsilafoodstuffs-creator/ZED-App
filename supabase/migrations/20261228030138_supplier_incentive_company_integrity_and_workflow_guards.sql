-- Validate tenant/company links and protect approval/posting state on new incentive tables only.
create function public.erp_supplier_incentive_validate_company_links()
returns trigger language plpgsql security invoker set search_path='' as $$
declare v_company_id uuid; v_supplier_id uuid;
begin
 if tg_table_name='erp_supplier_incentive_scopes' then
  select company_id into v_company_id from public.erp_supplier_incentive_programs where id=new.program_id;
  if v_company_id is distinct from new.company_id then raise exception 'برنامج الحوافز لا يتبع الشركة المحددة'; end if;
  if new.supplier_id is not null and not exists(select 1 from public.erp_parties where id=new.supplier_id and company_id=new.company_id and can_be_supplier) then raise exception 'المورد المحدد لا يتبع الشركة'; end if;
  if new.item_id is not null and not exists(select 1 from public.erp_items where id=new.item_id and company_id=new.company_id) then raise exception 'الصنف المحدد لا يتبع الشركة'; end if;
  if new.category_id is not null and not exists(select 1 from public.erp_item_categories where id=new.category_id and company_id=new.company_id) then raise exception 'فئة الصنف لا تتبع الشركة'; end if;
 elsif tg_table_name='erp_supplier_incentive_tiers' then
  select company_id into v_company_id from public.erp_supplier_incentive_programs where id=new.program_id;
  if v_company_id is distinct from new.company_id then raise exception 'برنامج الشرائح لا يتبع الشركة'; end if;
 elsif tg_table_name='erp_supplier_incentive_accruals' then
  select company_id into v_company_id from public.erp_supplier_incentive_programs where id=new.program_id;
  if v_company_id is distinct from new.company_id then raise exception 'برنامج الاستحقاق لا يتبع الشركة'; end if;
  if not exists(select 1 from public.erp_parties where id=new.supplier_id and company_id=new.company_id and can_be_supplier) then raise exception 'مورد الاستحقاق لا يتبع الشركة'; end if;
  if new.source_document_id is not null and not exists(select 1 from public.erp_purchase_documents where id=new.source_document_id and company_id=new.company_id and supplier_id=new.supplier_id and status='posted') then raise exception 'مستند مصدر الاستحقاق غير مرحّل أو لا يخص المورد والشركة'; end if;
 elsif tg_table_name='erp_supplier_adjustment_documents' then
  if not exists(select 1 from public.erp_parties where id=new.supplier_id and company_id=new.company_id and can_be_supplier) then raise exception 'مورد المستند لا يتبع الشركة'; end if;
  if new.journal_entry_id is not null and not exists(select 1 from public.erp_journal_entries where id=new.journal_entry_id and company_id=new.company_id) then raise exception 'القيد المحاسبي لا يتبع الشركة'; end if;
 elsif tg_table_name='erp_supplier_adjustment_lines' then
  if not exists(select 1 from public.erp_supplier_adjustment_documents where id=new.adjustment_document_id and company_id=new.company_id) then raise exception 'مستند التسوية لا يتبع الشركة'; end if;
  if new.accrual_id is not null and not exists(select 1 from public.erp_supplier_incentive_accruals where id=new.accrual_id and company_id=new.company_id) then raise exception 'الاستحقاق لا يتبع الشركة'; end if;
  if new.program_id is not null and not exists(select 1 from public.erp_supplier_incentive_programs where id=new.program_id and company_id=new.company_id) then raise exception 'برنامج الحوافز لا يتبع الشركة'; end if;
  if new.accounting_account_id is not null and not exists(select 1 from public.erp_accounts where id=new.accounting_account_id and company_id=new.company_id) then raise exception 'الحساب المحاسبي لا يتبع الشركة'; end if;
 elsif tg_table_name='erp_supplier_incentive_settlement_allocations' then
  select company_id into v_company_id from public.erp_supplier_incentive_accruals where id=new.accrual_id;
  if v_company_id is distinct from new.company_id then raise exception 'الاستحقاق لا يتبع الشركة'; end if;
  if new.adjustment_document_id is not null and not exists(select 1 from public.erp_supplier_adjustment_documents where id=new.adjustment_document_id and company_id=new.company_id) then raise exception 'مستند التسوية لا يتبع الشركة'; end if;
 elsif tg_table_name='erp_purchase_bonus_lines' then
  select company_id,supplier_id into v_company_id,v_supplier_id from public.erp_purchase_documents where id=new.purchase_document_id and status='posted';
  if v_company_id is distinct from new.company_id or v_supplier_id is distinct from new.supplier_id then raise exception 'مستند البونص لا يتبع الشركة أو المورد'; end if;
  if not exists(select 1 from public.erp_items where id=new.item_id and company_id=new.company_id) then raise exception 'صنف البونص لا يتبع الشركة'; end if;
  if new.purchase_line_id is not null and not exists(select 1 from public.erp_purchase_lines where id=new.purchase_line_id and document_id=new.purchase_document_id) then raise exception 'بند الشراء لا يتبع المستند'; end if;
 end if;
 return new;
end; $$;
create trigger erp_supplier_incentive_scope_company_guard before insert or update on public.erp_supplier_incentive_scopes for each row execute function public.erp_supplier_incentive_validate_company_links();
create trigger erp_supplier_incentive_tier_company_guard before insert or update on public.erp_supplier_incentive_tiers for each row execute function public.erp_supplier_incentive_validate_company_links();
create trigger erp_supplier_incentive_accrual_company_guard before insert or update on public.erp_supplier_incentive_accruals for each row execute function public.erp_supplier_incentive_validate_company_links();
create trigger erp_supplier_adjustment_document_company_guard before insert or update on public.erp_supplier_adjustment_documents for each row execute function public.erp_supplier_incentive_validate_company_links();
create trigger erp_supplier_adjustment_line_company_guard before insert or update on public.erp_supplier_adjustment_lines for each row execute function public.erp_supplier_incentive_validate_company_links();
create trigger erp_supplier_incentive_allocation_company_guard before insert or update on public.erp_supplier_incentive_settlement_allocations for each row execute function public.erp_supplier_incentive_validate_company_links();
create trigger erp_purchase_bonus_line_company_guard before insert or update on public.erp_purchase_bonus_lines for each row execute function public.erp_supplier_incentive_validate_company_links();
revoke all on function public.erp_supplier_incentive_validate_company_links() from public,anon,authenticated;

create function public.erp_supplier_incentive_guard_adjustment_status()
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
 return new;
end; $$;
create trigger erp_supplier_adjustment_status_guard before update of status,approved_by,approved_at on public.erp_supplier_adjustment_documents
for each row execute function public.erp_supplier_incentive_guard_adjustment_status();
revoke all on function public.erp_supplier_incentive_guard_adjustment_status() from public,anon,authenticated;
