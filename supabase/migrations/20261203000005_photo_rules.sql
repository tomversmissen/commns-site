-- commns check-in: stricter rules for adding a photo to a check-in.
-- A photo can only be added while the day is still open (same window as editing the check-in),
-- at most photos_per_day_max per check-in, and not larger than photo_max_long_side_px.
-- Deleting your own photo stays possible at any time.

drop policy photos_insert_own on public.photos;

create policy photos_insert_own on public.photos for insert to authenticated with check (
  user_id = auth.uid()
  and private.is_participant(auth.uid())
  and private.has_consent(auth.uid(), 'photos')
  and bytes <= (private.cfg()).photo_max_bytes
  and greatest(width, height) <= (private.cfg()).photo_max_long_side_px
  and storage_path like auth.uid()::text || '/%'
  and thumb_path like auth.uid()::text || '/%'
  and (
    (
      check_in_id is not null
      and exists (
        select 1 from public.check_ins ci
        where ci.id = check_in_id
          and ci.user_id = auth.uid()
          and private.day_open(ci.day, private.local_now(), (private.cfg()).grace_until_next_day_local_time)
      )
      and (select count(*) from public.photos p where p.check_in_id = photos.check_in_id) < (private.cfg()).photos_per_day_max
    )
    or (
      meeting_claim_id is not null
      and exists (select 1 from public.meeting_claims c where c.id = meeting_claim_id and c.claimant_id = auth.uid())
    )
  )
);

grant execute on function private.day_open(date, timestamp, time) to authenticated;
