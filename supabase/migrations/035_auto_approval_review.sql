-- ============================================================================
-- AffiLayer — supabase/migrations/035_auto_approval_review.sql
--
-- New-System Phase 2 — Auto-approval engine, REVIEW MODE ONLY (29 Nov 2026).
-- The check runs and scores; NOTHING in this phase approves a signup
-- automatically. There is deliberately NO approve path in the function
-- below: it only records a verdict ('would_approve' / 'flagged') and
-- leaves profiles.status untouched. A human still approves every
-- account through the existing decideProfile path. The switch to
-- auto-approve ON is a later job, after the running plan's anti-fraud
-- scoring (Phase 3.1) is live and verified — and only then may a
-- 'live' mode exist. Until then mode stays 'review'.
--
-- Approved rules (Sojib): auto-approve ONLY when the email is confirmed
-- AND there are no fraud signals. Nothing else — no country limits, no
-- traffic-source requirement.
--
-- What the score can see today (built on what exists now):
--   * email confirmation — read from auth.users.email_confirmed_at.
--   * velocity — signups in a short window (global burst) and
--     same-email-domain bursts. NO signup IP or user agent is captured
--     today, so per-IP velocity and the existing bot-UA exclusion
--     (which runs on clicks, not signups) CANNOT run here. That gap is
--     stated in the code and in the admin UI, and closes with signup
--     instrumentation / Phase 3.1 scoring — it is NOT papered over.
--   * the Phase 3.1 anti-fraud scoring is NOT live yet, so the score
--     below does NOT include it. The check rows and the admin UI say
--     so plainly; review mode exists because of it.
--
--   1. auto_approval_settings — single row (id = 1). The kill switch:
--      auto_approve_enabled. Default false (OFF). mode is 'review'
--      and has no UI to change it in this phase.
--   2. auto_approval_checks — append-only log of every check: verdict,
--      score, reasons, the email-confirmed state, and the switch/mode
--      state at check time. profile_id is ON DELETE SET NULL and the
--      email is copied onto the row, so the record survives a test
--      account being deleted.
--   3. run_auto_approval_check(p_profile_id) — SECURITY DEFINER. Scores
--      one pending signup, writes the check row, and writes an audit_logs
--      row with actor NULL and details.actor = 'system' (the actor is
--      the automated check, not a human — recorded honestly). The row is
--      written directly, NOT via log_audit: log_audit's actor binding
--      (migration 021) requires p_actor_id = auth.uid(), so it cannot
--      record a system actor; the SECURITY DEFINER function is admin-
--      gated at its own entry and bypasses RLS the same way log_audit
--      does. The row shape is the same audit_logs pattern
--      (actor_id, action, entity_type, entity_id, details jsonb).
--      Never touches profiles.status.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1. auto_approval_settings — the kill switch (2.5)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.auto_approval_settings (
  id                    integer PRIMARY KEY,
  auto_approve_enabled  boolean NOT NULL DEFAULT false,
  mode                  text NOT NULL DEFAULT 'review'
                        CHECK (mode IN ('review', 'live')),
  updated_at            timestamptz NOT NULL DEFAULT now(),
  updated_by            uuid REFERENCES public.profiles (id) ON DELETE SET NULL
);

COMMENT ON TABLE public.auto_approval_settings IS
  'New-System Phase 2 (2.5): auto-approval kill switch. One row (id=1). auto_approve_enabled=false by default (OFF, manual approvals). mode=review: the check only scores, nothing auto-approves. mode may become live only in the later switch-on job after Phase 3.1 fraud scoring is live and verified.';
COMMENT ON COLUMN public.auto_approval_settings.auto_approve_enabled IS
  'Kill switch. OFF = every approval is manual. Even ON, mode=review still approves nothing — the switch only takes effect once mode is live (later job).';
COMMENT ON COLUMN public.auto_approval_settings.mode IS
  'review = check runs and scores, humans approve. live = auto-approve armed (later job only, after Phase 3.1). No UI changes this in Phase 2.';

INSERT INTO public.auto_approval_settings (id, auto_approve_enabled, mode)
VALUES (1, false, 'review')
ON CONFLICT (id) DO NOTHING;

ALTER TABLE public.auto_approval_settings ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS auto_approval_settings_select ON public.auto_approval_settings;
CREATE POLICY auto_approval_settings_select ON public.auto_approval_settings
  FOR SELECT TO authenticated
  USING (true);

DROP POLICY IF EXISTS auto_approval_settings_update_admin ON public.auto_approval_settings;
CREATE POLICY auto_approval_settings_update_admin ON public.auto_approval_settings
  FOR UPDATE TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- ---------------------------------------------------------------------------
