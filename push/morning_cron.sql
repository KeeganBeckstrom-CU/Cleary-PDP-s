-- 9 AM reminder on time, every day.
-- GitHub's own scheduler runs hours late, so Supabase starts the reminder job instead.
-- Supabase > SQL Editor > New query > paste this whole file > replace PASTE_GITHUB_TOKEN_HERE > Run. Run it once.

create extension if not exists pg_cron;
create extension if not exists pg_net;

-- 1) The GitHub token (kept encrypted in Supabase Vault, never in the app)
select vault.create_secret('PASTE_GITHUB_TOKEN_HERE', 'gh_dispatch_token');

-- 2) Remembers which days the reminder already went out, so it never sends twice
create table if not exists public.push_log (
  day date primary key,
  sent_at timestamptz not null default now()
);
alter table public.push_log enable row level security;

-- 3) Starts the "Morning reminder" job on GitHub
create or replace function public.fire_morning_reminder() returns void
language plpgsql security definer set search_path = public as $$
begin
  perform net.http_post(
    url := 'https://api.github.com/repos/KeeganBeckstrom-CU/Cleary-PDP-s/actions/workflows/morning-reminder.yml/dispatches',
    headers := jsonb_build_object(
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'gh_dispatch_token' limit 1),
      'Accept', 'application/vnd.github+json',
      'X-GitHub-Api-Version', '2022-11-28',
      'User-Agent', 'cleary-pdp-cron',
      'Content-Type', 'application/json'),
    body := '{"ref":"main","inputs":{"force":"false"}}'::jsonb
  );
end $$;
revoke execute on function public.fire_morning_reminder() from public, anon, authenticated;

-- 4) Fire at 12:59 and 13:59 UTC. Whichever one is 8:59 AM in Michigan sends (8:59 EDT in summer, 8:59 EST in winter);
--    the other lands outside the 9 AM window and is skipped. Handles daylight saving with no changes.
select cron.unschedule(jobname) from cron.job where jobname in ('cleary-morning-a', 'cleary-morning-b');
select cron.schedule('cleary-morning-a', '59 12 * * *', 'select public.fire_morning_reminder()');
select cron.schedule('cleary-morning-b', '59 13 * * *', 'select public.fire_morning_reminder()');

-- Check later: select * from cron.job_run_details order by start_time desc limit 5;
--              select * from net._http_response order by created desc limit 5;   (201/204 = GitHub accepted it)
