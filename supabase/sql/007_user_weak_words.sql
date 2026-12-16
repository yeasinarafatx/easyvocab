-- Smart Mistake Review: track frequently missed words per user (cross-device synced)
-- Safe & idempotent: does not modify or delete any existing tables or data.
-- Run this in Supabase SQL Editor.

begin;

create table if not exists public.user_weak_words (
  user_id uuid not null references auth.users(id) on delete cascade,
  word_key text not null,
  word text not null,
  bangla text not null,
  phonetic text,
  pos text,
  example text,
  synonyms jsonb not null default '[]'::jsonb,
  antonyms jsonb not null default '[]'::jsonb,
  stage text not null,
  file text not null,
  word_index integer not null default 0,
  mistake_count integer not null default 1,
  mastered boolean not null default false,
  last_missed_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, word_key)
);

create index if not exists idx_user_weak_words_user_active
  on public.user_weak_words (user_id, mastered, mistake_count desc);

create or replace function public.update_user_weak_words_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists user_weak_words_updated_at on public.user_weak_words;
create trigger user_weak_words_updated_at
before update on public.user_weak_words
for each row
execute function public.update_user_weak_words_updated_at();

alter table public.user_weak_words enable row level security;

revoke all on public.user_weak_words from public, anon, authenticated;
grant select, insert, update, delete on public.user_weak_words to authenticated;

drop policy if exists "Users can manage own weak words" on public.user_weak_words;
create policy "Users can manage own weak words"
on public.user_weak_words
for all
to authenticated
using (user_id = auth.uid())
with check (user_id = auth.uid());

drop policy if exists "Admins can read all weak words for analytics" on public.user_weak_words;
create policy "Admins can read all weak words for analytics"
on public.user_weak_words
for select
to authenticated
using (public.is_admin_user());

commit;
