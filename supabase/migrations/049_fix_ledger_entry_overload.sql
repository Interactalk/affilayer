-- 049_fix_ledger_entry_overload.sql
-- P0-1 corrective migration (master forensic audit, 4 Dec 2026).
--
-- Root cause: migration 032 replaced the 6-arg
-- tracking_record_ledger_entry with a 7-arg version (adds p_note),
-- which the tracking Worker calls (services/tracking-worker/src/
-- supabase-store.ts recordLedgerEntry sends p_note + p_proof).
-- Migration 046 then changed the ledger unique index from
-- (conversion_id) to (conversion_id, entry_type) and redefined
-- tracking_record_ledger_entry for the new conflict target -- but it
-- redefined the OLD 6-arg signature, creating a second overload and
-- leaving the Worker's 7-arg function with
-- ON CONFLICT (conversion_id), which no longer matches any unique
-- index. Every Worker ledger insert therefore fails with
-- SQLSTATE 42P10 ("there is no unique or exclusion constraint
-- matching the ON CONFLICT specification").
--
-- Fix, in an order that is safe even if applied non-transactionally:
--   1. Redefine the 7-arg function: same auth/validation as 032/046,
--      duplicate lookup scoped to entry_type = 'commission', insert
--      sets entry_type = 'commission' and preserves p_note, conflict
--      target (conversion_id, entry_type).
--   2. Drop the now-redundant 6-arg overload. Callers that omit
--      p_note (named or positional, 6 args) resolve to the 7-arg
--      function via its defaults, so no call-site change is needed.
--      The only in-DB caller, record_provider_credit, already passes
--      p_note by name and therefore already targets the 7-arg form.
-- No ledger rows are read for update, backfilled, or modified.
-- Referral rows (entry_type = 'referral', migration 046 trigger)
-- are untouched and can coexist with the commission row.

-- Preflight: fail loudly rather than half-apply if 046 is absent.
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_indexes
     WHERE schemaname = 'public'
       AND tablename = 'commission_ledger'
       AND indexname = 'idx_ledger_conversion_entry_unique'
  ) THEN
    RAISE EXCEPTION '049 preflight: idx_ledger_conversion_entry_unique missing; apply migration 046 first';
  END IF;
  IF NOT EXISTS (
    SELECT 1 FROM information_schema.columns
     WHERE table_schema = 'public'
       AND table_name = 'commission_ledger'
       AND column_name = 'entry_type'
  ) THEN
    RAISE EXCEPTION '049 preflight: commission_ledger.entry_type missing; apply migration 046 first';
  END IF;
END;
$$;

-- 1. The Worker's function, corrected. CREATE OR REPLACE preserves
--    the existing ACL (public/anon/authenticated/service_role
--    EXECUTE, gated inside by worker proof or admin JWT).
CREATE OR REPLACE FUNCTION public.tracking_record_ledger_entry(
  p_conversion_id uuid,
  p_affiliate_id uuid,
  p_offer_id uuid,
  p_amount numeric,
  p_currency character,
  p_proof text DEFAULT NULL,
  p_note text DEFAULT NULL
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

  -- Idempotency is per (conversion, entry_type): an existing
  -- referral row must never mask a missing commission row.
  SELECT to_jsonb(l) INTO v_existing
    FROM (SELECT id, conversion_id FROM public.commission_ledger
          WHERE conversion_id = p_conversion_id
            AND entry_type = 'commission') l;
  IF v_existing IS NOT NULL THEN
    RETURN v_existing || jsonb_build_object('duplicate', true);
  END IF;

  INSERT INTO public.commission_ledger (
    conversion_id, affiliate_id, offer_id, amount, currency, status, entry_type, note
  ) VALUES (
    p_conversion_id, p_affiliate_id, p_offer_id, p_amount, p_currency,
    'pending', 'commission', p_note
  )
  ON CONFLICT (conversion_id, entry_type) DO NOTHING
  RETURNING id INTO v_id;

  IF v_id IS NULL THEN
    SELECT to_jsonb(l) INTO v_existing
      FROM (SELECT id, conversion_id FROM public.commission_ledger
            WHERE conversion_id = p_conversion_id
              AND entry_type = 'commission') l;
    RETURN v_existing || jsonb_build_object('duplicate', true);
  END IF;

  RETURN jsonb_build_object('id', v_id, 'conversion_id', p_conversion_id, 'duplicate', false);
END;
$$;

-- 2. Remove the duplicate overload created by migration 046.
DROP FUNCTION IF EXISTS public.tracking_record_ledger_entry(uuid, uuid, uuid, numeric, character, text);

-- Postflight: exactly one overload remains and it carries the
-- corrected conflict target.
DO $$
DECLARE
  v_count integer;
  v_body text;
BEGIN
  SELECT count(*), min(pg_get_functiondef(p.oid))
    INTO v_count, v_body
    FROM pg_proc p
    JOIN pg_namespace n ON n.oid = p.pronamespace
   WHERE n.nspname = 'public'
     AND p.proname = 'tracking_record_ledger_entry';
  IF v_count <> 1 THEN
    RAISE EXCEPTION '049 postflight: expected 1 tracking_record_ledger_entry overload, found %', v_count;
  END IF;
  IF v_body NOT LIKE '%ON CONFLICT (conversion_id, entry_type)%' THEN
    RAISE EXCEPTION '049 postflight: corrected conflict target not present in function body';
  END IF;
END;
$$;
