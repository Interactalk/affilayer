-- 046_referral_credit_path.sql
-- Referral programme money path (Sojib, 2 Dec 2026): 5% of a referred
-- affiliate's approved earnings, for life.
--
-- Mechanics already live (migration 040): referral link
-- (register?ref=<code>), attribution in
-- affiliate_profiles.referred_by_affiliate_id, referral count page,
-- referral_settings.rate_bps (NULL until now), ops switch.
-- This migration adds the missing credit path:
--   * commission_ledger.entry_type: 'commission' (default, every
--     existing row) or 'referral'.
--   * The one-row-per-conversion unique index becomes
--     (conversion_id, entry_type): one commission row and at most one
--     referral row per conversion. Idempotency is preserved.
--   * tracking_record_ledger_entry is redefined for the new conflict
--     target and only ever sees 'commission' rows.
--   * A trigger credits the referrer when a commission row becomes
--     approved (insert-approved or pending -> approved): amount =
--     round(commission * rate_bps / 10000, 2), status 'approved',
--     same currency/offer/conversion. No rate set, no referrer,
--     self-referral, or a sub-cent amount = no row.
--   * If the commission is later reversed/rejected, the referral row
--     is reversed with it (while still approved/payable; a paid
--     referral row is left for manual admin correction, ledger rows
--     are immutable).
--   * referral_settings.rate_bps is set to 500 (5%).
-- Referral rows are ordinary ledger rows for the referrer, so the
-- existing balance view and payout pipeline include them unchanged.

ALTER TABLE public.commission_ledger
  ADD COLUMN IF NOT EXISTS entry_type text NOT NULL DEFAULT 'commission';

ALTER TABLE public.commission_ledger
  DROP CONSTRAINT IF EXISTS commission_ledger_entry_type_check;
ALTER TABLE public.commission_ledger
  ADD CONSTRAINT commission_ledger_entry_type_check
  CHECK (entry_type IN ('commission', 'referral'));

DROP INDEX IF EXISTS public.idx_ledger_conversion_unique;
CREATE UNIQUE INDEX IF NOT EXISTS idx_ledger_conversion_entry_unique
  ON public.commission_ledger (conversion_id, entry_type);

COMMENT ON COLUMN public.commission_ledger.entry_type IS
  'commission = the earning affiliate''s own commission; referral = 5% referral commission credited to the affiliate who referred the earner (migration 046).';

