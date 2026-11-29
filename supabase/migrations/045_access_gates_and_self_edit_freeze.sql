-- ============================================================================
-- AffiLayer — supabase/migrations/045_access_gates_and_self_edit_freeze.sql
--
-- Audit 29 Nov 2026 (Asia/Dhaka). NEW migration — nothing applied before is
-- edited. Apply after 044. Every section is independent and re-runnable.
--
--  §1  H5  Admin-gate regression in decide_held_conversion,
--          run_auto_approval_check, retry_link_delivery: the
--          `auth.uid() IS NOT NULL AND NOT is_admin()` pattern that 011
--          fixed elsewhere let anon-key callers (no JWT) through. Live
--          probes on 29 Nov confirmed all three passed the gate.
--  §2      Internal helpers that were EXECUTE-able by anon/authenticated
--          through PostgREST (default privileges): ensure_link_delivery,
--          telegram_mint_code. Stats RPCs offer_click_counts /
--          offer_human_stats no longer answer anon (M4).
--  §3  H4  Approval mode back to MANUAL review (auto_approval_settings),
--          matching the public copy "applications are reviewed by our
--          team". The scoring check still runs on email confirmation.
--  §4  H3  "On request" offers enforced at click recording
--          (tracking_record_click) + affiliates can no longer self-approve
--          an application by inserting status='approved'. Kill switch:
--          ops_switches 'offer_approval_gate'.
--  §5  M9  Server-side minimum payout ($50, payout_policy) + a request
--          can never exceed the approved, unrequested balance.
--  §6  M1  Users can no longer edit their own email, affiliate code,
--          referrer or Telegram link through the REST API.
--  §7  M8  Advertiser sign-ups are recorded as requests (requested_role)
--          instead of silently vanishing, and terms consent is stored.
--          The advertiser ROLE is still granted by an admin only.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- §1  Admin gates (H5)
-- ---------------------------------------------------------------------------

-- 1a. decide_held_conversion — full body of 042 with the fixed gate.
CREATE OR REPLACE FUNCTION public.decide_held_conversion(p_conversion_id uuid, p_decision text, p_actor uuid, p_reason text DEFAULT NULL::text)
 RETURNS text
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $fn$
DECLARE
  v_held    boolean;
  v_status  text;
  v_score   integer;
  v_reasons jsonb;
  v_result  text;
BEGIN
  -- 045: same fix as 011 — a call with no JWT (anon key only) used to
  -- pass this gate because auth.uid() IS NULL.
  IF auth.uid() IS NULL OR NOT public.is_admin() THEN
    RAISE EXCEPTION 'decide_held_conversion: only admins may decide held conversions'
      USING ERRCODE = 'insufficient_privilege';
  END IF;
  -- 045: the recorded actor is always the signed-in admin (018 pattern),
  -- never a caller-supplied id.
  p_actor := auth.uid();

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
$fn$;

