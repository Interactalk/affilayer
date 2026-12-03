-- 048: request-only offers (Sojib, 3 Dec 2026).
-- Paused CJ-sourced offers become visible to signed-in affiliates as
-- "Request access": they may apply, admin approves/rejects, but no
-- link counts clicks until the offer is flipped active (written
-- advertiser permission first). Public catalogue unchanged: the new
-- SELECT policy is authenticated-only and paused-only.
ALTER TABLE public.offers ADD COLUMN IF NOT EXISTS request_only boolean NOT NULL DEFAULT false;

-- Mark paused CJ-sourced rows (tracking link carries our CJ property).
UPDATE public.offers SET request_only = true
WHERE status = 'paused' AND landing_url LIKE '%click-101928483%';

DROP POLICY IF EXISTS offers_select_request_only ON public.offers;
CREATE POLICY offers_select_request_only ON public.offers
  FOR SELECT TO authenticated
  USING (request_only AND status = 'paused');

-- A request-only / non-active offer can never be promoted, even with
-- an approved application: wrap the 045 rule with an active check.
CREATE OR REPLACE FUNCTION public.affiliate_can_promote_offer(p_affiliate_id uuid, p_offer_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
  SELECT
    EXISTS (SELECT 1 FROM public.offers o
            WHERE o.id = p_offer_id AND o.status = 'active' AND NOT o.request_only)
    AND (
      EXISTS (SELECT 1 FROM public.offers o WHERE o.id = p_offer_id AND NOT o.approval_required)
      OR EXISTS (SELECT 1 FROM public.offer_applications a
                  WHERE a.offer_id = p_offer_id AND a.affiliate_id = p_affiliate_id
                    AND a.status = 'approved')
      OR EXISTS (SELECT 1 FROM public.affiliate_offer_access g
                  WHERE g.offer_id = p_offer_id AND g.affiliate_id = p_affiliate_id
                    AND g.granted)
      OR EXISTS (SELECT 1 FROM public.smartlinks s WHERE s.offer_id = p_offer_id)
      OR EXISTS (SELECT 1 FROM public.link_deliveries d
                  WHERE d.profile_id = p_affiliate_id AND d.smartlink_offer_id = p_offer_id
                    AND d.status = 'ready')
    );
$$;
REVOKE EXECUTE ON FUNCTION public.affiliate_can_promote_offer(uuid, uuid) FROM PUBLIC, anon, authenticated;
