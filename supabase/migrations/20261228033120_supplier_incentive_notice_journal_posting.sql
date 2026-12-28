create table if not exists public.erp_supplier_incentive_journal_links (
 id uuid primary key default gen_random_uuid(),
 company_id uuid not null references public.erp_companies(id) on delete restrict,
 adjustment_document_id uuid not null references public.erp_supplier_adjustment_documents(id) on delete restrict,
 journal_entry_id uuid not null references public.erp_journal_entries(id) on delete restrict,
 rebate_account_id uuid not null references public.erp_accounts(id) on delete restrict,
 posted_by uuid references auth.users(id) on delete set null,
 posted_at timestamptz not null default now(),
 constraint erp_supplier_incentive_journal_links_document_key unique(adjustment_document_id),
 constraint erp_supplier_incentive_journal_links_entry_key unique(journal_entry_id)
);
create index if not exists idx_supplier_incentive_journal_links_company on public.erp_supplier_incentive_journal_links(company_id,posted_at desc);
alter table public.erp_supplier_incentive_journal_links enable row level security;
revoke all on public.erp_supplier_incentive_journal_links from anon,authenticated;
grant select on public.erp_supplier_incentive_journal_links to authenticated;
create policy supplier_incentive_journal_links_read on public.erp_supplier_incentive_journal_links
for select to authenticated
using(public.erp_user_has_company_role(company_id,array['owner','admin','manager','accountant']::text[]));
create function public.erp_supplier_incentive_post_adjustment_document(p_document_id uuid,p_rebate_account_id uuid)
returns uuid language plpgsql security definer set search_path='' set row_security='off'
as $function$
declare
 v_doc public.erp_supplier_adjustment_documents%rowtype; v_mapping public.erp_operational_account_mappings%rowtype;
 v_entry_id uuid; v_ap_account uuid; v_tax_account uuid; v_existing uuid;
 v_line_total numeric(18,2); v_line_tax numeric(18,2); v_line_withholding numeric(18,2);
