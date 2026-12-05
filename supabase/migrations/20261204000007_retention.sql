-- commns check-in: retention after the challenge (PROPOSAL, not confirmed by Steffen, not legally reviewed).
-- On challenge_config.retention_delete_content_after (default 2027-02-14) the database:
--   1. saves per participant the end result (complete days, met weeks, status) in challenge_results,
--   2. deletes check-ins with their items and notes, photo rows, common people claims (incl. free text
--      names of non-participants) and blocks.
-- What stays: the account (name, email), consents, the end result and the label rows.
-- The photo FILES cannot be deleted from SQL: they become orphaned files that an admin removes
-- with one button in Beheer (through the Storage API). The feed closes on the same date.
-- Accounts are never deleted automatically; admin_inactive_accounts lists accounts without activity.

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

/** End result per participant, saved once just before the content is deleted. */
create table public.challenge_results (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  complete_days int not null,
  met_weeks int not null,
  status text not null,
  saved_at timestamptz not null
);
alter table public.challenge_results enable row level security;
grant select on public.challenge_results to authenticated;
create policy results_read on public.challenge_results for select to authenticated
  using (user_id = auth.uid() or private.is_admin());

/** One row per run that actually deleted (the first run on or after the date, and any later run). */
create table private.retention_runs (
  id bigint generated always as identity primary key,
  ran_at timestamptz not null,
  results_saved int not null,
  check_ins_deleted int not null,
  photos_deleted int not null,
  claims_deleted int not null
);
alter table private.retention_runs enable row level security;

-- ---------------------------------------------------------------------------
-- Functions
-- ---------------------------------------------------------------------------

create function private.retention_done() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from private.retention_runs)
$$;

/** The feed (other people's check-ins and photos) is open until the retention date. */
create function private.feed_open() returns boolean
language sql stable security definer set search_path = '' as $$
  select private.local_today() < (private.cfg()).retention_delete_content_after
$$;

/**
 * The retention job. Safe to run every hour: before the date it does nothing,
 * on or after the date it saves the end results (once) and deletes the content. Running it again changes nothing.
 */
create function private.run_retention() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  cfg public.challenge_config := private.cfg();
  n_results int := 0;
  n_check_ins int;
  n_photos int;
  n_claims int;
begin
  if private.local_today() < cfg.retention_delete_content_after then
    return jsonb_build_object('ran', false, 'deleteFrom', cfg.retention_delete_content_after);
  end if;

  if not private.retention_done() then
    insert into public.challenge_results (user_id, complete_days, met_weeks, status, saved_at)
    select p.id,
           (x.pr ->> 'completeDays')::int,
           (select count(*) from jsonb_array_elements(x.pr -> 'weeks') w where w ->> 'state' = 'met'),
           x.pr ->> 'status',
           private.app_now()
    from public.profiles p
    cross join lateral (select private.progress_for(p.id) as pr) x
    where x.pr is not null
    on conflict (user_id) do nothing;
    get diagnostics n_results = row_count;
  end if;

  delete from public.photos;
  get diagnostics n_photos = row_count;
  delete from public.check_ins; -- cascades to check_in_items
  get diagnostics n_check_ins = row_count;
  delete from public.meeting_claims;
  get diagnostics n_claims = row_count;
  delete from public.blocked_claimants;

  insert into private.retention_runs (ran_at, results_saved, check_ins_deleted, photos_deleted, claims_deleted)
  values (private.app_now(), n_results, n_check_ins, n_photos, n_claims);

  return jsonb_build_object('ran', true, 'resultsSaved', n_results, 'checkInsDeleted', n_check_ins,
                            'photosDeleted', n_photos, 'claimsDeleted', n_claims);
end
$$;

-- After the content is gone, progress comes from the saved end result (same shape, empty grid).
alter function private.progress_for(uuid) rename to progress_live;

