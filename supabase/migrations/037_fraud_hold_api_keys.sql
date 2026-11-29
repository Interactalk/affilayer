-- ============================================================================
-- AffiLayer — supabase/migrations/037_fraud_hold_api_keys.sql
--
-- Running-Plan Phase 3 (29 Nov 2026):
--   3.1 Anti-fraud scoring + pre-hold queue (the biggest real gap).
--   3.2 Postbacks setup — no schema change needed: postback_configs
--       already carries offer_id + events[] + is_active; the UI wires
--       to it (global / per-offer / per-status via events, multi-row).
--   3.3 Saved report filters (saved_report_filters).
--   3.5 Small public API (api_keys, key shown once, sha256 stored).
--   3.4 Pixel fallback — Worker-only, no schema change.
--
-- 3.1 design (mirrors migration 035's review-mode honesty):
--   * The Worker scores every conversion with the ONE shared scorer
--     (packages/shared scoreConversionFraud — same thresholds as
--     detectFraudSignals' IP burst and 035's signup velocity) and
--     stores fraud_score / fraud_reasons / held on the row via
--     tracking_record_conversion. Score >= 50 holds the conversion.
--   * A held conversion stays 'pending' and is INVISIBLE to the
--     affiliate: the conversions SELECT policy and the ledger SELECT
--     policy both exclude held rows for non-admins. The affiliate
--     never sees it in Reports, Earnings, or the ledger — it only
--     exists in the admin hold queue until a person decides it.
--   * decide_held_conversion (admin only) clears the hold and then
--     delegates to the existing approve_conversion /
--     reject_conversion, so the ledger transitions and audit trail
--     are the same code paths as a normal decision — no second
--     money path. Held conversions never fire affiliate alerts at
--     record time; the admin UI fires them after an approval via
--     the Worker's POST /api/postbacks/fire.
--   * Scoring never auto-rejects. The auto-approval switch stays
--     OFF and in review mode (035) — this migration does not touch
--     auto_approval_settings.
--
-- 3.5 design:
--   * api_keys: one row per key. Only the sha256 hash is stored;
--     the raw key (afk_ + 48 hex chars) is returned ONCE by
--     create_api_key and never again. The Worker verifies a key by
--     hashing the presented value and calling the proof-gated
--     tracking_verify_api_key — the raw key never sits in the DB.
--   * The public API is read-only and affiliate-scoped: own clicks
--     / conversions (held excluded) and own approved revenue only.
--     No landing URLs, no ledger internals, no provider names.
--
-- 3.3 design:
--   * saved_report_filters: one row per saved set, owned by the
--     affiliate. RLS owner CRUD; the UI reads/writes the table
--     directly, no RPC needed.
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1. conversions — fraud score + hold flag (3.1)
-- ---------------------------------------------------------------------------
ALTER TABLE public.conversions
  ADD COLUMN IF NOT EXISTS fraud_score   integer NOT NULL DEFAULT 0 CHECK (fraud_score BETWEEN 0 AND 100),
  ADD COLUMN IF NOT EXISTS fraud_reasons jsonb   NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS held          boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS held_at       timestamptz,
  ADD COLUMN IF NOT EXISTS decided_by    uuid REFERENCES public.profiles (id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS decided_at    timestamptz;

CREATE INDEX IF NOT EXISTS idx_conversions_held_created
  ON public.conversions (held, created_at DESC) WHERE held;

COMMENT ON COLUMN public.conversions.fraud_score IS
  'Phase 3.1: anti-fraud score 0-100 from the shared scorer (packages/shared scoreConversionFraud). >= 50 holds the conversion.';
COMMENT ON COLUMN public.conversions.fraud_reasons IS
  'Phase 3.1: JSON array of {code, detail, points} rules that fired for this conversion.';
COMMENT ON COLUMN public.conversions.held IS
  'Phase 3.1: true while the conversion waits in the admin hold queue. Held rows are hidden from the affiliate by RLS (conversions + ledger policies) until an admin approves or declines them.';

-- Held rows are invisible to everyone but admins: the affiliate (and
-- the offer's org members) only see conversions that are NOT held.
-- Admins see everything, including the hold queue.
DROP POLICY IF EXISTS conversions_select_owner_or_org_or_admin ON public.conversions;
CREATE POLICY conversions_select_owner_or_org_or_admin ON public.conversions
  FOR SELECT TO authenticated
  USING (public.is_admin()
      OR ((affiliate_id = auth.uid()
           OR EXISTS (SELECT 1 FROM public.offers o
                      WHERE o.id = conversions.offer_id
                        AND public.is_org_member(o.organization_id)))
          AND NOT COALESCE(held, false)));

-- The ledger mirrors the hold: a held conversion's pending ledger row
-- is hidden from the affiliate too, so a held result can never leak
-- through Earnings or a payout preview. Admins see everything.
--
-- NOTE: the hold check CANNOT be a plain subquery on conversions —
-- RLS on conversions hides the held row from the affiliate, so the
-- subquery would find nothing and NOT EXISTS would wrongly pass.
-- conversion_is_held is SECURITY DEFINER, so it reads the row past
-- RLS and answers the hold truthfully for the policy.
CREATE OR REPLACE FUNCTION public.conversion_is_held(p_conversion_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT COALESCE(held, false) FROM public.conversions WHERE id = p_conversion_id;
$$;

DROP POLICY IF EXISTS commission_ledger_select_owner_or_org_or_admin ON public.commission_ledger;
CREATE POLICY commission_ledger_select_owner_or_org_or_admin ON public.commission_ledger
  FOR SELECT TO authenticated
  USING (public.is_admin()
      OR ((affiliate_id = auth.uid()
           OR EXISTS (SELECT 1 FROM public.offers o
                      WHERE o.id = commission_ledger.offer_id
                        AND public.is_org_member(o.organization_id)))
          AND NOT public.conversion_is_held(commission_ledger.conversion_id)));

-- ---------------------------------------------------------------------------
-- 2. decide_held_conversion — admin decides a held conversion (3.1)
--
-- Only for held + pending rows. Clears the hold, then delegates to
-- the existing approve_conversion / reject_conversion so the ledger
-- transition (pending -> approved / rejected) and the audit row are
-- the same paths as a normal decision. There is deliberately no
-- other way to clear a hold.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.decide_held_conversion(
  p_conversion_id uuid,
  p_decision text,
  p_actor uuid
)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_held   boolean;
  v_status text;
BEGIN
  IF auth.uid() IS NOT NULL AND NOT public.is_admin() THEN
    RAISE EXCEPTION 'decide_held_conversion: only admins may decide held conversions'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  IF p_decision NOT IN ('approved', 'rejected') THEN
    RAISE EXCEPTION 'decide_held_conversion: decision must be approved or rejected, got %', p_decision
      USING ERRCODE = 'check_violation';
  END IF;

  SELECT held, status INTO v_held, v_status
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
    RETURN 'approved';
  ELSE
    PERFORM public.reject_conversion(p_conversion_id, p_actor);
    RETURN 'rejected';
  END IF;
END;
$$;

COMMENT ON FUNCTION public.decide_held_conversion(uuid, text, uuid) IS
  'Phase 3.1: admin approves or declines one held conversion. Clears the hold, then delegates to approve_conversion / reject_conversion (same ledger transition + audit as a normal decision). Only held + pending rows can be decided.';

-- ---------------------------------------------------------------------------
-- 3. tracking_record_conversion — accept the fraud score (3.1)
--
-- Same function as migration 032 (proof or admin JWT; status always
-- forced to pending; 022 approval gate; optional p_metadata), plus
-- three trailing params: p_fraud_score, p_fraud_reasons, p_held. The hold is only honoured when the score
-- reaches the shared threshold (50) — a caller cannot hold a clean
-- conversion by passing held=true with a low score. DROP first:
-- CREATE OR REPLACE with a new signature would leave the old
-- overload live beside it.
-- ---------------------------------------------------------------------------
DROP FUNCTION IF EXISTS public.tracking_record_conversion(text, text, uuid, text, numeric, character, text, text, text, text);
DROP FUNCTION IF EXISTS public.tracking_record_conversion(text, text, uuid, text, numeric, character, text, text, text, text, jsonb);
DROP FUNCTION IF EXISTS public.tracking_record_conversion(text, text, uuid, text, numeric, character, text, text, text, text, integer, jsonb, boolean);
CREATE OR REPLACE FUNCTION public.tracking_record_conversion(
  p_conversion_id text,
  p_click_id text,
  p_offer_id uuid,
  p_affiliate_code text,
  p_payout numeric,
  p_currency character,
  p_status text,
  p_idempotency_key text,
  p_sub1 text,
  p_proof text DEFAULT NULL,
  p_metadata jsonb DEFAULT NULL,
  p_fraud_score integer DEFAULT 0,
  p_fraud_reasons jsonb DEFAULT '[]'::jsonb,
  p_held boolean DEFAULT false
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_affiliate_id uuid;
  v_affiliate_status text;
  v_offer_status text;
  v_click_offer_id uuid;
  v_click_affiliate_id uuid;
  v_id uuid;
  v_existing jsonb;
  v_held boolean;
  v_score integer;
BEGIN
  IF NOT public.np_check_proof('tracking_record_conversion', p_proof)
     AND NOT public.is_admin() THEN
    RAISE EXCEPTION 'tracking_record_conversion: sign-in or worker proof required'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  -- Approval bypass closed: conversions are always born pending,
  -- whatever the caller asked for.
  p_status := 'pending';

  -- The hold is only honoured at the shared threshold (50). The
  -- scorer owns the number; the DB refuses a hold on a clean score.
  v_score := LEAST(GREATEST(COALESCE(p_fraud_score, 0), 0), 100);
  v_held := COALESCE(p_held, false) AND v_score >= 50;

  IF p_conversion_id IS NULL OR btrim(p_conversion_id) = '' THEN
    RAISE EXCEPTION 'tracking_record_conversion: conversion_id is required'
      USING ERRCODE = 'check_violation';
  END IF;
  IF p_idempotency_key IS NULL OR btrim(p_idempotency_key) = '' THEN
    RAISE EXCEPTION 'tracking_record_conversion: idempotency_key is required'
      USING ERRCODE = 'check_violation';
  END IF;
  IF p_offer_id IS NULL THEN
    RAISE EXCEPTION 'tracking_record_conversion: offer_id is required (real UUID offer only)'
      USING ERRCODE = 'check_violation';
  END IF;
  IF p_currency IS NULL OR NOT (p_currency = ANY (ARRAY[
      'USD','EUR','GBP','CAD','AUD','JPY','CHF','NZD','SGD','HKD','INR',
      'BRL','MXN','ZAR','PLN','SEK','NOK','DKK','CZK','HUF','ILS','KRW',
      'TWD','THB','MYR','IDR','PHP','VND','TRY','AED','SAR'
    ])) THEN
    RAISE EXCEPTION 'tracking_record_conversion: unsupported currency %', p_currency
      USING ERRCODE = 'check_violation';
  END IF;
  IF p_payout IS NULL OR p_payout < 0 OR p_payout > 10000 THEN
    RAISE EXCEPTION 'tracking_record_conversion: payout % out of range 0..10000', p_payout
      USING ERRCODE = 'check_violation';
  END IF;

  SELECT to_jsonb(c) INTO v_existing
    FROM (
      SELECT id, conversion_id, click_id, offer_id, status
        FROM public.conversions WHERE idempotency_key = p_idempotency_key
    ) c;
  IF v_existing IS NOT NULL THEN
    RETURN v_existing || jsonb_build_object('duplicate', true);
  END IF;

  SELECT status INTO v_offer_status
    FROM public.offers
    WHERE id = p_offer_id;
  IF v_offer_status IS NULL THEN
    RAISE EXCEPTION 'tracking_record_conversion: unknown offer %', p_offer_id
      USING ERRCODE = 'foreign_key_violation';
  END IF;
  IF v_offer_status <> 'active' THEN
    RAISE EXCEPTION 'tracking_record_conversion: offer % is % (not active)', p_offer_id, v_offer_status
      USING ERRCODE = 'check_violation';
  END IF;

  IF p_click_id IS NOT NULL THEN
    SELECT offer_id, affiliate_id INTO v_click_offer_id, v_click_affiliate_id
      FROM public.clicks
      WHERE click_id = p_click_id;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'tracking_record_conversion: unknown click_id %', p_click_id
        USING ERRCODE = 'foreign_key_violation';
    END IF;
    IF v_click_offer_id IS NOT NULL AND v_click_offer_id <> p_offer_id THEN
      RAISE EXCEPTION 'tracking_record_conversion: click % belongs to a different offer', p_click_id
        USING ERRCODE = 'check_violation';
    END IF;
  END IF;

  v_affiliate_id := v_click_affiliate_id;
  IF v_affiliate_id IS NULL AND p_affiliate_code IS NOT NULL THEN
    SELECT profile_id INTO v_affiliate_id
      FROM public.affiliate_profiles
      WHERE affiliate_code = p_affiliate_code;
  END IF;
  IF v_affiliate_id IS NULL THEN
    RAISE EXCEPTION 'tracking_record_conversion: cannot resolve affiliate for code %', p_affiliate_code
      USING ERRCODE = 'check_violation';
  END IF;

  -- H-03 (022): only approved affiliates earn conversions.
  SELECT status INTO v_affiliate_status
    FROM public.profiles WHERE id = v_affiliate_id;
  IF v_affiliate_status IS NULL OR v_affiliate_status <> 'approved' THEN
    RAISE EXCEPTION 'tracking_record_conversion: affiliate not approved (status %)', COALESCE(v_affiliate_status, 'unknown')
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  INSERT INTO public.conversions (
    conversion_id, click_id, offer_id, affiliate_id, payout, currency,
    status, idempotency_key, sub1, metadata, fraud_score, fraud_reasons, held, held_at
  ) VALUES (
    p_conversion_id, p_click_id, p_offer_id, v_affiliate_id, p_payout, p_currency,
    p_status, p_idempotency_key, p_sub1, COALESCE(p_metadata, '{}'::jsonb), v_score,
    COALESCE(p_fraud_reasons, '[]'::jsonb), v_held,
    CASE WHEN v_held THEN now() ELSE NULL END
  )
  ON CONFLICT (idempotency_key) DO NOTHING
  RETURNING id INTO v_id;

  IF v_id IS NULL THEN
    SELECT to_jsonb(c) INTO v_existing
      FROM (
        SELECT id, conversion_id, click_id, offer_id, status
          FROM public.conversions WHERE idempotency_key = p_idempotency_key
      ) c;
    RETURN v_existing || jsonb_build_object('duplicate', true);
  END IF;

  RETURN jsonb_build_object(
    'id', v_id,
    'conversion_id', p_conversion_id,
    'duplicate', false,
    'fraud_score', v_score,
    'held', v_held
  );
END;
$$;

-- ---------------------------------------------------------------------------
-- 4. api_keys — public API keys (3.5)
--
-- Only the sha256 hash is stored. create_api_key returns the raw key
-- once; it is never readable again. A key belongs to one affiliate
-- and only ever reads that affiliate's own numbers.
-- ---------------------------------------------------------------------------
CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS public.api_keys (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  affiliate_id  uuid NOT NULL REFERENCES public.profiles (id) ON DELETE CASCADE,
  name          text NOT NULL DEFAULT 'API key',
  key_prefix    text NOT NULL,
  key_hash      text NOT NULL UNIQUE,
  created_at    timestamptz NOT NULL DEFAULT now(),
  last_used_at  timestamptz,
  revoked_at    timestamptz
);
CREATE INDEX IF NOT EXISTS idx_api_keys_affiliate_created
  ON public.api_keys (affiliate_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_api_keys_hash
  ON public.api_keys (key_hash) WHERE revoked_at IS NULL;

COMMENT ON TABLE public.api_keys IS
  'Phase 3.5: public read-only API keys. Only the sha256 hash of the key is stored; the raw key is shown once at creation and never again. A key reads only its owner affiliate''s own stats/offers — no ledger internals, no landing URLs, no admin data.';

ALTER TABLE public.api_keys ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS api_keys_select_own ON public.api_keys;
CREATE POLICY api_keys_select_own ON public.api_keys
  FOR SELECT TO authenticated
  USING (public.is_admin() OR affiliate_id = auth.uid());

-- No INSERT / UPDATE / DELETE policy for authenticated: keys are
-- created and revoked only through the RPCs below, so the raw key
-- can be minted and returned exactly once.

CREATE OR REPLACE FUNCTION public.create_api_key(p_name text DEFAULT 'API key')
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_raw  text;
  v_hash text;
  v_id   uuid;
  v_name text;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'create_api_key: sign-in required'
      USING ERRCODE = 'insufficient_privilege';
  END IF;
  v_name := NULLIF(btrim(COALESCE(p_name, '')), '');
  IF v_name IS NULL THEN v_name := 'API key'; END IF;
  v_raw := 'afk_' || encode(extensions.gen_random_bytes(24), 'hex');
  v_hash := encode(extensions.digest(v_raw, 'sha256'), 'hex');
  INSERT INTO public.api_keys (affiliate_id, name, key_prefix, key_hash)
  VALUES (auth.uid(), v_name, left(v_raw, 12), v_hash)
  RETURNING id INTO v_id;
  RETURN jsonb_build_object(
    'id', v_id,
    'name', v_name,
    'key', v_raw,
    'key_prefix', left(v_raw, 12),
    'created_at', now()
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.revoke_api_key(p_key_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_owner uuid;
BEGIN
  SELECT affiliate_id INTO v_owner FROM public.api_keys WHERE id = p_key_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'revoke_api_key: key not found'
      USING ERRCODE = 'no_data_found';
  END IF;
  IF auth.uid() IS NULL OR (v_owner <> auth.uid() AND NOT public.is_admin()) THEN
    RAISE EXCEPTION 'revoke_api_key: only the key owner or an admin may revoke it'
      USING ERRCODE = 'insufficient_privilege';
  END IF;
  UPDATE public.api_keys SET revoked_at = now()
    WHERE id = p_key_id AND revoked_at IS NULL;
  RETURN FOUND;
END;
$$;

-- Worker-side verification: proof-gated like the other tracking_*
-- RPCs. Hashes the presented key server-side, returns the owner
-- (profile id + affiliate code, so the Worker can scope the public
-- API reads to that affiliate's own rows), and stamps last_used_at.
-- Returns NULL for unknown/revoked keys.
DROP FUNCTION IF EXISTS public.tracking_verify_api_key(text, text);
CREATE OR REPLACE FUNCTION public.tracking_verify_api_key(
  p_key text,
  p_proof text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_affiliate_id   uuid;
  v_affiliate_code text;
BEGIN
  IF NOT public.np_check_proof('tracking_verify_api_key', p_proof)
     AND NOT public.is_admin() THEN
    RAISE EXCEPTION 'tracking_verify_api_key: sign-in or worker proof required'
      USING ERRCODE = 'insufficient_privilege';
  END IF;
  IF p_key IS NULL OR btrim(p_key) = '' THEN
    RETURN NULL;
  END IF;
  SELECT k.affiliate_id, ap.affiliate_code
    INTO v_affiliate_id, v_affiliate_code
    FROM public.api_keys k
    LEFT JOIN public.affiliate_profiles ap ON ap.profile_id = k.affiliate_id
    WHERE k.key_hash = encode(extensions.digest(btrim(p_key), 'sha256'), 'hex')
      AND k.revoked_at IS NULL;
  IF v_affiliate_id IS NULL THEN
    RETURN NULL;
  END IF;
  UPDATE public.api_keys SET last_used_at = now()
    WHERE affiliate_id = v_affiliate_id
      AND key_hash = encode(extensions.digest(btrim(p_key), 'sha256'), 'hex')
      AND revoked_at IS NULL;
  RETURN jsonb_build_object(
    'affiliate_id', v_affiliate_id,
    'affiliate_code', v_affiliate_code
  );
END;
$$;

-- ---------------------------------------------------------------------------
-- 5. saved_report_filters — saved report filter sets (3.3)
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.saved_report_filters (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  affiliate_id uuid NOT NULL REFERENCES public.profiles (id) ON DELETE CASCADE,
  name         text NOT NULL,
  filters      jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_saved_report_filters_affiliate
  ON public.saved_report_filters (affiliate_id, created_at DESC);

COMMENT ON TABLE public.saved_report_filters IS
  'Phase 3.3: an affiliate''s saved report filter sets (date range, offer, country, device, source). RLS owner CRUD; the Reports page reads/writes the table directly.';

ALTER TABLE public.saved_report_filters ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS saved_report_filters_owner ON public.saved_report_filters;
CREATE POLICY saved_report_filters_owner ON public.saved_report_filters
  FOR ALL TO authenticated
  USING (affiliate_id = auth.uid())
  WITH CHECK (affiliate_id = auth.uid());
