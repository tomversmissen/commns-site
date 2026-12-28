-- commns check-in: logic that must be trustworthy. The server decides time; the client clock is never used.
-- Errors are raised with a short code as message (for example 'day_closed'); the app maps them to Dutch text.

-- ===========================================================================
-- Private helpers
-- ===========================================================================

create function private.app_now() returns timestamptz
language sql stable security definer set search_path = '' as $$
  select coalesce((select fake_now from private.test_clock), now())
$$;

create function private.cfg() returns public.challenge_config
language sql stable security definer set search_path = '' as $$
  select * from public.challenge_config limit 1
$$;

/** Wall clock time in the challenge timezone. */
create function private.local_now() returns timestamp
language sql stable security definer set search_path = '' as $$
  select private.app_now() at time zone (select timezone from public.challenge_config limit 1)
$$;

create function private.local_today() returns date
language sql stable security definer set search_path = '' as $$
  select private.local_now()::date
$$;

create function private.is_admin(p_uid uuid default auth.uid()) returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select is_admin and deleted_at is null from public.profiles where id = p_uid), false)
$$;

create function private.has_consent(p_uid uuid, p_kind text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.consents
    where user_id = p_uid and kind = p_kind and withdrawn_at is null
  )
$$;

/** A participant: has a profile, is not deleted, and gave participation consent. */
create function private.is_participant(p_uid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.profiles p
    where p.id = p_uid and p.deleted_at is null
      and private.has_consent(p.id, 'participation')
  )
$$;

/** A day is open on the day itself and the next day until the grace time (12:00). */
create function private.day_open(p_day date, p_local timestamp, p_grace time) returns boolean
language sql immutable as $$
  select p_day = p_local::date or (p_day = p_local::date - 1 and p_local::time < p_grace)
$$;

create function private.day_closed(p_day date, p_local timestamp, p_grace time) returns boolean
language sql immutable as $$
  select p_day < p_local::date and not (p_day = p_local::date - 1 and p_local::time < p_grace)
$$;

/** Pending claims to a participant expire after claim_expiry_hours. Free text claims wait for the admin. */
create function private.claim_status(p_status text, p_other_user_id uuid, p_requested_at timestamptz)
returns text
language sql stable security definer set search_path = '' as $$
  select case
    when p_status = 'pending' and p_other_user_id is not null
         and private.app_now() >= p_requested_at + make_interval(hours => (private.cfg()).claim_expiry_hours)
      then 'expired'
    else p_status
  end
$$;

-- ===========================================================================
-- Progress. Mirrors checkin-app/src/lib/progress.ts (the tests there are the reference).
-- Returns the same JSON shape the app uses.
-- ===========================================================================

