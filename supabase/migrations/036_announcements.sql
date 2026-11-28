-- ============================================================================
-- AffiLayer — supabase/migrations/036_announcements.sql
--
-- Running-Plan Phase 2 — Activation (29 Nov 2026).
--   2.4 Announcements feed: a small admin post source + the feed the
--       affiliate dashboard reads. One table, one seed post.
--   2.2 Promo collections: "Most popular" must rank by real network-wide
--       clicks, but clicks RLS (002/030) shows an affiliate only their
--       own rows — ranking from getClicks() would be per-affiliate, not
--       network-wide. offer_click_counts() is an aggregate-only
--       SECURITY DEFINER RPC (no affiliate identity leaves the DB),
--       following the 029 RPC pattern (pinned search_path).
--
-- Seed post (2.4): states only facts already published in the in-app
-- FAQ and the Getting-started guide — the launch offer runs until
-- 25 February 2027, full rate on every offer; NordVPN and Surfshark
-- 40% of the sale, NordPass 30%, Sucuri $57.25 per sale, NOWPayments
-- 25% of the fees collected. Rates match the live offer rows
-- (rate_bps 4000 / 4000 / 3000 / 2500, Sucuri $57.25 CPA).
-- ============================================================================

-- ---------------------------------------------------------------------------
-- 1. announcements
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.announcements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL CHECK (char_length(title) > 0 AND char_length(title) <= 200),
  body text NOT NULL CHECK (char_length(body) > 0 AND char_length(body) <= 4000),
  published boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  created_by uuid REFERENCES public.profiles (id) ON DELETE SET NULL
);

COMMENT ON TABLE public.announcements IS
  'Running-Plan Phase 2 (2.4): admin announcements shown on the affiliate dashboard. Only published rows are visible to affiliates; every post must state a verified fact (real offer, payout or date).';

ALTER TABLE public.announcements ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS announcements_select ON public.announcements;
CREATE POLICY announcements_select ON public.announcements
  FOR SELECT TO authenticated
  USING (published OR public.is_admin());

DROP POLICY IF EXISTS announcements_insert_admin ON public.announcements;
CREATE POLICY announcements_insert_admin ON public.announcements
  FOR INSERT TO authenticated
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS announcements_update_admin ON public.announcements;
CREATE POLICY announcements_update_admin ON public.announcements
  FOR UPDATE TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS announcements_delete_admin ON public.announcements;
CREATE POLICY announcements_delete_admin ON public.announcements
  FOR DELETE TO authenticated
  USING (public.is_admin());

-- Seed: the one true launch fact (see header). Dated 29 Nov 2026 —
-- the day the feed ships, not the day the offer started.
INSERT INTO public.announcements (title, body)
VALUES (
  'Launch offer: the full rate on every offer until 25 February 2027',
  'Until 25 February 2027 you earn the full rate on every offer — NordVPN and Surfshark pay 40% of the sale, NordPass 30%, Sucuri $57.25 per sale, and NOWPayments 25% of the fees collected. After that date the rates on the Offers page will show the new figures. Payouts stay the same: $50 minimum, USDT (TRC20) or bank transfer, Net-30.'
)
ON CONFLICT DO NOTHING;

-- ---------------------------------------------------------------------------
-- 2. offer_click_counts() — aggregate clicks per offer, no affiliate data
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.offer_click_counts()
RETURNS TABLE (offer_id uuid, clicks bigint)
LANGUAGE sql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT c.offer_id, count(*)::bigint AS clicks
    FROM public.clicks c
   WHERE c.offer_id IS NOT NULL
   GROUP BY c.offer_id
   ORDER BY clicks DESC;
$function$;

COMMENT ON FUNCTION public.offer_click_counts() IS
  'Running-Plan Phase 2 (2.2): aggregate click counts per offer for the "Most popular" promo collection. Returns counts only — no affiliate code, IP or click identity. Clicks RLS hides other affiliates'' rows, so the app cannot compute this from getClicks().';

REVOKE ALL ON FUNCTION public.offer_click_counts() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.offer_click_counts() TO authenticated;
