-- Landing Page CMS: Hero Video + Customizable FAQs with Optional Video
-- Safe & idempotent: does not modify or delete any existing tables or data.
-- Run this in Supabase SQL Editor.

begin;

create extension if not exists pgcrypto;

-- 1) Site settings (key-value JSONB for hero video, titles, promos)
create table if not exists public.site_settings (
  key text primary key,
  value jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

create or replace function public.update_site_settings_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists site_settings_updated_at on public.site_settings;
create trigger site_settings_updated_at
before update on public.site_settings
for each row
execute function public.update_site_settings_updated_at();

alter table public.site_settings enable row level security;

revoke all on public.site_settings from public, anon, authenticated;
grant select on public.site_settings to anon, authenticated;
grant insert, update, delete on public.site_settings to authenticated;

drop policy if exists "Anyone can read site settings" on public.site_settings;
create policy "Anyone can read site settings"
on public.site_settings
for select
to anon, authenticated
using (true);

drop policy if exists "Admins can manage site settings" on public.site_settings;
create policy "Admins can manage site settings"
on public.site_settings
for all
to authenticated
using (public.is_admin_user())
with check (public.is_admin_user());

-- Seed default hero video if missing
insert into public.site_settings (key, value)
values (
  'hero_video',
  jsonb_build_object(
    'videoUrl', 'https://www.youtube.com/watch?v=bNAsFteCeJE',
    'title', 'বিস্তারিত জানতে ভিডিওটি দেখুন'
  )
)
on conflict (key) do nothing;

-- 2) Landing FAQs (text + optional YouTube video URL)
create table if not exists public.landing_faqs (
  id uuid primary key default gen_random_uuid(),
  question text not null,
  answer text not null,
  video_url text,
  video_title text,
  sort_order integer not null default 0,
  visible boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_landing_faqs_visible_order
  on public.landing_faqs (visible, sort_order);

create or replace function public.update_landing_faqs_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists landing_faqs_updated_at on public.landing_faqs;
create trigger landing_faqs_updated_at
before update on public.landing_faqs
for each row
execute function public.update_landing_faqs_updated_at();

alter table public.landing_faqs enable row level security;

revoke all on public.landing_faqs from public, anon, authenticated;
grant select on public.landing_faqs to anon, authenticated;
grant insert, update, delete on public.landing_faqs to authenticated;

drop policy if exists "Anyone can read visible landing FAQs" on public.landing_faqs;
create policy "Anyone can read visible landing FAQs"
on public.landing_faqs
for select
to anon, authenticated
using (visible = true);

drop policy if exists "Admins can manage landing FAQs" on public.landing_faqs;
create policy "Admins can manage landing FAQs"
on public.landing_faqs
for all
to authenticated
using (public.is_admin_user())
with check (public.is_admin_user());

-- Seed default FAQs only if table is currently empty
insert into public.landing_faqs (question, answer, video_url, video_title, sort_order, visible)
select v.question, v.answer, v.video_url, v.video_title, v.sort_order, true
from (
  values
    ('অ্যাপটি কি ফ্রিতে ব্যবহার করা যাবে?', 'হ্যাঁ, প্রতিটি মডিউলের ''Level 1'' (এক্সাম মোডসহ) সবার জন্য একদম ফ্রি।', null::text, null::text, 1),
    ('পেমেন্ট করার পদ্ধতি কী?', 'বিকাশ বা নগদের ''Send Money'' অপশন ব্যবহার করে নিরাপদে পেমেন্ট করতে পারবেন।', null::text, null::text, 2),
    ('৪৯৯ টাকা কি প্রতি মাসে দিতে হবে?', 'না, এটি এককালীন পেমেন্ট। একবার কিনলে লাইফটাইম অ্যাক্সেস পাবেন।', null::text, null::text, 3),
    ('কতক্ষণ পর প্রিমিয়াম অ্যাক্সেস পাবো?', 'TrxID সাবমিট করার ১৫-৩০ মিনিটের মধ্যেই আপনার অ্যাকাউন্ট অ্যাক্টিভেট হয়ে যাবে।', null::text, null::text, 4),
    ('রিফান্ড পলিসি আছে কি?', 'ডিজিটাল প্রোডাক্ট হওয়ায় কোনো রিফান্ড নেই। কেনার আগে ফ্রি লেভেলগুলো ট্রাই করে নিন।', null::text, null::text, 5),
    ('৪৯৯ টাকার অফারটি কতদিন থাকবে?', 'এটি সীমিত সময়ের ''Early Bird'' অফার। অফার শেষ হলে মূল্য আবার ৳৯৯৯ হবে।', null::text, null::text, 6)
) as v(question, answer, video_url, video_title, sort_order)
where not exists (select 1 from public.landing_faqs);

commit;
