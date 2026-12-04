import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { Link, useParams } from 'react-router-dom'
import { PublicLayout, Reveal, Slogan } from '../components/layout'
import { PageArt, PageHighlights } from '../components/illustrations'
import { Icon } from '../components/icons'
import type { IconName } from '../components/icons'
import { NetworkActivityStrip } from '../components/network-stats'
import { OFFER_COUNTS } from '../lib/network-stats'
import { FAQ_GROUPS, HOME_FAQS, PAGE_FAQS, PAGE_FAQS_LOCALIZED, PRICING_FAQS } from '../lib/faq-data'
import { useLocale, useT, localizePath } from '../lib/i18n'
import type { Locale } from '../lib/i18n'
import { createTicket } from '../lib/data'
import { useAuth } from '../lib/auth'
import { VERTICALS as VERTICAL_PAGES, verticalBySlug } from '../lib/vertical-data'
import { COUNTRIES, FEATURED_CODES, REGION_LABELS, REGION_ORDER, countriesByRegion, countryFlag } from '../lib/geo-data'
import type { Country } from '../lib/geo-data'

const VERTICALS = ['Finance', 'Sweepstakes', 'Surveys', 'VPN', 'Entertainment']

/** Hero illustration: the layered AffiLayer "A" as a hub, with offer nodes
 *  (CPA / CPL / CPS / SmartLink) connected by a flowing tracking path.
 *  Original SVG drawn for this page — node labels are payout models only,
 *  never amounts. Parallax layers drift with the pointer (fine pointers
 *  only; disabled under prefers-reduced-motion and on touch). */
function HeroIllustration() {
  const ref = useRef<HTMLDivElement>(null)
  const [offset, setOffset] = useState({ x: 0, y: 0 })
  const onMove = (e: React.PointerEvent) => {
    if (e.pointerType !== 'mouse') return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const rect = ref.current?.getBoundingClientRect()
    if (!rect) return
    setOffset({
      x: (e.clientX - rect.left) / rect.width - 0.5,
      y: (e.clientY - rect.top) / rect.height - 0.5,
    })
  }
  const layer = (depth: number): React.CSSProperties => ({
    transform: `translate3d(${(offset.x * depth).toFixed(1)}px, ${(offset.y * depth).toFixed(1)}px, 0)`,
  })
  return (
    <div
      ref={ref}
      onPointerMove={onMove}
      onPointerLeave={() => setOffset({ x: 0, y: 0 })}
      className="relative mx-auto mt-10 max-w-3xl"
      role="img"
      aria-label="Illustration: the AffiLayer network hub connecting CPA, CPL, CPS and SmartLink offers through one tracked path"
    >
      <svg viewBox="0 0 640 250" className="hidden w-full md:block" fill="none">
        <defs>
          <linearGradient id="hero-grad" x1="0" y1="0" x2="640" y2="0" gradientUnits="userSpaceOnUse">
            <stop stopColor="#D97706" />
            <stop offset="1" stopColor="#FBBF24" />
          </linearGradient>
        </defs>
        <g className="hero-layer" style={layer(5)} opacity="0.5">
          {Array.from({ length: 9 }).map((_, i) => (
            <circle key={i} cx={40 + i * 70} cy={i % 2 === 0 ? 28 : 222} r="2" fill="#475569" />
          ))}
        </g>
        <g className="hero-layer" style={layer(9)} stroke="#1E2A3F" strokeWidth="1.5">
          <line x1="118" y1="72" x2="272" y2="112" />
          <line x1="118" y1="182" x2="272" y2="140" />
          <line x1="522" y1="72" x2="368" y2="112" />
          <line x1="522" y1="182" x2="368" y2="140" />
        </g>
        <g className="hero-layer" style={layer(9)}>
          <path className="hero-path" d="M118 127 H 522" stroke="url(#hero-grad)" strokeWidth="2" />
        </g>
        <g className="hero-layer" style={layer(15)} fontFamily="inherit" fontSize="13" fontWeight="700" fill="#e2e8f0" textAnchor="middle">
          <g>
            <rect x="48" y="48" width="140" height="48" rx="12" fill="#111C30" stroke="#1E2A3F" />
            <text x="118" y="77">CPA offer</text>
          </g>
          <g>
            <rect x="48" y="158" width="140" height="48" rx="12" fill="#111C30" stroke="#1E2A3F" />
            <text x="118" y="187">CPL offer</text>
          </g>
          <g>
            <rect x="452" y="48" width="140" height="48" rx="12" fill="#111C30" stroke="#1E2A3F" />
            <text x="522" y="77">CPS offer</text>
          </g>
          <g>
            <rect x="452" y="158" width="140" height="48" rx="12" fill="#111C30" stroke="#1E2A3F" />
            <text x="522" y="187">SmartLink</text>
          </g>
        </g>
        <g className="hero-layer" style={layer(22)}>
          <circle cx="320" cy="126" r="52" fill="#111C30" stroke="url(#hero-grad)" strokeWidth="2.5" />
          <g strokeLinecap="round" strokeLinejoin="round" strokeWidth="5" fill="none">
            <path d="M320 96 302 152" stroke="#D97706" />
            <path d="M320 96 338 152" stroke="#f59e0b" />
            <path d="M309 133h22" stroke="#FBBF24" />
          </g>
          <text x="320" y="200" textAnchor="middle" fontFamily="inherit" fontSize="12" fontWeight="600" fill="#94a3b8">one tracked path</text>
        </g>
      </svg>
      {/* Mobile variant (below md): same hub + offer nodes, stacked 2×2 at
        * near 1:1 scale — 15px labels instead of ~7.3px computed at 390px.
        * Static: the pointer parallax is mouse-only and never runs on touch. */}
      <svg viewBox="0 0 360 344" className="mx-auto w-full max-w-[400px] md:hidden" fill="none">
        <defs>
          <linearGradient id="hero-grad-m" x1="0" y1="0" x2="360" y2="0" gradientUnits="userSpaceOnUse">
            <stop stopColor="#D97706" />
            <stop offset="1" stopColor="#FBBF24" />
          </linearGradient>
        </defs>
        <path d="M16 168 H344" stroke="url(#hero-grad-m)" strokeWidth="2" strokeDasharray="6 6" className="hero-path" />
        <g stroke="#1E2A3F" strokeWidth="1.5">
          <line x1="90" y1="60" x2="146" y2="130" />
          <line x1="270" y1="60" x2="214" y2="130" />
          <line x1="90" y1="284" x2="146" y2="206" />
          <line x1="270" y1="284" x2="214" y2="206" />
        </g>
        <g fontFamily="inherit" fontSize="15" fontWeight="700" fill="#e2e8f0" textAnchor="middle">
          <g>
            <rect x="8" y="12" width="164" height="48" rx="12" fill="#111C30" stroke="#1E2A3F" />
            <text x="90" y="42">CPA offer</text>
          </g>
          <g>
            <rect x="188" y="12" width="164" height="48" rx="12" fill="#111C30" stroke="#1E2A3F" />
            <text x="270" y="42">CPS offer</text>
          </g>
          <g>
            <rect x="8" y="284" width="164" height="48" rx="12" fill="#111C30" stroke="#1E2A3F" />
            <text x="90" y="314">CPL offer</text>
          </g>
          <g>
            <rect x="188" y="284" width="164" height="48" rx="12" fill="#111C30" stroke="#1E2A3F" />
            <text x="270" y="314">SmartLink</text>
          </g>
        </g>
        <circle cx="180" cy="168" r="52" fill="#111C30" stroke="url(#hero-grad-m)" strokeWidth="2.5" />
        <g strokeLinecap="round" strokeLinejoin="round" strokeWidth="5" fill="none">
          <path d="M180 138 167 194" stroke="#D97706" />
          <path d="M180 138 193 194" stroke="#f59e0b" />
          <path d="M169 175h22" stroke="#FBBF24" />
        </g>
        <text x="180" y="250" textAnchor="middle" fontFamily="inherit" fontSize="13" fontWeight="600" fill="#94a3b8">one tracked path</text>
      </svg>
    </div>
  )
}

export const SUPPORT_EMAIL = 'support@affilayer.com'

/** Rotating vertical word in the hero headline. A single span whose text
 *  changes every 3.5s (key change restarts the fade-in animation) — so the
 *  prerendered HTML and any crawler ever see exactly one vertical, never
 *  two words stacked in the H1 ("Sweepstakes Surveys"). */
function RotatingVertical() {
  const [i, setI] = useState(0)
  useEffect(() => {
    const t = setInterval(() => setI((cur) => (cur + 1) % VERTICALS.length), 3500)
    return () => clearInterval(t)
  }, [])
  return (
    <span className="rotator-stack">
      <span key={`in-${VERTICALS[i]}`} className="rotator-word rotator-in grad-text">
        {VERTICALS[i]}
      </span>
    </span>
  )
}

/** Visible per-page FAQ section, localised. The same Q&A list feeds the
 *  page's FAQPage JSON-LD in seo.ts, so markup and text cannot drift. */
const FAQ_HEADING: Record<Locale, string> = {
  en: 'Frequently asked questions',
  es: 'Preguntas frecuentes',
  pt: 'Perguntas frequentes',
  fr: 'Questions fréquentes',
  de: 'Häufig gestellte Fragen',
}

/** Cross-links between the money pages — each page points at the
 *  others, the blog and the country index. Labels come from the nav
 *  dict, so all three locales stay correct. */
function MoneyLinks({ current }: { current: string }) {
  const t = useT()
  const locale = useLocale()
  const links = [
    { to: '/affiliates', label: 'nav.affiliates' as const },
    { to: '/advertisers', label: 'nav.advertisers' as const },
    { to: '/offers', label: 'nav.offers' as const },
    { to: '/how-it-works', label: 'nav.how' as const },
    { to: '/advantages', label: 'nav.advantages' as const },
    { to: '/pricing', label: 'nav.pricing' as const },
    { to: '/blog', label: 'nav.blog' as const },
    { to: '/geo', label: 'nav.countries' as const },
  ].filter((l) => l.to !== current)
  return (
    <section className="mt-14">
      <h2 className="text-xl font-bold text-white">{t('xlink.title')}</h2>
      <div className="mt-4 flex flex-wrap gap-2">
        {links.map((l) => (
          <Link
            key={l.to}
            to={localizePath(l.to, locale)}
            className="rounded-full border border-slate-600 px-4 py-2.5 text-sm font-semibold text-slate-300 transition-colors hover:border-amber-400 hover:text-white"
          >
            {t(l.label)}
          </Link>
        ))}
      </div>
    </section>
  )
}

function PageFaqs({ which }: { which: 'advertisers' | 'affiliates' | 'how' }) {
  const locale = useLocale()
  const items = locale === 'en' ? PAGE_FAQS[which] : PAGE_FAQS_LOCALIZED[locale][which]
  return (
    <section className="mt-10">
      <h2 className="text-xl font-bold text-white">{FAQ_HEADING[locale]}</h2>
      <div className="mt-4 space-y-3">
        {items.map((item) => (
          <details key={item.q} className="lift rounded-xl bg-white p-5 text-slate-900">
            <summary className="cursor-pointer font-semibold">{item.q}</summary>
            <p className="mt-2 text-sm text-slate-600">{item.a}</p>
          </details>
        ))}
      </div>
    </section>
  )
}

/** Visible FAQ section from a fixed English list (homepage, pricing).
 *  Same markup as PageFaqs; the list feeds the page's FAQPage JSON-LD
 *  in seo.ts, so markup and text cannot drift. */
function StaticFaqs({ items }: { items: { q: string; a: string }[] }) {
  return (
    <section className="mt-10">
      <h2 className="text-xl font-bold text-white">Frequently asked questions</h2>
      <div className="mt-4 space-y-3">
        {items.map((item) => (
          <details key={item.q} className="lift rounded-xl bg-white p-5 text-slate-900">
            <summary className="cursor-pointer font-semibold">{item.q}</summary>
            <p className="mt-2 text-sm text-slate-600">{item.a}</p>
          </details>
        ))}
      </div>
    </section>
  )
}

function Hero() {
  const t = useT()
  return (
    <section className="relative overflow-hidden py-16 text-center md:py-20">
      <div className="hero-lines pointer-events-none absolute inset-0" aria-hidden />
      <div className="hero-glow" aria-hidden />
      <div className="relative">
        <p className="text-sm font-semibold uppercase tracking-widest text-amber-400">{t('home.eyebrow')}</p>
        <h1 className="mx-auto mt-4 max-w-3xl text-4xl font-bold leading-tight text-white md:text-6xl">
          {t('home.titleBefore')} <RotatingVertical /> {t('home.titleAfter')}
        </h1>
        <p className="mx-auto mt-5 max-w-2xl text-slate-300">
          {t('home.sub')}
        </p>
        <Slogan className="mx-auto mt-5 max-w-2xl text-center">{t('home.slogan')}</Slogan>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Link to="/register" className="pill-btn">{t('home.ctaAffiliate')}</Link>
          <Link to="/register" className="pill-btn-outline">{t('home.ctaAdvertiser')}</Link>
        </div>
        <p className="mt-4 text-xs text-[#8A97A8]">
          {t('home.note')}
        </p>
        <Reveal delay={120}>
          <HeroIllustration />
        </Reveal>
      </div>
    </section>
  )
}

/** Launch campaign banner — a slim card directly under the hero linking to
 *  the launch announcement post. Facts only: 116 live offers in the
 *  public catalogue, the campaign window to 12 December 2026, free
 *  to join. */
function LaunchCampaignBanner() {
  const t = useT()
  const locale = useLocale()
  return (
    <section className="mt-10">
      <Reveal>
        <Link
          to={localizePath('/blog/affilayer-launch-announcement', locale)}
          className="lift group grid overflow-hidden rounded-2xl border border-amber-500/40 bg-[#111C30]/60 md:grid-cols-5"
        >
          <img
            src="/promo/campaign-hero.webp"
            alt="AffiLayer launch campaign artwork — glowing golden layers connected as a network"
            width={1600}
            height={900}
            loading="lazy"
            className="h-40 w-full object-cover md:col-span-2 md:h-full"
          />
          <span className="block p-6 md:col-span-3">
            <span className="text-xs font-semibold uppercase tracking-widest text-amber-400">{t('home.campaign.kicker')}</span>
            <span className="mt-2 block text-2xl font-bold text-white">{t('home.campaign.title', { count: String(OFFER_COUNTS.publicCatalogue) })}</span>
            <span className="mt-2 block text-sm leading-relaxed text-slate-300">{t('home.campaign.body')}</span>
            <span className="mt-4 inline-flex items-center gap-1.5 font-semibold text-amber-400 group-hover:text-amber-300">
              {t('home.campaign.cta')} <Icon name="arrow-right" className="h-4 w-4" />
            </span>
          </span>
        </Link>
      </Reveal>
    </section>
  )
}

/** Homepage country browser — folded by design (Sojib, 13 Nov): the
 *  grid shows only the top 24 of the curated FEATURED_CODES order,
 *  each with its flag; a search box filters all 195 client-side; and
 *  the full list sits behind an expander instead of rendering as a
 *  wall on the homepage. The full catalogue lives on /geo. */
const HOME_COUNTRY_CODES = FEATURED_CODES.slice(0, 24)

function CountryCard({ c, locale, i }: { c: Country; locale: Locale; i: number }) {
  return (
    <Reveal delay={(i % 4) * 80}>
      <Link
        to={localizePath(`/geo/${c.code}`, locale)}
        className="lift flex items-center justify-between rounded-2xl border border-slate-800 bg-[#111C30]/60 px-5 py-4"
      >
        <span className="flex items-center gap-3 font-semibold text-white">
          <span className="text-xl leading-none" aria-hidden>{countryFlag(c.code)}</span>
          {c.name[locale]}
        </span>
        <Icon name="arrow-right" className="h-4 w-4 text-amber-400" />
      </Link>
    </Reveal>
  )
}

