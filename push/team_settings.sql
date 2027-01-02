-- Coach's Cheats switches: the table only. One row per team ('main' is Cleary, 'wln' is Northern). Who can see it is in push/team_access.sql. Run that file after this one.
create table if not exists public.team_settings (id text primary key, data jsonb not null default '{}'::jsonb, updated_at timestamptz default now(), team text not null default 'cu');
alter table public.team_settings enable row level security;
insert into public.team_settings (id, data) values ('main', '{"push_on": true, "tg": "auto"}') on conflict (id) do nothing;
