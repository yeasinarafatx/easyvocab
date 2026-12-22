-- Landing Page User Reviews / Testimonials CMS Table
-- Safe & idempotent: run once in Supabase SQL Editor.

begin;

create table if not exists public.landing_testimonials (
  id uuid primary key default gen_random_uuid(),
  author_name text not null,
  author_role text not null,
  quote text not null,
  rating integer not null default 5 check (rating between 1 and 5),
  photo_key text,
  visible boolean not null default true,
  sort_order integer not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_landing_testimonials_visible_order
  on public.landing_testimonials (visible, sort_order asc, created_at desc);

alter table public.landing_testimonials enable row level security;

revoke all on public.landing_testimonials from public, anon, authenticated;
grant select on public.landing_testimonials to anon, authenticated;
grant insert, update, delete on public.landing_testimonials to authenticated;

drop policy if exists "Anyone can read visible testimonials" on public.landing_testimonials;
create policy "Anyone can read visible testimonials"
on public.landing_testimonials
for select
to anon, authenticated
using (visible = true or public.is_admin_user());

drop policy if exists "Admins can manage testimonials" on public.landing_testimonials;
create policy "Admins can manage testimonials"
on public.landing_testimonials
for all
to authenticated
using (public.is_admin_user())
with check (public.is_admin_user());

commit;
