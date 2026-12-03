import { useRef } from 'react'
import { Link } from 'react-router-dom'
import { PublicLayout, Reveal, Slogan } from '../components/layout'
import { formatPostDate, publishedPosts, readingTime } from '../lib/blog-data'
import type { Post } from '../lib/blog-data'
import { localizePath, useLocale, useT } from '../lib/i18n'
import type { DictKey } from '../lib/i18n-dict'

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
 * uses, so the totals are computed from the posts themselves. Each path
 * has its own poster (public/academy/path-*.jpg) as the card hero, and
 * renders as a step-by-step guide — ordered lessons, no progress
 * tracking, nothing marked completed.
 *
 * The mindmap (AcademyMap) is one SVG of the whole structure — sections
 * and paths, each with its lessons. Branch nodes jump to the matching
 * section/path anchor on this page; lesson nodes open the article.
 *
 * Multilingual: page strings, section/path names + blurbs and card
 * titles come from i18n-dict (academy.* keys) in EN/ES/PT. The articles
 * themselves stay English — every card says so
 * (academy.articleInEnglish), so a translated title never implies a
 * translated article.
 *
 * The verticals carousel is PUBLIC and therefore mainstream only: VPN &
 * Security, Crypto Payments, Web Security (live vertical pages).
 * Only verticals with live offers appear — nothing coming soon, no
 * placeholders. Dating and Gambling are never on a public page — they
 * live in the signed-in dashboard only. */

type SectionDef = { id: string; nameKey: DictKey; blurbKey: DictKey; slugs: string[] }

const SECTIONS: SectionDef[] = [
  {
    id: 'start-here',
    nameKey: 'academy.section.start',
    blurbKey: 'academy.section.start.blurb',
    slugs: [
      'publisher-guide-what-you-get-how-it-works',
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
    id: 'comparisons',
    nameKey: 'academy.section.comparisons',
    blurbKey: 'academy.section.comparisons.blurb',
    slugs: [
      'how-to-choose-a-cpa-network',
      'cpa-networks-that-pay-in-crypto',
      'vpn-affiliate-offers-compared',
    ],
  },
  {
    id: 'geo-playbooks',
    nameKey: 'academy.section.geo',
    blurbKey: 'academy.section.geo.blurb',
    slugs: ['geo-targeting-cpa-offers'],
  },
  {
    id: 'for-advertisers',
    nameKey: 'academy.section.advertisers',
    blurbKey: 'academy.section.advertisers.blurb',
    slugs: [
      'how-to-get-affiliates-for-your-product',
      'what-a-good-affiliate-offer-looks-like',
    ],
  },
]

type PathDef = { id: string; nameKey: DictKey; blurbKey: DictKey; poster: string; slugs: string[] }

const PATHS: PathDef[] = [
  {
    id: 'publisher',
    nameKey: 'academy.path.publisher',
    blurbKey: 'academy.path.publisher.blurb',
    poster: '/academy/path-first-week.jpg',
    slugs: [
      'publisher-guide-what-you-get-how-it-works',
      'how-to-set-up-your-affilayer-account',
      'how-to-make-your-first-tracking-link',
      'how-affilayer-payouts-work',
      'geo-targeting-cpa-offers',
    ],
  },
  {
    id: 'introduction',
    nameKey: 'academy.path.introduction',
    blurbKey: 'academy.path.introduction.blurb',
    poster: '/academy/path-introduction.jpg',
    slugs: [
      'what-is-a-cpa-network',
      'cpa-vs-cpl-vs-cps-vs-cpc',
      'what-is-a-smartlink',
      'geo-targeting-cpa-offers',
      'how-people-use-affilayer-first-week',
    ],
  },
  {
    id: 'cpa',
    nameKey: 'academy.path.cpa',
    blurbKey: 'academy.path.cpa.blurb',
    poster: '/academy/path-cpa.jpg',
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
    id: 'first-week',
    nameKey: 'academy.path.firstweek',
    blurbKey: 'academy.path.firstweek.blurb',
    poster: '/academy/path-first-week.jpg',
    slugs: [
      'how-to-set-up-your-affilayer-account',
      'how-to-make-your-first-tracking-link',
      'how-to-get-approved-as-an-affiliate',
      'how-people-use-affilayer-first-week',
    ],
  },
  {
    id: 'price-models',
    nameKey: 'academy.path.prices',
    blurbKey: 'academy.path.prices.blurb',
    poster: '/academy/path-price-models.jpg',
    slugs: ['cpa-vs-cpl-vs-cps-vs-cpc', 'what-does-net30-mean'],
  },
  {
    id: 'crypto',
    nameKey: 'academy.path.crypto',
    blurbKey: 'academy.path.crypto.blurb',
    poster: '/academy/path-crypto.jpg',
    slugs: ['cpa-networks-that-pay-in-crypto', 'how-affilayer-payouts-work'],
  },
]

type CarouselIcon = 'shield' | 'coin' | 'lock'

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
]