function BrowseByCountry() {
  const t = useT()
  const locale = useLocale()
  const [query, setQuery] = useState('')
  const [showAll, setShowAll] = useState(false)
  const q = query.trim().toLowerCase()
  const matches = q
    ? COUNTRIES.filter((c) => c.code === q || c.name.en.toLowerCase().includes(q) || c.name[locale].toLowerCase().includes(q))
    : []
  const shownMatches = matches.slice(0, 24)
  const featured = HOME_COUNTRY_CODES
    .map((code) => COUNTRIES.find((x) => x.code === code))
    .filter((c): c is Country => Boolean(c))
  return (
    <section className="mt-14">
      <h2 className="text-center text-3xl font-bold text-white">{t('browse.title')}</h2>
      <p className="mx-auto mt-3 max-w-2xl text-center text-slate-300">{t('browse.sub')}</p>
      <div className="mx-auto mt-6 max-w-md">
        <label className="sr-only" htmlFor="home-country-search">{t('browse.search')}</label>
        <input
          id="home-country-search"
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t('browse.search')}
          className="w-full rounded-xl border border-slate-700 bg-[#111C30]/60 px-4 py-3 text-sm text-white placeholder:text-slate-400 focus:border-amber-400 focus:outline-none"
        />
      </div>
      {q ? (
        shownMatches.length > 0 ? (
          <>
            <div className="mt-8 grid gap-4 md:grid-cols-3 lg:grid-cols-4">
              {shownMatches.map((c, i) => <CountryCard key={c.code} c={c} locale={locale} i={i} />)}
            </div>
            {matches.length > shownMatches.length && (
              <p className="mt-4 text-center text-sm text-slate-400">
                {t('browse.moreMatches', { n: String(matches.length - shownMatches.length) })}
              </p>
            )}
          </>
        ) : (
          <p className="mt-8 text-center text-slate-400">{t('browse.noMatch', { q: query.trim() })}</p>
        )
      ) : (
        <div className="mt-8 grid gap-4 md:grid-cols-3 lg:grid-cols-4">
          {featured.map((c, i) => <CountryCard key={c.code} c={c} locale={locale} i={i} />)}
        </div>
      )}
      <p className="mt-6 text-center">
        <button
          type="button"
          onClick={() => setShowAll((v) => !v)}
          aria-expanded={showAll}
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-amber-400 hover:text-amber-300"
        >
          {showAll ? t('browse.hideAll') : t('browse.showAll', { n: String(COUNTRIES.length) })}
          <Icon name="arrow-right" className={`h-4 w-4 transition-transform ${showAll ? '-rotate-90' : 'rotate-90'}`} />
        </button>
      </p>
      {showAll && (
        <div className="mt-6 space-y-8 rounded-2xl border border-slate-800 bg-[#111C30]/60 p-6">
          {REGION_ORDER.map((region) => (
            <div key={region}>
              <h3 className="text-sm font-bold uppercase tracking-widest text-slate-400">
                {REGION_LABELS[region][locale]} <span className="text-slate-500">· {countriesByRegion(region).length}</span>
              </h3>
              <div className="mt-3 flex flex-wrap gap-2">
                {countriesByRegion(region).map((c) => (
                  <Link
                    key={c.code}
                    to={localizePath(`/geo/${c.code}`, locale)}
                    className="inline-flex items-center gap-1.5 rounded-full border border-slate-700 px-3 py-1.5 text-sm text-slate-200 transition-colors hover:border-amber-400 hover:text-white"
                  >
                    <span aria-hidden>{countryFlag(c.code)}</span> {c.name[locale]}
                  </Link>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
      <p className="mt-6 text-center">
        <Link to={localizePath('/geo', locale)} className="inline-flex items-center gap-1.5 text-sm font-semibold text-amber-400 hover:text-amber-300">
          {t('browse.all')} <Icon name="arrow-right" className="h-4 w-4" />
        </Link>
      </p>
    </section>
  )
}

function ProductCards() {
  const t = useT()
  const locale = useLocale()
  return (
    <section className="mt-4 grid gap-4 md:grid-cols-2">
      <Reveal>
      <div className="lift h-full rounded-2xl border border-slate-800 bg-[#111C30]/60 p-6">
        <p className="text-xs font-semibold uppercase tracking-widest text-amber-400">{t('home.cardOffers.kicker')}</p>
        <h2 className="mt-2 text-2xl font-bold text-white">{t('home.cardOffers.title')}</h2>
        <p className="mt-2 text-sm leading-relaxed text-slate-300">
          {t('home.cardOffers.body')}
        </p>
        <Link to={localizePath('/affiliates', locale)} className="pill-btn mt-5">{t('home.cardOffers.cta')} <Icon name="arrow-right" className="inline h-4 w-4" /></Link>
      </div>
      </Reveal>
      <Reveal delay={100}>
      <div className="lift h-full rounded-2xl border border-slate-800 bg-[#111C30]/60 p-6">
        <p className="text-xs font-semibold uppercase tracking-widest text-amber-400">{t('home.cardSmart.kicker')}</p>
        <h2 className="mt-2 text-2xl font-bold text-white">{t('home.cardSmart.title')}</h2>
        <p className="mt-2 text-sm leading-relaxed text-slate-300">
          {t('home.cardSmart.body')}
        </p>
        <Link to={localizePath('/how-it-works', locale)} className="pill-btn mt-5">{t('home.cardSmart.cta')} <Icon name="arrow-right" className="inline h-4 w-4" /></Link>
      </div>
      </Reveal>
    </section>
  )
}

/** One icon + one accent per card, in card order. Accents cycle
 *  gold → sky → periwinkle so no two neighbours share a colour. */
const BENEFIT_ICONS: IconName[] = ['tag-check', 'route', 'funnel', 'banknote-check', 'globe', 'headset', 'chart']
const BENEFIT_ACCENTS = ['gold', 'sky', 'indigo', 'gold', 'sky', 'indigo', 'gold'] as const

export function BenefitsSection() {
  const t = useT()
  const benefits = [1, 2, 3, 4, 5, 6, 7].map((n) => ({
    t: t(`benefit.${n}.t` as `benefit.${1 | 2 | 3 | 4 | 5 | 6 | 7}.t`),
    d: t(`benefit.${n}.d` as `benefit.${1 | 2 | 3 | 4 | 5 | 6 | 7}.d`),
    icon: BENEFIT_ICONS[n - 1],
    accent: BENEFIT_ACCENTS[n - 1],
  }))
  return (
    <section className="mt-14">
      <h2 className="text-center text-3xl font-bold text-white">
        {t('home.why.titleA')} <span className="grad-text">AffiLayer</span>
      </h2>
      <p className="mx-auto mt-3 max-w-2xl text-center text-slate-300">
        {t('home.why.sub')}
      </p>
      <div className="mt-8 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {benefits.map((b, i) => (
          <Reveal key={b.t} delay={(i % 3) * 80}>
          <div className={`benefit-card benefit-accent-${b.accent}`}>
            <span className="benefit-icon">
              <Icon name={b.icon} className="h-6 w-6" />
            </span>
            <h3 className="mt-4 text-lg font-bold text-white">{b.t}</h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-300">{b.d}</p>
          </div>
          </Reveal>
        ))}
        <Reveal delay={160}>
        <div className="benefit-cta benefit-accent-gold flex flex-col justify-between">
          <div>
            <span className="benefit-icon">
              <Icon name="sparkle" className="h-6 w-6" />
            </span>
            <h3 className="mt-4 text-lg font-bold text-white">{t('home.ready.title')}</h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-300">{t('home.ready.body')}</p>
          </div>
          <Link to="/register" className="pill-btn mt-4 self-start">{t('home.ready.cta')}</Link>
        </div>
        </Reveal>
      </div>
    </section>
  )
}

export function ContactForm() {
  const t = useT()
  const { user, loading } = useAuth()
  const [form, setForm] = useState({ name: '', email: '', subject: '', message: '' })
  const [sent, setSent] = useState(false)
  const [sending, setSending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) =>
    setForm((f) => ({ ...f, [k]: e.target.value }))

  // Supabase mode, signed out: the form cannot reach anyone (tickets
  // need a signed-in profile), so don't render a form that pretends
  // otherwise — point at sign-in or email instead. (H-8)
  const showSignInNote = !loading && !user

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    if (!user) {
      setError('Sign in to send a message.')
      return
    }
    setSending(true)
    const res = await createTicket(
      `${form.name} — ${form.subject}`,
      `${form.message}\n\nFrom: ${form.name} <${form.email}>`,
    )
    setSending(false)
    if (res.error) {
      setError(res.error)
      return
    }
    setSent(true)
  }

  return (
    <Reveal className="mt-14">
      <h2 className="text-center text-3xl font-bold text-white">
        {t('contact.titleA')} <span className="grad-text">{t('contact.titleB')}</span>
      </h2>
      <p className="mx-auto mt-3 max-w-xl text-center text-slate-300">
        {t('contact.sub')}
      </p>
      {sent ? (
        <div className="mx-auto mt-8 max-w-lg rounded-xl border border-green-500/40 bg-green-500/10 p-6 text-center">
          <p className="font-semibold text-white">{t('contact.sent.title')}</p>
          <p className="mt-2 text-sm text-slate-300">
            {t('contact.sent.body', { email: form.email })}
          </p>
        </div>
      ) : showSignInNote ? (
        <div className="mx-auto mt-8 max-w-lg rounded-xl border border-slate-700 bg-slate-800/60 p-6 text-center">
          <p className="text-sm text-slate-300">
            To send us a message, <Link to="/login" className="font-semibold text-amber-400 underline">sign in</Link> first — or email <a href="mailto:support@affilayer.com" className="font-semibold text-amber-400 underline">support@affilayer.com</a> directly.
          </p>
        </div>
      ) : (
        <form onSubmit={submit} className="mx-auto mt-8 max-w-lg space-y-3">
          <div>
            <label htmlFor="contact-name" className="mb-1 block text-sm font-semibold text-white">{t('contact.ph.name')}</label>
            <input id="contact-name" className="dark-field" placeholder={t('contact.ph.name')} required value={form.name} onChange={set('name')} />
          </div>
          <div>
            <label htmlFor="contact-email" className="mb-1 block text-sm font-semibold text-white">{t('contact.ph.email')}</label>
            <input id="contact-email" className="dark-field" type="email" placeholder={t('contact.ph.email')} required value={form.email} onChange={set('email')} />
          </div>
          <div>
            <label htmlFor="contact-subject" className="mb-1 block text-sm font-semibold text-white">{t('contact.ph.subject')}</label>
            <input id="contact-subject" className="dark-field" placeholder={t('contact.ph.subject')} required value={form.subject} onChange={set('subject')} />
          </div>
          <div>
            <label htmlFor="contact-message" className="mb-1 block text-sm font-semibold text-white">{t('contact.ph.message')}</label>
            <textarea id="contact-message" className="dark-field" placeholder={t('contact.ph.message')} rows={5} required value={form.message} onChange={set('message')} />
          </div>
          {error && (
            <p className="text-sm text-red-400">{error}</p>
          )}
          <button className="pill-btn w-full" disabled={sending}>{sending ? 'Sending…' : t('contact.send')}</button>
        </form>
      )}
    </Reveal>
  )
}

export function Home() {
  return (
    <PublicLayout>
      <Hero />
      <PromoVideo />
      <LaunchCampaignBanner />
      <NetworkActivityStrip />
      <ProductCards />
      <BenefitsSection />
      <BrowseByCountry />
      <ContactForm />
      <FollowAffiLayer />
    </PublicLayout>
  )
}

/** Homepage promo video — the AffiLayer promo (25 s, 720p), served
 *  from our own site as a native <video> so it AUTOPLAYS on load
 *  (muted — browsers only allow muted autoplay — looping, with
 *  controls so anyone can unmute). History: the YouTube iframe
 *  broke on Sojib's screen twice (standard embed 25 Nov, nocookie
 *  embed 27 Nov — both a grey box), then a thumbnail link (27 Nov).
 *  Sojib asked 27 Nov 19:55 for autoplay on the homepage: a
 *  self-hosted video is the only form that autoplays reliably —
 *  no embed, no YouTube dependency, nothing external to break.
 *  Files: public/promo.mp4 (the landscape promo) + poster. */
function PromoVideo() {
  const t = useT()
  // Audit FM2 (29 Nov 2026): the 6.6 MB file used to download on every
  // page view (autoPlay + preload="auto"), soft-404s included. Now only
  // metadata loads up front; playback (still muted + looping, as asked)
  // starts when the player scrolls into view, and never on Save-Data or
  // reduced-motion — the poster and the controls stay for a tap.
  const videoRef = useRef<HTMLVideoElement>(null)
  useEffect(() => {
    const v = videoRef.current
    if (!v || typeof IntersectionObserver === 'undefined') return
    const conn = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection
    if (conn?.saveData || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return
    const io = new IntersectionObserver((entries) => {
      for (const e of entries) {
        // Mute only the first auto-start, so a visitor who unmuted stays unmuted.
        if (e.isIntersecting) { if (!v.dataset.autostarted) { v.muted = true; v.dataset.autostarted = '1' } v.play().catch(() => undefined) }
        else if (!v.paused) v.pause()
      }
    }, { threshold: 0.5 })
    io.observe(v)
    return () => io.disconnect()
  }, [])
  return (
    <section className="mt-10">
      <Reveal>
        <h2 className="text-center text-2xl font-bold text-white">{t('home.video.title')}</h2>
        <div className="mx-auto mt-5 aspect-video max-w-3xl overflow-hidden rounded-2xl border border-slate-800">
          <video
            ref={videoRef}
            className="h-full w-full object-cover"
            src="/promo.mp4"
            poster="/promo-poster.jpg"
            muted
            loop
            playsInline
            controls
            preload="metadata"
          />
        </div>
        <p className="mt-3 text-center text-sm text-slate-400">
          <a
            href="https://www.youtube.com/watch?v=cAVqulSQk9g"
            target="_blank"
            rel="noreferrer"
            className="underline hover:text-white"
          >
            Watch on YouTube
          </a>
        </p>
      </Reveal>
    </section>
  )
}

/** Follow AffiLayer — confirmed social handles: YouTube and Medium
 *  (both @affilayer) plus Telegram @Affilayer (t.me/Affilayer).
 *  No other network is listed: no handle on record. */
function FollowAffiLayer() {
  const t = useT()
  return (
    <section className="mt-10 text-center">
      <Reveal>
        <h2 className="text-2xl font-bold text-white">{t('home.follow.title')}</h2>
        <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
          <a
            href="https://www.youtube.com/@affilayer"
            target="_blank"
            rel="noreferrer"
            aria-label="YouTube — @affilayer"
            title="YouTube — @affilayer"
            className="pill-btn-outline inline-flex items-center gap-2"
          >
            <Icon name="youtube" className="h-4 w-4" />
            YouTube — @affilayer
          </a>
          <a
            href="https://medium.com/@affilayer"
            target="_blank"
            rel="noreferrer"
            aria-label="Medium — @affilayer"
            title="Medium — @affilayer"
            className="pill-btn-outline inline-flex items-center gap-2"
          >
            <Icon name="medium" className="h-4 w-4" />
            Medium — @affilayer
          </a>
          <a
            href="https://t.me/Affilayer"
            target="_blank"
            rel="noreferrer"
            aria-label="Telegram — @Affilayer"
            title="Telegram — @Affilayer"
            className="pill-btn-outline inline-flex items-center gap-2"
          >
            <Icon name="telegram" className="h-4 w-4" />
            Telegram — @Affilayer
          </a>
        </div>
      </Reveal>
    </section>
  )
}

export function Advantages() {
  const t = useT()
  return (
    <PublicLayout>
      <h1 className="text-center text-3xl font-bold text-white md:text-4xl">
        What AffiLayer does <span className="grad-text">differently</span>
      </h1>
      <Slogan className="mx-auto mt-4 max-w-2xl text-center">{t('advantages.slogan')}</Slogan>
      <p className="mx-auto mt-4 max-w-2xl text-center text-slate-300">
        Most networks ask you to trust their numbers. We built AffiLayer so you can
        check them: auditable tracking, an append-only commission ledger, and
        approval flows on both sides.
      </p>
      <PageArt
        variant="advantages"
        label="Illustration: the AffiLayer hub connecting auditable tracking, the commission ledger and approval flows"
        nodes={['Auditable tracking', 'Ledger', 'Approval flows', 'Open records']}
        caption="what we do differently"
      />
      <PageHighlights
        items={[
          { icon: 'eye', text: 'Check our work — the numbers you see are the numbers in the ledger.' },
          { icon: 'users', text: 'Approval on both sides — affiliates apply, advertisers approve, nobody runs blind.' },
          { icon: 'shield', text: 'No promised results — we promise open records, not earnings.' },
        ]}
      />
      <BenefitsSection />
      <section className="mt-14 grid gap-4 md:grid-cols-2">
        <Reveal>
        <div className="lift h-full rounded-2xl border border-slate-800 bg-[#111C30]/60 p-6">
          <h2 className="text-xl font-bold text-white">For affiliates</h2>
          <p className="mt-2 text-sm text-slate-300">
            Direct offers and one SmartLink for everything else. Track every click,
            see every conversion, and get paid from a ledger — not a dashboard estimate.
          </p>
          <Link to="/register" className="pill-btn mt-4">Join as an affiliate</Link>
        </div>
        </Reveal>
        <Reveal delay={100}>
        <div className="lift h-full rounded-2xl border border-slate-800 bg-[#111C30]/60 p-6">
          <h2 className="text-xl font-bold text-white">For advertisers</h2>
          <p className="mt-2 text-sm text-slate-300">
            Publish offers with your own caps and traffic rules, approve the
            affiliates who run them, and review attributed conversions before they
            become payable.
          </p>
          <Link to="/register" className="pill-btn mt-4">Join as an advertiser</Link>
        </div>
        </Reveal>
      </section>
      <MoneyLinks current="/advantages" />
    </PublicLayout>
  )
}

export function About() {
  const t = useT()
  return (
    <PublicLayout>
      <h1 className="text-3xl font-bold text-white md:text-4xl">
        About <span className="grad-text">AffiLayer</span>
      </h1>
      <Slogan className="mt-4">{t('about.slogan')}</Slogan>
      <p className="mt-4 max-w-3xl text-slate-300">
        AffiLayer is a global CPA affiliate network operated by MarketSync Global LLC. The
        catalogue is focused by design — every offer states its payout and conversion
        definition up front — and applications and conversions are reviewed by hand.
      </p>
      <PageArt
        variant="about"
        label="Illustration: the AffiLayer hub connecting the three principles — tracking you can audit, the append-only ledger, approval on both sides"
        nodes={['Tracking you can audit', 'Append-only ledger', 'Approval on both sides']}
        caption="three principles"
      />
      <PageHighlights
        items={[
          { icon: 'building', text: 'Operated by MarketSync Global LLC, a registered company in New Mexico, USA.' },
          { icon: 'search', text: 'Tracking you can check — every click is linked to its sale.' },
          { icon: 'file', text: 'A ledger that cannot be silently rewritten — every change is recorded.' },
        ]}
      />
      <div className="mt-6 space-y-4 rounded-xl bg-white p-6 text-slate-700">
        <p>
          AffiLayer launched on <strong>7 November 2026</strong>. It is operated by{' '}
          <strong>MarketSync Global LLC</strong>, a registered company in New Mexico,
          USA, part of the{' '}
          <a href="https://marketsyncglobal.com" className="font-semibold text-amber-700 underline">
            MarketSync Global
          </a>{' '}
          holding group, founded in 2025. Advertisers publish offers with a clear payout
          model and conversion definition; affiliates promote those offers and earn
          commission on attributed conversions.
        </p>
        <p>
          The network is built around three principles: tracking that can be audited,
          a ledger that cannot be silently rewritten, and approval flows that keep
          both sides in control. Affiliates apply to offers, advertisers approve
          them, and conversions move through pending, approved, rejected or reversed
          states with a record of each change.
        </p>
        <p>
          We do not run traffic ourselves, we do not buy traffic on your behalf, and
          we do not promise results to either side — performance depends on the offer,
          the audience and the traffic. What we promise is that the numbers you see
          are the numbers in the ledger, and that payouts are reviewed by a person
          before money moves.
        </p>
        <p>
          The catalogue and the advertiser base expand offer by offer, under the same
          review standard that built them. Accounts are open — join, get approved, and
          run your first offer.
        </p>
      </div>
      <p className="mt-6">
        <Link to="/brand" className="font-semibold text-amber-400 hover:text-amber-300">Our brand, logos and press kit →</Link>
      </p>
      <StaticFaqs items={HOME_FAQS} />
    </PublicLayout>
  )
}

export function AdvertisersPage() {
  const t = useT()
  return (
    <PublicLayout>
      <h1 className="text-3xl font-bold text-white md:text-4xl">
        {t('adv.h1a')} <span className="grad-text">{t('adv.h1b')}</span>
      </h1>
      <Slogan className="mt-4">{t('adv.slogan')}</Slogan>
      <p className="mt-4 max-w-3xl text-slate-300">
        {t('adv.intro')}
      </p>
      <PageArt
        variant="advertisers"
        label="Illustration: the AffiLayer hub connecting publishing offers, approving affiliates, attributed conversions and spend control"
        nodes={[t('adv.card.1.t'), t('adv.card.2.t'), t('adv.card.3.t'), t('adv.card.4.t')]}
        caption="for advertisers"
      />
      <PageHighlights
        items={[
          { icon: 'tag', text: t('adv.hl.1') },
          { icon: 'users', text: t('adv.hl.2') },
          { icon: 'check', text: t('adv.hl.3') },
        ]}
      />
      <div className="mt-6 space-y-4">
        {[1, 2, 3, 4].map((n) => (
          <Reveal key={n}><div className="lift rounded-xl bg-white p-5 text-slate-900"><h2 className="font-semibold">{t(`adv.card.${n}.t` as `adv.card.${1 | 2 | 3 | 4}.t`)}</h2><p className="mt-1 text-sm text-slate-600">{t(`adv.card.${n}.d` as `adv.card.${1 | 2 | 3 | 4}.d`)}</p></div></Reveal>
        ))}
      </div>
      <FunnelSteps
        heading={t('adv.funnel.heading')}
        steps={[
          { n: '1', t: t('adv.funnel.1.t'), d: t('adv.funnel.1.d'), to: '/register', cta: t('adv.funnel.1.cta'), icon: 'user' },
          { n: '2', t: t('adv.funnel.2.t'), d: t('adv.funnel.2.d'), to: '/app/advertiser/create-offer', cta: t('adv.funnel.2.cta'), icon: 'plus' },
          { n: '3', t: t('adv.funnel.3.t'), d: t('adv.funnel.3.d'), to: '/app/advertiser/affiliates', cta: t('adv.funnel.3.cta'), icon: 'users' },
          { n: '4', t: t('adv.funnel.4.t'), d: t('adv.funnel.4.d'), to: '/app/advertiser/conversions', cta: t('adv.funnel.4.cta'), icon: 'chart' },
        ]}
      />
      <BalanceSteps
        heading={t('adv.balance.title')}
        sub={t('adv.balance.sub')}
        steps={[
          { n: '1', t: t('adv.balance.1.t'), d: t('adv.balance.1.d'), icon: 'wallet' },
          { n: '2', t: t('adv.balance.2.t'), d: t('adv.balance.2.d'), icon: 'banknote' },
          { n: '3', t: t('adv.balance.3.t'), d: t('adv.balance.3.d'), icon: 'tag' },
          { n: '4', t: t('adv.balance.4.t'), d: t('adv.balance.4.d'), icon: 'check' },
        ]}
        cta={{ label: t('adv.balance.cta'), to: '/app/advertiser/billing' }}
      />
      <Link to="/register" className="pill-btn mt-6">{t('adv.register')}</Link>
      <MoneyLinks current="/advertisers" />
      <PageFaqs which="advertisers" />
    </PublicLayout>
  )
}

export function AffiliatesPage() {
  const t = useT()
  return (
    <PublicLayout>
      <h1 className="text-3xl font-bold text-white md:text-4xl">
        {t('aff.h1a')} <span className="grad-text">{t('aff.h1b')}</span>
      </h1>
      <Slogan className="mt-4">{t('aff.slogan')}</Slogan>
      <p className="mt-4 max-w-3xl text-slate-300">
        {t('aff.intro')}
      </p>
      <PageArt
        variant="affiliates"
        label="Illustration: the AffiLayer hub connecting offers, tracking links, SmartLink and payouts from the ledger"
        nodes={[t('aff.card.1.t'), t('aff.card.2.t'), t('aff.card.3.t'), t('aff.card.5.t')]}
        caption="for affiliates"
      />
      <PageHighlights
        items={[
          { icon: 'tag', text: t('aff.hl.1') },
          { icon: 'link', text: t('aff.hl.2') },
          { icon: 'banknote', text: t('aff.hl.3') },
        ]}
      />
      <div className="mt-6 space-y-4">
        {[1, 2, 3, 4, 5].map((n) => (
          <Reveal key={n}><div className="lift rounded-xl bg-white p-5 text-slate-900"><h2 className="font-semibold">{t(`aff.card.${n}.t` as `aff.card.${1 | 2 | 3 | 4 | 5}.t`)}</h2><p className="mt-1 text-sm text-slate-600">{t(`aff.card.${n}.d` as `aff.card.${1 | 2 | 3 | 4 | 5}.d`)}</p></div></Reveal>
        ))}
      </div>
      <FunnelSteps
        heading={t('aff.funnel.heading')}
        steps={[
          { n: '1', t: t('aff.funnel.1.t'), d: t('aff.funnel.1.d'), to: '/register', cta: t('aff.funnel.1.cta'), icon: 'user' },
          { n: '2', t: t('aff.funnel.2.t'), d: t('aff.funnel.2.d'), to: '/onboarding', cta: t('aff.funnel.2.cta'), icon: 'shield' },
          { n: '3', t: t('aff.funnel.3.t'), d: t('aff.funnel.3.d'), to: '/offers', cta: t('aff.funnel.3.cta'), icon: 'tag' },
          { n: '4', t: t('aff.funnel.4.t'), d: t('aff.funnel.4.d'), to: '/app/affiliate/tracking-links', cta: t('aff.funnel.4.cta'), icon: 'link' },
          { n: '5', t: t('aff.funnel.5.t'), d: t('aff.funnel.5.d'), to: '/app/affiliate/earnings', cta: t('aff.funnel.5.cta'), icon: 'wallet' },
        ]}
      />
      <BalanceSteps
        heading={t('aff.balance.title')}
        sub={t('aff.balance.sub')}
        steps={[
          { n: '1', t: t('aff.balance.1.t'), d: t('aff.balance.1.d'), icon: 'tag' },
          { n: '2', t: t('aff.balance.2.t'), d: t('aff.balance.2.d'), icon: 'chart' },
          { n: '3', t: t('aff.balance.3.t'), d: t('aff.balance.3.d'), icon: 'wallet' },
          { n: '4', t: t('aff.balance.4.t'), d: t('aff.balance.4.d'), icon: 'banknote' },
        ]}
        cta={{ label: t('aff.balance.cta'), to: '/app/affiliate/payouts' }}
      />
      <Reveal><div className="lift mt-6 rounded-xl bg-amber-50 p-5 text-slate-900"><h2 className="font-semibold">{t('academy.clarity.title')}</h2><p className="mt-1 text-sm text-slate-600">{t('academy.clarity.body')}</p><Link to="/blog/publisher-guide-what-you-get-how-it-works" className="mt-3 inline-block font-semibold text-amber-700">{t('academy.clarity.cta')} →</Link></div></Reveal>
      <Reveal><div className="lift mt-6 rounded-xl bg-amber-50 p-5 text-slate-900"><h2 className="font-semibold">{t('aff.referral.t')}</h2><p className="mt-1 text-sm text-slate-600">{t('aff.referral.d')}</p></div></Reveal>
      <Link to="/register" className="pill-btn mt-6">{t('aff.register')}</Link>
      <MoneyLinks current="/affiliates" />
      <PageFaqs which="affiliates" />
    </PublicLayout>
  )
}

/** Numbered funnel path: each step links to the real next page in the app.
 *  Used on the /affiliates, /advertisers and /geo/:country pages. */
export function FunnelSteps({ heading, steps }: {
  heading: string
  steps: { n: string; t: string; d: string; to: string; cta: string; icon: IconName }[]
}) {
  // Column counts follow the step count so no row is left with a lone orphan:
  // 4 steps -> 2x2 at md, 4 across at lg; 5 steps -> 3 across (3+2), no lg
  // override; anything else keeps the previous 2/3 layout.
  const gridCls = steps.length === 4
    ? 'md:grid-cols-2 lg:grid-cols-4'
    : steps.length === 5
      ? 'md:grid-cols-3'
      : 'md:grid-cols-2 lg:grid-cols-3'
  const staggerCols = steps.length === 4 ? 4 : steps.length === 5 ? 3 : 3
  return (
    <section className="mt-14">
      <h2 className="text-center text-3xl font-bold text-white">{heading}</h2>
      <div className={`mt-8 grid gap-4 ${gridCls}`}>
        {steps.map((s, i) => (
          <Reveal key={s.t} delay={(i % staggerCols) * 80}>
          <div className="lift relative h-full rounded-2xl border border-slate-800 bg-[#111C30]/60 p-6">
            <div className="flex items-center gap-3">
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-amber-600 via-amber-500 to-amber-400 text-sm font-bold text-[#0B1220]" aria-hidden>{s.n}</span>
              <span className="text-amber-400"><Icon name={s.icon} className="h-5 w-5" /></span>
            </div>
            <h3 className="mt-3 text-lg font-bold text-white">{s.t}</h3>
            <p className="mt-1 text-sm text-slate-300">{s.d}</p>
            <Link to={s.to} className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-amber-400 hover:text-amber-300">
              {s.cta} <Icon name="arrow-right" className="h-4 w-4" />
            </Link>
          </div>
          </Reveal>
        ))}
      </div>
    </section>
  )
}

/** Classical balance flow, worded exactly as the built mechanics
 *  work: advertisers deposit → balance credited → offers run → pay
 *  per approved conversion; affiliates earn → balance in the ledger →
 *  save a USDT wallet → request a withdrawal. Copy-only section; the
 *  CTA links to the real dashboard page where the money actions live
 *  (Billing for advertisers, Payouts for affiliates). */
export function BalanceSteps({ heading, sub, steps, cta }: {
  heading: string
  sub: string
  steps: { n: string; t: string; d: string; icon: IconName }[]
  cta: { label: string; to: string }
}) {
  return (
    <section className="mt-14">
      <h2 className="text-center text-3xl font-bold text-white">{heading}</h2>
      <p className="mx-auto mt-3 max-w-2xl text-center text-slate-300">{sub}</p>
      <div className="mt-8 grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        {steps.map((s, i) => (
          <Reveal key={s.t} delay={(i % 4) * 80}>
            <div className="lift relative h-full rounded-2xl border border-slate-800 bg-[#111C30]/60 p-6">
              <div className="flex items-center gap-3">
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-amber-600 via-amber-500 to-amber-400 text-sm font-bold text-[#0B1220]" aria-hidden>{s.n}</span>
                <span className="text-amber-400"><Icon name={s.icon} className="h-5 w-5" /></span>
              </div>
              <h3 className="mt-3 text-lg font-bold text-white">{s.t}</h3>
              <p className="mt-1 text-sm text-slate-300">{s.d}</p>
            </div>
          </Reveal>
        ))}
      </div>
      <p className="mt-6 text-center">
        <Link to={cta.to} className="pill-btn">{cta.label}</Link>
      </p>
    </section>
  )
}

export function HowItWorks() {
  const t = useT()
  return (
    <PublicLayout>
      <h1 className="text-3xl font-bold text-white md:text-4xl">
        {t('how.h1a')} <span className="grad-text">{t('how.h1b')}</span>
      </h1>
      <Slogan className="mt-4">{t('how.slogan')}</Slogan>
      <PageArt
        variant="how"
        label="Illustration: the AffiLayer hub connecting the six steps — account creation, approval, offers and links, tracked clicks, attributed conversions, review and payout"
        nodes={[t('how.step.1.t'), t('how.step.2.t'), t('how.step.3.t'), t('how.step.4.t'), t('how.step.5.t'), t('how.step.6.t')]}
        caption="six steps, nothing hidden"
      />
      <PageHighlights
        items={[
          { icon: 'compass', text: t('how.hl.1') },
          { icon: 'search', text: t('how.hl.2') },
          { icon: 'banknote', text: t('how.hl.3') },
        ]}
      />
      <div className="mt-6 space-y-4">
        {[1, 2, 3, 4, 5, 6].map((n) => (
          <Reveal key={n}><div className="lift rounded-xl bg-white p-5 text-slate-900"><h2 className="font-semibold">{t(`how.step.${n}.t` as `how.step.${1 | 2 | 3 | 4 | 5 | 6}.t`)}</h2><p className="mt-1 text-sm text-slate-600">{t(`how.step.${n}.d` as `how.step.${1 | 2 | 3 | 4 | 5 | 6}.d`)}</p></div></Reveal>
        ))}
      </div>
      <Link to="/register" className="pill-btn mt-6">{t('how.register')}</Link>
      <MoneyLinks current="/how-it-works" />
      <PageFaqs which="how" />
    </PublicLayout>
  )
}

export function Faq() {
  const t = useT()
  return (
    <PublicLayout>
      <h1 className="text-3xl font-bold text-white md:text-4xl">
        Frequently asked <span className="grad-text">questions</span>
      </h1>
      <Slogan className="mt-4">{t('faq.slogan')}</Slogan>
      <p className="mt-4 max-w-3xl text-slate-300">
        Straight answers about joining, running traffic, and getting paid. If your
        question is not here, use the contact form on the home page.
      </p>
      <PageArt
        variant="faq"
        label="Illustration: the AffiLayer hub connecting the three questions every new user asks — joining, running traffic, getting paid"
        nodes={['Joining', 'Running traffic', 'Getting paid', 'Straight answers']}
        caption="straight answers, before you ask"
      />
      <PageHighlights
        items={[
          { icon: 'user', text: 'Joining — free to join; applications reviewed by our team.' },
          { icon: 'link', text: 'Running traffic — pick an offer or use one SmartLink; every click counts as yours.' },
          { icon: 'banknote', text: 'Getting paid — manual, admin-approved payouts, $50 minimum, paid weekly (some offers take up to a month), Net30 by default.' },
        ]}
      />
      {FAQ_GROUPS.map((g) => (
        <section key={g.group} className="mt-10">
          <h2 className="text-xl font-bold text-white">{g.group}</h2>
          <div className="mt-4 space-y-3">
            {g.items.map((item) => (
              <Reveal key={item.q}>
              <details className="lift rounded-xl bg-white p-5 text-slate-900">
                <summary className="cursor-pointer font-semibold">{item.q}</summary>
                <p className="mt-2 text-sm text-slate-600">{item.a}</p>
              </details>
              </Reveal>
            ))}
          </div>
        </section>
      ))}
    </PublicLayout>
  )
}

export function Contact() {
  const t = useT()
  return (
    <PublicLayout>
      <h1 className="text-3xl font-bold text-white md:text-4xl">
        Contact <span className="grad-text">us</span>
      </h1>
      <Slogan className="mt-4">{t('contact.slogan')}</Slogan>
      <p className="mt-4 max-w-3xl text-slate-300">
        For support, use the ticket system inside your account once you are
        registered. For general enquiries, email{' '}
        <span className="font-semibold text-white">{SUPPORT_EMAIL}</span> or use
        the form below.
      </p>
      <PageArt
        variant="contact"
        label="Illustration: the AffiLayer hub connecting email, in-app tickets and a reply from a real person"
        nodes={['support@affilayer.com', 'In-app tickets', 'A real reply', 'Include your tracking link']}
        caption="a real person answers"
      />
      <PageHighlights
        items={[
          { icon: 'mail', text: 'Email us — support@affilayer.com. Include your account email so we can find you.' },
          { icon: 'ticket', text: 'In-app tickets — registered users can raise a ticket from the dashboard.' },
          { icon: 'search', text: 'Tracking questions — include your tracking link so we can look it up.' },
        ]}
      />
      <ContactForm />
      <p className="mt-8 text-center text-sm text-[#8A97A8]">
        Include your account email and, for tracking questions, your tracking link.
      </p>
    </PublicLayout>
  )
}

export function Terms() {
  const t = useT()
  return (
    <PublicLayout>
      <h1 className="text-3xl font-bold text-white">Terms of Service</h1>
      <Slogan className="mt-4">{t('terms.slogan')}</Slogan>
      <p className="mt-2 text-sm text-slate-400">
        Operated by MarketSync Global LLC, New Mexico, USA. Last updated: 2 December 2026.
      </p>
      <PageArt
        variant="terms"
        label="Illustration: the AffiLayer hub connecting the service, commissions and traffic rules"
        nodes={['The service', 'Commissions', 'Traffic rules', 'Plain words']}
        caption="the rules, in plain words"
      />
      <PageHighlights
        items={[
          { icon: 'file', text: 'No guaranteed earnings — the network tracks and administers payouts; it does not promise results.' },
          { icon: 'banknote', text: 'Commissions on approved conversions only — recorded in the ledger; payouts manual, $50 minimum, paid weekly (some offers take up to a month), Net30 by default.' },
          { icon: 'alert', text: 'Prohibited traffic — incentivised, misleading or bot traffic is not accepted.' },
        ]}
      />
      <div className="mt-6 space-y-4 rounded-xl bg-white p-6 text-sm text-slate-700">
        <p><strong>1. The service.</strong> AffiLayer provides tracking, reporting and payout administration for affiliate marketing offers. It does not guarantee traffic, conversions or earnings.</p>
        <p><strong>2. Accounts.</strong> You are responsible for keeping your credentials secure and for activity under your account. Accounts may be suspended for fraud, misleading traffic or breach of these terms.</p>
        <p><strong>3. Offers and approval.</strong> Advertisers define offer terms. Affiliates must follow the stated traffic rules, countries and devices. Offers requiring approval may not be promoted until approved.</p>
        <p><strong>4. Commissions.</strong> Commission is earned only on conversions that are approved and not reversed, as recorded in the commission ledger. Payouts are manual and admin-approved, paid weekly, on a Net30 schedule by default: approved commissions become payable 30 days after the end of the month in which they were approved. VPN and software offers can take up to a month after they become payable, because the advertiser pays us late. The minimum payout is $50, paid in USDT (TRC20) or by bank transfer.</p>
        <p><strong>5. Prohibited traffic.</strong> Incentivised, misleading, bot, chat or otherwise fraudulent traffic is prohibited. Fraud signals may lead to review, rejection of conversions, or account suspension.</p>
        <p><strong>6. Advertiser funding and refunds.</strong> Advertisers fund their account before their offers can pay out. Funds are used only to pay approved commissions. If an advertiser stops using the network, unused funds can be requested back — write to support@affilayer.com and we will review the request, including any commissions still pending review. Funds held with us do not earn interest.</p>
        <p><strong>7. Chargebacks and disputes.</strong> If an advertiser disputes a conversion, we review the click, the traffic source, and the disputed conversion stays pending until the review is decided. If a payment made to us is charged back, or a payout fails, the commissions it covered may be reversed and the account reviewed. Either side may raise a dispute by emailing support@affilayer.com with your tracking link or conversion reference.</p>
        <p><strong>8. Reversals and review deadlines.</strong> A conversion that was approved can still be reversed if fraud, a tracking error or a breach of the offer rules is found afterwards; every reversal is recorded in the ledger with a reason, and the affiliate is notified. We review conversions promptly. If a conversion has been pending for more than 30 days, either side may ask support for a decision on it.</p>
        <p><strong>9. Taxes.</strong> You are responsible for your own taxes on commissions you earn or payments you make through AffiLayer. We do not give tax advice. Where the law requires it, we may ask for tax information before paying out, and may report payments to the tax authorities as required.</p>
        <p><strong>10. Restricted verticals and geographies.</strong> Offers must comply with the law in every country they target. We do not accept offers for illegal goods or services, deceptive financial products, or anything that misleads the visitor about what they are signing up for. Affiliates must follow advertising law in the countries they target, including any disclosure rules for advertising. We may refuse or remove any offer or account, and may restrict countries or verticals where we cannot operate lawfully.</p>
        <p><strong>11. Liability.</strong> AffiLayer provides tracking, reporting and payout administration as described here. We are not liable for the performance of any offer, the behaviour of any advertiser or affiliate, or earnings that were never guaranteed.</p>
        <p><strong>12. Changes and contact.</strong> These terms may be updated; the current version on this page applies. Questions about these terms: support@affilayer.com. These terms are governed by the laws of New Mexico, USA.</p>
        <p><strong>13. Changes we may make.</strong> We may change how AffiLayer works at any time when we need to, and — where the law allows — without prior notice. This includes: adding, changing, pausing or removing offers; changing payouts, caps, countries or availability; suspending or closing accounts that break these terms, send fraudulent traffic or threaten the security or operation of the network; correcting errors in tracking, reporting or payments; and pausing the service, in whole or in part, for maintenance, security or legal reasons. We may also update these Terms at any time. Changes to the service take effect as soon as they are applied, and changes to these Terms take effect when they are posted on this page. If you keep using AffiLayer after a change, you accept the change. Commissions already approved and recorded in the ledger are still governed by sections 4 and 8.</p>
        <p><strong>14. Referral programme.</strong> Approved affiliates may share their referral link. When someone registers through it, the referring affiliate earns 5% of that affiliate's approved commissions, for as long as both accounts stay in good standing. Referral commission is credited only when the referred affiliate's commission is approved, and is reversed if that commission is reversed. One tier only — referrals of referrals earn nothing. Self-referral is prohibited: referring your own account, accounts you control, or creating multiple accounts to earn referral commission is fraud and may lead to forfeiture of referral commission and account suspension. We may change the referral rate or end the programme at any time under section 13; referral commission already approved and recorded in the ledger is still governed by sections 4 and 8.</p>
      </div>
    </PublicLayout>
  )
}

export function Privacy() {
  const t = useT()
  return (
    <PublicLayout>
      <h1 className="text-3xl font-bold text-white">Privacy Policy</h1>
      <Slogan className="mt-4">{t('privacy.slogan')}</Slogan>
      <p className="mt-2 text-sm text-slate-400">
        Operated by MarketSync Global LLC, New Mexico, USA. Last updated: 10 November 2026.
      </p>
      <PageArt
        variant="privacy"
        label="Illustration: the AffiLayer hub connecting account data, tracking data and the promise never to sell personal data"
        nodes={['Account data', 'Tracking data', 'No sale', 'Your data']}
        caption="your data stays yours"
      />
      <PageHighlights
        items={[
          { icon: 'user', text: 'What we collect — account details, and the tracking data needed to run the network.' },
          { icon: 'eye', text: 'How we use it — tracking, attribution, payouts, fraud prevention and support.' },
          { icon: 'lock', text: 'No selling — we do not sell personal data.' },
        ]}
      />
      <div className="mt-6 space-y-4 rounded-xl bg-white p-6 text-sm text-slate-700">
        <p><strong>1. Data we collect.</strong> Account details you provide (email, name, payment profile), and tracking data needed to operate the network: clicks, offers, country, device, source and sub-parameters.</p>
        <p><strong>2. How we use it.</strong> To operate tracking and attribution, calculate commissions, process payouts, prevent fraud, and provide support.</p>
        <p><strong>3. Sharing.</strong> Aggregated or attributed performance data is shared with the advertiser or affiliate involved in a given click or conversion. We do not sell personal data.</p>
        <p><strong>4. Retention.</strong> Tracking and ledger records are kept for as long as needed for accounting, audit and dispute resolution, and for as long as the law requires. Account data is deleted when you ask us to delete your account, once those obligations end. Backups may keep copies for a short time after deletion.</p>
        <p><strong>5. Processors.</strong> We use Supabase for our database and sign-in, and Cloudflare for hosting and content delivery. They process data only to provide those services. Payouts are processed through the payment provider shown in your dashboard.</p>
        <p><strong>6. Your rights.</strong> You may ask for a copy of the personal data we hold about you, ask us to correct it, or ask us to delete your account data. Write to {SUPPORT_EMAIL}. We will answer within a reasonable time. Where deletion conflicts with a legal retention duty — for example, ledger records we must keep for accounting — we will tell you what has to be kept and why.</p>
        <p><strong>7. Where your data is processed.</strong> AffiLayer is operated by MarketSync Global LLC, a company registered in New Mexico, USA. Your data may be processed in the United States and in other countries where our infrastructure providers operate.</p>
        <p><strong>8. Contact.</strong> For privacy questions, email {SUPPORT_EMAIL}.</p>
      </div>
    </PublicLayout>
  )
}

export function Partner() {
  const t = useT()
  return (
    <PublicLayout>
      <h1 className="text-3xl font-bold text-white md:text-4xl">
        Become an <span className="grad-text">AffiLayer partner</span>
      </h1>
      <Slogan className="mt-4">{t('partner.slogan')}</Slogan>
      <p className="mt-4 max-w-3xl text-slate-300">
        AffiLayer grows through partners: networks, platforms, agencies and
        communities that want to bring their audience — or their advertisers —
        to a network they can audit. Partnership is a working relationship,
        not a badge: we agree what each side brings, and we review every
        application by hand.
      </p>
      <PageArt
        variant="partner"
        label="Illustration: the AffiLayer hub connecting partners, applications and shared growth"
        nodes={['Bring your audience', 'Bring your offers', 'Grow together', 'Reviewed by hand']}
        caption="build with us"
      />
      <PageHighlights
        items={[
          { icon: 'users', text: 'Bring your audience — introduce affiliates or advertisers from your community or platform.' },
          { icon: 'tag', text: 'Bring your offers — advertisers and offer owners can publish through the network with their own caps and rules.' },
          { icon: 'sparkle', text: 'Grow together — we review every partnership application ourselves. Tell us what you have in mind.' },
        ]}
      />
      <h2 className="mt-10 text-2xl font-bold text-white">How partnership starts</h2>
      <div className="mt-4 space-y-4">
        {[
          { n: '1', t: 'Tell us about yourself', d: 'Email partner@affilayer.com or use the contact form — who you are, what you bring, and what you need.' },
          { n: '2', t: 'We talk it through', d: 'A real person replies, and we agree the shape of the partnership.' },
          { n: '3', t: 'Start small, grow', d: 'We start with one offer, one audience, or one integration — and grow what works.' },
        ].map((s) => (
          <Reveal key={s.n}>
            <div className="lift flex h-full items-start gap-3 rounded-xl bg-white p-5 text-slate-900">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-amber-600 via-amber-500 to-amber-400 text-sm font-bold text-[#0B1220]" aria-hidden>{s.n}</span>
              <div>
                <h3 className="font-semibold">{s.t}</h3>
                <p className="mt-1 text-sm text-slate-600">{s.d}</p>
              </div>
            </div>
          </Reveal>
        ))}
      </div>
      <p className="mt-6 text-sm text-slate-400">
        There is no public partner directory yet — partnerships are agreed one by one.
      </p>
      <div className="mt-6 flex flex-wrap gap-3">
        <a href="mailto:partner@affilayer.com" className="pill-btn">Email partner@affilayer.com</a>
        <Link to="/contact" className="pill-btn-outline">Use the contact form</Link>
      </div>
    </PublicLayout>
  )
}

export function WhiteLabel() {
  const t = useT()
  return (
    <PublicLayout>
      <h1 className="text-3xl font-bold text-white md:text-4xl">
        White label <span className="grad-text">AffiLayer</span>
      </h1>
      <Slogan className="mt-4">{t('whitelabel.slogan')}</Slogan>
      <p className="mt-4 max-w-3xl text-slate-300">
        Run your own affiliate network under your own brand, powered by
        AffiLayer&apos;s tracking, ledger and payout administration. Your
        affiliates see your name; the tracking, attribution and commission
        ledger run on our engine.
      </p>
      <PageArt
        variant="whitelabel"
        label="Illustration: the AffiLayer hub connecting your brand, our tracking engine and a managed setup"
        nodes={['Your brand', 'Our engine', 'Managed setup', 'Your affiliates']}
        caption="your network, your name"
      />
      <PageHighlights
        items={[
          { icon: 'layers', text: 'Your brand, your domain — your network carries your name and your look. Your affiliates never see AffiLayer.' },
          { icon: 'search', text: 'Our tracking and ledger — full-funnel click tracking, attributed conversions and an append-only commission ledger.' },
          { icon: 'users', text: 'Managed setup — we set the network up with you and review applications and payouts the same way we do our own.' },
        ]}
      />
      <h2 className="mt-10 text-2xl font-bold text-white">What it includes</h2>
      <div className="mt-4 space-y-4">
        {[
          { t: 'Tracking links and SmartLink', d: 'Every click is counted as yours; mixed traffic routes through one SmartLink.' },
          { t: 'Offer and affiliate approval', d: 'Advertisers publish offers with caps and traffic rules; affiliates apply and are approved before they can run them.' },
          { t: 'Conversion review', d: 'Conversions move through pending, approved, rejected or reversed, with a record of each change.' },
          { t: 'Manual, admin-approved payouts', d: 'Approved commissions enter the ledger and become payable on a Net30 schedule by default. Payouts go out weekly once your balance passes $50, in USDT (TRC20) or by bank transfer. VPN and software offers can take up to a month after they become payable.' },
          { t: 'Reporting both sides see', d: 'Clicks, conversions, EPC and CR broken down by date, offer, country, device and source.' },
        ].map((s) => (
          <Reveal key={s.t}>
            <div className="lift flex h-full items-start gap-3 rounded-xl bg-white p-5 text-slate-900">
              <span className="rounded-lg bg-amber-500/10 p-2 text-amber-700"><Icon name="check" className="h-5 w-5" /></span>
              <div>
                <h3 className="font-semibold">{s.t}</h3>
                <p className="mt-1 text-sm text-slate-600">{s.d}</p>
              </div>
            </div>
          </Reveal>
        ))}
      </div>
      <p className="mt-6 text-sm text-slate-400">
        White-label setups are arranged one by one — there is no self-serve
        white-label plan yet. Pricing is agreed per setup; write to us to
        discuss yours.
      </p>
      <div className="mt-6 flex flex-wrap gap-3">
        <a href="mailto:partner@affilayer.com" className="pill-btn">Discuss a white-label setup</a>
        <Link to="/contact" className="pill-btn-outline">Use the contact form</Link>
      </div>
    </PublicLayout>
  )
}

export function Advertise() {
  const t = useT()
  return (
    <PublicLayout>
      <h1 className="text-3xl font-bold text-white md:text-4xl">
        Advertise with <span className="grad-text">AffiLayer</span>
      </h1>
      <Slogan className="mt-4">{t('advertise.slogan')}</Slogan>
      <p className="mt-4 max-w-3xl text-slate-300">
        AffiLayer puts your offer in front of affiliates who run traffic
        across many countries and verticals. You set the payout, the caps and
        the traffic rules — and you approve the affiliates. Conversions are
        reviewed by the network before anything becomes payable.
      </p>
      <PageArt
        variant="advertise"
        label="Illustration: the AffiLayer hub connecting campaigns, audiences and attributed conversions"
        nodes={['Your campaign', 'Your audience', 'Attribution', 'Reviewed payout']}
        caption="advertise with AffiLayer"
      />
      <PageHighlights
        items={[
          { icon: 'settings', text: 'Your rules, your caps — payout model, countries, devices, traffic sources, daily and total caps, all set by you.' },
          { icon: 'users', text: 'Approve who runs it — review affiliate applications before anyone can generate a tracking link.' },
          { icon: 'check', text: 'Pay for reviewed conversions — conversions move through pending, approved, rejected or reversed.' },
        ]}
      />
      <FunnelSteps
        heading="How a campaign works"
        steps={[
          { n: '1', t: 'Create an account', d: 'Register as an advertiser and complete onboarding.', to: '/register', cta: 'Register', icon: 'user' },
          { n: '2', t: 'Publish your offer', d: 'Set the payout model, caps, GEOs and traffic rules.', to: '/app/advertiser/create-offer', cta: 'Create offer', icon: 'plus' },
          { n: '3', t: 'Approve affiliates', d: 'Review applications before affiliates can run your offer.', to: '/app/advertiser/affiliates', cta: 'Review affiliates', icon: 'users' },
          { n: '4', t: 'Review conversions', d: 'Approve, reject or reverse attributed conversions.', to: '/app/advertiser/conversions', cta: 'See conversions', icon: 'chart' },
        ]}
      />
      <div className="mt-6 flex flex-wrap gap-3">
        <Link to="/register" className="pill-btn">Register as an advertiser</Link>
        <a href="mailto:support@affilayer.com" className="pill-btn-outline">Questions? support@affilayer.com</a>
      </div>
    </PublicLayout>
  )
}

/** Pricing: what AffiLayer costs, in plain words. There is no price
 *  list to publish — joining is free, advertisers pay only for
 *  conversions they have reviewed, and white-label pricing is agreed
 *  per setup. No tiers, prices, minimums or payout figures are
 *  invented here; if there is little to say, the model in words is
 *  the whole page. */
/** Public offer catalogue — the rates below are the affiliate rates
 *  recorded in the production database (offers table, status 'active'),
 *  verified 25 November 2026 under the zero-profit launch offer:
 *  NordVPN CPS 40%, Surfshark CPS 40%, NordPass CPS 30%, Sucuri CPA
 *  $57.25, NOWPayments CPS 25% of fees collected — 100% of each
 *  programme's gross payout, AffiLayer keeping 0% until 25 Feb 2027.
 *  The LosPollos Dating Smartlink stays active in the database for
 *  signed-in, approved affiliates, but it is NOT shown in this public
 *  catalogue — dating is kept off the public face of the network.
 *  All five need approval before they can be run
 *  (approval_required is true on every row); none carries a daily or
 *  monthly cap. When an offer changes in the database, this page must
 *  change with it — never edit a rate here alone. */
const PUBLIC_OFFERS: {
  name: string
  vertical: string
  model: 'CPA' | 'CPL' | 'CPS'
  rate: string
  conversion: string
  geo?: string
  note: string
  earn: string
}[] = [
  {
    name: 'NordVPN',
    vertical: 'VPN & Security',
    model: 'CPS',
    rate: '40% of sale',
    conversion: 'per new subscription sale',
    note: 'VPN subscriptions. You earn 40% of each new subscription sale.',
    earn: 'Share your link → a visitor buys a subscription → you earn 40% of the sale → paid weekly in USDT or by bank transfer once payable, $50 minimum, Net-30.',
  },
  {
    name: 'Surfshark',
    vertical: 'VPN & Security',
    model: 'CPS',
    rate: '40% of sale',
    conversion: 'per website purchase',
    note: 'VPN subscriptions. You earn 40% of each website purchase.',
    earn: 'Share your link → a visitor buys → you earn 40% of the purchase → paid weekly in USDT or by bank transfer once payable, $50 minimum, Net-30.',
  },
  {
    name: 'NordPass',
    vertical: 'VPN & Security',
    model: 'CPS',
    rate: '30% of sale',
    conversion: 'per new subscription sale',
    note: 'Password manager subscriptions. You earn 30% of each new subscription sale.',
    earn: 'Share your link → a visitor buys a subscription → you earn 30% of the sale → paid weekly in USDT or by bank transfer once payable, $50 minimum, Net-30.',
  },
  {
    name: 'Sucuri',
    vertical: 'Web Security',
    model: 'CPA',
    rate: '$57.25 per sale',
    conversion: 'per sale',
    note: 'Website security plans. $57.25 per sale on the Basic plan; higher plans pay more.',
    earn: 'Share your link → a visitor buys a plan → you earn $57.25 per sale → paid weekly in USDT or by bank transfer once payable, $50 minimum, Net-30.',
  },
  {
    name: 'NOWPayments',
    vertical: 'Crypto Payments',
    model: 'CPS',
    rate: '25% of fees collected',
    conversion: 'per referred merchant',
    note: 'Crypto payment processing for businesses. You earn 25% of the fees from merchants you refer.',
    earn: 'Share your link → a business signs up and takes payments → you earn 25% of the fees → paid weekly in USDT or by bank transfer once payable, $50 minimum, Net-30.',
  },
  {
    name: 'Finance Survey RevShare',
    vertical: 'Surveys',
    model: 'CPL',
    rate: '70% revenue share',
    conversion: 'per completed survey',
    note: 'Finance surveys for mobile users worldwide. You earn 70% revenue share on each completed survey. Daily cap 50 conversions.',
    earn: 'Share your link → a visitor completes a survey → you earn 70% revenue share → paid weekly in USDT or by bank transfer once payable, $50 minimum, Net-30.',
  },
  {
    name: '123 Quiz',
    vertical: 'Mobile Content - Videos',
    model: 'CPA',
    rate: '€9.08 per sign-up',
    conversion: 'per sign-up',
    note: '123 Quiz — mobile-only offer. You earn €9.08 per sign-up.',
    earn: 'Share your link → a visitor signs up → you earn €9.08 per sign-up → paid weekly in USDT or by bank transfer once payable, $50 minimum, Net-30.',
  },
  {
    name: 'NO Download Now PIN',
    vertical: 'Entertainment',
    model: 'CPA',
    rate: '€5.47 per sign-up',
    conversion: 'per sign-up',
    geo: 'Norway',
    note: 'NO Download Now PIN — mobile-only offer for Norway. You earn €5.47 per sign-up.',
    earn: 'Share your link → a visitor signs up → you earn €5.47 per sign-up → paid weekly in USDT or by bank transfer once payable, $50 minimum, Net-30.',
  },
  {
    name: 'Content Access',
    vertical: 'Mobile Content - Downloads',
    model: 'CPA',
    rate: '€4.48 per sign-up',
    conversion: 'per sign-up',
    geo: 'Slovenia',
    note: 'Content Access — mobile-only offer for Slovenia. You earn €4.48 per sign-up.',
    earn: 'Share your link → a visitor signs up → you earn €4.48 per sign-up → paid weekly in USDT or by bank transfer once payable, $50 minimum, Net-30.',
  },
  {
    name: '123 Quiz',
    vertical: 'Mobile Content - Games',
    model: 'CPA',
    rate: '€4.16 per sign-up',
    conversion: 'per sign-up',
    geo: 'Ghana',
    note: '123 Quiz — mobile-only offer for Ghana. You earn €4.16 per sign-up.',
    earn: 'Share your link → a visitor signs up → you earn €4.16 per sign-up → paid weekly in USDT or by bank transfer once payable, $50 minimum, Net-30.',
  },
  {
    name: '123 Quiz',
    vertical: 'Mobile Content - Videos',
    model: 'CPA',
    rate: '€3.84 per sign-up',
    conversion: 'per sign-up',
    geo: 'Bulgaria',
    note: '123 Quiz — mobile-only offer for Bulgaria. You earn €3.84 per sign-up.',
    earn: 'Share your link → a visitor signs up → you earn €3.84 per sign-up → paid weekly in USDT or by bank transfer once payable, $50 minimum, Net-30.',
  },
  {
    name: '123 Quiz',
    vertical: 'Mobile Content - Games',
    model: 'CPA',
    rate: '€3.84 per sign-up',
    conversion: 'per sign-up',
    geo: 'Ghana',
    note: '123 Quiz — mobile-only offer for Ghana. You earn €3.84 per sign-up.',
    earn: 'Share your link → a visitor signs up → you earn €3.84 per sign-up → paid weekly in USDT or by bank transfer once payable, $50 minimum, Net-30.',
  },
  {
    name: 'FR Metaplay PIN',
    vertical: 'Entertainment',
    model: 'CPA',
    rate: '€3.19 per sign-up',
    conversion: 'per sign-up',
    geo: 'France',
    note: 'FR Metaplay PIN — mobile-only offer for France. You earn €3.19 per sign-up.',
    earn: 'Share your link → a visitor signs up → you earn €3.19 per sign-up → paid weekly in USDT or by bank transfer once payable, $50 minimum, Net-30.',
  },
  {
    name: '123 Quiz',
    vertical: 'Mobile Content - Games',
    model: 'CPA',
    rate: '€2.88 per sign-up',
    conversion: 'per sign-up',
    geo: 'Chile',
    note: '123 Quiz — mobile-only offer for Chile. You earn €2.88 per sign-up.',
    earn: 'Share your link → a visitor signs up → you earn €2.88 per sign-up → paid weekly in USDT or by bank transfer once payable, $50 minimum, Net-30.',
  },
  {
    name: 'Unlimited Content',
    vertical: 'Mobile Content - Downloads',
    model: 'CPA',
    rate: '€2.88 per sign-up',
    conversion: 'per sign-up',
    geo: 'Turkey',
    note: 'Unlimited Content — mobile-only offer for Turkey. You earn €2.88 per sign-up.',
    earn: 'Share your link → a visitor signs up → you earn €2.88 per sign-up → paid weekly in USDT or by bank transfer once payable, $50 minimum, Net-30.',
  },
  {
    name: 'D3d3',
    vertical: 'Mobile Content - Downloads',
    model: 'CPA',
    rate: '€2.56 per sign-up',
    conversion: 'per sign-up',
    geo: 'United Arab Emirates',
    note: 'D3d3 — mobile-only offer for United Arab Emirates. You earn €2.56 per sign-up.',
    earn: 'Share your link → a visitor signs up → you earn €2.56 per sign-up → paid weekly in USDT or by bank transfer once payable, $50 minimum, Net-30.',
  },
  {
    name: 'FIFA WorldCup',
    vertical: 'Mobile Content - Videos',
    model: 'CPA',
    rate: '€2.56 per sign-up',
    conversion: 'per sign-up',
    geo: 'Poland',
    note: 'FIFA WorldCup — mobile-only offer for Poland. You earn €2.56 per sign-up.',
    earn: 'Share your link → a visitor signs up → you earn €2.56 per sign-up → paid weekly in USDT or by bank transfer once payable, $50 minimum, Net-30.',
  },
  {
    name: 'Trivia Game',
    vertical: 'Mobile Content - Games',
    model: 'CPA',
    rate: '€2.56 per sign-up',
    conversion: 'per sign-up',
    geo: 'Costa Rica',
    note: 'Trivia Game — mobile-only offer for Costa Rica. You earn €2.56 per sign-up.',
    earn: 'Share your link → a visitor signs up → you earn €2.56 per sign-up → paid weekly in USDT or by bank transfer once payable, $50 minimum, Net-30.',
  },
  {
    name: 'Movie Reviews',
    vertical: 'Mobile Content - Videos',
    model: 'CPA',
    rate: '€2.42 per sign-up',
    conversion: 'per sign-up',
    geo: 'United Arab Emirates',
    note: 'Movie Reviews — mobile-only offer for United Arab Emirates. You earn €2.42 per sign-up.',
    earn: 'Share your link → a visitor signs up → you earn €2.42 per sign-up → paid weekly in USDT or by bank transfer once payable, $50 minimum, Net-30.',
  },
  {
    name: '123 Quiz',
    vertical: 'Mobile Content - Games',
    model: 'CPA',
    rate: '€2.30 per sign-up',
    conversion: 'per sign-up',
    geo: 'Poland',
    note: '123 Quiz — mobile-only offer for Poland. You earn €2.30 per sign-up.',
    earn: 'Share your link → a visitor signs up → you earn €2.30 per sign-up → paid weekly in USDT or by bank transfer once payable, $50 minimum, Net-30.',
  },
  {
    name: '123 Quiz',
    vertical: 'Mobile Content - Games',
    model: 'CPA',
    rate: '€2.30 per sign-up',
    conversion: 'per sign-up',
    geo: 'Poland',
    note: '123 Quiz — mobile-only offer for Poland. You earn €2.30 per sign-up.',
    earn: 'Share your link → a visitor signs up → you earn €2.30 per sign-up → paid weekly in USDT or by bank transfer once payable, $50 minimum, Net-30.',
  },
  {
    name: 'D3d3',
    vertical: 'Mobile Content - Downloads',
    model: 'CPA',
    rate: '€2.11 per sign-up',
    conversion: 'per sign-up',
    geo: 'United Arab Emirates',
    note: 'D3d3 — mobile-only offer for United Arab Emirates. You earn €2.11 per sign-up.',
    earn: 'Share your link → a visitor signs up → you earn €2.11 per sign-up → paid weekly in USDT or by bank transfer once payable, $50 minimum, Net-30.',
  },
  {
    name: 'D3d3',
    vertical: 'Mobile Content - Downloads',
    model: 'CPA',
    rate: '€2.11 per sign-up',
    conversion: 'per sign-up',
    geo: 'United Arab Emirates',
    note: 'D3d3 — mobile-only offer for United Arab Emirates. You earn €2.11 per sign-up.',
    earn: 'Share your link → a visitor signs up → you earn €2.11 per sign-up → paid weekly in USDT or by bank transfer once payable, $50 minimum, Net-30.',
  },
  {
    name: 'D3d3',
    vertical: 'Mobile Content - Downloads',
    model: 'CPA',
    rate: '€2.05 per sign-up',
    conversion: 'per sign-up',
    geo: 'Switzerland',
    note: 'D3d3 — mobile-only offer for Switzerland. You earn €2.05 per sign-up.',
    earn: 'Share your link → a visitor signs up → you earn €2.05 per sign-up → paid weekly in USDT or by bank transfer once payable, $50 minimum, Net-30.',
  },
  {
    name: '123 Quiz',
    vertical: 'Mobile Content - Videos',
    model: 'CPA',
    rate: '€1.92 per sign-up',
    conversion: 'per sign-up',
    geo: 'Poland',
    note: '123 Quiz — mobile-only offer for Poland. You earn €1.92 per sign-up.',
    earn: 'Share your link → a visitor signs up → you earn €1.92 per sign-up → paid weekly in USDT or by bank transfer once payable, $50 minimum, Net-30.',
  },
  {
    name: '123 Quiz',
    vertical: 'Mobile Content - Games',
    model: 'CPA',
    rate: '€1.92 per sign-up',
    conversion: 'per sign-up',
    geo: 'Poland',
    note: '123 Quiz — mobile-only offer for Poland. You earn €1.92 per sign-up.',
    earn: 'Share your link → a visitor signs up → you earn €1.92 per sign-up → paid weekly in USDT or by bank transfer once payable, $50 minimum, Net-30.',
  },
  {
    name: 'D3d3',
    vertical: 'Mobile Content - Downloads',
    model: 'CPA',
    rate: '€1.92 per sign-up',
    conversion: 'per sign-up',
    geo: 'United Arab Emirates',
    note: 'D3d3 — mobile-only offer for United Arab Emirates. You earn €1.92 per sign-up.',
    earn: 'Share your link → a visitor signs up → you earn €1.92 per sign-up → paid weekly in USDT or by bank transfer once payable, $50 minimum, Net-30.',
  },
  {
    name: 'D3d3',
    vertical: 'Mobile Content - Downloads',
    model: 'CPA',
    rate: '€1.92 per sign-up',
    conversion: 'per sign-up',
    geo: 'Czech Republic',
    note: 'D3d3 — mobile-only offer for Czech Republic. You earn €1.92 per sign-up.',
    earn: 'Share your link → a visitor signs up → you earn €1.92 per sign-up → paid weekly in USDT or by bank transfer once payable, $50 minimum, Net-30.',
  },
  {
    name: 'D3d3',
    vertical: 'Mobile Content - Videos',
    model: 'CPA',
    rate: '€1.73 per sign-up',
    conversion: 'per sign-up',
    geo: 'Saudi Arabia',
    note: 'D3d3 — mobile-only offer for Saudi Arabia. You earn €1.73 per sign-up.',
    earn: 'Share your link → a visitor signs up → you earn €1.73 per sign-up → paid weekly in USDT or by bank transfer once payable, $50 minimum, Net-30.',
  },
  {
    name: 'Battle UP',
    vertical: 'Mobile Content - Games',
    model: 'CPA',
    rate: '€1.60 per sign-up',
    conversion: 'per sign-up',
    geo: 'Saudi Arabia',
    note: 'Battle UP — mobile-only offer for Saudi Arabia. You earn €1.60 per sign-up.',
    earn: 'Share your link → a visitor signs up → you earn €1.60 per sign-up → paid weekly in USDT or by bank transfer once payable, $50 minimum, Net-30.',
  },
  {
    name: 'D3d3',
    vertical: 'Mobile Content - Downloads',
    model: 'CPA',
    rate: '€1.60 per sign-up',
    conversion: 'per sign-up',
    geo: 'Saudi Arabia',
    note: 'D3d3 — mobile-only offer for Saudi Arabia. You earn €1.60 per sign-up.',
    earn: 'Share your link → a visitor signs up → you earn €1.60 per sign-up → paid weekly in USDT or by bank transfer once payable, $50 minimum, Net-30.',
  },
  {
    name: 'D3d3',
    vertical: 'Mobile Content - Downloads',
    model: 'CPA',
    rate: '€1.60 per sign-up',
    conversion: 'per sign-up',
    geo: 'Saudi Arabia',
    note: 'D3d3 — mobile-only offer for Saudi Arabia. You earn €1.60 per sign-up.',
    earn: 'Share your link → a visitor signs up → you earn €1.60 per sign-up → paid weekly in USDT or by bank transfer once payable, $50 minimum, Net-30.',
  },
  {
    name: 'Game X',
    vertical: 'Mobile Content - Games',
    model: 'CPA',
    rate: '€1.60 per sign-up',
    conversion: 'per sign-up',
    geo: 'Bahrain',
    note: 'Game X — mobile-only offer for Bahrain. You earn €1.60 per sign-up.',
    earn: 'Share your link → a visitor signs up → you earn €1.60 per sign-up → paid weekly in USDT or by bank transfer once payable, $50 minimum, Net-30.',
  },
  {
    name: 'Game X',
    vertical: 'Mobile Content - Games',
    model: 'CPA',
    rate: '€1.60 per sign-up',
    conversion: 'per sign-up',
    geo: 'Bahrain',
    note: 'Game X — mobile-only offer for Bahrain. You earn €1.60 per sign-up.',
    earn: 'Share your link → a visitor signs up → you earn €1.60 per sign-up → paid weekly in USDT or by bank transfer once payable, $50 minimum, Net-30.',
  },
  {
    name: 'D3d3',
    vertical: 'Mobile Content - Downloads',
    model: 'CPA',
    rate: '€1.46 per sign-up',
    conversion: 'per sign-up',
    geo: 'Kuwait',
    note: 'D3d3 — mobile-only offer for Kuwait. You earn €1.46 per sign-up.',
    earn: 'Share your link → a visitor signs up → you earn €1.46 per sign-up → paid weekly in USDT or by bank transfer once payable, $50 minimum, Net-30.',
  },
  {
    name: '123 Quiz',
    vertical: 'Mobile Content - Videos',
    model: 'CPA',
    rate: '€1.28 per sign-up',
    conversion: 'per sign-up',
    geo: 'Malaysia',
    note: '123 Quiz — mobile-only offer for Malaysia. You earn €1.28 per sign-up.',
    earn: 'Share your link → a visitor signs up → you earn €1.28 per sign-up → paid weekly in USDT or by bank transfer once payable, $50 minimum, Net-30.',
  },
  {
    name: '123 Quiz',
    vertical: 'Mobile Content - Videos',
    model: 'CPA',
    rate: '€1.28 per sign-up',
    conversion: 'per sign-up',
    geo: 'Malaysia',
    note: '123 Quiz — mobile-only offer for Malaysia. You earn €1.28 per sign-up.',
    earn: 'Share your link → a visitor signs up → you earn €1.28 per sign-up → paid weekly in USDT or by bank transfer once payable, $50 minimum, Net-30.',
  },
  {
    name: '123 Quiz',
    vertical: 'Mobile Content - Games',
    model: 'CPA',
    rate: '€1.28 per sign-up',
    conversion: 'per sign-up',
    geo: 'Saudi Arabia',
    note: '123 Quiz — mobile-only offer for Saudi Arabia. You earn €1.28 per sign-up.',
    earn: 'Share your link → a visitor signs up → you earn €1.28 per sign-up → paid weekly in USDT or by bank transfer once payable, $50 minimum, Net-30.',
  },
  {
    name: 'Movie Reviews',
    vertical: 'Mobile Content - Videos',
    model: 'CPA',
    rate: '€1.28 per sign-up',
    conversion: 'per sign-up',
    geo: 'Costa Rica',
    note: 'Movie Reviews — mobile-only offer for Costa Rica. You earn €1.28 per sign-up.',
    earn: 'Share your link → a visitor signs up → you earn €1.28 per sign-up → paid weekly in USDT or by bank transfer once payable, $50 minimum, Net-30.',
  },
  {
    name: 'Game X',
    vertical: 'Mobile Content - Games',
    model: 'CPA',
    rate: '€0.96 per sign-up',
    conversion: 'per sign-up',
    geo: 'Malaysia',
    note: 'Game X — mobile-only offer for Malaysia. You earn €0.96 per sign-up.',
    earn: 'Share your link → a visitor signs up → you earn €0.96 per sign-up → paid weekly in USDT or by bank transfer once payable, $50 minimum, Net-30.',
  },
  {
    name: 'Game X',
    vertical: 'Mobile Content - Downloads',
    model: 'CPA',
    rate: '€0.96 per sign-up',
    conversion: 'per sign-up',
    geo: 'Malaysia',
    note: 'Game X — mobile-only offer for Malaysia. You earn €0.96 per sign-up.',
    earn: 'Share your link → a visitor signs up → you earn €0.96 per sign-up → paid weekly in USDT or by bank transfer once payable, $50 minimum, Net-30.',
  },
  {
    name: 'Game X',
    vertical: 'Mobile Content - Games',
    model: 'CPA',
    rate: '€0.96 per sign-up',
    conversion: 'per sign-up',
    geo: 'Malaysia',
    note: 'Game X — mobile-only offer for Malaysia. You earn €0.96 per sign-up.',
    earn: 'Share your link → a visitor signs up → you earn €0.96 per sign-up → paid weekly in USDT or by bank transfer once payable, $50 minimum, Net-30.',
  },
  {
    name: 'Lucky Draw',
    vertical: 'Sweepstakes & Coupons - Others',
    model: 'CPA',
    rate: '€0.96 per sign-up',
    conversion: 'per sign-up',
    geo: 'Thailand',
    note: 'Lucky Draw — mobile-only offer for Thailand. You earn €0.96 per sign-up.',
    earn: 'Share your link → a visitor signs up → you earn €0.96 per sign-up → paid weekly in USDT or by bank transfer once payable, $50 minimum, Net-30.',
  },
  {
    name: 'VODAVIBE',
    vertical: 'Mobile Content - Videos',
    model: 'CPA',
    rate: '€0.96 per sign-up',
    conversion: 'per sign-up',
    geo: 'France',
    note: 'VODAVIBE — mobile-only offer for France. You earn €0.96 per sign-up.',
    earn: 'Share your link → a visitor signs up → you earn €0.96 per sign-up → paid weekly in USDT or by bank transfer once payable, $50 minimum, Net-30.',
  },
  {
    name: 'CZ Access to Content SMS',
    vertical: 'Entertainment',
    model: 'CPA',
    rate: '€0.91 per sign-up',
    conversion: 'per sign-up',
    geo: 'Czech Republic',
    note: 'CZ Access to Content SMS — mobile-only offer for Czech Republic. You earn €0.91 per sign-up.',
    earn: 'Share your link → a visitor signs up → you earn €0.91 per sign-up → paid weekly in USDT or by bank transfer once payable, $50 minimum, Net-30.',
  },
  {
    name: 'Movie Reviews',
    vertical: 'Mobile Content - Videos',
    model: 'CPA',
    rate: '€0.90 per sign-up',
    conversion: 'per sign-up',
    geo: 'India',
    note: 'Movie Reviews — mobile-only offer for India. You earn €0.90 per sign-up.',
    earn: 'Share your link → a visitor signs up → you earn €0.90 per sign-up → paid weekly in USDT or by bank transfer once payable, $50 minimum, Net-30.',
  },
  {
    name: 'Movie Reviews',
    vertical: 'Mobile Content - Videos',
    model: 'CPA',
    rate: '€0.77 per sign-up',
    conversion: 'per sign-up',
    geo: 'India',
    note: 'Movie Reviews — mobile-only offer for India. You earn €0.77 per sign-up.',
    earn: 'Share your link → a visitor signs up → you earn €0.77 per sign-up → paid weekly in USDT or by bank transfer once payable, $50 minimum, Net-30.',
  },
  {
    name: 'Quiz Challenge',
    vertical: 'Mobile Content - Games',
    model: 'CPA',
    rate: '€0.77 per sign-up',
    conversion: 'per sign-up',
    geo: 'Indonesia',
    note: 'Quiz Challenge — mobile-only offer for Indonesia. You earn €0.77 per sign-up.',
    earn: 'Share your link → a visitor signs up → you earn €0.77 per sign-up → paid weekly in USDT or by bank transfer once payable, $50 minimum, Net-30.',
  },
  {
    name: 'Quiz Challenge',
    vertical: 'Mobile Content - Games',
    model: 'CPA',
    rate: '€0.77 per sign-up',
    conversion: 'per sign-up',
    geo: 'Indonesia',
    note: 'Quiz Challenge — mobile-only offer for Indonesia. You earn €0.77 per sign-up.',
    earn: 'Share your link → a visitor signs up → you earn €0.77 per sign-up → paid weekly in USDT or by bank transfer once payable, $50 minimum, Net-30.',
  },
  {
    name: 'Game X',
    vertical: 'Mobile Content - Games',
    model: 'CPA',
    rate: '€0.70 per sign-up',
    conversion: 'per sign-up',
    geo: 'South Africa',
    note: 'Game X — mobile-only offer for South Africa. You earn €0.70 per sign-up.',
    earn: 'Share your link → a visitor signs up → you earn €0.70 per sign-up → paid weekly in USDT or by bank transfer once payable, $50 minimum, Net-30.',
  },
  {
    name: 'YT Fitness All Click2SMS',
    vertical: 'Entertainment',
    model: 'CPA',
    rate: '€0.70 per sign-up',
    conversion: 'per sign-up',
    geo: 'Mayotte',
    note: 'YT Fitness All Click2SMS — mobile-only offer for Mayotte. You earn €0.70 per sign-up.',
    earn: 'Share your link → a visitor signs up → you earn €0.70 per sign-up → paid weekly in USDT or by bank transfer once payable, $50 minimum, Net-30.',
  },
  {
    name: '123 Quiz',
    vertical: 'Mobile Content - Games',
    model: 'CPA',
    rate: '€0.64 per sign-up',
    conversion: 'per sign-up',
    geo: 'Thailand',
    note: '123 Quiz — mobile-only offer for Thailand. You earn €0.64 per sign-up.',
    earn: 'Share your link → a visitor signs up → you earn €0.64 per sign-up → paid weekly in USDT or by bank transfer once payable, $50 minimum, Net-30.',
  },
  {
    name: '123 Quiz',
    vertical: 'Mobile Content - Games',
    model: 'CPA',
    rate: '€0.64 per sign-up',
    conversion: 'per sign-up',
    geo: 'Thailand',
    note: '123 Quiz — mobile-only offer for Thailand. You earn €0.64 per sign-up.',
    earn: 'Share your link → a visitor signs up → you earn €0.64 per sign-up → paid weekly in USDT or by bank transfer once payable, $50 minimum, Net-30.',
  },
  {
    name: '123 Quiz',
    vertical: 'Mobile Content - Games',
    model: 'CPA',
    rate: '€0.64 per sign-up',
    conversion: 'per sign-up',
    geo: 'Thailand',
    note: '123 Quiz — mobile-only offer for Thailand. You earn €0.64 per sign-up.',
    earn: 'Share your link → a visitor signs up → you earn €0.64 per sign-up → paid weekly in USDT or by bank transfer once payable, $50 minimum, Net-30.',
  },
  {
    name: 'Battle UP',
    vertical: 'Mobile Content - Games',
    model: 'CPA',
    rate: '€0.64 per sign-up',
    conversion: 'per sign-up',
    geo: 'South Africa',
    note: 'Battle UP — mobile-only offer for South Africa. You earn €0.64 per sign-up.',
    earn: 'Share your link → a visitor signs up → you earn €0.64 per sign-up → paid weekly in USDT or by bank transfer once payable, $50 minimum, Net-30.',
  },
  {
    name: 'Call',
    vertical: 'Mobile Content - Downloads',
    model: 'CPA',
    rate: '€0.64 per sign-up',
    conversion: 'per sign-up',
    geo: 'France',
    note: 'Call — mobile-only offer for France. You earn €0.64 per sign-up.',
    earn: 'Share your link → a visitor signs up → you earn €0.64 per sign-up → paid weekly in USDT or by bank transfer once payable, $50 minimum, Net-30.',
  },
  {
    name: 'Celeb Videos',
    vertical: 'Mobile Content - Videos',
    model: 'CPA',
    rate: '€0.64 per sign-up',
    conversion: 'per sign-up',
    geo: 'Thailand',
    note: 'Celeb Videos — mobile-only offer for Thailand. You earn €0.64 per sign-up.',
    earn: 'Share your link → a visitor signs up → you earn €0.64 per sign-up → paid weekly in USDT or by bank transfer once payable, $50 minimum, Net-30.',
  },
  {
    name: 'D3d3',
    vertical: 'Mobile Content - Downloads',
    model: 'CPA',
    rate: '€0.64 per sign-up',
    conversion: 'per sign-up',
    geo: 'Ghana',
    note: 'D3d3 — mobile-only offer for Ghana. You earn €0.64 per sign-up.',
    earn: 'Share your link → a visitor signs up → you earn €0.64 per sign-up → paid weekly in USDT or by bank transfer once payable, $50 minimum, Net-30.',
  },
  {
    name: 'EE AI Art Download SMS',
    vertical: 'Entertainment',
    model: 'CPA',
    rate: '€0.64 per sign-up',
    conversion: 'per sign-up',
    geo: 'Estonia',
    note: 'EE AI Art Download SMS — mobile-only offer for Estonia. You earn €0.64 per sign-up.',
    earn: 'Share your link → a visitor signs up → you earn €0.64 per sign-up → paid weekly in USDT or by bank transfer once payable, $50 minimum, Net-30.',
  },
  {
    name: 'IN Starly PayU',
    vertical: 'Entertainment',
    model: 'CPA',
    rate: '€0.64 per sign-up',
    conversion: 'per sign-up',
    geo: 'India',
    note: 'IN Starly PayU — mobile-only offer for India. You earn €0.64 per sign-up.',
    earn: 'Share your link → a visitor signs up → you earn €0.64 per sign-up → paid weekly in USDT or by bank transfer once payable, $50 minimum, Net-30.',
  },
  {
    name: 'IN Starly PayU 7',
    vertical: 'Entertainment',
    model: 'CPA',
    rate: '€0.64 per sign-up',
    conversion: 'per sign-up',
    geo: 'India',
    note: 'IN Starly PayU 7 — mobile-only offer for India. You earn €0.64 per sign-up.',
    earn: 'Share your link → a visitor signs up → you earn €0.64 per sign-up → paid weekly in USDT or by bank transfer once payable, $50 minimum, Net-30.',
  },
  {
    name: 'Kathalok',
    vertical: 'Mobile Content - Videos',
    model: 'CPA',
    rate: '€0.64 per sign-up',
    conversion: 'per sign-up',
    geo: 'India',
    note: 'Kathalok — mobile-only offer for India. You earn €0.64 per sign-up.',
    earn: 'Share your link → a visitor signs up → you earn €0.64 per sign-up → paid weekly in USDT or by bank transfer once payable, $50 minimum, Net-30.',
  },
  {
    name: '123 Quiz',
    vertical: 'Mobile Content - Downloads',
    model: 'CPA',
    rate: '€0.51 per sign-up',
    conversion: 'per sign-up',
    geo: 'Bulgaria',
    note: '123 Quiz — mobile-only offer for Bulgaria. You earn €0.51 per sign-up.',
    earn: 'Share your link → a visitor signs up → you earn €0.51 per sign-up → paid weekly in USDT or by bank transfer once payable, $50 minimum, Net-30.',
  },
  {
    name: 'Love Zone',
    vertical: 'Mobile Content - Downloads',
    model: 'CPA',
    rate: '€0.51 per sign-up',
    conversion: 'per sign-up',
    geo: 'Thailand',
    note: 'Love Zone — mobile-only offer for Thailand. You earn €0.51 per sign-up.',
    earn: 'Share your link → a visitor signs up → you earn €0.51 per sign-up → paid weekly in USDT or by bank transfer once payable, $50 minimum, Net-30.',
  },
  {
    name: 'Magic',
    vertical: 'Mobile Content - Games',
    model: 'CPA',
    rate: '€0.51 per sign-up',
    conversion: 'per sign-up',
    geo: 'Myanmar',
    note: 'Magic — mobile-only offer for Myanmar. You earn €0.51 per sign-up.',
    earn: 'Share your link → a visitor signs up → you earn €0.51 per sign-up → paid weekly in USDT or by bank transfer once payable, $50 minimum, Net-30.',
  },
  {
    name: 'Movie Reviews',
    vertical: 'Mobile Content - Videos',
    model: 'CPA',
    rate: '€0.51 per sign-up',
    conversion: 'per sign-up',
    geo: 'South Africa',
    note: 'Movie Reviews — mobile-only offer for South Africa. You earn €0.51 per sign-up.',
    earn: 'Share your link → a visitor signs up → you earn €0.51 per sign-up → paid weekly in USDT or by bank transfer once payable, $50 minimum, Net-30.',
  },
  {
    name: 'PK Metaplay BILL Jazz PIN',
    vertical: 'Entertainment',
    model: 'CPA',
    rate: '€0.51 per sign-up',
    conversion: 'per sign-up',
    geo: 'Pakistan',
    note: 'PK Metaplay BILL Jazz PIN — mobile-only offer for Pakistan. You earn €0.51 per sign-up.',
    earn: 'Share your link → a visitor signs up → you earn €0.51 per sign-up → paid weekly in USDT or by bank transfer once payable, $50 minimum, Net-30.',
  },
  {
    name: 'PK Sypee Jazz PIN',
    vertical: 'Entertainment',
    model: 'CPA',
    rate: '€0.51 per sign-up',
    conversion: 'per sign-up',
    geo: 'Pakistan',
    note: 'PK Sypee Jazz PIN — mobile-only offer for Pakistan. You earn €0.51 per sign-up.',
    earn: 'Share your link → a visitor signs up → you earn €0.51 per sign-up → paid weekly in USDT or by bank transfer once payable, $50 minimum, Net-30.',
  },
  {
    name: 'Watch Videos',
    vertical: 'Mobile Content - Wellness',
    model: 'CPA',
    rate: '€0.51 per sign-up',
    conversion: 'per sign-up',
    geo: 'Thailand',
    note: 'Watch Videos — mobile-only offer for Thailand. You earn €0.51 per sign-up.',
    earn: 'Share your link → a visitor signs up → you earn €0.51 per sign-up → paid weekly in USDT or by bank transfer once payable, $50 minimum, Net-30.',
  },
  {
    name: 'Watch Videos',
    vertical: 'Mobile Content - Wellness',
    model: 'CPA',
    rate: '€0.51 per sign-up',
    conversion: 'per sign-up',
    geo: 'Thailand',
    note: 'Watch Videos — mobile-only offer for Thailand. You earn €0.51 per sign-up.',
    earn: 'Share your link → a visitor signs up → you earn €0.51 per sign-up → paid weekly in USDT or by bank transfer once payable, $50 minimum, Net-30.',
  },
  {
    name: 'Gamesbeat',
    vertical: 'Gaming & Software',
    model: 'CPA',
    rate: '€0.48 per sign-up',
    conversion: 'per sign-up',
    geo: 'Portugal',
    note: 'Gamesbeat — mobile-only offer for Portugal. You earn €0.48 per sign-up.',
    earn: 'Share your link → a visitor signs up → you earn €0.48 per sign-up → paid weekly in USDT or by bank transfer once payable, $50 minimum, Net-30.',
  },
  {
    name: 'PT Download File SMS',
    vertical: 'Entertainment',
    model: 'CPA',
    rate: '€0.47 per sign-up',
    conversion: 'per sign-up',
    geo: 'Portugal',
    note: 'PT Download File SMS — mobile-only offer for Portugal. You earn €0.47 per sign-up.',
    earn: 'Share your link → a visitor signs up → you earn €0.47 per sign-up → paid weekly in USDT or by bank transfer once payable, $50 minimum, Net-30.',
  },
  {
    name: '123 Quiz',
    vertical: 'Mobile Content - Games',
    model: 'CPA',
    rate: '€0.46 per sign-up',
    conversion: 'per sign-up',
    geo: 'Thailand',
    note: '123 Quiz — mobile-only offer for Thailand. You earn €0.46 per sign-up.',
    earn: 'Share your link → a visitor signs up → you earn €0.46 per sign-up → paid weekly in USDT or by bank transfer once payable, $50 minimum, Net-30.',
  },
  {
    name: '123 Quiz',
    vertical: 'Mobile Content - Videos',
    model: 'CPA',
    rate: '€0.46 per sign-up',
    conversion: 'per sign-up',
    geo: 'Thailand',
    note: '123 Quiz — mobile-only offer for Thailand. You earn €0.46 per sign-up.',
    earn: 'Share your link → a visitor signs up → you earn €0.46 per sign-up → paid weekly in USDT or by bank transfer once payable, $50 minimum, Net-30.',
  },
  {
    name: '123 Quiz',
    vertical: 'Mobile Content - Games',
    model: 'CPA',
    rate: '€0.46 per sign-up',
    conversion: 'per sign-up',
    geo: 'Thailand',
    note: '123 Quiz — mobile-only offer for Thailand. You earn €0.46 per sign-up.',
    earn: 'Share your link → a visitor signs up → you earn €0.46 per sign-up → paid weekly in USDT or by bank transfer once payable, $50 minimum, Net-30.',
  },
  {
    name: '123 Quiz',
    vertical: 'Mobile Content - Games',
    model: 'CPA',
    rate: '€0.46 per sign-up',
    conversion: 'per sign-up',
    geo: 'Thailand',
    note: '123 Quiz — mobile-only offer for Thailand. You earn €0.46 per sign-up.',
    earn: 'Share your link → a visitor signs up → you earn €0.46 per sign-up → paid weekly in USDT or by bank transfer once payable, $50 minimum, Net-30.',
  },
  {
    name: '123 Quiz',
    vertical: 'Mobile Content - Games',
    model: 'CPA',
    rate: '€0.46 per sign-up',
    conversion: 'per sign-up',
    geo: 'Thailand',
    note: '123 Quiz — mobile-only offer for Thailand. You earn €0.46 per sign-up.',
    earn: 'Share your link → a visitor signs up → you earn €0.46 per sign-up → paid weekly in USDT or by bank transfer once payable, $50 minimum, Net-30.',
  },
  {
    name: 'Celeb Videos',
    vertical: 'Mobile Content - Videos',
    model: 'CPA',
    rate: '€0.46 per sign-up',
    conversion: 'per sign-up',
    geo: 'Thailand',
    note: 'Celeb Videos — mobile-only offer for Thailand. You earn €0.46 per sign-up.',
    earn: 'Share your link → a visitor signs up → you earn €0.46 per sign-up → paid weekly in USDT or by bank transfer once payable, $50 minimum, Net-30.',
  },
  {
    name: 'Gangstar',
    vertical: 'Gaming & Software',
    model: 'CPA',
    rate: '€0.46 per sign-up',
    conversion: 'per sign-up',
    geo: 'Thailand',
    note: 'Gangstar — mobile-only offer for Thailand. You earn €0.46 per sign-up.',
    earn: 'Share your link → a visitor signs up → you earn €0.46 per sign-up → paid weekly in USDT or by bank transfer once payable, $50 minimum, Net-30.',
  },
  {
    name: 'Love Zone',
    vertical: 'Mobile Content - Videos',
    model: 'CPA',
    rate: '€0.46 per sign-up',
    conversion: 'per sign-up',
    geo: 'Thailand',
    note: 'Love Zone — mobile-only offer for Thailand. You earn €0.46 per sign-up.',
    earn: 'Share your link → a visitor signs up → you earn €0.46 per sign-up → paid weekly in USDT or by bank transfer once payable, $50 minimum, Net-30.',
  },
  {
    name: 'MiracleHoro',
    vertical: 'Mobile Content - Videos',
    model: 'CPA',
    rate: '€0.46 per sign-up',
    conversion: 'per sign-up',
    geo: 'Thailand',
    note: 'MiracleHoro — mobile-only offer for Thailand. You earn €0.46 per sign-up.',
    earn: 'Share your link → a visitor signs up → you earn €0.46 per sign-up → paid weekly in USDT or by bank transfer once payable, $50 minimum, Net-30.',
  },
  {
    name: 'Pista de Hielo',
    vertical: 'Mobile Content - Games',
    model: 'CPA',
    rate: '€0.46 per sign-up',
    conversion: 'per sign-up',
    geo: 'Mexico',
    note: 'Pista de Hielo — mobile-only offer for Mexico. You earn €0.46 per sign-up.',
    earn: 'Share your link → a visitor signs up → you earn €0.46 per sign-up → paid weekly in USDT or by bank transfer once payable, $50 minimum, Net-30.',
  },
  {
    name: 'Zen',
    vertical: 'Mobile Content - Wellness',
    model: 'CPA',
    rate: '€0.46 per sign-up',
    conversion: 'per sign-up',
    geo: 'Thailand',
    note: 'Zen — mobile-only offer for Thailand. You earn €0.46 per sign-up.',
    earn: 'Share your link → a visitor signs up → you earn €0.46 per sign-up → paid weekly in USDT or by bank transfer once payable, $50 minimum, Net-30.',
  },
  {
    name: 'Love Zone',
    vertical: 'Mobile Content - Glamour',
    model: 'CPA',
    rate: '€0.45 per sign-up',
    conversion: 'per sign-up',
    geo: 'Thailand',
    note: 'Love Zone — mobile-only offer for Thailand. You earn €0.45 per sign-up.',
    earn: 'Share your link → a visitor signs up → you earn €0.45 per sign-up → paid weekly in USDT or by bank transfer once payable, $50 minimum, Net-30.',
  },
  {
    name: 'Love Zone',
    vertical: 'Mobile Content - Videos',
    model: 'CPA',
    rate: '€0.45 per sign-up',
    conversion: 'per sign-up',
    geo: 'Thailand',
    note: 'Love Zone — mobile-only offer for Thailand. You earn €0.45 per sign-up.',
    earn: 'Share your link → a visitor signs up → you earn €0.45 per sign-up → paid weekly in USDT or by bank transfer once payable, $50 minimum, Net-30.',
  },
  {
    name: 'Movie Reviews',
    vertical: 'Mobile Content - Videos',
    model: 'CPA',
    rate: '€0.44 per sign-up',
    conversion: 'per sign-up',
    geo: 'Russia',
    note: 'Movie Reviews — mobile-only offer for Russia. You earn €0.44 per sign-up.',
    earn: 'Share your link → a visitor signs up → you earn €0.44 per sign-up → paid weekly in USDT or by bank transfer once payable, $50 minimum, Net-30.',
  },
  {
    name: 'Prizes',
    vertical: 'Mobile Content - Downloads',
    model: 'CPA',
    rate: '€0.38 per sign-up',
    conversion: 'per sign-up',
    geo: 'Mexico',
    note: 'Prizes — mobile-only offer for Mexico. You earn €0.38 per sign-up.',
    earn: 'Share your link → a visitor signs up → you earn €0.38 per sign-up → paid weekly in USDT or by bank transfer once payable, $50 minimum, Net-30.',
  },
  {
    name: 'Prizes',
    vertical: 'Sweepstakes & Coupons - Electronics',
    model: 'CPA',
    rate: '€0.38 per sign-up',
    conversion: 'per sign-up',
    geo: 'Mexico',
    note: 'Prizes — mobile-only offer for Mexico. You earn €0.38 per sign-up.',
    earn: 'Share your link → a visitor signs up → you earn €0.38 per sign-up → paid weekly in USDT or by bank transfer once payable, $50 minimum, Net-30.',
  },
  {
    name: 'Rush Games',
    vertical: 'Mobile Content - Games',
    model: 'CPA',
    rate: '€0.38 per sign-up',
    conversion: 'per sign-up',
    geo: 'Kenya',
    note: 'Rush Games — mobile-only offer for Kenya. You earn €0.38 per sign-up.',
    earn: 'Share your link → a visitor signs up → you earn €0.38 per sign-up → paid weekly in USDT or by bank transfer once payable, $50 minimum, Net-30.',
  },
  {
    name: 'Gamez Globe',
    vertical: 'Gaming & Software',
    model: 'CPA',
    rate: '€0.32 per sign-up',
    conversion: 'per sign-up',
    geo: 'Sri Lanka',
    note: 'Gamez Globe — mobile-only offer for Sri Lanka. You earn €0.32 per sign-up.',
    earn: 'Share your link → a visitor signs up → you earn €0.32 per sign-up → paid weekly in USDT or by bank transfer once payable, $50 minimum, Net-30.',
  },
  {
    name: 'GH Story Portal MTN 2 Click',
    vertical: 'Entertainment',
    model: 'CPA',
    rate: '€0.32 per sign-up',
    conversion: 'per sign-up',
    geo: 'Ghana',
    note: 'GH Story Portal MTN 2 Click — mobile-only offer for Ghana. You earn €0.32 per sign-up.',
    earn: 'Share your link → a visitor signs up → you earn €0.32 per sign-up → paid weekly in USDT or by bank transfer once payable, $50 minimum, Net-30.',
  },
  {
    name: 'Jogos de Sempre',
    vertical: 'Gaming & Software',
    model: 'CPA',
    rate: '€0.32 per sign-up',
    conversion: 'per sign-up',
    geo: 'Brazil',
    note: 'Jogos de Sempre — mobile-only offer for Brazil. You earn €0.32 per sign-up.',
    earn: 'Share your link → a visitor signs up → you earn €0.32 per sign-up → paid weekly in USDT or by bank transfer once payable, $50 minimum, Net-30.',
  },
  {
    name: 'NG Game Win Evina MTN 2 Click',
    vertical: 'Gaming & Software',
    model: 'CPA',
    rate: '€0.29 per sign-up',
    conversion: 'per sign-up',
    geo: 'Nigeria',
    note: 'NG Game Win Evina MTN 2 Click — mobile-only offer for Nigeria. You earn €0.29 per sign-up.',
    earn: 'Share your link → a visitor signs up → you earn €0.29 per sign-up → paid weekly in USDT or by bank transfer once payable, $50 minimum, Net-30.',
  },
  {
    name: 'ZW Hardy Games Econet PIN',
    vertical: 'Gaming & Software',
    model: 'CPA',
    rate: '€0.29 per sign-up',
    conversion: 'per sign-up',
    geo: 'Zimbabwe',
    note: 'ZW Hardy Games Econet PIN — mobile-only offer for Zimbabwe. You earn €0.29 per sign-up.',
    earn: 'Share your link → a visitor signs up → you earn €0.29 per sign-up → paid weekly in USDT or by bank transfer once payable, $50 minimum, Net-30.',
  },
  {
    name: 'GH HomiTV Videos MTN 2 click',
    vertical: 'Entertainment',
    model: 'CPA',
    rate: '€0.26 per sign-up',
    conversion: 'per sign-up',
    geo: 'Ghana',
    note: 'GH HomiTV Videos MTN 2 click — mobile-only offer for Ghana. You earn €0.26 per sign-up.',
    earn: 'Share your link → a visitor signs up → you earn €0.26 per sign-up → paid weekly in USDT or by bank transfer once payable, $50 minimum, Net-30.',
  },
  {
    name: 'JO MAGZMOBI All PIN',
    vertical: 'Entertainment',
    model: 'CPA',
    rate: '€0.26 per sign-up',
    conversion: 'per sign-up',
    geo: 'Jordan',
    note: 'JO MAGZMOBI All PIN — mobile-only offer for Jordan. You earn €0.26 per sign-up.',
    earn: 'Share your link → a visitor signs up → you earn €0.26 per sign-up → paid weekly in USDT or by bank transfer once payable, $50 minimum, Net-30.',
  },
  {
    name: 'JO Metaplay All PIN',
    vertical: 'Entertainment',
    model: 'CPA',
    rate: '€0.26 per sign-up',
    conversion: 'per sign-up',
    geo: 'Jordan',
    note: 'JO Metaplay All PIN — mobile-only offer for Jordan. You earn €0.26 per sign-up.',
    earn: 'Share your link → a visitor signs up → you earn €0.26 per sign-up → paid weekly in USDT or by bank transfer once payable, $50 minimum, Net-30.',
  },
  {
    name: 'LK Metaplay Hutch PIN',
    vertical: 'Entertainment',
    model: 'CPA',
    rate: '€0.26 per sign-up',
    conversion: 'per sign-up',
    geo: 'Sri Lanka',
    note: 'LK Metaplay Hutch PIN — mobile-only offer for Sri Lanka. You earn €0.26 per sign-up.',
    earn: 'Share your link → a visitor signs up → you earn €0.26 per sign-up → paid weekly in USDT or by bank transfer once payable, $50 minimum, Net-30.',
  },
  {
    name: 'ReadGrid',
    vertical: 'Entertainment',
    model: 'CPA',
    rate: '€0.26 per sign-up',
    conversion: 'per sign-up',
    geo: 'Kenya',
    note: 'ReadGrid — mobile-only offer for Kenya. You earn €0.26 per sign-up.',
    earn: 'Share your link → a visitor signs up → you earn €0.26 per sign-up → paid weekly in USDT or by bank transfer once payable, $50 minimum, Net-30.',
  },
  {
    name: 'ZGame',
    vertical: 'Gaming & Software',
    model: 'CPA',
    rate: '€0.26 per sign-up',
    conversion: 'per sign-up',
    geo: 'Nigeria',
    note: 'ZGame — mobile-only offer for Nigeria. You earn €0.26 per sign-up.',
    earn: 'Share your link → a visitor signs up → you earn €0.26 per sign-up → paid weekly in USDT or by bank transfer once payable, $50 minimum, Net-30.',
  },
  {
    name: 'City Defender',
    vertical: 'Gaming & Software',
    model: 'CPA',
    rate: '€0.22 per sign-up',
    conversion: 'per sign-up',
    geo: 'Nigeria',
    note: 'City Defender — mobile-only offer for Nigeria. You earn €0.22 per sign-up.',
    earn: 'Share your link → a visitor signs up → you earn €0.22 per sign-up → paid weekly in USDT or by bank transfer once payable, $50 minimum, Net-30.',
  },
  {
    name: 'GH 233 Comics MTN 2 Click',
    vertical: 'Entertainment',
    model: 'CPA',
    rate: '€0.22 per sign-up',
    conversion: 'per sign-up',
    geo: 'Ghana',
    note: 'GH 233 Comics MTN 2 Click — mobile-only offer for Ghana. You earn €0.22 per sign-up.',
    earn: 'Share your link → a visitor signs up → you earn €0.22 per sign-up → paid weekly in USDT or by bank transfer once payable, $50 minimum, Net-30.',
  },
  {
    name: 'MM Get Access ATOM PIN',
    vertical: 'Entertainment',
    model: 'CPA',
    rate: '€0.22 per sign-up',
    conversion: 'per sign-up',
    geo: 'Myanmar',
    note: 'MM Get Access ATOM PIN — mobile-only offer for Myanmar. You earn €0.22 per sign-up.',
    earn: 'Share your link → a visitor signs up → you earn €0.22 per sign-up → paid weekly in USDT or by bank transfer once payable, $50 minimum, Net-30.',
  },
  {
    name: 'NG Century Games MTN Evina 2Click',
    vertical: 'Gaming & Software',
    model: 'CPA',
    rate: '€0.19 per sign-up',
    conversion: 'per sign-up',
    geo: 'Nigeria',
    note: 'NG Century Games MTN Evina 2Click — mobile-only offer for Nigeria. You earn €0.19 per sign-up.',
    earn: 'Share your link → a visitor signs up → you earn €0.19 per sign-up → paid weekly in USDT or by bank transfer once payable, $50 minimum, Net-30.',
  },
  {
    name: 'TZ Hardy Games Vodacom PIN',
    vertical: 'Gaming & Software',
    model: 'CPA',
    rate: '€0.19 per sign-up',
    conversion: 'per sign-up',
    geo: 'Tanzania',
    note: 'TZ Hardy Games Vodacom PIN — mobile-only offer for Tanzania. You earn €0.19 per sign-up.',
    earn: 'Share your link → a visitor signs up → you earn €0.19 per sign-up → paid weekly in USDT or by bank transfer once payable, $50 minimum, Net-30.',
  },
  {
    name: 'ID Classic Histeria Telkomsel Evina PIN',
    vertical: 'Entertainment',
    model: 'CPA',
    rate: '€0.16 per sign-up',
    conversion: 'per sign-up',
    geo: 'Indonesia',
    note: 'ID Classic Histeria Telkomsel Evina PIN — mobile-only offer for Indonesia. You earn €0.16 per sign-up.',
    earn: 'Share your link → a visitor signs up → you earn €0.16 per sign-up → paid weekly in USDT or by bank transfer once payable, $50 minimum, Net-30.',
  },
  {
    name: 'ID FITRI Hot Telkomsel Evina PIN',
    vertical: 'Entertainment',
    model: 'CPA',
    rate: '€0.16 per sign-up',
    conversion: 'per sign-up',
    geo: 'Indonesia',
    note: 'ID FITRI Hot Telkomsel Evina PIN — mobile-only offer for Indonesia. You earn €0.16 per sign-up.',
    earn: 'Share your link → a visitor signs up → you earn €0.16 per sign-up → paid weekly in USDT or by bank transfer once payable, $50 minimum, Net-30.',
  },
  {
    name: 'ID Fun Fun Telkomsel Evina PIN',
    vertical: 'Entertainment',
    model: 'CPA',
    rate: '€0.16 per sign-up',
    conversion: 'per sign-up',
    geo: 'Indonesia',
    note: 'ID Fun Fun Telkomsel Evina PIN — mobile-only offer for Indonesia. You earn €0.16 per sign-up.',
    earn: 'Share your link → a visitor signs up → you earn €0.16 per sign-up → paid weekly in USDT or by bank transfer once payable, $50 minimum, Net-30.',
  },
  {
    name: 'ID GAME 2.0 Telkomsel PIN',
    vertical: 'Gaming & Software',
    model: 'CPA',
    rate: '€0.16 per sign-up',
    conversion: 'per sign-up',
    geo: 'Indonesia',
    note: 'ID GAME 2.0 Telkomsel PIN — mobile-only offer for Indonesia. You earn €0.16 per sign-up.',
    earn: 'Share your link → a visitor signs up → you earn €0.16 per sign-up → paid weekly in USDT or by bank transfer once payable, $50 minimum, Net-30.',
  },
  {
    name: 'ID IZZ Hotquiz',
    vertical: 'Gaming & Software',
    model: 'CPA',
    rate: '€0.16 per sign-up',
    conversion: 'per sign-up',
    geo: 'Indonesia',
    note: 'ID IZZ Hotquiz — mobile-only offer for Indonesia. You earn €0.16 per sign-up.',
    earn: 'Share your link → a visitor signs up → you earn €0.16 per sign-up → paid weekly in USDT or by bank transfer once payable, $50 minimum, Net-30.',
  },
  {
    name: 'BR Win Mistery Box PIN Revshare',
    vertical: 'Sweeps',
    model: 'CPA',
    rate: '€0.15 per sign-up',
    conversion: 'per sign-up',
    geo: 'Brazil',
    note: 'BR Win Mistery Box PIN Revshare — mobile-only offer for Brazil. You earn €0.15 per sign-up.',
    earn: 'Share your link → a visitor signs up → you earn €0.15 per sign-up → paid weekly in USDT or by bank transfer once payable, $50 minimum, Net-30.',
  },
  {
    name: 'CD Metaplay Africell PIN',
    vertical: 'Entertainment',
    model: 'CPA',
    rate: '€0.13 per sign-up',
    conversion: 'per sign-up',
    geo: 'Congo (DRC)',
    note: 'CD Metaplay Africell PIN — mobile-only offer for Congo (DRC). You earn €0.13 per sign-up.',
    earn: 'Share your link → a visitor signs up → you earn €0.13 per sign-up → paid weekly in USDT or by bank transfer once payable, $50 minimum, Net-30.',
  },
  {
    name: 'PH Darna Play Games',
    vertical: 'Gaming & Software',
    model: 'CPA',
    rate: '€0.13 per sign-up',
    conversion: 'per sign-up',
    geo: 'Philippines',
    note: 'PH Darna Play Games — mobile-only offer for Philippines. You earn €0.13 per sign-up.',
    earn: 'Share your link → a visitor signs up → you earn €0.13 per sign-up → paid weekly in USDT or by bank transfer once payable, $50 minimum, Net-30.',
  },
  {
    name: 'PK Metagame Jazz PIN',
    vertical: 'Gaming & Software',
    model: 'CPA',
    rate: '€0.13 per sign-up',
    conversion: 'per sign-up',
    geo: 'Pakistan',
    note: 'PK Metagame Jazz PIN — mobile-only offer for Pakistan. You earn €0.13 per sign-up.',
    earn: 'Share your link → a visitor signs up → you earn €0.13 per sign-up → paid weekly in USDT or by bank transfer once payable, $50 minimum, Net-30.',
  },
  {
    name: 'PK Slypee Jazz PIN',
    vertical: 'Entertainment',
    model: 'CPA',
    rate: '€0.13 per sign-up',
    conversion: 'per sign-up',
    geo: 'Pakistan',
    note: 'PK Slypee Jazz PIN — mobile-only offer for Pakistan. You earn €0.13 per sign-up.',
    earn: 'Share your link → a visitor signs up → you earn €0.13 per sign-up → paid weekly in USDT or by bank transfer once payable, $50 minimum, Net-30.',
  },
  {
    name: 'TZ TeeAI Vodacom PIN',
    vertical: 'Entertainment',
    model: 'CPA',
    rate: '€0.10 per sign-up',
    conversion: 'per sign-up',
    geo: 'Tanzania',
    note: 'TZ TeeAI Vodacom PIN — mobile-only offer for Tanzania. You earn €0.10 per sign-up.',
    earn: 'Share your link → a visitor signs up → you earn €0.10 per sign-up → paid weekly in USDT or by bank transfer once payable, $50 minimum, Net-30.',
  },
  {
    name: 'IN Mystery Box PIN',
    vertical: 'Sweeps',
    model: 'CPA',
    rate: '€0.02 per sign-up',
    conversion: 'per sign-up',
    geo: 'India',
    note: 'IN Mystery Box PIN — mobile-only offer for India. You earn €0.02 per sign-up.',
    earn: 'Share your link → a visitor signs up → you earn €0.02 per sign-up → paid weekly in USDT or by bank transfer once payable, $50 minimum, Net-30.',
  },
]

export function Offers() {
  return (
    <PublicLayout>
      <h1 className="text-3xl font-bold text-white md:text-4xl">
        Browse live <span className="grad-text">CPA offers</span>
      </h1>
      <Slogan className="mt-4">Real rates, shown before you sign up.</Slogan>
      <p className="mt-4 max-w-3xl text-slate-300">
        {OFFER_COUNTS.network} active offers in the network: {OFFER_COUNTS.publicCatalogue} mainstream
        offers in the public catalogue below. Further offers are visible inside your dashboard
        after you sign in; some need approval before you can promote them, and some are available on request only.
        The cards below are the featured offers, with the real rate on each one —
        no login needed to see them. Payouts are in USDT or by bank transfer, $50 minimum, Net-30 on approved
        balance. Joining is free, and every application is checked once your email is confirmed — anything flagged is reviewed by a person on our team.
      </p>
      <p className="mt-4 max-w-3xl font-semibold text-amber-300">
        Launch offer: you earn the full rate on standard offers until
        25 February 2027 — the rate on each card below is the rate you get.
      </p>
      <PageHighlights
        items={[
          { icon: 'tag', text: 'The rate you see is the rate you get — every offer below shows its real affiliate payout before you sign up.' },
          { icon: 'wallet', text: 'Payouts in USDT or by bank transfer, $50 minimum, Net-30 on approved balance.' },
          { icon: 'check', text: 'Every offer needs approval before you can run it — apply after you register and we review your application.' },
        ]}
      />
      <div className="mt-6 space-y-4">
        {PUBLIC_OFFERS.map((o) => (
          <Reveal key={o.name + '|' + (o.geo ?? '') + '|' + o.rate}>
            <div className="lift rounded-xl bg-white p-5 text-slate-900">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="text-lg font-semibold">{o.name}</h2>
                <span className="rounded-full bg-amber-100 px-3 py-1 text-sm font-bold text-amber-800">
                  {o.model} · {o.rate}
                </span>
              </div>
              <p className="mt-1 text-sm text-slate-600">
                {o.vertical} · {o.conversion} · {o.geo ?? 'Worldwide'} · Approval required
              </p>
              <p className="mt-2 text-sm text-slate-600">{o.note}</p>
              <p className="mt-2 text-sm text-slate-600"><span className="font-semibold text-slate-900">How you earn: </span>{o.earn}</p>
              <Link to="/register" className="pill-btn mt-4 inline-block">
                Join free &amp; run this offer
              </Link>
            </div>
          </Reveal>
        ))}
      </div>
      <p className="mt-6 max-w-3xl text-sm text-slate-400">
        Rates are the rates recorded in the network today, under the
        launch offer until 25 February 2027. If a rate changes, this
        catalogue changes with it. {OFFER_COUNTS.network} offers are active today, {OFFER_COUNTS.publicCatalogue} of them in this public catalogue — the
        catalogue grows as new offers are verified.
      </p>
      <p className="mt-6 max-w-3xl text-sm text-slate-300">
        Advertisers: put your offer in front of 120+ approved affiliates.{' '}
        <Link to="/advertisers" className="font-semibold text-amber-300 underline">Advertise with AffiLayer →</Link>
      </p>
      <div className="mt-6 flex flex-wrap gap-3">
        <Link to="/register" className="pill-btn">Create an account</Link>
        <Link to="/advertisers" className="pill-btn-outline">Advertise with AffiLayer</Link>
        <Link to="/pricing" className="pill-btn-outline">How payouts work</Link>
      </div>
      <p className="mt-6 max-w-3xl text-sm text-slate-300">
        <Link to="/verticals" className="font-semibold text-amber-300 underline">Browse featured vertical guides →</Link>{' '}
        tips, allowed sources and FAQ for 5 featured offers across 3 verticals. The full public catalogue is the {OFFER_COUNTS.publicCatalogue} offers above.
      </p>
      <MoneyLinks current="/offers" />
    </PublicLayout>
  )
}

/** Phase 4.5 — vertical landing pages. One page per public vertical
 *  AffiLayer serves: the verticals with live offers in the public
 *  catalogue. Copy comes only from real offer data and the
 *  existing guides — tips, allowed sources, FAQ. No provider names, no
 *  adult imagery, clean and brand-safe. */
export function Verticals() {
  return (
    <PublicLayout>
      <h1 className="text-3xl font-bold text-white md:text-4xl">
        Browse by <span className="grad-text">vertical</span>
      </h1>
      <Slogan className="mt-4">Featured vertical guides — tips, allowed sources, answers.</Slogan>
      <p className="mt-4 max-w-3xl text-slate-300">
        These are featured vertical guides — 5 featured offers across 3 verticals. They are a starting point,
        not the full catalogue: {OFFER_COUNTS.publicCatalogue} offers are in the public catalogue on the offers page.
        Each guide shows its featured offers, how to run them, which traffic sources they allow, and the answers affiliates ask first.
      </p>
      <div className="mt-6 space-y-4">
        {VERTICAL_PAGES.map((v) => (
          <Reveal key={v.slug}>
            <div className="lift rounded-xl bg-white p-5 text-slate-900">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="text-lg font-semibold">{v.name}</h2>
                <span className="rounded-full bg-amber-100 px-3 py-1 text-sm font-bold text-amber-800">
                  {v.liveOffers} live {v.liveOffers === 1 ? 'offer' : 'offers'}
                </span>
              </div>
              <p className="mt-1 text-sm text-slate-600">{v.tagline}</p>
              <p className="mt-2 text-sm text-slate-600">{v.intro}</p>
              <Link to={`/verticals/${v.slug}`} className="pill-btn mt-4 inline-block">
                {v.name} — tips, sources &amp; FAQ →
              </Link>
            </div>
          </Reveal>
        ))}
      </div>
      <div className="mt-6 flex flex-wrap gap-3">
        <Link to="/offers" className="pill-btn">See all live offers</Link>
        <Link to="/register" className="pill-btn-outline">Create an account</Link>
      </div>
    </PublicLayout>
  )
}

export function VerticalPage() {
  const { slug } = useParams()
  const v = verticalBySlug(slug ?? '')
  if (!v) return <NotFound />
  return (
    <PublicLayout>
      <h1 className="text-3xl font-bold text-white md:text-4xl">
        {v.name} <span className="grad-text">offers</span>
      </h1>
      <Slogan className="mt-4">{v.tagline}</Slogan>
      <p className="mt-4 max-w-3xl text-slate-300">{v.intro}</p>
      <p className="mt-2 max-w-3xl text-sm text-slate-400">
        {v.liveOffers} live {v.liveOffers === 1 ? 'offer' : 'offers'} in this vertical today.
      </p>
      <h2 className="mt-10 text-2xl font-bold text-white">Tips for running {v.name}</h2>
      <div className="mt-4 space-y-3">
        {v.tips.map((tip) => (
          <div key={tip} className="rounded-xl bg-white p-4 text-sm leading-relaxed text-slate-700">{tip}</div>
        ))}
      </div>
      <h2 className="mt-10 text-2xl font-bold text-white">Allowed sources</h2>
      {v.allowedSourcesNote ? (
        <p className="mt-4 max-w-3xl text-slate-300">{v.allowedSourcesNote}</p>
      ) : (
        <ul className="mt-4 list-disc space-y-1 pl-5 text-slate-300">
          {v.allowedSources.map((s) => <li key={s}>{s}</li>)}
        </ul>
      )}
      <p className="mt-4 max-w-3xl text-sm text-slate-400">
        Any source the offer allows and the network rules permit. Each offer also lists its own allowed
        sources — check the offer details before you promote it.
      </p>
      <h2 className="mt-10 text-2xl font-bold text-white">What is not allowed</h2>
      <ul className="mt-4 list-disc space-y-1 pl-5 text-slate-300">
        {v.notAllowed.map((s) => <li key={s}>{s}</li>)}
      </ul>
      <h2 className="mt-10 text-2xl font-bold text-white">Frequently asked</h2>
      <div className="mt-4 space-y-3">
        {v.faqs.map((item) => (
          <details key={item.q} className="rounded-xl bg-white p-4 text-slate-900">
            <summary className="cursor-pointer font-semibold">{item.q}</summary>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">{item.a}</p>
          </details>
        ))}
      </div>
      <div className="mt-8 flex flex-wrap gap-3">
        <Link to="/offers" className="pill-btn">See all live offers</Link>
        <Link to="/verticals" className="pill-btn-outline">All verticals</Link>
        <Link to="/register" className="pill-btn-outline">Create an account</Link>
      </div>
    </PublicLayout>
  )
}

export function Pricing() {
  const t = useT()
  return (
    <PublicLayout>
      <h1 className="text-3xl font-bold text-white md:text-4xl">
        AffiLayer <span className="grad-text">pricing</span>
      </h1>
      <Slogan className="mt-4">{t('pricing.slogan')}</Slogan>
      <p className="mt-4 max-w-3xl text-slate-300">
        AffiLayer is free to join for affiliates and advertisers. There is
        no joining fee, no monthly plan, and no charge for a tracking link
        or a SmartLink. This page says what each side pays for — and what
        nobody pays for.
      </p>
      <PageArt
        variant="pricing"
        label="Illustration: the AffiLayer hub connecting free joining, pay for reviewed conversions and white-label pricing per setup"
        nodes={['Free to join', 'Reviewed conversions', 'No monthly fee', 'Per-setup white label']}
        caption="what it costs — nothing up front"
      />
      <PageHighlights
        items={[
          { icon: 'users', text: 'Affiliates join free — no fee to register, no fee per click, no fee for a tracking link or a SmartLink.' },
          { icon: 'tag', text: 'Advertisers pay for reviewed conversions only — fund your account first, then pay for what you approve.' },
          { icon: 'check', text: 'No tiers, no price list, no hidden fees — because there is nothing to buy up front.' },
        ]}
      />
      <div className="mt-6 space-y-4">
        <Reveal>
          <div className="lift rounded-xl bg-amber-50 p-5 text-slate-900">
            <h2 className="font-semibold">Launch offer — the full rate on standard offers, until 25 February 2027</h2>
            <p className="mt-1 text-sm text-slate-600">
              Until 25 February 2027 you earn the full rate on standard
              offers — some categories carry their own published rates, shown on each offer. For example, 40% of the sale on NordVPN and
              Surfshark, 30% on NordPass, $57.25 per Sucuri sale, 25% of the
              fees on NOWPayments. After that date the rates on the
              offers page will show the new figures. Payouts stay in USDT or by bank transfer,
              $50 minimum, Net-30 on approved balance.
            </p>
          </div>
        </Reveal>
        <Reveal>
          <div className="lift rounded-xl bg-white p-5 text-slate-900">
            <h2 className="font-semibold">For affiliates — free</h2>
            <p className="mt-1 text-sm text-slate-600">
              Joining is free. Applications are reviewed by our team, and
              approval is not instant. You earn commission on attributed
              conversions that pass review; approved commissions enter the
              ledger and become payable Net30 by default. No payout figure
              is promised up front — the payout methods and minimum
              thresholds for your account are shown in your dashboard.
            </p>
          </div>
        </Reveal>
        <Reveal>
          <div className="lift rounded-xl bg-white p-5 text-slate-900">
            <h2 className="font-semibold">For advertisers — pay for reviewed conversions only</h2>
            <p className="mt-1 text-sm text-slate-600">
              There is no fee to publish an offer. You fund your account
              first, then pay only for conversions you have reviewed and
              approved. You set the payout, the caps and the traffic rules
              on each offer. No setup fee, no monthly fee, and no charge
              for clicks that do not convert.
            </p>
          </div>
        </Reveal>
        <Reveal>
          <div className="lift rounded-xl bg-white p-5 text-slate-900">
            <h2 className="font-semibold">White label — agreed per setup</h2>
            <p className="mt-1 text-sm text-slate-600">
              White-label setups are arranged one by one — there is no
              self-serve white-label plan yet. Pricing is agreed per setup;
              write to us to discuss yours.
            </p>
          </div>
        </Reveal>
      </div>
      <p className="mt-6 max-w-3xl text-sm text-slate-400">
        There are no tiers, no price list and no hidden fees — because there
        is nothing to buy up front. The only money that moves is the
        advertiser&apos;s funding for conversions, and the affiliate&apos;s
        payout from approved commissions.
      </p>
      <div className="mt-6 flex flex-wrap gap-3">
        <Link to="/register" className="pill-btn">Create an account</Link>
        <Link to="/advertisers" className="pill-btn-outline">For advertisers</Link>
        <Link to="/affiliates" className="pill-btn-outline">For affiliates</Link>
        <Link to="/contact" className="pill-btn-outline">Ask about pricing</Link>
      </div>
      <MoneyLinks current="/pricing" />
      <StaticFaqs items={PRICING_FAQS} />
    </PublicLayout>
  )
}

export function NotFound() {
  return (
    <PublicLayout>
      <div className="mx-auto max-w-2xl py-16 text-center">
        <p className="text-sm font-semibold uppercase tracking-widest text-amber-400">404</p>
        <h1 className="mt-4 text-3xl font-bold text-white md:text-4xl">Page not found</h1>
        <p className="mx-auto mt-4 max-w-xl text-slate-300">
          This page does not exist on affilayer.com. The link may be mistyped,
          or the page may have moved.
        </p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <Link to="/" className="pill-btn">Back to home</Link>
          <Link to="/contact" className="pill-btn-outline">Contact support</Link>
        </div>
      </div>
    </PublicLayout>
  )
}