begin
 if auth.uid() is null then raise exception 'يجب تسجيل الدخول' using errcode='42501'; end if;
 select * into v_doc from public.erp_supplier_adjustment_documents where id=p_document_id for update;
 if not found then raise exception 'مستند المورد غير موجود'; end if;
 if not public.erp_user_has_company_role(v_doc.company_id,array['owner','admin','accountant']::text[]) then raise exception 'ترحيل إشعار المورد يتطلب المالك أو مدير النظام أو المحاسب' using errcode='42501'; end if;
 if v_doc.document_kind<>'incentive_notice' then raise exception 'الترحيل المحاسبي الآلي متاح حاليًا لإشعارات الحوافز فقط'; end if;
 if v_doc.status<>'approved' then raise exception 'اعتمد مستند المورد أولًا قبل الترحيل'; end if;
 select journal_entry_id into v_existing from public.erp_supplier_incentive_journal_links where adjustment_document_id=p_document_id and company_id=v_doc.company_id;
 if v_existing is not null then return v_existing; end if;
 if v_doc.withholding_tax_amount<>0 then raise exception 'لا يمكن ترحيل إشعار يتضمن خصمًا أو تحصيلًا قبل إعداد معالجة ضريبة الخصم والتحصيل المعتمدة؛ لا توجد معالجة افتراضية'; end if;
 if v_doc.subtotal<0 or v_doc.tax_amount<0 or v_doc.net_amount<>round(v_doc.subtotal+v_doc.tax_amount,2) then raise exception 'إجمالي إشعار المورد غير متوازن؛ راجع الصافي والضريبة'; end if;
 select coalesce(sum(l.line_amount),0),coalesce(sum(l.tax_amount),0),coalesce(sum(l.withholding_tax_amount),0) into v_line_total,v_line_tax,v_line_withholding
 from public.erp_supplier_adjustment_lines l where l.adjustment_document_id=v_doc.id and l.company_id=v_doc.company_id;
 if v_line_total<>v_doc.subtotal or v_line_tax<>v_doc.tax_amount or v_line_withholding<>v_doc.withholding_tax_amount then raise exception 'بنود إشعار المورد لا تطابق إجمالي المستند والضرائب؛ لا يمكن الترحيل'; end if;
 select * into v_mapping from public.erp_operational_account_mappings where company_id=v_doc.company_id;
 if not found then raise exception 'يجب إعداد خريطة الحسابات التشغيلية للشركة أولًا'; end if;
 v_ap_account:=v_mapping.accounts_payable_account_id;v_tax_account:=v_mapping.purchase_tax_credit_account_id;
 if not exists(select 1 from public.erp_accounts a where a.id=v_ap_account and a.company_id=v_doc.company_id and a.is_active and a.is_postable) then raise exception 'حساب الموردين في خريطة الحسابات غير صالح أو غير قابل للترحيل'; end if;
 if not exists(select 1 from public.erp_accounts a where a.id=p_rebate_account_id and a.company_id=v_doc.company_id and a.is_active and a.is_postable) then raise exception 'اختر حساب خصومات/حوافز الموردين النشط والقابل للترحيل من دليل حسابات الشركة'; end if;
 if p_rebate_account_id=v_ap_account then raise exception 'لا يجوز استخدام حساب الموردين نفسه لحساب الحافز'; end if;
 if v_doc.tax_amount>0 then
  if v_tax_account is null or not exists(select 1 from public.erp_accounts a where a.id=v_tax_account and a.company_id=v_doc.company_id and a.is_active and a.is_postable) then raise exception 'حدد حساب ضريبة المدخلات في خريطة الحسابات التشغيلية قبل ترحيل الإشعار الضريبي'; end if;
  if v_tax_account in (v_ap_account,p_rebate_account_id) then raise exception 'حساب ضريبة المدخلات يجب أن يكون مستقلًا عن حساب الموردين وحساب الحافز'; end if;
 end if;
 select id into v_entry_id from public.erp_journal_entries where company_id=v_doc.company_id and source_type='supplier_incentive_notice' and source_id=v_doc.id and status='posted' limit 1;
 if v_entry_id is null then
  insert into public.erp_journal_entries(company_id,fiscal_period_id,entry_date,description,source_type,source_id,status,created_by)
  values(v_doc.company_id,(select fp.id from public.erp_fiscal_periods fp where fp.company_id=v_doc.company_id and v_doc.document_date between fp.starts_on and fp.ends_on order by fp.starts_on desc limit 1),v_doc.document_date,'قيد إشعار حافز مورد رقم '||v_doc.document_number,'supplier_incentive_notice',v_doc.id,'draft',auth.uid()) returning id into v_entry_id;
  insert into public.erp_journal_lines(entry_id,account_id,description,debit,credit,party_id)
  values(v_entry_id,v_ap_account,'تخفيض مستحق المورد بإشعار حافز '||v_doc.document_number,round(v_doc.subtotal+v_doc.tax_amount,2),0,v_doc.supplier_id);
  if v_doc.subtotal>0 then insert into public.erp_journal_lines(entry_id,account_id,description,debit,credit,party_id) values(v_entry_id,p_rebate_account_id,'حافز/خصم مكتسب من المورد - '||v_doc.document_number,0,v_doc.subtotal,v_doc.supplier_id); end if;
  if v_doc.tax_amount>0 then insert into public.erp_journal_lines(entry_id,account_id,description,debit,credit,party_id) values(v_entry_id,v_tax_account,'عكس ضريبة مدخلات إشعار حافز '||v_doc.document_number,0,v_doc.tax_amount,v_doc.supplier_id); end if;
  perform public.erp_post_journal_entry(v_entry_id);
 end if;
 insert into public.erp_supplier_incentive_journal_links(company_id,adjustment_document_id,journal_entry_id,rebate_account_id,posted_by) values(v_doc.company_id,v_doc.id,v_entry_id,p_rebate_account_id,auth.uid());
 return v_entry_id;
end;
$function$;
revoke all on function public.erp_supplier_incentive_post_adjustment_document(uuid,uuid) from public,anon;
grant execute on function public.erp_supplier_incentive_post_adjustment_document(uuid,uuid) to authenticated;