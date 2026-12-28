-- Supplier incentives foundation (additive only).
create table public.erp_supplier_incentive_programs (
 id uuid primary key default gen_random_uuid(), company_id uuid not null references public.erp_companies(id) on delete restrict,
 program_code text not null, program_name text not null, description text, starts_on date not null, ends_on date not null,
 period_kind text not null default 'monthly' check(period_kind in ('per_document','monthly','quarterly','annual')),
 reward_timing text not null default 'deferred' check(reward_timing in ('immediate','deferred')),
 calculation_method text not null default 'percent_of_net' check(calculation_method in ('percent_of_net','amount_per_unit','fixed_per_invoice')),
 tier_basis text not null default 'net_value' check(tier_basis in ('net_value','quantity')),
 default_rate numeric(18,6) not null default 0 check(default_rate>=0), maximum_reward numeric(18,2) check(maximum_reward is null or maximum_reward>=0),
 tax_treatment text not null default 'unconfigured' check(tax_treatment in ('unconfigured','taxable','non_taxable','accountant_review')),
 status text not null default 'draft' check(status in ('draft','active','suspended','closed')),
 approved_by uuid references auth.users(id) on delete set null, approved_at timestamptz, created_by uuid references auth.users(id) on delete set null,
 notes text, created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 unique(company_id,program_code), check(ends_on>=starts_on)
);
create table public.erp_supplier_incentive_scopes (
 id uuid primary key default gen_random_uuid(), company_id uuid not null references public.erp_companies(id) on delete restrict,
 program_id uuid not null references public.erp_supplier_incentive_programs(id) on delete restrict,
 supplier_id uuid references public.erp_parties(id) on delete restrict, item_id uuid references public.erp_items(id) on delete restrict,
 category_id uuid references public.erp_item_categories(id) on delete restrict, activity_code text,
 created_at timestamptz not null default now(), check(num_nonnulls(supplier_id,item_id,category_id,activity_code)=1)
);
create table public.erp_supplier_incentive_tiers (
 id uuid primary key default gen_random_uuid(), company_id uuid not null references public.erp_companies(id) on delete restrict,
 program_id uuid not null references public.erp_supplier_incentive_programs(id) on delete restrict,
 minimum_value numeric(18,4) not null default 0 check(minimum_value>=0), maximum_value numeric(18,4) check(maximum_value is null or maximum_value>minimum_value),
 reward_rate numeric(18,6) not null check(reward_rate>=0), tier_label text, created_at timestamptz not null default now()
);
create table public.erp_supplier_incentive_accruals (
 id uuid primary key default gen_random_uuid(), company_id uuid not null references public.erp_companies(id) on delete restrict,
 program_id uuid not null references public.erp_supplier_incentive_programs(id) on delete restrict,
 supplier_id uuid not null references public.erp_parties(id) on delete restrict,
 source_kind text not null check(source_kind in ('purchase_document','opening_balance','manual_adjustment','reversal')),
 source_document_id uuid references public.erp_purchase_documents(id) on delete restrict, source_reference text,
 idempotency_key text not null unique, period_start date not null, period_end date not null,
 eligible_base numeric(18,2) not null default 0 check(eligible_base>=0), eligible_quantity numeric(18,4) not null default 0 check(eligible_quantity>=0),
 applied_rate numeric(18,6) not null default 0 check(applied_rate>=0), accrued_amount numeric(18,2) not null check(accrued_amount>=0),
 settled_amount numeric(18,2) not null default 0 check(settled_amount>=0),
 status text not null default 'estimated' check(status in ('estimated','confirmed','partially_settled','settled','reversed')),
 estimated_at timestamptz not null default now(), confirmed_by uuid references auth.users(id) on delete set null, confirmed_at timestamptz,
 notes text, created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 check(settled_amount<=accrued_amount), check(period_end>=period_start),
 check((source_kind='purchase_document' and source_document_id is not null) or source_kind<>'purchase_document')
);
create unique index erp_supplier_incentive_accruals_program_document_uidx on public.erp_supplier_incentive_accruals(program_id,source_document_id) where source_document_id is not null;
create table public.erp_supplier_adjustment_documents (
 id uuid primary key default gen_random_uuid(), company_id uuid not null references public.erp_companies(id) on delete restrict,
 supplier_id uuid not null references public.erp_parties(id) on delete restrict, document_number text not null,
 document_kind text not null check(document_kind in ('incentive_notice','supplier_settlement','normal_adjustment')),
 document_date date not null default current_date, status text not null default 'draft' check(status in ('draft','approved','posted','cancelled')),
 subtotal numeric(18,2) not null default 0 check(subtotal>=0), tax_amount numeric(18,2) not null default 0 check(tax_amount>=0),
 withholding_tax_amount numeric(18,2) not null default 0 check(withholding_tax_amount>=0), net_amount numeric(18,2) not null default 0 check(net_amount>=0),
 currency_code text not null default 'EGP', journal_entry_id uuid references public.erp_journal_entries(id) on delete restrict,
 created_by uuid references auth.users(id) on delete set null, approved_by uuid references auth.users(id) on delete set null,
 approved_at timestamptz, posted_at timestamptz, notes text, created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 unique(company_id,document_number)
);
create table public.erp_supplier_adjustment_lines (
 id uuid primary key default gen_random_uuid(), company_id uuid not null references public.erp_companies(id) on delete restrict,
 adjustment_document_id uuid not null references public.erp_supplier_adjustment_documents(id) on delete restrict,
 accrual_id uuid references public.erp_supplier_incentive_accruals(id) on delete restrict,
 program_id uuid references public.erp_supplier_incentive_programs(id) on delete restrict,
 line_kind text not null check(line_kind in ('incentive','rebate','discount','bonus','other')), description text not null,
 quantity numeric(18,4) not null default 1 check(quantity>0), unit_amount numeric(18,4) not null default 0 check(unit_amount>=0),
 line_amount numeric(18,2) not null check(line_amount>=0), tax_amount numeric(18,2) not null default 0 check(tax_amount>=0),
 withholding_tax_amount numeric(18,2) not null default 0 check(withholding_tax_amount>=0),
 accounting_account_id uuid references public.erp_accounts(id) on delete restrict, created_at timestamptz not null default now()
);
create table public.erp_supplier_incentive_settlement_allocations (
 id uuid primary key default gen_random_uuid(), company_id uuid not null references public.erp_companies(id) on delete restrict,
 accrual_id uuid not null references public.erp_supplier_incentive_accruals(id) on delete restrict,
 adjustment_document_id uuid references public.erp_supplier_adjustment_documents(id) on delete restrict,
 allocated_amount numeric(18,2) not null check(allocated_amount>0), idempotency_key text not null unique,
 allocated_by uuid references auth.users(id) on delete set null, allocated_at timestamptz not null default now()
);
create table public.erp_purchase_bonus_lines (
 id uuid primary key default gen_random_uuid(), company_id uuid not null references public.erp_companies(id) on delete restrict,
 purchase_document_id uuid not null references public.erp_purchase_documents(id) on delete restrict,
 purchase_line_id uuid references public.erp_purchase_lines(id) on delete restrict,
 supplier_id uuid not null references public.erp_parties(id) on delete restrict, item_id uuid not null references public.erp_items(id) on delete restrict,
 bonus_quantity numeric(18,4) not null check(bonus_quantity>0), estimated_unit_cost numeric(18,4) not null default 0 check(estimated_unit_cost>=0),
 reward_timing text not null check(reward_timing in ('immediate','deferred')),
 status text not null default 'pending' check(status in ('pending','approved','received','issued','cancelled')),
 idempotency_key text not null unique, notes text, created_by uuid references auth.users(id) on delete set null,
 approved_by uuid references auth.users(id) on delete set null, created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.erp_supplier_incentive_approvals (
 id uuid primary key default gen_random_uuid(), company_id uuid not null references public.erp_companies(id) on delete restrict,
 entity_kind text not null check(entity_kind in ('program','accrual','adjustment_document','bonus_line')),
 entity_id uuid not null, action text not null check(action in ('submitted','approved','rejected','cancelled')),
 actor_user_id uuid references auth.users(id) on delete set null, reason text, created_at timestamptz not null default now()
);
create index erp_supplier_incentive_programs_company_status_idx on public.erp_supplier_incentive_programs(company_id,status,starts_on,ends_on);
create index erp_supplier_incentive_scopes_program_idx on public.erp_supplier_incentive_scopes(company_id,program_id);
create index erp_supplier_incentive_tiers_program_idx on public.erp_supplier_incentive_tiers(company_id,program_id,minimum_value desc);
create index erp_supplier_incentive_accruals_company_supplier_period_idx on public.erp_supplier_incentive_accruals(company_id,supplier_id,period_start,period_end,status);
create index erp_supplier_adjustment_documents_company_supplier_date_idx on public.erp_supplier_adjustment_documents(company_id,supplier_id,document_date,status);
create index erp_supplier_adjustment_lines_document_idx on public.erp_supplier_adjustment_lines(company_id,adjustment_document_id);
create index erp_supplier_incentive_settlement_allocations_accrual_idx on public.erp_supplier_incentive_settlement_allocations(company_id,accrual_id);
create index erp_purchase_bonus_lines_document_idx on public.erp_purchase_bonus_lines(company_id,purchase_document_id,status);
create index erp_supplier_incentive_approvals_entity_idx on public.erp_supplier_incentive_approvals(company_id,entity_kind,entity_id,created_at);
alter table public.erp_supplier_incentive_programs enable row level security;
alter table public.erp_supplier_incentive_scopes enable row level security;
alter table public.erp_supplier_incentive_tiers enable row level security;
alter table public.erp_supplier_incentive_accruals enable row level security;
alter table public.erp_supplier_adjustment_documents enable row level security;
alter table public.erp_supplier_adjustment_lines enable row level security;
alter table public.erp_supplier_incentive_settlement_allocations enable row level security;
alter table public.erp_purchase_bonus_lines enable row level security;
alter table public.erp_supplier_incentive_approvals enable row level security;
create policy supplier_incentive_programs_read on public.erp_supplier_incentive_programs for select to authenticated using(public.erp_user_can_access_company(company_id));
create policy supplier_incentive_programs_write on public.erp_supplier_incentive_programs for all to authenticated using(public.erp_user_has_company_role(company_id,array['owner','admin','manager','accountant']::text[])) with check(public.erp_user_has_company_role(company_id,array['owner','admin','manager','accountant']::text[]));
create policy supplier_incentive_scopes_read on public.erp_supplier_incentive_scopes for select to authenticated using(public.erp_user_can_access_company(company_id));
create policy supplier_incentive_scopes_write on public.erp_supplier_incentive_scopes for all to authenticated using(public.erp_user_has_company_role(company_id,array['owner','admin','manager','accountant']::text[])) with check(public.erp_user_has_company_role(company_id,array['owner','admin','manager','accountant']::text[]));
create policy supplier_incentive_tiers_read on public.erp_supplier_incentive_tiers for select to authenticated using(public.erp_user_can_access_company(company_id));
create policy supplier_incentive_tiers_write on public.erp_supplier_incentive_tiers for all to authenticated using(public.erp_user_has_company_role(company_id,array['owner','admin','manager','accountant']::text[])) with check(public.erp_user_has_company_role(company_id,array['owner','admin','manager','accountant']::text[]));
create policy supplier_incentive_accruals_read on public.erp_supplier_incentive_accruals for select to authenticated using(public.erp_user_can_access_company(company_id));
create policy supplier_adjustment_documents_read on public.erp_supplier_adjustment_documents for select to authenticated using(public.erp_user_can_access_company(company_id));
create policy supplier_adjustment_documents_write on public.erp_supplier_adjustment_documents for all to authenticated using(public.erp_user_has_company_role(company_id,array['owner','admin','manager','accountant']::text[])) with check(public.erp_user_has_company_role(company_id,array['owner','admin','manager','accountant']::text[]));
create policy supplier_adjustment_lines_read on public.erp_supplier_adjustment_lines for select to authenticated using(public.erp_user_can_access_company(company_id));
create policy supplier_adjustment_lines_write on public.erp_supplier_adjustment_lines for all to authenticated using(public.erp_user_has_company_role(company_id,array['owner','admin','manager','accountant']::text[])) with check(public.erp_user_has_company_role(company_id,array['owner','admin','manager','accountant']::text[]));
create policy supplier_settlement_allocations_read on public.erp_supplier_incentive_settlement_allocations for select to authenticated using(public.erp_user_can_access_company(company_id));
create policy supplier_bonus_lines_read on public.erp_purchase_bonus_lines for select to authenticated using(public.erp_user_can_access_company(company_id));
create policy supplier_bonus_lines_write on public.erp_purchase_bonus_lines for all to authenticated using(public.erp_user_has_company_role(company_id,array['owner','admin','manager','accountant']::text[])) with check(public.erp_user_has_company_role(company_id,array['owner','admin','manager','accountant']::text[]));
create policy supplier_incentive_approvals_read on public.erp_supplier_incentive_approvals for select to authenticated using(public.erp_user_can_access_company(company_id));
grant select,insert,update on public.erp_supplier_incentive_programs,public.erp_supplier_incentive_scopes,public.erp_supplier_incentive_tiers,public.erp_supplier_adjustment_documents,public.erp_supplier_adjustment_lines,public.erp_purchase_bonus_lines to authenticated;
grant select on public.erp_supplier_incentive_accruals,public.erp_supplier_incentive_settlement_allocations,public.erp_supplier_incentive_approvals to authenticated;

create function public.erp_supplier_incentive_accrue_purchase(p_document_id uuid)
returns integer language plpgsql security definer set search_path='' as $$
declare
 v_doc public.erp_purchase_documents%rowtype; v_program record; v_base numeric(18,2); v_qty numeric(18,4);
 v_rate numeric(18,6); v_reward numeric(18,2); v_period_start date; v_period_end date; v_inserted integer:=0; v_rows integer;
begin
 if auth.uid() is null then raise exception 'يجب تسجيل الدخول' using errcode='42501'; end if;
 select * into v_doc from public.erp_purchase_documents where id=p_document_id;
 if not found then raise exception 'مستند المشتريات غير موجود'; end if;
 if not public.erp_user_has_company_role(v_doc.company_id,array['owner','admin','manager','accountant']::text[]) then raise exception 'ليست لديك صلاحية احتساب حوافز الموردين' using errcode='42501'; end if;
 if v_doc.status<>'posted' or v_doc.document_type not in ('receipt','invoice') then raise exception 'يتم احتساب الحوافز من مستند استلام أو فاتورة مشتريات مرحلة فقط'; end if;
 for v_program in select p.* from public.erp_supplier_incentive_programs p
  where p.company_id=v_doc.company_id and p.status='active' and v_doc.document_date between p.starts_on and p.ends_on
   and (not exists(select 1 from public.erp_supplier_incentive_scopes s where s.program_id=p.id and s.company_id=p.company_id)
    or exists(select 1 from public.erp_purchase_lines l join public.erp_items i on i.id=l.item_id left join public.erp_item_categories c on c.id=i.category_id
      where l.document_id=v_doc.id and exists(select 1 from public.erp_supplier_incentive_scopes s where s.program_id=p.id and s.company_id=p.company_id
       and (s.supplier_id=v_doc.supplier_id or s.item_id=l.item_id or s.category_id=i.category_id or s.activity_code=c.activity_code)))
 loop
  select coalesce(sum(greatest(round(l.quantity*l.unit_price,2)-l.discount_amount,0)),0),coalesce(sum(l.quantity),0)
   into v_base,v_qty from public.erp_purchase_lines l join public.erp_items i on i.id=l.item_id
   left join public.erp_item_categories c on c.id=i.category_id where l.document_id=v_doc.id
   and (not exists(select 1 from public.erp_supplier_incentive_scopes s where s.program_id=v_program.id and s.company_id=v_doc.company_id)
    or exists(select 1 from public.erp_supplier_incentive_scopes s where s.program_id=v_program.id and s.company_id=v_doc.company_id
     and (s.supplier_id=v_doc.supplier_id or s.item_id=l.item_id or s.category_id=i.category_id or s.activity_code=c.activity_code)));
  if v_base<=0 and v_qty<=0 then continue; end if;
  select coalesce((select x.reward_rate from public.erp_supplier_incentive_tiers x where x.program_id=v_program.id and x.company_id=v_doc.company_id
    and v_program.tier_basis='net_value' and v_base>=x.minimum_value and (x.maximum_value is null or v_base<x.maximum_value)
    order by x.minimum_value desc limit 1),v_program.default_rate) into v_rate;
  if v_program.tier_basis='quantity' then
   select coalesce((select x.reward_rate from public.erp_supplier_incentive_tiers x where x.program_id=v_program.id and x.company_id=v_doc.company_id
    and v_qty>=x.minimum_value and (x.maximum_value is null or v_qty<x.maximum_value) order by x.minimum_value desc limit 1),v_program.default_rate) into v_rate;
  end if;
  v_reward:=case v_program.calculation_method when 'percent_of_net' then round(v_base*v_rate/100,2)
   when 'amount_per_unit' then round(v_qty*v_rate,2) when 'fixed_per_invoice' then round(v_rate,2) end;
  if v_program.maximum_reward is not null then v_reward:=least(v_reward,v_program.maximum_reward); end if;
  if v_reward<=0 then continue; end if;
  v_period_start:=case v_program.period_kind when 'monthly' then date_trunc('month',v_doc.document_date)::date
   when 'quarterly' then date_trunc('quarter',v_doc.document_date)::date when 'annual' then date_trunc('year',v_doc.document_date)::date else v_doc.document_date end;
  v_period_end:=case v_program.period_kind when 'monthly' then (v_period_start+interval '1 month - 1 day')::date
   when 'quarterly' then (v_period_start+interval '3 months - 1 day')::date when 'annual' then (v_period_start+interval '1 year - 1 day')::date else v_doc.document_date end;
  insert into public.erp_supplier_incentive_accruals(company_id,program_id,supplier_id,source_kind,source_document_id,source_reference,idempotency_key,
   period_start,period_end,eligible_base,eligible_quantity,applied_rate,accrued_amount,status,notes)
  values(v_doc.company_id,v_program.id,v_doc.supplier_id,'purchase_document',v_doc.id,v_doc.document_number,'purchase:'||v_program.id::text||':'||v_doc.id::text,
   v_period_start,v_period_end,v_base,v_qty,v_rate,v_reward,'estimated','احتساب آلي من مستند مشتريات مرحّل؛ لا يشمل ضريبة القيمة المضافة')
  on conflict do nothing;
  get diagnostics v_rows=row_count; v_inserted:=v_inserted+v_rows;
 end loop;
 return v_inserted;
end; $$;

create function public.erp_supplier_incentive_confirm_accrual(p_accrual_id uuid)
returns void language plpgsql security definer set search_path='' as $$
declare v_company_id uuid;
begin
 if auth.uid() is null then raise exception 'يجب تسجيل الدخول' using errcode='42501'; end if;
 select company_id into v_company_id from public.erp_supplier_incentive_accruals where id=p_accrual_id for update;
 if v_company_id is null then raise exception 'الاستحقاق غير موجود'; end if;
 if not public.erp_user_has_company_role(v_company_id,array['owner','admin','manager','accountant']::text[]) then raise exception 'ليست لديك صلاحية اعتماد الاستحقاق' using errcode='42501'; end if;
 update public.erp_supplier_incentive_accruals set status='confirmed',confirmed_by=auth.uid(),confirmed_at=now(),updated_at=now()
  where id=p_accrual_id and status='estimated';
 if not found then raise exception 'لا يمكن اعتماد هذا الاستحقاق؛ يجب أن يكون تقديريًا'; end if;
 insert into public.erp_supplier_incentive_approvals(company_id,entity_kind,entity_id,action,actor_user_id)
  values(v_company_id,'accrual',p_accrual_id,'approved',auth.uid());
end; $$;

create function public.erp_supplier_incentive_allocate_settlement(p_accrual_id uuid,p_amount numeric,p_idempotency_key text,p_adjustment_document_id uuid default null)
returns uuid language plpgsql security definer set search_path='' as $$
declare v_accrual public.erp_supplier_incentive_accruals%rowtype; v_allocation_id uuid;
begin
 if auth.uid() is null then raise exception 'يجب تسجيل الدخول' using errcode='42501'; end if;
 if p_amount is null or p_amount<=0 then raise exception 'قيمة التسوية يجب أن تكون أكبر من صفر'; end if;
 if nullif(btrim(p_idempotency_key),'') is null then raise exception 'مفتاح منع التكرار مطلوب'; end if;
 select * into v_accrual from public.erp_supplier_incentive_accruals where id=p_accrual_id for update;
 if not found then raise exception 'الاستحقاق غير موجود'; end if;
 if not public.erp_user_has_company_role(v_accrual.company_id,array['owner','admin','manager','accountant']::text[]) then raise exception 'ليست لديك صلاحية تسوية الاستحقاق' using errcode='42501'; end if;
 if v_accrual.status not in ('confirmed','partially_settled') then raise exception 'يجب اعتماد الاستحقاق قبل التسوية'; end if;
 if p_adjustment_document_id is not null and not exists(select 1 from public.erp_supplier_adjustment_documents d where d.id=p_adjustment_document_id
  and d.company_id=v_accrual.company_id and d.supplier_id=v_accrual.supplier_id and d.document_kind='supplier_settlement' and d.status in ('approved','posted'))
 then raise exception 'مستند التسوية غير معتمد أو لا يخص المورد والشركة'; end if;
 if p_amount>v_accrual.accrued_amount-v_accrual.settled_amount then raise exception 'قيمة التسوية أكبر من الرصيد المستحق'; end if;
 insert into public.erp_supplier_incentive_settlement_allocations(company_id,accrual_id,adjustment_document_id,allocated_amount,idempotency_key,allocated_by)
  values(v_accrual.company_id,v_accrual.id,p_adjustment_document_id,p_amount,p_idempotency_key,auth.uid()) returning id into v_allocation_id;
 update public.erp_supplier_incentive_accruals set settled_amount=settled_amount+p_amount,
  status=case when settled_amount+p_amount>=accrued_amount then 'settled' else 'partially_settled' end,updated_at=now() where id=v_accrual.id;
 return v_allocation_id;
exception when unique_violation then raise exception 'مفتاح التسوية مستخدم من قبل؛ تم منع التكرار';
end; $$;

create function public.erp_supplier_incentive_approve_program(p_program_id uuid)
returns void language plpgsql security definer set search_path='' as $$
declare v_company_id uuid;
begin
 if auth.uid() is null then raise exception 'يجب تسجيل الدخول' using errcode='42501'; end if;
 select company_id into v_company_id from public.erp_supplier_incentive_programs where id=p_program_id for update;
 if v_company_id is null then raise exception 'برنامج الحوافز غير موجود'; end if;
 if not public.erp_user_has_company_role(v_company_id,array['owner','admin']::text[]) then raise exception 'اعتماد برامج الحوافز متاح للمالك أو مدير النظام فقط' using errcode='42501'; end if;
 update public.erp_supplier_incentive_programs set status='active',approved_by=auth.uid(),approved_at=now(),updated_at=now()
  where id=p_program_id and status='draft';
 if not found then raise exception 'يمكن اعتماد البرامج التي ما زالت في حالة مسودة فقط'; end if;
 insert into public.erp_supplier_incentive_approvals(company_id,entity_kind,entity_id,action,actor_user_id)
  values(v_company_id,'program',p_program_id,'approved',auth.uid());
end; $$;
revoke all on function public.erp_supplier_incentive_accrue_purchase(uuid) from public,anon;
revoke all on function public.erp_supplier_incentive_confirm_accrual(uuid) from public,anon;
revoke all on function public.erp_supplier_incentive_allocate_settlement(uuid,numeric,text,uuid) from public,anon;
revoke all on function public.erp_supplier_incentive_approve_program(uuid) from public,anon;
grant execute on function public.erp_supplier_incentive_accrue_purchase(uuid) to authenticated;
grant execute on function public.erp_supplier_incentive_confirm_accrual(uuid) to authenticated;
grant execute on function public.erp_supplier_incentive_allocate_settlement(uuid,numeric,text,uuid) to authenticated;
grant execute on function public.erp_supplier_incentive_approve_program(uuid) to authenticated;