REVOKE EXECUTE ON FUNCTION public.decide_held_conversion(uuid, text, uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.decide_held_conversion(uuid, text, uuid, text) TO authenticated;

-- 1b. retry_link_delivery — admin-only, no-JWT callers rejected.
CREATE OR REPLACE FUNCTION public.retry_link_delivery(p_profile_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_admin() THEN
    RAISE EXCEPTION 'retry_link_delivery: only admins may retry a link delivery'
      USING ERRCODE = 'insufficient_privilege';
  END IF;
  RETURN public.ensure_link_delivery(p_profile_id, 'retry', NULL);
END;
$$;
REVOKE EXECUTE ON FUNCTION public.retry_link_delivery(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.retry_link_delivery(uuid) TO authenticated;

-- 1c. run_auto_approval_check — the email-confirmation trigger legitimately
--     runs it with no JWT, so the body moves to an INTERNAL function that
--     no API role can execute, and the public RPC becomes a strict
--     admin-only wrapper. (The internal function keeps 038's body
--     unchanged; its old gate is now unreachable from the API.)
DO $$
BEGIN
  IF to_regprocedure('public.run_auto_approval_check_internal(uuid)') IS NULL THEN
    ALTER FUNCTION public.run_auto_approval_check(uuid) RENAME TO run_auto_approval_check_internal;
  END IF;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.run_auto_approval_check_internal(uuid) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.run_auto_approval_check(p_profile_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_admin() THEN
    RAISE EXCEPTION 'run_auto_approval_check: only admins may run the check'
      USING ERRCODE = 'insufficient_privilege';
  END IF;
  RETURN public.run_auto_approval_check_internal(p_profile_id);
END;
$$;
REVOKE EXECUTE ON FUNCTION public.run_auto_approval_check(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.run_auto_approval_check(uuid) TO authenticated;
COMMENT ON FUNCTION public.run_auto_approval_check(uuid) IS
  '045: admin-only wrapper (auth.uid() IS NULL OR NOT is_admin() -> 42501) around run_auto_approval_check_internal, which only the email-confirmation trigger calls.';

-- The trigger calls the internal function directly (no JWT there), and
-- never auto-checks an advertiser request (§7).
CREATE OR REPLACE FUNCTION public.on_email_confirmed_auto_approve()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF ((TG_OP = 'UPDATE' AND OLD.email_confirmed_at IS NULL AND NEW.email_confirmed_at IS NOT NULL)
      OR (TG_OP = 'INSERT' AND NEW.email_confirmed_at IS NOT NULL))
     AND EXISTS (SELECT 1 FROM public.profiles
                  WHERE id = NEW.id AND status = 'pending'
                    AND COALESCE(requested_role, 'affiliate') = 'affiliate') THEN
    BEGIN
      PERFORM public.run_auto_approval_check_internal(NEW.id);
    EXCEPTION WHEN OTHERS THEN
      -- Never fail the confirmation because the check failed.
      NULL;
    END;
  END IF;
  RETURN NEW;
END;
$$;

-- ---------------------------------------------------------------------------
-- §2  Internal helpers off the public API
-- ---------------------------------------------------------------------------
-- Every caller of these is itself SECURITY DEFINER (runs as the owner),
-- so revoking the API roles changes nothing for legitimate paths.
REVOKE EXECUTE ON FUNCTION public.ensure_link_delivery(uuid, text, timestamptz) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.telegram_mint_code() FROM PUBLIC, anon, authenticated;
-- conversion_is_held is used by a commission_ledger RLS policy (keep
-- authenticated); anon never needs it.
REVOKE EXECUTE ON FUNCTION public.conversion_is_held(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.conversion_is_held(uuid) TO authenticated;
-- M4: network-wide offer stats for signed-in users only.
REVOKE EXECUTE ON FUNCTION public.offer_click_counts() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.offer_click_counts() TO authenticated;
REVOKE EXECUTE ON FUNCTION public.offer_human_stats() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.offer_human_stats() TO authenticated;

-- ---------------------------------------------------------------------------
-- §3  Approval mode: manual review (H4)
-- ---------------------------------------------------------------------------
-- 038 armed auto-approval (enabled + mode 'live'): a confirmed email was
-- enough to become an approved, earning affiliate. Back to manual: the
-- check still scores every confirmed signup (admin sees the verdict),
-- an admin approves. Turning auto-approval back on is a deliberate admin
-- action (UPDATE auto_approval_settings SET auto_approve_enabled = true,
-- mode = 'live' WHERE id = 1) — keep the public copy in step if you do.
ALTER TABLE public.auto_approval_settings ALTER COLUMN auto_approve_enabled SET DEFAULT false;
ALTER TABLE public.auto_approval_settings ALTER COLUMN mode SET DEFAULT 'review';
INSERT INTO public.auto_approval_settings (id, auto_approve_enabled, mode)
VALUES (1, false, 'review')
ON CONFLICT (id) DO UPDATE
  SET auto_approve_enabled = false, mode = 'review', updated_at = now();

-- ---------------------------------------------------------------------------
-- §4  "On request" offers enforced (H3)
-- ---------------------------------------------------------------------------
-- 4a. Kill switch, default ON. Admins can turn it off from the Switches
--     page / SQL if live traffic needs an emergency bypass.
ALTER TABLE public.ops_switches DROP CONSTRAINT IF EXISTS ops_switches_key_check;
ALTER TABLE public.ops_switches ADD CONSTRAINT ops_switches_key_check
  CHECK (key IN ('email_engine', 'referral_programme', 'smartlink_auto_assign', 'offer_approval_gate'));
INSERT INTO public.ops_switches (key, enabled) VALUES ('offer_approval_gate', true)
ON CONFLICT (key) DO NOTHING;

CREATE OR REPLACE FUNCTION public.offer_approval_gate_enabled()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT COALESCE((SELECT enabled FROM public.ops_switches WHERE key = 'offer_approval_gate'), true);
$$;
REVOKE EXECUTE ON FUNCTION public.offer_approval_gate_enabled() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.offer_approval_gate_enabled() TO authenticated;

-- 4b. One definition of "may promote this offer".
CREATE OR REPLACE FUNCTION public.affiliate_can_promote_offer(p_affiliate_id uuid, p_offer_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT
    -- open offer
    EXISTS (SELECT 1 FROM public.offers o WHERE o.id = p_offer_id AND NOT o.approval_required)
    -- approved application
    OR EXISTS (SELECT 1 FROM public.offer_applications a
                WHERE a.offer_id = p_offer_id AND a.affiliate_id = p_affiliate_id
                  AND a.status = 'approved')
    -- explicit grant by the offer's org / an admin
    OR EXISTS (SELECT 1 FROM public.affiliate_offer_access g
                WHERE g.offer_id = p_offer_id AND g.affiliate_id = p_affiliate_id
                  AND g.granted)
    -- network smartlinks (the registry, and the link the network itself
    -- delivered on approval, 039) are open to every approved affiliate
    OR EXISTS (SELECT 1 FROM public.smartlinks s WHERE s.offer_id = p_offer_id)
    OR EXISTS (SELECT 1 FROM public.link_deliveries d
                WHERE d.profile_id = p_affiliate_id AND d.smartlink_offer_id = p_offer_id
                  AND d.status = 'ready');
$$;
-- Internal only: it takes any affiliate id, so exposing it would let one
-- user probe another's access. The app uses can_promote_offer() below.
REVOKE EXECUTE ON FUNCTION public.affiliate_can_promote_offer(uuid, uuid) FROM PUBLIC, anon, authenticated;
COMMENT ON FUNCTION public.affiliate_can_promote_offer(uuid, uuid) IS
  '045: true when the affiliate may earn on the offer — open offer, approved offer_application, granted affiliate_offer_access, or a network smartlink. Used by tracking_record_click. Internal (no API grant).';

-- 4b'. The caller's own answer, for the link generator UI. A team member
-- promotes with the team head's code, so the head's access is what counts.
CREATE OR REPLACE FUNCTION public.can_promote_offer(p_offer_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT CASE WHEN auth.uid() IS NULL THEN false ELSE
    NOT public.offer_approval_gate_enabled()
    OR public.affiliate_can_promote_offer(
         COALESCE((SELECT ap.parent_affiliate_id FROM public.affiliate_profiles ap
                    WHERE ap.profile_id = auth.uid()), auth.uid()),
         p_offer_id)
  END;
$$;
REVOKE EXECUTE ON FUNCTION public.can_promote_offer(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_promote_offer(uuid) TO authenticated;
COMMENT ON FUNCTION public.can_promote_offer(uuid) IS
  '045: may the signed-in affiliate (or their team head) earn on this offer? Same rule as tracking_record_click; drives the link generator.';

-- 4c. tracking_record_click — 022 body + the approval check before caps.
CREATE OR REPLACE FUNCTION public.tracking_record_click(p_click_id text, p_affiliate_code text, p_offer_id uuid, p_ip inet, p_user_agent text, p_referrer text, p_country character, p_device text, p_source text, p_sub1 text, p_sub2 text, p_sub3 text, p_sub4 text, p_sub5 text, p_is_smartlink boolean, p_proof text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $fn$
DECLARE
  v_affiliate_id uuid;
  v_affiliate_status text;
  v_offer_status text;
  v_daily_cap integer;
  v_monthly_cap integer;
  v_clicks_today integer;
  v_clicks_month integer;
  v_id uuid;
  v_existing jsonb;
BEGIN
  IF NOT public.np_check_proof('tracking_record_click', p_proof)
     AND NOT public.is_admin() THEN
    RAISE EXCEPTION 'tracking_record_click: sign-in or worker proof required'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  IF p_click_id IS NULL OR btrim(p_click_id) = '' THEN
    RAISE EXCEPTION 'tracking_record_click: click_id is required'
      USING ERRCODE = 'check_violation';
  END IF;
  IF p_affiliate_code IS NULL OR btrim(p_affiliate_code) = '' THEN
    RAISE EXCEPTION 'tracking_record_click: affiliate_code is required'
      USING ERRCODE = 'check_violation';
  END IF;

  SELECT to_jsonb(c) INTO v_existing
    FROM (SELECT id, click_id FROM public.clicks WHERE click_id = p_click_id) c;
  IF v_existing IS NOT NULL THEN
    RETURN v_existing || jsonb_build_object('duplicate', true);
  END IF;

  SELECT profile_id INTO v_affiliate_id
    FROM public.affiliate_profiles
    WHERE affiliate_code = p_affiliate_code;
  -- Unknown codes are rejected (previously they silently inserted a
  -- NULL-affiliate click). The ONE exception is the Worker's SmartLink
  -- sentinel affiliate_code 'smartlink' (index.ts: SmartLink clicks
  -- carry no affiliate; they record with affiliate_id NULL by design).
  IF v_affiliate_id IS NULL AND p_affiliate_code <> 'smartlink' THEN
    RAISE EXCEPTION 'tracking_record_click: unknown affiliate_code %', p_affiliate_code
      USING ERRCODE = 'foreign_key_violation';
  END IF;

  -- H-03 (022): only approved affiliates earn clicks. The SmartLink
  -- sentinel has no affiliate (v_affiliate_id IS NULL) and is skipped.
  IF v_affiliate_id IS NOT NULL THEN
    SELECT status INTO v_affiliate_status
      FROM public.profiles WHERE id = v_affiliate_id;
    IF v_affiliate_status IS NULL OR v_affiliate_status <> 'approved' THEN
      RAISE EXCEPTION 'tracking_record_click: affiliate not approved (status %)', COALESCE(v_affiliate_status, 'unknown')
        USING ERRCODE = 'insufficient_privilege';
    END IF;
  END IF;

  IF p_offer_id IS NOT NULL THEN
    SELECT status, daily_cap, monthly_cap
      INTO v_offer_status, v_daily_cap, v_monthly_cap
      FROM public.offers
      WHERE id = p_offer_id;
    IF v_offer_status IS NULL THEN
      RAISE EXCEPTION 'tracking_record_click: unknown offer %', p_offer_id
        USING ERRCODE = 'foreign_key_violation';
    END IF;
    IF v_offer_status <> 'active' THEN
      RAISE EXCEPTION 'tracking_record_click: offer % is % (not active)', p_offer_id, v_offer_status
        USING ERRCODE = 'check_violation';
    END IF;

    -- 045 (audit 29 Nov, H3): "On request" offers are enforced here, at
    -- the one place every click is recorded. An affiliate may earn
    -- clicks on an approval_required offer only with an approved
    -- application, an explicit access grant, or a network-assigned
    -- smartlink (see affiliate_can_promote_offer). The SmartLink
    -- sentinel (no affiliate) is skipped. Kill switch:
    -- ops_switches.offer_approval_gate. The message contains
    -- 'affiliate not approved' so the Worker answers 403 and does
    -- NOT redirect (isAffiliateNotApprovedError).
    IF v_affiliate_id IS NOT NULL
       AND public.offer_approval_gate_enabled()
       AND NOT public.affiliate_can_promote_offer(v_affiliate_id, p_offer_id) THEN
      RAISE EXCEPTION 'tracking_record_click: affiliate not approved for offer %', p_offer_id
        USING ERRCODE = 'insufficient_privilege';
    END IF;

    -- P1-10 / M-01 (022): enforce caps. NULL = uncapped. The advisory
    -- lock serializes check-then-insert per offer so the cap is exact
    -- under concurrency; it is only taken when the offer has a cap.
    IF v_daily_cap IS NOT NULL OR v_monthly_cap IS NOT NULL THEN
      PERFORM pg_advisory_xact_lock(hashtext('affilayer-offer-cap:' || p_offer_id::text));
      IF v_daily_cap IS NOT NULL THEN
        SELECT COUNT(*) INTO v_clicks_today
          FROM public.clicks
          WHERE offer_id = p_offer_id
            AND created_at >= date_trunc('day', now());
        IF v_clicks_today >= v_daily_cap THEN
          RAISE EXCEPTION 'tracking_record_click: offer % daily cap reached (% clicks today, cap %)', p_offer_id, v_clicks_today, v_daily_cap
            USING ERRCODE = 'check_violation';
        END IF;
      END IF;
      IF v_monthly_cap IS NOT NULL THEN
        SELECT COUNT(*) INTO v_clicks_month
          FROM public.clicks
          WHERE offer_id = p_offer_id
            AND created_at >= date_trunc('month', now());
        IF v_clicks_month >= v_monthly_cap THEN
          RAISE EXCEPTION 'tracking_record_click: offer % monthly cap reached (% clicks this month, cap %)', p_offer_id, v_clicks_month, v_monthly_cap
            USING ERRCODE = 'check_violation';
        END IF;
      END IF;
    END IF;
  END IF;

  INSERT INTO public.clicks (
    click_id, affiliate_code, affiliate_id, offer_id, ip, user_agent,
    referrer, country, device, source,
    sub1, sub2, sub3, sub4, sub5, is_smartlink
  ) VALUES (
    p_click_id, p_affiliate_code, v_affiliate_id, p_offer_id, p_ip, p_user_agent,
    p_referrer, p_country, p_device, p_source,
    p_sub1, p_sub2, p_sub3, p_sub4, p_sub5, COALESCE(p_is_smartlink, false)
  )
  ON CONFLICT (click_id) DO NOTHING
  RETURNING id INTO v_id;

  IF v_id IS NULL THEN
    SELECT to_jsonb(c) INTO v_existing
      FROM (SELECT id, click_id FROM public.clicks WHERE click_id = p_click_id) c;
    RETURN v_existing || jsonb_build_object('duplicate', true);
  END IF;

  RETURN jsonb_build_object('id', v_id, 'click_id', p_click_id, 'duplicate', false);
END;
$fn$;

-- 4d. Applications: an affiliate could INSERT status='approved' for an
--     approval_required offer (the app itself sends the status; RLS only
--     checked affiliate_id). Non-reviewers now always land as 'pending'
--     on approval_required offers ('approved' on open offers, as before).
CREATE OR REPLACE FUNCTION public.offer_applications_force_status()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
DECLARE
  v_required boolean;
BEGIN
  -- Privileged contexts (SQL editor, service key, SECURITY DEFINER RPCs).
  IF current_user NOT IN ('anon', 'authenticated') OR auth.role() = 'service_role' THEN
    RETURN NEW;
  END IF;
  IF public.is_admin() OR EXISTS (
       SELECT 1 FROM public.offers o
        WHERE o.id = NEW.offer_id AND public.is_org_member(o.organization_id)) THEN
    RETURN NEW;
  END IF;
  SELECT approval_required INTO v_required FROM public.offers WHERE id = NEW.offer_id;
  NEW.status := CASE WHEN COALESCE(v_required, true) THEN 'pending' ELSE 'approved' END;
  NEW.reviewed_by := NULL;
  NEW.reviewed_at := NULL;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS trg_offer_applications_force_status ON public.offer_applications;
CREATE TRIGGER trg_offer_applications_force_status
  BEFORE INSERT ON public.offer_applications
  FOR EACH ROW EXECUTE FUNCTION public.offer_applications_force_status();

-- ---------------------------------------------------------------------------
-- §5  Minimum payout + balance check (M9)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.payout_policy (
  id          integer PRIMARY KEY CHECK (id = 1),
  min_amount  numeric(12, 2) NOT NULL DEFAULT 50 CHECK (min_amount >= 0),
  updated_at  timestamptz NOT NULL DEFAULT now(),
  updated_by  uuid REFERENCES public.profiles (id) ON DELETE SET NULL
);
INSERT INTO public.payout_policy (id, min_amount) VALUES (1, 50) ON CONFLICT (id) DO NOTHING;
ALTER TABLE public.payout_policy ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS payout_policy_select ON public.payout_policy;
CREATE POLICY payout_policy_select ON public.payout_policy FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS payout_policy_update_admin ON public.payout_policy;
CREATE POLICY payout_policy_update_admin ON public.payout_policy FOR UPDATE TO authenticated
  USING (public.is_admin()) WITH CHECK (public.is_admin());
COMMENT ON TABLE public.payout_policy IS
  '045: server-side payout rules (one row). min_amount mirrors apps/web/src/lib/network-settings.ts minPayout ($50).';

CREATE OR REPLACE FUNCTION public.payout_requests_enforce_policy()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_min       numeric(12, 2);
  v_approved  numeric(12, 2);
  v_requested numeric(12, 2);
BEGIN
  -- Admin / service / editor inserts are not limited (manual payouts).
  IF public.is_admin() OR auth.role() = 'service_role' OR auth.uid() IS NULL THEN
    RETURN NEW;
  END IF;
  SELECT COALESCE(min_amount, 50) INTO v_min FROM public.payout_policy WHERE id = 1;
  v_min := COALESCE(v_min, 50);
  IF NEW.amount < v_min THEN
    RAISE EXCEPTION 'payout request below the minimum payout of % %', v_min, NEW.currency
      USING ERRCODE = 'check_violation';
  END IF;
  -- Approved ledger money not yet reserved by an approved request …
  SELECT COALESCE(SUM(amount), 0) INTO v_approved
    FROM public.commission_ledger
   WHERE affiliate_id = NEW.affiliate_id AND status = 'approved';
  -- … minus what open (pending) requests already ask for.
  SELECT COALESCE(SUM(amount), 0) INTO v_requested
    FROM public.payout_requests
   WHERE affiliate_id = NEW.affiliate_id AND status = 'pending';
  IF NEW.amount > v_approved - v_requested THEN
    RAISE EXCEPTION 'payout request exceeds the approved balance available to withdraw (% available)',
      GREATEST(v_approved - v_requested, 0)
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS trg_payout_requests_enforce_policy ON public.payout_requests;
CREATE TRIGGER trg_payout_requests_enforce_policy
  BEFORE INSERT ON public.payout_requests
  FOR EACH ROW EXECUTE FUNCTION public.payout_requests_enforce_policy();

-- ---------------------------------------------------------------------------
-- §6  Frozen identity columns (M1)
-- ---------------------------------------------------------------------------
-- profiles.email drives team-invite matching (my_email(), accept_team_invite):
-- a user who rewrote it could read/accept invites sent to someone else.
-- affiliate_code is the tracking identity (clicks RLS matches on it);
-- referred_by_* decides who earns referral commission; telegram_* links a
-- chat to the account. Only privileged contexts (SQL editor, service key,
-- SECURITY DEFINER flows such as handle_new_user, the Telegram link RPC)
-- or an admin may change them. Direct REST writes by the user are refused.
CREATE OR REPLACE FUNCTION public.profiles_freeze_identity()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  IF current_user NOT IN ('anon', 'authenticated') OR auth.role() = 'service_role' OR public.is_admin() THEN
    RETURN NEW;
  END IF;
  IF NEW.email IS DISTINCT FROM OLD.email THEN
    RAISE EXCEPTION 'profiles: email can only be changed through account settings (auth), not directly'
      USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF NEW.requested_role IS DISTINCT FROM OLD.requested_role
     OR NEW.terms_accepted_at IS DISTINCT FROM OLD.terms_accepted_at
     OR NEW.terms_version IS DISTINCT FROM OLD.terms_version THEN
    RAISE EXCEPTION 'profiles: sign-up record fields are read-only'
      USING ERRCODE = 'insufficient_privilege';
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.affiliate_profiles_freeze_identity()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public, pg_temp
AS $$
BEGIN
  IF current_user NOT IN ('anon', 'authenticated') OR auth.role() = 'service_role' OR public.is_admin() THEN
    RETURN NEW;
  END IF;
  IF TG_OP = 'INSERT' THEN
    -- A self-created row (only when 009's trigger did not create one)
    -- gets a generated code and no referral / Telegram attribution.
    NEW.affiliate_code := public.generate_affiliate_code();
    NEW.referred_by_affiliate_id := NULL;
    NEW.referred_by_code := NULL;
    NEW.referred_at := NULL;
    NEW.telegram_chat_id := NULL;
    NEW.telegram_linked_at := NULL;
    RETURN NEW;
  END IF;
  IF NEW.affiliate_code IS DISTINCT FROM OLD.affiliate_code
     OR NEW.referred_by_affiliate_id IS DISTINCT FROM OLD.referred_by_affiliate_id
     OR NEW.referred_by_code IS DISTINCT FROM OLD.referred_by_code
     OR NEW.referred_at IS DISTINCT FROM OLD.referred_at
     OR NEW.telegram_chat_id IS DISTINCT FROM OLD.telegram_chat_id
     OR NEW.telegram_linked_at IS DISTINCT FROM OLD.telegram_linked_at THEN
    RAISE EXCEPTION 'affiliate_profiles: affiliate code, referrer and Telegram link can only be changed by an administrator'
      USING ERRCODE = 'insufficient_privilege';
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS trg_affiliate_profiles_freeze_identity ON public.affiliate_profiles;
CREATE TRIGGER trg_affiliate_profiles_freeze_identity
  BEFORE INSERT OR UPDATE ON public.affiliate_profiles
  FOR EACH ROW EXECUTE FUNCTION public.affiliate_profiles_freeze_identity();

-- ---------------------------------------------------------------------------
-- §7  Sign-up record: requested role + terms consent (M8)
-- ---------------------------------------------------------------------------
-- The register form offers "Advertiser", but handle_new_user always made
-- an affiliate and dropped the choice. Granting the advertiser role on
-- self-signup is NOT safe (deposit and offer-creation paths, org scoping)
-- — so the request is recorded and an admin converts the account
-- (role -> 'advertiser' + organization) after checking company/website.
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS requested_role text
    CHECK (requested_role IS NULL OR requested_role IN ('affiliate', 'advertiser')),
  ADD COLUMN IF NOT EXISTS signup_details jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS terms_accepted_at timestamptz,
  ADD COLUMN IF NOT EXISTS terms_version text;
COMMENT ON COLUMN public.profiles.requested_role IS
  '045: account type chosen at sign-up. advertiser = an admin must review and convert the account; it is never auto-approved as an affiliate.';

DROP TRIGGER IF EXISTS trg_profiles_freeze_identity ON public.profiles;
CREATE TRIGGER trg_profiles_freeze_identity
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.profiles_freeze_identity();

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_token  text;
  v_invite public.team_invites%ROWTYPE;
  v_ref_code text;
  v_referrer uuid;
  v_requested text;
  v_terms_at timestamptz;
BEGIN
  v_requested := CASE lower(COALESCE(NEW.raw_user_meta_data ->> 'role', ''))
                   WHEN 'advertiser' THEN 'advertiser' ELSE 'affiliate' END;
  BEGIN
    v_terms_at := NULLIF(NEW.raw_user_meta_data ->> 'terms_accepted_at', '')::timestamptz;
  EXCEPTION WHEN OTHERS THEN
    v_terms_at := NULL;
  END;
  IF v_terms_at IS NOT NULL THEN
    -- Never trust a client clock beyond the account creation time.
    v_terms_at := LEAST(v_terms_at, now());
  END IF;

  INSERT INTO public.profiles (id, email, full_name, role, status, kyc_status,
                               requested_role, signup_details, terms_accepted_at, terms_version)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data ->> 'full_name', NULL),
    'affiliate',
    'pending',
    'not_started',
    v_requested,
    jsonb_strip_nulls(jsonb_build_object(
      'company', NULLIF(left(NEW.raw_user_meta_data ->> 'company', 200), ''),
      'website', NULLIF(left(NEW.raw_user_meta_data ->> 'website', 300), ''),
      'country', NULLIF(left(NEW.raw_user_meta_data ->> 'country', 100), ''),
      'messenger', NULLIF(left(NEW.raw_user_meta_data ->> 'messenger', 50), ''),
      'messenger_id', NULLIF(left(NEW.raw_user_meta_data ->> 'messengerId', 200), ''),
      'traffic_source', NULLIF(left(NEW.raw_user_meta_data ->> 'traffic_source', 500), '')
    )),
    v_terms_at,
    NULLIF(left(NEW.raw_user_meta_data ->> 'terms_version', 40), '')
  )
  ON CONFLICT (id) DO NOTHING;

  -- Team invite (migration 030) — unchanged.
  v_token := NULLIF(NEW.raw_user_meta_data ->> 'team_invite', '');
  IF v_token IS NOT NULL THEN
    SELECT * INTO v_invite
      FROM public.team_invites
     WHERE token = v_token
       AND lower(invited_email) = lower(NEW.email)
       AND status = 'pending'
       AND expires_at > now()
     ORDER BY created_at DESC
     LIMIT 1;
    IF FOUND AND EXISTS (
      SELECT 1
        FROM public.profiles p
        JOIN public.affiliate_profiles ap ON ap.profile_id = p.id
       WHERE p.id = v_invite.inviter_id
         AND p.role = 'affiliate'
         AND p.status = 'approved'
         AND ap.parent_affiliate_id IS NULL
    ) THEN
      UPDATE public.affiliate_profiles
         SET parent_affiliate_id = v_invite.inviter_id,
             parent_linked_at = now()
       WHERE profile_id = NEW.id;
      UPDATE public.team_invites
         SET status = 'accepted', accepted_at = now()
       WHERE id = v_invite.id;
    END IF;
  END IF;

  -- Referral (migration 040) — unchanged.
  v_ref_code := NULLIF(TRIM(NEW.raw_user_meta_data ->> 'referred_by_code'), '');
  IF v_ref_code IS NOT NULL THEN
    SELECT ap.profile_id INTO v_referrer
      FROM public.affiliate_profiles ap
      JOIN public.profiles p ON p.id = ap.profile_id
     WHERE ap.affiliate_code = v_ref_code
       AND p.role = 'affiliate'
       AND p.status = 'approved'
       AND ap.profile_id <> NEW.id
     LIMIT 1;
    IF v_referrer IS NOT NULL THEN
      UPDATE public.affiliate_profiles
         SET referred_by_affiliate_id = v_referrer,
             referred_by_code = v_ref_code,
             referred_at = now()
       WHERE profile_id = NEW.id
         AND referred_by_affiliate_id IS NULL;
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

-- End of 045.
