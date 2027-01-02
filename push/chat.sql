-- Chat and alerts for the Cleary app (Dec 31, 2026).
-- Supabase > SQL Editor > New query > paste this whole file > Run. Safe to run more than once.
-- Adds new tables beside what is there. Nothing old is changed or deleted, and Walled Lake Northern is not touched.
-- Phone alerts go out through the "Phone alerts" job on GitHub (push/notify.mjs), with the token saved by push/morning_cron.sql.

-- ---------- 1) tables: nobody reads or writes them directly, only through the functions below ----------
create table if not exists public.chat_msgs (
  id      uuid primary key default gen_random_uuid(),
  chat    text not null,                       -- 'staff', 'coaches' or 'p-<pitcher's account id>'
  sender  uuid references auth.users(id) on delete set null,
  name    text not null default '',
  coach   boolean not null default false,
  body    text not null default '',
  reply   uuid,
  media   jsonb,
  at      timestamptz not null default now(),
  edited  timestamptz,
  gone    timestamptz,
  old_key text unique                          -- set on messages copied from the old chat, so none is copied twice
);
create index if not exists chat_msgs_chat_at on public.chat_msgs (chat, at desc);
create table if not exists public.chat_reacts (
  msg uuid not null references public.chat_msgs(id) on delete cascade,
  uid uuid not null references auth.users(id) on delete cascade,
  emoji text not null, primary key (msg, uid)
);
create table if not exists public.chat_seen (
  chat text not null, uid uuid not null references auth.users(id) on delete cascade,
  at timestamptz not null default now(), primary key (chat, uid)
);
create table if not exists public.alert_prefs (
  uid uuid primary key references auth.users(id) on delete cascade,
  off text[] not null default '{}', muted text[] not null default '{}'
);
create table if not exists public.alerts (
  id uuid primary key default gen_random_uuid(),
  uid uuid not null references auth.users(id) on delete cascade,
  kind text not null, key text not null, title text not null, inside text not null default '', go text not null default '',
  about uuid, need boolean not null default false, at timestamptz not null default now(), done timestamptz, unique (uid, key)
);
create index if not exists alerts_uid on public.alerts (uid, at desc);
create table if not exists public.push_out (
  id bigint generated always as identity primary key,
  uid uuid not null references auth.users(id) on delete cascade,
  title text not null, body text not null, go text not null, tag text not null,
  at timestamptz not null default now(), sent_at timestamptz
);
create index if not exists push_out_wait on public.push_out (at) where sent_at is null;
do $$ declare t text; begin
  foreach t in array array['chat_msgs','chat_reacts','chat_seen','alert_prefs','alerts','push_out'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
  end loop;
end $$;
grant select on public.alert_prefs to service_role;

-- ---------- 2) who is who ----------
create or replace function public.chat_is_coach(u uuid) returns boolean language sql stable security definer set search_path = public as
$$ select exists (select 1 from profiles where id = u and role = 'coach' and approved and team in ('cu','all')) $$;
create or replace function public.chat_is_pitcher(u uuid) returns boolean language sql stable security definer set search_path = public as
$$ select exists (select 1 from profiles p join player_data d on d.user_id = p.id where p.id = u and p.role <> 'coach' and p.approved and p.team = 'cu' and coalesce(d.settings->>'pid','') <> '') $$;
create or replace function public.chat_can(c text, u uuid) returns boolean language sql stable security definer set search_path = public as $$
  select u is not null and case
    when c in ('staff','coaches') and chat_is_coach(u) then true
    when c = 'staff' then chat_is_pitcher(u)
    when c ~ '^p-[0-9a-f-]{36}$' then chat_is_pitcher(substr(c, 3)::uuid) and (chat_is_coach(u) or substr(c, 3)::uuid = u)
    else false end $$;
create or replace function public.chat_people(c text) returns setof uuid language sql stable security definer set search_path = public as $$
  select id from profiles where role = 'coach' and approved and team in ('cu','all')
  union select p.id from profiles p join player_data d on d.user_id = p.id
    where p.role <> 'coach' and p.approved and p.team = 'cu' and coalesce(d.settings->>'pid','') <> '' and (c = 'staff' or c = 'p-' || p.id::text) $$;
