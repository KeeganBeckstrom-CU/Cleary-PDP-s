-- Team data (Dec 24, 2026). Run once: Supabase > SQL Editor > New query > paste > Run. Safe to run again.
-- Holds what used to be written into the app's page: fall stats, pitch shapes, sizes, each pitcher's own drills.
-- The pitcher list is here too, in row 'cleary'. This repo is public, so never write a pitcher's name in a file here. In the SQL Editor:
--   add one:      update public.team_data set data = jsonb_set(data, '{roster,ID}', '{"n":"First Last","g":2030,"h":"R"}') where id = 'cleary';
--   off the team: update public.team_data set data = jsonb_set(data #- '{roster,ID}', '{gone}', coalesce(data->'gone','[]') || '["ID"]') where id = 'cleary';
-- ID is a short name used once, in small letters. g is his class year, h is R or L.
create table if not exists public.team_data (
  id text primary key,
  data jsonb not null,
  updated_at timestamptz not null default now()
);
alter table public.team_data enable row level security;
create or replace function public.has_profile() returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.player_data where user_id = auth.uid() and coalesce(settings->>'pid','') <> '')
$$;
revoke all on function public.has_profile() from public, anon;
grant execute on function public.has_profile() to authenticated;
revoke all on public.team_data from anon, authenticated;
grant select, insert, update on public.team_data to authenticated;
drop policy if exists "team data read" on public.team_data;
drop policy if exists "team data coach add" on public.team_data;
drop policy if exists "team data coach edit" on public.team_data;
create policy "team data read" on public.team_data for select to authenticated using (public.team_ok('cu') and (public.is_coach() or public.has_profile()));
create policy "team data coach add" on public.team_data for insert to authenticated with check (public.is_coach() and public.team_ok('cu'));
create policy "team data coach edit" on public.team_data for update to authenticated using (public.is_coach() and public.team_ok('cu')) with check (public.is_coach() and public.team_ok('cu'));
select 'team_data ready' as done;
