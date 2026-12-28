create or replace function public.erp_supplier_incentive_report(
 p_company_id uuid,p_period_from date,p_period_to date
)
returns table(
 supplier_id uuid,supplier_name text,program_id uuid,program_name text,period_start date,period_end date,
 eligible_purchase_value numeric,eligible_quantity numeric,accrued_amount numeric,settled_amount numeric,
 outstanding_amount numeric,purchase_documents_count bigint
)
language plpgsql stable security invoker set search_path=''
as $function$
begin
 if auth.uid() is null then raise exception 'يجب تسجيل الدخول' using errcode='42501'; end if;
 if p_period_from is null or p_period_to is null or p_period_from>p_period_to then raise exception 'حدد نطاقًا زمنيًا صحيحًا'; end if;
 if not public.erp_user_has_company_role(p_company_id,array['owner','admin','manager','accountant']::text[]) then
  raise exception 'ليست لديك صلاحية عرض تقرير حوافز الموردين' using errcode='42501'; end if;
 return query
 select a.supplier_id,party.party_name,a.program_id,program.program_name,a.period_start,a.period_end,
  round(sum(case when a.source_kind='purchase_document' then a.eligible_base else 0 end),2),
  round(sum(case when a.source_kind='purchase_document' then a.eligible_quantity else 0 end),4),
  round(sum(a.accrued_amount),2),round(sum(a.settled_amount),2),
  round(greatest(sum(a.accrued_amount)-sum(a.settled_amount),0),2),
  count(distinct a.source_document_id) filter(where a.source_kind='purchase_document')
 from public.erp_supplier_incentive_accruals a
 join public.erp_supplier_incentive_programs program on program.id=a.program_id and program.company_id=a.company_id
 join public.erp_parties party on party.id=a.supplier_id and party.company_id=a.company_id
 where a.company_id=p_company_id and a.period_start between p_period_from and p_period_to and a.status<>'reversed'
 group by a.supplier_id,party.party_name,a.program_id,program.program_name,a.period_start,a.period_end
 order by a.period_start desc,party.party_name,program.program_name;
end;
$function$;
revoke all on function public.erp_supplier_incentive_report(uuid,date,date) from public,anon;
grant execute on function public.erp_supplier_incentive_report(uuid,date,date) to authenticated;
