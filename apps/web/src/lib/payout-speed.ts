/**
 * Payout settlement speed per offer, derived from the stored landing URL
 * with the same markers the tracking Worker uses
 * (services/tracking-worker/src/index.ts: isCjLandingUrl,
 * isLospollosLandingUrl, isMobideaLandingUrl).
 *
 * Verified provider terms, 29 Nov 2026:
 * - LosPollos: weekly, every Tuesday, no hold, $100 min to the network
 *   (account check, 29 Nov).
 * - Mobidea: weekly, paid Wednesdays — requests by Monday midnight are
 *   paid the same Wednesday — €50 min (mobidea.com/affiliates).
 * - CJ: commissions lock on the 10th of the month after the sale
 *   (standard cycle; some advertisers use a custom 7–60 day lock),
 *   close ~13th/22nd, paid ~20th and ~28th (junction.cj.com).
 *   Measured from the affiliate's Net-30 payable date, that is up to
 *   about a month of extra wait — hence "up to a month".
 * Anything else (direct programmes, unknown links) is unverified, so
 * the slow wording is the honest default.
 *
 * Affiliate-facing copy must never name the provider — it says
 * "weekly" or "up to a month" and names the category (VPN and
 * software offers) instead. Admin-only views may name providers.
 */
export type PayoutSpeed = 'weekly' | 'up-to-a-month'

export function offerPayoutSpeed(landingUrl: string | null | undefined): PayoutSpeed {
  const url = landingUrl ?? ''
  // Fast settlers: the LosPollos smartlink domain, and Mobidea
  // tracking links (pub_id 299169 is our Mobidea publisher id).
  if (/kissableheart\.org/.test(url)) return 'weekly'
  if (/[?&]pub_click_id=/.test(url) && /[?&]pub_id=299169/.test(url)) return 'weekly'
  // Everything else settles slow: CJ links (/click-101928483-<id>),
  // direct programmes and anything unverified.
  return 'up-to-a-month'
}
