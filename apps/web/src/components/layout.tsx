import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { useAuth } from '../lib/auth'
import { getConversions, getFirstSteps, getLedgerEntries, getOffers, referralEarnings, saveFirstSteps, sumCommissions } from '../lib/data'
import { useSupportAvailability } from './support-chat'
import { Icon } from './icons'
import type { IconName } from './icons'
import { useLocale, useT, localizePath, basePath, LOCALES, LOCALIZED_BASE_PATHS } from '../lib/i18n'
import type { Locale } from '../lib/i18n'
import { COUNTRIES } from '../lib/geo-data'

/** Fades + rises its children into view the first time they scroll on screen.
 *  No-op for users with prefers-reduced-motion (see index.css). */
export function Reveal({ children, className = '', delay = 0 }: { children: ReactNode; className?: string; delay?: number }) {
  const ref = useRef<HTMLDivElement>(null)
  const [visible, setVisible] = useState(false)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    const obs = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setVisible(true)
          obs.disconnect()
        }
      },
      { threshold: 0.12 },
    )
    obs.observe(el)
    return () => obs.disconnect()
  }, [])
  return (
    <div ref={ref} className={`reveal${visible ? ' is-visible' : ''} ${className}`} style={delay ? { transitionDelay: `${delay}ms` } : undefined}>
      {children}
    </div>
  )
}

/** Branded page switch: fade/slide plus a gold bar that sweeps across the
 *  top of the viewport on every route change. Keyed by pathname so the
 *  animation replays; purely visual, never blocks navigation; disabled
 *  under prefers-reduced-motion (see index.css). */
export function PageTransition({ children }: { children: ReactNode }) {
  const { pathname } = useLocation()
  return (
    <div key={pathname} className="page-in">
      <div className="page-switch-bar" aria-hidden="true" />
      {children}
    </div>
  )
}

/** One slogan per public page — brand + page message + audience, in gold.
 *  Slogans are honest by rule: no stats, no invented claims. */
