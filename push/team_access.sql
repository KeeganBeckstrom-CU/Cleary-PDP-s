-- WHO CAN SEE WHAT, for Cleary, Walled Lake Northern and the lifting app (January 2027). They share this database.
-- Supabase > SQL Editor > New query > paste this whole file > Run. Safe to run more than once.
-- This is the ONE file for access rules. Run it last if you ever re-run another setup file.
--
-- What changes when it runs:
--   1. A new account waits until a coach on that team says yes. Every account that exists the first time it runs stays approved.
--   2. Video clips: coaches only see clips from their own team.
--   3. Team settings and announcements: your own team only.
--   4. Lifting roster, roles and team records: signed in and approved people only. Roster rows are your own team only.
-- It deletes nothing.
begin;

-- ---------- 1) the coach's yes ----------
do $$ begin
  if not exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'profiles' and column_name = 'approved') then
    -- an account with no profile row yet would be locked out, so give it one first
    insert into public.profiles (id, full_name, role, team)
      select u.id, coalesce(u.raw_user_meta_data->>'full_name', ''), 'player', case when u.raw_user_meta_data->>'team' = 'wln' then 'wln' else 'cu' end
      from auth.users u where not exists (select 1 from public.profiles p where p.id = u.id);
    alter table public.profiles add column approved boolean not null default true;   -- everyone here today stays in
    alter table public.profiles alter column approved set default false;             -- everyone after today waits
  end if;
end $$;
alter table public.profiles add column if not exists declined_at timestamptz;
alter table public.profiles add column if not exists removal_asked_at timestamptz;

create or replace function public.is_approved() returns boolean language sql stable security definer set search_path = public as
$$ select coalesce((select approved from public.profiles where id = auth.uid()), false) $$;
create or replace function public.my_team() returns text language sql stable security definer set search_path = public as
$$ select coalesce((select team from public.profiles where id = auth.uid()), 'cu') $$;
create or replace function public.team_of(uid uuid) returns text language sql stable security definer set search_path = public as
$$ select coalesce((select team from public.profiles where id = uid), 'cu') $$;
-- false for anyone still waiting, so every rule that asks team_ok() closes for them
create or replace function public.team_ok(t text) returns boolean language sql stable security definer set search_path = public as
$$ select public.is_approved() and (public.my_team() = 'all' or coalesce(t, 'cu') = public.my_team()) $$;

-- Only the functions below can change these. A person saving his own profile can't approve himself.
create or replace function public.guard_approval() returns trigger language plpgsql set search_path = public as $$
begin
  if current_user in ('authenticated', 'anon') then
    if tg_op = 'INSERT' then new.approved := false; new.declined_at := null; new.removal_asked_at := null;
    else new.approved := old.approved; new.declined_at := old.declined_at; new.removal_asked_at := old.removal_asked_at; end if;
  end if;
  return new;
end $$;
drop trigger if exists guard_approval on public.profiles;
create trigger guard_approval before insert or update on public.profiles for each row execute function public.guard_approval();

create or replace function public.handle_new_user() returns trigger language plpgsql security definer set search_path = public as $$
declare co boolean := coalesce(lower(new.email) = any(public.coach_emails()), false);
begin
  insert into public.profiles (id, full_name, role, team, approved)
  values (new.id, coalesce(new.raw_user_meta_data->>'full_name', ''), case when co then 'coach' else 'player' end,
          case when new.raw_user_meta_data->>'team' = 'wln' then 'wln' else 'cu' end, co)
  on conflict (id) do nothing;
  return new;
end $$;

-- profiles and logs: your own, or a coach on your team (same as before, now with the coach's yes inside team_ok)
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

-- ---------- 2) one account per Cleary pitcher ----------
-- names that already belong to somebody, so the picker can hide them
create or replace function public.taken_names() returns setof text language sql stable security definer set search_path = public as $$
  select distinct d.settings->>'pid' from public.player_data d join public.profiles p on p.id = d.user_id
  where auth.uid() is not null and d.user_id <> auth.uid() and p.approved and p.role <> 'coach' and p.team = 'cu' and coalesce(d.settings->>'pid','') <> '' $$;
create or replace function public.name_taken(who uuid, pick text) returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.player_data d join public.profiles p on p.id = d.user_id
    where d.user_id <> who and d.settings->>'pid' = pick and p.approved and p.role <> 'coach' and p.team = 'cu') $$;
-- names nobody has claimed yet, for a pitcher who was let in and still has to pick his profile. An account that is waiting gets nothing.
create or replace function public.open_pitchers() returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', r.key, 'n', r.value->'n', 'g', r.value->'g', 'h', r.value->'h')), '[]'::jsonb)
  from public.team_data t, jsonb_each(t.data->'roster') r
  where t.id = 'cleary' and auth.uid() is not null and public.is_approved() and public.team_ok('cu')
    and coalesce(r.value->>'n','') <> '' and not coalesce(t.data->'gone' ? r.key, false) and not public.name_taken(auth.uid(), r.key) $$;
