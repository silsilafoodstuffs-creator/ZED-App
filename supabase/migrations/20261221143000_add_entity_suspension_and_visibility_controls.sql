-- Additive availability controls shared by ZED and Silsila.
-- Existing party/item rows and historical documents are preserved.
alter table public.profiles
  add column if not exists is_suspended boolean not null default false,
  add column if not exists suspension_ends_at timestamptz,
  add column if not exists show_in_app boolean not null default true;

alter table public.supplier_details
  add column if not exists is_suspended boolean not null default false,
  add column if not exists suspension_ends_at timestamptz,
  add column if not exists show_in_app boolean not null default true;

alter table public.shipping_companies
  add column if not exists is_suspended boolean not null default false,
  add column if not exists suspension_ends_at timestamptz,
  add column if not exists show_in_app boolean not null default true;

alter table public.erp_parties
  add column if not exists is_suspended boolean not null default false,
  add column if not exists suspension_ends_at timestamptz;

-- ERP parties already have show_in_app and is_active; retain those controls.
-- Item purchase/sale stop flags already exist per warehouse; keep them separate.
alter table public.erp_item_warehouse_settings
  add column if not exists stop_sale boolean not null default false,
  add column if not exists stop_purchase boolean not null default false;

create index if not exists idx_profiles_app_availability
  on public.profiles (account_status, show_in_app, is_suspended, suspension_ends_at);
create index if not exists idx_supplier_details_app_availability
  on public.supplier_details (is_active, show_in_app, is_suspended, suspension_ends_at);
create index if not exists idx_shipping_companies_app_availability
  on public.shipping_companies (is_active, show_in_app, is_suspended, suspension_ends_at);
create index if not exists idx_erp_parties_availability
  on public.erp_parties (company_id, is_active, show_in_app, is_suspended, suspension_ends_at);

comment on column public.profiles.is_suspended is 'Temporary account suspension; expiry is evaluated automatically.';
comment on column public.profiles.suspension_ends_at is 'End timestamp for temporary account suspension.';
comment on column public.profiles.show_in_app is 'Controls whether the account is listed in the Silsila mobile app.';
comment on column public.erp_parties.is_suspended is 'Temporary ERP party suspension; expiry is evaluated automatically.';
comment on column public.erp_item_warehouse_settings.stop_sale is 'Stops selling this item in this warehouse only.';
comment on column public.erp_item_warehouse_settings.stop_purchase is 'Stops purchasing this item in this warehouse only.';