export function Slogan({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <p className={`slogan grad-text ${className}`}>{children}</p>
}

/** Branded loading screen: navy + gold "A" mark, a sweeping gold bar and
 *  skeleton lines that mimic a page header. No fake progress percentages.
 *  Used as the Suspense fallback for lazy page chunks and for auth loading
 *  states, so the site never shows a bare "Loading…" line. */
export function PageLoader() {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center bg-[#070D1A] px-4 py-16" role="status" aria-label="Loading AffiLayer">
      <img src="/logo-mark.svg" alt="" className="loader-mark h-12 w-12" width={48} height={48} />
      <p className="mt-4 text-lg font-bold text-white">AffiLayer</p>
      <div className="loader-bar mt-6 h-1.5 w-48 overflow-hidden rounded-full bg-[#1E2A3F]" aria-hidden="true">
        <div className="loader-bar-fill h-full w-1/2 rounded-full" />
      </div>
      <div className="mt-8 w-full max-w-2xl space-y-3" aria-hidden="true">
        <div className="skeleton h-8 w-2/3" />
        <div className="skeleton h-4 w-full" />
        <div className="skeleton h-4 w-5/6" />
        <div className="skeleton h-4 w-4/6" />
      </div>
      <span className="sr-only">Loading…</span>
    </div>
  )
}

export function Logo() {
  const locale = useLocale()
  return (
    <Link to={localizePath('/', locale)} className="flex shrink-0 items-center gap-2.5 whitespace-nowrap font-bold text-lg text-white">
      <img src="/logo-mark.svg" alt="AffiLayer" className="h-8 w-8" width={32} height={32} />
      AffiLayer
    </Link>
  )
}

/** EN / ES / PT switcher. Links to the same page in the other language when
 *  that page exists in that language, otherwise to that language's home. */
export function LanguageSwitcher() {
  const t = useT()
  const locale = useLocale()
  const { pathname } = useLocation()
  const base = basePath(pathname)
  const target = (l: Locale) =>
    LOCALIZED_BASE_PATHS.includes(base) ? localizePath(base, l) : l === 'en' ? base : `/${l}`
  return (
    <div className="flex items-center gap-0.5 rounded-full border border-slate-700 p-1" role="group" aria-label={t('nav.language')}>
      {LOCALES.map((l) => (
        <Link
          key={l.code}
          to={target(l.code)}
          aria-current={l.code === locale ? 'true' : undefined}
          className={`rounded-full px-3 py-2 text-xs font-semibold transition-colors ${
            l.code === locale ? 'bg-[#1E2A3F] text-white' : 'text-slate-400 hover:text-amber-300'
          }`}
        >
          {l.short}
        </Link>
      ))}
    </div>
  )
}

export function PublicLayout({ children }: { children: ReactNode }) {
  const { user } = useAuth()
  const t = useT()
  const locale = useLocale()
  const [menuOpen, setMenuOpen] = useState(false)
  const [scrolled, setScrolled] = useState(false)
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])
  // Header nav: only localise paths that actually have a localised
  // route (LOCALIZED_BASE_PATHS). Localising anything else builds a
  // link to a page that does not exist (/es/about, /es/faq, ...), which
  // the SPA then bounces back to English — a soft 404.
  const navPath = (base: string) =>
    LOCALIZED_BASE_PATHS.includes(base) ? localizePath(base, locale) : base
  const publicLinks = [
    { to: navPath('/about'), label: t('nav.about') },
    { to: navPath('/advantages'), label: t('nav.advantages') },
    { to: localizePath('/advertisers', locale), label: t('nav.advertisers') },
    { to: localizePath('/affiliates', locale), label: t('nav.affiliates') },
    { to: navPath('/offers'), label: t('nav.offers') },
    { to: localizePath('/how-it-works', locale), label: t('nav.how') },
    { to: localizePath('/geo', locale), label: t('nav.countries') },
    { to: navPath('/blog'), label: t('nav.blog') },
    { to: navPath('/academy'), label: t('nav.academy') },
    { to: navPath('/faq'), label: t('nav.faq') },
    { to: '/partner', label: t('nav.partner') },
    { to: navPath('/contact'), label: t('nav.contact') },
  ]
  /** Trust signals. Every item is a true, verifiable statement about how
   *  the network operates — no testimonials, no client logos, no numbers
   *  that are not real. */
  const trustItems: { icon: IconName; text: string }[] = [
    { icon: 'building', text: t('trust.operated') },
    { icon: 'clock', text: t('trust.review') },
    { icon: 'banknote', text: t('trust.payouts') },
    { icon: 'file', text: t('trust.ledger') },
  ]
  return (
    <div className="min-h-screen bg-[#070D1A] text-slate-200">
      <header className={`sticky top-0 z-40 border-b border-slate-800 bg-[#070D1A]/90 backdrop-blur transition-shadow ${scrolled ? 'shadow-lg shadow-black/30' : ''}`}>
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-3">
          <Logo />
          <nav className="hidden shrink-0 gap-6 xl:flex" aria-label="Main">
            {publicLinks.map((l) => (
              <NavLink
                key={l.to}
                to={l.to}
                className={({ isActive }) => `nav-link whitespace-nowrap text-sm transition-colors ${isActive ? 'font-semibold text-white' : 'text-slate-300 hover:text-white'}`}
              >
                {l.label}
              </NavLink>
            ))}
          </nav>
          {/* Audit FH2: at phone widths the ES/PT labels pushed the menu
              button off-screen (scrollWidth 427 > 390). Below `sm` the
              language switcher and Log in move into the menu. */}
          <div className="flex min-w-0 shrink-0 items-center gap-2">
            <div className="hidden sm:block"><LanguageSwitcher /></div>
            {user ? (
              <Link to="/app" className="pill-btn whitespace-nowrap !px-4 !py-2.5 !text-sm">{t('nav.dashboard')}</Link>
            ) : (
              <>
                <Link to="/login" className="hidden whitespace-nowrap rounded-full sm:inline-block border border-slate-600 px-3 py-2 text-xs font-semibold text-white transition-colors hover:border-slate-400 sm:px-4 sm:py-2.5 sm:text-sm">{t('nav.login')}</Link>
                <Link to="/register" className="pill-btn whitespace-nowrap !px-4 !py-2.5 !text-sm">{t('nav.register')}</Link>
              </>
            )}
            <button
              type="button"
              className="flex min-h-11 min-w-11 items-center justify-center rounded-lg border border-slate-700 p-2 text-slate-200 hover:bg-slate-800 xl:hidden"
              onClick={() => setMenuOpen((v) => !v)}
              aria-expanded={menuOpen}
              aria-label={menuOpen ? 'Close menu' : 'Open menu'}
            >
              <Icon name={menuOpen ? 'x' : 'menu'} className="h-5 w-5" />
            </button>
          </div>
        </div>
        {menuOpen && (
          <nav className="border-t border-slate-800 px-4 py-3 xl:hidden" aria-label="Mobile">
            <div className="grid gap-1">
              <div className="mb-2 sm:hidden"><LanguageSwitcher /></div>
              {publicLinks.map((l) => (
                <NavLink
                  key={l.to}
                  to={l.to}
                  onClick={() => setMenuOpen(false)}
                  className={({ isActive }) => `rounded-lg px-3 py-2.5 text-sm ${isActive ? 'bg-slate-800 font-semibold text-white' : 'text-slate-300 hover:bg-slate-800/60 hover:text-white'}`}
                >
                  {l.label}
                </NavLink>
              ))}
              {!user && (
                <Link to="/login" onClick={() => setMenuOpen(false)} className="rounded-lg px-3 py-2 text-sm font-semibold text-white hover:bg-slate-800/60">
                  {t('nav.login')}
                </Link>
              )}
            </div>
          </nav>
        )}
      </header>
      <main id="main-content" className="mx-auto max-w-6xl px-4 py-10">
        <PageTransition>{children}</PageTransition>
      </main>
      <footer className="border-t border-slate-800">
        <div className="mx-auto max-w-6xl px-4 pt-10">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {trustItems.map((item) => (
              <div key={item.text} className="lift flex items-start gap-3 rounded-xl border border-slate-800 bg-[#111C30]/60 p-4">
                <span className="rounded-lg bg-amber-500/15 p-2 text-amber-400">
                  <Icon name={item.icon} className="h-5 w-5" />
                </span>
                <p className="text-sm leading-snug text-slate-300">{item.text}</p>
              </div>
            ))}
          </div>
          <p className="mt-4 text-center text-sm text-slate-400">
            {t('footer.honest')}{' '}
            <Link to={localizePath('/how-it-works', locale)} className="font-semibold text-amber-400 hover:text-amber-300">{t('footer.honest.how')}</Link>
            {' '}·{' '}
            <Link to="/faq" className="font-semibold text-amber-400 hover:text-amber-300">{t('footer.honest.faq')}</Link>
            {' '}·{' '}
            <a href="mailto:support@affilayer.com" className="font-semibold text-amber-400 hover:text-amber-300">support@affilayer.com</a>
          </p>
        </div>
        <div className="mx-auto grid max-w-6xl gap-8 px-4 py-10 text-sm text-slate-400 md:grid-cols-3 lg:grid-cols-5">
          <div>
            <Logo />
            <p className="mt-3">{t('footer.tagline')}</p>
            {user ? (
              <Link to="/app" className="pill-btn mt-4">{t('nav.dashboard')}</Link>
            ) : (
              <Link to="/register" className="pill-btn mt-4">{t('footer.join')}</Link>
            )}
            {/* Audit FH1 (29 Nov 2026): the footer no longer offers the
                debug-signed sideload APK. Re-add a link only for a
                release-signed build (Play Store, or a published cert
                fingerprint + checksum). */}
            <p className="mt-3 flex items-center gap-3 text-sm">
              <span className="text-[#8A97A8]">{t('home.follow.title')}: </span>
              <a href="https://www.youtube.com/@affilayer" target="_blank" rel="noreferrer" aria-label="YouTube — @affilayer" title="YouTube — @affilayer" className="text-amber-400 hover:text-amber-300"><Icon name="youtube" className="h-5 w-5" /></a>
              <a href="https://medium.com/@affilayer" target="_blank" rel="noreferrer" aria-label="Medium — @affilayer" title="Medium — @affilayer" className="text-amber-400 hover:text-amber-300"><Icon name="medium" className="h-5 w-5" /></a>
              <a href="https://t.me/Affilayer" target="_blank" rel="noreferrer" aria-label="Telegram — @Affilayer" title="Telegram — @Affilayer" className="text-amber-400 hover:text-amber-300"><Icon name="telegram" className="h-5 w-5" /></a>
            </p>
          </div>
          <div>
            <p className="font-semibold text-white">{t('footer.company')}</p>
            <ul className="mt-3 space-y-2">
              <li><Link to="/about" className="footer-link">{t('nav.about')}</Link></li>
              <li><Link to="/advantages" className="footer-link">{t('nav.advantages')}</Link></li>
              <li><Link to="/trust" className="footer-link">{t('nav.trust')}</Link></li>
              <li><Link to="/partner" className="footer-link">{t('nav.partner')}</Link></li>
              <li><Link to="/white-label" className="footer-link">{t('nav.whitelabel')}</Link></li>
              <li><Link to="/advertise" className="footer-link">{t('nav.advertise')}</Link></li>
              <li><Link to="/pricing" className="footer-link">{t('nav.pricing')}</Link></li>
              <li><Link to="/offers" className="footer-link">{t('nav.offers')}</Link></li>
              <li><Link to="/faq" className="footer-link">{t('nav.faq')}</Link></li>
              <li><Link to="/blog" className="footer-link">{t('nav.blog')}</Link></li>
              <li><Link to="/academy" className="footer-link">{t('nav.academy')}</Link></li>
              <li><Link to={localizePath('/brand', locale)} className="footer-link">{t('nav.brand')}</Link></li>
            </ul>
          </div>
          <div>
            <p className="font-semibold text-white">{t('footer.product')}</p>
            <ul className="mt-3 space-y-2">
              <li><Link to={localizePath('/affiliates', locale)} className="footer-link">{t('nav.affiliates')}</Link></li>
              <li><Link to={localizePath('/advertisers', locale)} className="footer-link">{t('nav.advertisers')}</Link></li>
              <li><Link to={localizePath('/how-it-works', locale)} className="footer-link">{t('nav.how')}</Link></li>
              {user ? (
                <li><Link to="/app" className="footer-link">{t('nav.dashboard')}</Link></li>
              ) : (
                <li><Link to="/login" className="footer-link">{t('nav.login')}</Link></li>
              )}
            </ul>
          </div>
          <div>
            <p className="font-semibold text-white">{t('footer.countries')}</p>
            <ul className="mt-3 space-y-2">
              {COUNTRIES.slice(0, 4).map((c) => (
                <li key={c.code}>
                  <Link to={localizePath(`/geo/${c.code}`, locale)} className="footer-link">{c.name[locale]}</Link>
                </li>
              ))}
              <li><Link to={localizePath('/geo', locale)} className="font-semibold text-amber-400 hover:text-amber-300">{t('footer.allCountries')}</Link></li>
            </ul>
          </div>
          <div>
            <p className="font-semibold text-white">{t('footer.info')}</p>
            <ul className="mt-3 space-y-2">
              <li><Link to="/terms" className="footer-link">{t('footer.terms')}</Link></li>
              <li><Link to="/privacy" className="footer-link">{t('footer.privacy')}</Link></li>
              <li><Link to="/contact" className="footer-link">{t('nav.contact')}</Link></li>
            </ul>
            <p className="mt-4 text-xs text-[#8A97A8]">{t('trust.operated')}.</p>
          </div>
        </div>
        <div className="border-t border-slate-800">
          <div className="mx-auto flex max-w-6xl flex-wrap gap-4 justify-between px-4 py-4 text-xs text-[#8A97A8]">
            <span>{t('footer.rights')}</span>
            <span>support@affilayer.com</span>
          </div>
        </div>
      </footer>
    </div>
  )
}