create function private.progress_for(p_uid uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  cfg public.challenge_config := private.cfg();
  lnow timestamp := private.local_now();
  today date := lnow::date;
  joined date;
  d date;
  n int := 0;
  all_met boolean;
  st text;
  reason text;
  days jsonb := '[]'::jsonb;
  weeks jsonb := '[]'::jsonb;
  complete_days int := 0;
  lost boolean := false;
  last_state text;
  yesterday_state text;
  ws date;
  we date;
  w_state text;
  w_final boolean;
  all_final boolean := true;
  statuses text[];
  status text;
  total int := cfg.end_date - cfg.start_date + 1;
begin
  select joined_on into joined from public.profiles where id = p_uid;
  if joined is null then
    return null;
  end if;

  for d in select g::date from generate_series(cfg.start_date, cfg.end_date, interval '1 day') g loop
    n := n + 1;
    reason := null;
    if d > today then
      st := 'future';
    else
      all_met := null;
      if d >= joined then
        select (select count(*) from public.check_in_items it where it.check_in_id = ci.id and it.met) = 4
          into all_met
          from public.check_ins ci where ci.user_id = p_uid and ci.day = d;
      end if;
      if all_met then
        st := 'complete';
        complete_days := complete_days + 1;
      elsif all_met is not null then
        if private.day_closed(d, lnow, cfg.grace_until_next_day_local_time) then
          st := 'missed'; reason := 'partial';
        else
          st := 'partial';
        end if;
      elsif private.day_closed(d, lnow, cfg.grace_until_next_day_local_time) then
        st := 'missed'; reason := 'empty';
      else
        st := 'open';
      end if;
    end if;
    if st = 'missed' then lost := true; end if;
    if d = today - 1 then yesterday_state := st; end if;
    last_state := st;
    days := days || jsonb_strip_nulls(jsonb_build_object(
      'day', d, 'dayNo', n, 'state', st, 'isToday', d = today, 'missedReason', reason));
  end loop;

  for n in 1 .. cfg.common_people_weeks loop
    ws := cfg.start_date + (n - 1) * 7;
    we := ws + 6;
    select coalesce(array_agg(private.claim_status(c.status, c.other_user_id, c.requested_at)), '{}')
      into statuses
      from public.meeting_claims c
      where c.week_no = n
        and (c.claimant_id = p_uid or (c.other_user_id = p_uid and cfg.claim_counts_for_both));
    if today < ws then
      w_state := 'future';
    elsif statuses && array['confirmed', 'admin_approved'] then
      w_state := 'met';
    elsif 'pending' = any (statuses) then
      w_state := 'pending';
    elsif today > we then
      w_state := 'unmet';
    else
      w_state := 'open';
    end if;
    w_final := today > we and w_state <> 'pending';
    if not w_final then all_final := false; end if;
    if w_final and w_state = 'unmet' then lost := true; end if;
    weeks := weeks || jsonb_build_object('weekNo', n, 'start', ws, 'end', we, 'state', w_state, 'final', w_final);
  end loop;

  if today < cfg.start_date then
    status := 'not_started';
  elsif lost then
    status := 'label_lost';
  elsif today > cfg.end_date and last_state = 'complete' then
    status := case
      when private.day_closed(cfg.end_date, lnow, cfg.grace_until_next_day_local_time) and all_final
        then 'finished_eligible' else 'provisionally_eligible' end;
  else
    status := 'on_track';
  end if;

  return jsonb_build_object(
    'now', jsonb_build_object('date', today, 'minutes', extract(hour from lnow)::int * 60 + extract(minute from lnow)::int),
    'totalDays', total,
    'dayNo', case when today < cfg.start_date then 0 when today > cfg.end_date then total + 1
                  else today - cfg.start_date + 1 end,
    'daysLeft', case when today > cfg.end_date then 0 else cfg.end_date - today + 1 end,
    'daysUntilStart', greatest(0, cfg.start_date - today),
    'completeDays', complete_days,
    'days', days,
    'weeks', weeks,
    'status', status,
    'labelAwarded', exists (select 1 from public.labels l where l.user_id = p_uid and l.revoked_at is null),
    'yesterdayOpen', case when yesterday_state in ('open', 'partial') then to_jsonb(today - 1) else 'null'::jsonb end
  );
end
$$;

-- ===========================================================================
-- Public functions (called by the app through supabase.rpc)
-- ===========================================================================

/** Server time, so the app never trusts the phone's clock. */
create function public.server_now() returns timestamptz
language sql stable security definer set search_path = '' as $$
  select private.app_now()
$$;

/** First login: create the profile. joined_on is the local date (late joiners have earlier days counted as missed). */
create function public.create_profile(p_display_name text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  cfg public.challenge_config := private.cfg();
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  if exists (select 1 from public.profiles where id = uid) then
    update public.profiles set display_name = btrim(p_display_name) where id = uid and deleted_at is null;
    return;
  end if;
  if not cfg.registration_open then raise exception 'registration_closed'; end if;
  if cfg.max_participants is not null
     and (select count(*) from public.profiles where deleted_at is null) >= cfg.max_participants then
    raise exception 'registration_full';
  end if;
  insert into public.profiles (id, display_name, joined_on)
  values (uid, btrim(p_display_name), private.local_today());
end
$$;

/** Gives consent with the current policy version. Adds a row; history is kept. */
create function public.give_consent(p_kind text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  cfg public.challenge_config := private.cfg();
begin
  if uid is null or not exists (select 1 from public.profiles where id = uid and deleted_at is null) then
    raise exception 'not_authenticated';
  end if;
  if p_kind not in ('participation', 'photos') then raise exception 'invalid_kind'; end if;
  if private.has_consent(uid, p_kind) then return; end if;
  insert into public.consents (user_id, kind, policy_version, accepted_at)
  values (uid, p_kind,
          case p_kind when 'participation' then cfg.participation_policy_version else cfg.photo_policy_version end,
          private.app_now());
end
$$;

/** Withdrawing photo consent hides the user's photos from others right away (RLS checks consent). */
create function public.withdraw_consent(p_kind text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  update public.consents set withdrawn_at = private.app_now()
  where user_id = auth.uid() and kind = p_kind and withdrawn_at is null;
end
$$;

create function public.my_progress() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'not_authenticated'; end if;
  return private.progress_for(auth.uid());
end
$$;

/** Saves the check-in for a day (insert or update). p_items: {"mornings":true,"foods":false,"hours":true,"steps":true} */
create function public.submit_check_in(p_day date, p_items jsonb, p_note text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  cfg public.challenge_config := private.cfg();
  lnow timestamp := private.local_now();
  ts timestamptz := private.app_now();
  note text := nullif(btrim(coalesce(p_note, '')), '');
  cid uuid;
  k text;
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  if not private.is_participant(uid) then raise exception 'no_participation_consent'; end if;
  if p_day is null or p_day < cfg.start_date or p_day > cfg.end_date then raise exception 'day_outside_challenge'; end if;
  if p_day > lnow::date then raise exception 'day_in_future'; end if;
  if not private.day_open(p_day, lnow, cfg.grace_until_next_day_local_time) then raise exception 'day_closed'; end if;
  if p_day < (select joined_on from public.profiles where id = uid) then raise exception 'day_before_joining'; end if;
  if note is not null and char_length(note) > cfg.max_note_length then raise exception 'note_too_long'; end if;
  if jsonb_typeof(p_items) <> 'object'
     or (select count(*) from jsonb_object_keys(p_items)) <> 4
     or not (p_items ?& array['mornings', 'foods', 'hours', 'steps']) then
    raise exception 'invalid_items';
  end if;
  foreach k in array array['mornings', 'foods', 'hours', 'steps'] loop
    if jsonb_typeof(p_items -> k) <> 'boolean' then raise exception 'invalid_items'; end if;
  end loop;

  insert into public.check_ins (user_id, day, note, submitted_at, updated_at, after_midnight)
  values (uid, p_day, note, ts, ts, p_day < lnow::date)
  on conflict (user_id, day) do update
    set note = excluded.note,
        updated_at = excluded.updated_at,
        after_midnight = public.check_ins.after_midnight or excluded.after_midnight
  returning id into cid;

  insert into public.check_in_items (check_in_id, rule_key, met)
  select cid, key, value::boolean from jsonb_each_text(p_items)
  on conflict (check_in_id, rule_key) do update set met = excluded.met;

  return (
    select jsonb_build_object(
      'day', ci.day,
      'items', (select jsonb_object_agg(rule_key, met) from public.check_in_items where check_in_id = ci.id),
      'note', ci.note,
      'submittedAt', ci.submitted_at)
    from public.check_ins ci where ci.id = cid
  );
end
$$;

/** The current user's check-in for one day, in the app's shape. */
create function public.my_check_in(p_day date) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'day', ci.day,
    'items', (select jsonb_object_agg(rule_key, met) from public.check_in_items where check_in_id = ci.id),
    'note', ci.note,
    'submittedAt', ci.submitted_at)
  from public.check_ins ci where ci.user_id = auth.uid() and ci.day = p_day
$$;

-- ---------------------------------------------------------------------------
-- Common people
-- ---------------------------------------------------------------------------

/** A creates a claim for a week: a participant (p_other_user_id) or, if allowed, a free text name. */
create function public.create_claim(
  p_week_no int, p_other_user_id uuid default null, p_other_name text default null, p_note text default null
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  cfg public.challenge_config := private.cfg();
  today date := private.local_today();
  ws date;
  name text := nullif(btrim(coalesce(p_other_name, '')), '');
  new_id uuid;
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  if not private.is_participant(uid) then raise exception 'no_participation_consent'; end if;
  if p_week_no is null or p_week_no < 1 or p_week_no > cfg.common_people_weeks then raise exception 'invalid_week'; end if;
  ws := cfg.start_date + (p_week_no - 1) * 7;
  if today < ws or today > ws + 6 then raise exception 'week_not_open'; end if;
  if num_nonnulls(p_other_user_id, name) <> 1 then raise exception 'invalid_other'; end if;
  if p_other_user_id = uid then raise exception 'cannot_claim_self'; end if;
  if name is not null and not cfg.allow_free_text_person then raise exception 'free_text_not_allowed'; end if;
  if p_note is not null and char_length(p_note) > 280 then raise exception 'note_too_long'; end if;

  if (select count(*) from public.meeting_claims where claimant_id = uid and week_no = p_week_no) >= cfg.max_claims_per_week then
    raise exception 'claim_limit_week';
  end if;
  if (select count(*) from public.meeting_claims
      where claimant_id = uid
        and (requested_at at time zone cfg.timezone)::date = today) >= cfg.max_claims_per_day then
    raise exception 'claim_limit_day';
  end if;

  if p_other_user_id is not null then
    -- Serialize claims for the same pair.
    perform pg_advisory_xact_lock(hashtextextended(least(uid, p_other_user_id)::text || greatest(uid, p_other_user_id)::text, 0));
    -- Neutral refusal for: not a participant, blocked by B, or this pair was already claimed.
    if not private.is_participant(p_other_user_id)
       or exists (select 1 from public.blocked_claimants where blocker_id = p_other_user_id and blocked_id = uid)
       or exists (
         select 1 from public.meeting_claims c
         where least(c.claimant_id, c.other_user_id) = least(uid, p_other_user_id)
           and greatest(c.claimant_id, c.other_user_id) = greatest(uid, p_other_user_id)
           and private.claim_status(c.status, c.other_user_id, c.requested_at) in ('pending', 'confirmed', 'declined')
       ) then
      raise exception 'claim_not_possible';
    end if;
  end if;

  insert into public.meeting_claims (claimant_id, week_no, other_user_id, other_name, note, requested_at)
  values (uid, p_week_no, p_other_user_id, name, nullif(btrim(coalesce(p_note, '')), ''), private.app_now())
  returning id into new_id;
  return new_id;
end
$$;

/** Only B responds: 'confirm', 'not_true' or 'already_knew', while the claim is pending and not expired. */
create function public.respond_to_claim(p_claim_id uuid, p_decision text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  c public.meeting_claims;
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  if p_decision not in ('confirm', 'not_true', 'already_knew') then raise exception 'invalid_decision'; end if;
  select * into c from public.meeting_claims where id = p_claim_id for update;
  if not found or c.other_user_id is distinct from uid then raise exception 'not_allowed'; end if;
  if private.claim_status(c.status, c.other_user_id, c.requested_at) <> 'pending' then raise exception 'claim_not_open'; end if;
  update public.meeting_claims
     set status = case when p_decision = 'confirm' then 'confirmed' else 'declined' end,
         decline_reason = case when p_decision = 'confirm' then null else p_decision end,
         responded_at = private.app_now(),
         decided_by = uid
   where id = p_claim_id;
end
$$;

/** B's open confirmations (for the notice on Vandaag and the badge). */
create function public.my_incoming_claims()
returns table (id uuid, claimant_id uuid, claimant_name text, week_no int, note text, requested_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select c.id, c.claimant_id, p.display_name, c.week_no, c.note, c.requested_at
  from public.meeting_claims c
  join public.profiles p on p.id = c.claimant_id and p.deleted_at is null
  where c.other_user_id = auth.uid()
    and private.claim_status(c.status, c.other_user_id, c.requested_at) = 'pending'
  order by c.requested_at
$$;

/** A's own claims with the effective status (expired is computed). */
create function public.my_claims()
returns table (id uuid, week_no int, other_name text, is_free_text boolean, note text, status text,
               decline_reason text, requested_at timestamptz, responded_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select c.id, c.week_no,
         coalesce(p.display_name, c.other_name, case when c.other_deleted then 'verwijderd account' end),
         c.other_user_id is null and not c.other_deleted,
         c.note, private.claim_status(c.status, c.other_user_id, c.requested_at),
         c.decline_reason, c.requested_at, c.responded_at
  from public.meeting_claims c
  left join public.profiles p on p.id = c.other_user_id
  where c.claimant_id = auth.uid()
  order by c.week_no, c.requested_at
$$;

-- ---------------------------------------------------------------------------
-- Counter (also for the public page: only numbers, no names)
-- ---------------------------------------------------------------------------
create function public.participant_counter() returns jsonb
language sql stable security definer set search_path = '' as $$
  with s as (
    select private.progress_for(p.id) ->> 'status' as status
    from public.profiles p
    where private.is_participant(p.id)
  )
  select jsonb_build_object(
    'inRunning', count(*) filter (where status in ('not_started', 'on_track', 'provisionally_eligible', 'finished_eligible')),
    'total', count(*))
  from s
$$;

-- ---------------------------------------------------------------------------
-- Mijn gegevens
-- ---------------------------------------------------------------------------

/** What is stored about the current user, for the "mijn gegevens" screen. The email comes from auth.users. */
create function public.my_data() returns jsonb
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
    'photos', (select count(*) from public.photos where user_id = p.id),
    'claims', (select count(*) from public.meeting_claims where claimant_id = p.id))
  from public.profiles p
  where p.id = auth.uid() and p.deleted_at is null
$$;

/**
 * Deletes the current user's account and all their data.
 * The app first deletes the user's photo files through the Storage API (SQL may not delete Storage files).
 * Common people: a confirmed meeting stays, without the name, so the other person keeps their week.
 * Everything else that involves the user (pending, declined, expired claims) is deleted.
 */
create function public.delete_my_account() returns void
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then raise exception 'not_authenticated'; end if;

  delete from public.meeting_claims
   where (claimant_id = uid or other_user_id = uid)
     and private.claim_status(status, other_user_id, requested_at) not in ('confirmed', 'admin_approved');
  -- Free text claims by this user only mattered for this user.
  delete from public.meeting_claims where claimant_id = uid and other_user_id is null;
  update public.meeting_claims set other_deleted = true, note = null where other_user_id = uid;
  update public.meeting_claims set claimant_deleted = true, note = null where claimant_id = uid;

  -- Cascades to profile, consents, check-ins, items, photos rows, blocks and labels.
  delete from auth.users where id = uid;
end
$$;
