-- ============================================================================
-- 043 — offer_human_stats(): per-offer human clicks + approved conversions
-- ============================================================================
-- Dashboard offer cards (Mobidea-style redesign, 29 Nov 2026) show a
-- Conversion Rate row: approved conversions / human clicks per offer.
-- The app cannot compute this from getClicks()/getConversions(): clicks
-- and conversions RLS hides other affiliates' rows, and the existing
-- offer_click_counts() RPC (migration 036) counts ALL clicks, bots
-- included. So this aggregate-only SECURITY DEFINER RPC follows the
-- 036/029 pattern (pinned search_path, no affiliate identity leaves
-- the DB) and returns, per ACTIVE offer only:
--   human_clicks         — clicks whose user agent passes isHumanClick
--                           (starts with "Mozilla", none of the bot /
--                           crawler / spider / facebookexternalhit /
--                           WhatsApp / headless / python / httpclient
--                           markers; a missing user agent is never
--                           human — the same rule as the homepage stats
--                           strip, win #4, and lib/data.ts isHumanClick)
--   approved_conversions — conversions with status = 'approved' only
--                           (pending/rejected/reversed never count).
-- The card shows "—" when human_clicks is 0. No eCPM exists anywhere
-- (AffiLayer tracks no impressions) and none is computed here.
-- ============================================================================

CREATE OR REPLACE FUNCTION public.offer_human_stats()
RETURNS TABLE (offer_id uuid, human_clicks bigint, approved_conversions bigint)
LANGUAGE sql
SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
  SELECT
    o.id AS offer_id,
    (SELECT count(*)::bigint
       FROM public.clicks c
      WHERE c.offer_id = o.id
        AND c.user_agent IS NOT NULL
        AND lower(c.user_agent) LIKE 'mozilla%'
        AND lower(c.user_agent) NOT LIKE '%bot%'
        AND lower(c.user_agent) NOT LIKE '%crawler%'
        AND lower(c.user_agent) NOT LIKE '%spider%'
        AND lower(c.user_agent) NOT LIKE '%facebookexternalhit%'
        AND lower(c.user_agent) NOT LIKE '%whatsapp%'
        AND lower(c.user_agent) NOT LIKE '%headless%'
        AND lower(c.user_agent) NOT LIKE '%python%'
        AND lower(c.user_agent) NOT LIKE '%httpclient%') AS human_clicks,
    (SELECT count(*)::bigint
       FROM public.conversions v
      WHERE v.offer_id = o.id
        AND v.status = 'approved') AS approved_conversions
    FROM public.offers o
   WHERE o.status = 'active';
$function$;

COMMENT ON FUNCTION public.offer_human_stats() IS
  'Dashboard offer cards (29 Nov 2026): per-offer human clicks + approved conversions for the Conversion Rate row. Aggregate only — no affiliate code, IP or click identity. Clicks/conversions RLS hides other affiliates'' rows, so the app cannot compute this from getClicks()/getConversions().';
