-- Team announcements: the table only. Who can see it is in push/team_access.sql. Run that file after this one.
create table if not exists public.announcements (
  id bigint generated always as identity primary key,
  title text not null check (char_length(title) between 1 and 70),
  body text default '' check (char_length(body) <= 600),
  author text,
  push boolean not null default false,
  pushed_at timestamptz,
  created_by uuid default auth.uid(),
  created_at timestamptz not null default now(),
  team text not null default 'cu'
);
alter table public.announcements enable row level security;
select 'announcements ready' as status;
