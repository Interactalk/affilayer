-- ============================================================================
-- AffiLayer — supabase/migrations/041_onboarding_funnel_email_confirmed.sql
--
-- New-System Phase 5 — New-user dashboard track + the 200 funnel
-- (29 Nov 2026).
--
-- The funnel's "email confirmed" step needs a per-profile record the app
-- can read. profiles had no such column — confirmation lived only in
-- auth.users (email_confirmed_at), which the anon key cannot read — so:
--
--   * profiles gains email_confirmed (boolean, default false).
--   * Backfilled once from auth.users: every profile whose auth user
--     already confirmed is marked confirmed.
--   * Kept fresh by the app: on session start, when the session user is
--     confirmed, the app updates its own profiles row (allowed by the
--     existing profiles_update_own_or_admin policy — own row or admin).
--     The confirmation link signs the user in, so the flag lands at the
--     same moment confirmation does.
--
-- No RLS change: SELECT is covered by profiles_select_own_or_admin,
-- UPDATE by profiles_update_own_or_admin. No ledger rows touched.
-- ============================================================================

alter table public.profiles
  add column if not exists email_confirmed boolean not null default false;

update public.profiles p
  set email_confirmed = true
  from auth.users u
  where u.id = p.id
    and u.email_confirmed_at is not null
    and p.email_confirmed = false;

comment on column public.profiles.email_confirmed is
  'New-System Phase 5: whether this profile''s email is confirmed. Backfilled from auth.users; the app sets it on sign-in when the session user is confirmed. The 200 funnel reads this column for its "email confirmed" step.';
