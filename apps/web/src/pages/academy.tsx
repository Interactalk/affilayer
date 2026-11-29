import { useRef } from 'react'
import { Link } from 'react-router-dom'
import { PublicLayout, Reveal, Slogan } from '../components/layout'
import { formatPostDate, publishedPosts, readingTime } from '../lib/blog-data'
import type { Post } from '../lib/blog-data'

/** AffiLayer Academy — the learning hub at /academy.
 *
 * One post, two doors: the same posts that live under /blog are curated
 * here into sections and Learning Paths. No post is duplicated, and no
 * section is listed until it has a real article in it — Case Studies
 * and Deals stay unpublished until a real story or a real partner deal
 * exists (see the plan: affilayer-academy-deep-dive-2026-11-29.md).
 *
 * Learning Paths are ordered playlists of EXISTING posts only — zero new
 * articles. Read times come from readingTime(), the same helper the blog
 * uses, so the totals are computed from the posts themselves.
 *
 * The verticals carousel is PUBLIC and therefore mainstream only: VPN &
 * Security, Crypto Payments, Web Security (live vertical pages), plus
 * Finance and E-commerce as honestly-labelled Coming soon cards (both
 * appear as coming-soon cards on /offers). Dating and Gambling are
 * never on a public page — they live in the signed-in dashboard only. */

const SECTIONS: { name: string; blurb: string; slugs: string[] }[] = [
  {
    name: 'Start Here',
    blurb: 'Training guides for beginners — the public “how people use AffiLayer” track.',
    slugs: [
      'my-cpa-account-was-rejected',
      'how-to-earn-your-first-dollar-with-no-website',
      'how-people-use-affilayer-first-week',
      'where-to-buy-traffic-for-affilayer-offers',
      'how-to-set-up-your-affilayer-account',
      'how-to-make-your-first-tracking-link',
      'how-to-get-approved-as-an-affiliate',
    ],
  },
  {
    name: 'Comparisons',
    blurb: 'Networks, payout methods and offer types — honest, with AffiLayer’s real terms and rivals’ real advantages named.',
    slugs: [
      'how-to-choose-a-cpa-network',
      'cpa-networks-that-pay-in-crypto',
      'vpn-affiliate-offers-compared',
    ],
  },
  {
    name: 'GEO Playbooks',
    blurb: 'One playbook per country, starting with how country changes every offer.',
    slugs: ['geo-targeting-cpa-offers'],
  },
  {
    name: 'For advertisers',
    blurb: 'You sell a product and want affiliates to sell it for you — start here. You pay only for approved results.',
    slugs: [
      'how-to-get-affiliates-for-your-product',
      'what-a-good-affiliate-offer-looks-like',
    ],
  },
]

const PATHS: { name: string; blurb: string; slugs: string[] }[] = [
  {
    name: 'Introduction to Affiliate Marketing',
    blurb: 'The main concepts, the payout models, and how to start making money.',
    slugs: [
      'what-is-a-cpa-network',
      'cpa-vs-cpl-vs-cps-vs-cpc',
      'what-is-a-smartlink',
      'geo-targeting-cpa-offers',
      'how-people-use-affilayer-first-week',
    ],
  },
  {
    name: 'CPA Affiliate Marketing',
    blurb: 'What CPA means, how tracking works, and how you get paid.',
    slugs: [
      'cpa-vs-cpl-vs-cps-vs-cpc',
      'what-is-a-smartlink',
      'subid-tracking-explained',
      'offer-caps-explained',
      'what-does-net30-mean',
      'how-affilayer-payouts-work',
    ],
  },
  {
    name: 'First Week on AffiLayer',
    blurb: 'From a new account to your first tracking link, in order.',
    slugs: [
      'how-to-set-up-your-affilayer-account',
      'how-to-make-your-first-tracking-link',
      'how-to-get-approved-as-an-affiliate',
      'how-people-use-affilayer-first-week',
    ],
  },
  {
    name: 'Price Models',
    blurb: 'CPA, CPL, CPS, CPC — and what Net-30 means for your money.',
    slugs: ['cpa-vs-cpl-vs-cps-vs-cpc', 'what-does-net30-mean'],
  },
  {
    name: 'Crypto',
    blurb: 'Getting paid in crypto, and why AffiLayer pays in USDT.',
    slugs: ['cpa-networks-that-pay-in-crypto', 'how-affilayer-payouts-work'],
  },
]

type CarouselIcon = 'shield' | 'coin' | 'lock' | 'chart' | 'bag'