create function private.progress_for(p_uid uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  r public.challenge_results;
  lnow timestamp;
  total int;
begin
  if not private.retention_done() then
    return private.progress_live(p_uid);
  end if;
  if not exists (select 1 from public.profiles where id = p_uid) then
    return null;
  end if;
  select * into r from public.challenge_results where user_id = p_uid;
  lnow := private.local_now();
  total := (private.cfg()).end_date - (private.cfg()).start_date + 1;
  return jsonb_build_object(
    'now', jsonb_build_object('date', lnow::date, 'minutes', extract(hour from lnow)::int * 60 + extract(minute from lnow)::int),
    'totalDays', total,
    'dayNo', total + 1,
    'daysLeft', 0,
    'daysUntilStart', 0,
    'completeDays', coalesce(r.complete_days, 0),
    'days', '[]'::jsonb,
    'weeks', '[]'::jsonb,
    'weeksMet', coalesce(r.met_weeks, 0),
    'status', coalesce(r.status, 'label_lost'),
    'labelAwarded', exists (select 1 from public.labels l where l.user_id = p_uid and l.revoked_at is null),
    'yesterdayOpen', 'null'::jsonb,
    'archived', true
  );
end
$$;

/** Beheer: retention date, whether it ran, and the photo files that no photo row points to. */
create function public.admin_cleanup_status() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_admin();
  return jsonb_build_object(
    'deleteFrom', (private.cfg()).retention_delete_content_after,
    'deletedAt', (select min(ran_at) from private.retention_runs),
    'orphanedFiles', coalesce((select jsonb_agg(o.name order by o.name) from private.orphaned_files() o), '[]'::jsonb)
  );
end
$$;

/**
 * Accounts without activity for p_days days (default 90). Nothing is deleted automatically:
 * what to do with old accounts is an open decision (see the README).
 */
create function public.admin_inactive_accounts(p_days int default 90) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_admin();
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', x.id, 'displayName', x.display_name, 'email', x.email,
                                        'lastActive', x.last_active) order by x.last_active)
    from (
      select p.id, p.display_name, u.email,
             greatest(p.created_at, u.last_sign_in_at,
                      (select max(ci.updated_at) from public.check_ins ci where ci.user_id = p.id),
                      (select max(greatest(c.requested_at, c.responded_at)) from public.meeting_claims c
                        where c.claimant_id = p.id or c.other_user_id = p.id)) as last_active
      from public.profiles p
      join auth.users u on u.id = p.id
      where p.deleted_at is null
    ) x
    where x.last_active < private.app_now() - make_interval(days => greatest(coalesce(p_days, 90), 1))
  ), '[]'::jsonb);
end
$$;

-- ---------------------------------------------------------------------------
-- Rights
-- ---------------------------------------------------------------------------

-- The feed closes on the retention date: others' check-ins and photos are no longer readable.
drop policy check_ins_read on public.check_ins;
create policy check_ins_read on public.check_ins for select to authenticated using (
  user_id = auth.uid()
  or private.is_admin()
  or (private.feed_open() and private.is_participant(user_id) and private.is_participant(auth.uid()))
);
drop policy photos_read on public.photos;
create policy photos_read on public.photos for select to authenticated using (
  user_id = auth.uid()
  or private.is_admin()
  or (private.feed_open() and private.has_consent(user_id, 'photos')
      and private.is_participant(user_id) and private.is_participant(auth.uid()))
);

-- An admin may see and delete photo files that no photo row points to (after retention or moderation).
-- (Deleting needs the row to be visible as well.)
create policy "checkin-photos admin read orphans" on storage.objects for select to authenticated
using (
  bucket_id = 'checkin-photos'
  and private.is_admin()
  and not exists (select 1 from public.photos p where p.storage_path = name or p.thumb_path = name)
);
create policy "checkin-photos admin delete orphans" on storage.objects for delete to authenticated
using (
  bucket_id = 'checkin-photos'
  and private.is_admin()
  and not exists (select 1 from public.photos p where p.storage_path = name or p.thumb_path = name)
);

revoke execute on function private.run_retention(), private.retention_done(), private.progress_live(uuid),
  private.progress_for(uuid)
  from public, anon, authenticated;
revoke execute on function private.feed_open() from public, anon;
grant execute on function private.feed_open() to authenticated;
revoke execute on function public.admin_cleanup_status(), public.admin_inactive_accounts(int) from public, anon;
grant execute on function public.admin_cleanup_status(), public.admin_inactive_accounts(int) to authenticated;

-- The job: every hour at :05. Only where pg_cron exists (Supabase has it on every plan);
-- the test database has no pg_cron and skips this.
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron with schema pg_catalog;
    perform cron.schedule('commns-retention', '5 * * * *', 'select private.run_retention()');
  else
    raise notice 'pg_cron not available: run select private.run_retention(); by hand on or after the retention date';
  end if;
end
$$;