export function Card({ title, icon, children, className = '' }: { title?: string; icon?: IconName; children: ReactNode; className?: string }) {
  return (
    <section className={`lift rounded-xl bg-white p-5 shadow-sm ${className}`}>
      {title && (
        <h2 className="mb-3 flex items-center gap-2 text-base font-semibold text-slate-900">
          {icon && <span className="text-amber-700"><Icon name={icon} className="h-5 w-5" /></span>}
          {title}
        </h2>
      )}
      {children}
    </section>
  )
}

export function Stat({ label, value, sub, icon }: { label: string; value: string; sub?: string; icon?: IconName }) {
  return (
    <div className="lift relative overflow-hidden rounded-xl bg-white p-5 shadow-sm">
      <span className="absolute inset-x-0 top-0 h-1 bg-gradient-to-r from-amber-600 via-amber-500 to-amber-400" aria-hidden />
      <div className="flex items-start justify-between gap-2">
        <p className="text-sm text-slate-500">{label}</p>
        {icon && (
          <span className="rounded-lg bg-amber-500/10 p-1.5 text-amber-700">
            <Icon name={icon} className="h-4 w-4" />
          </span>
        )}
      </div>
      <p className="mt-1 text-2xl font-bold text-slate-900">{value}</p>
      {sub && <p className="mt-1 text-xs text-slate-500">{sub}</p>}
    </div>
  )
}

