
create table if not exists public.erp_registration_requests (
  id uuid primary key default gen_random_uuid(),
  auth_user_id uuid not null unique references auth.users(id) on delete cascade,
  request_kind text not null check (request_kind in ('new_activity','join_activity')),
  request_name text not null check (length(trim(request_name)) between 2 and 160),
  requester_email text not null,
  requester_phone text not null,
  requested_activity_code text,
  requested_activity_name text,
  requested_user_type_id uuid not null references public.erp_user_types(id),
  requested_user_type_name text not null,
  account_kind text not null check (account_kind in ('customer','supplier','other')),
  owner_user_id uuid references auth.users(id) on delete set null,
  owner_erp_user_id uuid references public.erp_users(id) on delete set null,
  workspace_id uuid references public.erp_business_workspaces(id) on delete set null,
  platform_company_id uuid references public.erp_companies(id) on delete set null,
  status text not null default 'pending_admin' check (status in ('pending_owner','pending_admin','approved','rejected')),
  owner_approved_at timestamptz,
  admin_approved_at timestamptz,
  approved_by uuid references auth.users(id) on delete set null,
  rejected_at timestamptz,
  rejected_by uuid references auth.users(id) on delete set null,
  rejection_reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint erp_registration_requests_activity_shape_chk check (
    (request_kind = 'join_activity' and requested_activity_code is not null and requested_activity_name is null and owner_user_id is not null and workspace_id is not null)
    or
    (request_kind = 'new_activity' and requested_activity_code is null and requested_activity_name is not null and owner_user_id is null and workspace_id is null)
  )
);

create index if not exists erp_registration_requests_owner_status_idx
  on public.erp_registration_requests(owner_user_id, status, created_at desc);
create index if not exists erp_registration_requests_status_created_idx
  on public.erp_registration_requests(status, created_at desc);

alter table public.erp_registration_requests enable row level security;
revoke all on public.erp_registration_requests from public, anon, authenticated;
grant select on public.erp_registration_requests to authenticated;

create or replace function public.zed_is_platform_admin()
returns boolean
language sql
stable
security definer
set search_path = public, auth, pg_temp
as $$
  select exists (
    select 1
    from public.erp_users u
    join public.erp_user_types t on t.id = u.user_type_id
    where u.auth_user_id = (select auth.uid())
      and u.is_active = true
      and t.is_active = true
      and t.name_ar ~* '(admin|ادمن|أدمن|مدير[[:space:]]*النظام|مسؤول[[:space:]]*النظام)'
  );
$$;

revoke all on function public.zed_is_platform_admin() from public, anon;
grant execute on function public.zed_is_platform_admin() to authenticated;

drop policy if exists erp_registration_requests_read_own_owner_admin on public.erp_registration_requests;
create policy erp_registration_requests_read_own_owner_admin
on public.erp_registration_requests
for select to authenticated
using (
  auth_user_id = (select auth.uid())
  or owner_user_id = (select auth.uid())
  or public.zed_is_platform_admin()
);

create or replace function public.capture_zed_registration_request()
returns trigger
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $$
declare
  v_meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  v_kind text := coalesce(v_meta ->> 'zed_registration_kind', '');
  v_name text := trim(coalesce(v_meta ->> 'zed_registration_name', v_meta ->> 'full_name', ''));
  v_phone text := trim(coalesce(v_meta ->> 'zed_registration_phone', v_meta ->> 'contact_phone', ''));
  v_activity_code text := nullif(trim(coalesce(v_meta ->> 'zed_registration_activity_code', '')), '');
  v_activity_name text := nullif(trim(coalesce(v_meta ->> 'zed_registration_activity_name', '')), '');
  v_type_id uuid := nullif(v_meta ->> 'zed_registration_user_type_id', '')::uuid;
  v_type_name text;
  v_account_kind text;
  v_company_id uuid;
  v_owner_user_id uuid;
  v_owner_erp_user_id uuid;
  v_workspace_id uuid;
  v_workspace_company_id uuid;
  v_request_id uuid;