-- only looks when somebody picks a name, so nobody already using the app is affected
create or replace function public.guard_name_pick() returns trigger language plpgsql security definer set search_path = public as $$
declare pick text := coalesce(new.settings->>'pid', '');
begin
  if pick = '' or (tg_op = 'UPDATE' and pick = coalesce(old.settings->>'pid', '')) then return new; end if;
  if exists (select 1 from public.profiles where id = new.user_id and role <> 'coach' and team = 'cu') and public.name_taken(new.user_id, pick) then
    raise exception 'That name already belongs to another account. Ask your coach.'; end if;
  return new;
end $$;
drop trigger if exists guard_name_pick on public.player_data;
create trigger guard_name_pick before insert or update on public.player_data for each row execute function public.guard_name_pick();

-- ---------- 3) what coaches use ----------
-- ok = true lets him in. ok = false keeps him out, and takes back access from someone already in.
create or replace function public.approve_account(uid uuid, ok boolean) returns void language plpgsql security definer set search_path = public as $$
declare pick text;
begin
  if not public.is_coach() or not public.team_ok(public.team_of(uid)) then raise exception 'Only a coach on this team can do that'; end if;
  if uid = auth.uid() then raise exception 'You cannot change your own access'; end if;
  if ok is null then raise exception 'Say yes or no'; end if;
  if ok then
    select d.settings->>'pid' into pick from public.player_data d join public.profiles p on p.id = d.user_id where d.user_id = uid and p.role <> 'coach' and p.team = 'cu';
    if coalesce(pick,'') <> '' then
      perform pg_advisory_xact_lock(hashtext('pick:' || pick));
      if public.name_taken(uid, pick) then raise exception 'Another account already has that pitcher. Take away its access first if it is the wrong one.'; end if;
    end if;
  end if;
  update public.profiles set approved = ok, declined_at = case when ok then null else now() end where id = uid;
  if not found then raise exception 'No account found'; end if;
  if not ok then delete from public.push_subs where user_id = uid; end if;   -- his phone stops getting alerts
end $$;
-- anyone signed in can ask for his account to be removed, or take the ask back
create or replace function public.ask_removal(yes boolean) returns void language sql security definer set search_path = public as
$$ update public.profiles set removal_asked_at = case when yes then now() else null end where id = auth.uid() $$;

-- the accounts list, now with who is waiting and who asked to be removed
drop function if exists public.list_accounts();
create function public.list_accounts()
returns table(id uuid, email text, full_name text, role text, team text, created_at timestamptz, last_sign_in_at timestamptz, pid text, viewer_team text,
  approved boolean, declined_at timestamptz, removal_asked_at timestamptz)
language sql stable security definer set search_path = public as $$
  select u.id, u.email::text, p.full_name, coalesce(p.role,'player'), coalesce(p.team,'cu'), u.created_at, u.last_sign_in_at,
         pd.settings->>'pid', public.my_team(), coalesce(p.approved, false), p.declined_at, p.removal_asked_at
  from auth.users u
  left join public.profiles p on p.id = u.id
  left join public.player_data pd on pd.user_id = u.id
  where public.is_coach() and public.team_ok(coalesce(p.team,'cu'))
  order by coalesce(p.role,'player'), lower(coalesce(p.full_name, u.email))
$$;
-- making somebody a coach also lets him in
create or replace function public.set_account(uid uuid, new_role text, new_team text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_coach() or not public.is_approved() then raise exception 'Coaches only'; end if;
  if new_role not in ('player','coach') then raise exception 'Role must be player or coach'; end if;
  if new_team not in ('cu','wln','all') then raise exception 'Team must be cu, wln or all'; end if;
  if public.my_team() <> 'all' and (not public.team_ok(public.team_of(uid)) or new_team <> public.my_team()) then
    raise exception 'Only the main account can move people between teams'; end if;
  if uid = auth.uid() and new_role <> 'coach' then raise exception 'You cannot take away your own coach role'; end if;
  update public.profiles set role = new_role, team = new_team, approved = approved or new_role = 'coach' where id = uid;
  if not found then insert into public.profiles (id, full_name, role, team, approved) values (uid, '', new_role, new_team, new_role = 'coach'); end if;
end $$;

-- ---------- 4) staff chat and the Lab key need the coach's yes too (push/chat.sql and push/lab_keys.sql hold the same text) ----------
create or replace function public.chat_is_coach(u uuid) returns boolean language sql stable security definer set search_path = public as
$$ select exists (select 1 from profiles where id = u and role = 'coach' and approved and team in ('cu','all')) $$;
create or replace function public.chat_is_pitcher(u uuid) returns boolean language sql stable security definer set search_path = public as
$$ select exists (select 1 from profiles p join player_data d on d.user_id = p.id where p.id = u and p.role <> 'coach' and p.approved and p.team = 'cu' and coalesce(d.settings->>'pid','') <> '') $$;
create or replace function public.chat_people(c text) returns setof uuid language sql stable security definer set search_path = public as $$
  select id from profiles where role = 'coach' and approved and team in ('cu','all')
  union select p.id from profiles p join player_data d on d.user_id = p.id
    where p.role <> 'coach' and p.approved and p.team = 'cu' and coalesce(d.settings->>'pid','') <> '' and (c = 'staff' or c = 'p-' || p.id::text) $$;
