-- ============================================================================
-- 045 access gates — local DB test (run via supabase/tests/local/run.sh).
-- Role switching mimics PostgREST: SET ROLE anon|authenticated plus the
-- request.jwt.claims GUC that auth.uid()/auth.role() read.
-- ============================================================================
\set QUIET on
SET client_min_messages = notice;

CREATE SCHEMA IF NOT EXISTS tst;
GRANT USAGE ON SCHEMA tst TO anon, authenticated;

CREATE OR REPLACE FUNCTION tst.expect_error(p_sql text, p_state text, p_label text, p_msg text DEFAULT NULL)
RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  BEGIN
    EXECUTE p_sql;
  EXCEPTION WHEN OTHERS THEN
    IF (p_state IS NULL OR SQLSTATE = p_state) AND (p_msg IS NULL OR SQLERRM ILIKE '%' || p_msg || '%') THEN
      RAISE NOTICE 'ok   %', p_label;
      RETURN;
    END IF;
    RAISE EXCEPTION 'FAIL %: expected % / "%", got % (%)', p_label, p_state, p_msg, SQLSTATE, SQLERRM;
  END;
  RAISE EXCEPTION 'FAIL %: no error raised', p_label;
END $$;

CREATE OR REPLACE FUNCTION tst.ok(p_cond boolean, p_label text)
RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF COALESCE(p_cond, false) THEN RAISE NOTICE 'ok   %', p_label;
  ELSE RAISE EXCEPTION 'FAIL %', p_label; END IF;
END $$;

CREATE OR REPLACE FUNCTION tst.as_role(p_role text, p_uid uuid)
RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  PERFORM set_config('request.jwt.claims',
    CASE WHEN p_uid IS NULL THEN json_build_object('role', p_role)::text
         ELSE json_build_object('role', p_role, 'sub', p_uid)::text END, false);
END $$;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA tst TO anon, authenticated;

-- ---------------------------------------------------------------------------
-- Fixtures (as postgres)
-- ---------------------------------------------------------------------------
INSERT INTO public.worker_secrets (key, value) VALUES ('np_ipn_proof', 'test-proof-secret')
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value;
INSERT INTO public.organizations (id, name, slug, type, status)
VALUES ('0a000000-0000-4000-8000-000000000001', 'Test Adv', 'test-adv', 'advertiser', 'active');

INSERT INTO auth.users (id, email, raw_user_meta_data) VALUES
  ('0b000000-0000-4000-8000-000000000001', 'admin@test.local', '{"full_name":"Admin"}'),
  ('0b000000-0000-4000-8000-000000000002', 'aff1@test.local',  '{"full_name":"Aff One"}'),
  ('0b000000-0000-4000-8000-000000000003', 'aff2@test.local',  '{"full_name":"Aff Two"}'),
  ('0b000000-0000-4000-8000-000000000004', 'adv@test.local',
   '{"full_name":"Adv","role":"advertiser","company":"Acme","website":"https://acme.test","terms_accepted_at":"2026-11-29T15:00:00Z","terms_version":"2026-11-12"}');
UPDATE public.profiles SET role = 'super_admin', status = 'approved' WHERE id = '0b000000-0000-4000-8000-000000000001';
UPDATE public.profiles SET status = 'approved' WHERE id = '0b000000-0000-4000-8000-000000000002';

INSERT INTO public.offers (id, organization_id, name, payout_model, payout, landing_url, approval_required, status) VALUES
  ('0c000000-0000-4000-8000-000000000001', '0a000000-0000-4000-8000-000000000001', 'Gated offer', 'CPA', 5, 'https://example.test/g', true,  'active'),
  ('0c000000-0000-4000-8000-000000000002', '0a000000-0000-4000-8000-000000000001', 'Open offer',  'CPA', 5, 'https://example.test/o', false, 'active'),
  ('0c000000-0000-4000-8000-000000000003', '0a000000-0000-4000-8000-000000000001', 'Smartlink',   'CPA', 0, 'https://example.test/s', true,  'active');