-- tracking_record_ledger_entry: same body as migration 014, scoped to
-- 'commission' rows and the new conflict target.
CREATE OR REPLACE FUNCTION public.tracking_record_ledger_entry(
  p_conversion_id uuid,
  p_affiliate_id uuid,
  p_offer_id uuid,
  p_amount numeric,
  p_currency character,
  p_proof text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_id uuid;
  v_existing jsonb;
BEGIN
  IF NOT public.np_check_proof('tracking_record_ledger_entry', p_proof)
     AND NOT public.is_admin() THEN
    RAISE EXCEPTION 'tracking_record_ledger_entry: sign-in or worker proof required'
      USING ERRCODE = 'insufficient_privilege';
  END IF;

  IF p_conversion_id IS NULL THEN
    RAISE EXCEPTION 'tracking_record_ledger_entry: conversion_id is required'
      USING ERRCODE = 'check_violation';
  END IF;
  IF p_affiliate_id IS NULL THEN
    RAISE EXCEPTION 'tracking_record_ledger_entry: affiliate_id is required'
      USING ERRCODE = 'check_violation';
  END IF;
  IF p_amount IS NULL OR p_amount < 0 OR p_amount > 10000 THEN
    RAISE EXCEPTION 'tracking_record_ledger_entry: amount % out of range 0..10000', p_amount
      USING ERRCODE = 'check_violation';
  END IF;
  IF p_currency IS NULL OR NOT (p_currency = ANY (ARRAY[
      'USD','EUR','GBP','CAD','AUD','JPY','CHF','NZD','SGD','HKD','INR',
      'BRL','MXN','ZAR','PLN','SEK','NOK','DKK','CZK','HUF','ILS','KRW',
      'TWD','THB','MYR','IDR','PHP','VND','TRY','AED','SAR'
    ])) THEN
    RAISE EXCEPTION 'tracking_record_ledger_entry: unsupported currency %', p_currency
      USING ERRCODE = 'check_violation';
  END IF;

  SELECT to_jsonb(l) INTO v_existing
    FROM (SELECT id, conversion_id FROM public.commission_ledger
          WHERE conversion_id = p_conversion_id AND entry_type = 'commission') l;
  IF v_existing IS NOT NULL THEN
    RETURN v_existing || jsonb_build_object('duplicate', true);
  END IF;

  INSERT INTO public.commission_ledger (
    conversion_id, affiliate_id, offer_id, amount, currency, status, entry_type
  ) VALUES (
    p_conversion_id, p_affiliate_id, p_offer_id, p_amount, p_currency, 'pending', 'commission'
  )
  ON CONFLICT (conversion_id, entry_type) DO NOTHING
  RETURNING id INTO v_id;

  IF v_id IS NULL THEN
    SELECT to_jsonb(l) INTO v_existing
      FROM (SELECT id, conversion_id FROM public.commission_ledger
            WHERE conversion_id = p_conversion_id AND entry_type = 'commission') l;
    RETURN v_existing || jsonb_build_object('duplicate', true);
  END IF;

  RETURN jsonb_build_object('id', v_id, 'conversion_id', p_conversion_id, 'duplicate', false);
END;
$$;

-- Referral credit / reversal trigger.
CREATE OR REPLACE FUNCTION public.referral_credit_on_ledger_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_rate_bps integer;
  v_referrer uuid;
  v_amount numeric(12, 2);
BEGIN
  IF NEW.entry_type <> 'commission' THEN
    RETURN NEW;
  END IF;

  IF NEW.status = 'approved'
     AND (TG_OP = 'INSERT' OR OLD.status IS DISTINCT FROM 'approved') THEN
    SELECT rate_bps INTO v_rate_bps FROM public.referral_settings WHERE id = 1;
    IF v_rate_bps IS NULL OR v_rate_bps <= 0 THEN
      RETURN NEW;
    END IF;
    SELECT referred_by_affiliate_id INTO v_referrer
      FROM public.affiliate_profiles
     WHERE profile_id = NEW.affiliate_id;
    IF v_referrer IS NULL OR v_referrer = NEW.affiliate_id THEN
      RETURN NEW;
    END IF;
    v_amount := round(NEW.amount * v_rate_bps / 10000.0, 2);
    IF v_amount <= 0 THEN
      RETURN NEW;
    END IF;
    INSERT INTO public.commission_ledger (
      conversion_id, affiliate_id, offer_id, amount, currency, status, entry_type, note
    ) VALUES (
      NEW.conversion_id, v_referrer, NEW.offer_id, v_amount, NEW.currency,
      'approved', 'referral', 'Referral commission'
    )
    ON CONFLICT (conversion_id, entry_type) DO NOTHING;
  ELSIF NEW.status IN ('reversed', 'rejected')
        AND TG_OP = 'UPDATE'
        AND OLD.status NOT IN ('reversed', 'rejected') THEN
    UPDATE public.commission_ledger
       SET status = 'reversed'
     WHERE conversion_id = NEW.conversion_id
       AND entry_type = 'referral'
       AND status IN ('approved', 'payable');
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_referral_credit ON public.commission_ledger;
CREATE TRIGGER trg_referral_credit
  AFTER INSERT OR UPDATE OF status ON public.commission_ledger
  FOR EACH ROW EXECUTE FUNCTION public.referral_credit_on_ledger_change();

-- Sojib's rate: 5% for life (2 Dec 2026).
UPDATE public.referral_settings SET rate_bps = 500 WHERE id = 1;
