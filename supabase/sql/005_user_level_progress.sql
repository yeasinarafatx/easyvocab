-- Cross-device user level progress sync
-- Safe & idempotent: does not modify or delete any existing tables or data.
-- Run this in Supabase SQL Editor.

begin;

create table if not exists public.user_level_progress (
  user_id uuid not null references auth.users(id) on delete cascade,
  level_id text not null,
  completed boolean not null default false,
  speak_completed boolean not null default false,
  last_studied_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, level_id)
);

create index if not exists idx_user_level_progress_user_id
  on public.user_level_progress (user_id);

create or replace function public.update_user_level_progress_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists user_level_progress_updated_at on public.user_level_progress;
create trigger user_level_progress_updated_at
before update on public.user_level_progress
for each row
execute function public.update_user_level_progress_updated_at();

alter table public.user_level_progress enable row level security;

revoke all on public.user_level_progress from public, anon;
grant select, insert, update, delete on public.user_level_progress to authenticated;

drop policy if exists "Users can read own level progress" on public.user_level_progress;
create policy "Users can read own level progress"
on public.user_level_progress
for select
to authenticated
using (user_id = auth.uid());

drop policy if exists "Users can insert own level progress" on public.user_level_progress;
create policy "Users can insert own level progress"
on public.user_level_progress
for insert
to authenticated
with check (user_id = auth.uid());

drop policy if exists "Users can update own level progress" on public.user_level_progress;
create policy "Users can update own level progress"
on public.user_level_progress
for update
to authenticated
using (user_id = auth.uid())
with check (user_id = auth.uid());

drop policy if exists "Users can delete own level progress" on public.user_level_progress;
create policy "Users can delete own level progress"
on public.user_level_progress
for delete
to authenticated
using (user_id = auth.uid());

commit;
