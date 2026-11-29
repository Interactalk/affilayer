-- ============================================================================
-- AffiLayer — supabase/migrations/038_auto_approve_switch_on.sql
--
-- Auto-approve SWITCH-ON (29 Nov 2026). The step the proposal orders
-- between the fraud gate and new-system Phase 3. The fraud gate
-- (running-plan Phase 3.1, migration 037) is live and verified, so
-- this switch is unblocked. This migration does three things:
--
--   1. LIVE MODE in run_auto_approval_check — the 035 function scored
--      only and never touched profiles.status. From here, when the
--      settings row reads mode='live' AND auto_approve_enabled=true
--      AND the verdict is 'would_approve' (email confirmed, score < 50,
--      no fraud signals), the function approves the signup itself:
--      profiles.status 'pending' -> 'approved', guarded by
--      `AND status = 'pending'` so an already-decided account is
--      never re-decided. Anything else (flagged, switch OFF, mode
--      review) leaves the status exactly as it was. The approval is
--      recorded twice: the check row (verdict 'would_approve', mode
--      'live', auto_approve_enabled true) and an audit_logs row with
--      action 'auto_approval.approved', actor 'system'. A flagged
--      signup still lands in the review queue for a human.
--
--      The approve path runs inside the SECURITY DEFINER function, so
--      it runs as postgres: the profiles_enforce_role_status trigger
--      (005/024) early-returns for current_user = 'postgres' and does
--      not clamp the status back. Verified live with a throwaway
--      account before this migration was called done.
--
--      Fraud honesty, unchanged from 035: the signup score is email
--      confirmation + signup velocity (global burst, same-domain
--      burst). Phase 3.1's scoreConversionFraud scores CONVERSIONS,
--      not signups — there is no per-signup fraud score in the
--      database, and none is invented here. The conversion hold queue
--      (037) guards earnings separately: a held conversion stays
--      pending and invisible to the affiliate until a person decides
--      it. No signup IP or user agent is captured, so per-IP velocity
--      and the bot-UA exclusion still cannot run on signups; that gap
--      is stated in the admin UI, not papered over.
--
--   2. CONFIRMATION TRIGGER — the check now runs AUTOMATICALLY on
--      every newly confirmed signup. A trigger on auth.users fires
--      when email_confirmed_at flips NULL -> set (the exact UPDATE
--      Supabase Auth performs on confirmation) and when a user is
--      created already-confirmed. It calls run_auto_approval_check
--      for that user, but ONLY when a pending profile exists, and it
--      swallows every error: a check failure must never roll back
--      the email confirmation itself. Trigger-on-auth.users has
--      precedent here (005's on_auth_user_created). No cron, no
--      Worker change, no scheduled job is needed for the trigger.
--
--   3. SETTINGS COMMENTS — the 035 comments said mode could become
--      live only in a later job. That job is this one: the comments
--      now describe live behaviour.
--
-- Safety, explicit:
--   * The trigger and the approve path touch ONLY profiles rows that
--     are signups in status 'pending'. Offer applications, deposits,
--     payouts, the ledger, and email sending are never touched here.
--   * The kill switch is unchanged: auto_approve_enabled=false
--     stops every automatic approval even in live mode, and the
--     admin UI toggle flips that same row.
--   * The check rows stay append-only (035's trigger still guards
--     them); the audit rows are written by the same pattern as 035.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1. run_auto_approval_check — live approve path added (035 + live)
--
-- Scoring and verdicts are byte-identical to 035. The ONLY change is
-- the block after the verdict: in live mode with the switch ON, a
-- 'would_approve' verdict on a still-pending profile approves it.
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
  v_auto_approved boolean := false;
  v_status_before text;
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
  v_status_before := v_profile.status;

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

  -- LIVE MODE (038): a passed check on a still-pending signup
  -- approves it. Every other combination leaves the status alone:
  -- flagged, switch OFF, mode review, or an already-decided account.
  -- The status guard (`AND status = 'pending'`) is the re-decision
  -- guard — this UPDATE can only ever move pending -> approved.
  IF v_settings.mode = 'live'
     AND v_settings.auto_approve_enabled
     AND v_verdict = 'would_approve'
     AND v_status_before = 'pending' THEN
    UPDATE public.profiles
      SET status = 'approved'
      WHERE id = p_profile_id AND status = 'pending';
    v_auto_approved := FOUND;
  END IF;

  -- Audit: the actor is the automated check (system), not a human.
  -- actor_id NULL + details.actor 'system' records that honestly.
  -- Written directly (see 035 header): log_audit cannot take a NULL /
  -- system actor under migration 021's actor binding.
  v_action := CASE WHEN v_auto_approved THEN 'auto_approval.approved'
    WHEN v_verdict = 'flagged' THEN 'auto_approval.flagged'
    ELSE 'auto_approval.would_approve' END;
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
      'auto_approved', v_auto_approved,
      'status_before', v_status_before,
      'note', CASE WHEN v_auto_approved
        THEN 'Live mode: approved automatically (email confirmed, no fraud signals).'
        WHEN v_settings.mode = 'live'
        THEN 'Live mode: no approval — flagged, or the switch is OFF.'
        ELSE 'Review mode: no status change. Phase 3.1 anti-fraud scoring not included in the signup score.'
      END
    )
  );

  RETURN jsonb_build_object(
    'check_id', v_check_id,
    'verdict', v_verdict,
    'score', LEAST(v_score, 100),
    'reasons', v_reasons,
    'email_confirmed', COALESCE(v_confirmed, false),
    'mode', v_settings.mode,
    'auto_approve_enabled', v_settings.auto_approve_enabled,
    'auto_approved', v_auto_approved
  );
