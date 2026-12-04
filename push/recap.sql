-- Dec 2026: "Same day as you" board + Monday 8 AM weekly recap for the coaches.
-- Supabase > SQL Editor > New query > paste this whole file > Run. Safe to run more than once.
-- (Uses the GitHub token already saved by push/morning_cron.sql, so there is nothing to paste in.)

-- 1) Day board: each pitcher's planned throwing day (intensity only, no logs, no personal info).
--    Teammates read it for "who's on the same day as you"; the Monday recap reads it for the planned A:C ratio.
create table if not exists public.day_board (
  user_id    uuid not null references auth.users(id) on delete cascade,
  day        date not null,
  name       text,
  pid        text,
  intensity  text,
  kind       text,
  label      text,
  program    text,
  team       text not null default 'cu',
  updated_at timestamptz not null default now(),
  primary key (user_id, day)
);
create index if not exists day_board_day on public.day_board (team, day);
alter table public.day_board enable row level security;
drop policy if exists board_read on public.day_board;
create policy board_read on public.day_board for select using (auth.role() = 'authenticated' and public.team_ok(team));
drop policy if exists board_insert on public.day_board;
create policy board_insert on public.day_board for insert with check (
  public.team_ok(team) and (user_id = auth.uid() or (public.is_coach() and public.team_ok(public.team_of(user_id)))));
drop policy if exists board_update on public.day_board;
create policy board_update on public.day_board for update
  using (user_id = auth.uid() or (public.is_coach() and public.team_ok(public.team_of(user_id))))
  with check (public.team_ok(team) and (user_id = auth.uid() or (public.is_coach() and public.team_ok(public.team_of(user_id)))));

-- 2) Weekly recaps: written by the Monday job, read by coaches in the app
create table if not exists public.weekly_recaps (
  week_start date not null,
  team       text not null default 'cu',
  data       jsonb not null,
  created_at timestamptz not null default now(),
  primary key (week_start, team)
);
alter table public.weekly_recaps enable row level security;
drop policy if exists recap_read on public.weekly_recaps;
create policy recap_read on public.weekly_recaps for select using (public.is_coach() and public.team_ok(team));

-- 3) Starts the "Weekly recap" job on GitHub
create or replace function public.fire_weekly_recap() returns void
language plpgsql security definer set search_path = public as $$
begin
  perform net.http_post(
    url := 'https://api.github.com/repos/KeeganBeckstrom-CU/Cleary-PDP-s/actions/workflows/weekly-recap.yml/dispatches',
    headers := jsonb_build_object(
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'gh_dispatch_token' limit 1),
      'Accept', 'application/vnd.github+json',
      'X-GitHub-Api-Version', '2022-11-28',
      'User-Agent', 'cleary-pdp-cron',
      'Content-Type', 'application/json'),
    body := '{"ref":"main","inputs":{"force":"false"}}'::jsonb
  );
end $$;
revoke execute on function public.fire_weekly_recap() from public, anon, authenticated;

-- 4) Mondays at 11:59 and 12:59 UTC. Whichever one is 7:59 AM in Michigan sends; the other is skipped by the script.
select cron.unschedule(jobname) from cron.job where jobname in ('cleary-recap-a', 'cleary-recap-b');
select cron.schedule('cleary-recap-a', '59 11 * * 1', 'select public.fire_weekly_recap()');
select cron.schedule('cleary-recap-b', '59 12 * * 1', 'select public.fire_weekly_recap()');