export type DashboardNavItem = { to: string; label: string; icon: IconName; group?: string }

/** One nav entry, rendered the same in the sidebar and the mobile menu. */
function DashboardNavLink({ n, mobile, onNavigate }: { n: DashboardNavItem; mobile?: boolean; onNavigate?: () => void }) {
  return (
    <NavLink
      key={n.to}
      to={n.to}
      end
      onClick={onNavigate}
      className={({ isActive }) => mobile
        ? `flex items-center gap-2.5 rounded-lg px-3 py-2.5 text-sm ${isActive ? 'bg-slate-800 font-semibold text-white' : 'text-slate-300 hover:bg-slate-800/60 hover:text-white'}`
        : `flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm ${isActive ? 'bg-amber-100 font-semibold text-[#0B1220] shadow-[inset_4px_0_0_#F59E0B]' : 'text-slate-700 hover:bg-slate-100 hover:text-amber-700'}`}
    >
      <Icon name={n.icon} className="h-4 w-4 shrink-0" />
      {n.label}
    </NavLink>
  )
}

/** Grouped nav list: items with the same `group` render under one
 *  small heading; ungrouped items render plain, in order. Groups
 *  never reorder items — they only label the runs that are already
 *  in the right order (Dashboard first, Getting started second). */
function DashboardNavList({ nav, mobile, onNavigate }: { nav: DashboardNavItem[]; mobile?: boolean; onNavigate?: () => void }) {
  const out: ReactNode[] = []
  let lastGroup: string | undefined
  nav.forEach((n) => {
    if (n.group !== lastGroup) {
      lastGroup = n.group
      if (n.group) {
        out.push(
          <p key={`group-${n.group}`} className={mobile ? 'px-3 pb-1 pt-3 text-xs font-bold uppercase tracking-wide text-slate-500' : 'px-3 pb-1 pt-3 text-xs font-bold uppercase tracking-wide text-slate-400 first:pt-1'}>
            {n.group}
          </p>,
        )
      }
    }
    out.push(<DashboardNavLink key={n.to} n={n} mobile={mobile} onNavigate={onNavigate} />)
  })
  return <>{out}</>
}

