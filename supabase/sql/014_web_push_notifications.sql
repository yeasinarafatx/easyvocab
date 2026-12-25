-- Duolingo-style Web Push Notification Subscriptions & Delivery Logs
-- 100% Free VAPID Web Push (Zero third-party SaaS required)
-- Safe & idempotent: does not modify or delete any existing tables or data.
-- Run this in Supabase SQL Editor.

begin;

create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  device_label text,
  is_active boolean not null default true,
  last_error text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_push_subscriptions_user_active
  on public.push_subscriptions (user_id, is_active);

create index if not exists idx_push_subscriptions_active
  on public.push_subscriptions (is_active)
  where is_active = true;

create or replace function public.update_push_subscriptions_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists push_subscriptions_updated_at on public.push_subscriptions;
create trigger push_subscriptions_updated_at
before update on public.push_subscriptions
for each row
execute function public.update_push_subscriptions_updated_at();

alter table public.push_subscriptions enable row level security;

revoke all on public.push_subscriptions from public, anon, authenticated;
grant select, insert, update, delete on public.push_subscriptions to authenticated;

drop policy if exists "Users can manage own push subscriptions" on public.push_subscriptions;
create policy "Users can manage own push subscriptions"
on public.push_subscriptions
for all
to authenticated
using (user_id = auth.uid())
with check (user_id = auth.uid());

drop policy if exists "Admins can read all push subscriptions" on public.push_subscriptions;
create policy "Admins can read all push subscriptions"
on public.push_subscriptions
for select
to authenticated
using (public.is_admin_user());

-- Anti-spam delivery tracking + Admin Broadcast history
create table if not exists public.push_notification_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete set null,
  kind text not null check (kind in ('streak_rescue', 'mistake_review', 'comeback', 'daily_nudge', 'broadcast', 'test')),
  audience text not null default 'single',
  title text not null,
  body text not null,
  url text not null default '/dashboard',
  sent_date date not null default ((now() at time zone 'Asia/Dhaka')::date),
  delivered_count integer not null default 0,
  failed_count integer not null default 0,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now()
);

create index if not exists idx_push_logs_user_date_kind
  on public.push_notification_logs (user_id, sent_date, kind);

create index if not exists idx_push_logs_created_at
  on public.push_notification_logs (created_at desc);

alter table public.push_notification_logs enable row level security;

revoke all on public.push_notification_logs from public, anon, authenticated;
grant select on public.push_notification_logs to authenticated;

drop policy if exists "Admins can read push notification logs" on public.push_notification_logs;
create policy "Admins can read push notification logs"
on public.push_notification_logs
for select
to authenticated
using (public.is_admin_user());

commit;
