-- Restrict supplier incentive withholding entries to the dedicated tax receivable account.
create or replace function public.erp_supplier_incentive_guard_withholding_account()
returns trigger
language plpgsql
security definer
set search_path to ''
set row_security to 'off'
as $function$
begin
  if new.withholding_amount > 0 and not exists (
    select 1
    from public.erp_accounts a
    join public.erp_accounts parent on parent.id=a.parent_id
    where a.id=new.withholding_account_id
      and a.company_id=new.company_id
      and a.account_code='11502'
      and a.account_name='ضرائب خصم وتحصيل مستقطعة لحساب الشركة'
      and a.account_type='asset'
      and a.normal_balance='debit'
      and a.is_active
      and a.is_postable
      and parent.company_id=a.company_id
      and parent.account_code='115'
      and parent.account_type='asset'
  ) then
    raise exception 'استخدم حساب ضرائب الخصم المستقطعة المخصص 11502؛ لا يجوز ترحيلها على حساب التزامات أو حساب آخر';
  end if;
  return new;
end;
$function$;

revoke all on function public.erp_supplier_incentive_guard_withholding_account() from public,anon,authenticated;

drop trigger if exists erp_supplier_incentive_guard_withholding_account on public.erp_supplier_incentive_cash_settlements;
create trigger erp_supplier_incentive_guard_withholding_account
before insert or update of withholding_amount,withholding_account_id
on public.erp_supplier_incentive_cash_settlements
for each row execute function public.erp_supplier_incentive_guard_withholding_account();