begin
  if v_kind = '' then return new; end if;
  if v_kind not in ('new_activity','join_activity') then raise exception 'نوع طلب التسجيل غير صحيح.'; end if;
  if length(v_name) < 2 or length(v_name) > 160 then raise exception 'اسم النشاط أو المستخدم يجب أن يكون بين حرفين و160 حرفًا.'; end if;
  if coalesce(new.email, '') = '' or v_phone = '' then raise exception 'البريد الإلكتروني ورقم الهاتف مطلوبان لطلب التسجيل.'; end if;

  select id into v_company_id from public.erp_companies where is_active = true order by created_at limit 1;
  if v_company_id is null then raise exception 'لا توجد منشأة منصة نشطة لاستكمال طلب التسجيل.'; end if;

  select name_ar into v_type_name from public.erp_user_types
  where id = v_type_id and company_id = v_company_id and is_active = true;
  if v_type_name is null then raise exception 'نوع المستخدم المختار غير نشط أو غير معتمد.'; end if;

  v_account_kind := case
    when v_type_name = 'مورد' then 'supplier'
    when v_type_name = 'عميل' then 'customer'
    when v_type_name = 'مندوب' then 'supplier'
    else 'other'
  end;

  if v_kind = 'join_activity' then
    if v_activity_code is null then raise exception 'يجب اختيار النشاط القائم.'; end if;
    if not exists (select 1 from public.activity_types a where a.code = v_activity_code and a.is_active = true and a.show_in_app = true) then
      raise exception 'النشاط المختار غير متاح للتسجيل.';
    end if;

    select w.owner_user_id, u.id, w.id, coalesce(w.platform_company_id, v_company_id)
      into v_owner_user_id, v_owner_erp_user_id, v_workspace_id, v_workspace_company_id
    from public.erp_business_workspaces w
    join public.erp_users u on u.auth_user_id = w.owner_user_id
      and u.is_active = true and u.parent_user_id is null and u.primary_activity_code = v_activity_code
    where w.is_active = true and w.account_kind = v_account_kind
    order by w.created_at desc limit 1;

    if v_owner_user_id is null or v_owner_erp_user_id is null or v_workspace_id is null then
      raise exception 'لا يوجد مستخدم رئيسي نشط لهذا النشاط ونوع الحساب. لا يمكن إرسال طلب الانضمام.';
    end if;

    v_company_id := v_workspace_company_id;
    if not exists (select 1 from public.erp_user_types where id = v_type_id and company_id = v_company_id and is_active = true) then
      raise exception 'نوع المستخدم لا يتبع منشأة النشاط المختار.';
    end if;

    insert into public.erp_registration_requests (
      auth_user_id, request_kind, request_name, requester_email, requester_phone,
      requested_activity_code, requested_user_type_id, requested_user_type_name,
      account_kind, owner_user_id, owner_erp_user_id, workspace_id, platform_company_id, status
    ) values (
      new.id, v_kind, v_name, lower(new.email), v_phone,
      v_activity_code, v_type_id, v_type_name,
      v_account_kind, v_owner_user_id, v_owner_erp_user_id, v_workspace_id, v_company_id, 'pending_owner'
    ) returning id into v_request_id;

    insert into public.notifications(user_id, title, body, notification_type, related_id)
    values (v_owner_user_id, 'طلب انضمام إلى نشاطك',
      'طلب ' || v_name || ' الانضمام إلى نشاطك. يلزم اعتمادك قبل مراجعة الإدارة.',
      'registration_request', v_request_id::text);
  else
    if v_activity_name is null or length(v_activity_name) < 2 or length(v_activity_name) > 120 then
      raise exception 'اكتب اسم النشاط الجديد بشكل صحيح.';
    end if;
    if exists (select 1 from public.activity_types where lower(trim(name)) = lower(trim(v_activity_name))) then
      raise exception 'اسم النشاط مسجل بالفعل. اختر الانضمام إلى النشاط القائم.';
    end if;

    insert into public.erp_registration_requests (
      auth_user_id, request_kind, request_name, requester_email, requester_phone,
      requested_activity_name, requested_user_type_id, requested_user_type_name,
      account_kind, platform_company_id, status
    ) values (
      new.id, v_kind, v_name, lower(new.email), v_phone,
      v_activity_name, v_type_id, v_type_name, v_account_kind, v_company_id, 'pending_admin'
    ) returning id into v_request_id;

    insert into public.notifications(user_id, title, body, notification_type, related_id)
    select u.auth_user_id, 'طلب تسجيل نشاط جديد',
      'يوجد طلب تسجيل نشاط جديد باسم ' || v_activity_name || ' من ' || v_name || ' ويحتاج مراجعة الإدارة.',
      'registration_request', v_request_id::text
    from public.erp_users u join public.erp_user_types t on t.id = u.user_type_id
    where u.is_active = true and u.auth_user_id is not null and t.is_active = true
      and t.name_ar ~* '(admin|ادمن|أدمن|مدير[[:space:]]*النظام|مسؤول[[:space:]]*النظام)';
  end if;
  return new;