-- "Beck", "Coach Marty", or a pitcher's full name
create or replace function public.chat_name(u uuid) returns text language sql stable security definer set search_path = public as $$
  select coalesce((select case when role <> 'coach' then coalesce(nullif(trim(full_name),''),'Pitcher')
    when trim(full_name) ~* '^(coach\s+)?keegan(\s+beckstrom)?$' then 'Beck'
    when coalesce(trim(full_name),'') = '' then 'Coach'
    when trim(full_name) ~ '\s' then 'Coach ' || split_part(regexp_replace(trim(full_name), '^coach\s+', '', 'i'), ' ', 1)
    else trim(full_name) end from profiles where id = u), 'Coach') $$;
create or replace function public.chat_title(c text, u uuid) returns text language sql stable security definer set search_path = public as $$
  select case c when 'staff' then 'Pitching staff' when 'coaches' then 'Coaches only'
    else case when substr(c, 3) = u::text then 'Cleary coaches' else chat_name(substr(c, 3)::uuid) end end $$;
create or replace function public.chat_unread(c text, u uuid) returns integer language sql stable security definer set search_path = public as $$
  select count(*)::int from chat_msgs m where m.chat = c and m.gone is null and m.sender is distinct from u
    and m.at > coalesce((select at from chat_seen s where s.chat = c and s.uid = u), 'epoch') $$;
create or replace function public.alert_on(u uuid, k text) returns boolean language sql stable security definer set search_path = public as
$$ select not coalesce((select k = any(off) from alert_prefs where uid = u), false) $$;

-- ---------- 3) the one place that decides who gets an alert and what it says ----------
create or replace function public.push_add(u uuid, t text, b text, g text, tg text) returns void language plpgsql security definer set search_path = public as $$
begin
  if coalesce(current_setting('cly.quiet', true), '') = '1' then return; end if;
  delete from push_out where uid = u and tag = tg and sent_at is null;    -- a newer alert replaces one still waiting
  insert into push_out (uid, title, body, go, tag) values (u, left(t, 90), left(b, 180), g, tg);
end $$;
-- a line in the bell, and on the phone when p is true. The same key never alerts twice; its details can still change.
create or replace function public.alert_add(u uuid, k text, ky text, t text, lock text, ins text, g text, ab uuid, nd boolean, p boolean) returns void
language plpgsql security definer set search_path = public as $$
declare fresh boolean;
begin
  if coalesce(current_setting('cly.quiet', true), '') = '1' then return; end if;
  insert into alerts (uid, kind, key, title, inside, go, about, need) values (u, k, ky, t, ins, g, ab, nd)
    on conflict (uid, key) do update set inside = excluded.inside returning (xmax = 0) into fresh;
  if fresh and p and alert_on(u, k) then perform push_add(u, t, lock, g, ky); end if;
end $$;
create or replace function public.on_chat_msg() returns trigger language plpgsql security definer set search_path = public as $$
declare u uuid; n int; what text; t text;
begin
  what := case when new.body <> '' then new.body when new.media->>'t' = 'vid' then 'Sent a video' else 'Sent a photo' end;
  for u in select * from chat_people(new.chat) loop
    continue when u = new.sender or not alert_on(u, 'chat') or coalesce((select new.chat = any(muted) from alert_prefs where uid = u), false);
    n := chat_unread(new.chat, u); t := chat_title(new.chat, u);
    perform push_add(u, t, case when n > 1 then n || ' new messages' when t = new.name then what else new.name || ': ' || what end, 'chat:' || new.chat, 'chat-' || new.chat);
  end loop;
  return null;
end $$;
drop trigger if exists chat_msg_alert on public.chat_msgs;
create trigger chat_msg_alert after insert on public.chat_msgs for each row execute function public.on_chat_msg();

