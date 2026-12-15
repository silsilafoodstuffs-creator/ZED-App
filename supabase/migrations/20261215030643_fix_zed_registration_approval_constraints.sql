
alter table public.erp_registration_requests
  drop constraint if exists erp_registration_requests_activity_shape_chk;

alter table public.erp_registration_requests
  add constraint erp_registration_requests_activity_shape_chk check (
    (request_kind = 'join_activity'
      and requested_activity_code is not null
      and requested_activity_name is null
      and owner_user_id is not null
      and workspace_id is not null)
    or
    (request_kind = 'new_activity'
      and requested_activity_name is not null
      and owner_user_id is null
      and (
        (status in ('pending_admin','rejected') and requested_activity_code is null and workspace_id is null)
        or
        (status = 'approved' and requested_activity_code is not null and workspace_id is not null)
      ))
  );

create unique index if not exists activity_types_code_unique_idx
  on public.activity_types(code)
  where code is not null;

CREATE OR REPLACE FUNCTION public.zed_approve_registration_request(p_request_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'auth', 'pg_temp'
AS $function$
declare
  v_req public.erp_registration_requests%rowtype;
  v_actor uuid := (select auth.uid());
  v_is_admin boolean := public.zed_is_platform_admin();
  v_company_id uuid;
  v_activity_code text;
  v_activity_name text;
  v_type_code bigint;
  v_type_name text;
  v_user_code text;
  v_next_user_number integer;
  v_next_activity_number integer;
  v_workspace_id uuid;
  v_owner_erp_user_id uuid;
begin
  if v_actor is null then
    raise exception 'يجب تسجيل الدخول لاعتماد الطلب.';
  end if;

  select * into v_req
  from public.erp_registration_requests
  where id = p_request_id
  for update;

  if not found then
    raise exception 'طلب التسجيل غير موجود.';
  end if;

  if v_req.status = 'pending_owner' and v_req.request_kind = 'join_activity'
     and v_req.owner_user_id = v_actor then
    update public.erp_registration_requests
    set owner_approved_at = now(), status = 'pending_admin', updated_at = now()
    where id = p_request_id;

    insert into public.notifications(user_id, title, body, notification_type, related_id)
    select u.auth_user_id,
      'طلب تسجيل ينتظر اعتماد الإدارة',
      'وافق صاحب النشاط على طلب ' || v_req.request_name || '، والطلب الآن بانتظار اعتماد الإدارة.',
      'registration_request',
      p_request_id::text
    from public.erp_users u
    join public.erp_user_types t on t.id = u.user_type_id
    where u.is_active = true and u.auth_user_id is not null
      and t.is_active = true
      and t.name_ar ~* '(admin|ادمن|أدمن|مدير[[:space:]]*النظام|مسؤول[[:space:]]*النظام)';

    return jsonb_build_object('status','pending_admin','message','تمت موافقة صاحب النشاط، والطلب بانتظار اعتماد الإدارة.');
  end if;

  if not v_is_admin then
    raise exception 'ليس لديك صلاحية اعتماد طلب التسجيل إداريًا.';
  end if;
  if v_req.status <> 'pending_admin' then
    raise exception 'لا يمكن اعتماد الطلب قبل اكتمال موافقة صاحب النشاط أو بعد حسمه.';
  end if;
  if v_req.request_kind = 'join_activity' and v_req.owner_approved_at is null then
    raise exception 'يلزم اعتماد صاحب المستخدم الرئيسي للنشاط أولًا.';
  end if;

  v_company_id := v_req.platform_company_id;
  select type_code, name_ar into v_type_code, v_type_name
  from public.erp_user_types
  where id = v_req.requested_user_type_id
    and company_id = v_company_id
    and is_active = true;

  if v_type_code is null then
    raise exception 'نوع المستخدم لم يعد نشطًا أو غير متاح في المنشأة.';
  end if;

  if v_req.request_kind = 'new_activity' then
    perform pg_advisory_xact_lock(hashtext('zed_activity_type_code_sequence'));
    select coalesce(max(substring(code from 4)::integer),0) + 1
      into v_next_activity_number
    from public.activity_types
    where code ~ '^Act[0-9]{2}$';

    if v_next_activity_number > 99 then
      raise exception 'تم بلوغ الحد الأقصى لأكواد الأنشطة.';
    end if;

    v_activity_code := 'Act' || lpad(v_next_activity_number::text, 2, '0');
    v_activity_name := v_req.requested_activity_name;

    insert into public.activity_types(name, code, sort_order, is_active, show_in_app)
    values (
      v_activity_name,
      v_activity_code,
      (select coalesce(max(sort_order),0) + 1 from public.activity_types),
      true,
      true
    );

    insert into public.erp_business_workspaces(
      owner_user_id, workspace_name, activity_type, account_kind, is_active, platform_company_id
    ) values (
      v_req.auth_user_id, v_req.request_name, v_activity_code, v_req.account_kind, true, v_company_id
    ) returning id into v_workspace_id;
  else
    v_activity_code := v_req.requested_activity_code;
    v_workspace_id := v_req.workspace_id;
    v_owner_erp_user_id := v_req.owner_erp_user_id;
    if not exists (
      select 1 from public.erp_users
      where id = v_owner_erp_user_id and is_active = true
    ) then
      raise exception 'المستخدم الرئيسي للنشاط لم يعد نشطًا.';
    end if;
  end if;

  perform pg_advisory_xact_lock(hashtext('zed_user_code:' || v_company_id::text || ':' || v_type_code::text));

  select coalesce(max(substring(user_code from 6 for 5)::integer),0) + 1
    into v_next_user_number
  from public.erp_users
  where company_id = v_company_id
    and user_code ~ ('^Usr' || lpad(v_type_code::text,2,'0') || '[0-9]{5}$');

  if v_next_user_number > 99999 then
    raise exception 'تم بلوغ الحد الأقصى لترقيم هذا النوع من المستخدمين.';
  end if;

  v_user_code := 'Usr' || lpad(v_type_code::text,2,'0') || lpad(v_next_user_number::text,5,'0');

  insert into public.erp_users(
    company_id, user_code, auth_user_id, name_ar, user_type_id, is_active,
    parent_user_id, primary_activity_code, allowed_activity_codes
  ) values (
    v_company_id, v_user_code, v_req.auth_user_id, v_req.request_name, v_req.requested_user_type_id, true,
    case when v_req.request_kind = 'join_activity' then v_owner_erp_user_id else null end,
    v_activity_code, array[v_activity_code]
  );

  insert into public.erp_company_members(company_id, user_id, member_role, is_active)
  values (
    v_company_id, v_req.auth_user_id,
    case when v_req.request_kind = 'new_activity' then 'owner' else 'viewer' end,
    true
  )
  on conflict (company_id, user_id) do nothing;

  insert into public.erp_business_workspace_members(
    workspace_id, user_id, member_role, is_active, can_open_workspace, created_by, member_display_name
  ) values (
    v_workspace_id,
    v_req.auth_user_id,
    case when v_req.request_kind = 'new_activity' then 'owner' else 'staff' end,
    true,
    true,
    case when v_req.request_kind = 'new_activity' then v_req.auth_user_id else v_req.owner_user_id end,
    v_req.request_name
  )
  on conflict (workspace_id, user_id) do nothing;

  update public.erp_registration_requests
  set status = 'approved',
      admin_approved_at = now(),
      approved_by = v_actor,
      requested_activity_code = v_activity_code,
      workspace_id = v_workspace_id,
      updated_at = now()
  where id = p_request_id;

  insert into public.notifications(user_id, title, body, notification_type, related_id)
  values (
    v_req.auth_user_id,
    'تم اعتماد طلب التسجيل',
    'تم اعتماد طلب تسجيلك بنجاح. يمكنك الآن تسجيل الدخول باستخدام بريدك الإلكتروني وكلمة المرور واختيار النشاط ونوع المستخدم المسجلين.',
    'registration_approved',
    p_request_id::text
  );

  return jsonb_build_object('status','approved','activity_code',v_activity_code,'user_code',v_user_code);
end;
$function$

