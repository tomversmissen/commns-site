-- A day can be filled in until the end of the next day (23:59 Amsterdam time) instead of until 12:00
-- (decision Steffen, 24 December 2026): someone who forgets often only thinks of it in the evening.
-- '24:00' is a valid Postgres time and means "the whole next day": day_open and day_closed compare
-- with "local time < grace", so the day closes at 00:00 two days later. The app shows it as 23:59.
-- This also moves the moments that follow from it: a common workouts week is final at the end of the
-- day after its last day, and the last day (31 January) can be filled in until 1 February 23:59, so the
-- label can be given from 2 February.
alter table public.challenge_config alter column grace_until_next_day_local_time set default '24:00';
update public.challenge_config set grace_until_next_day_local_time = '24:00'
  where grace_until_next_day_local_time = '12:00';
