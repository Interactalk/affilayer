-- ============================================================================
-- 044 — Telegram affiliate bot (@Affilayer_Bot)
-- ============================================================================
-- Link flow (no Telegram username is ever trusted — the dashboard shows a
-- one-time code, the affiliate sends /start <code> to the bot, the bot
-- Worker redeems it):
--   * telegram_link_codes — one-time codes, 15-minute expiry, single use.
--     The web app mints them via telegram_create_link_code() (signed-in
--     affiliate JWT only); the bot Worker redeems them via
--     telegram_redeem_link_code() (worker proof only).
--   * affiliate_profiles.telegram_chat_id (+ telegram_linked_at) — the
--     link. UNIQUE so one Telegram chat belongs to at most one affiliate.
-- Worker RPCs (all SECURITY DEFINER, pinned search_path, worker-proof
-- gated through np_check_proof — same pattern as the 012 list RPCs;
-- subjects are the function names, so a proof minted for one function
-- cannot be replayed against another):
--   telegram_redeem_link_code, telegram_get_profile, telegram_get_balance,
--   telegram_list_offers, telegram_create_ticket, telegram_unlink.
-- Balance mirrors the dashboard exactly (M-05): ledger commission on the
-- affiliate's own approved conversions only; pending earnings are the
-- same sum over pending conversions. Reversed/rejected ledger rows never
-- count. Amounts are USD (the ledger is USD-only; EUR earnings convert
-- to USD at record time).
-- telegram_list_offers returns ACTIVE offers only, mainstream only:
-- verticals starting with Adult / Dating / Gambling are never listed
-- (bot output is signed-in-only, but the public-face rule stays: adult
-- and gambling never appear in bot lists either — affiliates reach those
-- in the dashboard). No provider names leave the DB — names and
-- descriptions are already provider-free (27 Nov cleanup).
-- support_settings.telegram_bot_username is set to the live bot so the
-- NS1 ticket -> Telegram bridge has its bot to ping; telegram_bridge_enabled
-- stays false and telegram_admin_chat_id stays NULL until the support
-- admin starts the bot and their chat id is recorded (no sender code
-- reads these columns yet).
-- ============================================================================

-- ---------------------------------------------------------------------------
-- telegram_link_codes
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.telegram_link_codes (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  profile_id       uuid NOT NULL REFERENCES public.profiles (id) ON DELETE CASCADE,
  code             text NOT NULL UNIQUE,
  expires_at       timestamptz NOT NULL DEFAULT (now() + interval '15 minutes'),
  used_at          timestamptz,
  used_chat_id     text,
  created_at       timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS idx_telegram_link_codes_profile
  ON public.telegram_link_codes (profile_id, created_at DESC);
ALTER TABLE public.telegram_link_codes ENABLE ROW LEVEL SECURITY;
-- No policies: only the SECURITY DEFINER RPCs below touch this table.
-- The anon/authenticated roles can neither read codes nor insert rows.

-- ---------------------------------------------------------------------------
-- affiliate_profiles.telegram_chat_id
-- ---------------------------------------------------------------------------
ALTER TABLE public.affiliate_profiles
  ADD COLUMN IF NOT EXISTS telegram_chat_id text UNIQUE,
  ADD COLUMN IF NOT EXISTS telegram_linked_at timestamptz;

COMMENT ON COLUMN public.affiliate_profiles.telegram_chat_id IS
  'Telegram chat id linked by /start <code> via the AffiLayer bot. UNIQUE: one chat belongs to at most one affiliate. NULL until linked.';
COMMENT ON COLUMN public.affiliate_profiles.telegram_linked_at IS
  'When the Telegram link was established.';

-- ---------------------------------------------------------------------------
-- Internal: mint one 10-char link code (unambiguous alphabet, no 0/O/1/I/L).
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.telegram_mint_code()
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_alphabet text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
  v_code text := '';
  v_i int;
BEGIN
  FOR v_i IN 1..10 LOOP
    v_code := v_code || substr(v_alphabet, 1 + floor(random() * length(v_alphabet))::int, 1);
  END LOOP;
  RETURN v_code;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.telegram_mint_code() FROM PUBLIC;

-- ---------------------------------------------------------------------------
-- telegram_create_link_code() — signed-in affiliate only (JWT).
-- Expires any live code the affiliate already has, then mints a fresh
-- 10-char code valid for 15 minutes. Returns {code, expires_at}.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.telegram_create_link_code()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_code text;
  v_expires timestamptz;
  v_attempts int := 0;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'not_authenticated';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = v_uid AND p.role = 'affiliate') THEN
    RAISE EXCEPTION 'not_affiliate';
  END IF;

  -- One live code at a time: expire any the affiliate already holds.
  UPDATE public.telegram_link_codes
     SET expires_at = now()
   WHERE profile_id = v_uid AND used_at IS NULL AND expires_at > now();

  LOOP
    v_attempts := v_attempts + 1;
    IF v_attempts > 10 THEN
      RAISE EXCEPTION 'code_mint_failed';
    END IF;
    v_code := public.telegram_mint_code();
    BEGIN
      v_expires := now() + interval '15 minutes';
      INSERT INTO public.telegram_link_codes (profile_id, code, expires_at)
      VALUES (v_uid, v_code, v_expires);
      EXIT;
    EXCEPTION WHEN unique_violation THEN
      -- Collision on the code: retry with a fresh one.
      CONTINUE;
    END;
  END LOOP;

  RETURN jsonb_build_object('code', v_code, 'expires_at', v_expires);
