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

-- 2) helpers
create or replace function public.my_team() returns text language sql stable security definer set search_path = public as
$$ select coalesce((select team from public.profiles where id = auth.uid()), 'cu') $$;
create or replace function public.team_ok(t text) returns boolean language sql stable security definer set search_path = public as
$$ select public.my_team() = 'all' or coalesce(t, 'cu') = public.my_team() $$;
create or replace function public.team_of(uid uuid) returns text language sql stable security definer set search_path = public as
$$ select coalesce((select team from public.profiles where id = uid), 'cu') $$;

-- 3) new sign-ups: WLN PDP sends team 'wln' with the sign-up
create or replace function public.handle_new_user() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, full_name, role, team)
  values (new.id, coalesce(new.raw_user_meta_data->>'full_name', ''),
          case when lower(new.email) = any(public.coach_emails()) then 'coach' else 'player' end,
          case when new.raw_user_meta_data->>'team' = 'wln' then 'wln' else 'cu' end)
  on conflict (id) do nothing;
  return new;
end $$;

-- 4) access rules: same as before, plus "your own team only" for coaches
drop policy if exists profiles_read on public.profiles;
create policy profiles_read on public.profiles for select using (id = auth.uid() or (public.is_coach() and public.team_ok(team)));
drop policy if exists profiles_update_own on public.profiles;
create policy profiles_update_own on public.profiles for update using (id = auth.uid())
  with check (id = auth.uid() and role = public.my_role() and team = public.my_team());

drop policy if exists pd_read on public.player_data;
create policy pd_read on public.player_data for select using (user_id = auth.uid() or (public.is_coach() and public.team_ok(public.team_of(user_id))));
drop policy if exists pd_update_coach on public.player_data;
create policy pd_update_coach on public.player_data for update using (public.is_coach() and public.team_ok(public.team_of(user_id)))
  with check (public.is_coach() and public.team_ok(public.team_of(user_id)));

drop policy if exists ann_read on public.announcements;
create policy ann_read on public.announcements for select using (public.team_ok(team));
drop policy if exists ann_coach_insert on public.announcements;
create policy ann_coach_insert on public.announcements for insert with check (public.is_coach() and public.team_ok(team));
drop policy if exists ann_coach_delete on public.announcements;
create policy ann_coach_delete on public.announcements for delete using (public.is_coach() and public.team_ok(team));

drop policy if exists "team settings coach insert" on public.team_settings;
create policy "team settings coach insert" on public.team_settings for insert with check (public.is_coach() and public.team_ok(team));
drop policy if exists "team settings coach update" on public.team_settings;
create policy "team settings coach update" on public.team_settings for update using (public.is_coach() and public.team_ok(team))
  with check (public.is_coach() and public.team_ok(team));

-- lifting app: coaches read lifting summaries for their own team (summaries carry data.team; none = Cleary)
drop policy if exists "lift read" on public.lift_docs;
create policy "lift read" on public.lift_docs for select using (
  coll = 'data/users/' || auth.uid()::text
  or coll = any (array['roster', 'roles', 'team'])
  or (coll = 'summary' and (id = auth.uid()::text or (public.lift_is_coach() and public.team_ok(data->>'team')))));
