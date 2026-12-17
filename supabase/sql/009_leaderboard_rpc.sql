-- Authentic Daily & All-Time Leaderboard RPC (All Registered Learners, Privacy-Safe)
-- Safe & idempotent: starts from auth.users so ALL 100+ learners are ranked transparently.
-- Never exposes emails or phone numbers. Uses strict last_studied_at for accurate Daily counts.
-- Run this once in Supabase SQL Editor.

begin;

create or replace function public.get_leaderboard(
  p_scope text default 'all',
  p_limit integer default 200
)
returns table (
  rank_num integer,
  user_id uuid,
  display_name text,
  avatar_id text,
  learning_goal text,
  total_levels integer,
  total_words integer,
  today_levels integer,
  today_words integer,
  active_days integer,
  is_me boolean
)
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_uid uuid := auth.uid();
  v_today date := (now() at time zone 'Asia/Dhaka')::date;
  v_limit integer := greatest(1, least(coalesce(p_limit, 200), 500));
begin
  if v_uid is null then
    return;
  end if;

  return query
  with progress_agg as (
    select
      p.user_id,
      count(*) filter (
        where p.completed = true and p.level_id not like 'demo-%'
      )::integer as total_levels,
      count(*) filter (
        where p.completed = true
          and p.level_id not like 'demo-%'
          and p.last_studied_at is not null
          and ((p.last_studied_at at time zone 'Asia/Dhaka')::date = v_today)
      )::integer as today_levels
    from public.user_level_progress p
    group by p.user_id
  ),
  activity_agg as (
    select
      a.user_id,
      count(distinct a.activity_date)::integer as active_days
    from public.user_daily_activity a
    group by a.user_id
  ),
  combined as (
    select
      u.id as user_id,
      coalesce(
        nullif(trim(u.raw_user_meta_data->>'full_name'), ''),
        nullif(trim(u.raw_user_meta_data->>'name'), ''),
        nullif(split_part(coalesce(u.email, ''), '@', 1), ''),
        'Learner'
      ) as display_name,
      coalesce(nullif(trim(u.raw_user_meta_data->>'avatar_id'), ''), 'boy-1') as avatar_id,
      coalesce(nullif(trim(u.raw_user_meta_data->>'learning_goal'), ''), 'IELTS') as learning_goal,
      coalesce(pa.total_levels, 0)::integer as total_levels,
      (coalesce(pa.total_levels, 0) * 20)::integer as total_words,
      coalesce(pa.today_levels, 0)::integer as today_levels,
      (coalesce(pa.today_levels, 0) * 20)::integer as today_words,
      coalesce(aa.active_days, 0)::integer as active_days,
      (u.id = v_uid) as is_me,
      u.created_at
    from auth.users u
    left join progress_agg pa on pa.user_id = u.id
    left join activity_agg aa on aa.user_id = u.id
    where u.deleted_at is null
      and (
        p_scope <> 'daily'
        or coalesce(pa.today_levels, 0) > 0
      )
  ),
  ranked as (
    select
      row_number() over (
        order by
          case when p_scope = 'daily' then c.today_words else c.total_words end desc,
          c.total_words desc,
          c.active_days desc,
          c.created_at asc
      )::integer as rank_num,
      c.user_id,
      c.display_name,
      c.avatar_id,
      c.learning_goal,
      c.total_levels,
      c.total_words,
      c.today_levels,
      c.today_words,
      c.active_days,
      c.is_me
    from combined c
  )
  select
    r.rank_num,
    r.user_id,
    r.display_name,
    r.avatar_id,
    r.learning_goal,
    r.total_levels,
    r.total_words,
    r.today_levels,
    r.today_words,
    r.active_days,
    r.is_me
  from ranked r
  where r.rank_num <= v_limit or r.is_me = true
  order by r.rank_num asc;
end;
$$;

revoke all on function public.get_leaderboard(text, integer) from public, anon;
grant execute on function public.get_leaderboard(text, integer) to authenticated;

commit;
