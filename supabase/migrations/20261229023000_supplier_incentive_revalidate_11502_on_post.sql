create or replace function public.erp_supplier_incentive_apply_posted_cash_settlement()
returns trigger
language plpgsql
security definer
set search_path to ''
set row_security to 'off'
as $function$
declare
  v_request public.erp_supplier_incentive_cash_settlements%rowtype;
  v_allocation_id uuid;
  v_withholding_entry_id uuid;
  v_payable_account_id uuid;
begin
  if new.status is distinct from 'posted' or old.status='posted' then return new; end if;
  select * into v_request from public.erp_supplier_incentive_cash_settlements where cash_voucher_id=new.id for update;
  if not found then return new; end if;
  if new.voucher_type<>'receipt' or new.party_id is null or new.journal_entry_id is null then
    raise exception 'تحصيل حافز المورد يتطلب سند قبض من المورد مرحّلًا بقيد محاسبي';
  end if;
  if not exists(select 1 from public.erp_supplier_incentive_accruals a where a.id=v_request.accrual_id and a.company_id=new.company_id and a.supplier_id=new.party_id) then
    raise exception 'المورد في سند القبض لا يطابق مورد الاستحقاق';
  end if;
  if new.amount<>v_request.amount then raise exception 'قيمة سند القبض لا تطابق صافي المبلغ النقدي المطلوب تحصيله'; end if;
  if v_request.status='settled' then raise exception 'تم تخصيص سند القبض لهذا الاستحقاق من قبل'; end if;

  if v_request.withholding_amount>0 then
    if nullif(btrim(v_request.withholding_certificate_number),'') is null or v_request.withholding_certificate_date is null
       or v_request.withholding_account_id is null then
      raise exception 'لا يمكن اعتماد الخصم دون شهادة وحساب ضريبة مستحقة';
    end if;

    -- Revalidate the exact tax receivable identity at posting time as well as
    -- when the settlement is first saved; chart-account edits must not redirect it.
    if not exists(
      select 1
      from public.erp_accounts a
      join public.erp_accounts parent
        on parent.id=a.parent_id and parent.company_id=a.company_id
      where a.id=v_request.withholding_account_id
        and a.company_id=new.company_id
        and a.account_code='11502'
        and a.account_name='ضرائب خصم وتحصيل مستقطعة لحساب الشركة'
        and a.account_type='asset'
        and a.normal_balance='debit'
        and a.is_active
        and a.is_postable
        and parent.account_code='115'
        and parent.account_type='asset'
    ) then
      raise exception 'حساب ضريبة الخصم والتحصيل يجب أن يظل الحساب 11502 تحت مجموعة 115 عند الترحيل';
    end if;

    select m.accounts_payable_account_id into v_payable_account_id
    from public.erp_operational_account_mappings m
    join public.erp_accounts a on a.id=m.accounts_payable_account_id and a.company_id=m.company_id and a.is_active and a.is_postable
    where m.company_id=new.company_id;
    if v_payable_account_id is null then raise exception 'حساب الموردين غير مضبوط عند إثبات الضريبة المستقطعة'; end if;

    select id into v_withholding_entry_id
    from public.erp_journal_entries
    where company_id=new.company_id and source_type='supplier_incentive_wht'
      and source_id=v_request.id and status='posted'
    order by created_at desc limit 1;

    if v_withholding_entry_id is null then
      insert into public.erp_journal_entries(
        company_id,branch_id,fiscal_period_id,entry_date,description,source_type,source_id,status,created_by
      ) values (
        new.company_id,new.branch_id,
        (select fp.id from public.erp_fiscal_periods fp where fp.company_id=new.company_id and new.voucher_date between fp.starts_on and fp.ends_on order by fp.starts_on desc limit 1),
        new.voucher_date,
        'إثبات ضريبة خصم وتحصيل مستقطعة من حافز المورد - شهادة '||v_request.withholding_certificate_number,
        'supplier_incentive_wht',v_request.id,'draft',auth.uid()
      ) returning id into v_withholding_entry_id;

      insert into public.erp_journal_lines(entry_id,account_id,description,debit,credit,party_id,branch_id)
      values
        (v_withholding_entry_id,v_request.withholding_account_id,'ضريبة خصم وتحصيل مستحقة بشهادة رقم '||v_request.withholding_certificate_number,v_request.withholding_amount,0,new.party_id,new.branch_id),
        (v_withholding_entry_id,v_payable_account_id,'استكمال تسوية حافز المورد بالضريبة المستقطعة - شهادة '||v_request.withholding_certificate_number,0,v_request.withholding_amount,new.party_id,new.branch_id);
      perform public.erp_post_journal_entry(v_withholding_entry_id);
    end if;

    update public.erp_supplier_incentive_cash_settlements
      set withholding_journal_entry_id=v_withholding_entry_id
      where id=v_request.id;
  end if;

  v_allocation_id := public.erp_supplier_incentive_allocate_settlement(
    v_request.accrual_id,v_request.amount+v_request.withholding_amount,'cash-voucher:'||new.id::text,null
  );
  update public.erp_supplier_incentive_cash_settlements
    set status='settled',allocation_id=v_allocation_id,settled_at=now()
    where id=v_request.id;
  return new;
end;
$function$;

revoke all on function public.erp_supplier_incentive_apply_posted_cash_settlement() from public,anon,authenticated;
