import { Suspense, lazy, useEffect, useRef } from 'react'
import { BrowserRouter, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom'
import type { ReactNode } from 'react'
import { AppLayout, ActivationBanner, PageLoader } from './components/layout'
import type { DashboardNavItem } from './components/layout'
import { SupportChat } from './components/support-chat'
import { RouteErrorBoundary } from './components/error-boundary'
import { useAuth, roleHome } from './lib/auth'
import { trackPageview } from './lib/analytics'
import { captureAttribution } from './lib/attribution'
import { supabase } from './lib/supabase'
import { RouteSeo } from './lib/seo'
import { LocaleProvider, useT } from './lib/i18n'
import type { Role } from './lib/types'

// Route sections are code-split: each page module becomes its own chunk,
// so the initial bundle only carries the router, layout and auth.
const Home = lazy(() => import('./pages/public').then((m) => ({ default: m.Home })))
const About = lazy(() => import('./pages/public').then((m) => ({ default: m.About })))
const Advantages = lazy(() => import('./pages/public').then((m) => ({ default: m.Advantages })))
const AdvertisersPage = lazy(() => import('./pages/public').then((m) => ({ default: m.AdvertisersPage })))
const AffiliatesPage = lazy(() => import('./pages/public').then((m) => ({ default: m.AffiliatesPage })))
const HowItWorks = lazy(() => import('./pages/public').then((m) => ({ default: m.HowItWorks })))
const Faq = lazy(() => import('./pages/public').then((m) => ({ default: m.Faq })))
const Contact = lazy(() => import('./pages/public').then((m) => ({ default: m.Contact })))
const Terms = lazy(() => import('./pages/public').then((m) => ({ default: m.Terms })))
const Privacy = lazy(() => import('./pages/public').then((m) => ({ default: m.Privacy })))
const Partner = lazy(() => import('./pages/public').then((m) => ({ default: m.Partner })))
const WhiteLabel = lazy(() => import('./pages/public').then((m) => ({ default: m.WhiteLabel })))
const Advertise = lazy(() => import('./pages/public').then((m) => ({ default: m.Advertise })))
const Pricing = lazy(() => import('./pages/public').then((m) => ({ default: m.Pricing })))
const Offers = lazy(() => import('./pages/public').then((m) => ({ default: m.Offers })))
const Verticals = lazy(() => import('./pages/public').then((m) => ({ default: m.Verticals })))
const VerticalPage = lazy(() => import('./pages/public').then((m) => ({ default: m.VerticalPage })))
const Trust = lazy(() => import('./pages/trust').then((m) => ({ default: m.Trust })))
const NotFound = lazy(() => import('./pages/public').then((m) => ({ default: m.NotFound })))
const Blog = lazy(() => import('./pages/blog').then((m) => ({ default: m.Blog })))
const BlogPost = lazy(() => import('./pages/blog').then((m) => ({ default: m.BlogPost })))
const BlogCategory = lazy(() => import('./pages/blog').then((m) => ({ default: m.BlogCategory })))
const Academy = lazy(() => import('./pages/academy').then((m) => ({ default: m.Academy })))
const News = lazy(() => import('./pages/blog').then((m) => ({ default: m.News })))
const Brand = lazy(() => import('./pages/brand').then((m) => ({ default: m.Brand })))
const GeoIndex = lazy(() => import('./pages/geo').then((m) => ({ default: m.GeoIndex })))
const GeoPage = lazy(() => import('./pages/geo').then((m) => ({ default: m.GeoPage })))
const Login = lazy(() => import('./pages/auth').then((m) => ({ default: m.Login })))
const Register = lazy(() => import('./pages/auth').then((m) => ({ default: m.Register })))
const Onboarding = lazy(() => import('./pages/auth').then((m) => ({ default: m.Onboarding })))
const Pending = lazy(() => import('./pages/auth').then((m) => ({ default: m.Pending })))
const ForgotPassword = lazy(() => import('./pages/auth').then((m) => ({ default: m.ForgotPassword })))
const ResetPassword = lazy(() => import('./pages/auth').then((m) => ({ default: m.ResetPassword })))
const AffiliateDashboard = lazy(() => import('./pages/affiliate').then((m) => ({ default: m.AffiliateDashboard })))
const AffiliateOffers = lazy(() => import('./pages/affiliate').then((m) => ({ default: m.AffiliateOffers })))
const AffiliateOfferDetail = lazy(() => import('./pages/affiliate').then((m) => ({ default: m.AffiliateOfferDetail })))
const AffiliateMyCampaigns = lazy(() => import('./pages/affiliate').then((m) => ({ default: m.AffiliateMyCampaigns })))
const AffiliateTrackingLinks = lazy(() => import('./pages/affiliate').then((m) => ({ default: m.AffiliateTrackingLinks })))
const AffiliateReports = lazy(() => import('./pages/affiliate').then((m) => ({ default: m.AffiliateReportsTabs })))
const AffiliateReferrals = lazy(() => import('./pages/affiliate').then((m) => ({ default: m.AffiliateReferrals })))
const AffiliateIntegrations = lazy(() => import('./pages/affiliate').then((m) => ({ default: m.AffiliateIntegrations })))
const AffiliateDomains = lazy(() => import('./pages/affiliate').then((m) => ({ default: m.AffiliateDomains })))
const AffiliatePostbacks = lazy(() => import('./pages/affiliate').then((m) => ({ default: m.AffiliatePostbacks })))
const AffiliateEarnings = lazy(() => import('./pages/affiliate').then((m) => ({ default: m.AffiliateEarnings })))
const AffiliatePayouts = lazy(() => import('./pages/affiliate').then((m) => ({ default: m.AffiliatePayouts })))
const AffiliateProfile = lazy(() => import('./pages/affiliate').then((m) => ({ default: m.AffiliateProfile })))
const AffiliateTickets = lazy(() => import('./pages/affiliate').then((m) => ({ default: m.AffiliateTickets })))
const AffiliateTeam = lazy(() => import('./pages/affiliate').then((m) => ({ default: m.AffiliateTeam })))
const AffiliateGuide = lazy(() => import('./pages/affiliate').then((m) => ({ default: m.AffiliateGuide })))
const AffiliateNewcomerPack = lazy(() => import('./pages/affiliate').then((m) => ({ default: m.AffiliateNewcomerPack })))
const AffiliateFaq = lazy(() => import('./pages/affiliate').then((m) => ({ default: m.AffiliateFaq })))
const AdvertiserDashboard = lazy(() => import('./pages/advertiser').then((m) => ({ default: m.AdvertiserDashboard })))
const AdvertiserCampaigns = lazy(() => import('./pages/advertiser').then((m) => ({ default: m.AdvertiserCampaigns })))
const AdvertiserCreateOffer = lazy(() => import('./pages/advertiser').then((m) => ({ default: m.AdvertiserCreateOffer })))
const AdvertiserAffiliates = lazy(() => import('./pages/advertiser').then((m) => ({ default: m.AdvertiserAffiliates })))
const AdvertiserConversions = lazy(() => import('./pages/advertiser').then((m) => ({ default: m.AdvertiserConversions })))
const AdvertiserReports = lazy(() => import('./pages/advertiser').then((m) => ({ default: m.AdvertiserReports })))
const AdvertiserBilling = lazy(() => import('./pages/advertiser').then((m) => ({ default: m.AdvertiserBilling })))
const AdminOverview = lazy(() => import('./pages/admin').then((m) => ({ default: m.AdminOverview })))
const AdminUsers = lazy(() => import('./pages/admin').then((m) => ({ default: m.AdminUsers })))
const AdminAffiliates = lazy(() => import('./pages/admin').then((m) => ({ default: m.AdminAffiliates })))
const AdminAdvertisers = lazy(() => import('./pages/admin').then((m) => ({ default: m.AdminAdvertisers })))
const AdminOffers = lazy(() => import('./pages/admin').then((m) => ({ default: m.AdminOffers })))
const AdminCampaigns = lazy(() => import('./pages/admin').then((m) => ({ default: m.AdminCampaigns })))
const AdminConversions = lazy(() => import('./pages/admin').then((m) => ({ default: m.AdminConversions })))
const AdminFraud = lazy(() => import('./pages/admin').then((m) => ({ default: m.AdminFraud })))
const AdminHoldQueue = lazy(() => import('./pages/admin').then((m) => ({ default: m.AdminHoldQueue })))
const AdminLedger = lazy(() => import('./pages/admin').then((m) => ({ default: m.AdminLedger })))
const AdminReconciliation = lazy(() => import('./pages/admin').then((m) => ({ default: m.AdminReconciliation })))
const AdminPayouts = lazy(() => import('./pages/admin').then((m) => ({ default: m.AdminPayouts })))
const AdminDeposits = lazy(() => import('./pages/admin').then((m) => ({ default: m.AdminDeposits })))
const AdminCompliance = lazy(() => import('./pages/admin').then((m) => ({ default: m.AdminCompliance })))
const AdminAuditLogs = lazy(() => import('./pages/admin').then((m) => ({ default: m.AdminAuditLogs })))
const AdminSettings = lazy(() => import('./pages/admin').then((m) => ({ default: m.AdminSettings })))
const AdminTickets = lazy(() => import('./pages/admin').then((m) => ({ default: m.AdminTickets })))
const AdminAnnouncements = lazy(() => import('./pages/admin').then((m) => ({ default: m.AdminAnnouncements })))
const AdminFunnel = lazy(() => import('./pages/admin').then((m) => ({ default: m.AdminFunnel })))
const AdminAlerts = lazy(() => import('./pages/admin').then((m) => ({ default: m.AdminAlerts })))
const AdminSwitches = lazy(() => import('./pages/admin').then((m) => ({ default: m.AdminSwitches })))
const AdminWeeklyReport = lazy(() => import('./pages/admin').then((m) => ({ default: m.AdminWeeklyReport })))

function RequireAuth({ roles, children }: { roles: Role[]; children: ReactNode }) {
  const { user, loading } = useAuth()
  if (loading) return <PageLoader />
  if (!user) return <Navigate to="/login" replace />
  // Team carve-out (design §2/§3): a team member stays
  // status='pending' by design (their own code must stay inert), so a
  // pending user WITH a team context is admitted; a pending user
  // without one still goes to /pending.
  if (user.status === 'pending' && !user.teamContext) return <Navigate to="/pending" replace />
  if (!roles.includes(user.role)) return <Navigate to={roleHome(user.role)} replace />
  return <>{children}</>
}

function AppHome() {
  const { user, loading } = useAuth()
  if (loading) return <PageLoader />
  if (!user) return <Navigate to="/login" replace />
  return <Navigate to={roleHome(user.role)} replace />
}

/** Affiliate nav, grouped (Phase 1.6). Dashboard first, Getting
 *  started second — that 2nd position is the onboarding advantage,
 *  so it stays ungrouped at the top and is NOT buried inside Help.
 *  Money: Earnings, Payouts. Grow: Offers, Smartlink, My campaigns,
 *  Tracking links. Track: Reports and the notification setup page
 *  (Conversion alerts). Account: Team, Profile. Help: Tickets, FAQ. */
const affiliateNav: DashboardNavItem[] = [
  { to: '/app/affiliate', label: 'Dashboard', icon: 'grid' },
  { to: '/app/affiliate/guide', label: 'Getting started', icon: 'compass' },
  { to: '/app/affiliate/offers', label: 'Offers', icon: 'tag', group: 'Grow' },
  // Pillar item: the Dating Smartlink — one link with 1,000+ dating
  // offers inside (offer 4862c284-05cf-4fe2-ab6f-ae290473ca91, verified
  // from the DB 27 Nov 2026). Members see it too: AffiliateLayout only
  // hides Payouts and Conversion alerts for members, and members generate links
  // with the team head's code.
  { to: '/app/affiliate/offers/4862c284-05cf-4fe2-ab6f-ae290473ca91', label: 'Smartlink', icon: 'link', group: 'Grow' },
  { to: '/app/affiliate/my-campaigns', label: 'My campaigns', icon: 'megaphone', group: 'Grow' },
  { to: '/app/affiliate/tracking-links', label: 'Tracking links', icon: 'link', group: 'Grow' },
  { to: '/app/affiliate/referrals', label: 'Referrals', icon: 'users', group: 'Grow' },
  { to: '/app/affiliate/earnings', label: 'Earnings', icon: 'wallet', group: 'Money' },
  { to: '/app/affiliate/payouts', label: 'Payouts', icon: 'banknote', group: 'Money' },
  { to: '/app/affiliate/reports', label: 'Reports', icon: 'chart', group: 'Track' },
  { to: '/app/affiliate/alerts', label: 'Conversion alerts', icon: 'send', group: 'Track' },
  { to: '/app/affiliate/team', label: 'Team', icon: 'users', group: 'Account' },
  { to: '/app/affiliate/profile', label: 'Profile', icon: 'user', group: 'Account' },
  { to: '/app/affiliate/integrations', label: 'Integrations', icon: 'layers', group: 'Account' },
  { to: '/app/affiliate/domains', label: 'Domains', icon: 'globe', group: 'Account' },
  { to: '/app/affiliate/tickets', label: 'Tickets', icon: 'ticket', group: 'Help' },
  { to: '/app/affiliate/faq', label: 'FAQ', icon: 'search', group: 'Help' },
]

const advertiserNav: DashboardNavItem[] = [
  { to: '/app/advertiser', label: 'Dashboard', icon: 'grid' },
  { to: '/app/advertiser/campaigns', label: 'Campaigns', icon: 'megaphone' },
  { to: '/app/advertiser/create-offer', label: 'Create offer', icon: 'plus' },
  { to: '/app/advertiser/affiliates', label: 'Affiliates', icon: 'users' },
  { to: '/app/advertiser/conversions', label: 'Conversions', icon: 'check' },
  { to: '/app/advertiser/reports', label: 'Reports', icon: 'chart' },
  { to: '/app/advertiser/billing', label: 'Billing', icon: 'wallet' },
]

const adminNav: DashboardNavItem[] = [
  { to: '/app/admin', label: 'Overview', icon: 'grid' },
  { to: '/app/admin/users', label: 'Users', icon: 'users' },
  { to: '/app/admin/affiliates', label: 'Affiliates', icon: 'user' },
  { to: '/app/admin/advertisers', label: 'Advertisers', icon: 'building' },
  { to: '/app/admin/offers', label: 'Offers', icon: 'tag' },
  { to: '/app/admin/campaigns', label: 'Campaigns', icon: 'megaphone' },
  { to: '/app/admin/conversions', label: 'Conversions', icon: 'check' },
  { to: '/app/admin/fraud', label: 'Fraud', icon: 'shield' },
  { to: '/app/admin/hold-queue', label: 'Hold queue', icon: 'clock' },
  { to: '/app/admin/ledger', label: 'Ledger', icon: 'file' },
  { to: '/app/admin/reconciliation', label: 'Reconciliation', icon: 'chart' },
  { to: '/app/admin/payouts', label: 'Payouts', icon: 'banknote' },
  { to: '/app/admin/deposits', label: 'Deposits', icon: 'wallet' },
  { to: '/app/admin/compliance', label: 'Compliance', icon: 'lock' },
  { to: '/app/admin/audit-logs', label: 'Audit logs', icon: 'eye' },
  { to: '/app/admin/settings', label: 'Settings', icon: 'settings' },
  { to: '/app/admin/tickets', label: 'Tickets', icon: 'ticket' },
  { to: '/app/admin/announcements', label: 'Announcements', icon: 'megaphone' },
  { to: '/app/admin/funnel', label: '200 funnel', icon: 'chart' },
  { to: '/app/admin/alerts', label: 'Alerts', icon: 'alert' },
  { to: '/app/admin/switches', label: 'Switches', icon: 'settings' },
  { to: '/app/admin/weekly-report', label: 'Weekly report', icon: 'file' },
]

function SkipLink() {
  const t = useT()
  return (
    <a href="#main-content" className="skip-link">{t('a11y.skip')}</a>
  )
}

/** PostHog $pageview on every route change (27 Nov 2026). PostHog is
 *  initialised with capture_pageview off, so the SPA would otherwise
 *  record only the first load. The ref guard skips the duplicate
 *  effect run React StrictMode performs in dev. */
function PageviewTracker() {
  const location = useLocation()
  const last = useRef('')
  useEffect(() => {
    const path = `${location.pathname}${location.search}`
    if (last.current === path) return
    last.current = path
    trackPageview()
  }, [location.pathname, location.search])
  return null
}

/** First-touch UTM + landing referrer for signup attribution
 *  (migration 047). Runs once per session; see lib/attribution.ts. */
function AttributionCapture() {
  useEffect(() => { captureAttribution() }, [])
  return null
}

function SignupRedirect() {
  const navigate = useNavigate()
  useEffect(() => {
    // Supabase email-confirmation links land on the homepage with
    // #access_token=…&type=signup in the URL. The user was signed in
    // by the link but stayed on the homepage — nothing routed them to
    // the dashboard. Route them to /app once the session is set:
    // RequireAuth sends an approved user to their role dashboard and
    // a pending user to /pending. The session check comes first —
    // navigating before the client has consumed the hash token would
    // lose the sign-in — so wait for getSession() or the SIGNED_IN /
    // INITIAL_SESSION event.
    if (!window.location.hash.includes('type=signup')) return
    if (!supabase) return
    let done = false
    const go = () => {
      if (done) return
      done = true
      navigate('/app', { replace: true })
    }
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (session) go()
    })
    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      if (session && (event === 'SIGNED_IN' || event === 'INITIAL_SESSION')) go()
    })
    return () => sub.subscription.unsubscribe()
  }, [navigate])
  return null
}

