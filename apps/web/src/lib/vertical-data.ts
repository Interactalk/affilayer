// Vertical landing pages (Running-Plan Phase 4.5, 29 Nov 2026).
//
// One page per vertical AffiLayer actually serves — the four verticals
// with LIVE offers in the database (verified 29 Nov 2026: 6 active
// offers; the other 95 offers are paused). No vertical is invented.
//
// Copy comes only from real offer data (names, payout models, rates,
// conversion actions, allowed traffic sources, devices) and the
// existing guides (FAQ traffic rules). No provider names, no adult
// imagery, clean and brand-safe. Nothing here states a tracking-window
// duration, and no figure is invented — rates below are the
// live offer rates already published on /offers.

export interface VerticalInfo {
  slug: string
  name: string
  tagline: string
  liveOffers: number
  intro: string
  tips: string[]
  allowedSources: string[]
  /** When the live offer stores no allowed-source list, the page says
   *  so and points at the offer page instead of inventing sources. */
  allowedSourcesNote?: string
  notAllowed: string[]
  faqs: { q: string; a: string }[]
}

const SOURCE_LABELS: Record<string, string> = {
  web: 'Websites and blogs',
  social: 'Social media',
  email: 'Email',
  search: 'Search',
  content: 'Content sites',
}

export function sourceLabel(code: string): string {
  return SOURCE_LABELS[code] ?? code
}