const CAROUSEL: { name: string; tagline: string; meta: string; to: string; icon: CarouselIcon }[] = [
  {
    name: 'VPN & Security',
    tagline: 'VPNs and a password manager — subscription sales, worldwide.',
    meta: '3 live offers',
    to: '/verticals/vpn-security',
    icon: 'shield',
  },
  {
    name: 'Crypto Payments',
    tagline: 'A crypto payment processor for online businesses.',
    meta: '1 live offer',
    to: '/verticals/crypto-payments',
    icon: 'coin',
  },
  {
    name: 'Web Security',
    tagline: 'Website security — a fixed payout per sale.',
    meta: '1 live offer',
    to: '/verticals/web-security',
    icon: 'lock',
  },
  {
    name: 'Finance',
    tagline: 'Finance offers are on the way — see what is coming soon.',
    meta: 'Coming soon',
    to: '/offers',
    icon: 'chart',
  },
  {
    name: 'E-commerce',
    tagline: 'E-commerce offers are on the way — see what is coming soon.',
    meta: 'Coming soon',
    to: '/offers',
    icon: 'bag',
  },
]

function bySlug(slugs: string[]): Post[] {
  const all = publishedPosts()
  return slugs.map((s) => all.find((p) => p.slug === s)).filter((p): p is Post => !!p)
}

function pathMinutes(posts: Post[]): number {
  return posts.reduce((n, p) => n + readingTime(p), 0)
}

function CarouselIcon({ name }: { name: CarouselIcon }) {
  const common = {
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.8,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    className: 'h-10 w-10 text-amber-600',
    'aria-hidden': true,
  }
  switch (name) {
    case 'shield':
      return (
        <svg {...common}>
          <path d="M12 3l7 3v5c0 4.5-3 7.6-7 9-4-1.4-7-4.5-7-9V6l7-3z" />
          <path d="M9 12l2 2 4-4" />
        </svg>
      )
    case 'coin':
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="8.5" />
          <path d="M12 7.5v9M14.8 9.6c0-1.4-1.2-2.1-2.8-2.1s-2.8.7-2.8 2 1 1.7 2.8 2 2.8.8 2.8 2-1.2 2.1-2.8 2.1-2.8-.7-2.8-2" />
        </svg>
      )
    case 'lock':
      return (
        <svg {...common}>
          <rect x="5.5" y="10.5" width="13" height="9.5" rx="2" />
          <path d="M8.5 10.5V8a3.5 3.5 0 017 0v2.5" />
        </svg>
      )
    case 'chart':
      return (
        <svg {...common}>
          <path d="M4 20V11M10 20V4M16 20v-6M3 20h18" />
        </svg>
      )
    default:
      return (
        <svg {...common}>
          <path d="M6 8h12l-1.2 12H7.2L6 8z" />
          <path d="M9 8V6.5a3 3 0 016 0V8" />
        </svg>
      )
  }
}

function ArticleCard({ p }: { p: Post }) {
  return (
    <Reveal>
      <article className="blog-card lift h-full overflow-hidden rounded-xl bg-white text-slate-900">
        <div className="p-6">
          <p className="text-xs font-semibold uppercase tracking-widest text-amber-700">{p.category}</p>
          <h3 className="mt-2 text-lg font-bold">
            <Link to={`/blog/${p.slug}`} className="transition-colors hover:text-amber-700">
              {p.title}
            </Link>
          </h3>
          <p className="mt-2 text-sm text-slate-600">{p.excerpt}</p>
          <p className="mt-3 text-xs text-slate-500">
            {formatPostDate(p.date)} · {p.author.name} · {readingTime(p)} min read
          </p>
          <Link
            to={`/blog/${p.slug}`}
            className="mt-3 inline-block font-semibold text-amber-700 transition-colors hover:text-amber-800"
          >
            Read more →
          </Link>
        </div>
      </article>
    </Reveal>
  )
}

