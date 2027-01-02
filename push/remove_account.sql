-- Erase one person for good: his account, logs, settings, chat messages, lifting records and alerts. This cannot be undone.
-- Use it when somebody asks for his account to be removed (Accounts shows who asked).
-- 1. First, in Supabase > Storage, open "videos" and delete the folder named with his account id. Do the same in "chat" for the folder named "p-" and then his id.
--    His id is in Authentication > Users. Photos he sent to the whole staff are in the "staff" folder in "chat".
-- 2. Put his email below in place of PASTE_EMAIL_HERE, then paste this whole file into SQL Editor > New query > Run.
-- He may also use the lifting app. It is the same account, so this removes him from there too.
do $$
declare who uuid; em text := lower(trim('PASTE_EMAIL_HERE'));
begin
  select id into who from auth.users where lower(email) = em;
  if who is null then raise exception 'No account uses that email. Nothing was deleted.'; end if;
  if exists (select 1 from public.profiles where id = who and role = 'coach') then raise exception 'That is a coach. Make him a player first if you really mean it. Nothing was deleted.'; end if;
  if to_regclass('public.chat_msgs') is not null then delete from public.chat_msgs where sender = who or chat = 'p-' || who; end if;
  if to_regclass('public.chat_log') is not null then delete from public.chat_log where player = who; end if;
  if to_regclass('public.alerts') is not null then delete from public.alerts where uid = who or about = who; end if;
  if to_regclass('public.lift_docs') is not null then delete from public.lift_docs where coll = 'data/users/' || who or (coll in ('roster','summary','roles') and id = who::text); end if;
  delete from public.pen_sessions where pitcher_id = 'u-' || who;
  delete from public.push_subs where user_id = who;
  delete from public.day_board where user_id = who;
  delete from public.player_data where user_id = who;
  delete from public.profiles where id = who;
  delete from auth.users where id = who;
  raise notice 'Removed %', em;
end $$;