export const VERTICALS: VerticalInfo[] = [
  {
    slug: 'dating',
    name: 'Dating',
    tagline: 'One link, 1,000+ dating offers matched to each visitor.',
    liveOffers: 1,
    intro:
      'The Dating Smartlink is one tracking link that rotates over 1,000 dating offers and shows each visitor the best match for their country and device. You earn for each registration or subscription; payouts vary by country and offer.',
    tips: [
      'Start with the Smartlink, not a single offer — it matches each visitor to a dating offer for their country and device, so mixed traffic still converts.',
      'Send a little traffic first and watch what gets approved — scale what gets approved, not what gets clicked.',
      'Label your clicks with sub-parameters so you can see which placement brought each result.',
      'Keep creatives honest about what the visitor is signing up for — misleading creatives are banned network-wide and their results are rejected on review.',
    ],
    allowedSources: [],
    allowedSourcesNote:
      'The Smartlink stores no allowed-source list — check the offer details on its offer page before you promote it. The FAQ rule still applies: any source the offer allows and the network rules permit.',
    notAllowed: [
      'No incentivised or bot traffic, no email spam, no malware — violations can forfeit commissions.',
      'No chat traffic and no forced clicks.',
    ],
    faqs: [
      {
        q: 'How does the Dating Smartlink pick an offer?',
        a: 'It uses clear deterministic rules — the visitor’s country and device — to pick an eligible dating offer. It does not use AI optimisation and it does not guarantee earnings.',
      },
      {
        q: 'What does a result pay for?',
        a: 'A registration or a subscription, depending on the offer the visitor is matched to. Payouts vary by country and offer — the offer page shows the current terms.',
      },
      {
        q: 'Do I need approval first?',
        a: 'Yes. Every offer needs approval before you can run it — apply after you register and the team reviews your application.',
      },
    ],
  },
  {
    slug: 'vpn-security',
    name: 'VPN & Security',
    tagline: 'VPNs and a password manager — subscription sales, worldwide.',
    liveOffers: 3,
    intro:
      'Three live offers: NordVPN (40% of every new subscription sale), Surfshark (40% of every website purchase, and 60% on Antivirus and Incogni plans) and NordPass (30% of every new subscription sale). All three take desktop and mobile traffic from all countries.',
    tips: [
      'Match the product to the audience: a VPN fits privacy and travel audiences; a password manager fits security and productivity audiences.',
      'Sell the subscription, not the click — a result only counts when the visitor completes a purchase.',
      'All three offers take desktop and mobile, worldwide — but check the offer page for the current terms before you promote it.',
      'Label your clicks with sub-parameters so you can see which placement brought each sale.',
    ],
    allowedSources: ['Websites and blogs', 'Social media', 'Email', 'Search'],
    notAllowed: [
      'Fraudulent traffic, bots, misleading creatives, forced clicks and incentivised traffic are banned network-wide.',
      'No chat traffic.',
    ],
    faqs: [
      {
        q: 'What do VPN & Security offers pay for?',
        a: 'A completed subscription sale. NordVPN pays 40% of every new subscription sale, Surfshark pays 40% of every website purchase (60% on Antivirus and Incogni plans), and NordPass pays 30% of every new subscription sale.',
      },
      {
        q: 'Which devices and countries?',
        a: 'Desktop and mobile, all countries — on all three live offers. Check the offer details before you promote it; the offer page is the record both sides point to.',
      },
      {
        q: 'Do I need approval first?',
        a: 'Yes. Every offer needs approval before you can run it — apply after you register and the team reviews your application.',
      },
    ],
  },
  {
    slug: 'crypto-payments',
    name: 'Crypto Payments',
    tagline: 'A crypto payment processor for online businesses.',
    liveOffers: 1,
    intro:
      'NOWPayments is a crypto payment processor for online businesses — e-commerce, SaaS, gaming and trading platforms. You earn 25% of the profit from each referred merchant’s transaction fees, for 5 years per merchant. You cannot refer your own business.',
    tips: [
      'Target businesses that take payments online — e-commerce stores, SaaS products, gaming and trading platforms are the audiences in the offer brief.',
      'A result is a referred merchant whose transaction fees earn profit — think in merchants, not clicks.',
      'You cannot refer your own business.',
      'Label your clicks with sub-parameters so you can see which placement brought each merchant.',
    ],
    allowedSources: ['Websites and blogs', 'Social media', 'Email', 'Search', 'Content sites'],
    notAllowed: [
      'Fraudulent traffic, bots, misleading creatives, forced clicks and incentivised traffic are banned network-wide.',
      'No chat traffic. Do not refer your own business.',
    ],
    faqs: [
      {
        q: 'What does the Crypto Payments offer pay for?',
        a: '25% of the profit from each referred merchant’s transaction fees, for 5 years per merchant.',
      },
      {
        q: 'Who is the audience?',
        a: 'Online businesses that take payments — e-commerce, SaaS, gaming and trading platforms.',
      },
      {
        q: 'Can I refer my own business?',
        a: 'No. You cannot refer your own business.',
      },
    ],
  },
  {
    slug: 'web-security',
    name: 'Web Security',
    tagline: 'Website security — a fixed payout per sale.',
    liveOffers: 1,
    intro:
      'Sucuri is a website security platform. You earn $57.25 for each sale. It takes desktop and mobile traffic from all countries.',
    tips: [
      'Target site owners — anyone running a website that needs security is the audience in the offer brief.',
      'A result is a completed sale: $57.25 per sale.',
      'Desktop and mobile, all countries — but check the offer page for the current terms before you promote it.',
      'Label your clicks with sub-parameters so you can see which placement brought each sale.',
    ],
    allowedSources: ['Websites and blogs', 'Social media', 'Email', 'Search'],
    notAllowed: [
      'Fraudulent traffic, bots, misleading creatives, forced clicks and incentivised traffic are banned network-wide.',
      'No chat traffic.',
    ],
    faqs: [
      {
        q: 'What does the Web Security offer pay for?',
        a: 'A completed sale — $57.25 per sale.',
      },
      {
        q: 'Which devices and countries?',
        a: 'Desktop and mobile, all countries. Check the offer details before you promote it; the offer page is the record both sides point to.',
      },
      {
        q: 'Do I need approval first?',
        a: 'Yes. Every offer needs approval before you can run it — apply after you register and the team reviews your application.',
      },
    ],
  },
]

export function verticalBySlug(slug: string): VerticalInfo | undefined {
  return VERTICALS.find((v) => v.slug === slug)
}