function RecoveryRedirect() {
  const navigate = useNavigate()
  const location = useLocation()
  useEffect(() => {
    // H-3 (user-walk audit 17 Nov 2026): a password-recovery link whose
    // redirect lands on the homepage (or anywhere that is not
    // /reset-password) leaves the user signed in with no way to set a
    // password — the reset page exists, but nothing routed the user to
    // it. Catch every recovery landing — the implicit-flow hash
    // (#…&type=recovery) and the PASSWORD_RECOVERY auth event (which
    // also covers the PKCE ?code= flow) — and route it to the form,
    // preserving the URL parts the reset page's session check needs.
    if (location.pathname === '/reset-password') return
    if ((location.hash + location.search).includes('type=recovery')) {
      navigate(`/reset-password${location.search}${location.hash}`, { replace: true })
      return
    }
    if (!supabase) return
    const { data: sub } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'PASSWORD_RECOVERY') {
        navigate('/reset-password', { replace: true })
      }
    })
    return () => sub.subscription.unsubscribe()
  }, [location.pathname, location.search, location.hash, navigate])
  return null
}

/** Affiliate shell: team members never see Payouts or Conversion alerts in
 *  navigation (design §3/§6) — the pages themselves also redirect a
 *  member who opens the URL directly. */
function AffiliateLayout() {
  const { user } = useAuth()
  const nav = user?.teamContext
    ? affiliateNav.filter((n) => n.to !== '/app/affiliate/payouts' && n.to !== '/app/affiliate/alerts' && n.to !== '/app/affiliate/integrations' && n.to !== '/app/affiliate/domains')
    : affiliateNav
  // New-System Phase 1 (1.2): the in-app support chat rides on every
  // affiliate page — instant FAQ answers, tickets when a person is
  // needed. It is affiliate-only; advertisers/admins have their own
  // screens and do not get the floating widget.
  // Running-Plan Phase 2: the activation banner (2.1) rides on every
  // affiliate page, the balance shows in the top bar (gap #2), and
  // the sidebar support card (gap #7) sits under the nav.
  return (<><AppLayout nav={nav} title="Affiliate" banner={<ActivationBanner />} showBalance supportCard /><SupportChat /></>)
}

