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
 *   - Countries = country pages live on the site (the sitemap build
 *     asserts exactly 195). Offers = offers in the PUBLIC catalogue
 *     (5). The LosPollos Dating Smartlink stays status 'active' in
 *     the DB for signed-in, approved affiliates, but it is not shown
 *     publicly, so it is not counted here.
 *     Guides = published posts in blog-data.ts (== RSS item count).
 */
export const STATS_PULLED_AT = '29 November 2026'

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
  { value: '195', label: 'Countries live', sub: 'a country page with local join terms for each', icon: 'compass' },
  { value: '5', label: 'Offers live', sub: 'in the public catalogue right now', icon: 'tag' },
  { value: '28', label: 'Guides published', sub: 'launch notes, guides and announcements', icon: 'file' },
  { value: '39', label: 'Clicks tracked', sub: 'written to the ledger since launch', icon: 'chart', public: false },
  { value: '12', label: 'Conversions recorded', sub: 'each one a ledger row — never edited, never deleted', icon: 'check', public: false },
]

/** Shown under the strip wherever it renders. Describes ONLY the
 *  three public counters — no clicks or conversions in it. */
export const ACTIVITY_DISCLOSURE =
  'Countries are the country pages live on this site. ' +
  'Offers are the offers in the public catalogue right now. ' +
  'Guides are the published posts on the site. ' +
  'We publish the counts exactly as they stand — no rounding up, no estimates.'
