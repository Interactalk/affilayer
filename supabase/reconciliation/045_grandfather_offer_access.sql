-- ============================================================================
-- OPTIONAL companion to migration 045 (audit 29 Nov 2026) — run BY HAND in
-- the SQL editor, NOT a migration. Decide first; nothing here runs itself.
--
-- 045 makes "On request" (approval_required) offers enforceable: an
-- affiliate without an approved application gets 403 on new clicks. Before
-- 045 nothing enforced this, so approved affiliates may be sending live
-- traffic to offers they never applied for. This file lets you review them
-- and, if you choose, record approved applications for those pairs so their
-- links keep working. Pairs created by abuse of the bypass (e.g. one test
-- click) should be left out — adjust the thresholds below.
-- ============================================================================

-- 1. PREVIEW: (affiliate, offer) pairs with recent real traffic on gated
--    offers and no approved application / grant / smartlink.
SELECT c.affiliate_id, ap.affiliate_code, c.offer_id, o.name,
       count(*) AS clicks_30d, max(c.created_at) AS last_click
  FROM public.clicks c
  JOIN public.offers o ON o.id = c.offer_id AND o.approval_required
  JOIN public.affiliate_profiles ap ON ap.profile_id = c.affiliate_id
 WHERE c.affiliate_id IS NOT NULL
   AND c.created_at >= now() - interval '30 days'
   AND NOT public.affiliate_can_promote_offer(c.affiliate_id, c.offer_id)
 GROUP BY 1, 2, 3, 4
HAVING count(*) >= 20            -- ignore one-off / test clicks
 ORDER BY clicks_30d DESC;

-- 2. GRANDFATHER (uncomment after reviewing step 1; same filters).
-- INSERT INTO public.offer_applications (offer_id, affiliate_id, status, message, reviewed_at)
-- SELECT c.offer_id, c.affiliate_id, 'approved', 'Grandfathered at 045 rollout (existing traffic)', now()
--   FROM public.clicks c
--   JOIN public.offers o ON o.id = c.offer_id AND o.approval_required
--  WHERE c.affiliate_id IS NOT NULL
--    AND c.created_at >= now() - interval '30 days'
--    AND NOT public.affiliate_can_promote_offer(c.affiliate_id, c.offer_id)
--  GROUP BY c.offer_id, c.affiliate_id
-- HAVING count(*) >= 20
-- ON CONFLICT (offer_id, affiliate_id) DO UPDATE
--   SET status = 'approved', reviewed_at = now()
--   WHERE public.offer_applications.status <> 'approved';

-- 3. Offers that should not need approval at all: open them instead.
-- UPDATE public.offers SET approval_required = false WHERE id IN ('...');