/** Running-Plan Phase 2 (2.1) — demo/preview mode banner. Shows on
 *  every affiliate page while the account is not approved, and says
 *  what to do next instead of just "complete the activation".
 *  Team members never see it: they stay pending by design and are
 *  not waiting for any review. */
export function ActivationBanner() {
  const { user } = useAuth()
  if (!user || user.role !== 'affiliate' || user.teamContext || user.status === 'approved') return null
  if (user.status === 'rejected') {
    return (
      <div className="border-b border-red-200 bg-red-50 px-4 py-3" role="status">
        <p className="mx-auto max-w-7xl text-sm text-red-800">
          <span className="font-semibold">Your application was not approved.</span>{' '}
          Message the team and we will tell you why.{' '}
          <Link to="/app/affiliate/tickets" className="font-semibold underline">Message the team →</Link>
        </p>
      </div>
    )
  }
  return (
    <div className="border-b border-amber-300 bg-amber-50 px-4 py-3" role="status">
      <p className="mx-auto max-w-7xl text-sm text-slate-800">
        <span className="font-semibold">Complete activation to run live traffic.</span>{' '}
        {user.emailConfirmed
          ? 'Your email is confirmed — your application is under review by a person. We will email you the decision.'
          : 'First click the confirmation link we emailed you — then a person reviews your application. Until then you can browse offers and stats, but you cannot make a live tracking link.'}{' '}
        <Link to="/pending" className="font-semibold text-amber-700 underline">Check approval status →</Link>
      </p>
    </div>
  )
}

