create function public.erp_supplier_incentive_create_adjustment_document(
 p_company_id uuid,p_supplier_id uuid,p_document_number text,p_document_kind text,p_document_date date,
 p_subtotal numeric,p_tax_amount numeric,p_withholding_tax_amount numeric,p_description text
)
returns uuid language plpgsql security definer set search_path=''
as $function$
declare v_id uuid;
begin
 if auth.uid() is null then raise exception 'يجب تسجيل الدخول' using errcode='42501'; end if;
 if not public.erp_user_has_company_role(p_company_id,array['owner','admin','manager','accountant']::text[]) then
  raise exception 'إنشاء مستندات الموردين متاح للمستخدمين المخولين فقط' using errcode='42501';
 end if;
 if nullif(btrim(p_document_number),'') is null then raise exception 'رقم المستند مطلوب'; end if;
 if p_document_kind not in ('incentive_notice','supplier_settlement','normal_adjustment') then raise exception 'نوع مستند المورد غير صالح'; end if;
 if p_document_date is null or p_subtotal is null or p_tax_amount is null or p_withholding_tax_amount is null
   or p_subtotal<0 or p_tax_amount<0 or p_withholding_tax_amount<0 or p_subtotal+p_tax_amount<p_withholding_tax_amount then
  raise exception 'راجع قيم المستند والضرائب والاستقطاعات؛ لا يمكن أن يصبح الصافي سالبًا';
 end if;
 if not exists(select 1 from public.erp_parties where id=p_supplier_id and company_id=p_company_id and can_be_supplier=true) then
  raise exception 'المورد لا يتبع الشركة المحددة';
 end if;
 insert into public.erp_supplier_adjustment_documents(
  company_id,supplier_id,document_number,document_kind,document_date,status,subtotal,tax_amount,
  withholding_tax_amount,net_amount,created_by,notes
 ) values(
  p_company_id,p_supplier_id,btrim(p_document_number),p_document_kind,p_document_date,'draft',
  p_subtotal,p_tax_amount,p_withholding_tax_amount,p_subtotal+p_tax_amount-p_withholding_tax_amount,
  auth.uid(),nullif(btrim(p_description),'')
 ) returning id into v_id;
 insert into public.erp_supplier_adjustment_lines(
  company_id,adjustment_document_id,line_kind,description,quantity,unit_amount,line_amount,tax_amount,withholding_tax_amount
 ) values(
  p_company_id,v_id,case when p_document_kind='incentive_notice' then 'incentive' else 'other' end,
  coalesce(nullif(btrim(p_description),''),'مستند مورد للمورد'),1,p_subtotal,p_subtotal,p_tax_amount,p_withholding_tax_amount
 );
 return v_id;
end;
$function$;
revoke all on function public.erp_supplier_incentive_create_adjustment_document(uuid,uuid,text,text,date,numeric,numeric,numeric,text) from public,anon;
grant execute on function public.erp_supplier_incentive_create_adjustment_document(uuid,uuid,text,text,date,numeric,numeric,numeric,text) to authenticated;
