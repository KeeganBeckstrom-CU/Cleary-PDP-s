-- Accounts master file (Coach's Cheats > Accounts), Dec 2026. Run once: Supabase > SQL Editor > New query > paste > Run.
-- Coaches can list every account on their own team and change role (player/coach) and team.
-- Only an 'all' account (Keegan's main) can move people between teams or make an 'all' account.
create or replace function public.list_accounts()
returns table(id uuid, email text, full_name text, role text, team text, created_at timestamptz, last_sign_in_at timestamptz, pid text, viewer_team text)
language sql stable security definer set search_path = public as $$
  select u.id, u.email::text, p.full_name, coalesce(p.role,'player'), coalesce(p.team,'cu'), u.created_at, u.last_sign_in_at,
         pd.settings->>'pid', public.my_team()
  from auth.users u
  left join public.profiles p on p.id = u.id
  left join public.player_data pd on pd.user_id = u.id
  where public.is_coach() and public.team_ok(coalesce(p.team,'cu'))
  order by coalesce(p.role,'player'), lower(coalesce(p.full_name, u.email))
$$;

create or replace function public.set_account(uid uuid, new_role text, new_team text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_coach() then raise exception 'Coaches only'; end if;
  if new_role not in ('player','coach') then raise exception 'Role must be player or coach'; end if;
  if new_team not in ('cu','wln','all') then raise exception 'Team must be cu, wln or all'; end if;
  if public.my_team() <> 'all' and (not public.team_ok(public.team_of(uid)) or new_team <> public.my_team()) then
    raise exception 'Only the main account can move people between teams'; end if;
  if uid = auth.uid() and new_role <> 'coach' then raise exception 'You cannot take away your own coach role'; end if;
  update public.profiles set role = new_role, team = new_team where id = uid;
  if not found then insert into public.profiles (id, full_name, role, team) values (uid, '', new_role, new_team); end if;
end $$;

revoke all on function public.list_accounts() from public, anon;
revoke all on function public.set_account(uuid, text, text) from public, anon;
grant execute on function public.list_accounts() to authenticated;
grant execute on function public.set_account(uuid, text, text) to authenticated;