function bySlug(slugs: string[]): Post[] {
  const all = publishedPosts()
  return slugs.map((s) => all.find((p) => p.slug === s)).filter((p): p is Post => !!p)
}

function pathMinutes(posts: Post[]): number {
  return posts.reduce((n, p) => n + readingTime(p), 0)
}

/** Translated title for a post shown on the Academy. The article itself
 *  stays English — the card carries the "Article in English" badge. */
function postTitle(t: ReturnType<typeof useT>, slug: string): string {
  return t(('academy.post.' + slug) as DictKey)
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
    default:
      return (
        <svg {...common}>
          <path d="M6 8h12l-1.2 12H7.2L6 8z" />
          <path d="M9 8V6.5a3 3 0 016 0V8" />
        </svg>
      )
  }
}

type CategoryIconName = 'book' | 'rocket' | 'chart' | 'news'

/** Gradient icon tile per post category — the same tile style as the
 *  signed-in dashboard offer cards. */
const CATEGORY_TILE: Record<Post['category'], { gradient: string; icon: CategoryIconName }> = {
  Guides: { gradient: 'from-amber-400 to-orange-500', icon: 'book' },
  'Launch Notes': { gradient: 'from-sky-400 to-blue-600', icon: 'rocket' },
  'AdTech Insights': { gradient: 'from-violet-400 to-purple-600', icon: 'chart' },
  News: { gradient: 'from-emerald-400 to-teal-600', icon: 'news' },
}

function CategoryIcon({ name }: { name: CategoryIconName }) {
  const common = {
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'white',
    strokeWidth: 1.8,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    className: 'h-7 w-7',
    'aria-hidden': true,
  }
  switch (name) {
    case 'book':
      return (
        <svg {...common}>
          <path d="M4 5.5A2.5 2.5 0 016.5 3H20v15.5H6.5A2.5 2.5 0 004 21V5.5z" />
          <path d="M4 21a2.5 2.5 0 012.5-2.5H20" />
          <path d="M8 7.5h8M8 11h5" />
        </svg>
      )
    case 'rocket':
      return (
        <svg {...common}>
          <path d="M12 3c3.5 1.5 5 4.5 5 8l-2.5 2.5h-5L7 11c0-3.5 1.5-6.5 5-8z" />
          <circle cx="12" cy="9" r="1.8" />
          <path d="M9.5 13.5L8 18l4-1.5M14.5 13.5L16 18l-4-1.5" />
        </svg>
      )
    case 'chart':
      return (
        <svg {...common}>
          <path d="M4 20V10M10 20V4M16 20v-8M21 20H3" />
        </svg>
      )
    default:
      return (
        <svg {...common}>
          <path d="M4 5h16v12H8l-4 4V5z" />
          <path d="M8 9h8M8 12.5h5" />
        </svg>
      )
  }
}

