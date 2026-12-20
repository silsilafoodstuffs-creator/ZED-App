-- Add internal hierarchical login aliases separately from the user's ERP code and real email.
alter table public.erp_users add column if not exists username_short text;
alter table public.erp_users add column if not exists login_username text;

comment on column public.erp_users.username_short is 'Short English abbreviation for a primary ERP user; used as a reference when coding subordinate users.';
comment on column public.erp_users.login_username is 'Internal ERP login alias, independent from user_code and the actual Supabase Auth email.';

create unique index if not exists erp_users_company_login_username_uidx
  on public.erp_users (company_id, lower(login_username))
  where login_username is not null and btrim(login_username) <> '';

with companies as (
  select distinct company_id from public.erp_users
),
code_offsets as (
  select c.company_id,
         coalesce(max(case when p.policy_code ~ '^Pol[0-9]+$' then substring(p.policy_code from 4)::integer end), 0) as max_code
  from companies c
  left join public.erp_program_policies p on p.company_id = c.company_id
  group by c.company_id
),
templates(ord, policy_key, category, name_ar, name_en, policy_value) as (
  values
    (1, 'code_policy.primary_username', 'تكويدية', 'اسم المستخدم الرئيسي', 'Primary username',
     '{"prefix":"","source":"name_en","domain":"Silsila.com","serial":false,"format":"name_en@domain"}'),
    (2, 'code_policy.sub_username', 'تكويدية', 'اسم المستخدم الفرعي', 'Sub username',
     '{"source":"name_en","parent":"login_username","format":"name_en.parent_login_username"}')
)
insert into public.erp_program_policies
  (company_id, policy_key, category, name_ar, name_en, is_enabled, apply_to_all, user_ids, policy_value, policy_code, is_mandatory, created_at, updated_at)
select o.company_id, t.policy_key, t.category, t.name_ar, t.name_en,
       true, true, '[]'::jsonb, t.policy_value,
       'Pol' || lpad((o.max_code + t.ord)::text, 3, '0'),
       true, now(), now()
from code_offsets o
cross join templates t
on conflict (company_id, policy_key) do nothing;
