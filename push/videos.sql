-- Player video clips: one-time setup. Supabase > SQL Editor > New query > paste this > Run.
-- Makes a private "videos" bucket and lets each pitcher delete his own clips. Safe to run more than once.
-- Who can add and watch clips is in push/team_access.sql. Run that file after this one.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('videos', 'videos', false, 31457280, array['video/mp4','video/quicktime','video/webm'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "videos: pitcher deletes own" on storage.objects;
create policy "videos: pitcher deletes own" on storage.objects for delete to authenticated
  using (bucket_id = 'videos' and (storage.foldername(name))[1] = auth.uid()::text);
