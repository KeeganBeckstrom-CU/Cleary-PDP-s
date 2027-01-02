-- Lab lock (Dec 24, 2026). Run once: Supabase > SQL Editor > New query > paste > Run. Safe to run again.
-- Holds the keys that open the Cleary Lab. Cleary coaches can read all of them; a player can read only the key to his own numbers.
create table if not exists public.lab_keys (
  id text primary key,
  key jsonb not null,
  created_at timestamptz not null default now()
);
alter table public.lab_keys enable row level security;

-- the profile a player picked. If two accounts pick the same pitcher, only the one that signed up first counts.
create or replace function public.my_lab_id() returns text language sql stable security definer set search_path = public as $$
  select 'p:' || (me.settings->>'pid')
  from public.player_data me join auth.users u on u.id = me.user_id
  where me.user_id = auth.uid() and public.is_approved() and public.my_team() = 'cu' and coalesce(me.settings->>'pid','') <> ''
    and not exists (
      select 1 from public.player_data o join auth.users ou on ou.id = o.user_id join public.profiles op on op.id = o.user_id
      where o.user_id <> me.user_id and o.settings->>'pid' = me.settings->>'pid' and op.approved and op.role <> 'coach' and ou.created_at < u.created_at)
$$;
revoke all on function public.my_lab_id() from public, anon;
grant execute on function public.my_lab_id() to authenticated;

revoke all on public.lab_keys from anon, authenticated;
grant select, insert on public.lab_keys to authenticated;
drop policy if exists "lab keys coach read" on public.lab_keys;
drop policy if exists "lab keys own read" on public.lab_keys;
drop policy if exists "lab keys coach add" on public.lab_keys;
create policy "lab keys coach read" on public.lab_keys for select to authenticated using (public.is_coach() and public.team_ok('cu'));
create policy "lab keys own read" on public.lab_keys for select to authenticated using (id = public.my_lab_id());
create policy "lab keys coach add" on public.lab_keys for insert to authenticated with check (public.is_coach() and public.team_ok('cu'));
select 'lab_keys ready' as done;
