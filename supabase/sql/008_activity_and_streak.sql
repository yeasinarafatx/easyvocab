-- Lightweight daily module usage & streak tracking for retention analytics
-- Safe & idempotent: 1 row per user per day per module (scales cleanly to 10k+ users).
-- Run this in Supabase SQL Editor.

begin;

create table if not exists public.user_daily_activity (
  user_id uuid not null references auth.users(id) on delete cascade,
  activity_date date not null default current_date,
  module text not null check (module in ('learn', 'flashcard', 'speak', 'review', 'resources')),
  actions_count integer not null default 1,
  updated_at timestamptz not null default now(),
  primary key (user_id, activity_date, module)
);

create index if not exists idx_user_daily_activity_date
  on public.user_daily_activity (activity_date desc);

create index if not exists idx_user_daily_activity_module_date
  on public.user_daily_activity (module, activity_date desc);

alter table public.user_daily_activity enable row level security;

revoke all on public.user_daily_activity from public, anon, authenticated;
grant select, insert, update on public.user_daily_activity to authenticated;

drop policy if exists "Users can manage own daily activity" on public.user_daily_activity;
create policy "Users can manage own daily activity"
on public.user_daily_activity
for all
to authenticated
using (user_id = auth.uid())
with check (user_id = auth.uid());

drop policy if exists "Admins can read all daily activity" on public.user_daily_activity;
create policy "Admins can read all daily activity"
on public.user_daily_activity
for select
to authenticated
using (public.is_admin_user());

-- Atomic increment RPC so concurrent taps never conflict
create or replace function public.log_user_activity(p_module text)
returns void
language plpgsql
security invoker
set search_path = public
as $$
begin
  if auth.uid() is null then
    return;
  end if;

  if p_module not in ('learn', 'flashcard', 'speak', 'review', 'resources') then
    return;
  end if;

  insert into public.user_daily_activity (user_id, activity_date, module, actions_count, updated_at)
  values (auth.uid(), current_date, p_module, 1, now())
  on conflict (user_id, activity_date, module)
  do update set
    actions_count = public.user_daily_activity.actions_count + 1,
    updated_at = now();
end;
$$;

revoke all on function public.log_user_activity(text) from public, anon;
grant execute on function public.log_user_activity(text) to authenticated;

commit;