function ArticleCard({ p }: { p: Post }) {
  const t = useT()
  const tile = CATEGORY_TILE[p.category]
  return (
    <Reveal>
      <article className="blog-card lift h-full overflow-hidden rounded-xl bg-white text-slate-900">
        <div className="p-6">
          <div className="flex items-start justify-between gap-3">
            <span
              className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br ${tile.gradient}`}
            >
              <CategoryIcon name={tile.icon} />
            </span>
            <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-800">
              {t('academy.articleInEnglish')}
            </span>
          </div>
          <p className="mt-4 text-xs font-semibold uppercase tracking-widest text-amber-700">{p.category}</p>
          <h3 className="mt-2 text-lg font-bold">
            <Link to={`/blog/${p.slug}`} className="transition-colors hover:text-amber-700">
              {postTitle(t, p.slug)}
            </Link>
          </h3>
          <p className="mt-2 text-sm text-slate-600">{p.excerpt}</p>
          <p className="mt-3 text-xs text-slate-500">
            {formatPostDate(p.date)} · {p.author.name} ·{' '}
            {t('academy.minRead', { n: String(readingTime(p)) })}
          </p>
          <Link
            to={`/blog/${p.slug}`}
            className="mt-3 inline-block font-semibold text-amber-700 transition-colors hover:text-amber-800"
          >
            {t('academy.readMore')} →
          </Link>
        </div>
      </article>
    </Reveal>
  )
}

function PathCard({ path }: { path: PathDef }) {
  const t = useT()
  const lessons = bySlug(path.slugs)
  if (lessons.length === 0) return null
  return (
    <Reveal>
      <article id={`path-${path.id}`} className="h-full scroll-mt-24 overflow-hidden rounded-xl bg-white text-slate-900">
        <img src={path.poster} alt={t(path.nameKey)} className="h-44 w-full object-cover" loading="lazy" />
        <div className="p-6">
          <h3 className="text-lg font-bold">{t(path.nameKey)}</h3>
          <p className="mt-1 text-sm text-slate-600">{t(path.blurbKey)}</p>
          <p className="mt-2 text-xs font-semibold uppercase tracking-widest text-amber-700">
            {t('academy.lessons', {
              lessons: String(lessons.length),
              minutes: String(pathMinutes(lessons)),
            })}
          </p>
          <ol className="mt-4 space-y-3">
            {lessons.map((p, i) => (
              <li key={p.slug} className="flex items-start gap-3">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-amber-100 text-xs font-bold text-amber-800">
                  {i + 1}
                </span>
                <span>
                  <span className="block text-xs font-semibold uppercase tracking-widest text-amber-700">
                    {t('academy.step', { n: String(i + 1) })}
                  </span>
                  <Link to={`/blog/${p.slug}`} className="font-semibold text-slate-900 hover:text-amber-700">
                    {postTitle(t, p.slug)}
                  </Link>{' '}
                  <span className="text-xs text-slate-500">
                    ({t('academy.minRead', { n: String(readingTime(p)) })})
                  </span>
                </span>
              </li>
            ))}
          </ol>
          <Link
            to={`/blog/${lessons[0].slug}`}
            className="mt-4 inline-block font-semibold text-amber-700 transition-colors hover:text-amber-800"
          >
            {t('academy.startCourse')} →
          </Link>
        </div>
      </article>
    </Reveal>
  )
}

type Branch = { anchor: string; nameKey: DictKey; kind: 'section' | 'path'; slugs: string[] }

/** Interactive SVG mindmap of the whole Academy: root → 4 sections +
 *  5 paths → their lessons. Branch nodes jump to the matching section /
 *  path anchor on this page; lesson nodes open the article. Layout is
 *  computed from the section/path data, so a new lesson never overlaps.
 *  Node labels come from the same i18n keys as the page, so the map
 *  renders in EN, ES and PT. Long titles are truncated in the node with
 *  the full title in the <title> tooltip. */
function AcademyMap() {
  const t = useT()
  const branches: Branch[] = [
    ...SECTIONS.map((s) => ({
      anchor: `section-${s.id}`,
      nameKey: s.nameKey,
      kind: 'section' as const,
      slugs: s.slugs,
    })),
    ...PATHS.map((p) => ({
      anchor: `path-${p.id}`,
      nameKey: p.nameKey,
      kind: 'path' as const,
      slugs: p.slugs,
    })),
  ]
  const W = 1140
  const ROW_H = 36
  const NODE_H = 28
  const BRANCH_GAP = 16
  const TOP = 24
  const BOTTOM = 24
  let y = TOP
  const blocks = branches.map((b) => {
    const h = Math.max(48, b.slugs.length * ROW_H)
    const block = { ...b, y, h, cy: y + h / 2 }
    y += h + BRANCH_GAP
    return block
  })
  const H = y - BRANCH_GAP + BOTTOM
  const rootCy = H / 2
  const trunc = (s: string, n: number) => (s.length > n ? s.slice(0, n - 1) + '…' : s)
  return (
    <div className="mt-6 overflow-x-auto rounded-xl border border-slate-800 bg-[#0b1220]/60 p-4">
      <svg
        width={W}
        height={H}
        viewBox={`0 0 ${W} ${H}`}
        role="img"
        aria-label={t('academy.mapTitle')}
        className="block max-w-none"
      >
        {blocks.map((b) => (
          <path
            key={`r-${b.anchor}`}
            d={`M 206 ${rootCy} C 228 ${rootCy}, 228 ${b.cy}, 250 ${b.cy}`}
            fill="none"
            stroke="#f59e0b"
            strokeWidth="1.5"
            opacity="0.55"
          />
        ))}
        {blocks.map((b) =>
          b.slugs.map((slug, i) => {
            const ly = b.y + i * ROW_H + ROW_H / 2
            return (
              <path
                key={`c-${b.anchor}-${slug}`}
                d={`M 480 ${b.cy} C 502 ${b.cy}, 502 ${ly}, 524 ${ly}`}
                fill="none"
                stroke="#475569"
                strokeWidth="1.2"
                opacity="0.8"
              />
            )
          }),
        )}
        <g>
          <rect x="16" y={rootCy - 22} width="190" height="44" rx="10" fill="#fbbf24" />
          <text x="111" y={rootCy + 5} textAnchor="middle" fontSize="13" fontWeight="700" fill="#0b1220">
            AffiLayer Academy
          </text>
        </g>
        {blocks.map((b) => (
          <g key={b.anchor}>
            <a href={`#${b.anchor}`} aria-label={t(b.nameKey)} className="hover:opacity-80">
              <rect
                x="250"
                y={b.cy - 20}
                width="230"
                height="40"
                rx="10"
                fill={b.kind === 'section' ? '#fbbf24' : '#ffffff'}
                stroke={b.kind === 'section' ? '#fbbf24' : '#f59e0b'}
                strokeWidth="1.5"
              />
              <text x="365" y={b.cy + 4} textAnchor="middle" fontSize="12.5" fontWeight="700" fill="#0b1220">
                {trunc(t(b.nameKey), 30)}
              </text>
            </a>
            {b.slugs.map((slug, i) => {
              const ny = b.y + i * ROW_H + (ROW_H - NODE_H) / 2
              const title = postTitle(t, slug)
              return (
                <a key={slug} href={`/blog/${slug}`} aria-label={title} className="hover:opacity-80">
                  <title>{title}</title>
                  <rect x="524" y={ny} width="600" height={NODE_H} rx="8" fill="#16233c" stroke="#334155" strokeWidth="1" />
                  <text x="536" y={ny + 18} fontSize="12" fill="#e2e8f0">
                    {trunc(title, 78)}
                  </text>
                </a>
              )
            })}
          </g>
        ))}
      </svg>
    </div>
  )
}

