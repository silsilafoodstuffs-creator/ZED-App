-- Login aliases are entered before a company is selected, so they must be unique globally.
create unique index if not exists erp_users_global_login_username_uidx
  on public.erp_users (lower(login_username))
  where login_username is not null and btrim(login_username) <> '';