END;
$$;

-- ---------------------------------------------------------------------------
-- telegram_redeem_link_code(p_code, p_chat_id, p_proof) — bot Worker only.
-- Marks the code used and links the chat to the affiliate. A chat already
-- linked to the SAME profile returns already_linked=true (re-tapping
-- /start is harmless); a chat linked to a DIFFERENT profile is rejected.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.telegram_redeem_link_code(
  p_code text,
  p_chat_id text,
  p_proof text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_row public.telegram_link_codes%ROWTYPE;
  v_affiliate_code text;
  v_other_profile uuid;
BEGIN
  IF NOT public.np_check_proof('telegram_redeem_link_code', p_proof) THEN
    RAISE EXCEPTION 'insufficient_privilege';
  END IF;
  IF p_code IS NULL OR btrim(p_code) = '' OR p_chat_id IS NULL OR btrim(p_chat_id) = '' THEN
    RETURN jsonb_build_object('ok', false, 'error', 'invalid_code');
  END IF;

  SELECT * INTO v_row
    FROM public.telegram_link_codes
   WHERE code = upper(btrim(p_code));

  IF NOT FOUND OR v_row.used_at IS NOT NULL OR v_row.expires_at <= now() THEN
    RETURN jsonb_build_object('ok', false, 'error', 'invalid_code');
  END IF;

  SELECT profile_id INTO v_other_profile
    FROM public.affiliate_profiles
   WHERE telegram_chat_id = btrim(p_chat_id);
  IF v_other_profile IS NOT NULL AND v_other_profile <> v_row.profile_id THEN
    RETURN jsonb_build_object('ok', false, 'error', 'chat_linked_elsewhere');
  END IF;

  SELECT affiliate_code INTO v_affiliate_code
    FROM public.affiliate_profiles
   WHERE profile_id = v_row.profile_id;

  UPDATE public.telegram_link_codes
     SET used_at = now(), used_chat_id = btrim(p_chat_id)
   WHERE id = v_row.id;

  UPDATE public.affiliate_profiles
     SET telegram_chat_id = btrim(p_chat_id),
         telegram_linked_at = now(),
         updated_at = now()
   WHERE profile_id = v_row.profile_id;

  RETURN jsonb_build_object(
    'ok', true,
    'profile_id', v_row.profile_id,
    'affiliate_code', v_affiliate_code,
    'already_linked', COALESCE(v_other_profile = v_row.profile_id, false)
  );
END;
$$;

-- ---------------------------------------------------------------------------
-- telegram_get_profile(p_chat_id, p_proof) — bot Worker only.
-- Resolves a linked chat to its affiliate. Null when not linked.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.telegram_get_profile(
  p_chat_id text,
  p_proof text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_row jsonb;
BEGIN
  IF NOT public.np_check_proof('telegram_get_profile', p_proof) THEN
    RAISE EXCEPTION 'insufficient_privilege';
  END IF;
  SELECT jsonb_build_object(
           'profile_id', ap.profile_id,
           'affiliate_code', ap.affiliate_code
         )
    INTO v_row
    FROM public.affiliate_profiles ap
   WHERE ap.telegram_chat_id = btrim(p_chat_id);
  RETURN COALESCE(v_row, 'null'::jsonb);
END;
$$;

-- ---------------------------------------------------------------------------
-- telegram_get_balance(p_chat_id, p_proof) — bot Worker only.
-- Own balance only: approved = ledger commission on the affiliate's own
-- APPROVED conversions; pending = the same over PENDING conversions.
-- Reversed/rejected ledger rows never count. USD.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.telegram_get_balance(
  p_chat_id text,
  p_proof text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_profile uuid;
  v_approved numeric(12, 2) := 0;
  v_pending numeric(12, 2) := 0;
BEGIN
  IF NOT public.np_check_proof('telegram_get_balance', p_proof) THEN
    RAISE EXCEPTION 'insufficient_privilege';
  END IF;
  SELECT profile_id INTO v_profile
    FROM public.affiliate_profiles
   WHERE telegram_chat_id = btrim(p_chat_id);
  IF v_profile IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'not_linked');
  END IF;

  SELECT COALESCE(sum(l.amount), 0) INTO v_approved
    FROM public.commission_ledger l
    JOIN public.conversions c ON c.id = l.conversion_id
   WHERE l.affiliate_id = v_profile
     AND c.status = 'approved'
     AND l.status NOT IN ('reversed', 'rejected');

  SELECT COALESCE(sum(l.amount), 0) INTO v_pending
    FROM public.commission_ledger l
    JOIN public.conversions c ON c.id = l.conversion_id
   WHERE l.affiliate_id = v_profile
     AND c.status = 'pending'
     AND l.status NOT IN ('reversed', 'rejected');

  RETURN jsonb_build_object(
    'ok', true,
    'approved_balance', v_approved,
    'pending_earnings', v_pending,
    'currency', 'USD'
  );
END;
$$;

-- ---------------------------------------------------------------------------
-- telegram_list_offers(p_chat_id, p_proof, p_limit) — bot Worker only.
-- Top ACTIVE mainstream offers: Adult / Dating / Gambling verticals are
-- never listed. Ordered best-first by payout, then rate. Includes the
-- approval flag so the bot can say when an offer needs an application.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.telegram_list_offers(
  p_chat_id text,
  p_proof text,
  p_limit integer DEFAULT 10
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_profile uuid;
  v_rows jsonb;
BEGIN
  IF NOT public.np_check_proof('telegram_list_offers', p_proof) THEN
    RAISE EXCEPTION 'insufficient_privilege';
  END IF;
  SELECT profile_id INTO v_profile
    FROM public.affiliate_profiles
   WHERE telegram_chat_id = btrim(p_chat_id);
  IF v_profile IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'not_linked');
  END IF;

  SELECT COALESCE(jsonb_agg(o), '[]'::jsonb) INTO v_rows
    FROM (
      SELECT jsonb_build_object(
               'id', o.id,
               'name', o.name,
               'payout_model', o.payout_model,
               'payout', o.payout,
               'rate_bps', o.rate_bps,
               'currency', o.currency,
               'countries', o.countries,
               'conversion_type', o.conversion_type,
               'approval_required', o.approval_required
             ) AS o
        FROM public.offers o
       WHERE o.status = 'active'
         AND (o.vertical IS NULL
              OR (o.vertical NOT ILIKE 'adult%'
                  AND o.vertical NOT ILIKE 'dating%'
                  AND o.vertical NOT ILIKE 'gambling%'))
       ORDER BY o.payout DESC NULLS LAST, o.rate_bps DESC NULLS LAST
       LIMIT LEAST(GREATEST(COALESCE(p_limit, 10), 1), 10)
    ) s;

  RETURN jsonb_build_object('ok', true, 'offers', v_rows);
END;
$$;

-- ---------------------------------------------------------------------------
-- telegram_create_ticket(p_chat_id, p_subject, p_description, p_proof)
-- — bot Worker only. Files a support ticket for the linked affiliate and
-- mirrors the opening message into support_messages, like the in-app
-- thread does. Returns the ticket id.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.telegram_create_ticket(
  p_chat_id text,
  p_subject text,
  p_description text,
  p_proof text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_profile uuid;
  v_ticket uuid;
  v_subject text;
BEGIN
  IF NOT public.np_check_proof('telegram_create_ticket', p_proof) THEN
    RAISE EXCEPTION 'insufficient_privilege';
  END IF;
  SELECT profile_id INTO v_profile
    FROM public.affiliate_profiles
   WHERE telegram_chat_id = btrim(p_chat_id);
  IF v_profile IS NULL THEN
    RETURN jsonb_build_object('ok', false, 'error', 'not_linked');
  END IF;
  IF p_description IS NULL OR btrim(p_description) = '' THEN
    RETURN jsonb_build_object('ok', false, 'error', 'empty_message');
  END IF;

  v_subject := left(COALESCE(NULLIF(btrim(p_subject), ''), btrim(p_description)), 80);

  INSERT INTO public.support_tickets (profile_id, subject, description, category, priority, status)
  VALUES (v_profile, v_subject, btrim(p_description), 'telegram', 'normal', 'open')
  RETURNING id INTO v_ticket;

  INSERT INTO public.support_messages (ticket_id, sender, body)
  VALUES (v_ticket, 'affiliate', btrim(p_description));

  RETURN jsonb_build_object('ok', true, 'ticket_id', v_ticket);
END;
$$;

-- ---------------------------------------------------------------------------
-- telegram_unlink(p_chat_id, p_proof) — bot Worker only.
-- Clears the link for this chat. Returns ok=false when nothing was linked.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.telegram_unlink(
  p_chat_id text,
  p_proof text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  v_found boolean := false;
BEGIN
  IF NOT public.np_check_proof('telegram_unlink', p_proof) THEN
    RAISE EXCEPTION 'insufficient_privilege';
  END IF;
  UPDATE public.affiliate_profiles
     SET telegram_chat_id = NULL,
         telegram_linked_at = NULL,
         updated_at = now()
   WHERE telegram_chat_id = btrim(p_chat_id)
  RETURNING true INTO v_found;
  RETURN jsonb_build_object('ok', COALESCE(v_found, false));
END;
$$;

-- ---------------------------------------------------------------------------
-- support_settings: record the live bot username. Bridge stays off until
-- the support admin starts the bot and their chat id is recorded.
-- ---------------------------------------------------------------------------
UPDATE public.support_settings
   SET telegram_bot_username = 'Affilayer_Bot'
 WHERE id = 1;
