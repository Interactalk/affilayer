-- ============================================================================
-- AffiLayer — supabase/migrations/042_ops_safety_measurement.sql
--
-- New-System Phase 6 — Ops, safety + measurement (29 Nov 2026).
-- The LAST phase of the run. Four items, all on top of what exists:
--
--   6.1 Admin alerts — no new storage needed for three of the four
--       categories (failed link deliveries, flagged signups, held
--       conversions are all live queries over existing tables). The
--       fourth — email-engine failures — had nowhere to live: the
--       bridge only prints failures to stdout and its watermark file
--       records successes only, so a failed send was invisible to
--       the admin. This migration adds email_engine_failures, which
--       the bridge writes on any non-202 Resend fire.
--
--   6.2 Weekly funnel report — weekly_reports stores the generated
--       report (markdown + summary) so the admin page can show the
--       latest one. Written by the report script only; no cron is
--       created here.
--
--   6.3 Fraud review loop — decide_held_conversion gains an
--       optional reason (p_reason, 4th param, default NULL) and
--       records every decision in fraud_review_decisions (decision
--       + reason + score + rules that fired + who + when) plus an
--       audit row, so the loop is traceable. The scoring rules
--       themselves (migration 037, threshold 50) are UNTOUCHED.
--       NOTE the DROP first: CREATE OR REPLACE with a new signature
--       would leave the old 3-arg overload live beside it (037
--       documents this). The client calls with 3 named params, which
--       resolve to the 4-arg version with the default.
--
--   6.4 Kill switches — ops_switches holds the three NEW switches:
--       email_engine, referral_programme, smartlink_auto_assign.
--       All default ON (true). The auto-approve switch is NOT
--       duplicated here — it stays in auto_approval_settings
--       (035/038) and the Switches page surfaces it from there.
--       Every switch change writes an audit row, via trigger
--       (both tables): a plain trigger function could not insert
--       into audit_logs past its RLS, so the trigger function is
--       SECURITY DEFINER.
--
--       What each switch gates (verified against the code path,
--       not just the UI):
--       * email_engine — the bridge reads it before firing
--         anything; OFF means it fires nothing and says so.
--       * referral_programme — the affiliate Referrals page reads
--         it; OFF hides the link and the count and says paused.
--       * smartlink_auto_assign — ensure_link_delivery (039)
--         returns 'paused' and writes NOTHING while OFF, so an
--         approval creates no delivery row and the dashboard keeps
--         showing the honest preparing state. Flipping it back ON
--         does not backfill by itself — the admin Link setup Retry
--         (already built) re-runs the delivery per account.
--       * auto_approve — run_auto_approval_check (038) approves
--         only when mode='live' AND auto_approve_enabled AND the
--         check passed AND the account is still pending.
--
-- Safety, explicit:
--   * No offer application, deposit, payout, ledger row, or
--     historical row is touched. No email is sent here. The
--     referral rate stays NULL (untouched). The auto-approve
--     switch VALUE is untouched (still ON, mode live).
--   * ensure_link_delivery's pause path writes nothing — a
--     paused delivery is neither 'ready' nor 'failed', so it
--     never shows up as a false failure in the alerts.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1. ops_switches — the three new kill switches (6.4)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.ops_switches (
  key text PRIMARY KEY CHECK (key IN ('email_engine', 'referral_programme', 'smartlink_auto_assign')),
  enabled boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid REFERENCES public.profiles (id) ON DELETE SET NULL
);

ALTER TABLE public.ops_switches ENABLE ROW LEVEL SECURITY;

-- Any signed-in user may READ the flags (the affiliate Referrals page
-- needs referral_programme; the flags themselves are not sensitive).
DROP POLICY IF EXISTS ops_switches_select ON public.ops_switches;
CREATE POLICY ops_switches_select ON public.ops_switches
  FOR SELECT TO authenticated
  USING (true);

DROP POLICY IF EXISTS ops_switches_update_admin ON public.ops_switches;
CREATE POLICY ops_switches_update_admin ON public.ops_switches
  FOR UPDATE TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

INSERT INTO public.ops_switches (key, enabled)
VALUES
  ('email_engine', true),
  ('referral_programme', true),
  ('smartlink_auto_assign', true)
ON CONFLICT (key) DO NOTHING;

COMMENT ON TABLE public.ops_switches IS
  'New-System Phase 6 (6.4): kill switches for the email engine, the referral programme, and smartlink auto-assign. All default ON. The auto-approve switch lives in auto_approval_settings (035/038), not here. Every change writes an audit row via trigger.';