INSERT INTO public.smartlinks (code, offer_id) VALUES ('test-smart', '0c000000-0000-4000-8000-000000000003');

CREATE OR REPLACE FUNCTION tst.click(p_code text, p_offer uuid) RETURNS jsonb LANGUAGE sql AS $$
  SELECT public.tracking_record_click(
    'clk_' || replace(gen_random_uuid()::text, '-', ''), p_code, p_offer,
    NULL, 'test-agent', NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, NULL, false,
    encode(extensions.hmac('tracking_record_click', 'test-proof-secret', 'sha256'), 'hex'));
$$;
GRANT EXECUTE ON FUNCTION tst.click(text, uuid) TO anon, authenticated;

SELECT affiliate_code AS aff1_code FROM public.affiliate_profiles
 WHERE profile_id = '0b000000-0000-4000-8000-000000000002' \gset

-- ---------------------------------------------------------------------------
-- §1 H5: admin RPCs reject anon and non-admins; admins pass the gate
-- ---------------------------------------------------------------------------
SET ROLE anon; SELECT tst.as_role('anon', NULL);
SELECT tst.expect_error($$SELECT public.decide_held_conversion('00000000-0000-0000-0000-000000000000', 'approved', NULL, NULL)$$, '42501', 'H5 anon: decide_held_conversion rejected');
SELECT tst.expect_error($$SELECT public.run_auto_approval_check('00000000-0000-0000-0000-000000000000')$$, '42501', 'H5 anon: run_auto_approval_check rejected');
SELECT tst.expect_error($$SELECT public.retry_link_delivery('00000000-0000-0000-0000-000000000000')$$, '42501', 'H5 anon: retry_link_delivery rejected');
SELECT tst.expect_error($$SELECT public.run_auto_approval_check_internal('00000000-0000-0000-0000-000000000000')$$, '42501', '§2 anon: run_auto_approval_check_internal not executable');
SELECT tst.expect_error($$SELECT public.ensure_link_delivery('00000000-0000-0000-0000-000000000000', 'retry', NULL)$$, '42501', '§2 anon: ensure_link_delivery not executable');
SELECT tst.expect_error($$SELECT public.offer_click_counts()$$, '42501', 'M4 anon: offer_click_counts not executable');
SELECT tst.expect_error($$SELECT public.offer_human_stats()$$, '42501', 'M4 anon: offer_human_stats not executable');
RESET ROLE;

SET ROLE authenticated; SELECT tst.as_role('authenticated', '0b000000-0000-4000-8000-000000000002');
SELECT tst.expect_error($$SELECT public.decide_held_conversion('00000000-0000-0000-0000-000000000000', 'approved', NULL, NULL)$$, '42501', 'H5 affiliate: decide_held_conversion rejected');
SELECT tst.expect_error($$SELECT public.run_auto_approval_check('0b000000-0000-4000-8000-000000000003')$$, '42501', 'H5 affiliate: run_auto_approval_check rejected');
SELECT tst.expect_error($$SELECT public.retry_link_delivery('0b000000-0000-4000-8000-000000000003')$$, '42501', 'H5 affiliate: retry_link_delivery rejected');
SELECT tst.ok((SELECT count(*) >= 0 FROM public.offer_human_stats()), 'M4 signed-in user can still read offer stats');
RESET ROLE;

SET ROLE authenticated; SELECT tst.as_role('authenticated', '0b000000-0000-4000-8000-000000000001');
SELECT tst.expect_error($$SELECT public.decide_held_conversion('00000000-0000-0000-0000-000000000000', 'approved', NULL, NULL)$$, 'P0002', 'H5 admin: decide_held_conversion passes the gate (not found)');
SELECT tst.ok((SELECT public.run_auto_approval_check('0b000000-0000-4000-8000-000000000003') IS NOT NULL), 'H5 admin: run_auto_approval_check runs');
SELECT tst.ok((SELECT public.retry_link_delivery('0b000000-0000-4000-8000-000000000002') IS NOT NULL), 'H5 admin: retry_link_delivery runs');
RESET ROLE;