create or replace function public.my_lab_id() returns text language sql stable security definer set search_path = public as $$
  select 'p:' || (me.settings->>'pid')
  from public.player_data me join auth.users u on u.id = me.user_id
  where me.user_id = auth.uid() and public.is_approved() and public.my_team() = 'cu' and coalesce(me.settings->>'pid','') <> ''
    and not exists (
      select 1 from public.player_data o join auth.users ou on ou.id = o.user_id join public.profiles op on op.id = o.user_id
      where o.user_id <> me.user_id and o.settings->>'pid' = me.settings->>'pid' and op.approved and op.role <> 'coach' and ou.created_at < u.created_at)
$$;
revoke all on function public.chat_is_coach(uuid), public.chat_is_pitcher(uuid), public.chat_people(text) from public, anon, authenticated;

-- ---------- 5) video clips: his own, or a coach on his team ----------
create or replace function public.video_coach_ok(path text) returns boolean language sql stable security definer set search_path = public as $$
  select public.is_coach() and case when split_part(path, '/', 1) ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    then public.team_ok(public.team_of(split_part(path, '/', 1)::uuid)) else false end $$;
drop policy if exists "videos: pitcher uploads own" on storage.objects;
create policy "videos: pitcher uploads own" on storage.objects for insert to authenticated
  with check (bucket_id = 'videos' and (storage.foldername(name))[1] = auth.uid()::text and public.is_approved());
drop policy if exists "videos: own or coach can watch" on storage.objects;
create policy "videos: own or coach can watch" on storage.objects for select to authenticated
  using (bucket_id = 'videos' and ((storage.foldername(name))[1] = auth.uid()::text or public.video_coach_ok(name)));

-- ---------- 6) announcements and team settings: your own team ----------
drop policy if exists ann_read on public.announcements;
create policy ann_read on public.announcements for select to authenticated using (public.team_ok(team));
drop policy if exists ann_coach_insert on public.announcements;
create policy ann_coach_insert on public.announcements for insert to authenticated with check (public.is_coach() and public.team_ok(team));
drop policy if exists ann_coach_delete on public.announcements;
create policy ann_coach_delete on public.announcements for delete to authenticated using (public.is_coach() and public.team_ok(team));

update public.team_settings set team = 'wln' where id = 'wln' and team <> 'wln';   -- the Northern row, in case it was saved before rows had a team
drop policy if exists "team settings read" on public.team_settings;
create policy "team settings read" on public.team_settings for select to authenticated using (public.team_ok(team));
drop policy if exists "team settings coach insert" on public.team_settings;
create policy "team settings coach insert" on public.team_settings for insert to authenticated with check (public.is_coach() and public.team_ok(team));
drop policy if exists "team settings coach update" on public.team_settings;
create policy "team settings coach update" on public.team_settings for update to authenticated using (public.is_coach() and public.team_ok(team))
  with check (public.is_coach() and public.team_ok(team));

-- these never looked at the team, so the coach's yes goes on top of the rules they already have
do $$ declare t text; begin
  foreach t in array array['team_drills','team_grips','push_subs'] loop
    if to_regclass('public.' || t) is not null then
      execute format('drop policy if exists "approved accounts only" on public.%I', t);
      execute format('create policy "approved accounts only" on public.%I as restrictive for all to authenticated using (public.is_approved()) with check (public.is_approved())', t);
    end if;
  end loop;
end $$;

-- ---------- 7) lifting app ----------
-- His own rows always. Names and boards need a sign in and a coach's yes. Roles rows carry no team, so they are not split by team.
drop policy if exists "lift read" on public.lift_docs;
create policy "lift read" on public.lift_docs for select to authenticated using (
  coll = 'data/users/' || auth.uid()::text
  or (coll in ('roster', 'summary') and id = auth.uid()::text)
  or (coll = 'roster' and public.team_ok(data->>'team'))
  or (coll in ('roles', 'team') and public.is_approved())
  or (coll = 'summary' and public.lift_is_coach() and public.team_ok(data->>'team')));

-- ---------- 8) who may call what ----------
revoke all on function public.is_approved(), public.taken_names(), public.open_pitchers(), public.name_taken(uuid, text), public.guard_name_pick(), public.approve_account(uuid, boolean),
  public.ask_removal(boolean), public.list_accounts(), public.set_account(uuid, text, text), public.my_lab_id(), public.video_coach_ok(text) from public, anon, authenticated;
grant execute on function public.is_approved(), public.taken_names(), public.open_pitchers(), public.approve_account(uuid, boolean), public.ask_removal(boolean),
  public.list_accounts(), public.set_account(uuid, text, text), public.my_lab_id(), public.video_coach_ok(text) to authenticated;
commit;

notify pgrst, 'reload schema';
-- Look for anyone you do not know. "approved" is true for everybody who was already here.
select p.full_name as name, u.email, p.team, p.role, p.approved, u.created_at::date as joined, u.last_sign_in_at::date as last_in
from auth.users u left join public.profiles p on p.id = u.id order by u.created_at desc;
