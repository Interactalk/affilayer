// Vertical landing pages (Running-Plan Phase 4.5, 29 Nov 2026).
//
// One page per public vertical AffiLayer serves — the verticals with
// live offers in the public catalogue. No vertical is invented, and
// in-app-only categories never get a public page here (3 Dec 2026).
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