-- starts the "Phone alerts" job on GitHub, which sends whatever is waiting. One start covers every alert still waiting.
create or replace function public.push_kick() returns trigger language plpgsql security definer set search_path = public as $$
declare k text;
begin
  if exists (select 1 from push_out where sent_at is null and at > now() - interval '1 minute' and id not in (select id from fresh)) then return null; end if;
  begin
    select decrypted_secret into k from vault.decrypted_secrets where name = 'gh_dispatch_token' limit 1;
    if k is not null then
      perform net.http_post(url := 'https://api.github.com/repos/KeeganBeckstrom-CU/Cleary-PDP-s/actions/workflows/phone-alerts.yml/dispatches',
        headers := jsonb_build_object('Authorization', 'Bearer ' || k, 'Accept', 'application/vnd.github+json', 'X-GitHub-Api-Version', '2022-11-28', 'User-Agent', 'cleary-pdp-alerts', 'Content-Type', 'application/json'),
        body := '{"ref":"main"}'::jsonb);
    end if;
  exception when others then null; end;
  return null;
end $$;
drop trigger if exists push_kick on public.push_out;
create trigger push_kick after insert on public.push_out referencing new table as fresh for each statement execute function public.push_kick();
-- hands the waiting alerts to the sender, each one once
create or replace function public.push_take() returns table (endpoint text, sub jsonb, title text, body text, go text, tag text, n integer)
language plpgsql security definer set search_path = public as $$
begin
  delete from push_out where at < now() - interval '2 days';
  return query with w as (update push_out o set sent_at = now() where o.id in
      (select id from push_out where sent_at is null and at > now() - interval '1 hour' order by id for update skip locked) returning o.*)
    select s.endpoint, s.sub, w.title, w.body, w.go, w.tag, public.alert_count(w.uid) from w join push_subs s on s.user_id = w.uid and s.team = 'cu' order by w.id;
end $$;
create or replace function public.alert_count(u uuid) returns integer language sql stable security definer set search_path = public as $$
  select (select count(*) from alerts where uid = u and need and done is null)::int
    + coalesce((select sum(chat_unread(c, u))::int from (select 'staff' c union select 'coaches' union select 'p-' || user_id from player_data) x where chat_can(c, u)
        and not coalesce((select c = any(muted) from alert_prefs where uid = u), false)), 0) $$;

-- ---------- 4) moments: a pitcher's save, a coach's save, a plan change, a posted practice plan ----------
create or replace function public.num_of(t text) returns numeric language sql immutable as $$ select case when t ~ '^\s*\d+(\.\d+)?\s*$' then t::numeric else 0 end $$;
create or replace function public.on_player_save() returns trigger language plpgsql security definer set search_path = public as $$
declare u uuid := new.user_id; who text; nm text; c uuid; k text; r jsonb; o jsonb; ce jsonb; ins text; live boolean; today date := (now() at time zone 'America/Detroit')::date;
  oldS jsonb := '{}'; oldL jsonb := '{}'; oldC jsonb := '{}';
