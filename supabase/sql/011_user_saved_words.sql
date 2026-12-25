-- VocabSpeak: User Saved / Favorite Words Table
-- Run once in Supabase SQL Editor to enable cross-device sync for Saved Words.

create table if not exists public.user_saved_words (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  word_key text not null,
  word text not null,
  bangla text not null,
  phonetic text,
  pos text,
  example text,
  example_bn text,
  synonyms text[] not null default '{}',
  antonyms text[] not null default '{}',
  stage text not null,
  file text not null,
  word_index integer not null default 0,
  saved_at timestamptz not null default now(),
  unique (user_id, word_key)
);

create index if not exists idx_user_saved_words_user_saved_at
  on public.user_saved_words (user_id, saved_at desc);

alter table public.user_saved_words enable row level security;

drop policy if exists "Users can view own saved words" on public.user_saved_words;
create policy "Users can view own saved words"
  on public.user_saved_words
  for select
  using (auth.uid() = user_id);

drop policy if exists "Users can insert own saved words" on public.user_saved_words;
create policy "Users can insert own saved words"
  on public.user_saved_words
  for insert
  with check (auth.uid() = user_id);

drop policy if exists "Users can update own saved words" on public.user_saved_words;
create policy "Users can update own saved words"
  on public.user_saved_words
  for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Users can delete own saved words" on public.user_saved_words;
create policy "Users can delete own saved words"
  on public.user_saved_words
  for delete
  using (auth.uid() = user_id);
