

create table if not exists public.members (
  id text primary key,
  name text not null,
  studentId text not null default '',
  cfHandle text not null,
  vjudgeHandle text not null,
  rating integer not null default 800,
  maxRating integer not null default 800,
  rank text not null default 'Newbie',
  avatar text not null,
  totalSolved integer not null default 0,
  solvedThisWeek integer not null default 0,
  department text not null,
  session text not null
);

create table if not exists public.pending_members (
  id text primary key,
  name text not null,
  studentId text not null default '',
  cfHandle text not null,
  vjudgeHandle text not null,
  rating integer not null default 800,
  maxRating integer not null default 800,
  rank text not null default 'Newbie',
  avatar text not null,
  totalSolved integer not null default 0,
  solvedThisWeek integer not null default 0,
  department text not null,
  session text not null
);

create table if not exists public.upcoming_contests (
  id text primary key,
  title text not null,
  startTime text not null,
  vjudgeLink text not null,
  createdBy text not null,
  durationMinutes integer not null default 120
);

create table if not exists public.pending_upcoming_contests (
  id text primary key,
  title text not null,
  startTime text not null,
  vjudgeLink text not null,
  createdBy text not null,
  durationMinutes integer not null default 120
);

create table if not exists public.achievements (
  id text primary key,
  teamName text not null,
  members text not null,
  contest text not null,
  platform text not null check (platform in ('ICPC', 'NCPC', 'IUPC')),
  position text not null,
  topPercent numeric,
  totalParticipants integer,
  year integer not null,
  createdAt text not null
);

create table if not exists public.events (
  id text primary key,
  title text not null,
  content text not null,
  contestLink text not null,
  isActive boolean not null default true,
  createdAt text not null,
  updatedAt text not null
);

create table if not exists public.app_settings (
  key text primary key,
  value text not null
);

-- Admin mapping for role checks.
-- Add rows manually after creating admin auth users.
create table if not exists public.admin_users (
  user_id uuid primary key references auth.users(id) on delete cascade
);

-- Explicit grants so anon/authenticated users can hit PostgREST endpoints.
-- RLS policies below still enforce row-level access rules.
grant usage on schema public to anon, authenticated;
grant select on public.members to anon, authenticated;
grant select on public.upcoming_contests to anon, authenticated;
grant select on public.achievements to anon, authenticated;
grant select on public.events to anon, authenticated;
grant select on public.app_settings to anon, authenticated;
grant insert on public.pending_members to anon, authenticated;
grant insert on public.pending_upcoming_contests to anon, authenticated;
grant select, insert, update, delete on public.members to authenticated;
grant select, insert, update, delete on public.upcoming_contests to authenticated;
grant select, insert, update, delete on public.pending_members to authenticated;
grant select, insert, update, delete on public.pending_upcoming_contests to authenticated;
grant select, insert, update, delete on public.achievements to authenticated;
grant select, insert, update, delete on public.events to authenticated;
grant select, insert, update, delete on public.app_settings to authenticated;
grant select, insert, update, delete on public.admin_users to authenticated;

alter table if exists public.members
  add column if not exists studentId text not null default '';

alter table if exists public.pending_members
  add column if not exists studentId text not null default '';

alter table if exists public.achievements
  add column if not exists topPercent numeric;

alter table if exists public.achievements
  add column if not exists totalParticipants integer;

alter table if exists public.events
  add column if not exists contestLink text not null default '';

alter table if exists public.events
  add column if not exists isActive boolean not null default true;

alter table if exists public.events
  add column if not exists updatedAt text not null default now()::text;

alter table public.members enable row level security;
alter table public.pending_members enable row level security;
alter table public.upcoming_contests enable row level security;
alter table public.pending_upcoming_contests enable row level security;
alter table public.achievements enable row level security;
alter table public.events enable row level security;
alter table public.app_settings enable row level security;
alter table public.admin_users enable row level security;

create or replace function public.is_admin()
returns boolean
language sql
stable
as $$
  select exists (
    select 1
    from public.admin_users a
    where a.user_id = auth.uid()
  );
$$;

-- Public read data
drop policy if exists members_read on public.members;
create policy members_read on public.members
for select using (true);

drop policy if exists contests_read on public.upcoming_contests;
create policy contests_read on public.upcoming_contests
for select using (true);

drop policy if exists achievements_read on public.achievements;
create policy achievements_read on public.achievements
for select using (true);

drop policy if exists events_read on public.events;
create policy events_read on public.events
for select using (true);

-- Public can submit pending requests
drop policy if exists pending_members_insert on public.pending_members;
create policy pending_members_insert on public.pending_members
for insert with check (true);

drop policy if exists pending_contests_insert on public.pending_upcoming_contests;
create policy pending_contests_insert on public.pending_upcoming_contests
for insert with check (true);

-- Admin-only moderation and writes
drop policy if exists pending_members_admin_select on public.pending_members;
create policy pending_members_admin_select on public.pending_members
for select using (public.is_admin());

drop policy if exists pending_members_admin_update on public.pending_members;
create policy pending_members_admin_update on public.pending_members
for update using (public.is_admin()) with check (public.is_admin());

drop policy if exists pending_members_admin_delete on public.pending_members;
create policy pending_members_admin_delete on public.pending_members
for delete using (public.is_admin());

drop policy if exists pending_contests_admin_select on public.pending_upcoming_contests;
create policy pending_contests_admin_select on public.pending_upcoming_contests
for select using (public.is_admin());

drop policy if exists pending_contests_admin_update on public.pending_upcoming_contests;
create policy pending_contests_admin_update on public.pending_upcoming_contests
for update using (public.is_admin()) with check (public.is_admin());

drop policy if exists pending_contests_admin_delete on public.pending_upcoming_contests;
create policy pending_contests_admin_delete on public.pending_upcoming_contests
for delete using (public.is_admin());

drop policy if exists members_admin_write on public.members;
create policy members_admin_write on public.members
for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists contests_admin_write on public.upcoming_contests;
create policy contests_admin_write on public.upcoming_contests
for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists achievements_admin_write on public.achievements;
create policy achievements_admin_write on public.achievements
for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists events_admin_write on public.events;
create policy events_admin_write on public.events
for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists app_settings_admin_write on public.app_settings;
create policy app_settings_admin_write on public.app_settings
for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists app_settings_announcement_read on public.app_settings;
create policy app_settings_announcement_read on public.app_settings
for select using (key in ('announcement_enabled', 'announcement_message'));

drop policy if exists admin_users_self_read on public.admin_users;
create policy admin_users_self_read on public.admin_users
for select using (auth.uid() = user_id);