-- ---------------------------------------------------------------------------
-- 2. Audit trigger — every switch change writes an audit row (6.4)
-- ---------------------------------------------------------------------------
-- Two functions, one per table: a single function cannot reference
-- NEW.mode, because the ops_switches row type has no mode column and
-- the reference fails on that trigger even inside a branch.
CREATE OR REPLACE FUNCTION public.log_ops_switch_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  INSERT INTO public.audit_logs (actor_id, action, entity_type, entity_id, details)
  VALUES (
    NEW.updated_by,
    'ops_switch.changed',
    'ops_switch',
    NULL,
    jsonb_build_object(
      'actor', 'admin',
      'key', NEW.key,
      'enabled_before', OLD.enabled,
      'enabled_after', NEW.enabled,
      'note', 'Phase 6 kill switch changed from the admin Switches page.'
    )
  );
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.log_auto_approve_switch_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  INSERT INTO public.audit_logs (actor_id, action, entity_type, entity_id, details)
  VALUES (
    NEW.updated_by,
    'ops_switch.changed',
    'ops_switch',
    NULL,
    jsonb_build_object(
      'actor', 'admin',
      'key', 'auto_approve',
      'enabled_before', OLD.auto_approve_enabled,
      'enabled_after', NEW.auto_approve_enabled,
      'mode_after', NEW.mode,
      'note', 'Phase 6 kill switch changed from the admin Switches page.'
    )
  );
  RETURN NEW;
END;
$$;

COMMENT ON FUNCTION public.log_ops_switch_change() IS
  'Phase 6 (6.4): audit trigger — any flip of an ops_switches row writes an ops_switch.changed audit row with the before/after values. SECURITY DEFINER so the insert passes the audit_logs RLS that denies INSERT to authenticated.';
COMMENT ON FUNCTION public.log_auto_approve_switch_change() IS
  'Phase 6 (6.4): audit trigger — any flip of the auto_approval_settings row writes an ops_switch.changed audit row (key auto_approve) with the before/after values and the mode. SECURITY DEFINER, same reason as log_ops_switch_change.';

DROP TRIGGER IF EXISTS trg_ops_switches_audit ON public.ops_switches;
CREATE TRIGGER trg_ops_switches_audit
  AFTER UPDATE OF enabled ON public.ops_switches
  FOR EACH ROW
  WHEN (OLD.enabled IS DISTINCT FROM NEW.enabled)
  EXECUTE FUNCTION public.log_ops_switch_change();

DROP TRIGGER IF EXISTS trg_auto_approval_settings_audit ON public.auto_approval_settings;
CREATE TRIGGER trg_auto_approval_settings_audit
  AFTER UPDATE OF auto_approve_enabled ON public.auto_approval_settings
  FOR EACH ROW
  WHEN (OLD.auto_approve_enabled IS DISTINCT FROM NEW.auto_approve_enabled)
  EXECUTE FUNCTION public.log_auto_approve_switch_change();

-- ---------------------------------------------------------------------------
-- 3. fraud_review_decisions — the traceable review loop (6.3)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.fraud_review_decisions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversion_id uuid NOT NULL REFERENCES public.conversions (id) ON DELETE CASCADE,
  decision text NOT NULL CHECK (decision IN ('approved', 'rejected')),
  reason text NOT NULL DEFAULT '',
  fraud_score integer NOT NULL DEFAULT 0 CHECK (fraud_score BETWEEN 0 AND 100),
  fraud_reasons jsonb NOT NULL DEFAULT '[]'::jsonb,
  decided_by uuid REFERENCES public.profiles (id) ON DELETE SET NULL,
  decided_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.fraud_review_decisions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS fraud_review_decisions_select_admin ON public.fraud_review_decisions;
CREATE POLICY fraud_review_decisions_select_admin ON public.fraud_review_decisions
  FOR SELECT TO authenticated
  USING (public.is_admin());

CREATE INDEX IF NOT EXISTS idx_fraud_review_decisions_decided
  ON public.fraud_review_decisions (decided_at DESC);

CREATE INDEX IF NOT EXISTS idx_fraud_review_decisions_conversion
  ON public.fraud_review_decisions (conversion_id, decided_at DESC);

COMMENT ON TABLE public.fraud_review_decisions IS
  'New-System Phase 6 (6.3): one row per held-conversion decision — decision + short reason + the score and rules that fired + who decided + when. Append-only (trigger below). The scoring rules themselves (037) are untouched; this is only the review loop around them.';

-- Append-only: a decision record is history, never edited.
CREATE OR REPLACE FUNCTION public.prevent_fraud_review_decision_mutation()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'fraud_review_decisions is append-only: % is not allowed', TG_OP
    USING ERRCODE = 'insufficient_privilege';