-- Static guard: no SECURITY DEFINER function keeps the weak gate.
SELECT tst.ok(NOT EXISTS (
  SELECT 1 FROM pg_proc p JOIN pg_namespace n ON n.oid = p.pronamespace
   WHERE n.nspname = 'public' AND p.prokind = 'f' AND p.prosecdef
     AND has_function_privilege('anon', p.oid, 'EXECUTE')
     AND pg_get_functiondef(p.oid) ~* 'auth\.uid\(\)\s+IS\s+NOT\s+NULL\s+AND\s+NOT\s+(public\.)?is_admin'),
  'H5 static: no anon-executable SECURITY DEFINER function uses "auth.uid() IS NOT NULL AND NOT is_admin()"');

-- ---------------------------------------------------------------------------
-- §3 H4: manual approval mode; the confirmation trigger still scores
-- ---------------------------------------------------------------------------
SELECT tst.ok((SELECT NOT auto_approve_enabled AND mode = 'review' FROM public.auto_approval_settings WHERE id = 1), 'H4 approval mode is manual review');
UPDATE auth.users SET email_confirmed_at = now() WHERE id = '0b000000-0000-4000-8000-000000000003';
SELECT tst.ok((SELECT status = 'pending' FROM public.profiles WHERE id = '0b000000-0000-4000-8000-000000000003'), 'H4 confirmed signup stays pending (no auto-approval)');
SELECT tst.ok(EXISTS (SELECT 1 FROM public.auto_approval_checks WHERE profile_id = '0b000000-0000-4000-8000-000000000003'), 'H4 confirmation trigger still runs the scoring check (internal path)');
UPDATE auth.users SET email_confirmed_at = now() WHERE id = '0b000000-0000-4000-8000-000000000004';
SELECT tst.ok(NOT EXISTS (SELECT 1 FROM public.auto_approval_checks WHERE profile_id = '0b000000-0000-4000-8000-000000000004'), 'M8 advertiser request is never auto-checked as an affiliate');

-- ---------------------------------------------------------------------------
-- §4 H3: "On request" offers enforced at click recording
-- ---------------------------------------------------------------------------
SET ROLE anon; SELECT tst.as_role('anon', NULL);
SELECT tst.expect_error(format($$SELECT tst.click(%L, '0c000000-0000-4000-8000-000000000001')$$, :'aff1_code'), '42501', 'H3 click on gated offer without approval rejected', 'affiliate not approved for offer');
SELECT tst.ok((tst.click(:'aff1_code', '0c000000-0000-4000-8000-000000000002') ->> 'duplicate') = 'false', 'H3 click on open offer recorded');
SELECT tst.ok((tst.click(:'aff1_code', '0c000000-0000-4000-8000-000000000003') ->> 'duplicate') = 'false', 'H3 click on network smartlink offer recorded');
SELECT tst.ok((tst.click('smartlink', '0c000000-0000-4000-8000-000000000001') ->> 'duplicate') = 'false', 'H3 bare SmartLink sentinel click unaffected');
RESET ROLE;

