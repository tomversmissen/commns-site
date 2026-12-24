-- commns check-in: who may do what.
-- Supabase grants broad table rights to the API roles by default. We take everything away first
-- and then give back exactly what the app needs. Row level security is on for every table.

-- ---------------------------------------------------------------------------
-- Start from zero
-- ---------------------------------------------------------------------------
revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
revoke execute on all functions in schema public from public, anon, authenticated;
revoke all on schema private from public, anon, authenticated;
revoke execute on all functions in schema private from public, anon, authenticated;

-- Helpers used inside policies run as the calling role, so it needs to execute them.
-- The private schema is not exposed by the API, so they cannot be called directly.
grant usage on schema private to authenticated;
grant execute on function
  private.app_now(), private.cfg(), private.local_now(), private.local_today(),
  private.is_admin(uuid), private.has_consent(uuid, text), private.is_participant(uuid),
  private.claim_status(text, uuid, timestamptz)
to authenticated;

alter table public.challenge_config enable row level security;
alter table public.profiles enable row level security;
alter table public.consents enable row level security;
alter table public.check_ins enable row level security;
alter table public.check_in_items enable row level security;
alter table public.meeting_claims enable row level security;
alter table public.blocked_claimants enable row level security;
alter table public.photos enable row level security;
alter table public.labels enable row level security;
-- Not reachable through the API anyway (private schema); RLS on as an extra lock.
alter table private.test_clock enable row level security;

-- ---------------------------------------------------------------------------
-- Settings: readable by everyone, writable by nobody through the API
-- ---------------------------------------------------------------------------
grant select on public.challenge_config to anon, authenticated;
create policy config_read on public.challenge_config for select to anon, authenticated using (true);

-- ---------------------------------------------------------------------------
-- Profiles: participants see each other's display name. Email lives in auth.users, never here.
-- Creating goes through create_profile(); a user can only change their own display name.
-- is_admin is not writable by any client (no column grant).
-- ---------------------------------------------------------------------------
grant select (id, display_name, is_admin, joined_on, created_at, deleted_at) on public.profiles to authenticated;
grant update (display_name) on public.profiles to authenticated;

create policy profiles_read on public.profiles for select to authenticated using (
  id = auth.uid()
  or private.is_admin()
  or (deleted_at is null and private.is_participant(id) and private.is_participant(auth.uid()))
);
create policy profiles_update_own on public.profiles for update to authenticated
  using (id = auth.uid() and deleted_at is null) with check (id = auth.uid());

-- ---------------------------------------------------------------------------
-- Consents: a user sees their own history. Changes only through give_consent / withdraw_consent.
-- ---------------------------------------------------------------------------
grant select on public.consents to authenticated;
create policy consents_read on public.consents for select to authenticated
  using (user_id = auth.uid() or private.is_admin());

-- ---------------------------------------------------------------------------
-- Check-ins: own, or another participant's when both have participation consent.
-- Writing only through submit_check_in. Deleting: own, or admin (moderation).
-- after_midnight is admin information: not granted to clients (admin reads it through an admin function).
-- ---------------------------------------------------------------------------
grant select (id, user_id, day, note, submitted_at, updated_at) on public.check_ins to authenticated;
grant delete on public.check_ins to authenticated;

create policy check_ins_read on public.check_ins for select to authenticated using (
  user_id = auth.uid()
  or private.is_admin()
  or (private.is_participant(user_id) and private.is_participant(auth.uid()))
);
create policy check_ins_delete on public.check_ins for delete to authenticated
  using (user_id = auth.uid() or private.is_admin());

grant select on public.check_in_items to authenticated;
create policy check_in_items_read on public.check_in_items for select to authenticated using (
  exists (select 1 from public.check_ins ci where ci.id = check_in_id) -- RLS of check_ins applies here
);

-- ---------------------------------------------------------------------------
-- Common people claims: visible to A, B and admin. Free text names: only A and admin
-- (B does not exist for those claims). Writing only through create_claim / respond_to_claim.
-- ---------------------------------------------------------------------------
grant select on public.meeting_claims to authenticated;
create policy claims_read on public.meeting_claims for select to authenticated using (
  claimant_id = auth.uid() or other_user_id = auth.uid() or private.is_admin()
);

grant select, insert, delete on public.blocked_claimants to authenticated;
create policy blocks_own on public.blocked_claimants for all to authenticated
  using (blocker_id = auth.uid()) with check (blocker_id = auth.uid() and blocked_id <> auth.uid());

-- ---------------------------------------------------------------------------
-- Photos: own; others only with participation consent on both sides and photo consent of the owner.
-- ---------------------------------------------------------------------------
grant select, delete on public.photos to authenticated;
grant insert (user_id, check_in_id, meeting_claim_id, rule_key, storage_path, thumb_path, content_type, bytes, width, height)
  on public.photos to authenticated;

create policy photos_read on public.photos for select to authenticated using (
  user_id = auth.uid()
  or private.is_admin()
  or (private.has_consent(user_id, 'photos') and private.is_participant(user_id) and private.is_participant(auth.uid()))
);
create policy photos_insert_own on public.photos for insert to authenticated with check (
  user_id = auth.uid()
  and private.is_participant(auth.uid())
  and private.has_consent(auth.uid(), 'photos')
  and bytes <= (private.cfg()).photo_max_bytes
  and storage_path like auth.uid()::text || '/%'
  and thumb_path like auth.uid()::text || '/%'
  and (check_in_id is null or exists (select 1 from public.check_ins ci where ci.id = check_in_id and ci.user_id = auth.uid()))
  and (meeting_claim_id is null or exists (select 1 from public.meeting_claims c where c.id = meeting_claim_id and c.claimant_id = auth.uid()))
);
create policy photos_delete on public.photos for delete to authenticated
  using (user_id = auth.uid() or private.is_admin());

-- ---------------------------------------------------------------------------
-- Labels: a user sees their own; only an admin awards or revokes.
-- ---------------------------------------------------------------------------
grant select, insert, update on public.labels to authenticated;
create policy labels_read on public.labels for select to authenticated using (user_id = auth.uid() or private.is_admin());
create policy labels_admin_insert on public.labels for insert to authenticated with check (private.is_admin());
create policy labels_admin_update on public.labels for update to authenticated using (private.is_admin()) with check (private.is_admin());

-- ---------------------------------------------------------------------------
-- Functions the app may call
-- ---------------------------------------------------------------------------
grant execute on function
  public.server_now(),
  public.create_profile(text),
  public.give_consent(text),
  public.withdraw_consent(text),
  public.my_progress(),
  public.submit_check_in(date, jsonb, text),
  public.my_check_in(date),
  public.create_claim(int, uuid, text, text),
  public.respond_to_claim(uuid, text),
  public.my_incoming_claims(),
  public.my_claims(),
  public.participant_counter(),
  public.my_data(),
  public.delete_my_account()
to authenticated;

-- The public page may show the counter (numbers only) and needs the server time.
grant execute on function public.participant_counter(), public.server_now() to anon;

-- New functions created later must be granted explicitly.
alter default privileges in schema public revoke execute on functions from public, anon, authenticated;
