-- إصلاح تسريب بيانات العملاء (لا يحذف أي بيانات)
create schema if not exists private;

do $$
declare
  v text;
  d text;
  cond text;
  is_admin text := $c$exists (select 1 from public.profiles me
      where me.id = (select auth.uid()) and me.role in ('admin','management')
        and me.account_status in ('approved','active','مفعل','معتمد'))$c$;
begin
  foreach v in array array['customer_directory','supplier_app_customer_directory'] loop
    d := rtrim(pg_get_viewdef(format('public.%I', v)::regclass), '; ' || chr(10));
    -- نسخة من التعريف القديم للرجوع إليها (تفشل عمداً لو شُغّل الملف مرتين)
    execute format('create view private.%I as %s', v || '_before_fix', d);
    cond := case v when 'customer_directory' then 'q.id' else 'q.supplier_id' end
            || ' = (select auth.uid()) or ' || is_admin;
    execute format('create or replace view public.%I as select * from (%s) q where %s', v, d, cond);
    execute format('revoke all on public.%I from anon, public', v);
    execute format('revoke insert, update, delete on public.%I from authenticated', v);
  end loop;
end $$;