end;
$$;

revoke all on function public.capture_zed_registration_request() from public, anon, authenticated;
drop trigger if exists on_auth_user_created_zed_registration on auth.users;
create trigger on_auth_user_created_zed_registration
after insert on auth.users for each row execute function public.capture_zed_registration_request();

create or replace function public.zed_approve_registration_request(p_request_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $$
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
  if v_actor is null then raise exception 'يجب تسجيل الدخول لاعتماد الطلب.'; end if;
  select * into v_req from public.erp_registration_requests where id = p_request_id for update;
  if not found then raise exception 'طلب التسجيل غير موجود.'; end if;

  if v_req.status = 'pending_owner' and v_req.request_kind = 'join_activity' and v_req.owner_user_id = v_actor then
    update public.erp_registration_requests set owner_approved_at = now(), status = 'pending_admin', updated_at = now() where id = p_request_id;
    insert into public.notifications(user_id, title, body, notification_type, related_id)
    select u.auth_user_id, 'طلب تسجيل ينتظر اعتماد الإدارة',
      'وافق صاحب النشاط على طلب ' || v_req.request_name || '، والطلب الآن بانتظار اعتماد الإدارة.',
      'registration_request', p_request_id::text
    from public.erp_users u join public.erp_user_types t on t.id = u.user_type_id
    where u.is_active = true and u.auth_user_id is not null and t.is_active = true
      and t.name_ar ~* '(admin|ادمن|أدمن|مدير[[:space:]]*النظام|مسؤول[[:space:]]*النظام)';
    return jsonb_build_object('status','pending_admin','message','تمت موافقة صاحب النشاط، والطلب بانتظار اعتماد الإدارة.');
  end if;

  if not v_is_admin then raise exception 'ليس لديك صلاحية اعتماد طلب التسجيل إداريًا.'; end if;
  if v_req.status <> 'pending_admin' then raise exception 'لا يمكن اعتماد الطلب قبل اكتمال موافقة صاحب النشاط أو بعد حسمه.'; end if;
  if v_req.request_kind = 'join_activity' and v_req.owner_approved_at is null then raise exception 'يلزم اعتماد صاحب المستخدم الرئيسي للنشاط أولًا.'; end if;

  v_company_id := v_req.platform_company_id;
  select type_code, name_ar into v_type_code, v_type_name from public.erp_user_types
  where id = v_req.requested_user_type_id and company_id = v_company_id and is_active = true;
  if v_type_code is null then raise exception 'نوع المستخدم لم يعد نشطًا أو غير متاح في المنشأة.'; end if;

  if v_req.request_kind = 'new_activity' then
    select coalesce(max(substring(code from 4)::integer),0) + 1 into v_next_activity_number
    from public.activity_types where code ~ '^Act[0-9]{2}$';
    if v_next_activity_number > 99 then raise exception 'تم بلوغ الحد الأقصى لأكواد الأنشطة.'; end if;
    v_activity_code := 'Act' || lpad(v_next_activity_number::text, 2, '0');
    v_activity_name := v_req.requested_activity_name;
    insert into public.activity_types(name, code, sort_order, is_active, show_in_app)
    values (v_activity_name, v_activity_code, (select coalesce(max(sort_order),0) + 1 from public.activity_types), true, true);
    insert into public.erp_business_workspaces(owner_user_id, workspace_name, activity_type, account_kind, is_active, platform_company_id)
    values (v_req.auth_user_id, v_req.request_name, v_activity_code, v_req.account_kind, true, v_company_id)
    returning id into v_workspace_id;
  else
    v_activity_code := v_req.requested_activity_code;
    v_workspace_id := v_req.workspace_id;
    v_owner_erp_user_id := v_req.owner_erp_user_id;
    if not exists (select 1 from public.erp_users where id = v_owner_erp_user_id and is_active = true) then
      raise exception 'المستخدم الرئيسي للنشاط لم يعد نشطًا.';
    end if;
  end if;

  select coalesce(max(substring(user_code from 6 for 5)::integer),0) + 1 into v_next_user_number
  from public.erp_users
  where company_id = v_company_id and user_code ~ ('^Usr' || lpad(v_type_code::text,2,'0') || '[0-9]{5}$');
  if v_next_user_number > 99999 then raise exception 'تم بلوغ الحد الأقصى لترقيم هذا النوع من المستخدمين.'; end if;
  v_user_code := 'Usr' || lpad(v_type_code::text,2,'0') || lpad(v_next_user_number::text,5,'0');

  insert into public.erp_users(company_id, user_code, auth_user_id, name_ar, user_type_id, is_active, parent_user_id, primary_activity_code, allowed_activity_codes)
  values (v_company_id, v_user_code, v_req.auth_user_id, v_req.request_name, v_req.requested_user_type_id, true,
    case when v_req.request_kind = 'join_activity' then v_owner_erp_user_id else null end,
    v_activity_code, array[v_activity_code]);

  insert into public.erp_company_members(company_id, user_id, member_role, is_active)
  values (v_company_id, v_req.auth_user_id, case when v_req.request_kind = 'new_activity' then 'owner' else 'viewer' end, true)
  on conflict (company_id, user_id) do nothing;

  insert into public.erp_business_workspace_members(workspace_id, user_id, member_role, is_active, can_open_workspace, created_by, member_display_name)
  values (v_workspace_id, v_req.auth_user_id, case when v_req.request_kind = 'new_activity' then 'owner' else 'staff' end,
    true, true, case when v_req.request_kind = 'new_activity' then v_req.auth_user_id else v_req.owner_user_id end, v_req.request_name)
  on conflict (workspace_id, user_id) do nothing;

  update public.erp_registration_requests
  set status = 'approved', admin_approved_at = now(), approved_by = v_actor,
      requested_activity_code = v_activity_code, workspace_id = v_workspace_id, updated_at = now()
  where id = p_request_id;

  insert into public.notifications(user_id, title, body, notification_type, related_id)
  values (v_req.auth_user_id, 'تم اعتماد طلب التسجيل',
    'تم اعتماد طلب تسجيلك بنجاح. يمكنك الآن تسجيل الدخول باستخدام بريدك الإلكتروني وكلمة المرور واختيار النشاط ونوع المستخدم المسجلين.',
    'registration_approved', p_request_id::text);
  return jsonb_build_object('status','approved','activity_code',v_activity_code,'user_code',v_user_code);
end;
$$;

revoke all on function public.zed_approve_registration_request(uuid) from public, anon;
grant execute on function public.zed_approve_registration_request(uuid) to authenticated;

create or replace function public.zed_reject_registration_request(p_request_id uuid, p_reason text default null)
returns jsonb
language plpgsql
security definer
set search_path = public, auth, pg_temp
as $$
declare
  v_req public.erp_registration_requests%rowtype;
  v_actor uuid := (select auth.uid());
  v_is_admin boolean := public.zed_is_platform_admin();
begin
  if v_actor is null then raise exception 'يجب تسجيل الدخول لرفض الطلب.'; end if;
  select * into v_req from public.erp_registration_requests where id = p_request_id for update;
  if not found then raise exception 'طلب التسجيل غير موجود.'; end if;
  if v_req.status in ('approved','rejected') then raise exception 'تم حسم هذا الطلب بالفعل.'; end if;
  if not v_is_admin and not (v_req.request_kind = 'join_activity' and v_req.status = 'pending_owner' and v_req.owner_user_id = v_actor) then
    raise exception 'ليس لديك صلاحية رفض هذا الطلب.';
  end if;

  update public.erp_registration_requests
  set status = 'rejected', rejected_at = now(), rejected_by = v_actor,
      rejection_reason = nullif(trim(coalesce(p_reason,'')), ''), updated_at = now()
  where id = p_request_id;

  insert into public.notifications(user_id, title, body, notification_type, related_id)
  values (v_req.auth_user_id, 'لم تتم الموافقة على طلب التسجيل',
    coalesce(nullif(trim(coalesce(p_reason,'')), ''), 'لم تتم الموافقة على طلب التسجيل. يمكنك التواصل مع الإدارة لمعرفة التفاصيل.'),
    'registration_rejected', p_request_id::text);
  return jsonb_build_object('status','rejected');
end;
$$;

revoke all on function public.zed_reject_registration_request(uuid,text) from public, anon;
grant execute on function public.zed_reject_registration_request(uuid,text) to authenticated;
