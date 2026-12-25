-- VocabSpeak v2.8: Dynamic Referral Percentages + Auto MFS Payment Verification Gateway
-- Safe, additive migration. Run once in Supabase SQL Editor.

begin;

create extension if not exists citext;

-- 1) Allow flexible creator commission_rate & buyer discount_percent (0% to 50%)
alter table public.referral_codes
  drop constraint if exists referral_codes_commission_rate_check;

alter table public.referral_codes
  add constraint referral_codes_commission_rate_check
  check (commission_rate >= 0 and commission_rate <= 50);

alter table public.referral_codes
  add column if not exists discount_percent numeric(5,2) not null default 10.00;

alter table public.referral_codes
  drop constraint if exists referral_codes_discount_percent_check;

alter table public.referral_codes
  add constraint referral_codes_discount_percent_check
  check (discount_percent >= 0 and discount_percent <= 50);

-- 2) Public-safe RPC returning dynamic discount & payable amount for a referral code
create or replace function public.resolve_referral_code_details(
  p_referral_code text
)
returns table (
  code_id uuid,
  code text,
  discount_percent numeric(5,2),
  commission_rate numeric(5,2),
  base_amount numeric(10,2),
  payable_amount numeric(10,2)
)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_base numeric(10,2) := 499.00;
begin
  if nullif(trim(coalesce(p_referral_code, '')), '') is null then
    return;
  end if;

  return query
  select
    rc.id as code_id,
    rc.code::text as code,
    rc.discount_percent,
    rc.commission_rate,
    v_base as base_amount,
    greatest(1.00, round((v_base * (100.00 - rc.discount_percent) / 100.00)::numeric, 0))::numeric(10,2) as payable_amount
  from public.referral_codes rc
  where rc.code = trim(p_referral_code)
    and rc.is_active = true
  limit 1;
end;
$$;

grant execute on function public.resolve_referral_code_details(text) to authenticated, anon;

-- 3) Update manual review_payment_request to use each creator's dynamic commission_rate
create or replace function public.review_payment_request(
  p_request_id bigint,
  p_decision text,
  p_review_note text default null
)
returns public.payment_requests
language plpgsql
security definer
set search_path = public
as $$
declare
  v_actor uuid := auth.uid();
  v_is_admin boolean;
  v_request public.payment_requests;
  v_creator_id uuid;
  v_commission_rate numeric(5,2);
  v_commission_amount numeric(12,2);
  v_code_id uuid;
  v_inserted_id bigint;
begin
  if v_actor is null then
    raise exception 'Not authenticated';
  end if;

  select exists(
    select 1 from public.admin_users a where a.user_id = v_actor
  ) into v_is_admin;

  if not v_is_admin then
    raise exception 'Only admin can review requests';
  end if;

  if p_decision not in ('approved', 'rejected') then
    raise exception 'Invalid decision. Use approved or rejected';
  end if;

  select * into v_request
  from public.payment_requests
  where id = p_request_id
  for update;

  if not found then
    raise exception 'Payment request not found';
  end if;

  if v_request.status <> 'pending' then
    raise exception 'This request is already reviewed';
  end if;

  update public.payment_requests
  set
    status = p_decision,
    review_note = p_review_note,
    reviewed_by = v_actor,
    reviewed_at = now()
  where id = p_request_id
  returning * into v_request;

  if p_decision = 'approved' then
    update public.profiles
    set
      is_premium = true,
      premium_unlocked_at = now(),
      premium_expires_at = null
    where id = v_request.user_id;

    if v_request.referral_code_id is not null then
      select id, creator_id, commission_rate
      into v_code_id, v_creator_id, v_commission_rate
      from public.referral_codes
      where id = v_request.referral_code_id
      limit 1;
    elsif nullif(trim(coalesce(v_request.referral_code::text, '')), '') is not null then
      select rc.id, rc.creator_id, rc.commission_rate
      into v_code_id, v_creator_id, v_commission_rate
      from public.referral_codes rc
      where rc.code = trim(v_request.referral_code::text)
        and rc.is_active = true
      limit 1;
    end if;

    if v_code_id is not null and v_creator_id is not null then
      v_commission_amount := round((v_request.amount::numeric * coalesce(v_commission_rate, 10.00) / 100.00)::numeric, 2);

      insert into public.referral_sales (
        payment_request_id,
        creator_id,
        referral_code_id,
        payment_amount,
        commission_amount,
        status
      ) values (
        v_request.id,
        v_creator_id,
        v_code_id,
        v_request.amount,
        v_commission_amount,
        'unpaid'
      )
      on conflict (payment_request_id) do nothing
      returning id into v_inserted_id;

      if v_inserted_id is not null then
        update public.referral_creators
        set
          total_sales_count = total_sales_count + 1,
          total_sales_amount = total_sales_amount + v_request.amount,
          total_commission_amount = total_commission_amount + v_commission_amount
        where id = v_creator_id;
      end if;
    end if;
  end if;

  insert into public.admin_actions (actor_user_id, action, target_table, target_id, details)
  values (
    v_actor,
    'review_payment_request',
    'payment_requests',
    p_request_id::text,
    jsonb_build_object(
      'decision', p_decision,
      'note', p_review_note,
      'referral_code_id', v_request.referral_code_id,
      'referral_code', v_request.referral_code
    )
  );

  return v_request;
end;
$$;