END;
$$;

COMMENT ON FUNCTION public.run_auto_approval_check(uuid) IS
  'Auto-approve switch-on (038): score one signup against the approved rules (email confirmed + no fraud signals) and log the verdict. LIVE MODE: when settings are mode=live and auto_approve_enabled=true, a would_approve verdict on a still-pending profile approves it (pending -> approved, guarded so an already-decided account is never re-decided); flagged signups, switch OFF, or mode review never change status. Score is email confirmation + signup velocity only — Phase 3.1 conversion fraud scoring does not score signups, and no per-IP / bot-UA signal exists (no signup IP/UA captured).';

-- ---------------------------------------------------------------------------
-- 2. Confirmation trigger — run the check automatically
--
-- Fires on auth.users when email_confirmed_at flips NULL -> set (the
-- UPDATE Supabase Auth performs on confirmation) and when a user is
-- created already-confirmed. Only pending profiles are checked.
-- EVERY error is swallowed: the check must never roll back the
-- confirmation itself. The profile-exists guard also covers trigger
-- ordering (on_auth_user_created from 005 runs first alphabetically,
-- but if the profile is not there yet the check is simply skipped —
-- the admin "Run check" path covers that account).
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.on_email_confirmed_auto_approve()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF TG_OP = 'UPDATE'
     AND (OLD.email_confirmed_at IS NULL AND NEW.email_confirmed_at IS NOT NULL)
     AND EXISTS (SELECT 1 FROM public.profiles WHERE id = NEW.id AND status = 'pending') THEN
    BEGIN
      PERFORM public.run_auto_approval_check(NEW.id);
    EXCEPTION WHEN OTHERS THEN
      -- Never fail the confirmation because the check failed.
      NULL;
    END;
  ELSIF TG_OP = 'INSERT'
     AND NEW.email_confirmed_at IS NOT NULL
     AND EXISTS (SELECT 1 FROM public.profiles WHERE id = NEW.id AND status = 'pending') THEN
    BEGIN
      PERFORM public.run_auto_approval_check(NEW.id);
    EXCEPTION WHEN OTHERS THEN
      NULL;
    END;
  END IF;
  RETURN NEW;
END;
$$;

COMMENT ON FUNCTION public.on_email_confirmed_auto_approve() IS
  'Auto-approve switch-on (038): trigger function — runs run_auto_approval_check() when a signup''s email becomes confirmed (or a user is created already-confirmed). Errors are swallowed so a check failure can never roll back the confirmation. Only pending profiles are checked.';

DROP TRIGGER IF EXISTS on_email_confirmed_auto_approve ON auth.users;
CREATE TRIGGER on_email_confirmed_auto_approve
  AFTER UPDATE OF email_confirmed_at ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.on_email_confirmed_auto_approve();

DROP TRIGGER IF EXISTS on_user_created_confirmed_auto_approve ON auth.users;
CREATE TRIGGER on_user_created_confirmed_auto_approve
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.on_email_confirmed_auto_approve();

-- ---------------------------------------------------------------------------
-- 3. Settings comments — live is no longer a future job
-- ---------------------------------------------------------------------------
COMMENT ON TABLE public.auto_approval_settings IS
  'Auto-approve kill switch (035, switched ON by 038). One row (id=1). auto_approve_enabled=false (OFF, manual approvals). mode=live since 038: with the switch ON, a confirmed signup with no fraud signals is approved automatically; flagged signups still go to a human. mode=review returns to score-only behaviour.';
COMMENT ON COLUMN public.auto_approval_settings.auto_approve_enabled IS
  'Kill switch. OFF = every approval is manual. ON + mode=live = clean confirmed signups approve automatically. ON + mode=review still approves nothing.';
COMMENT ON COLUMN public.auto_approval_settings.mode IS
  'review = check runs and scores, humans approve. live = auto-approve armed (038, after Phase 3.1 fraud scoring went live).';

COMMENT ON TABLE public.auto_approval_checks IS
  'Auto-approval check log (035), append-only. verdict would_approve means the rules passed — in live mode (038) that verdict on a pending signup approves it; in review mode the account stayed pending until a human approved it. reasons is a JSON array of {code, detail, points}. Score is email confirmation + signup velocity only; it does NOT include Phase 3.1 conversion fraud scoring (that scores conversions, not signups).';
