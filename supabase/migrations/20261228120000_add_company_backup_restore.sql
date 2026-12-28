-- Insert-only company restore. Never updates or deletes existing rows.
-- One transaction: any failed row aborts everything. p_apply=false is a dry run that is rolled back.
create or replace function public.erp_restore_company_backup(p_company uuid, p_tables jsonb, p_apply boolean default false)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $fn$
declare
  -- Identity and permission data is never restored from a file.
  c_excluded constant text[] := array['erp_companies','erp_company_members','erp_company_member_profiles','erp_users',
    'erp_user_types','erp_user_classifications','erp_user_permissions','erp_user_permission_matrix','erp_user_branch_warehouse_access',
    'erp_user_project_access','erp_permission_templates','erp_permission_template_rules','erp_app_role_permissions',
    'erp_sales_user_discount_limits','erp_data_backups','erp_api_credentials','erp_api_usage_buckets','zed_api_integrations'];
  -- Child tables without company_id: table, column, parent.
  c_children constant jsonb := '{"erp_journal_lines":["entry_id","erp_journal_entries"],"erp_purchase_lines":["document_id","erp_purchase_documents"],
    "erp_sales_lines":["document_id","erp_sales_documents"],"erp_commission_tiers":["plan_id","erp_commission_plans"],
    "erp_app_assets":["app_id","erp_managed_apps"],"erp_app_theme_settings":["app_id","erp_managed_apps"]}';
  v_pending jsonb := '[]'; v_next jsonb; v_item jsonb; v_row jsonb; v_table text; v_cols text; v_count int; v_total int := 0;
  v_inserted jsonb := '{}'; v_existing int := 0; v_skipped text[] := '{}'; v_done jsonb := '[]'; v_triggers jsonb := '[]';
  v_progress boolean; v_error text; v_bad boolean; fk record; ch record;