-- 2. auto_approval_checks — append-only check log (2.3)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.auto_approval_checks (
  id                   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id           uuid REFERENCES public.profiles (id) ON DELETE SET NULL,
  profile_email        text NOT NULL,
  verdict              text NOT NULL CHECK (verdict IN ('would_approve', 'flagged')),
  score                integer NOT NULL CHECK (score BETWEEN 0 AND 100),
  reasons              jsonb NOT NULL DEFAULT '[]'::jsonb,
  email_confirmed      boolean NOT NULL,
  auto_approve_enabled boolean NOT NULL,
  mode                 text NOT NULL,
  created_at           timestamptz NOT NULL DEFAULT now(),
  created_by           uuid REFERENCES public.profiles (id) ON DELETE SET NULL
);

COMMENT ON TABLE public.auto_approval_checks IS
  'New-System Phase 2 (2.1/2.2/2.3): every auto-approval check, append-only. verdict would_approve means the rules passed — the account still stays pending until a human approves it (review mode). reasons is a JSON array of {code, detail, points}. Score does NOT include Phase 3.1 anti-fraud scoring (not live yet).';

CREATE INDEX IF NOT EXISTS auto_approval_checks_profile_created_idx
  ON public.auto_approval_checks (profile_id, created_at DESC);
CREATE INDEX IF NOT EXISTS auto_approval_checks_created_idx
  ON public.auto_approval_checks (created_at DESC);

-- Append-only: history is never edited. Mirrors the ledger immutability
-- pattern (commission_ledger), scoped to this table. The ONE exception
-- is the foreign key's ON DELETE SET NULL: when a profile is deleted
-- (e.g. a test account), Postgres nulls profile_id on the check row —
-- that nulling, and only that nulling, is allowed so the record itself
-- survives with its copied profile_email.
CREATE OR REPLACE FUNCTION public.prevent_auto_approval_check_mutation()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF TG_OP = 'UPDATE'
     AND NEW.profile_id IS NULL
     AND OLD.profile_id IS NOT NULL
     AND NEW.id = OLD.id
     AND NEW.profile_email = OLD.profile_email
     AND NEW.verdict = OLD.verdict
     AND NEW.score = OLD.score
     AND NEW.reasons = OLD.reasons
     AND NEW.email_confirmed = OLD.email_confirmed
     AND NEW.auto_approve_enabled = OLD.auto_approve_enabled
     AND NEW.mode = OLD.mode
     AND NEW.created_at = OLD.created_at
     AND NEW.created_by IS NOT DISTINCT FROM OLD.created_by THEN
    RETURN NEW;
  END IF;
  RAISE EXCEPTION 'auto_approval_checks is append-only: % is not allowed', TG_OP
    USING ERRCODE = 'insufficient_privilege';
END;
$$;

DROP TRIGGER IF EXISTS trg_auto_approval_checks_immutable ON public.auto_approval_checks;
CREATE TRIGGER trg_auto_approval_checks_immutable
  BEFORE UPDATE OR DELETE ON public.auto_approval_checks
  FOR EACH ROW EXECUTE FUNCTION public.prevent_auto_approval_check_mutation();

ALTER TABLE public.auto_approval_checks ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS auto_approval_checks_select_admin ON public.auto_approval_checks;
CREATE POLICY auto_approval_checks_select_admin ON public.auto_approval_checks
  FOR SELECT TO authenticated
  USING (public.is_admin());
-- No INSERT / UPDATE / DELETE policy for authenticated: rows are written
-- only by run_auto_approval_check() (SECURITY DEFINER) or the service role.