-- 4) Incoming authentic MFS SMS table (populated by VocabSpeak Access Manager Android App)
create table if not exists public.incoming_mfs_sms (
  id bigint generated always as identity primary key,
  provider text not null check (provider in ('bkash', 'nagad')),
  sender_id text not null,
  sender_mobile text not null,
  trx_id citext not null unique,
  amount numeric(10,2) not null,
  raw_message text not null,
  device_name text,
  is_test boolean not null default false,
  matched_request_id bigint references public.payment_requests(id) on delete set null,
  matched_at timestamptz,
  received_at timestamptz not null default now()
);

create index if not exists idx_incoming_mfs_sms_provider_trx
  on public.incoming_mfs_sms (provider, trx_id);

create index if not exists idx_incoming_mfs_sms_received_at
  on public.incoming_mfs_sms (received_at desc);

alter table public.incoming_mfs_sms enable row level security;
revoke all on public.incoming_mfs_sms from anon, authenticated;

-- Admin can read incoming SMS inside Supabase Studio or Admin Dashboard
grant select on public.incoming_mfs_sms to authenticated;
drop policy if exists incoming_mfs_sms_select_admin on public.incoming_mfs_sms;
create policy incoming_mfs_sms_select_admin
  on public.incoming_mfs_sms
  for select
  to authenticated
  using (
    exists (select 1 from public.admin_users a where a.user_id = auth.uid())
  );

-- 5) Gateway device heartbeat table (shows if Android phone is online)
create table if not exists public.gateway_devices (
  device_id text primary key,
  device_name text not null,
  app_version text,
  battery_level integer,
  last_seen_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.gateway_devices enable row level security;
revoke all on public.gateway_devices from anon, authenticated;
grant select on public.gateway_devices to authenticated;

drop policy if exists gateway_devices_select_admin on public.gateway_devices;
create policy gateway_devices_select_admin
  on public.gateway_devices
  for select
  to authenticated
  using (
    exists (select 1 from public.admin_users a where a.user_id = auth.uid())
  );

-- 6) Atomic auto-approval function (invoked ONLY by Next.js server with service_role)
create or replace function public.auto_approve_payment_request(
  p_request_id bigint,
  p_sms_id bigint
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_request public.payment_requests;
  v_sms public.incoming_mfs_sms;
  v_code_id uuid;
  v_creator_id uuid;
  v_commission_rate numeric(5,2);
  v_commission_amount numeric(12,2);
  v_inserted_id bigint;
begin
  select * into v_request
  from public.payment_requests
  where id = p_request_id
  for update;

  if not found or v_request.status <> 'pending' then
    return false;
  end if;

  select * into v_sms
  from public.incoming_mfs_sms
  where id = p_sms_id
  for update;

  if not found or v_sms.matched_request_id is not null then
    return false;
  end if;

  -- Safety checks: method, trx_id, and amount must satisfy the request
  if lower(v_sms.provider) <> lower(v_request.method) then
    return false;
  end if;

  if lower(trim(v_sms.trx_id::text)) <> lower(trim(v_request.trx_id::text)) then
    return false;
  end if;

  if v_sms.amount < v_request.amount then
    return false;
  end if;

  -- Approve request
  update public.payment_requests
  set
    status = 'approved',
    review_note = case
      when v_sms.is_test then 'Auto-verified (Test Mode)'
      else 'Auto-verified via VocabSpeak Access Manager'
    end,
    reviewed_at = now()
  where id = p_request_id;

  -- Mark SMS as consumed (prevents reuse)
  update public.incoming_mfs_sms
  set
    matched_request_id = p_request_id,
    matched_at = now()
  where id = p_sms_id;

  -- Unlock user premium access immediately
  update public.profiles
  set
    is_premium = true,
    premium_unlocked_at = now(),
    premium_expires_at = null
  where id = v_request.user_id;

  -- Credit referral creator automatically if a referral code was used
  if v_request.referral_code_id is not null then
    select id, creator_id, commission_rate
    into v_code_id, v_creator_id, v_commission_rate
    from public.referral_codes
    where id = v_request.referral_code_id
    limit 1;
  elsif nullif(trim(coalesce(v_request.referral_code::text, '')), '') is not null then
    select rc.id, rc.creator_id, rc.commission_rate
    into v_code_id, v_creator_id, v_commission_rate
    from public.referral_codes rc
    where rc.code = trim(v_request.referral_code::text)
      and rc.is_active = true
    limit 1;
  end if;

  if v_code_id is not null and v_creator_id is not null then
    v_commission_amount := round((v_request.amount::numeric * coalesce(v_commission_rate, 10.00) / 100.00)::numeric, 2);

    insert into public.referral_sales (
      payment_request_id,
      creator_id,
      referral_code_id,
      payment_amount,
      commission_amount,
      status
    ) values (
      v_request.id,
      v_creator_id,
      v_code_id,
      v_request.amount,
      v_commission_amount,
      'unpaid'
    )
    on conflict (payment_request_id) do nothing
    returning id into v_inserted_id;

    if v_inserted_id is not null then
      update public.referral_creators
      set
        total_sales_count = total_sales_count + 1,
        total_sales_amount = total_sales_amount + v_request.amount,
        total_commission_amount = total_commission_amount + v_commission_amount
      where id = v_creator_id;
    end if;
  end if;

  return true;
end;
$$;

revoke all on function public.auto_approve_payment_request(bigint, bigint) from public, anon, authenticated;
grant execute on function public.auto_approve_payment_request(bigint, bigint) to service_role;

commit;