export function Academy() {
  const trackRef = useRef<HTMLDivElement>(null)
  const scrollCarousel = (dir: 1 | -1) => {
    trackRef.current?.scrollBy({ left: dir * 320, behavior: 'smooth' })
  }
  return (
    <PublicLayout>
      <h1 className="text-3xl font-bold text-white md:text-4xl">AffiLayer Academy</h1>
      <Slogan className="mt-4">Learn affiliate marketing the right way — free, open, and honest.</Slogan>
      <p className="mt-4 max-w-3xl text-slate-300">
        Step-by-step guides for beginners, honest comparisons, and one playbook per country. Every article teaches
        something real about how AffiLayer works — no invented earnings, no fake case studies, nothing to buy.
      </p>
      <div className="mt-6 flex flex-wrap gap-3">
        <Link to="/register" className="pill-btn">
          Join free
        </Link>
        <Link to="/blog" className="pill-btn-outline">
          See all posts
        </Link>
      </div>

      <h2 className="mt-12 text-2xl font-bold text-white">Our verticals</h2>
      <p className="mt-2 max-w-3xl text-sm text-slate-300">
        The verticals with live offers on AffiLayer today. Pick one to see its offers, how to run them, and the
        answers affiliates ask first.
      </p>
      <div className="mt-4 flex gap-2">
        <button
          type="button"
          onClick={() => scrollCarousel(-1)}
          aria-label="Previous verticals"
          className="rounded-lg border border-slate-600 bg-white/5 px-4 py-2 text-lg font-bold text-white transition-colors hover:border-amber-400 hover:text-amber-400"
        >
          ←
        </button>
        <button
          type="button"
          onClick={() => scrollCarousel(1)}
          aria-label="Next verticals"
          className="rounded-lg border border-slate-600 bg-white/5 px-4 py-2 text-lg font-bold text-white transition-colors hover:border-amber-400 hover:text-amber-400"
        >
          →
        </button>
      </div>
      <div
        ref={trackRef}
        className="mt-4 flex snap-x snap-mandatory gap-4 overflow-x-auto pb-2"
        role="list"
        aria-label="AffiLayer verticals"
      >
        {CAROUSEL.map((v) => (
          <Link
            key={v.name}
            to={v.to}
            role="listitem"
            className="lift w-[280px] shrink-0 snap-start rounded-xl bg-white p-6 text-slate-900"
          >
            <span className="flex h-16 w-16 items-center justify-center rounded-xl bg-amber-100">
              <CarouselIcon name={v.icon} />
            </span>
            <span className="mt-6 block text-lg font-bold">{v.name}</span>
            <span className="mt-1 block text-sm text-slate-600">{v.tagline}</span>
            <span className="mt-4 inline-block rounded-full bg-amber-100 px-3 py-1 text-sm font-bold text-amber-800">
              {v.meta}
            </span>
            <span className="mt-4 block font-semibold text-amber-700">Explore →</span>
          </Link>
        ))}
      </div>

      <h2 className="mt-12 text-2xl font-bold text-white">Learning Paths</h2>
      <p className="mt-2 max-w-3xl text-sm text-slate-300">
        Ordered playlists of the articles above — no new reading, just the right order. Pick a path, read it end to
        end, and you will know the subject. Free, open, no sign-in needed.
      </p>
      <div className="mt-6 grid gap-4 md:grid-cols-2">
        {PATHS.map((path) => {
          const lessons = bySlug(path.slugs)
          if (lessons.length === 0) return null
          return (
            <Reveal key={path.name}>
              <article className="h-full rounded-xl bg-white p-6 text-slate-900">
                <h3 className="text-lg font-bold">{path.name}</h3>
                <p className="mt-1 text-sm text-slate-600">{path.blurb}</p>
                <p className="mt-2 text-xs font-semibold uppercase tracking-widest text-amber-700">
                  {lessons.length} lessons · {pathMinutes(lessons)} min read
                </p>
                <ol className="mt-4 list-decimal space-y-2 pl-5 text-sm">
                  {lessons.map((p) => (
                    <li key={p.slug}>
                      <Link to={`/blog/${p.slug}`} className="font-semibold text-slate-900 hover:text-amber-700">
                        {p.title}
                      </Link>{' '}
                      <span className="text-xs text-slate-500">({readingTime(p)} min)</span>
                    </li>
                  ))}
                </ol>
                <Link
                  to={`/blog/${lessons[0].slug}`}
                  className="mt-4 inline-block font-semibold text-amber-700 transition-colors hover:text-amber-800"
                >
                  Start course →
                </Link>
              </article>
            </Reveal>
          )
        })}
      </div>

      {SECTIONS.map((section) => {
        const posts = bySlug(section.slugs)
        if (posts.length === 0) return null
        return (
          <section key={section.name} className="mt-12">
            <h2 className="text-2xl font-bold text-white">{section.name}</h2>
            <p className="mt-2 max-w-3xl text-sm text-slate-300">{section.blurb}</p>
            <div className="mt-6 grid gap-4 md:grid-cols-2">
              {posts.map((p) => (
                <ArticleCard key={p.slug} p={p} />
              ))}
            </div>
          </section>
        )
      })}

      <aside className="mt-12 rounded-xl border border-slate-800 bg-[#111C30]/60 p-6">
        <h2 className="font-semibold text-white">Traffic guides are next</h2>
        <p className="mt-2 text-sm text-slate-300">
          Free-traffic playbooks — TikTok, Telegram, WhatsApp — are being written now, one article a week. Case
          studies and partner deals will appear here when real ones exist: a real affiliate with a real first payout,
          a real partner with a real bonus. Nothing here is invented.
        </p>
        <Link to="/blog" className="mt-4 inline-block font-semibold text-amber-400 hover:text-amber-300">
          Browse every post →
        </Link>
      </aside>
    </PublicLayout>
  )
}