begin
  if not chat_is_pitcher(u) then return null; end if;                      -- Cleary pitchers only
  if tg_op = 'UPDATE' then oldS := coalesce(old.settings,'{}'); oldL := coalesce(old.logs,'{}'); oldC := coalesce(old.coach_edits,'{}'); end if;
  who := chat_name(u); nm := split_part(who, ' ', 1);

  -- pain in a log from the last 3 days
  for k in select to_char(today - i, 'YYYY-MM-DD') from generate_series(-1, 2) i loop
    r := new.logs->k; o := oldL->k; continue when r is not distinct from o;
    if r->>'pn' = 'y' then
      ins := 'Logged ' || case when k = to_char(today,'YYYY-MM-DD') then 'today' else to_char(k::date,'FMDay') end || ': '
        || case when jsonb_typeof(r->'pa') = 'array' and jsonb_array_length(r->'pa') > 0 then (select string_agg(x, ' and ') from jsonb_array_elements_text(r->'pa') x) || ' pain' else 'pain' end
        || case when num_of(r->>'a') > 0 then ', arm feel ' || (r->>'a') || ' of 10' else '' end || '.';
      for c in select * from chat_people('coaches') loop
        perform alert_add(c, 'pain', 'pain:' || u || ':' || k, 'Check in with ' || nm || ' before he throws', 'Tap to see his log.', ins, 'log:' || u, u, true, true);
      end loop;
    elsif o->>'pn' = 'y' then delete from alerts where key = 'pain:' || u || ':' || k; end if;                          -- he changed his answer
  end loop;

  -- outing reports: soreness that isn't normal, sent, reviewed
  if new.settings->'aar' is distinct from oldS->'aar' and jsonb_typeof(new.settings->'aar') = 'object' then
    for k, r in select * from jsonb_each(new.settings->'aar') loop
      o := oldS->'aar'->k; continue when r is not distinct from o; ce := new.coach_edits->'aar'->k;
      if r->'a'->>'sore' = 'bad' then
        ins := 'Outing report: soreness that isn''t normal' || case when jsonb_typeof(r->'a'->'area') = 'array' and jsonb_array_length(r->'a'->'area') > 0
          then ', ' || lower((select string_agg(x, ' and ') from jsonb_array_elements_text(r->'a'->'area') x)) else '' end || '.';
        for c in select * from chat_people('coaches') loop
          perform alert_add(c, 'pain', 'sore:' || u || ':' || k, 'Check in with ' || nm || ' before he throws', 'Tap to see his outing report.', ins, 'aar:' || k, u, true, true);
        end loop;
      elsif o->'a'->>'sore' = 'bad' then delete from alerts where key = 'sore:' || u || ':' || k; end if;
      if coalesce(r->>'sent','') <> '' and coalesce(o->>'sent','') = '' and coalesce(ce->>'done','') = '' then
        ins := concat_ws(', ', nullif(coalesce(nullif(ce->>'opp',''), ce->>'type'), ''), case when coalesce(ce->'s'->>'ip','') <> '' then (ce->'s'->>'ip') || ' innings' end,
          (select nullif(sum(num_of(x.value->>'t')), 0)::int || ' pitches' from jsonb_each(case when jsonb_typeof(ce->'s'->'p') = 'object' then ce->'s'->'p' else '{}' end) x));
        for c in select * from chat_people('coaches') loop
          perform alert_add(c, 'report', 'report:' || u || ':' || k, nm || ' sent his outing report', '', case when ins = '' then 'Ready for your review.' else ins || '.' end, 'aar:' || k, u, true, false);
        end loop;
      end if;
    end loop;
  end if;
  if new.coach_edits->'aar' is distinct from oldC->'aar' and jsonb_typeof(new.coach_edits->'aar') = 'object' then
    for k, r in select * from jsonb_each(new.coach_edits->'aar') loop
      if coalesce(r->>'done','') <> '' and coalesce(oldC->'aar'->k->>'done','') = '' then
        update alerts set done = now() where key = 'report:' || u || ':' || k and done is null;
        perform alert_add(u, 'review', 'review:' || k, chat_name(auth.uid()) || ' reviewed your ' || case when r->>'date' ~ '^\d{4}-\d\d-\d\d$' then to_char((r->>'date')::date, 'FMDay') || ' ' else '' end || 'outing',
          'Tap to read it.', 'Tap to read it.', 'aar:' || k, null, false, true);
      end if;
    end loop;
  end if;

  -- a new bullpen video
  if new.settings->'vids' is distinct from oldS->'vids' and jsonb_typeof(new.settings->'vids') = 'object' then
    for k, r in select d.key, v from jsonb_each(new.settings->'vids') d, jsonb_array_elements(case when jsonb_typeof(d.value) = 'array' then d.value else '[]' end) v loop
      continue when coalesce(oldS->'vids'->k, '[]') @> jsonb_build_array(jsonb_build_object('id', r->'id'));
      for c in select * from chat_people('coaches') loop
        perform alert_add(c, 'video', 'vid:' || u || ':' || (r->>'id'), nm || ' added a video', '', 'Tap to see his page.', 'log:' || u, u, false, false);
      end loop;
    end loop;
  end if;

  -- a phone still on the old app writes chat the old way: copy it over
  live := tg_op = 'UPDATE';
  if new.settings->'msgs' is distinct from oldS->'msgs' then perform chat_copy(u, new.settings->'msgs', false, case when live then auth.uid() end); end if;
  if new.coach_edits->'msgs' is distinct from oldC->'msgs' then perform chat_copy(u, new.coach_edits->'msgs', true, case when live then auth.uid() end); end if;
  return null;
