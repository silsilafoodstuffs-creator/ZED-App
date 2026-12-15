-- Cash receipt allocation must follow the enabled customer role, not the party's original classification.
do $migration$
declare
  v_definition text;
  v_old text := $old$if v_party_type in ('customer','both') then$old$;
  v_new text := $new$if exists (
      select 1 from public.erp_parties p
      where p.id = v.party_id
        and p.company_id = v.company_id
        and p.can_be_customer = true
    ) then$new$;
begin
  select pg_get_functiondef('public.erp_post_cash_voucher(uuid)'::regprocedure)
    into v_definition;
  if position(v_old in v_definition) = 0 then
    raise exception 'لم يتم العثور على شرط تصنيف العميل داخل إجراء ترحيل سند الخزينة؛ أوقف التحديث للمراجعة.';
  end if;
  execute replace(v_definition, v_old, v_new);
end;
$migration$;
