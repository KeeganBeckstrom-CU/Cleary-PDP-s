-- Bullpen charting (Coach's View > Bullpens), Dec 2026. Coaches only: players can't read or write it.
create table if not exists public.pen_sessions (
  id text primary key,
  team text not null default 'cu',
  day date not null,
  pitcher_id text not null,
  pitcher_name text,
  data jsonb not null default '{}'::jsonb,
  created_by uuid default auth.uid(),
  updated_at timestamptz not null default now()
);
create index if not exists pen_sessions_pitcher on public.pen_sessions (pitcher_id, day);
alter table public.pen_sessions enable row level security;
drop policy if exists pens_coach_all on public.pen_sessions;
create policy pens_coach_all on public.pen_sessions for all to authenticated
  using (public.is_coach() and public.team_ok(team))
  with check (public.is_coach() and public.team_ok(team));