-- ---------------------------------------------------------------------------
-- 3. run_auto_approval_check — the check itself (2.1 / 2.2)
--
-- Rules (approved): email confirmed AND no fraud signals.
-- Scoring, all from data that exists today:
--   email_unconfirmed      +60  email_confirmed_at IS NULL
--   signup_burst_60m       +30  5+ signups in the last 60 minutes
--   signup_burst_60m_heavy +40  10+ signups in the last 60 minutes
--   same_domain_burst_24h  +20  3+ signups from one email domain in 24h
-- Verdict: score >= 50 -> 'flagged'; otherwise, email confirmed ->
-- 'would_approve', else 'flagged'.
-- GAPS, stated honestly: no signup IP or user agent is captured, so
-- per-IP velocity and the bot-UA exclusion cannot run here; the
-- Phase 3.1 anti-fraud score is not live, so it is not in this score.
-- REVIEW MODE: this function NEVER updates profiles.status and
-- contains no approve path. The mode='live' switch-on is a later job.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.run_auto_approval_check(p_profile_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_profile   public.profiles%ROWTYPE;
  v_confirmed boolean;
  v_settings  public.auto_approval_settings%ROWTYPE;
  v_score     integer := 0;
  v_reasons   jsonb := '[]'::jsonb;
  v_verdict   text;
  v_burst60   integer;
  v_domain24  integer;
  v_domain    text;
  v_check_id  uuid;
  v_action    text;
BEGIN
  -- Only admins (or backend callers with no JWT) may run the check,
  -- same gate as log_audit: browser code for a non-admin is rejected.
  IF auth.uid() IS NOT NULL AND NOT public.is_admin() THEN
    RAISE EXCEPTION 'run_auto_approval_check: only admins may run the check'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  SELECT * INTO v_profile FROM public.profiles WHERE id = p_profile_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'run_auto_approval_check: no profile %', p_profile_id
      USING ERRCODE = 'no_data_found';
  END IF;

  SELECT (email_confirmed_at IS NOT NULL) INTO v_confirmed
    FROM auth.users WHERE id = p_profile_id;

  SELECT * INTO v_settings FROM public.auto_approval_settings WHERE id = 1;
  IF NOT FOUND THEN
    v_settings.auto_approve_enabled := false;
    v_settings.mode := 'review';
  END IF;

  -- Gate 1: email confirmation (approved rule 1).
  IF NOT COALESCE(v_confirmed, false) THEN
    v_score := v_score + 60;
    v_reasons := v_reasons || jsonb_build_object(
      'code', 'email_unconfirmed',
      'detail', 'Email address is not confirmed yet.',
      'points', 60);
  END IF;

  -- Gate 2: velocity — global signup burst in the last 60 minutes.
  -- (Per-IP velocity is not possible: no signup IP is captured today.)
  SELECT count(*) INTO v_burst60
    FROM public.profiles
    WHERE created_at >= now() - interval '60 minutes';
  IF v_burst60 >= 10 THEN
    v_score := v_score + 40;
    v_reasons := v_reasons || jsonb_build_object(
      'code', 'signup_burst_60m',
      'detail', format('%s signups in the last 60 minutes.', v_burst60),
      'points', 40);
  ELSIF v_burst60 >= 5 THEN
    v_score := v_score + 30;
    v_reasons := v_reasons || jsonb_build_object(
      'code', 'signup_burst_60m',
      'detail', format('%s signups in the last 60 minutes.', v_burst60),
      'points', 30);
  END IF;

  -- Gate 3: same email-domain burst in the last 24 hours.
  v_domain := split_part(v_profile.email, '@', 2);
  IF v_domain <> '' THEN
    SELECT count(*) INTO v_domain24
      FROM public.profiles
      WHERE created_at >= now() - interval '24 hours'
        AND lower(split_part(email, '@', 2)) = lower(v_domain);
    IF v_domain24 >= 3 THEN
      v_score := v_score + 20;
      v_reasons := v_reasons || jsonb_build_object(
        'code', 'same_domain_burst_24h',
        'detail', format('%s signups from %s in the last 24 hours.', v_domain24, v_domain),
        'points', 20);
    END IF;
  END IF;

  IF v_score >= 50 THEN
    v_verdict := 'flagged';
  ELSIF COALESCE(v_confirmed, false) THEN
    v_verdict := 'would_approve';
  ELSE
    v_verdict := 'flagged';
  END IF;

  INSERT INTO public.auto_approval_checks
    (profile_id, profile_email, verdict, score, reasons, email_confirmed,
     auto_approve_enabled, mode, created_by)
  VALUES
    (p_profile_id, v_profile.email, v_verdict, LEAST(v_score, 100), v_reasons,
     COALESCE(v_confirmed, false), v_settings.auto_approve_enabled,
     v_settings.mode, auth.uid())
  RETURNING id INTO v_check_id;

  -- Audit: the actor is the automated check (system), not a human.
  -- actor_id NULL + details.actor 'system' records that honestly.
  -- Written directly (see header): log_audit cannot take a NULL /
  -- system actor under migration 021's actor binding.
  v_action := CASE WHEN v_verdict = 'flagged'
    THEN 'auto_approval.flagged' ELSE 'auto_approval.would_approve' END;
  INSERT INTO public.audit_logs (actor_id, action, entity_type, entity_id, details)
  VALUES (
    NULL,
    v_action,
    'profile',
    p_profile_id,
    jsonb_build_object(
      'actor', 'system',
      'mode', v_settings.mode,
      'auto_approve_enabled', v_settings.auto_approve_enabled,
      'verdict', v_verdict,
      'score', LEAST(v_score, 100),
      'reasons', v_reasons,
      'email_confirmed', COALESCE(v_confirmed, false),
      'check_id', v_check_id,
      'note', 'Review mode: no status change. Phase 3.1 anti-fraud scoring not included yet.'
    )
  );

  -- REVIEW MODE: profiles.status is deliberately never touched here.
  RETURN jsonb_build_object(
    'check_id', v_check_id,
    'verdict', v_verdict,
    'score', LEAST(v_score, 100),
    'reasons', v_reasons,
    'email_confirmed', COALESCE(v_confirmed, false),
    'mode', v_settings.mode,
    'auto_approve_enabled', v_settings.auto_approve_enabled
  );
END;
$$;

COMMENT ON FUNCTION public.run_auto_approval_check(uuid) IS
  'New-System Phase 2 (2.1/2.2/2.3): score one signup against the approved rules (email confirmed + no fraud signals) and log the verdict. REVIEW MODE ONLY: never changes profiles.status and contains no approve path. Score excludes Phase 3.1 anti-fraud scoring (not live yet) and has no per-IP / bot-UA signal (no signup IP/UA captured).';
