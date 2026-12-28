create table public.erp_supplier_bonus_receipt_links (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.erp_companies(id) on delete restrict,
  bonus_line_id uuid not null references public.erp_purchase_bonus_lines(id) on delete restrict,
  inventory_movement_id uuid not null references public.erp_inventory_movements(id) on delete restrict,
  warehouse_id uuid not null references public.erp_warehouses(id) on delete restrict,
  receipt_date date not null,
  received_quantity numeric(18,4) not null check (received_quantity > 0),
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  constraint erp_supplier_bonus_receipt_links_bonus_uq unique (bonus_line_id),
  constraint erp_supplier_bonus_receipt_links_movement_uq unique (inventory_movement_id),
  constraint erp_supplier_bonus_receipt_links_id_company_uq unique (id, company_id)
);
create index idx_supplier_bonus_receipt_company_date
  on public.erp_supplier_bonus_receipt_links(company_id, receipt_date desc);
create index idx_supplier_bonus_receipt_warehouse
  on public.erp_supplier_bonus_receipt_links(company_id, warehouse_id, receipt_date desc);
alter table public.erp_supplier_bonus_receipt_links enable row level security;
create policy erp_supplier_bonus_receipt_links_select_member
  on public.erp_supplier_bonus_receipt_links for select to authenticated
  using (public.erp_user_can_access_company(company_id));
revoke all on public.erp_supplier_bonus_receipt_links from anon, authenticated;
grant select on public.erp_supplier_bonus_receipt_links to authenticated;

create or replace function public.erp_supplier_incentive_receive_bonus(
  p_bonus_line_id uuid,
  p_warehouse_id uuid,
  p_receipt_date date default current_date,
  p_batch_number text default null,
  p_expiry_date date default null,
  p_notes text default null
) returns uuid
language plpgsql
security definer
set search_path = ''
set row_security = 'off'
as $function$
declare
  v_bonus public.erp_purchase_bonus_lines%rowtype;
  v_doc public.erp_purchase_documents%rowtype;
  v_branch_id uuid;
  v_movement_id uuid;
  v_existing uuid;
begin
  if auth.uid() is null then
    raise exception 'يجب تسجيل الدخول أولًا' using errcode='42501';
  end if;
  select * into v_bonus
  from public.erp_purchase_bonus_lines
  where id=p_bonus_line_id
  for update;
  if not found then raise exception 'سجل البونص غير موجود'; end if;
  if v_bonus.status <> 'approved' then
    raise exception 'لا يمكن استلام البونص قبل اعتماده';
  end if;
  if not public.erp_user_has_company_role(v_bonus.company_id,
    array['owner','admin','manager','operator','accountant']::text[]) then
    raise exception 'ليست لديك صلاحية استلام البونص' using errcode='42501';
  end if;
  select * into v_doc
  from public.erp_purchase_documents
  where id=v_bonus.purchase_document_id
    and company_id=v_bonus.company_id
    and supplier_id=v_bonus.supplier_id
    and status='posted';
  if not found then raise exception 'مستند الشراء المصدر غير مرحّل أو لا يطابق المورد والمنشأة'; end if;
  select id into v_existing
  from public.erp_supplier_bonus_receipt_links
  where bonus_line_id=p_bonus_line_id;
  if v_existing is not null then
    raise exception 'تم استلام هذا البونص بالفعل؛ لا يمكن تكرار الحركة المخزنية';
  end if;
  if p_receipt_date is null or p_receipt_date > current_date then
    raise exception 'تاريخ الاستلام مطلوب ولا يجوز أن يكون في المستقبل';
  end if;
  if p_expiry_date is not null and p_expiry_date < p_receipt_date then
    raise exception 'تاريخ الصلاحية لا يمكن أن يسبق تاريخ الاستلام';
  end if;
  if p_warehouse_id is null then raise exception 'اختر مخزن الاستلام'; end if;
  select branch_id into v_branch_id
  from public.erp_warehouses
  where id=p_warehouse_id and company_id=v_bonus.company_id and is_active;
  if not found then raise exception 'مخزن الاستلام غير نشط أو لا يتبع المنشأة'; end if;
  if not public.erp_user_can_access_warehouse_scope(v_bonus.company_id,v_branch_id,p_warehouse_id) then
    raise exception 'ليس لديك تصريح على فرع ومخزن الاستلام' using errcode='42501';
  end if;
  if not exists(select 1 from public.erp_items
    where id=v_bonus.item_id and company_id=v_bonus.company_id and is_active) then
    raise exception 'صنف البونص غير نشط أو لا يتبع المنشأة';
  end if;
  if exists(select 1 from public.erp_inventory_movements
    where company_id=v_bonus.company_id and warehouse_id=p_warehouse_id
      and item_id=v_bonus.item_id and movement_date::date > p_receipt_date) then
    raise exception 'لا يمكن تسجيل الاستلام بتاريخ أقدم من حركات مخزنية لاحقة للصنف في هذا المخزن';
  end if;

  v_movement_id := gen_random_uuid();
  insert into public.erp_inventory_movements(
    id,company_id,branch_id,warehouse_id,item_id,movement_date,movement_type,
    quantity_in,quantity_out,unit_cost,reference_type,reference_id,
    batch_number,expiry_date,notes,created_by
  ) values (
    v_movement_id,v_bonus.company_id,v_branch_id,p_warehouse_id,v_bonus.item_id,
    p_receipt_date::timestamptz,'purchase_receipt',
    v_bonus.bonus_quantity,0,v_bonus.estimated_unit_cost,
    'supplier_bonus_receipt',p_bonus_line_id,
    nullif(btrim(p_batch_number),''),p_expiry_date,
    coalesce(nullif(btrim(p_notes),''),'استلام بونص عيني من المورد'),auth.uid()
  );
  insert into public.erp_supplier_bonus_receipt_links(
    company_id,bonus_line_id,inventory_movement_id,warehouse_id,
    receipt_date,received_quantity,created_by
  ) values (
    v_bonus.company_id,p_bonus_line_id,v_movement_id,p_warehouse_id,
    p_receipt_date,v_bonus.bonus_quantity,auth.uid()
  );
  insert into public.erp_supplier_incentive_approvals(
    company_id,entity_kind,entity_id,action,actor_user_id
  ) values (
    v_bonus.company_id,'bonus_line',p_bonus_line_id,'received_into_inventory',auth.uid()
  );
  return v_movement_id;
end;
$function$;
revoke all on function public.erp_supplier_incentive_receive_bonus(uuid,uuid,date,text,date,text) from public, anon;
grant execute on function public.erp_supplier_incentive_receive_bonus(uuid,uuid,date,text,date,text) to authenticated;
