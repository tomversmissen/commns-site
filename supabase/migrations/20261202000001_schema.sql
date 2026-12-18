-- commns check-in: tables and settings.
-- Everything participants can do goes through row level security (03) or security definer functions (02).
-- Internal helpers live in the schema "private", which the Supabase API does not expose.

create schema if not exists private;

-- ---------------------------------------------------------------------------
-- Settings (one row). Values marked OPEN or "proposal" are not confirmed by Steffen yet.
-- Change with SQL, see the README.
-- ---------------------------------------------------------------------------
create table public.challenge_config (
  id boolean primary key default true check (id),
  name text not null default 'common habits',
  start_date date not null default '2027-01-01',
  end_date date not null default '2027-01-31',
  timezone text not null default 'Europe/Amsterdam',
  grace_until_next_day_local_time time not null default '12:00',
  max_note_length int not null default 140 check (max_note_length between 1 and 1000),
  photo_max_bytes int not null default 5242880,          -- 5 MB, proposal
  photo_max_long_side_px int not null default 1600,      -- proposal
  photos_per_day_max int not null default 1,             -- proposal
  common_people_weeks int not null default 4 check (common_people_weeks between 0 and 5),
  max_claims_per_week int not null default 3,            -- proposal
  max_claims_per_day int not null default 5,             -- spam limit
  claim_expiry_hours int not null default 48,            -- proposal, not confirmed
  claim_counts_for_both boolean not null default true,   -- OPEN
  allow_free_text_person boolean not null default true,  -- OPEN
  max_participants int,                                  -- OPEN, null = no limit
  retention_delete_content_after date not null default '2027-02-14', -- proposal
  registration_open boolean not null default true,
  participation_policy_version text not null default 'placeholder-2026-12',
  photo_policy_version text not null default 'placeholder-2026-12',
  check (end_date >= start_date)
);

-- Test clock. Empty in production: then the real time is used.
-- Only the database owner can write here (the schema is not exposed and not granted).
create table private.test_clock (
  id boolean primary key default true check (id),
  fake_now timestamptz not null
);

-- ---------------------------------------------------------------------------
-- People
-- ---------------------------------------------------------------------------
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null check (char_length(btrim(display_name)) between 1 and 40),
  is_admin boolean not null default false,   -- only settable with SQL, never by a client
  joined_on date not null,                   -- local date of joining; earlier days count as missed
  created_at timestamptz not null default now(),
  deleted_at timestamptz
);

-- Consent history: rows are added, never overwritten. Withdrawing sets withdrawn_at.
create table public.consents (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles (id) on delete cascade,
  kind text not null check (kind in ('participation', 'photos')),
  policy_version text not null,
  accepted_at timestamptz not null default now(),
  withdrawn_at timestamptz
);
create index consents_user_kind on public.consents (user_id, kind) where withdrawn_at is null;

-- ---------------------------------------------------------------------------
-- Daily check-ins (rules 1 to 4)
-- ---------------------------------------------------------------------------
create table public.check_ins (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  day date not null,
  note text,
  submitted_at timestamptz not null,          -- set by submit_check_in, never by the client
  updated_at timestamptz not null,
  after_midnight boolean not null default false, -- admin only: "ingediend na middernacht"
  unique (user_id, day)
);

create table public.check_in_items (
  check_in_id uuid not null references public.check_ins (id) on delete cascade,
  rule_key text not null check (rule_key in ('mornings', 'foods', 'hours', 'steps')),
  met boolean not null,
  primary key (check_in_id, rule_key)
);

-- ---------------------------------------------------------------------------
-- Common people (rule 5): A claims to have met B; B confirms in the app.
-- ---------------------------------------------------------------------------
create table public.meeting_claims (
  id uuid primary key default gen_random_uuid(),
  claimant_id uuid references public.profiles (id) on delete set null,
  claimant_deleted boolean not null default false, -- A deleted their account after B confirmed
  week_no int not null check (week_no between 1 and 5),
  other_user_id uuid references public.profiles (id) on delete set null,
  other_name text check (other_name is null or char_length(btrim(other_name)) between 1 and 60),
  other_deleted boolean not null default false, -- B deleted their account after confirming
  note text check (note is null or char_length(note) <= 280),
  status text not null default 'pending'
    check (status in ('pending', 'confirmed', 'declined', 'expired', 'admin_approved', 'admin_rejected')),
  decline_reason text check (decline_reason in ('not_true', 'already_knew')),
  admin_note text,
  requested_at timestamptz not null,
  responded_at timestamptz,
  decided_by uuid references public.profiles (id) on delete set null,
  check (other_user_id is null or other_user_id <> claimant_id),
  -- Exactly one of a participant or a free text name (after B deletes their account, neither remains).
  check (num_nonnulls(other_user_id, other_name) = 1 or other_deleted),
  check (claimant_id is not null or claimant_deleted)
);
create index meeting_claims_claimant on public.meeting_claims (claimant_id, week_no);
create index meeting_claims_other on public.meeting_claims (other_user_id) where other_user_id is not null;

-- B can block a claimant. Further claims from that person to B are refused (with a neutral message).
create table public.blocked_claimants (
  blocker_id uuid not null references public.profiles (id) on delete cascade,
  blocked_id uuid not null references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id)
);

-- ---------------------------------------------------------------------------
-- Photos (files live in the private Storage bucket "checkin-photos")
-- ---------------------------------------------------------------------------
create table public.photos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  check_in_id uuid references public.check_ins (id) on delete cascade,
  meeting_claim_id uuid references public.meeting_claims (id) on delete cascade,
  rule_key text check (rule_key in ('mornings', 'foods', 'hours', 'steps')), -- null = the whole day
  storage_path text not null unique,
  thumb_path text not null unique,
  content_type text not null check (content_type in ('image/jpeg', 'image/webp')),
  bytes int not null check (bytes > 0),
  width int not null check (width > 0),
  height int not null check (height > 0),
  created_at timestamptz not null default now(),
  check (num_nonnulls(check_in_id, meeting_claim_id) = 1)
);
create index photos_check_in on public.photos (check_in_id);

-- ---------------------------------------------------------------------------
-- The label. Only an admin awards or revokes it.
-- ---------------------------------------------------------------------------
create table public.labels (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  label text not null default 'pre_launch_member' check (label in ('pre_launch_member')),
  awarded_at timestamptz not null default now(),
  awarded_by uuid references public.profiles (id) on delete set null,
  revoked_at timestamptz,
  note text
);
create unique index labels_one_active on public.labels (user_id, label) where revoked_at is null;

-- The settings row with the defaults above.
insert into public.challenge_config default values;
