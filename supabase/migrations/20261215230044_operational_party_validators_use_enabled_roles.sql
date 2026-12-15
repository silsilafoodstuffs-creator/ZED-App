-- Align database validators and supplier/customer supporting workflows with the explicit role flags.
do $migration$
declare
  v_definition text;
  v_updated text;
begin
  v_definition := pg_get_functiondef('public.erp_validate_operational_company_links()'::regprocedure);
  v_updated := replace(v_definition,
    $old$if v_company is distinct from new.company_id or v_party_kind not in ('supplier','both') then$old$,
    $new$if v_company is distinct from new.company_id or not exists (
      select 1 from public.erp_parties p
      where p.id = new.supplier_id and p.company_id = new.company_id and p.can_be_supplier
    ) then$new$);
  v_updated := replace(v_updated,
    $old$if v_company is distinct from new.company_id or v_party_kind not in ('customer','both') then$old$,
    $new$if v_company is distinct from new.company_id or not exists (
      select 1 from public.erp_parties p
      where p.id = new.customer_id and p.company_id = new.company_id and p.can_be_customer
    ) then$new$);
  if v_updated = v_definition then raise exception 'تعذر تحديث التحقق من روابط مستندات البيع والشراء.'; end if;
  execute v_updated;

  v_definition := pg_get_functiondef('public.erp_validate_operational_module_links()'::regprocedure);
  v_updated := replace(v_definition,$old$p.party_kind in ('customer','both')$old$,$new$p.can_be_customer$new$);
  v_updated := replace(v_updated,$old$p.party_kind in ('supplier','both')$old$,$new$p.can_be_supplier$new$);
  if v_updated = v_definition then raise exception 'تعذر تحديث التحقق من أدوار وحدات التشغيل.'; end if;
  execute v_updated;

  v_definition := pg_get_functiondef('public.erp_validate_supplier_item_link()'::regprocedure);
  v_updated := replace(v_definition,$old$p.party_kind in ('supplier','both')$old$,$new$p.can_be_supplier$new$);
  if v_updated = v_definition then raise exception 'تعذر تحديث التحقق من ربط أصناف المورد.'; end if;
  execute v_updated;

  v_definition := pg_get_functiondef('public.erp_create_supplier_item_settings()'::regprocedure);
  v_updated := replace(v_definition,$old$if new.party_kind in ('supplier','both') then$old$,$new$if new.can_be_supplier then$new$);
  if v_updated = v_definition then raise exception 'تعذر تحديث إنشاء إعدادات المورد.'; end if;
  execute v_updated;

  v_definition := pg_get_functiondef('public.erp_get_executive_metrics(uuid,date,date)'::regprocedure);
  v_updated := replace(v_definition,$old$where p.company_id = p_company_id and p.party_kind = 'customer'$old$,$new$where p.company_id = p_company_id and p.can_be_customer$new$);
  if v_updated = v_definition then raise exception 'تعذر تحديث مؤشرات ائتمان العملاء.'; end if;
  execute v_updated;

  v_definition := pg_get_functiondef('public.erp_run_movement_audit(uuid,date,date,text)'::regprocedure);
  v_updated := replace(v_definition,$old$p.party_kind not in ('supplier','both')$old$,$new$not p.can_be_supplier$new$);
  v_updated := replace(v_updated,$old$p.party_kind not in ('customer','both')$old$,$new$not p.can_be_customer$new$);
  if v_updated = v_definition then raise exception 'تعذر تحديث تدقيق أدوار الأطراف في مراجعة الحركات.'; end if;
  execute v_updated;
end;
$migration$;

drop trigger if exists erp_parties_supplier_item_settings_init on public.erp_parties;
create trigger erp_parties_supplier_item_settings_init
after insert or update of party_kind, can_be_supplier on public.erp_parties
for each row execute function public.erp_create_supplier_item_settings();
