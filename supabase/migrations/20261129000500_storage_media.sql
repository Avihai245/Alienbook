-- Alienbook production readiness — migration 6/8: media storage
-- * post-media: public-read bucket for transmission media (photos ≤10 MB, video ≤50 MB). Objects
--   live under <uid>/... and only the owner can write or delete them. Paths are random UUIDs.
-- * profile-images: existing public bucket; adds the size/type limits it was missing.
-- Followers-only media is still reachable by anyone holding the (unguessable) URL — documented
-- residual risk; signed URLs would be the next step if that becomes a requirement.
-- Rollback: supabase/rollback/20261129000500_storage_media.down.sql

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('post-media', 'post-media', true, 52428800,
        array['image/jpeg','image/png','image/webp','image/gif','image/avif','video/mp4','video/webm','video/quicktime'])
on conflict (id) do update set file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

update storage.buckets set file_size_limit = 10485760,
       allowed_mime_types = array['image/jpeg','image/png','image/webp','image/gif','image/avif','video/webm','video/mp4']
 where id = 'profile-images';

update storage.buckets set file_size_limit = 26214400 where id = 'chat-media' and file_size_limit is null;

drop policy if exists "post-media owner insert" on storage.objects;
create policy "post-media owner insert" on storage.objects for insert to authenticated
  with check (bucket_id = 'post-media' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists "post-media owner update" on storage.objects;
create policy "post-media owner update" on storage.objects for update to authenticated
  using (bucket_id = 'post-media' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists "post-media owner delete" on storage.objects;
create policy "post-media owner delete" on storage.objects for delete to authenticated
  using (bucket_id = 'post-media' and (storage.foldername(name))[1] = (select auth.uid())::text);
drop policy if exists "post-media public read" on storage.objects;
create policy "post-media public read" on storage.objects for select to anon, authenticated
  using (bucket_id = 'post-media');

-- Owners may list/delete their own chat uploads (needed for account deletion cleanup).
drop policy if exists "chat-media: owner delete" on storage.objects;
create policy "chat-media: owner delete" on storage.objects for delete to authenticated
  using (bucket_id = 'chat-media' and (storage.foldername(name))[2] = (select auth.uid())::text);