begin
  if auth.uid() is null or not public.erp_user_has_company_role(p_company, array['owner']) then
    raise exception 'الاستعادة متاحة لمالك المنشأة فقط' using errcode = '42501';
  end if;
  if jsonb_typeof(p_tables) is distinct from 'object' then raise exception 'نسخة غير صالحة'; end if;

  for v_table in select jsonb_object_keys(p_tables) loop
    if v_table = any(c_excluded) or v_table !~ '^(erp|zed)_[a-z0-9_]+$' or v_table ~ '(business_workspace|archive|_pre_|_backup_)'
       or to_regclass('public.' || quote_ident(v_table)) is null
       or not (c_children ? v_table or exists (select 1 from information_schema.columns
               where table_schema = 'public' and table_name = v_table and column_name = 'company_id')) then
      if jsonb_array_length(p_tables -> v_table) > 0 then v_skipped := v_skipped || v_table; end if;
      continue;
    end if;
    for v_row in select * from jsonb_array_elements(p_tables -> v_table) loop
      if not c_children ? v_table and (v_row ->> 'company_id') is distinct from p_company::text then
        raise exception 'سجل في % يخص شركة أخرى', v_table;
      end if;
      v_pending := v_pending || jsonb_build_array(jsonb_build_object('t', v_table, 'r', v_row));
      v_total := v_total + 1;
    end loop;
  end loop;
  if v_total > 20000 then raise exception 'عدد السجلات أكبر من حد الاستعادة من التطبيق (20000)'; end if;

  begin -- subtransaction: rolled back completely for a dry run
    -- Business triggers would repost stock/accounts or renumber codes; switch off only those currently enabled.
    for fk in select t.tgname, c.relname from pg_trigger t join pg_class c on c.oid = t.tgrelid
      where not t.tgisinternal and t.tgenabled = 'O' and c.relnamespace = 'public'::regnamespace
        and c.relname in (select distinct x ->> 't' from jsonb_array_elements(v_pending) x) order by c.relname, t.tgname loop
      execute format('alter table public.%I disable trigger %I', fk.relname, fk.tgname);
      v_triggers := v_triggers || jsonb_build_array(jsonb_build_array(fk.relname, fk.tgname));
    end loop;

    -- Retry passes so that parents are inserted before children, whatever the order.
    loop
      v_next := '[]'; v_progress := false;
      for v_item in select * from jsonb_array_elements(v_pending) loop
        v_table := v_item ->> 't'; v_row := v_item -> 'r';
        select string_agg(quote_ident(column_name), ',') into v_cols from information_schema.columns
          where table_schema = 'public' and table_name = v_table and is_generated = 'NEVER' and v_row ? column_name;
        begin
          execute format('insert into public.%1$I (%2$s) overriding system value select %2$s from jsonb_populate_record(null::public.%1$I, $1) on conflict do nothing', v_table, v_cols) using v_row;
          get diagnostics v_count = row_count;
          v_progress := true;
          if v_count = 1 then
            v_inserted := jsonb_set(v_inserted, array[v_table], to_jsonb(coalesce((v_inserted ->> v_table)::int, 0) + 1));
            v_done := v_done || jsonb_build_array(v_item);
          else v_existing := v_existing + 1; end if;
        exception when foreign_key_violation then
          v_next := v_next || jsonb_build_array(v_item); v_error := v_table || ': ' || sqlerrm;
        end;
      end loop;
      exit when jsonb_array_length(v_next) = 0;
      if not v_progress then raise exception 'سجلات مرتبطة ببيانات غير موجودة. %', v_error; end if;
      v_pending := v_next;
    end loop;

    -- Tenant isolation: nothing inserted may point at another company's row.
    for fk in
      select c.relname child, p.relname parent, a.attname col, pa.attname pcol
      from pg_constraint k
      join pg_class c on c.oid = k.conrelid join pg_class p on p.oid = k.confrelid
      cross join lateral unnest(k.conkey, k.confkey) u(ck, pk)
      join pg_attribute a on a.attrelid = c.oid and a.attnum = u.ck
      join pg_attribute pa on pa.attrelid = p.oid and pa.attnum = u.pk
      where k.contype = 'f' and c.relnamespace = 'public'::regnamespace and p.relnamespace = 'public'::regnamespace
        and a.attname <> 'company_id' and v_inserted ? c.relname
        and exists (select 1 from pg_attribute x where x.attrelid = p.oid and x.attname = 'company_id' and not x.attisdropped)
    loop
      execute format('select exists(select 1 from jsonb_array_elements($1) x join public.%I p on p.%I::text = x -> ''r'' ->> %L where x ->> ''t'' = %L and p.company_id is distinct from $2 and p.company_id is not null)',
        fk.parent, fk.pcol, fk.col, fk.child) into v_bad using v_done, p_company;
      if v_bad then raise exception 'سجل في % يشير إلى بيانات شركة أخرى', fk.child; end if;
    end loop;
    for ch in select key t, value ->> 0 col, value ->> 1 parent from jsonb_each(c_children) loop
      continue when not v_inserted ? ch.t;
      execute format('select exists(select 1 from jsonb_array_elements($1) x where x ->> ''t'' = %L and not exists(select 1 from public.%I p where p.id::text = x -> ''r'' ->> %L and p.company_id = $2))',
        ch.t, ch.parent, ch.col) into v_bad using v_done, p_company;
      if v_bad then raise exception 'سجل فرعي في % لا يتبع هذه الشركة', ch.t; end if;
    end loop;

    set constraints all immediate;
    for v_item in select * from jsonb_array_elements(v_triggers) loop
      execute format('alter table public.%I enable trigger %I', v_item ->> 0, v_item ->> 1);
    end loop;
    if not p_apply then raise exception using errcode = 'ZDRY1', message = 'dry run'; end if;
  exception when sqlstate 'ZDRY1' then null;
  end;

  return jsonb_build_object('applied', p_apply, 'inserted', v_inserted, 'existing', v_existing, 'skipped_tables', to_jsonb(v_skipped));
end $fn$;

revoke all on function public.erp_restore_company_backup(uuid, jsonb, boolean) from public, anon;
grant execute on function public.erp_restore_company_backup(uuid, jsonb, boolean) to authenticated;