-- Self-approval attempt: the affiliate inserts status='approved'.
SET ROLE authenticated; SELECT tst.as_role('authenticated', '0b000000-0000-4000-8000-000000000002');
INSERT INTO public.offer_applications (offer_id, affiliate_id, status)
VALUES ('0c000000-0000-4000-8000-000000000001', '0b000000-0000-4000-8000-000000000002', 'approved');
RESET ROLE;
SELECT tst.ok((SELECT status = 'pending' FROM public.offer_applications WHERE offer_id = '0c000000-0000-4000-8000-000000000001' AND affiliate_id = '0b000000-0000-4000-8000-000000000002'), 'H3 self-inserted "approved" application lands as pending');
SET ROLE anon; SELECT tst.as_role('anon', NULL);
SELECT tst.expect_error(format($$SELECT tst.click(%L, '0c000000-0000-4000-8000-000000000001')$$, :'aff1_code'), '42501', 'H3 pending application still cannot earn clicks', 'affiliate not approved for offer');
RESET ROLE;
SET ROLE anon; SELECT tst.as_role('anon', NULL);
SELECT tst.expect_error($$SELECT public.affiliate_can_promote_offer('0b000000-0000-4000-8000-000000000002', '0c000000-0000-4000-8000-000000000001')$$, '42501', 'H3 anon: affiliate_can_promote_offer not executable');
SELECT tst.expect_error($$SELECT public.can_promote_offer('0c000000-0000-4000-8000-000000000001')$$, '42501', 'H3 anon: can_promote_offer not executable');
RESET ROLE;
SET ROLE authenticated; SELECT tst.as_role('authenticated', '0b000000-0000-4000-8000-000000000002');
SELECT tst.expect_error($$SELECT public.affiliate_can_promote_offer('0b000000-0000-4000-8000-000000000001', '0c000000-0000-4000-8000-000000000001')$$, '42501', 'H3 user cannot probe another affiliate''s access');
SELECT tst.ok(NOT public.can_promote_offer('0c000000-0000-4000-8000-000000000001'), 'H3 can_promote_offer: pending -> false (UI hides the link)');
SELECT tst.ok(public.can_promote_offer('0c000000-0000-4000-8000-000000000002'), 'H3 can_promote_offer: open offer -> true');
RESET ROLE;
-- Reviewer approves -> clicks allowed.
UPDATE public.offer_applications SET status = 'approved'
 WHERE offer_id = '0c000000-0000-4000-8000-000000000001' AND affiliate_id = '0b000000-0000-4000-8000-000000000002';
SET ROLE anon; SELECT tst.as_role('anon', NULL);
SELECT tst.ok((tst.click(:'aff1_code', '0c000000-0000-4000-8000-000000000001') ->> 'duplicate') = 'false', 'H3 click allowed after approval');
RESET ROLE;
SET ROLE authenticated; SELECT tst.as_role('authenticated', '0b000000-0000-4000-8000-000000000002');
SELECT tst.ok(public.can_promote_offer('0c000000-0000-4000-8000-000000000001'), 'H3 can_promote_offer: approved -> true');
RESET ROLE;
-- Kill switch.
UPDATE public.offer_applications SET status = 'rejected'
 WHERE offer_id = '0c000000-0000-4000-8000-000000000001' AND affiliate_id = '0b000000-0000-4000-8000-000000000002';
UPDATE public.ops_switches SET enabled = false WHERE key = 'offer_approval_gate';
SET ROLE anon; SELECT tst.as_role('anon', NULL);
SELECT tst.ok((tst.click(:'aff1_code', '0c000000-0000-4000-8000-000000000001') ->> 'duplicate') = 'false', 'H3 kill switch off lets clicks through');
RESET ROLE;
UPDATE public.ops_switches SET enabled = true WHERE key = 'offer_approval_gate';

