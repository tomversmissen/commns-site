-- commns check-in: the private photo bucket and its access rules.
-- Path scheme: {user_id}/{yyyy-mm-dd}/{uuid}.jpg (thumbnail: {uuid}.thumb.jpg).
-- The bucket is never public. Others read through short signed URLs, which Supabase only
-- creates when the select policy below allows it (and that policy checks the photos table RLS).

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
select 'checkin-photos', 'checkin-photos', false, photo_max_bytes, array['image/jpeg', 'image/webp']
from public.challenge_config
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- Upload only into your own folder, only with participation and photo consent.
create policy "checkin-photos upload own folder" on storage.objects for insert to authenticated
with check (
  bucket_id = 'checkin-photos'
  and (storage.foldername(name))[1] = auth.uid()::text
  and private.is_participant(auth.uid())
  and private.has_consent(auth.uid(), 'photos')
);

-- Read: your own files, or files linked to a photo row you are allowed to see (photos RLS applies).
create policy "checkin-photos read visible" on storage.objects for select to authenticated
using (
  bucket_id = 'checkin-photos'
  and (
    (storage.foldername(name))[1] = auth.uid()::text
    or exists (select 1 from public.photos p where p.storage_path = name or p.thumb_path = name)
  )
);

-- Delete only your own files. No update policy: files are never overwritten.
create policy "checkin-photos delete own" on storage.objects for delete to authenticated
using (
  bucket_id = 'checkin-photos'
  and (storage.foldername(name))[1] = auth.uid()::text
);