export default function App() {
  return (
    <BrowserRouter>
      <LocaleProvider>
      <SkipLink />
      <PageviewTracker />
      <AttributionCapture />
      <SignupRedirect />
      <RecoveryRedirect />
      <RouteSeo />
      <RouteErrorBoundary>
      <Suspense fallback={<PageLoader />}>
        <Routes>
          {/* Public */}
          <Route path="/" element={<Home />} />
          <Route path="/about" element={<About />} />
          <Route path="/advantages" element={<Advantages />} />
          <Route path="/advertisers" element={<AdvertisersPage />} />
          <Route path="/affiliates" element={<AffiliatesPage />} />
          <Route path="/how-it-works" element={<HowItWorks />} />
          <Route path="/faq" element={<Faq />} />
          <Route path="/blog" element={<Blog />} />
          <Route path="/blog/category/:category" element={<BlogCategory />} />
          <Route path="/blog/:slug" element={<BlogPost />} />
          <Route path="/academy" element={<Academy />} />
          <Route path="/news" element={<News />} />
          <Route path="/brand" element={<Brand />} />
          <Route path="/es/blog" element={<Blog />} />
          <Route path="/es/brand" element={<Brand />} />
          <Route path="/es/academy" element={<Academy />} />
          <Route path="/pt/blog" element={<Blog />} />
          <Route path="/pt/brand" element={<Brand />} />
          <Route path="/pt/academy" element={<Academy />} />
          <Route path="/fr/blog" element={<Blog />} />
          <Route path="/fr/brand" element={<Brand />} />
          <Route path="/fr/academy" element={<Academy />} />
          <Route path="/de/blog" element={<Blog />} />
          <Route path="/de/brand" element={<Brand />} />
          <Route path="/de/academy" element={<Academy />} />
          <Route path="/contact" element={<Contact />} />
          <Route path="/terms" element={<Terms />} />
          <Route path="/privacy" element={<Privacy />} />
          <Route path="/partner" element={<Partner />} />
          <Route path="/white-label" element={<WhiteLabel />} />
          <Route path="/advertise" element={<Advertise />} />
          <Route path="/pricing" element={<Pricing />} />
          <Route path="/offers" element={<Offers />} />
          <Route path="/verticals" element={<Verticals />} />
          <Route path="/verticals/:slug" element={<VerticalPage />} />
          <Route path="/trust" element={<Trust />} />
          <Route path="/geo" element={<GeoIndex />} />
          <Route path="/geo/:code" element={<GeoPage />} />
          {/* Public, Spanish (same components, locale from the URL) */}
          <Route path="/es" element={<Home />} />
          <Route path="/es/affiliates" element={<AffiliatesPage />} />
          <Route path="/es/advertisers" element={<AdvertisersPage />} />
          <Route path="/es/how-it-works" element={<HowItWorks />} />
          <Route path="/es/geo" element={<GeoIndex />} />
          <Route path="/es/geo/:code" element={<GeoPage />} />
          {/* Public, Portuguese */}
          <Route path="/pt" element={<Home />} />
          <Route path="/pt/affiliates" element={<AffiliatesPage />} />
          <Route path="/pt/advertisers" element={<AdvertisersPage />} />
          <Route path="/pt/how-it-works" element={<HowItWorks />} />
          <Route path="/pt/geo" element={<GeoIndex />} />
          <Route path="/pt/geo/:code" element={<GeoPage />} />
          {/* Public, French (same components, locale from the URL) */}
          <Route path="/fr" element={<Home />} />
          <Route path="/fr/affiliates" element={<AffiliatesPage />} />
          <Route path="/fr/advertisers" element={<AdvertisersPage />} />
          <Route path="/fr/how-it-works" element={<HowItWorks />} />
          <Route path="/fr/geo" element={<GeoIndex />} />
          <Route path="/fr/geo/:code" element={<GeoPage />} />
          {/* Public, German (same components, locale from the URL) */}
          <Route path="/de" element={<Home />} />
          <Route path="/de/affiliates" element={<AffiliatesPage />} />
          <Route path="/de/advertisers" element={<AdvertisersPage />} />
          <Route path="/de/how-it-works" element={<HowItWorks />} />
          <Route path="/de/geo" element={<GeoIndex />} />
          <Route path="/de/geo/:code" element={<GeoPage />} />
          {/* Auth */}
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route path="/forgot-password" element={<ForgotPassword />} />
          <Route path="/reset-password" element={<ResetPassword />} />
          <Route path="/onboarding" element={<Onboarding />} />
          <Route path="/pending" element={<Pending />} />
          {/* App entry */}
          <Route path="/app" element={<AppHome />} />
          {/* Affiliate */}
          <Route path="/app/affiliate" element={<RequireAuth roles={['affiliate']}><AffiliateLayout /></RequireAuth>}>
            <Route index element={<AffiliateDashboard />} />
            <Route path="guide" element={<AffiliateGuide />} />
            <Route path="newcomer" element={<AffiliateNewcomerPack />} />
            <Route path="offers" element={<AffiliateOffers />} />
            <Route path="offers/:id" element={<AffiliateOfferDetail />} />
            <Route path="my-campaigns" element={<AffiliateMyCampaigns />} />
            <Route path="team" element={<AffiliateTeam />} />
            <Route path="tracking-links" element={<AffiliateTrackingLinks />} />
            <Route path="reports" element={<AffiliateReports />} />
            <Route path="referrals" element={<AffiliateReferrals />} />
            <Route path="integrations" element={<AffiliateIntegrations />} />
            <Route path="domains" element={<AffiliateDomains />} />
            <Route path="alerts" element={<AffiliatePostbacks />} />
            <Route path="postbacks" element={<Navigate to="/app/affiliate/alerts" replace />} />
            <Route path="earnings" element={<AffiliateEarnings />} />
            <Route path="payouts" element={<AffiliatePayouts />} />
            <Route path="profile" element={<AffiliateProfile />} />
            <Route path="tickets" element={<AffiliateTickets />} />
            <Route path="faq" element={<AffiliateFaq />} />
          </Route>
          {/* Advertiser */}
          <Route path="/app/advertiser" element={<RequireAuth roles={['advertiser']}><AppLayout nav={advertiserNav} title="Advertiser" /></RequireAuth>}>
            <Route index element={<AdvertiserDashboard />} />
            <Route path="campaigns" element={<AdvertiserCampaigns />} />
            <Route path="create-offer" element={<AdvertiserCreateOffer />} />
            <Route path="affiliates" element={<AdvertiserAffiliates />} />
            <Route path="conversions" element={<AdvertiserConversions />} />
            <Route path="reports" element={<AdvertiserReports />} />
            <Route path="billing" element={<AdvertiserBilling />} />
          </Route>
          {/* Admin */}
          <Route path="/app/admin" element={<RequireAuth roles={['super_admin', 'network_manager']}><AppLayout nav={adminNav} title="Admin" /></RequireAuth>}>
            <Route index element={<AdminOverview />} />
            <Route path="users" element={<AdminUsers />} />
            <Route path="affiliates" element={<AdminAffiliates />} />
            <Route path="advertisers" element={<AdminAdvertisers />} />
            <Route path="offers" element={<AdminOffers />} />
            <Route path="campaigns" element={<AdminCampaigns />} />
            <Route path="conversions" element={<AdminConversions />} />
            <Route path="fraud" element={<AdminFraud />} />
            <Route path="hold-queue" element={<AdminHoldQueue />} />
            <Route path="ledger" element={<AdminLedger />} />
            <Route path="reconciliation" element={<AdminReconciliation />} />
            <Route path="payouts" element={<AdminPayouts />} />
            <Route path="deposits" element={<AdminDeposits />} />
            <Route path="compliance" element={<AdminCompliance />} />
            <Route path="audit-logs" element={<AdminAuditLogs />} />
            <Route path="settings" element={<AdminSettings />} />
            <Route path="tickets" element={<AdminTickets />} />
            <Route path="announcements" element={<AdminAnnouncements />} />
            <Route path="funnel" element={<AdminFunnel />} />
            <Route path="alerts" element={<AdminAlerts />} />
            <Route path="switches" element={<AdminSwitches />} />
            <Route path="weekly-report" element={<AdminWeeklyReport />} />
          </Route>
          <Route path="*" element={<NotFound />} />
        </Routes>
      </Suspense>
      </RouteErrorBoundary>
      </LocaleProvider>
    </BrowserRouter>
  )
}