export function Academy() {
  const t = useT()
  const locale = useLocale()
  const trackRef = useRef<HTMLDivElement>(null)
  const scrollCarousel = (dir: 1 | -1) => {
    trackRef.current?.scrollBy({ left: dir * 320, behavior: 'smooth' })
  }
  return (
    <PublicLayout>
      <h1 className="text-3xl font-bold text-white md:text-4xl">AffiLayer Academy</h1>
      <Slogan className="mt-4">{t('academy.slogan')}</Slogan>
      <p className="mt-4 max-w-3xl text-slate-300">{t('academy.intro')}</p>
      <div className="mt-6 flex flex-wrap gap-3">
        <Link to="/register" className="pill-btn">
          {t('academy.joinFree')}
        </Link>
        <Link to={localizePath('/blog', locale)} className="pill-btn-outline">
          {t('academy.allPosts')}
        </Link>
      </div>

      <aside className="mt-8 rounded-xl border border-amber-500/40 bg-[#111C30]/60 p-6">
        <h2 className="text-xl font-bold text-white">{t('academy.clarity.title')}</h2>
        <p className="mt-2 max-w-3xl text-sm text-slate-300">{t('academy.clarity.body')}</p>
        <Link to="/blog/publisher-guide-what-you-get-how-it-works" className="mt-4 inline-block font-semibold text-amber-400 hover:text-amber-300">
          {t('academy.clarity.cta')} →
        </Link>
      </aside>

      <h2 className="mt-12 text-2xl font-bold text-white">{t('academy.mapTitle')}</h2>
      <p className="mt-2 max-w-3xl text-sm text-slate-300">{t('academy.mapBlurb')}</p>
      <AcademyMap />

      <h2 className="mt-12 text-2xl font-bold text-white">{t('academy.verticals')}</h2>
      <p className="mt-2 max-w-3xl text-sm text-slate-300">{t('academy.verticalsBlurb')}</p>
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
            <span className="mt-4 block font-semibold text-amber-700">{t('academy.explore')} →</span>
          </Link>
        ))}
      </div>

      <h2 className="mt-12 text-2xl font-bold text-white">{t('academy.paths')}</h2>
      <p className="mt-2 max-w-3xl text-sm text-slate-300">{t('academy.pathsBlurb')}</p>
      <div className="mt-6 grid gap-4 md:grid-cols-2">
        {PATHS.map((path) => (
          <PathCard key={path.id} path={path} />
        ))}
      </div>

      {SECTIONS.map((section) => {
        const posts = bySlug(section.slugs)
        if (posts.length === 0) return null
        return (
          <section key={section.id} id={`section-${section.id}`} className="mt-12 scroll-mt-24">
            <h2 className="text-2xl font-bold text-white">{t(section.nameKey)}</h2>
            <p className="mt-2 max-w-3xl text-sm text-slate-300">{t(section.blurbKey)}</p>
            <div className="mt-6 grid gap-4 md:grid-cols-2">
              {posts.map((p) => (
                <ArticleCard key={p.slug} p={p} />
              ))}
            </div>
          </section>
        )
      })}

      <aside className="mt-12 rounded-xl border border-slate-800 bg-[#111C30]/60 p-6">
        <h2 className="font-semibold text-white">{t('academy.moreTitle')}</h2>
        <p className="mt-2 text-sm text-slate-300">{t('academy.moreBody')}</p>
        <Link
          to={localizePath('/blog', locale)}
          className="mt-4 inline-block font-semibold text-amber-400 hover:text-amber-300"
        >
          {t('academy.browseAll')} →
        </Link>
      </aside>
    </PublicLayout>
  )
}
