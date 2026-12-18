-- common habits starts on Saturday 2 January 2027 instead of Friday 1 January
-- (decision Steffen and Tom, 14 December 2026). End date stays 31 January, so the
-- challenge has 30 days. Common people weeks follow start_date automatically:
-- week 1 = 2-8, week 2 = 9-15, week 3 = 16-22, week 4 = 23-29 January;
-- 30 and 31 January have no weekly requirement.
alter table public.challenge_config alter column start_date set default '2027-01-02';
update public.challenge_config set start_date = '2027-01-02' where start_date = '2027-01-01';