/** Design-gap #2 — the affiliate's balance in the top bar on every
 *  page. Reads the SAME balance the dashboard shows: approved
 *  conversions only, ledger commission (sumCommissions) — never a
 *  second computation. Team members see their own pre-team balance,
 *  exactly like the dashboard balance card. */
export function TopBarBalance() {
  const { user } = useAuth()
  const [balance, setBalance] = useState<number | null>(null)
  useEffect(() => {
    if (!user) return
    Promise.all([getConversions(), getLedgerEntries(), getOffers()]).then(([convs, ledger, os]) => {
      const mine = convs.filter((c) => c.status === 'approved' && c.affiliateId === user.id)
      setBalance(Math.round((sumCommissions(mine, ledger, os) + referralEarnings(ledger, user.id)) * 100) / 100)
    }).catch(() => undefined)
  }, [user?.id])
  return (
    <Link to="/app/affiliate/earnings" className="flex items-center gap-1.5 rounded-full bg-slate-800 px-3 py-1.5 text-sm font-semibold text-white hover:bg-slate-700" title="Your approved balance — see your earnings">
      <Icon name="wallet" className="h-4 w-4 text-amber-400" />
      Balance: {balance === null ? 'Loading…' : `$${balance.toFixed(2)}`}
    </Link>
  )
}

/** Design-gap #7 — support always visible: a sidebar card reading
 *  the Phase 1 presence flag (support_settings.is_available), linked
 *  to Tickets and to the in-app chat. Tickets stays under HELP; this
 *  card is in addition, not a move. No hours, no response-time
 *  promise — none exist on record. */
