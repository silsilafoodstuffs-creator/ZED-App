drop trigger if exists trg_erp_items_apply_tax_treatment on public.erp_items;
drop trigger if exists erp_items_apply_tax_treatment_trigger on public.erp_items;
create trigger erp_items_apply_tax_treatment_trigger
before insert or update of company_id, category_id, tax_classification_id, base_unit
on public.erp_items
for each row
execute function public.erp_items_apply_tax_treatment();