exception when others then raise warning 'alerts: %', sqlerrm; return null;     -- an alert problem never blocks a save
end $$;
create or replace function public.chat_copy(u uuid, list jsonb, co boolean, me uuid) returns void language plpgsql security definer set search_path = public as $$
declare m jsonb;
begin
  if jsonb_typeof(list) is distinct from 'array' then return; end if;
  for m in select * from jsonb_array_elements(list) loop
    continue when coalesce(m->>'t','') = '' or coalesce(m->>'at','') !~ '^\d{4}-\d\d-\d\dT';
    insert into chat_msgs (chat, sender, name, coach, body, at, old_key)
      values ('p-' || u, case when co then me else u end, case when co then coalesce(nullif(m->>'by',''),'Coach') else chat_name(u) end, co, m->>'t', (m->>'at')::timestamptz, u || case when co then '|c|' else '|p|' end || (m->>'at'))
      on conflict (old_key) do nothing;
  end loop;
end $$;
drop trigger if exists player_save_alerts on public.player_data;
create trigger player_save_alerts after insert or update on public.player_data for each row execute function public.on_player_save();

-- a coach changes a pitcher's day: today or tomorrow goes to his phone, later days go to the bell
create or replace function public.on_day_change() returns trigger language plpgsql security definer set search_path = public as $$
declare today date := (now() at time zone 'America/Detroit')::date; d text; w text;
begin
  if new.team <> 'cu' or new.day < today or auth.uid() is null or auth.uid() = new.user_id or old.label is null
     or (new.kind, new.label) is not distinct from (old.kind, old.label) then return null; end if;
  d := case new.day - today when 0 then 'Today' when 1 then 'Tomorrow' else to_char(new.day, case when new.day - today < 7 then 'FMDay' else 'FMDay, FMMon FMDD' end) end;
  w := case new.kind when 'pen' then 'a bullpen' when 'live' then 'a live' when 'off' then 'an off day' when 'nothrow' then 'a no-throw day' when 'toss' then 'a high throw day' when 'mod' then 'a moderate day' when 'light' then 'a light day' end;
  perform alert_add(new.user_id, 'plan', 'plan:' || new.day || ':' || coalesce(new.label,''), case when w is null then d || ' changed on your plan' else d || ' is now ' || w end,
    'Tap to see your week.', 'It was ' || lower(old.label) || '.', 'week', null, false, new.day - today <= 1);
  return null;
exception when others then raise warning 'alerts: %', sqlerrm; return null;
end $$;
drop trigger if exists day_change_alert on public.day_board;
create trigger day_change_alert after update on public.day_board for each row execute function public.on_day_change();

create or replace function public.on_practice_plan() returns trigger language plpgsql security definer set search_path = public as $$
declare today date := (now() at time zone 'America/Detroit')::date; was boolean := false; c uuid; d date;
begin
  if new.id !~ '^pplan_\d{4}-\d\d-\d\d$' then return null; end if;
  if tg_op = 'UPDATE' then was := coalesce(old.data->>'live','') = 'true' and coalesce(old.data->>'del','') <> 'true'; end if;
  d := substr(new.id, 7)::date;
  if was or coalesce(new.data->>'live','') <> 'true' or coalesce(new.data->>'del','') = 'true' or d < today or coalesce(new.data->>'from','') > to_char(today,'YYYY-MM-DD') then return null; end if;
  for c in select p from chat_people('staff') p where not chat_is_coach(p) loop
    perform alert_add(c, 'practice', 'practice:' || d, 'Practice plan is up for ' || case d - today when 0 then 'today' when 1 then 'tomorrow' else to_char(d,'FMDay') end, '', 'Tap to see it.', 'practice', null, false, false);
  end loop;
  return null;
