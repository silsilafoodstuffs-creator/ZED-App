-- Controlled netting between the same party's receivable and payable balances.
-- Requests are revalidated at approval; the offset is posted as one balanced journal entry.
create table if not exists public.erp_party_offset_requests (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.erp_companies(id) on delete restrict,
  party_id uuid not null references public.erp_parties(id) on delete restrict,
  amount numeric(16,2) not null check (amount > 0),
  request_date date not null default current_date,
  status text not null default 'pending' check (status in ('pending','approved','cancelled')),
  notes text,
  created_by uuid,
  approved_by uuid,
  approved_at timestamptz,
  journal_entry_id uuid references public.erp_journal_entries(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint erp_party_offset_requests_approval_state check (
    (status = 'approved' and approved_by is not null and approved_at is not null and journal_entry_id is not null)
    or status <> 'approved'
  )
);

create index if not exists erp_party_offset_requests_party_idx
  on public.erp_party_offset_requests(company_id, party_id, created_at desc);
create index if not exists erp_party_offset_requests_status_idx
  on public.erp_party_offset_requests(company_id, status, created_at desc);

alter table public.erp_party_offset_requests enable row level security;
revoke all on public.erp_party_offset_requests from anon, authenticated;
grant select on public.erp_party_offset_requests to authenticated;

drop policy if exists erp_party_offset_requests_select_member on public.erp_party_offset_requests;
create policy erp_party_offset_requests_select_member
  on public.erp_party_offset_requests for select to authenticated
  using (public.erp_user_can_access_company(company_id));

create or replace function public.erp_request_party_offset(
  p_party_id uuid,
  p_amount numeric,
  p_notes text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_company_id uuid;
  v_can_customer boolean;
  v_can_supplier boolean;
  v_ar_account uuid;
  v_ap_account uuid;
  v_receivable numeric(16,2);
  v_payable numeric(16,2);
  v_request_id uuid;
begin
  if auth.uid() is null then raise exception 'يجب تسجيل الدخول لطلب المقاصة.'; end if;
  if p_amount is null or p_amount <= 0 then raise exception 'قيمة المقاصة يجب أن تكون أكبر من صفر.'; end if;

  select p.company_id,p.can_be_customer,p.can_be_supplier
    into v_company_id,v_can_customer,v_can_supplier
  from public.erp_parties p
  where p.id=p_party_id and p.is_active
  for update;
  if v_company_id is null then raise exception 'الطرف غير موجود أو غير نشط.'; end if;
  if not coalesce(v_can_customer,false) or not coalesce(v_can_supplier,false) then
    raise exception 'المقاصة تتطلب أن يكون الطرف مفعّلًا كعميل ومورد معًا.';
  end if;
  if not public.erp_user_has_company_role(v_company_id,array['owner','admin','manager','accountant']::text[]) then
    raise exception 'لا تملك صلاحية طلب مقاصة مالية.';
  end if;

  select m.accounts_receivable_account_id,m.accounts_payable_account_id
    into v_ar_account,v_ap_account
  from public.erp_operational_account_mappings m
  where m.company_id=v_company_id;
  if v_ar_account is null or v_ap_account is null then
    raise exception 'يجب إعداد حسابي مراقبة العملاء والموردين أولًا.';
  end if;

  select coalesce(sum(jl.debit-jl.credit),0)
    into v_receivable
  from public.erp_journal_lines jl
  join public.erp_journal_entries je on je.id=jl.entry_id
  where je.company_id=v_company_id and je.status='posted'
    and jl.party_id=p_party_id and jl.account_id=v_ar_account;

  select coalesce(sum(jl.credit-jl.debit),0)
    into v_payable
  from public.erp_journal_lines jl
  join public.erp_journal_entries je on je.id=jl.entry_id
  where je.company_id=v_company_id and je.status='posted'
    and jl.party_id=p_party_id and jl.account_id=v_ap_account;

  if p_amount > least(greatest(v_receivable,0),greatest(v_payable,0)) then
    raise exception 'قيمة المقاصة تتجاوز المديونية المتبادلة المتاحة. مدين العميل: %, دائن المورد: %.',v_receivable,v_payable;
  end if;

  insert into public.erp_party_offset_requests(company_id,party_id,amount,request_date,notes,created_by)
  values(v_company_id,p_party_id,round(p_amount,2),current_date,nullif(trim(p_notes),''),auth.uid())
  returning id into v_request_id;
  return v_request_id;
end;
$$;

create or replace function public.erp_approve_party_offset(p_request_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_request public.erp_party_offset_requests%rowtype;
  v_company_id uuid;
  v_ar_account uuid;
  v_ap_account uuid;
  v_receivable numeric(16,2);
  v_payable numeric(16,2);
  v_entry_id uuid;
  v_lines jsonb;
begin
  if auth.uid() is null then raise exception 'يجب تسجيل الدخول لاعتماد المقاصة.'; end if;
  select * into v_request
  from public.erp_party_offset_requests
  where id=p_request_id
  for update;
  if not found then raise exception 'طلب المقاصة غير موجود.'; end if;
  if v_request.status<>'pending' then raise exception 'طلب المقاصة لم يعد في حالة انتظار.'; end if;
  if not public.erp_user_has_company_role(v_request.company_id,array['owner','admin','accountant']::text[]) then
    raise exception 'اعتماد المقاصة يتطلب صلاحية مالك أو مدير أو محاسب.';
  end if;

  select p.company_id into v_company_id
  from public.erp_parties p
  where p.id=v_request.party_id and p.is_active
    and p.can_be_customer=true and p.can_be_supplier=true
  for update;
  if v_company_id is null or v_company_id<>v_request.company_id then
    raise exception 'لم يعد الطرف مؤهلًا للمقاصة كعميل ومورد.';
  end if;

  select m.accounts_receivable_account_id,m.accounts_payable_account_id
    into v_ar_account,v_ap_account
  from public.erp_operational_account_mappings m
  where m.company_id=v_company_id;
  if v_ar_account is null or v_ap_account is null then
    raise exception 'يجب إعداد حسابي مراقبة العملاء والموردين أولًا.';
  end if;

  select coalesce(sum(jl.debit-jl.credit),0)
    into v_receivable
  from public.erp_journal_lines jl
  join public.erp_journal_entries je on je.id=jl.entry_id
  where je.company_id=v_company_id and je.status='posted'
    and jl.party_id=v_request.party_id and jl.account_id=v_ar_account;

  select coalesce(sum(jl.credit-jl.debit),0)
    into v_payable
  from public.erp_journal_lines jl
  join public.erp_journal_entries je on je.id=jl.entry_id
  where je.company_id=v_company_id and je.status='posted'
    and jl.party_id=v_request.party_id and jl.account_id=v_ap_account;

  if v_request.amount > least(greatest(v_receivable,0),greatest(v_payable,0)) then
    raise exception 'تغيرت الأرصدة منذ تقديم الطلب؛ لا يمكن اعتماد هذه المقاصة. مدين العميل: %, دائن المورد: %.',v_receivable,v_payable;
  end if;

  v_lines:=jsonb_build_array(
    jsonb_build_object('account_id',v_ap_account,'debit',v_request.amount,'credit',0,'party_id',v_request.party_id,'description','تخفيض مديونية المورد بمقاصة معتمدة'),
    jsonb_build_object('account_id',v_ar_account,'debit',0,'credit',v_request.amount,'party_id',v_request.party_id,'description','تخفيض مديونية العميل بمقاصة معتمدة')
  );
  v_entry_id:=public.erp_save_journal_draft(
    v_company_id,v_request.request_date,
    'مقاصة معتمدة بين رصيد العميل والمورد — '||v_request.id::text,
    v_lines,null
  );
  perform public.erp_post_journal_entry(v_entry_id);

  update public.erp_party_offset_requests
  set status='approved',approved_by=auth.uid(),approved_at=now(),journal_entry_id=v_entry_id,updated_at=now()
  where id=v_request.id and status='pending';
  return v_entry_id;
end;
$$;

revoke all on function public.erp_request_party_offset(uuid,numeric,text) from public;
revoke all on function public.erp_approve_party_offset(uuid) from public;
grant execute on function public.erp_request_party_offset(uuid,numeric,text) to authenticated;
grant execute on function public.erp_approve_party_offset(uuid) to authenticated;
