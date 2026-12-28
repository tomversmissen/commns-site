-- Six habits for common habits (decision Steffen and Tom, 15 December 2026; built 24 December 2026).
-- New: common workouts. Each day you tick whether you trained; 5 trainings in a week meets the week.
-- The weeks are the same as for common people (2-8, 9-15, 16-22, 23-29 January); 30 and 31 January
-- have no weekly goal. A day without a training is still complete: the four daily habits stay
-- mornings, food, hours and steps. A workout week is final once its last day is closed
-- (12:00 the next day). A final week with fewer than 5 trainings loses the label, like a missed day
-- or a week without common people. Taking part stays possible.
-- The internal key "foods" stays (the name in the app becomes "common food").

-- ---------------------------------------------------------------------------
-- Settings and the workout tick
-- ---------------------------------------------------------------------------
alter table public.challenge_config
  add column workouts_per_week int not null default 5 check (workouts_per_week between 0 and 7);
comment on column public.challenge_config.common_people_weeks is
  'Number of challenge weeks with a weekly goal (common people and common workouts).';

alter table public.check_in_items drop constraint check_in_items_rule_key_check;
alter table public.check_in_items add constraint check_in_items_rule_key_check
  check (rule_key in ('mornings', 'foods', 'hours', 'steps', 'workout'));

-- Check-ins saved before this migration: no training ticked.
insert into public.check_in_items (check_in_id, rule_key, met)
select id, 'workout', false from public.check_ins
on conflict (check_in_id, rule_key) do nothing;

/** Saves the check-in for a day (insert or update).
    p_items: {"mornings":true,"foods":false,"hours":true,"steps":true,"workout":false} */
create or replace function public.submit_check_in(p_day date, p_items jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  uid uuid := auth.uid();
  cfg public.challenge_config := private.cfg();
  lnow timestamp := private.local_now();
  ts timestamptz := private.app_now();
  keys text[] := array['mornings', 'foods', 'hours', 'steps', 'workout'];
  cid uuid;
  k text;
begin
  if uid is null then raise exception 'not_authenticated'; end if;
  if not private.is_participant(uid) then raise exception 'no_participation_consent'; end if;
  if p_day is null or p_day < cfg.start_date or p_day > cfg.end_date then raise exception 'day_outside_challenge'; end if;
  if p_day > lnow::date then raise exception 'day_in_future'; end if;
  if not private.day_open(p_day, lnow, cfg.grace_until_next_day_local_time) then raise exception 'day_closed'; end if;
  if p_day < (select joined_on from public.profiles where id = uid) then raise exception 'day_before_joining'; end if;
  if jsonb_typeof(p_items) is distinct from 'object'
     or (select count(*) from jsonb_object_keys(p_items)) <> 5
     or not (p_items ?& keys) then
    raise exception 'invalid_items';
  end if;
  foreach k in array keys loop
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
-- Progress. Mirrors checkin-app/src/lib/progress.ts (the tests there are the reference).
-- Same as migration 02, plus: "workout" per day, a "workouts" list per week, and a final
-- workout week below the target loses the label.
-- ---------------------------------------------------------------------------
create or replace function private.progress_live(p_uid uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  cfg public.challenge_config := private.cfg();
  lnow timestamp := private.local_now();
  today date := lnow::date;
  joined date;
  d date;
  n int := 0;
  all_met boolean;
  trained boolean;
  st text;
  reason text;
  days jsonb := '[]'::jsonb;
  weeks jsonb := '[]'::jsonb;
  workouts jsonb := '[]'::jsonb;
  complete_days int := 0;
  lost boolean := false;
  last_state text;
  yesterday_state text;
  ws date;
  we date;
  w_state text;
  w_final boolean;
  w_count int;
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
    trained := false;
    if d > today then
      st := 'future';
    else
      all_met := null;
      if d >= joined then
        select (select count(*) from public.check_in_items it
                 where it.check_in_id = ci.id and it.met and it.rule_key <> 'workout') = 4,
               coalesce((select it.met from public.check_in_items it
                          where it.check_in_id = ci.id and it.rule_key = 'workout'), false)
          into all_met, trained
          from public.check_ins ci where ci.user_id = p_uid and ci.day = d;
        trained := coalesce(trained, false);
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
      'day', d, 'dayNo', n, 'state', st, 'isToday', d = today, 'missedReason', reason, 'workout', trained));
  end loop;

  for n in 1 .. cfg.common_people_weeks loop
    ws := cfg.start_date + (n - 1) * 7;
    we := ws + 6;

    -- common people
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

    -- common workouts: days in the week (on or after joining, up to today) with the training ticked
    if cfg.workouts_per_week > 0 then
      select count(*) into w_count
        from public.check_ins ci
        join public.check_in_items it on it.check_in_id = ci.id and it.rule_key = 'workout' and it.met
        where ci.user_id = p_uid and ci.day between greatest(ws, joined) and least(we, today);
      w_final := private.day_closed(we, lnow, cfg.grace_until_next_day_local_time);
      if today < ws then
        w_state := 'future';
      elsif w_count >= cfg.workouts_per_week then
        w_state := 'met';
      elsif w_final then
        w_state := 'unmet';
      else
        w_state := 'open';
      end if;
      if not w_final then all_final := false; end if;
      if w_final and w_state = 'unmet' then lost := true; end if;
      workouts := workouts || jsonb_build_object('weekNo', n, 'start', ws, 'end', we, 'count', w_count,
                                                 'target', cfg.workouts_per_week, 'state', w_state, 'final', w_final);
    end if;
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
    'workouts', workouts,
    'status', status,
    'labelAwarded', exists (select 1 from public.labels l where l.user_id = p_uid and l.revoked_at is null),
    'yesterdayOpen', case when yesterday_state in ('open', 'partial') then to_jsonb(today - 1) else 'null'::jsonb end
  );
end
$$;

-- ---------------------------------------------------------------------------
-- End result after the retention date: also the workout weeks
-- ---------------------------------------------------------------------------
alter table public.challenge_results add column workout_weeks_met int not null default 0;

create or replace function private.progress_for(p_uid uuid) returns jsonb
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
    'workouts', '[]'::jsonb,
    'weeksMet', coalesce(r.met_weeks, 0),
    'workoutWeeksMet', coalesce(r.workout_weeks_met, 0),
    'status', coalesce(r.status, 'label_lost'),
    'labelAwarded', exists (select 1 from public.labels l where l.user_id = p_uid and l.revoked_at is null),
    'yesterdayOpen', 'null'::jsonb,
    'archived', true
  );
end
$$;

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
    insert into public.challenge_results (user_id, complete_days, met_weeks, workout_weeks_met, status, saved_at)
    select p.id,
           (x.pr ->> 'completeDays')::int,
           (select count(*) from jsonb_array_elements(x.pr -> 'weeks') w where w ->> 'state' = 'met'),
           (select count(*) from jsonb_array_elements(x.pr -> 'workouts') w where w ->> 'state' = 'met'),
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
