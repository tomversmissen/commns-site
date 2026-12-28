-- common habits without a feed (decision Steffen, 18 December 2026).
-- The community stays the one place to share photos and talk. The check-in app is only for check-ins
-- (who earns the pre-launch member label) and for private feedback to commns.
--
--   1. Check-ins are private: only the participant and admins can read them.
--   2. Photos, photo consent and the note with a check-in are gone.
--   3. New: feedback. Only the writer and admins can read it.
--
-- This deletes existing photo rows, photo consents and check-in notes (so far only in the test project).
-- The bucket "checkin-photos" cannot be deleted from SQL. Without policies nobody can reach it through the
-- API; delete it by hand in the dashboard (see the README).

-- ---------------------------------------------------------------------------
-- 1. Check-ins are private
-- ---------------------------------------------------------------------------
drop policy check_ins_read on public.check_ins;
create policy check_ins_read on public.check_ins for select to authenticated
  using (user_id = auth.uid() or private.is_admin());

-- Deleting one check-in was for the feed (own item or moderation). Changing an open day still works.
drop policy check_ins_delete on public.check_ins;
revoke delete on public.check_ins from authenticated;

-- ---------------------------------------------------------------------------
-- 2. No photos and no note with a check-in
-- ---------------------------------------------------------------------------
drop policy "checkin-photos upload own folder" on storage.objects;
drop policy "checkin-photos read visible" on storage.objects;
drop policy "checkin-photos delete own" on storage.objects;
drop policy "checkin-photos admin read orphans" on storage.objects;
drop policy "checkin-photos admin delete orphans" on storage.objects;

drop function private.orphaned_files();
drop view private.storage_usage;
drop table public.photos;
drop function private.feed_open();

delete from public.consents where kind = 'photos';
alter table public.consents drop constraint consents_kind_check;
alter table public.consents add constraint consents_kind_check check (kind = 'participation');

alter table public.check_ins drop column note;

alter table public.challenge_config
  drop column max_note_length,
  drop column photo_max_bytes,
  drop column photo_max_long_side_px,
  drop column photos_per_day_max,
  drop column photo_policy_version;

create or replace function public.give_consent(p_kind text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null or not exists (select 1 from public.profiles where id = uid and deleted_at is null) then
    raise exception 'not_authenticated';
  end if;
  if p_kind is distinct from 'participation' then raise exception 'invalid_kind'; end if;
  if private.has_consent(uid, p_kind) then return; end if;
  insert into public.consents (user_id, kind, policy_version, accepted_at)
  values (uid, p_kind, (private.cfg()).participation_policy_version, private.app_now());
end
$$;

/** The current user's check-in for one day, in the app's shape. */
create or replace function public.my_check_in(p_day date) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'day', ci.day,
    'items', (select jsonb_object_agg(rule_key, met) from public.check_in_items where check_in_id = ci.id),
    'submittedAt', ci.submitted_at)
  from public.check_ins ci where ci.user_id = auth.uid() and ci.day = p_day
$$;