exception when others then raise warning 'alerts: %', sqlerrm; return null;
end $$;
drop trigger if exists practice_plan_alert on public.team_data;
create trigger practice_plan_alert after insert or update on public.team_data for each row execute function public.on_practice_plan();

-- ---------- 5) what the app calls ----------
create or replace function public.chat_need(c text) returns void language plpgsql stable security definer set search_path = public as
$$ begin if not chat_can(c, auth.uid()) then raise exception 'Not your chat'; end if; end $$;
create or replace function public.chat_row(m public.chat_msgs, u uuid) returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object('id', m.id, 'chat', m.chat, 'mine', m.sender is not distinct from u and m.sender is not null, 'name', m.name, 'coach', m.coach, 'body', m.body, 'reply', m.reply,
    'media', m.media, 'at', m.at, 'edited', m.edited is not null, 'gone', m.gone is not null,
    'reacts', coalesce((select jsonb_agg(jsonb_build_object('e', r.emoji, 'name', chat_name(r.uid), 'mine', r.uid = u)) from chat_reacts r where r.msg = m.id), '[]')) $$;
-- everything the chat list, the bell and the counts need, in one call
create or replace function public.chat_feed() returns jsonb language plpgsql stable security definer set search_path = public as $$
declare u uuid := auth.uid(); co boolean := chat_is_coach(auth.uid()); pr alert_prefs;
begin
  if u is null or not (co or chat_is_pitcher(u)) then return null; end if;
  select * into pr from alert_prefs where uid = u;
  return jsonb_build_object('coach', co, 'off', coalesce(to_jsonb(pr.off), '[]'),
    'chats', (select coalesce(jsonb_agg(jsonb_build_object('id', c, 'title', chat_title(c, u), 'unread', chat_unread(c, u), 'muted', coalesce(c = any(pr.muted), false),
        'last', (select chat_row(m, u) from chat_msgs m where m.chat = c order by m.at desc limit 1),
        'seen', (select coalesce(jsonb_agg(jsonb_build_object('name', chat_name(s.uid), 'at', s.at)), '[]') from chat_seen s where s.chat = c and s.uid <> u and s.uid in (select chat_people(c))))), '[]')
      from (select 'staff' c union all select 'coaches' where co union all select 'p-' || p.id from profiles p where chat_is_pitcher(p.id) and (co or p.id = u)) x),
    'alerts', (select coalesce(jsonb_agg(jsonb_build_object('id', a.id, 'kind', a.kind, 'title', a.title, 'inside', a.inside, 'go', a.go, 'about', a.about, 'need', a.need, 'at', a.at) order by a.at desc), '[]')
      from (select * from alerts where uid = u and done is null and at > now() - interval '30 days' order by at desc limit 60) a));
end $$;
create or replace function public.chat_open(c text, before timestamptz default null) returns jsonb language plpgsql stable security definer set search_path = public as $$
begin perform chat_need(c);
  return (select coalesce(jsonb_agg(chat_row(m, auth.uid()) order by m.at), '[]') from (select * from chat_msgs where chat = c and (before is null or at < before) order by at desc limit 60) m); end $$;
create or replace function public.chat_find(q text) returns jsonb language plpgsql stable security definer set search_path = public as $$
begin if length(trim(coalesce(q,''))) < 2 then return '[]'; end if;
  return (select coalesce(jsonb_agg(chat_row(m, auth.uid()) || jsonb_build_object('title', chat_title(m.chat, auth.uid())) order by m.at desc), '[]')
    from (select * from chat_msgs where gone is null and strpos(lower(body), lower(trim(q))) > 0 and chat_can(chat, auth.uid()) order by at desc limit 40) m); end $$;
