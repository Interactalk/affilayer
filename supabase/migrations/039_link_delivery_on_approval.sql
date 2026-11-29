-- ============================================================================
-- AffiLayer — supabase/migrations/039_link_delivery_on_approval.sql
--
-- New-System Phase 3 — Time-boxed link delivery (15-minute SLA)
-- (29 Nov 2026). A newly approved affiliate gets their first link
-- (the Dating Smartlink) with no action from them, and the dashboard
-- shows a real, timestamped status — never a fake ready state.
--
-- Why a migration, when the proposal expected none: the link URL
-- itself needs no storage — it is derivable from the affiliate code
-- plus the Dating Smartlink offer id
-- (go.affilayer.com/c/{code}/{offer-id}, built today client-side in
-- apps/web/src/lib/tracking.ts, and the tracking_links table holds 0
-- rows). What DOES need storage is the delivery STATE: approved_at,
-- ready_at, the measured seconds between them, and a failed flag the
-- admin can see. Without a row there is no honest "preparing" vs
-- "ready" vs "failed" — only a client-side guess. So this migration
-- adds one small state table and hooks it where approval is decided.
--
-- The hook is a trigger on profiles, not a call in one approval path:
-- approvals now happen TWO ways — the DB trigger on email confirmation
-- (038: run_auto_approval_check approves as postgres) and the manual
-- admin decideProfile UPDATE — and both land as an UPDATE of
-- profiles.status to 'approved'. The AFTER UPDATE trigger below fires
-- on either path, in the same transaction as the approval, so the
-- delivery row is written the moment the approval lands. There is no
-- cron, no Worker change, and no scheduled job.
--
--   1. link_deliveries — one row per profile (UNIQUE profile_id):
--      status 'ready' | 'failed', the built link_url, approved_at,
--      ready_at, sla_seconds (measured approval -> ready, trigger
--      path only), failure_reason, source ('approval_trigger' |
--      'backfill'). RLS: an affiliate reads only their own row; an
--      admin reads all rows.
--
--   2. ensure_link_delivery(p_profile_id, ...) — SECURITY DEFINER.
--      One function does the work, called by the trigger, by the
--      retry trigger below, by the backfill, and by the admin-only
--      retry_link_delivery RPC. It reads the affiliate code
--      (affiliate_profiles, assigned at signup by migration 009)
--      and the ACTIVE offer named 'Dating Smartlink' (the name the
--      app already matches on). Code present + offer active ->
--      status 'ready' with the built link. Code missing or offer
--      not open -> status 'failed' with a plain-words reason, plus
--      an audit_logs row (action 'link_delivery.failed') so the
--      failure is visible in the audit trail as well as in the
--      admin Link setup list. A ready row is never overwritten by
--      a later run (approved_at / sla_seconds keep the first
--      delivery); a failed row is retried by any later run.
--      approved_at is the real approval time when it can be found
--      (passed in, the existing row, or the latest approval audit
--      row); otherwise now(). sla_seconds is measured only on the
--      trigger path — backfilled rows carry NULL, because the
--      record was created at backfill, not at approval, and a
--      months-long gap must never read as an SLA breach.
--
--   3. Trigger on profiles — AFTER UPDATE OF status, only when the
--      status becomes 'approved'. Every error is swallowed: a
--      delivery failure must never roll back the approval itself
--      (same pattern as 038's confirmation trigger). A failure
--      inside ensure_link_delivery still leaves a 'failed' row in
--      the normal path; the swallow only guards the unexpected.
--
--   4. Retry trigger on affiliate_profiles — when a code appears
--      (insert or update of affiliate_code) and a failed delivery
--      exists for that profile, the delivery is retried at once.
--      This is the self-heal for the one live case (an approved
--      account whose code was never assigned): the moment an admin
--      assigns a code, the link becomes ready without a second
--      approval.
--
--   5. retry_link_delivery RPC — admin-only (same gate as
--      run_auto_approval_check). The admin Link setup list calls
--      it per failed row; it simply re-runs ensure_link_delivery.
--
--   6. Backfill — every currently approved profile gets a row:
--      'ready' where a code exists (49 of 50 at write time),
--      'failed' where no code exists (1 account, approved 7 Nov
--      2026, whose code was never assigned — that row is the live
--      failure case from day one, visible to the admin immediately).
--      approved_at comes from the latest approval audit row where
--      one exists. No offer application, deposit, payout, ledger
--      row, or historical row is touched.
--
-- Safety, explicit:
--   * The trigger and the function touch ONLY link_deliveries (and
--     one audit row on failure). Offer applications stay pending;
--     the 8 pending applications are untouched. No email is sent
--     here (Phase 4 owns the approved + links email).
--   * The auto-approve switch is untouched and stays LIVE.
--   --   * The link URL is built from the live tracking host and the
--     live offer id — no invented address, no destination address is
--     stored or shown to the affiliate beyond their own link.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1. link_deliveries — the delivery state (one row per profile)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.link_deliveries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id uuid NOT NULL UNIQUE REFERENCES public.profiles(id) ON DELETE CASCADE,
  affiliate_code text,
  smartlink_offer_id uuid REFERENCES public.offers(id) ON DELETE SET NULL,
  link_url text,
  status text NOT NULL DEFAULT 'failed'
    CHECK (status IN ('ready', 'failed')),
  approved_at timestamptz,
  ready_at timestamptz,
  sla_seconds integer,
  failure_reason text,
  source text NOT NULL DEFAULT 'approval_trigger'
    CHECK (source IN ('approval_trigger', 'backfill', 'retry')),
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.link_deliveries ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS link_deliveries_select_own ON public.link_deliveries;
CREATE POLICY link_deliveries_select_own ON public.link_deliveries
  FOR SELECT TO authenticated
  USING (profile_id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS link_deliveries_admin_all ON public.link_deliveries;
CREATE POLICY link_deliveries_admin_all ON public.link_deliveries
  FOR ALL TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

CREATE INDEX IF NOT EXISTS idx_link_deliveries_status
  ON public.link_deliveries (status, created_at DESC);

COMMENT ON TABLE public.link_deliveries IS
  'New-System Phase 3 (039): one row per approved affiliate recording whether their first link (the Dating Smartlink) is ready. The link URL is derivable from the affiliate code + offer id, so this table stores STATE, not the link itself: approved_at, ready_at, measured sla_seconds, and a failed flag with a plain-words reason. Written by the approval trigger (both approval paths) — never by the client.';
COMMENT ON COLUMN public.link_deliveries.sla_seconds IS
  'Measured seconds from approval to ready, trigger path only. NULL on backfilled rows: the record was created at backfill, not at approval, so no gap is claimed.';

-- ---------------------------------------------------------------------------
-- 2. ensure_link_delivery — the one function that assigns the link
-- ---------------------------------------------------------------------------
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
BEGIN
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
  'Phase 3 (039): assign the first link (Dating Smartlink) to an approved affiliate, or record why it failed. Called by the approval trigger (both paths), the code retry trigger, the backfill, and the admin retry RPC. Ready rows keep their first delivery time; failed rows are retried by any later run.';

-- ---------------------------------------------------------------------------
-- 3. Trigger on profiles — fires on BOTH approval paths
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.on_approved_assign_link_delivery()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  BEGIN
    PERFORM public.ensure_link_delivery(NEW.id, 'approval_trigger', NULL);
  EXCEPTION WHEN OTHERS THEN
    -- A delivery failure must never roll back the approval itself.
    NULL;
  END;
  RETURN NEW;
END;
$$;

COMMENT ON FUNCTION public.on_approved_assign_link_delivery() IS
  'Phase 3 (039): trigger function — assigns the first link the moment a profile becomes approved, whether a human approved it (decideProfile) or the auto-approve trigger did. Errors are swallowed so delivery can never roll back the approval.';

DROP TRIGGER IF EXISTS on_approved_assign_link_delivery ON public.profiles;
CREATE TRIGGER on_approved_assign_link_delivery
  AFTER UPDATE OF status ON public.profiles
  FOR EACH ROW
  WHEN (NEW.status = 'approved' AND OLD.status IS DISTINCT FROM NEW.status)
  EXECUTE FUNCTION public.on_approved_assign_link_delivery();

-- ---------------------------------------------------------------------------
-- 4. Retry trigger on affiliate_profiles — a code appearing heals a
--    failed delivery (no second approval needed)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.on_affiliate_code_retry_link_delivery()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF NEW.affiliate_code IS NOT NULL AND NEW.affiliate_code <> ''
     AND EXISTS (SELECT 1 FROM public.link_deliveries
                  WHERE profile_id = NEW.profile_id AND status = 'failed') THEN
    BEGIN
      PERFORM public.ensure_link_delivery(NEW.profile_id, 'retry', NULL);
    EXCEPTION WHEN OTHERS THEN
      NULL;
    END;
  END IF;
  RETURN NEW;
END;
$$;

COMMENT ON FUNCTION public.on_affiliate_code_retry_link_delivery() IS
  'Phase 3 (039): trigger function — when an affiliate code appears for a profile whose link delivery failed, retry the delivery at once.';

DROP TRIGGER IF EXISTS on_affiliate_code_retry_link_delivery ON public.affiliate_profiles;
CREATE TRIGGER on_affiliate_code_retry_link_delivery
  AFTER INSERT OR UPDATE OF affiliate_code ON public.affiliate_profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.on_affiliate_code_retry_link_delivery();

-- ---------------------------------------------------------------------------
-- 5. Admin-only retry RPC (the admin Link setup list calls this)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.retry_link_delivery(p_profile_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  IF auth.uid() IS NOT NULL AND NOT public.is_admin() THEN
    RAISE EXCEPTION 'retry_link_delivery: only admins may retry a link delivery'
      USING ERRCODE = 'insufficient_privilege';
  END IF;
  RETURN public.ensure_link_delivery(p_profile_id, 'retry', NULL);
END;
$$;

COMMENT ON FUNCTION public.retry_link_delivery(uuid) IS
  'Phase 3 (039): admin-only retry for a failed link delivery. Re-runs ensure_link_delivery for one profile; returns the ready/failed result.';

-- ---------------------------------------------------------------------------
-- 6. Backfill — every currently approved profile gets a row now
-- ---------------------------------------------------------------------------
DO $$
DECLARE
  r record;
  v_approved_at timestamptz;
BEGIN
  FOR r IN SELECT id FROM public.profiles WHERE status = 'approved' LOOP
    SELECT created_at INTO v_approved_at FROM public.audit_logs
      WHERE entity_id = r.id
        AND action IN ('kyc.approved', 'auto_approval.approved')
      ORDER BY created_at DESC LIMIT 1;
    PERFORM public.ensure_link_delivery(r.id, 'backfill', v_approved_at);
  END LOOP;
END;
$$;
