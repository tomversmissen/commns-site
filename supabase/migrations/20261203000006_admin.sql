-- commns check-in: the admin view (Beheer).
-- Every function checks is_admin itself: hiding the screen in the app is not the protection, this is.
-- Admins never edit someone else's check-in content; they only moderate (delete, see 03) and decide.

create function private.require_admin() returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if not private.is_admin() then raise exception 'not_allowed'; end if;
end
$$;

/**
 * All profiles with what the admin table needs: email, progress (same shape as my_progress, including
 * the 31 day grid), the days submitted after midnight and the label.
 */
create function public.admin_participants() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_admin();
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', p.id,
      'displayName', p.display_name,
      'email', u.email,
      'isAdmin', p.is_admin,
      'joinedOn', p.joined_on,
      'participant', private.is_participant(p.id),
      'progress', private.progress_for(p.id),
      'afterMidnightDays', coalesce((
        select jsonb_agg(ci.day order by ci.day) from public.check_ins ci
        where ci.user_id = p.id and ci.after_midnight), '[]'::jsonb),
      'label', (
        select jsonb_build_object('awardedAt', l.awarded_at, 'note', l.note)
        from public.labels l where l.user_id = p.id and l.revoked_at is null
        order by l.awarded_at desc limit 1)
    ) order by lower(p.display_name))
    from public.profiles p
    join auth.users u on u.id = p.id
    where p.deleted_at is null
  ), '[]'::jsonb);
end
$$;

/** Claims the admin looks at: all free text claims and all declined claims, newest first. */
create function public.admin_claims() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_admin();
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', c.id,
      'weekNo', c.week_no,
      'claimantName', coalesce(a.display_name, 'verwijderd account'),
      'otherName', coalesce(b.display_name, c.other_name, case when c.other_deleted then 'verwijderd account' end),
      'isFreeText', c.other_user_id is null and not c.other_deleted,
      'note', c.note,
      'status', private.claim_status(c.status, c.other_user_id, c.requested_at),
      'declineReason', c.decline_reason,
      'adminNote', c.admin_note,
      'requestedAt', c.requested_at,
      'respondedAt', c.responded_at
    ) order by c.requested_at desc)
    from public.meeting_claims c
    left join public.profiles a on a.id = c.claimant_id
    left join public.profiles b on b.id = c.other_user_id
    where (c.other_user_id is null and not c.other_deleted) or c.status = 'declined'
  ), '[]'::jsonb);
end
$$;

/** Approve or reject a free text claim (a person who does not take part and cannot confirm). */
create function public.admin_decide_claim(p_claim_id uuid, p_approve boolean, p_note text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare
  c public.meeting_claims;
begin
  perform private.require_admin();
  select * into c from public.meeting_claims where id = p_claim_id for update;
  if not found then raise exception 'not_found'; end if;
  if c.other_user_id is not null or c.other_deleted then raise exception 'not_free_text'; end if;
  if c.status <> 'pending' then raise exception 'claim_not_open'; end if;
  update public.meeting_claims
     set status = case when p_approve then 'admin_approved' else 'admin_rejected' end,
         admin_note = nullif(btrim(coalesce(p_note, '')), ''),
         responded_at = private.app_now(),
         decided_by = auth.uid()
   where id = p_claim_id;
end
$$;

/**
 * Award or revoke the pre-launch member label for one person.
 * Awarding needs status finished_eligible, unless p_force (the admin decided an exception, with a note).
 * Awarding twice does nothing; revoking keeps the history (revoked_at).
 */
create function public.admin_set_label(p_user_id uuid, p_award boolean, p_note text default null, p_force boolean default false)
returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_note text := nullif(btrim(coalesce(p_note, '')), '');
begin
  perform private.require_admin();
  if not exists (select 1 from public.profiles where id = p_user_id and deleted_at is null) then raise exception 'not_found'; end if;
  if p_award then
    if exists (select 1 from public.labels where user_id = p_user_id and revoked_at is null) then return; end if;
    if not p_force and private.progress_for(p_user_id) ->> 'status' <> 'finished_eligible' then
      raise exception 'not_eligible';
    end if;
    if p_force and v_note is null then raise exception 'note_required'; end if;
    insert into public.labels (user_id, awarded_at, awarded_by, note)
    values (p_user_id, private.app_now(), auth.uid(), v_note);
  else
    update public.labels set revoked_at = private.app_now(), note = coalesce(v_note, labels.note)
     where user_id = p_user_id and revoked_at is null;
  end if;
end
$$;

/**
 * Bulk award: the app shows the names first, then sends exactly that list.
 * Only those who are finished_eligible and have no label yet get it. Returns how many were awarded.
 */
create function public.admin_award_eligible(p_user_ids uuid[]) returns int
language plpgsql security definer set search_path = '' as $$
declare
  n int := 0;
  uid uuid;
begin
  perform private.require_admin();
  foreach uid in array coalesce(p_user_ids, '{}') loop
    if exists (select 1 from public.profiles where id = uid and deleted_at is null)
       and not exists (select 1 from public.labels where user_id = uid and revoked_at is null)
       and private.progress_for(uid) ->> 'status' = 'finished_eligible' then
      insert into public.labels (user_id, awarded_at, awarded_by) values (uid, private.app_now(), auth.uid());
      n := n + 1;
    end if;
  end loop;
  return n;
end
$$;

-- ---------------------------------------------------------------------------
-- For the owner in the SQL editor only (schema private is not reachable through the API).
-- ---------------------------------------------------------------------------

/** Storage use per participant: files in the photo bucket and their size. */
create view private.storage_usage as
select p.display_name,
       (storage.foldername(o.name))[1] as user_folder,
       count(*) as files,
       round(sum(coalesce((o.metadata ->> 'size')::bigint, 0)) / 1024.0 / 1024.0, 1) as megabytes
from storage.objects o
left join public.profiles p on p.id::text = (storage.foldername(o.name))[1]
where o.bucket_id = 'checkin-photos'
group by p.display_name, (storage.foldername(o.name))[1]
order by megabytes desc;

/** Files in the photo bucket that no photo row points to (for example after an interrupted upload). */
create function private.orphaned_files() returns table (name text, created_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select o.name, o.created_at
  from storage.objects o
  where o.bucket_id = 'checkin-photos'
    and not exists (select 1 from public.photos p where p.storage_path = o.name or p.thumb_path = o.name)
  order by o.created_at
$$;

revoke all on private.storage_usage from public, anon, authenticated;
revoke execute on function private.orphaned_files(), private.require_admin() from public, anon, authenticated;
revoke execute on function
  public.admin_participants(), public.admin_claims(), public.admin_decide_claim(uuid, boolean, text),
  public.admin_set_label(uuid, boolean, text, boolean), public.admin_award_eligible(uuid[])
from public, anon;
grant execute on function
  public.admin_participants(), public.admin_claims(), public.admin_decide_claim(uuid, boolean, text),
  public.admin_set_label(uuid, boolean, text, boolean), public.admin_award_eligible(uuid[])
to authenticated;