END;
$$;

DROP TRIGGER IF EXISTS trg_fraud_review_decisions_immutable ON public.fraud_review_decisions;
CREATE TRIGGER trg_fraud_review_decisions_immutable
  BEFORE UPDATE OR DELETE ON public.fraud_review_decisions
  FOR EACH ROW
  EXECUTE FUNCTION public.prevent_fraud_review_decision_mutation();

-- ---------------------------------------------------------------------------
-- 4. decide_held_conversion — record the reason (6.3)
-- ---------------------------------------------------------------------------
-- DROP first: a new signature via CREATE OR REPLACE would leave the
-- old 3-arg overload live beside it (see 037).
DROP FUNCTION IF EXISTS public.decide_held_conversion(uuid, text, uuid);

CREATE OR REPLACE FUNCTION public.decide_held_conversion(
  p_conversion_id uuid,
  p_decision text,
  p_actor uuid,
  p_reason text DEFAULT NULL
)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_held    boolean;
  v_status  text;
  v_score   integer;
  v_reasons jsonb;
  v_result  text;
BEGIN
  IF auth.uid() IS NOT NULL AND NOT public.is_admin() THEN
    RAISE EXCEPTION 'decide_held_conversion: only admins may decide held conversions'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  IF p_decision NOT IN ('approved', 'rejected') THEN
    RAISE EXCEPTION 'decide_held_conversion: decision must be approved or rejected, got %', p_decision
      USING ERRCODE = 'check_violation';
  END IF;

  SELECT held, status, fraud_score, fraud_reasons
    INTO v_held, v_status, v_score, v_reasons
    FROM public.conversions
   WHERE id = p_conversion_id
     FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'conversion not found: %', p_conversion_id
      USING ERRCODE = 'no_data_found';
  END IF;
  IF NOT COALESCE(v_held, false) THEN
    RAISE EXCEPTION 'conversion % is not held', p_conversion_id
      USING ERRCODE = 'check_violation';
  END IF;
  IF v_status <> 'pending' THEN
    RAISE EXCEPTION 'conversion % cannot be decided from status % (only pending can be decided)', p_conversion_id, v_status
      USING ERRCODE = 'check_violation';
  END IF;

  UPDATE public.conversions
     SET held = false,
         decided_by = p_actor,
         decided_at = now()
   WHERE id = p_conversion_id;

  IF p_decision = 'approved' THEN
    PERFORM public.approve_conversion(p_conversion_id, p_actor);
    v_result := 'approved';
  ELSE
    PERFORM public.reject_conversion(p_conversion_id, p_actor);
    v_result := 'rejected';
  END IF;

  -- The review-loop trace: decision + reason + the signals the
  -- admin saw + who + when. approve/reject_conversion write their
  -- own audit rows; this row is the loop's own record, and the
  -- audit row below makes it visible in the admin audit trail too.
  INSERT INTO public.fraud_review_decisions
    (conversion_id, decision, reason, fraud_score, fraud_reasons, decided_by)
  VALUES
    (p_conversion_id, v_result, COALESCE(NULLIF(TRIM(p_reason), ''), '(no reason given)'),
     COALESCE(v_score, 0), COALESCE(v_reasons, '[]'::jsonb), p_actor);

  INSERT INTO public.audit_logs (actor_id, action, entity_type, entity_id, details)
  VALUES (
    p_actor,
    'fraud_review.decided',
    'conversion',
    p_conversion_id,
    jsonb_build_object(
      'actor', 'admin',
      'decision', v_result,
      'reason', COALESCE(NULLIF(TRIM(p_reason), ''), '(no reason given)'),
      'fraud_score', COALESCE(v_score, 0),
      'fraud_reasons', COALESCE(v_reasons, '[]'::jsonb),
      'note', 'Phase 6 fraud review loop: held conversion decided with a recorded reason.'
    )
  );

  RETURN v_result;
END;
$$;

COMMENT ON FUNCTION public.decide_held_conversion(uuid, text, uuid, text) IS
  'Phase 6 (6.3): admin approves or declines one held conversion, with a short reason. Clears the hold, then delegates to approve_conversion / reject_conversion (same ledger transition + audit as a normal decision), then records the decision + reason + score + rules in fraud_review_decisions and an audit row. Only held + pending rows can be decided. Scoring rules (037) untouched.';

