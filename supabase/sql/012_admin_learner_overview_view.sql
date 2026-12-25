-- VocabSpeak: Admin Learner Overview View (Visible in Supabase Table Editor)
-- Shows Name, Mobile Number, Email, Premium Status, Words Learned, Active Days, Saved Words & Last Studied
-- Security: Revoked from anon & authenticated so ONLY Supabase Studio / Admin can view it.

create or replace view public.admin_learner_overview as
with progress_agg as (
  select
    p.user_id,
    count(*) filter (where p.completed = true and p.level_id not like 'demo-%')::integer as completed_levels,
    count(*) filter (where p.speak_completed = true and p.level_id not like 'demo-%')::integer as speak_levels_done,
    max(p.last_studied_at) as last_studied_at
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
saved_agg as (
  select
    s.user_id,
    count(*)::integer as saved_words_count
  from public.user_saved_words s
  group by s.user_id
),
latest_payment as (
  select distinct on (pr.user_id)
    pr.user_id,
    pr.sender_mobile,
    pr.status as payment_status
  from public.payment_requests pr
  order by pr.user_id, pr.created_at desc
)
select
  coalesce(
    nullif(trim(u.raw_user_meta_data->>'full_name'), ''),
    nullif(trim(u.raw_user_meta_data->>'name'), ''),
    split_part(coalesce(u.email, ''), '@', 1),
    'Unknown'
  ) as full_name,
  coalesce(
    nullif(trim(lp.sender_mobile), ''),
    nullif(trim(u.phone), ''),
    '—'
  ) as mobile,
  u.email,
  coalesce(prof.is_premium, false) as is_premium,
  coalesce(pa.completed_levels, 0) as completed_levels,
  (coalesce(pa.completed_levels, 0) * 20)::integer as total_words_learned,
  coalesce(pa.speak_levels_done, 0) as speak_levels_done,
  coalesce(aa.active_days, 0) as active_days,
  coalesce(sa.saved_words_count, 0) as saved_words_count,
  pa.last_studied_at,
  u.created_at as joined_at,
  u.id as user_id
from auth.users u
left join public.profiles prof on prof.id = u.id
left join progress_agg pa on pa.user_id = u.id
left join activity_agg aa on aa.user_id = u.id
left join saved_agg sa on sa.user_id = u.id
left join latest_payment lp on lp.user_id = u.id
where u.deleted_at is null
order by total_words_learned desc, pa.last_studied_at desc nulls last, u.created_at desc;

revoke all on public.admin_learner_overview from anon, authenticated;
