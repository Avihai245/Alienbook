-- Keeps the post-media bucket and its files (no data loss); removes write access and the new limits.
begin;
drop policy if exists "post-media owner insert" on storage.objects;
drop policy if exists "post-media owner update" on storage.objects;
drop policy if exists "post-media owner delete" on storage.objects;
drop policy if exists "chat-media: owner delete" on storage.objects;
update storage.buckets set file_size_limit = null, allowed_mime_types = null where id in ('profile-images', 'chat-media');
commit;
