-- WLN reminder at 2:10 PM Michigan time, Monday to Friday (WLN shares this database since Dec 2026).
-- Same idea as morning_cron.sql: Supabase starts the GitHub job on time; send.mjs (TEAM=wln) checks the clock and the day.
create or replace function public.fire_wln_reminder() returns void
language plpgsql security definer set search_path = public as $$
begin
  perform net.http_post(
    url := 'https://api.github.com/repos/KeeganBeckstrom-CU/Cleary-PDP-s/actions/workflows/wln-reminder.yml/dispatches',
    headers := jsonb_build_object(
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'gh_dispatch_token' limit 1),
      'Accept', 'application/vnd.github+json',
      'X-GitHub-Api-Version', '2022-11-28',
      'User-Agent', 'cleary-pdp-cron',
      'Content-Type', 'application/json'),
    body := '{"ref":"main","inputs":{"force":"false"}}'::jsonb
  );
end $$;
revoke execute on function public.fire_wln_reminder() from public, anon, authenticated;
-- 18:09 and 19:09 UTC on weekdays: whichever is 2:09 PM in Michigan sends (EDT in summer, EST in winter); the other is skipped.
select cron.unschedule(jobname) from cron.job where jobname in ('wln-afternoon-a', 'wln-afternoon-b');
select cron.schedule('wln-afternoon-a', '9 18 * * 1-5', 'select public.fire_wln_reminder()');
select cron.schedule('wln-afternoon-b', '9 19 * * 1-5', 'select public.fire_wln_reminder()');
