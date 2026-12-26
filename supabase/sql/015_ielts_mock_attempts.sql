-- IELTS Computer-Delivered Mock Test Progress & Analytics Table
-- Safe & idempotent: does not modify or delete any existing tables or data.
-- Run this in Supabase SQL Editor whenever you want cloud persistence & admin analytics for IELTS Mock Tests.

begin;

create table if not exists public.ielts_mock_attempts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  test_slug text not null check (test_slug ~ '^test-[0-9]{1,2}$'),
  module text not null check (module in ('reading', 'listening')),
  correct_count integer not null check (correct_count >= 0 and correct_count <= 40),
  total_questions integer not null default 40,
  band_score numeric(3,1) not null check (band_score >= 0 and band_score <= 9.0),
  part_scores jsonb not null default '[]'::jsonb,
  time_spent_seconds integer not null default 0,
  completed_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create index if not exists idx_ielts_mock_attempts_user
  on public.ielts_mock_attempts (user_id, completed_at desc);

create index if not exists idx_ielts_mock_attempts_test_module
  on public.ielts_mock_attempts (test_slug, module);

alter table public.ielts_mock_attempts enable row level security;

revoke all on public.ielts_mock_attempts from public, anon, authenticated;
grant select, insert on public.ielts_mock_attempts to authenticated;

drop policy if exists "Users can read own ielts mock attempts" on public.ielts_mock_attempts;
create policy "Users can read own ielts mock attempts"
on public.ielts_mock_attempts
for select
to authenticated
using (user_id = auth.uid());

drop policy if exists "Users can insert own ielts mock attempts" on public.ielts_mock_attempts;
create policy "Users can insert own ielts mock attempts"
on public.ielts_mock_attempts
for insert
to authenticated
with check (user_id = auth.uid());

drop policy if exists "Admins can read all ielts mock attempts" on public.ielts_mock_attempts;
create policy "Admins can read all ielts mock attempts"
on public.ielts_mock_attempts
for select
to authenticated
using (public.is_admin_user());

commit;
