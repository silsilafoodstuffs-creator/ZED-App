-- Runs only against an empty local database.
\set ON_ERROR_STOP on
create role anon; create role authenticated;
create schema auth;
create function auth.uid() returns uuid language sql as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
create function public.erp_user_has_company_role(p_company_id uuid, p_allowed_roles text[]) returns boolean language sql as
$$ select auth.uid() = '00000000-0000-0000-0000-0000000000aa' and p_company_id = '00000000-0000-0000-0000-00000000000a' $$;
create table erp_accounts(id int primary key, company_id uuid not null, parent_id int references erp_accounts, name text unique);
create table erp_journal_entries(id int primary key, company_id uuid not null);
create table erp_journal_lines(id int generated always as identity primary key, entry_id int not null references erp_journal_entries, account_id int not null references erp_accounts, debit int, doubled int generated always as (debit * 2) stored);
create table erp_users(id int primary key, company_id uuid);
create table trigger_log(n int);
create function log_it() returns trigger language plpgsql as $$ begin insert into trigger_log values (1); return new; end $$;
create trigger t_log after insert on erp_journal_lines for each row execute function log_it();
\i supabase/migrations/20261228120000_add_company_backup_restore.sql

set test.uid = '00000000-0000-0000-0000-0000000000aa';
insert into erp_accounts values (99, '00000000-0000-0000-0000-00000000000b', null, 'other company');
create table backup as select '{
 "erp_journal_lines":[{"id":7,"entry_id":1,"account_id":2,"debit":5,"doubled":10}],
 "erp_accounts":[{"id":2,"company_id":"00000000-0000-0000-0000-00000000000a","parent_id":1,"name":"child"},{"id":1,"company_id":"00000000-0000-0000-0000-00000000000a","parent_id":null,"name":"root"}],
 "erp_journal_entries":[{"id":1,"company_id":"00000000-0000-0000-0000-00000000000a"}],
 "erp_users":[{"id":1,"company_id":"00000000-0000-0000-0000-00000000000a"}]}'::jsonb b;

create function expect_fail(p_company uuid, p jsonb) returns void language plpgsql as $$
begin
  begin perform erp_restore_company_backup(p_company, p, true);
  exception when others then raise notice 'rejected: %', sqlerrm; return; end;
  raise exception 'expected rejection';
end $$;
create function check_that(ok boolean, label text) returns void language plpgsql as $$ begin if not coalesce(ok,false) then raise exception 'FAILED %', label; end if; raise notice 'ok %', label; end $$;

\set A '''00000000-0000-0000-0000-00000000000a'''
select check_that((erp_restore_company_backup(:A, b, false)->'inserted'->>'erp_accounts')='2', 'dry run counts') from backup;
select check_that((select count(*) from erp_accounts)=1 and (select count(*) from erp_journal_entries)=0, 'dry run writes nothing');
-- A failure in the last row rolls back everything.
select expect_fail(:A, jsonb_set(b, '{erp_journal_lines}', '[{"id":8,"entry_id":555,"account_id":2,"debit":1}]')) from backup;
select check_that((select count(*) from erp_accounts)=1, 'full rollback');
select expect_fail(:A, jsonb_set(b, '{erp_journal_lines,0,account_id}', '99')) from backup;
select expect_fail(:A, jsonb_set(b, '{erp_accounts,0,company_id}', '"00000000-0000-0000-0000-00000000000b"')) from backup;
select expect_fail('00000000-0000-0000-0000-00000000000b', b) from backup;
select check_that((select count(*) from erp_accounts)=1 and (select count(*) from erp_journal_lines)=0, 'isolation');
select check_that(erp_restore_company_backup(:A, b, true)->'skipped_tables' ? 'erp_users', 'identity tables skipped') from backup;
select check_that((select count(*) from erp_accounts)=3 and (select id=7 and doubled=10 from erp_journal_lines) and (select count(*) from erp_users)=0, 'restored with relations');
select check_that((select count(*) from trigger_log)=0 and (select tgenabled='O' from pg_trigger where tgname='t_log'), 'triggers silent and re-enabled');
update erp_accounts set name='edited later' where id=1;
select check_that((erp_restore_company_backup(:A, b, true)->>'existing')='4' and (select count(*) from erp_accounts)=3 and (select name from erp_accounts where id=1)='edited later', 'no duplicates, no overwrite') from backup;
set test.uid = '00000000-0000-0000-0000-0000000000bb';
select expect_fail(:A, b) from backup;
