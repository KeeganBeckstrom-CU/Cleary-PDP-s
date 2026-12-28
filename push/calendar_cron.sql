-- Team calendar tab: starts the "Team calendar sync" job on GitHub every 10 minutes.
-- Supabase > SQL Editor > New query > paste this whole file > Run. Safe to run again.
-- (Uses the GitHub token already saved by push/morning_cron.sql, so there is nothing to paste in.)
create or replace function public.fire_calendar_sync() returns void
language plpgsql security definer set search_path = public as $$
begin
  perform net.http_post(
    url := 'https://api.github.com/repos/KeeganBeckstrom-CU/Cleary-PDP-s/actions/workflows/calendar-sync.yml/dispatches',
    headers := jsonb_build_object(
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'gh_dispatch_token' limit 1),
      'Accept', 'application/vnd.github+json',
      'X-GitHub-Api-Version', '2022-11-28',
      'User-Agent', 'cleary-pdp-cron',
      'Content-Type', 'application/json'),
    body := '{"ref":"main"}'::jsonb
  );
end $$;
revoke execute on function public.fire_calendar_sync() from public, anon, authenticated;
select cron.unschedule(jobname) from cron.job where jobname = 'cleary-calendar';
select cron.schedule('cleary-calendar', '*/10 * * * *', 'select public.fire_calendar_sync()');
