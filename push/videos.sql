-- Player video clips: one-time setup. Supabase > SQL Editor > New query > paste this > Run.
-- Makes a private "videos" bucket. Each pitcher can upload and delete only his own clips;
-- coaches (profiles.role = 'coach') can watch everyone's. Safe to run more than once.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('videos', 'videos', false, 31457280, array['video/mp4','video/quicktime','video/webm'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "videos: pitcher uploads own" on storage.objects;
create policy "videos: pitcher uploads own" on storage.objects for insert to authenticated
  with check (bucket_id = 'videos' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "videos: own or coach can watch" on storage.objects;
create policy "videos: own or coach can watch" on storage.objects for select to authenticated
  using (bucket_id = 'videos' and (
    (storage.foldername(name))[1] = auth.uid()::text
    or exists (select 1 from public.profiles p where p.id = auth.uid() and p.role = 'coach')));

drop policy if exists "videos: pitcher deletes own" on storage.objects;
create policy "videos: pitcher deletes own" on storage.objects for delete to authenticated
  using (bucket_id = 'videos' and (storage.foldername(name))[1] = auth.uid()::text);
