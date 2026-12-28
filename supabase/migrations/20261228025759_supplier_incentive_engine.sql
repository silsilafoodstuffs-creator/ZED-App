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
