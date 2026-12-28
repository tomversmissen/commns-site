-- common people leaves common habits (decision Steffen, 28 December 2026; Tom still has to confirm).
-- About 50 people are in the WhatsApp group and perhaps 5 take part, so meeting someone new every
-- week cannot work. Five habits remain: mornings, food, hours and steps every day, and common workouts
-- (5 trainings) in each of the four weeks.
--
-- The safe way, 5 days before the start: nothing is dropped. The tables meeting_claims and
-- blocked_claimants stay, emptied, and the claim functions stay but nobody can call them any more.
-- What changes:
--   1. The label no longer depends on common people: progress_live, the archived end result and the
--      retention no longer look at claims. The progress has no "weeks" (common people) any more.
--   2. Participants and admins cannot make, answer, read or review claims, or block anyone.
--   3. Participants no longer see each other's names: there is nothing left to look someone up for.
--   4. my_data no longer counts claims.
-- The setting common_people_weeks keeps its name, but now only means: the number of weeks with a
-- weekly goal for common workouts (4).

comment on column public.challenge_config.common_people_weeks is
  'Number of challenge weeks with a weekly goal for common workouts (4). The name is historical: common people left the challenge on 28 December 2026.';

-- ---------------------------------------------------------------------------
-- 1. Progress without common people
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
    'workouts', workouts,
    'status', status,
    'labelAwarded', exists (select 1 from public.labels l where l.user_id = p_uid and l.revoked_at is null),
    'yesterdayOpen', case when yesterday_state in ('open', 'partial') then to_jsonb(today - 1) else 'null'::jsonb end
  );
end
$$;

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
    'workouts', '[]'::jsonb,
    'workoutWeeksMet', coalesce(r.workout_weeks_met, 0),
    'status', coalesce(r.status, 'label_lost'),
    'labelAwarded', exists (select 1 from public.labels l where l.user_id = p_uid and l.revoked_at is null),
    'yesterdayOpen', 'null'::jsonb,
    'archived', true
  );
end
$$;

-- The end result no longer counts common people weeks (the column stays, always 0).
alter table public.challenge_results alter column met_weeks set default 0;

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
           0,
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
  -- No longer filled, but kept empty for safety.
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

-- ---------------------------------------------------------------------------
-- 2. No more claims or blocks, for participants and admins
-- ---------------------------------------------------------------------------
revoke execute on function
  public.create_claim(int, uuid, text, text),
  public.respond_to_claim(uuid, text),
  public.my_incoming_claims(),
  public.my_claims(),
  public.admin_claims(),
  public.admin_decide_claim(uuid, boolean, text)
from public, anon, authenticated;

revoke all on public.meeting_claims from anon, authenticated;
revoke all on public.blocked_claimants from anon, authenticated;

-- Claims and blocks made while testing: gone, so nothing old can come back.
delete from public.meeting_claims;
delete from public.blocked_claimants;

-- ---------------------------------------------------------------------------
-- 3. Participants no longer see each other's names
-- ---------------------------------------------------------------------------
drop policy profiles_read on public.profiles;
create policy profiles_read on public.profiles for select to authenticated using (
  id = auth.uid() or private.is_admin()
);

-- ---------------------------------------------------------------------------
-- 4. Mijn gegevens without claims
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
    'feedback', (select count(*) from public.feedback where user_id = p.id))
  from public.profiles p
  where p.id = auth.uid() and p.deleted_at is null
$$;