-- ---------------------------------------------------------------------------
-- §5 M9: minimum payout + balance
-- ---------------------------------------------------------------------------
INSERT INTO public.commission_ledger (affiliate_id, offer_id, amount, currency, status)
VALUES ('0b000000-0000-4000-8000-000000000002', '0c000000-0000-4000-8000-000000000002', 100, 'USD', 'approved');
SET ROLE authenticated; SELECT tst.as_role('authenticated', '0b000000-0000-4000-8000-000000000002');
SELECT tst.expect_error($$INSERT INTO public.payout_requests (affiliate_id, amount, currency) VALUES ('0b000000-0000-4000-8000-000000000002', 0.01, 'USD')$$, '23514', 'M9 $0.01 payout request rejected', 'minimum payout');
INSERT INTO public.payout_requests (affiliate_id, amount, currency) VALUES ('0b000000-0000-4000-8000-000000000002', 60, 'USD');
SELECT tst.ok(true, 'M9 $60 request within a $100 approved balance accepted');
SELECT tst.expect_error($$INSERT INTO public.payout_requests (affiliate_id, amount, currency) VALUES ('0b000000-0000-4000-8000-000000000002', 60, 'USD')$$, '23514', 'M9 second $60 request exceeds the remaining balance', 'exceeds');
RESET ROLE;

-- ---------------------------------------------------------------------------
-- §6 M1: frozen identity columns
-- ---------------------------------------------------------------------------
SET ROLE authenticated; SELECT tst.as_role('authenticated', '0b000000-0000-4000-8000-000000000002');
SELECT tst.expect_error($$UPDATE public.profiles SET email = 'victim@test.local' WHERE id = '0b000000-0000-4000-8000-000000000002'$$, '42501', 'M1 user cannot rewrite own profiles.email');
SELECT tst.expect_error($$UPDATE public.affiliate_profiles SET affiliate_code = 'AFF-VANITY' WHERE profile_id = '0b000000-0000-4000-8000-000000000002'$$, '42501', 'M1 user cannot rename own affiliate code');
SELECT tst.expect_error($$UPDATE public.affiliate_profiles SET referred_by_code = 'AFF-XXXXXX' WHERE profile_id = '0b000000-0000-4000-8000-000000000002'$$, '42501', 'M1 user cannot self-assign a referrer');
SELECT tst.expect_error($$UPDATE public.affiliate_profiles SET telegram_chat_id = '12345' WHERE profile_id = '0b000000-0000-4000-8000-000000000002'$$, '42501', 'M1 user cannot set own Telegram chat id');
UPDATE public.profiles SET full_name = 'Aff Renamed' WHERE id = '0b000000-0000-4000-8000-000000000002';
UPDATE public.affiliate_profiles SET payment_details = '{"x":1}'::jsonb WHERE profile_id = '0b000000-0000-4000-8000-000000000002';
RESET ROLE;
SELECT tst.ok((SELECT full_name = 'Aff Renamed' FROM public.profiles WHERE id = '0b000000-0000-4000-8000-000000000002'), 'M1 ordinary profile edits still work (full_name)');
SELECT tst.ok((SELECT payment_details = '{"x":1}'::jsonb FROM public.affiliate_profiles WHERE profile_id = '0b000000-0000-4000-8000-000000000002'), 'M1 ordinary affiliate edits still work (payment_details)');
SET ROLE authenticated; SELECT tst.as_role('authenticated', '0b000000-0000-4000-8000-000000000001');
UPDATE public.affiliate_profiles SET referred_by_code = NULL WHERE profile_id = '0b000000-0000-4000-8000-000000000002';
RESET ROLE;
SELECT tst.ok(true, 'M1 admin can still edit frozen columns');

-- ---------------------------------------------------------------------------
-- §7 M8: sign-up record
-- ---------------------------------------------------------------------------
SELECT tst.ok((SELECT role = 'affiliate' AND requested_role = 'advertiser' AND status = 'pending'
                 AND signup_details ->> 'company' = 'Acme' AND terms_version = '2026-11-12'
                 AND terms_accepted_at IS NOT NULL
               FROM public.profiles WHERE id = '0b000000-0000-4000-8000-000000000004'),
  'M8 advertiser sign-up recorded as a request (role stays affiliate, pending) with consent');
SELECT tst.ok((SELECT requested_role = 'affiliate' FROM public.profiles WHERE id = '0b000000-0000-4000-8000-000000000002'), 'M8 affiliate sign-up recorded as affiliate');

\echo 045 access-gate tests finished
