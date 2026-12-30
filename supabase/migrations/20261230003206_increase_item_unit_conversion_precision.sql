drop trigger if exists erp_item_units_refresh_selectability on public.erp_item_units;
drop trigger if exists erp_item_units_validate_level on public.erp_item_units;
alter table public.erp_item_units alter column conversion_factor type numeric(18,12) using conversion_factor::numeric(18,12);
create trigger erp_item_units_refresh_selectability after insert or update of item_id, unit_name, conversion_factor, unit_level, is_implicit, is_active on public.erp_item_units for each row execute function public.erp_refresh_item_unit_selectability();
create trigger erp_item_units_validate_level before insert or update of item_id, unit_name, conversion_factor, unit_level, inner_quantity on public.erp_item_units for each row execute function public.erp_validate_item_unit_level();