-- ---------------------------------------------------------------------------
-- 5. email_engine_failures — failed sends become admin-visible (6.1)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.email_engine_failures (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event text NOT NULL,
  email text NOT NULL,
  profile_id uuid REFERENCES public.profiles (id) ON DELETE SET NULL,
  status_code integer,
  error_body text,
  attempted_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.email_engine_failures ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS email_engine_failures_select_admin ON public.email_engine_failures;
CREATE POLICY email_engine_failures_select_admin ON public.email_engine_failures
  FOR SELECT TO authenticated
  USING (public.is_admin());

CREATE INDEX IF NOT EXISTS idx_email_engine_failures_attempted
  ON public.email_engine_failures (attempted_at DESC);

COMMENT ON TABLE public.email_engine_failures IS
  'New-System Phase 6 (6.1): one row per email event the bridge tried to fire and Resend did not accept (non-202). The bridge writes it; the admin alerts page reads it. A failed event is NOT marked in the bridge watermark, so the next bridge run retries it automatically.';

-- ---------------------------------------------------------------------------
-- 6. weekly_reports — the generated weekly report, stored (6.2)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.weekly_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  week_start date NOT NULL,
  week_end date NOT NULL,
  generated_at timestamptz NOT NULL DEFAULT now(),
  report_md text NOT NULL,
  summary jsonb NOT NULL DEFAULT '{}'::jsonb,
  UNIQUE (week_start)
);

ALTER TABLE public.weekly_reports ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS weekly_reports_select_admin ON public.weekly_reports;
CREATE POLICY weekly_reports_select_admin ON public.weekly_reports
  FOR SELECT TO authenticated
  USING (public.is_admin());

CREATE INDEX IF NOT EXISTS idx_weekly_reports_generated
  ON public.weekly_reports (generated_at DESC);

COMMENT ON TABLE public.weekly_reports IS
  'New-System Phase 6 (6.2): the weekly 200-funnel + email-engine report, generated by weekly-funnel-report.py (one row per week, upserted on re-run). The admin Weekly report page shows the latest row. No cron is created by this migration.';

