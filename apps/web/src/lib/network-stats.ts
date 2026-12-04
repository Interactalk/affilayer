/**
 * Network activity — REAL counts from the production database.
 *
 * Pulled READ-ONLY from Supabase (pooler, direct SQL) on STATS_PULLED_AT.
 * These numbers are baked in at build time; they are not fetched live.
 *
 * APPLY RULE (see APPLY.md in the credibility package):
 *   Re-pull every count on the day this file is applied or the site is
 *   rebuilt, and update STATS_PULLED_AT with the new date. The pull
 *   script is ~/workspace/work/affi-stats-pull.py (read-only).
 *
 * HONESTY RULES baked into the labels:
 *   - "Clicks tracked" / "Conversions recorded" are ledger totals — the
 *     same rows the forensic audits check. They include AffiLayer's
 *     own published end-to-end verification traffic from the audit
 *     programme (house + labelled test accounts). They are KEPT in
 *     this file (values + pull rule) but flagged public: false, so no
 *     public page shows them until the numbers are strong enough to
 *     show again (29 Nov 2026: hidden from public display on Sojib's
 *     call — the small totals hurt us publicly right now). They stay
 *     in the ledger, in admin views and in the daily stats refresh;
 *     never fake them, never zero them. The public disclosure below
 *     describes ONLY the three public counters — no clicks or
 *     conversions in it.
 *   - BOT FILTER (win #4, 29 Nov 2026): clicks count real browser visits
 *     only — user_agent starts with "Mozilla" and contains no bot /
 *     crawler / spider / facebookexternalhit / WhatsApp / headless /
 *     python / httpclient marker. Conversions count ledger rows whose
 *     status is not 'reversed'. See ~/workspace/work/affi-stats-pull.py
 *     and the daily refresh script for the exact rule.
 *   - Registered accounts are deliberately NOT published here: the raw
 *     count (8 on 13 Nov 2026) is mostly operator/test accounts plus
 *     one pending organic signup, so any "members" figure would
 *     mislead. Revisit only when external accounts are the majority.
 *   - Countries = entries in geo-data.ts COUNTRIES (195); the /geo/:code
 *     route serves a page for each one (12 SEO countries prerendered
 *     and in the sitemap, the rest render client-side). Each page shows
 *     that country's facts (region, currency, languages) and the join
 *     steps — written intros only on the featured countries.
 *   - Offers = the PUBLIC catalogue: active offers minus Adult, Dating
 *     and Gambling (in-app only) — 116 on 29 Nov 2026. The 5 'Testi'
 *     placeholder-named offers are paused, so they are out of both
 *     counts already. The network total is 129 active; the strip
 *     shows only what a visitor can count on the /offers page.
 *   - Guides = ALL published posts in blog-data.ts (24 Guides + 7
 *     AdTech Insights + 3 Launch Notes = 34, == RSS item count).
 */
export const STATS_PULLED_AT = '4 December 2026'

/** Offer counts — the ONE place they live (audit FM5, 29 Nov 2026: the
 *  homepage, /offers and the dashboard disagreed). `publicCatalogue` is
 *  active offers minus Adult / Dating / Gambling (in-app only);
 *  `network` is every active offer. Re-pull both with the other stats
 *  and every page that quotes a count follows. */
export const OFFER_COUNTS = { network: 318, publicCatalogue: 117 } as const

export interface NetworkStat {
  value: string
  label: string
  sub: string
  icon: 'compass' | 'tag' | 'file' | 'chart' | 'check'
  /** False = kept in this file and in the ledger, but shown nowhere
   *  public until the number is strong enough to show again. */
  public?: boolean
}

export const NETWORK_STATS: NetworkStat[] = [
  { value: '12', label: 'Country guides', sub: 'featured country pages with local facts and join steps', icon: 'compass' },
  { value: String(OFFER_COUNTS.publicCatalogue), label: 'Offers live', sub: 'in the public catalogue right now', icon: 'tag' },
  { value: '37', label: 'Guides published', sub: 'guides, launch notes and insights on the site', icon: 'file' },
  { value: '228', label: 'Clicks tracked', sub: 'written to the ledger since launch', icon: 'chart', public: false },
  { value: '15', label: 'Conversions recorded', sub: 'each one a ledger row — never edited, never deleted', icon: 'check', public: false },
]

/** Shown under the strip wherever it renders. Describes ONLY the
 *  three public counters — no clicks or conversions in it. */
export const ACTIVITY_DISCLOSURE =
  'Country guides are the featured country pages live on this site; affiliates can join from most countries, and each offer shows the countries it accepts. ' +
  'Offers are the live offers in the public catalogue right now. ' +
  'Guides are the published posts on the site. ' +
  'We publish the counts exactly as they stand — no rounding up, no estimates.'