/** Saves the check-in for a day (insert or update). p_items: {"mornings":true,"foods":false,"hours":true,"steps":true} */
drop function public.submit_check_in(date, jsonb, text);
create function public.submit_check_in(p_day date, p_items jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  cfg public.challenge_config := private.cfg();
  lnow timestamp := private.local_now();
  ts timestamptz := private.app_now();
  cid uuid;
  k text;
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  if not private.is_participant(uid) then raise exception 'no_participation_consent'; end if;
  if p_day is null or p_day < cfg.start_date or p_day > cfg.end_date then raise exception 'day_outside_challenge'; end if;
  if p_day > lnow::date then raise exception 'day_in_future'; end if;
  if not private.day_open(p_day, lnow, cfg.grace_until_next_day_local_time) then raise exception 'day_closed'; end if;
  if p_day < (select joined_on from public.profiles where id = uid) then raise exception 'day_before_joining'; end if;
  if jsonb_typeof(p_items) <> 'object'
     or (select count(*) from jsonb_object_keys(p_items)) <> 4
     or not (p_items ?& array['mornings', 'foods', 'hours', 'steps']) then
    raise exception 'invalid_items';
  end if;
  foreach k in array array['mornings', 'foods', 'hours', 'steps'] loop
    if jsonb_typeof(p_items -> k) <> 'boolean' then raise exception 'invalid_items'; end if;
  end loop;

  insert into public.check_ins (user_id, day, submitted_at, updated_at, after_midnight)
  values (uid, p_day, ts, ts, p_day < lnow::date)
  on conflict (user_id, day) do update
    set updated_at = excluded.updated_at,
        after_midnight = public.check_ins.after_midnight or excluded.after_midnight
  returning id into cid;

  insert into public.check_in_items (check_in_id, rule_key, met)
  select cid, key, value::boolean from jsonb_each_text(p_items)
  on conflict (check_in_id, rule_key) do update set met = excluded.met;

  return public.my_check_in(p_day);
end
$$;

-- ---------------------------------------------------------------------------
-- 3. Feedback: what is hard, what is missing, what people want more or less of
-- ---------------------------------------------------------------------------
create table public.feedback (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null check (kind in ('hard', 'missing', 'more', 'less')),
  body text not null check (char_length(btrim(body)) between 1 and 500),
  created_at timestamptz not null   -- set by submit_feedback, never by the client
);
create index feedback_user on public.feedback (user_id, created_at);
alter table public.feedback enable row level security;
revoke all on public.feedback from anon, authenticated;
grant select, delete on public.feedback to authenticated;
create policy feedback_read on public.feedback for select to authenticated
  using (user_id = auth.uid() or private.is_admin());
create policy feedback_delete_own on public.feedback for delete to authenticated
  using (user_id = auth.uid());

/** Sends feedback. Possible from joining until the retention date, at most 10 a day (spam limit). */
create function public.submit_feedback(p_kind text, p_body text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  cfg public.challenge_config := private.cfg();
  v_body text := btrim(coalesce(p_body, ''));
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  if not private.is_participant(uid) then raise exception 'no_participation_consent'; end if;
  if private.local_today() >= cfg.retention_delete_content_after then raise exception 'feedback_closed'; end if;
  if p_kind is null or p_kind not in ('hard', 'missing', 'more', 'less') then raise exception 'invalid_kind'; end if;
  if v_body = '' then raise exception 'feedback_empty'; end if;
  if char_length(v_body) > 500 then raise exception 'note_too_long'; end if;
  if (select count(*) from public.feedback
      where user_id = uid and (created_at at time zone cfg.timezone)::date = private.local_today()) >= 10 then
    raise exception 'feedback_limit';
  end if;
  insert into public.feedback (user_id, kind, body, created_at) values (uid, p_kind, v_body, private.app_now());
end
$$;

/** Beheer: all feedback, newest first. */
create function public.admin_feedback() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_admin();
  return coalesce((
    select jsonb_agg(jsonb_build_object('id', f.id, 'displayName', p.display_name, 'kind', f.kind,
                                        'body', f.body, 'createdAt', f.created_at) order by f.created_at desc)
    from public.feedback f
    join public.profiles p on p.id = f.user_id
  ), '[]'::jsonb);
end
$$;

-- ---------------------------------------------------------------------------
-- Mijn gegevens, retention and cleanup without photos, with feedback
-- ---------------------------------------------------------------------------
create or replace function public.my_data() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'profile', jsonb_build_object('id', p.id, 'displayName', p.display_name, 'isAdmin', p.is_admin),
    'email', (select email from auth.users where id = p.id),
    'joinedOn', p.joined_on,
    'consents', coalesce((
      select jsonb_agg(jsonb_build_object('kind', c.kind, 'policyVersion', c.policy_version,
                                          'acceptedAt', c.accepted_at, 'withdrawnAt', c.withdrawn_at) order by c.id)
      from public.consents c where c.user_id = p.id), '[]'::jsonb),
    'checkIns', (select count(*) from public.check_ins where user_id = p.id),
    'claims', (select count(*) from public.meeting_claims where claimant_id = p.id),
    'feedback', (select count(*) from public.feedback where user_id = p.id))
  from public.profiles p
  where p.id = auth.uid() and p.deleted_at is null
$$;

alter table private.retention_runs drop column photos_deleted;
alter table private.retention_runs add column feedback_deleted int not null default 0;

create or replace function private.run_retention() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  cfg public.challenge_config := private.cfg();
  n_results int := 0;
  n_check_ins int;
  n_claims int;
  n_feedback int;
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

  delete from public.check_ins; -- cascades to check_in_items
  get diagnostics n_check_ins = row_count;
  delete from public.meeting_claims;
  get diagnostics n_claims = row_count;
  delete from public.blocked_claimants;
  delete from public.feedback;
  get diagnostics n_feedback = row_count;

  insert into private.retention_runs (ran_at, results_saved, check_ins_deleted, claims_deleted, feedback_deleted)
  values (private.app_now(), n_results, n_check_ins, n_claims, n_feedback);

  return jsonb_build_object('ran', true, 'resultsSaved', n_results, 'checkInsDeleted', n_check_ins,
                            'claimsDeleted', n_claims, 'feedbackDeleted', n_feedback);
end
$$;

/** Beheer: the retention date and whether it ran. */
create or replace function public.admin_cleanup_status() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.require_admin();
  return jsonb_build_object(
    'deleteFrom', (private.cfg()).retention_delete_content_after,
    'deletedAt', (select min(ran_at) from private.retention_runs)
  );
end
$$;

-- ---------------------------------------------------------------------------
-- Rights for the new functions (replaced functions keep theirs)
-- ---------------------------------------------------------------------------
revoke execute on function
  public.submit_check_in(date, jsonb), public.submit_feedback(text, text), public.admin_feedback()
from public, anon;
grant execute on function
  public.submit_check_in(date, jsonb), public.submit_feedback(text, text), public.admin_feedback()
to authenticated;