export function SupportSidebarCard() {
  const available = useSupportAvailability()
  return (
    <div className="rounded-xl bg-white p-4 shadow-sm">
      <p className="flex items-center gap-2 text-sm font-bold text-slate-900">
        <span className="rounded-lg bg-amber-500/10 p-1.5 text-amber-700"><Icon name="headset" className="h-4 w-4" /></span>
        Support — Your help assistant
      </p>
      <p className="mt-2 flex items-center gap-2 text-sm text-slate-600">
        <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${available ? 'bg-green-600' : 'bg-slate-400'}`} aria-hidden />
        {available === null ? 'Checking if support is online…' : available ? 'Support is online' : 'Support is offline right now — leave a message and a person will reply.'}
      </p>
      <div className="mt-3 flex flex-col gap-2">
        <button
          type="button"
          className="rounded-lg bg-gradient-to-r from-amber-600 via-amber-500 to-amber-400 px-3 py-2 text-sm font-semibold text-[#0B1220]"
          onClick={() => window.dispatchEvent(new CustomEvent('affilayer:open-chat'))}
        >
          Open the chat
        </button>
        <Link to="/app/affiliate/tickets" className="rounded-lg border border-slate-300 px-3 py-2 text-center text-sm font-semibold text-slate-700">Open a ticket →</Link>
        <Link to="/app/affiliate/faq" className="text-center text-sm font-semibold text-amber-700">Read the FAQ →</Link>
      </div>
    </div>
  )
}

export function AppLayout({ nav, title, banner, showBalance = false, supportCard = false }: { nav: DashboardNavItem[]; title: string; banner?: ReactNode; showBalance?: boolean; supportCard?: boolean }) {
  const { user, signOut } = useAuth()
  const navigate = useNavigate()
  const [menuOpen, setMenuOpen] = useState(false)
  const initial = (user?.email ?? 'A').trim().charAt(0).toUpperCase()
  return (
    <div className="min-h-screen bg-slate-100 text-slate-900">
      <header className="sticky top-0 z-40 bg-[#070D1A] text-white shadow-md shadow-black/20">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between px-4 py-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              className="flex min-h-11 min-w-11 items-center justify-center rounded-lg border border-slate-700 p-2 text-slate-200 hover:bg-slate-800 md:hidden"
              onClick={() => setMenuOpen((v) => !v)}
              aria-expanded={menuOpen}
              aria-label={menuOpen ? 'Close menu' : 'Open menu'}
            >
              <Icon name={menuOpen ? 'x' : 'menu'} className="h-5 w-5" />
            </button>
            <Logo />
          </div>
          <div className="flex items-center gap-3 text-sm">
            {showBalance && <TopBarBalance />}
            <span className="hidden items-center gap-2 sm:flex">
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br from-amber-600 via-amber-500 to-amber-400 text-sm font-bold text-[#0B1220]" aria-hidden>
                {initial}
              </span>
              <span className="text-slate-300">{user?.email}</span>
              <span className="rounded-full bg-slate-800 px-2 py-0.5 text-xs font-semibold capitalize text-amber-300">{user?.role.replace('_', ' ')}</span>
            </span>
            <button
              onClick={async () => { await signOut(); navigate('/login') }}
              className="flex min-h-11 items-center gap-1.5 rounded-lg border border-slate-600 px-3 py-2 hover:bg-slate-800"
            >
              <Icon name="logout" className="h-4 w-4" /> Log out
            </button>
          </div>
        </div>
        {menuOpen && (
          <nav className="border-t border-slate-800 px-4 py-3 md:hidden" aria-label="Dashboard">
            <div className="grid gap-1">
              <DashboardNavList nav={nav} mobile onNavigate={() => setMenuOpen(false)} />
            </div>
          </nav>
        )}
      </header>
      {banner}
      <div className="mx-auto flex max-w-7xl gap-6 px-4 py-6">
        <aside className="hidden w-56 shrink-0 md:block">
          <div className="sticky top-[68px] space-y-4">
            <nav className="space-y-1 rounded-xl bg-white p-3 shadow-sm" aria-label="Dashboard">
              <DashboardNavList nav={nav} />
            </nav>
            {supportCard && <SupportSidebarCard />}
          </div>
        </aside>
        <main id="main-content" className="min-w-0 flex-1">
          <h1 className="mb-4 text-2xl font-bold">{title}</h1>
          <PageTransition>
            <Outlet />
          </PageTransition>
        </main>
      </div>
    </div>
  )
}

/** First-steps checklist for a new affiliate or advertiser.
 *  Step 1 is derived from the account's real approval status; the other
 *  steps are checked off by the user and stored in this browser only —
 *  progress here is never presented as network data.
 *  Team members never get the standalone list: they stay pending by
 *  design and are never paid directly, so their steps are only the
 *  work that is actually theirs — pick an offer, make a link with the
 *  team head's code, share it. Member progress is stored under its
 *  own key ('member'), so it never mixes with standalone progress. */
const FIRST_STEPS: Record<'affiliate' | 'advertiser', { label: string; desc: string; to: string }[]> = {
  affiliate: [
    { label: 'Complete onboarding', desc: 'Profile, traffic source and payment details — then we review your application.', to: '/onboarding' },
    { label: 'Browse offers', desc: 'Filter by category, country, device and how it pays.', to: '/app/affiliate/offers' },
    { label: 'Generate your first tracking link', desc: 'Pick an offer and build your own link. Tags are optional.', to: '/app/affiliate/tracking-links' },
    { label: 'Share it and watch reports', desc: 'Clicks and results show up in Reports.', to: '/app/affiliate/reports' },
  ],
  advertiser: [
    { label: 'Complete onboarding', desc: 'Company and website details — then we verify your account.', to: '/onboarding' },
    { label: 'Create your first offer', desc: 'Set the payout model, caps, GEOs and traffic rules.', to: '/app/advertiser/create-offer' },
    { label: 'Approve your first affiliate', desc: 'Review applications before affiliates can run your offer.', to: '/app/advertiser/affiliates' },
    { label: 'Review conversions', desc: 'Approve, reject or reverse attributed conversions.', to: '/app/advertiser/conversions' },
  ],
}

const MEMBER_FIRST_STEPS: { label: string; desc: string; to: string }[] = [
  { label: 'Pick an offer', desc: 'Browse offers and find one your audience already wants.', to: '/app/affiliate/offers' },
  { label: 'Make your first tracking link', desc: 'Build a link with your team head\'s code — clicks and earnings go to the team.', to: '/app/affiliate/tracking-links' },
  { label: 'Share it and watch reports', desc: 'Clicks and results show up in Reports — they count for the whole team.', to: '/app/affiliate/reports' },
]

export function FirstSteps({ role }: { role: 'affiliate' | 'advertiser' }) {
  const { user } = useAuth()
  const isMember = role === 'affiliate' && !!user?.teamContext
  const steps = isMember ? MEMBER_FIRST_STEPS : FIRST_STEPS[role]
  const serverRole = isMember ? 'member' : role
  const storageKey = `affilayer-first-steps-${serverRole}-${user?.id ?? 'anon'}`
  const [checked, setChecked] = useState<Record<number, boolean>>(() => {
    try {
      return JSON.parse(localStorage.getItem(storageKey) ?? '{}') as Record<number, boolean>
    } catch {
      return {}
    }
  })
  const toggle = (i: number) => {
    setChecked((prev) => {
      const next = { ...prev, [i]: !prev[i] }
      try { localStorage.setItem(storageKey, JSON.stringify(next)) } catch { /* storage unavailable */ }
      // Save to the account too, so progress follows the affiliate to
      // any device. A failed save is silent — local storage still holds it.
      saveFirstSteps(serverRole, next).catch(() => undefined)
      return next
    })
  }
  // Load the account-saved progress on mount (it wins over this
  // browser's copy when both exist); local storage stays the fallback.
  useEffect(() => {
    if (!user) return
    getFirstSteps(serverRole).then((server) => {
      if (Object.keys(server).length === 0) return
      setChecked(server)
      try { localStorage.setItem(storageKey, JSON.stringify(server)) } catch { /* storage unavailable */ }
    }).catch(() => undefined)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id, role])
  // Members stay pending by design, so no step is auto-derived from
  // approval — every member step is checked off by the member.
  const isStepDone = (i: number) => (isMember ? !!checked[i] : i === 0 ? user?.status === 'approved' : !!checked[i])
  const doneCount = steps.filter((_, i) => isStepDone(i)).length
  return (
    <Card title="First steps" icon="compass" className="border-amber-500/30">
      <p className="text-sm text-slate-600">
        {doneCount} of {steps.length} done — your path to your first {isMember ? 'result' : role === 'affiliate' ? 'payout' : 'customer'}.
        {' Progress is saved to your account — it follows you to any device.'}
      </p>
      <ol className="mt-3 space-y-2">
        {steps.map((s, i) => {
          const done = isStepDone(i)
          return (
            <li key={s.label} className="flex items-start gap-3 rounded-lg border border-slate-100 px-3 py-2">
              <button
                type="button"
                onClick={() => toggle(i)}
                aria-pressed={done}
                aria-label={`Mark "${s.label}" as ${done ? 'not done' : 'done'}`}
                className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 ${done ? 'border-amber-500 bg-amber-500 text-white' : 'border-slate-300 text-transparent hover:border-amber-400'}`}
              >
                <Icon name="check" className="h-4 w-4" />
              </button>
              <div className="min-w-0 flex-1">
                <p className={`text-sm font-semibold ${done ? 'text-slate-400 line-through' : 'text-slate-900'}`}>{i + 1}. {s.label}</p>
                <p className="text-xs text-slate-500">{s.desc}</p>
              </div>
              <Link to={s.to} className="shrink-0 text-sm font-semibold text-amber-700 hover:text-amber-800">
                Go <Icon name="arrow-right" className="inline h-3.5 w-3.5" />
              </Link>
            </li>
          )
        })}
      </ol>
    </Card>
  )
}

export function Empty({ text }: { text: string }) {
  return <p className="py-6 text-center text-sm text-slate-500">{text}</p>
}