-- ---------------------------------------------------------------------------
-- 7. Smartlink auto-assign gate in ensure_link_delivery (6.4)
-- ---------------------------------------------------------------------------
-- Same signature as 039, so CREATE OR REPLACE swaps it in place.
-- The ONLY change: when the smartlink_auto_assign switch is OFF,
-- the function returns 'paused' and writes NOTHING — no ready row,
-- no failed row. A paused delivery is neither ready nor failed, so
-- it never shows up as a false failure in the admin alerts, and
-- the affiliate dashboard keeps showing the honest preparing
-- state. A missing switch row is treated as ON (the pre-migration
-- state); the migration seeds all three rows above.
CREATE OR REPLACE FUNCTION public.ensure_link_delivery(
  p_profile_id uuid,
  p_source text DEFAULT 'approval_trigger',
  p_approved_at timestamptz DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_status       text;
  v_code         text;
  v_offer_id     uuid;
  v_approved_at  timestamptz;
  v_existing     public.link_deliveries%ROWTYPE;
  v_reason       text;
  v_link         text;
  v_sla          integer;
  v_assign_on    boolean;
BEGIN
  -- Phase 6 (6.4) kill switch: when smartlink auto-assign is OFF,
  -- approvals create no delivery row at all. Checked first, before
  -- any read or write below.
  SELECT COALESCE(enabled, true) INTO v_assign_on
    FROM public.ops_switches WHERE key = 'smartlink_auto_assign';
  IF NOT COALESCE(v_assign_on, true) THEN
    RETURN jsonb_build_object('status', 'paused',
      'reason', 'Smartlink auto-assign is switched off — no link delivery was created.');
  END IF;

  SELECT status INTO v_status FROM public.profiles WHERE id = p_profile_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'ensure_link_delivery: no profile %', p_profile_id
      USING ERRCODE = 'no_data_found';
  END IF;
  IF v_status <> 'approved' THEN
    RETURN jsonb_build_object('status', 'not_approved', 'profile_status', v_status);
  END IF;

  SELECT * INTO v_existing FROM public.link_deliveries WHERE profile_id = p_profile_id;

  -- The affiliate code, assigned at signup (migration 009). A missing
  -- code is the known failure case: the link cannot be built.
  SELECT affiliate_code INTO v_code
    FROM public.affiliate_profiles WHERE profile_id = p_profile_id;
  -- The first link is the Dating Smartlink offer (the name the app
  -- already matches on). It must be open right now.
  SELECT id INTO v_offer_id
    FROM public.offers
   WHERE name = 'Dating Smartlink' AND status = 'active'
   ORDER BY created_at DESC LIMIT 1;

  -- Approval time: passed in, the existing row, the latest approval
  -- audit row, or now() — in that order. The trigger path passes
  -- nothing, so the audit lookup runs before the approval audit row
  -- exists (decideProfile logs after the UPDATE; the auto-approve
  -- function logs after its UPDATE), and now() is the true time.
  v_approved_at := COALESCE(
    p_approved_at,
    v_existing.approved_at,
    (SELECT created_at FROM public.audit_logs
      WHERE entity_id = p_profile_id
        AND action IN ('kyc.approved', 'auto_approval.approved')
      ORDER BY created_at DESC LIMIT 1),
    now()
  );

  IF v_code IS NULL OR v_code = '' THEN
    v_reason := 'No affiliate code on file — the code is normally assigned at signup. An admin needs to assign one, then the link is set up automatically.';
  ELSIF v_offer_id IS NULL THEN
    v_reason := 'The Dating Smartlink offer is not open right now, so the first link cannot be made yet.';
  END IF;

  IF v_reason IS NOT NULL THEN
    INSERT INTO public.link_deliveries
      (profile_id, affiliate_code, smartlink_offer_id, link_url, status,
       approved_at, ready_at, sla_seconds, failure_reason, source)
    VALUES
      (p_profile_id, NULLIF(v_code, ''), v_offer_id, NULL, 'failed',
       v_approved_at, NULL, NULL, v_reason, p_source)
    ON CONFLICT (profile_id) DO UPDATE SET
      affiliate_code = EXCLUDED.affiliate_code,
      smartlink_offer_id = EXCLUDED.smartlink_offer_id,
      link_url = NULL,
      status = 'failed',
      approved_at = EXCLUDED.approved_at,
      ready_at = NULL,
      sla_seconds = NULL,
      failure_reason = EXCLUDED.failure_reason,
      source = EXCLUDED.source;
    -- Admin-visible failure record (same direct-write pattern as 038:
    -- log_audit cannot take a NULL / system actor).
    INSERT INTO public.audit_logs (actor_id, action, entity_type, entity_id, details)
    VALUES (
      NULL,
      'link_delivery.failed',
      'profile',
      p_profile_id,
      jsonb_build_object(
        'actor', 'system',
        'reason', v_reason,
        'source', p_source,
        'note', 'Phase 3 link delivery failed. The affiliate sees an honest setting-up message, not a link.'
      )
    );
    RETURN jsonb_build_object('status', 'failed', 'reason', v_reason);
  END IF;

  -- Ready: the link is the tracking URL for this code + offer.
  v_link := 'https://go.affilayer.com/c/' || v_code || '/' || v_offer_id::text;
  -- A ready row keeps its first delivery time; only a failed row (or
  -- a first run) records a new one. sla is measured on the trigger
  -- path only — backfill and retry rows carry NULL.
  IF v_existing.status = 'ready' THEN
    v_approved_at := v_existing.approved_at;
    v_sla := v_existing.sla_seconds;
  ELSIF p_source = 'approval_trigger' THEN
    v_sla := GREATEST(0, FLOOR(EXTRACT(EPOCH FROM (now() - v_approved_at)))::integer);
  ELSE
    v_sla := NULL;
  END IF;
  INSERT INTO public.link_deliveries
    (profile_id, affiliate_code, smartlink_offer_id, link_url, status,
     approved_at, ready_at, sla_seconds, failure_reason, source)
  VALUES
    (p_profile_id, v_code, v_offer_id, v_link, 'ready',
     v_approved_at, now(), v_sla, NULL, p_source)
  ON CONFLICT (profile_id) DO UPDATE SET
    affiliate_code = EXCLUDED.affiliate_code,
    smartlink_offer_id = EXCLUDED.smartlink_offer_id,
    link_url = EXCLUDED.link_url,
    status = 'ready',
    approved_at = EXCLUDED.approved_at,
    ready_at = now(),
    sla_seconds = EXCLUDED.sla_seconds,
    failure_reason = NULL,
    source = EXCLUDED.source;
  RETURN jsonb_build_object('status', 'ready', 'link_url', v_link, 'sla_seconds', v_sla);
END;
$$;

COMMENT ON FUNCTION public.ensure_link_delivery(uuid, text, timestamptz) IS
  'Phase 3 (039) + Phase 6 (6.4): assign the first link (Dating Smartlink) to an approved affiliate, or record why it failed. Phase 6 adds the smartlink_auto_assign kill switch: when OFF the function returns paused and writes nothing — no ready row, no failed row — so approvals create no delivery and the dashboard keeps showing the preparing state.';
