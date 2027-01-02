-- ONE DATABASE for Cleary + Walled Lake Northern (Dec 2026)
-- Cleary PDP, WLN PDP and the lifting app (CU + WLN) all use this Supabase project.
-- Every account has a team: 'cu', 'wln', or 'all' (Keegan's main account). Coaches only see their own team.
-- Safe to run more than once.

-- 1) team tags
alter table public.profiles      add column if not exists team text not null default 'cu';
alter table public.push_subs     add column if not exists team text not null default 'cu';
alter table public.announcements add column if not exists team text not null default 'cu';
alter table public.team_settings add column if not exists team text not null default 'cu';
alter table public.push_log      add column if not exists team text not null default 'cu';
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'profiles_team_check') then
    alter table public.profiles add constraint profiles_team_check check (team in ('cu','wln','all'));
  end if;
  -- the reminder log keeps one row per day per team
  if exists (select 1 from pg_constraint where conname = 'push_log_pkey' and pg_get_constraintdef(oid) = 'PRIMARY KEY (day)') then
    alter table public.push_log drop constraint push_log_pkey;
    alter table public.push_log add constraint push_log_pkey primary key (day, team);
  end if;
end $$;
update public.profiles set team = 'all' where id in (select id from auth.users where lower(email) = 'keeganbeckstrom@gmail.com');

-- The access rules that used to be here are in push/team_access.sql. Run that file next.