create or replace function public.chat_send(mid uuid, c text, t text, re uuid default null, md jsonb default null) returns jsonb language plpgsql security definer set search_path = public as $$
declare m chat_msgs; b text := trim(coalesce(t,''));
begin perform chat_need(c);
  if b = '' and md is null then raise exception 'Nothing to send'; end if;
  if length(b) > 2000 then raise exception 'That message is too long'; end if;
  if md is not null and (coalesce(md->>'t','') not in ('img','vid') or coalesce(md->>'p','') !~ ('^' || c || '/[A-Za-z0-9._-]+$') or length(md::text) > 600) then raise exception 'That file can''t be sent'; end if;
  if re is not null and not exists (select 1 from chat_msgs where id = re and chat = c) then re := null; end if;
  if (select count(*) from chat_msgs where sender = auth.uid() and at > now() - interval '1 minute') >= 30 then raise exception 'Slow down a little, then try again'; end if;
  insert into chat_msgs (id, chat, sender, name, coach, body, reply, media) values (mid, c, auth.uid(), chat_name(auth.uid()), chat_is_coach(auth.uid()), b, re, md) on conflict (id) do nothing;
  select * into m from chat_msgs where id = mid and sender = auth.uid(); if m.id is null then raise exception 'Could not send'; end if;
  perform chat_mark(c); return chat_row(m, auth.uid()); end $$;
create or replace function public.chat_edit(mid uuid, t text) returns void language plpgsql security definer set search_path = public as $$
begin if trim(coalesce(t,'')) = '' or length(t) > 2000 then raise exception 'Write something first'; end if;
  update chat_msgs set body = trim(t), edited = now() where id = mid and sender = auth.uid() and gone is null and at > now() - interval '1 day' and chat_can(chat, auth.uid());
  if not found then raise exception 'You can edit your own messages for a day'; end if; end $$;
-- your own message, or any message if you coach
create or replace function public.chat_drop(mid uuid) returns text language plpgsql security definer set search_path = public as $$
declare p text;
begin select media->>'p' into p from chat_msgs where id = mid;
  update chat_msgs set gone = now(), body = '', media = null where id = mid and gone is null and chat_can(chat, auth.uid()) and (sender = auth.uid() or chat_is_coach(auth.uid()));
  if not found then raise exception 'You can delete your own messages'; end if;
  delete from chat_reacts where msg = mid; return p; end $$;
create or replace function public.chat_react(mid uuid, e text) returns void language plpgsql security definer set search_path = public as $$
begin perform chat_need((select chat from chat_msgs where id = mid and gone is null));
  if e is null or e not in ('👍','🔥','💪','😂','❤️','✅') then raise exception 'Pick one from the list'; end if;
  if exists (select 1 from chat_reacts where msg = mid and uid = auth.uid() and emoji = e) then delete from chat_reacts where msg = mid and uid = auth.uid();
  else insert into chat_reacts values (mid, auth.uid(), e) on conflict (msg, uid) do update set emoji = excluded.emoji; end if; end $$;
create or replace function public.chat_mark(c text) returns void language plpgsql security definer set search_path = public as $$
begin perform chat_need(c); insert into chat_seen values (c, auth.uid(), now()) on conflict (chat, uid) do update set at = now();
  delete from push_out where uid = auth.uid() and tag = 'chat-' || c and sent_at is null; end $$;
create or replace function public.chat_mute(c text, quiet boolean) returns void language plpgsql security definer set search_path = public as $$
begin perform chat_need(c); insert into alert_prefs (uid) values (auth.uid()) on conflict do nothing;
  update alert_prefs set muted = array_remove(muted, c) || case when quiet then array[c] else '{}'::text[] end where uid = auth.uid(); end $$;
create or replace function public.alert_set(k text, yes boolean) returns void language plpgsql security definer set search_path = public as $$
begin if auth.uid() is null or k not in ('chat','pain','plan','review','morning','recap') then raise exception 'No such alert'; end if;
  insert into alert_prefs (uid) values (auth.uid()) on conflict do nothing;
  update alert_prefs set off = array_remove(off, k) || case when yes then '{}'::text[] else array[k] end where uid = auth.uid(); end $$;
-- one line, or every line that doesn't need an answer
create or replace function public.alert_clear(aid uuid default null) returns void language sql security definer set search_path = public as
$$ update alerts set done = now() where uid = auth.uid() and done is null and case when aid is null then not need else id = aid end $$;

do $$ declare f text; begin
  for f in select p.oid::regprocedure::text from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public'
    and p.proname in ('chat_is_coach','chat_is_pitcher','chat_can','chat_people','chat_name','chat_title','chat_unread','alert_on','push_add','alert_add','on_chat_msg','push_kick','push_take','alert_count','num_of',
      'on_player_save','chat_copy','on_day_change','on_practice_plan','chat_need','chat_row','chat_feed','chat_open','chat_find','chat_send','chat_edit','chat_drop','chat_react','chat_mark','chat_mute','alert_set','alert_clear') loop
    execute 'revoke all on function ' || f || ' from public, anon, authenticated';
  end loop;
  for f in select p.oid::regprocedure::text from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public'
    and p.proname in ('chat_feed','chat_open','chat_find','chat_send','chat_edit','chat_drop','chat_react','chat_mark','chat_mute','alert_set','alert_clear') loop
    execute 'grant execute on function ' || f || ' to authenticated';
  end loop;
end $$;
grant execute on function public.push_take() to service_role;

-- ---------- 6) photos and videos: a private bucket, one folder per chat ----------
create or replace function public.chat_file_ok(path text) returns boolean language sql stable security definer set search_path = public as $$ select chat_can(split_part(path, '/', 1), auth.uid()) $$;
create or replace function public.chat_file_coach() returns boolean language sql stable security definer set search_path = public as $$ select chat_is_coach(auth.uid()) $$;
revoke all on function public.chat_file_ok(text), public.chat_file_coach() from public, anon;
grant execute on function public.chat_file_ok(text), public.chat_file_coach() to authenticated;
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('chat', 'chat', false, 26214400, array['image/jpeg','video/mp4','video/quicktime','video/webm'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
drop policy if exists "chat files: see" on storage.objects;
create policy "chat files: see" on storage.objects for select to authenticated using (bucket_id = 'chat' and public.chat_file_ok(name));
drop policy if exists "chat files: add" on storage.objects;
create policy "chat files: add" on storage.objects for insert to authenticated with check (bucket_id = 'chat' and public.chat_file_ok(name));
drop policy if exists "chat files: remove" on storage.objects;
create policy "chat files: remove" on storage.objects for delete to authenticated using (bucket_id = 'chat' and public.chat_file_ok(name) and (owner = auth.uid() or public.chat_file_coach()));

-- ---------- 7) bring the old messages over, already read where they were read, with no alerts ----------
do $$ declare r record; begin
  perform set_config('cly.quiet', '1', true);
  for r in select d.* from public.player_data d where public.chat_is_pitcher(d.user_id) loop
    perform public.chat_copy(r.user_id, r.settings->'msgs', false, null); perform public.chat_copy(r.user_id, r.coach_edits->'msgs', true, null);
    if coalesce(r.settings->>'msgRead','') ~ '^\d{4}-\d\d-\d\dT' then
      insert into public.chat_seen values ('p-' || r.user_id, r.user_id, (r.settings->>'msgRead')::timestamptz) on conflict do nothing; end if;
  end loop;
  insert into public.chat_seen select 'p-' || substr(s.key, 3), d.user_id, (s.value)::timestamptz
    from public.player_data d, jsonb_each_text(case when jsonb_typeof(d.settings->'msgSeen') = 'object' then d.settings->'msgSeen' else '{}' end) s
    where public.chat_is_coach(d.user_id) and s.key ~ '^u-[0-9a-f-]{36}$' and s.value ~ '^\d{4}-\d\d-\d\dT' on conflict do nothing;
  perform set_config('cly.quiet', '', true);
end $$;
select 'chat ready' as done;
