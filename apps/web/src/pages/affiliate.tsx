import { useEffect, useMemo, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { Link, Navigate, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { Card, Empty, FirstSteps, Stat } from '../components/layout'
import { SupportPresence } from '../components/support-chat'
import { Icon } from '../components/icons'
import type { IconName } from '../components/icons'
import { BarChart, LineChart } from '../components/charts'
import { useAuth } from '../lib/auth'
import { acceptTeamInvite, addDomain, addIntegration, applyToOffer, cancelTeamInvite, conversionCommission, createApiKey, createTelegramLinkCode, createTicket, declineTeamInvite, deleteDomain, deleteIntegration, deletePostbackConfig, deleteSavedReportFilter, getAllDocumentRequests, getAnnouncements, getApiKeys, getBankDetails, getClicks, getCompetitionLeaderboard, getCompetitions, getConversions, getLedgerEntries, getMyAffiliateProfile, getMyDocumentRequests, getMyDomains, getMyIntegrations, getMyOfferApplications, getMyOnboardingAnswers, getMyPendingInvites, getMyPostbackConfigs, getMyReferrals, getMyTeamInvites, getMyTeamMembers, getNpPayouts, getOfferClickCounts, getOfferHumanStats, getOffers, loadOffer, loadOffers, canPromoteOffer, LoadError, getOpsSwitch, getPayouts, getReferralRateStatus, getSavedReportFilters, getStats, getTelegramLinkStatus, getTickets, isHumanClick, isRealResult, inviteTeamMember, leaveTeam, offerCommissionLabel, offerHeadline, offerPayoutBadge, offerOptionLabel, offerPayoutLabel, offerPayoutPlain, removeTeamMember, requestPayout, resultNoun, revokeApiKey, saveBankDetails, savePostbackConfig, savePayoutWallet, saveReportFilter, setPostbackConfigActive, referralEarnings, sumCommissions, testPostbackConfig } from '../lib/data'
import { offerPayoutSpeed } from '../lib/payout-speed'
import { getMyLinkDelivery } from '../lib/data'
import type { Announcement, ApiKey, Competition, KycDocumentRequest, LeaderboardRow, OfferApplication, OfferHumanStats, PostbackConfig, ReferralRow, ReportFilters, SavedReportFilter, TeamInvite, TeamMember, TrackingDomain, TrafficIntegration } from '../lib/data'
import type { LinkDelivery } from '../lib/data'
import { looksLikeTrc20, validatePayoutAddress } from '../lib/payments'
import { NETWORK_SETTINGS } from '../lib/network-settings'
import { FAQ_GROUPS } from '../lib/faq-data'
import { DATING_SMARTLINK_OFFER_ID, LETS_GETME_CAM_URL, TRACKING_URL, smartLink, trackingLink } from '../lib/tracking'
import { countryFlag } from '../lib/geo-data'
import { trackEvent } from '../lib/analytics'
import type { BankDetails, Click, CommissionLedgerEntry, Conversion, NpPayout, Offer, PayoutRequest, PayoutWallet, SupportTicket } from '../lib/types'

const inputCls = 'rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900'
const btnCls = 'rounded-lg bg-gradient-to-r from-amber-600 via-amber-500 to-amber-400 px-4 py-2.5 text-sm font-semibold text-[#0B1220]'
const ghostCls = 'rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50'

/** Real per-day counts for the last 7 days (replaces the old hardcoded
 *  "(demo sample)" series — demo mode was removed on 20 Nov 2026). */
function last7DaysSeries(rows: { createdAt: string }[]): { label: string; value: number }[] {
  const days: { label: string; value: number }[] = []
  const now = new Date()
  for (let i = 6; i >= 0; i--) {
    const d = new Date(now)
    d.setDate(now.getDate() - i)
    const key = d.toISOString().slice(0, 10)
    days.push({ label: key.slice(5), value: rows.filter((r) => r.createdAt.slice(0, 10) === key).length })
  }
  return days
}

/** Dashboard loader. Audit FM8 (29 Nov 2026): a failed or hung request
 *  used to look exactly like "no data" ("All offers 0"). Now a request
 *  that throws or runs past LOAD_TIMEOUT_MS sets `error`, and `reload`
 *  retries. Loaders that swallow errors (return []) still render empty. */
const LOAD_TIMEOUT_MS = 20_000

function useLoad<T>(fn: () => Promise<T>, initial: T) {
  const [data, setData] = useState<T>(initial)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    let alive = true
    setLoading(true)
    setError('')
    const timer = setTimeout(() => {
      if (alive) { alive = false; setError('This took too long to load. Check your connection and try again.'); setLoading(false) }
    }, LOAD_TIMEOUT_MS)
    fn()
      .then((d) => { if (alive) { setData(d); setLoading(false) } })
      .catch((e: unknown) => {
        if (!alive) return
        setError(e instanceof LoadError ? e.message : 'Something went wrong while loading. Try again.')
        setLoading(false)
      })
      .finally(() => { clearTimeout(timer); alive = false })
    return () => { alive = false; clearTimeout(timer) }
  }, [attempt])
  const reload = () => setAttempt((n) => n + 1)
  return { data, loading, error, reload }
}

/** Error line with a retry button, for screens backed by useLoad. */
function LoadErrorNotice({ error, onRetry }: { error: string; onRetry: () => void }) {
  return (
    <div role="alert" className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-800">
      <span>{error}</span>
      <button type="button" className={ghostCls} onClick={onRetry}>Try again</button>
    </div>
  )
}

/** Design-gap fix #1 (29 Nov 2026): KPI tiles with weight — bigger
 *  numbers, color-coded, Revenue loudest. The weight is earned, never
 *  faked: a tile only gets its color and big number when the value is
 *  above zero. A zero stays a plain zero — same quiet size and color
 *  as any other zero — never a louder zero. */
function KpiTile({ label, value, sub, icon, accent, loudest }: {
  label: string
  value: string
  sub: string
  icon: IconName
  /** Tailwind color classes for the live state (value > 0). */
  accent: { bar: string; text: string; chip: string }
  loudest?: boolean
}) {
  const isZero = value === '0' || value === '$0.00'
  return (
    <div className="relative overflow-hidden rounded-xl bg-white p-5 shadow-sm">
      <span className={`absolute inset-x-0 top-0 h-1 ${isZero ? 'bg-slate-200' : accent.bar}`} aria-hidden />
      <div className="flex items-start justify-between gap-2">
        <p className="text-sm font-semibold text-slate-500">{label}</p>
        <span className={`rounded-lg p-1.5 ${isZero ? 'bg-slate-100 text-slate-400' : accent.chip}`}>
          <Icon name={icon} className="h-4 w-4" />
        </span>
      </div>
      <p className={`${loudest && !isZero ? 'text-4xl font-extrabold' : isZero ? 'text-2xl font-bold text-slate-900' : 'text-3xl font-bold'} mt-1 ${isZero ? 'text-slate-900' : accent.text}`}>{value}</p>
      <p className="mt-1 text-xs text-slate-500">{sub}</p>
    </div>
  )
}

type TrackStep = {
  key: string
  label: string
  done: boolean
  /** What to do next, shown only on the first step not yet done. */
  todo: string
  /** Plain description of the step, shown on later steps not yet done. */
  desc: string
  to: string
  link: string
}

/** New-System Phase 5 (5.1): the onboarding track on the dashboard
 *  home. Six steps, each read from live state — never guessed, never
 *  pre-completed. Only the first step not yet done carries an action,
 *  and it is the same action the "Your next step" banner shows: one
 *  next step, in two places, never two different ones. Team members
 *  share their head's approval and links, so those steps read as done
 *  with the reason stated. */
function OnboardingTrack({ user, isMember, linkDelivery, linkLoading, loading, humanClicks, realResults, profileComplete, approvedOffers, balance, hasPayoutMethod }: {
  user: { status?: string; emailConfirmed?: boolean } | null
  isMember: boolean
  linkDelivery: LinkDelivery | null
  linkLoading: boolean
  profileComplete: boolean
  approvedOffers: number
  balance: number
  hasPayoutMethod: boolean
  // True while the clicks/results loads are still in flight: the
  // first-click and first-result steps read as not-done until then,
  // so the track shows a loading line instead of telling an affiliate
  // with real clicks to share their first link.
  loading: boolean
  humanClicks: number
  realResults: number
}) {
  const steps: TrackStep[] = [
    {
      key: 'signedUp', label: 'Signed up', done: true,
      todo: '', desc: 'Your account exists.',
      to: '', link: '',
    },
    {
      key: 'confirmed', label: 'Email confirmed', done: !!user?.emailConfirmed,
      todo: 'Check your inbox for the confirmation link we emailed you.',
      desc: 'Click the confirmation link we emailed you.',
      to: '/pending', link: 'Check approval status',
    },
    {
      key: 'profile', label: 'Profile complete', done: profileComplete || isMember,
      todo: 'Tell us your traffic source, verticals and countries — this is how we match you to offers that fit.',
      desc: 'Your traffic source, verticals and countries.',
      to: '/onboarding', link: 'Complete your profile',
    },
    {
      key: 'approved', label: 'Approved', done: user?.status === 'approved' || isMember,
      todo: user?.status === 'rejected'
        ? 'Your application was not approved. Message the team and we will tell you why.'
        : 'Approval follows confirmation — you can check the status any time.',
      desc: isMember ? 'You joined a team — approval is handled by your team head.' : 'Approval follows confirmation.',
      to: user?.status === 'rejected' ? '/app/affiliate/tickets' : '/pending',
      link: user?.status === 'rejected' ? 'Message the team' : 'Check approval status',
    },
    {
      key: 'pickOffer', label: 'Pick an offer that fits', done: isMember || approvedOffers > 0 || humanClicks > 0,
      todo: 'Choose one broad offer that matches your traffic and countries, then apply where approval is required.',
      desc: 'One offer matched to your traffic and countries.',
      to: '/app/affiliate/offers', link: 'Browse offers',
    },
    {
      key: 'linkReady', label: 'Get your link', done: isMember || linkDelivery?.status === 'ready',
      todo: linkDelivery?.status === 'failed'
        ? 'We are still setting up your links — check back in an hour.'
        : 'Your first link is being prepared — usually ready within 15 minutes of approval.',
      desc: isMember ? 'You share your team head’s links — nothing to set up.' : 'Your first link is ready to share within 15 minutes of approval.',
      to: linkDelivery?.status === 'failed' ? '/app/affiliate/tickets' : '/app/affiliate/tracking-links',
      link: linkDelivery?.status === 'failed' ? 'Message the team' : 'See your links',
    },
    {
      key: 'firstClick', label: 'First link shared', done: humanClicks > 0,
      todo: 'Share your first link where your audience is — a real visit from a browser counts as your first click.',
      desc: 'A real visit from a browser counts as your first click.',
      to: '/app/affiliate/tracking-links', link: 'Make a tracking link',
    },
    {
      key: 'firstResult', label: 'First result', done: realResults > 0,
      todo: 'Keep sharing — your first result lands here when a click turns into a sale, sign-up or install.',
      desc: 'A click that turns into a sale, sign-up or install.',
      to: '/app/affiliate/reports', link: 'See your reports',
    },
    {
      key: 'payout', label: 'Payout ready', done: isMember || (balance >= 50 && hasPayoutMethod),
      todo: hasPayoutMethod
        ? 'Approved commissions build towards the $50 minimum, then you can request a payout — paid weekly (Net-30) by USDT or bank transfer.'
        : 'Add a USDT wallet or bank details so approved commissions can be paid once you reach the $50 minimum (weekly, Net-30).',
      desc: isMember ? 'Payouts are handled by your team head.' : 'Reach $50 approved balance with a payout method saved.',
      to: '/app/affiliate/payouts', link: 'Payouts',
    },
  ]
  const firstOpen = steps.findIndex((s) => !s.done)
  const allDone = firstOpen === -1
  return (
    <Card title="Publisher activation">
      <p className="text-sm text-slate-600">
        {allDone
          ? 'All steps done — your first result is in.'
          : `${steps.filter((s) => s.done).length} of ${steps.length} done. Each step flips to done as it really happens — nothing here is guessed.`}
      </p>
      <ol className="mt-3 space-y-2">
        {steps.map((s, i) => {
          const isCurrent = i === firstOpen
          return (
            <li key={s.key} className="flex items-start gap-3 rounded-lg border border-slate-100 px-3 py-2">
              <span className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border-2 ${s.done ? 'border-emerald-500 bg-emerald-500 text-white' : isCurrent ? 'border-amber-500 text-amber-700' : 'border-slate-300 text-slate-400'}`} aria-hidden>
                {s.done ? <Icon name="check" className="h-4 w-4" /> : <span className="text-sm font-bold">{i + 1}</span>}
              </span>
              <div className="min-w-0 flex-1">
                <p className={`text-sm font-semibold ${s.done ? 'text-slate-900' : isCurrent ? 'text-slate-900' : 'text-slate-500'}`}>{i + 1}. {s.label}{s.done && <span className="ml-2 text-xs font-bold text-emerald-600">Done</span>}</p>
                {s.done ? null : isCurrent ? (
                  <p className="text-xs text-slate-600">{loading && (s.key === 'firstClick' || s.key === 'firstResult') ? 'Loading your numbers…' : s.todo}</p>
                ) : (
                  <p className="text-xs text-slate-500">{s.desc}</p>
                )}
              </div>
              {isCurrent && !linkLoading && !(loading && (s.key === 'firstClick' || s.key === 'firstResult')) && (
                <Link to={s.to} className="shrink-0 text-sm font-semibold text-amber-700 hover:text-amber-800">
                  {s.link} <Icon name="arrow-right" className="inline h-3.5 w-3.5" />
                </Link>
              )}
            </li>
          )
        })}
      </ol>
      <p className="mt-3 text-sm text-slate-600">
        Stuck on a step? <Link to="/app/affiliate/tickets" className="font-semibold text-amber-700">Message support in your dashboard</Link>
        {' '}or contact activation on Telegram via <a href="https://t.me/Affilayer_Bot" target="_blank" rel="noreferrer" className="font-semibold text-amber-700">@Affilayer_Bot</a>.
      </p>
    </Card>
  )
}

export function AffiliateDashboard() {
  const { user, refreshTeamContext } = useAuth()
  const location = useLocation()
  // A plain message carried by a redirect — e.g. a team member opening
  // the Payouts URL directly ("Payouts are handled by your team head.").
  const notice = (location.state as { notice?: string } | null)?.notice
  const isMember = !!user?.teamContext
  const [stats, setStats] = useState({ clicks: 0, conversions: 0, approved: 0, pending: 0, revenue: 0, epc: 0, cr: 0 })
  // Walk-through fix (30 Nov 2026): the tiles, banner and track read
  // zeros until the loads below resolve, so a returning affiliate
  // briefly saw "0" and "No real clicks yet" on every visit. These flags
  // stay true until each load settles, and the UI shows a loading line
  // instead of a zero state while any of them is still true.
  const [statsLoading, setStatsLoading] = useState(true)
  const [clicksLoading, setClicksLoading] = useState(true)
  const [convsLoading, setConvsLoading] = useState(true)
  const [offers, setOffers] = useState<Offer[]>([])
  const [offersLoading, setOffersLoading] = useState(true)
  const [offersError, setOffersError] = useState('')
  const [offersAttempt, setOffersAttempt] = useState(0)
  const [balance, setBalance] = useState(0)
  const [chartClicks, setChartClicks] = useState<Click[]>([])
  const [chartConvs, setChartConvs] = useState<Conversion[]>([])
  const [hasPayoutMethod, setHasPayoutMethod] = useState(false)
  const [profileComplete, setProfileComplete] = useState(false)
  const [approvedOffers, setApprovedOffers] = useState(0)
  useEffect(() => {
    getMyOnboardingAnswers().then((a) => setProfileComplete(!!a && a.trafficSources.length > 0 && (a.verticals.length > 0 || a.geos.length > 0))).catch(() => undefined)
    getMyOfferApplications().then((apps) => setApprovedOffers(apps.filter((a) => a.status === 'approved').length)).catch(() => undefined)
  }, [])
  // New-System Phase 3 (3.3): the first-link delivery state — the real
  // row the approval trigger wrote (ready / failed / not recorded yet),
  // never a client-side guess. Team members share their head's links,
  // so this card is for standalone affiliates only (see below).
  const { data: linkDelivery, loading: linkLoading } = useLoad(getMyLinkDelivery, null as LinkDelivery | null)
  const [invites, setInvites] = useState<TeamInvite[]>([])
  const [inviteError, setInviteError] = useState('')
  useEffect(() => { getMyPendingInvites().then(setInvites) }, [])
  const respondInvite = async (invite: TeamInvite, accept: boolean) => {
    const r = accept ? await acceptTeamInvite(invite.id) : await declineTeamInvite(invite.id)
    if (r.error) { setInviteError(r.error); return }
    setInvites((list) => list.filter((i) => i.id !== invite.id))
    if (accept) await refreshTeamContext()
  }
  useEffect(() => {
    // A payout method counts as set with either a USDT wallet or saved
    // bank details (bank transfer joined as a second method 27 Nov 2026).
    Promise.all([getMyAffiliateProfile(), getBankDetails()]).then(([ap, bd]) => {
      setHasPayoutMethod(!!ap.payoutWallet?.address || !!bd?.accountNumber)
    }).catch(() => undefined)
  }, [])
  // Real clicks (human visits only) and real results (waiting or
  // approved conversions) — the same rows the onboarding track below
  // reads, so the banner, the track and the tiles can never disagree
  // about where this affiliate stands. The charts read these filtered
  // rows too (see the load effects).
  const humanClicks = chartClicks.filter(isHumanClick)
  const realResults = chartConvs.filter(isRealResult)
  const activityLoading = statsLoading || clicksLoading || convsLoading
  // The ONE next action, in plain words, from the affiliate's real state.
  // New-System Phase 5 (5.1): this is the onboarding track's first open
  // step, in banner form — one next step, never two. The payout-method
  // step moved to after the first result: it only matters once there is
  // money to pay out, and prompting for it before the first click put
  // admin ahead of sharing. A team member has no approval wait and no
  // link setup — they go straight to making their first tracking link
  // (design §6).
  const nextStep = (() => {
    if (user?.status === 'rejected') return { text: 'Your application was not approved. Message the team and we will tell you why.', to: '/app/affiliate/tickets', link: 'Message the team' }
    if (isMember) {
      if (humanClicks.length === 0) return { text: 'Your next step: make your first tracking link and share it.', to: '/app/affiliate/tracking-links', link: 'Make a tracking link' }
      if (realResults.length === 0) return { text: 'You have clicks — now share your link in more places and watch Reports.', to: '/app/affiliate/reports', link: 'See your reports' }
      return { text: 'You have results — check your earnings.', to: '/app/affiliate/earnings', link: 'See your earnings' }
    }
    if (user?.status !== 'approved') return { text: 'Your next step: confirm your email, then wait for approval. Click the confirmation link we emailed you — you cannot log in until your email is confirmed.', to: '/pending', link: 'Check approval status' }
    if (linkDelivery?.status === 'failed') return { text: 'Your next step: we are still setting up your links — check back in an hour.', to: '/app/affiliate/tickets', link: 'Message the team' }
    if (linkDelivery?.status !== 'ready') return { text: 'Your next step: your first link is being prepared — usually ready within 15 minutes of approval.', to: '/app/affiliate/tracking-links', link: 'See your links' }
    if (humanClicks.length === 0) return { text: 'Your next step: make your first tracking link and share it.', to: '/app/affiliate/tracking-links', link: 'Make a tracking link' }
    if (realResults.length === 0) return { text: 'You have clicks — now share your link in more places and watch Reports.', to: '/app/affiliate/reports', link: 'See your reports' }
    if (!hasPayoutMethod) return { text: 'Your next step: add a payout method so you can get paid — a USDT wallet or your bank details.', to: '/app/affiliate/payouts', link: 'Add a payout method' }
    return { text: 'You have results — check your earnings. At $50 approved balance you can request a payout.', to: '/app/affiliate/earnings', link: 'See your earnings' }
  })()
  useEffect(() => {
    setStatsLoading(true)
    setClicksLoading(true)
    getStats({ affiliateCode: user?.affiliateCode }).then((s) => setStats(s)).catch(() => undefined).finally(() => setStatsLoading(false))
    // The Active-offers card must not flash "No open offers" while the
    // list is still loading — the empty message is only true once the
    // load has finished and returned zero active offers. A hung request
    // used to leave "Loading offers…" on screen forever (no timeout on
    // this loader, unlike useLoad): the load now races a 15s timer, and
    // a timeout or a failed read shows a retry line instead of a hang.
    setOffersLoading(true)
    setOffersError('')
    let offersSettled = false
    const offersTimer = setTimeout(() => {
      if (!offersSettled) { offersSettled = true; setOffersError('Offers took too long to load. Check your connection and try again.'); setOffersLoading(false) }
    }, 15000)
    getOffers().then((os) => {
      if (offersSettled) return
      offersSettled = true; clearTimeout(offersTimer); setOffers(os); setOffersLoading(false)
    }).catch(() => {
      if (offersSettled) return
      offersSettled = true; clearTimeout(offersTimer); setOffersError('Could not load offers. Check your connection and try again.'); setOffersLoading(false)
    })
    // Human visits only (Phase 5): the tile and the track count real
    // browser visits, so the chart reads the same filtered rows — the
    // 7-day bars sum to the Clicks tile.
    getClicks({ affiliateCode: user?.affiliateCode }).then((cs) => setChartClicks(cs.filter(isHumanClick))).catch(() => undefined).finally(() => setClicksLoading(false))
  }, [user?.affiliateCode, offersAttempt])
  useEffect(() => {
    // Approved balance, computed exactly like the Payouts page:
    // ledger commission on my approved conversions only (M-05).
    setConvsLoading(true)
    Promise.all([getConversions(), getLedgerEntries(), getOffers()]).then(([convs, ledger, os]) => {
      const mine = convs.filter((c) => c.status === 'approved' && c.affiliateId === user?.id)
      setBalance(Math.round((sumCommissions(mine, ledger, os) + referralEarnings(ledger, user?.id)) * 100) / 100)
      // Real results only (Phase 5): waiting or approved — rejected and
      // reversed rows never reach the tile, the track or this chart.
      setChartConvs(convs.filter(isRealResult))
    }).catch(() => undefined).finally(() => setConvsLoading(false))
  }, [user?.affiliateCode, user?.id])
  return (
    <div className="space-y-4">
      <FirstSteps role="affiliate" />
      {notice && (
        <div className="rounded-xl border border-amber-500/40 bg-amber-50 px-4 py-3">
          <p className="text-sm text-slate-700">{notice}</p>
        </div>
      )}
      {isMember && user?.teamContext && (
        <div className="rounded-xl border border-amber-500/40 bg-amber-50 px-4 py-3">
          <p className="text-sm text-slate-700">You're on {user.teamContext.parentEmail}'s team. These are your whole team's numbers, not just yours.</p>
        </div>
      )}
      {invites.map((inv) => (
        <div key={inv.id} className="rounded-xl border border-amber-500/40 bg-amber-50 px-4 py-3">
          <p className="text-sm font-semibold text-slate-900">{inv.inviterEmail ?? 'Someone'} invited you to join their team</p>
          {user?.status === 'approved' && <p className="mt-1 text-sm text-slate-700">Joining means your own tracking links stop earning — your team's links earn for the team instead.</p>}
          <div className="mt-2 flex gap-2">
            <button className={btnCls} onClick={() => respondInvite(inv, true)}>Accept</button>
            <button className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700" onClick={() => respondInvite(inv, false)}>Decline</button>
          </div>
        </div>
      ))}
      {inviteError && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{inviteError}</p>}
      <div className="rounded-xl border border-amber-500/40 bg-amber-50 px-4 py-3">
        <p className="text-sm font-semibold text-slate-900">Your next step</p>
        {activityLoading ? (
          <p className="mt-0.5 text-sm text-slate-700">Loading your numbers…</p>
        ) : (
          <>
            <p className="mt-0.5 text-sm text-slate-700">{nextStep.text}</p>
            <Link to={nextStep.to} className="mt-2 inline-block text-sm font-semibold text-amber-700">{nextStep.link} →</Link>
          </>
        )}
        <Link to="/app/affiliate/guide" className="ml-4 mt-2 inline-block text-sm font-semibold text-amber-700">Getting-started guide →</Link>
      </div>
      {/* New-System Phase 5 (5.1): the onboarding track — the banner's
          single next step as one step of six, each read from live state. */}
      <OnboardingTrack user={user} isMember={isMember} linkDelivery={linkDelivery} linkLoading={linkLoading} loading={activityLoading} humanClicks={humanClicks.length} realResults={realResults.length} profileComplete={profileComplete} approvedOffers={approvedOffers} balance={balance} hasPayoutMethod={hasPayoutMethod} />
      <p className="text-sm text-slate-600">New here? <Link to="/blog/publisher-guide-what-you-get-how-it-works" className="font-semibold text-amber-700">Read the publisher guide: what you get, how it works, and how you are paid →</Link></p>
      {/* New-System Phase 3 (3.1–3.3): your links, with a visible status
          that reflects the real delivery row — "ready" only when the
          approval trigger recorded the link, "preparing" while it has
          not been recorded yet, and an honest setting-up message when
          the delivery failed. The first link shown is the smartlink;
          per-offer links stay on the Tracking links page. Team members
          use their head's links, so they see no card here — their
          next step above already points them at the tracking links. */}
      {!isMember && (user?.status === 'pending' || user?.status === 'approved') && (
        <Card title="Your links">
          {user?.status === 'pending' ? (
            <p className="text-sm text-slate-600">Your links will be ready within 15 minutes of your approval — your first link is ready to share as soon as you&apos;re approved, with nothing to set up.</p>
          ) : linkLoading ? (
            <p className="text-sm text-slate-600">Checking your links…</p>
          ) : linkDelivery?.status === 'ready' && linkDelivery.linkUrl ? (
            <>
              <p className="text-sm font-semibold text-slate-900">Your links are ready</p>
              <p className="mt-1 text-sm text-slate-600">{SMARTLINK_LINE}</p>
              <p className="mt-3 break-all rounded-lg bg-slate-50 px-3 py-2 font-mono text-sm text-slate-900">{linkDelivery.linkUrl}</p>
              <CopyButton text={linkDelivery.linkUrl} label="Copy your first link" className="mt-3" />
              <p className="mt-3 text-sm"><Link to="/app/affiliate/tracking-links" className="font-semibold text-amber-700">More links — one for each offer →</Link></p>
            </>
          ) : linkDelivery?.status === 'failed' ? (
            <>
              <p className="text-sm font-semibold text-slate-900">We&apos;re still setting up your links — check back in an hour.</p>
              <p className="mt-1 text-sm text-slate-600">If it still isn&apos;t ready after that, <Link to="/app/affiliate/tickets" className="font-semibold text-amber-700">message the team</Link> and we will sort it out.</p>
            </>
          ) : (
            <p className="text-sm text-slate-600">Preparing your links — usually under 15 minutes.</p>
          )}
        </Card>
      )}
      {/* Running-Plan Phase 2 (2.4): announcements — dated, real offers
          and payouts only. */}
      <AnnouncementsFeed />
      {/* New-System Phase 1 (1.1 + 1.5): real support presence — the
          admin-controlled flag, read live. Never a fake green dot, no
          hours claim (none exist on record), no response-time promise. */}
      <Card title="Support">
        <SupportPresence />
        <p className="mt-2 text-sm text-slate-600">Stuck on activation? <Link to="/app/affiliate/tickets" className="font-semibold text-amber-700">Open a support ticket</Link> — tell us the step and we will help you finish it.</p>
      </Card>
      {/* Telegram bot (migration 044) — on the dashboard home too, not
          only on Profile: linked status, one-time code, /start flow.
          Team members get nothing — the component returns null for them.
          The @teefop card below is the human support admin, not the bot. */}
      <AffiliateTelegramLink />
      {/* Support admin on Telegram — visible on the dashboard home, not
          only under the Tickets form. Human support, not the bot. */}
      <Card title="Message the team on Telegram">
        <p className="text-sm text-slate-600">
          <Icon name="telegram" className="mr-2 inline h-4 w-4 align-text-bottom" />
          Need a faster reply? Message the support admin on Telegram:{' '}
          <a href="https://t.me/teefop" target="_blank" rel="noreferrer" className="font-semibold text-amber-600 underline">@teefop</a>
        </p>
      </Card>
      {/* Design-gap fix #1 (29 Nov 2026): KPI tiles with weight — bigger
          numbers, color-coded, Revenue loudest. All four numbers are real:
          Revenue is approved commission from the ledger, Clicks counts
          real browser visits only, Results counts waiting or approved
          conversions, Balance is the affiliate's own approved balance.
          A zero renders plain — the weight only appears above zero. */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiTile label="Revenue" value={activityLoading ? '…' : `$${stats.revenue.toFixed(2)}`} icon="wallet" loudest
          accent={{ bar: 'bg-emerald-500', text: 'text-emerald-700', chip: 'bg-emerald-500/10 text-emerald-700' }}
          sub={activityLoading ? 'Loading your numbers…' : humanClicks.length === 0 ? 'No real clicks yet — share your tracking link to start earning.' : `About $${(stats.revenue / humanClicks.length).toFixed(2)} earned per real click · ${humanClicks.length} real clicks, ${realResults.length} results`} />
        <KpiTile label="Clicks" value={activityLoading ? '…' : String(humanClicks.length)} icon="chart"
          accent={{ bar: 'bg-sky-500', text: 'text-sky-700', chip: 'bg-sky-500/10 text-sky-700' }}
          sub={activityLoading ? 'Loading your numbers…' : isMember ? 'Real visits to your team links' : 'Real visits to your links — automated clicks are not counted'} />
        <KpiTile label="Results" value={activityLoading ? '…' : String(realResults.length)} icon="check"
          accent={{ bar: 'bg-indigo-500', text: 'text-indigo-700', chip: 'bg-indigo-500/10 text-indigo-700' }}
          sub={activityLoading ? 'Loading your numbers…' : 'Clicks that turned into a sale, sign-up or install'} />
        <KpiTile label="Balance" value={activityLoading ? '…' : `$${balance.toFixed(2)}`} icon="banknote"
          accent={{ bar: 'bg-amber-500', text: 'text-amber-700', chip: 'bg-amber-500/10 text-amber-700' }}
          sub={activityLoading ? 'Loading your numbers…' : isMember ? 'Your own approved balance — new team results are paid to your team head' : 'Your approved balance — withdraw from Payouts at $50'} />
      </div>
      <Card title="Your balance">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-slate-600">
            Approved balance <span className="ml-1 text-base font-bold text-slate-900">${balance.toFixed(2)}</span>
            {isMember
              ? <span className="ml-2">Your own balance from before you joined the team — new team results are paid to your team head.</span>
              : <span className="ml-2">Withdraw it from the Payouts page — USDT or bank transfer.</span>}
          </p>
          {!isMember && <Link to="/app/affiliate/payouts" className={btnCls}>Withdraw</Link>}
        </div>
        <p className="mt-2 text-sm text-slate-600">
          {convsLoading
            ? 'Loading your balance…'
            : balance === 0
            ? 'This counts the commission from your approved results only. It is $0 because no result has been approved yet. Make a tracking link, share it, and your approved results will add up here — once it reaches $50 you can request a payout, paid weekly (Net-30). VPN and software offers can take up to a month after they become payable.'
            : 'This counts the commission from your approved results only. You can request a payout once it reaches $50; payouts go out weekly (Net-30), by USDT or bank transfer. VPN and software offers can take up to a month after they become payable.'}
        </p>
        {!convsLoading && balance === 0 && (
          <Link to="/app/affiliate/tracking-links" className="mt-2 inline-block text-sm font-semibold text-amber-700">Make a tracking link →</Link>
        )}
      </Card>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card title="Clicks — last 7 days">{activityLoading ? <p className="text-sm text-slate-500">Loading your charts…</p> : <BarChart data={last7DaysSeries(chartClicks)} />}</Card>
        <Card title="Results — last 7 days">{activityLoading ? <p className="text-sm text-slate-500">Loading your charts…</p> : <LineChart data={last7DaysSeries(chartConvs)} />}</Card>
      </div>
      <Card title="Active offers">
        {offersError ? <LoadErrorNotice error={offersError} onRetry={() => setOffersAttempt((n) => n + 1)} />
        : offersLoading ? <p className="py-2 text-sm text-slate-500">Loading offers…</p>
        : offers.filter((o) => o.status === 'active').length === 0 ? <Empty text="No open offers right now — check back soon." /> : (
          <div className="space-y-2">
            {offers.filter((o) => o.status === 'active').map((o) => (
              <div key={o.id} className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-100 px-3 py-3">
                <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br ${offerCategory(o).gradient} text-white`}>
                  <Icon name={offerCategory(o).icon} className="h-5 w-5" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-slate-900">{o.name}</p>
                  <p className="text-xs text-slate-500">{offerCategory(o).label} · {countriesText(o)}</p>
                </div>
                <span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-bold text-amber-800">{offerPayoutBadge(o)}</span>
                <div className="flex shrink-0 items-center gap-3">
                  <Link to={`/app/affiliate/tracking-links?offer=${o.id}`} className="rounded-lg bg-gradient-to-r from-amber-600 via-amber-500 to-amber-400 px-3 py-1.5 text-xs font-semibold text-[#0B1220]">Get link</Link>
                  <Link to={`/app/affiliate/offers/${o.id}`} className="text-sm font-semibold text-amber-700">View →</Link>
                </div>
              </div>
            ))}
            <p className="pt-1 text-center text-sm"><Link to="/app/affiliate/offers" className="font-semibold text-amber-700">Browse all offers →</Link></p>
          </div>
        )}
      </Card>
    </div>
  )
}

export function AffiliateGuide() {
  const { user } = useAuth()
  const isMember = !!user?.teamContext
  // A team member's real job is only three steps — pick an offer, make
  // a link with the team head's code, share it. Steps 1–3 (confirm
  // email, profile, payout method) and 7 (get paid) belong to the team
  // head, so members never see them — a member following a dead link
  // to a page they cannot open is the defect this fixes.
  const steps: { title: string; text: string; to: string; link: string; member?: boolean; memberText?: string }[] = [
    {
      title: 'Confirm your email',
      text: 'We emailed you a confirmation link when you signed up. Click it — you cannot log in until your email is confirmed. After that, a person reviews your application. We will email you the decision.',
      to: '/pending',
      link: 'Check approval status',
    },
    {
      title: 'Complete your profile',
      text: 'Tell us who you are and where your traffic comes from — a website, a social account, a channel, or anywhere else you share links. You do not need a website to join.',
      to: '/onboarding',
      link: 'Complete onboarding',
    },
    {
      title: 'Add a payout method',
      text: 'Pick how you want to be paid on the Payouts page — a USDT wallet on the TRON network (TRC20), or a bank transfer. For USDT, paste your wallet address and make sure it is a TRC20 address — an address from another network will not work. For bank transfer, fill in your bank details; we pay those by hand after checking them.',
      to: '/app/affiliate/payouts',
      link: 'Add a payout method',
    },
    {
      title: 'Pick an offer',
      text: 'Browse the Offers page. Each offer shows what it pays, which countries it accepts, and what the visitor has to do — buy, sign up, or install. Start with one offer your audience already wants.',
      to: '/app/affiliate/offers',
      link: 'Browse offers',
      member: true,
    },
    {
      title: 'Make your first tracking link',
      text: 'Open the Tracking links page, pick your offer, and copy the link it makes. That link is yours — anyone who clicks it is counted as yours, and if they buy or sign up, you earn the commission. The tags are optional labels so you can tell clicks apart.',
      memberText: 'Open the Tracking links page, pick your offer, and copy the link it makes. That link uses your team head\'s code — clicks and results count for the team. The tags are optional labels so you can tell clicks apart.',
      to: '/app/affiliate/tracking-links',
      link: 'Make a tracking link',
      member: true,
    },
    {
      title: 'Share the link',
      text: 'Share it where your audience already is — a post, a video description, a message, a website. Clicks and results show up in Reports, so you can see what is working.',
      to: '/app/affiliate/reports',
      link: 'See your reports',
      member: true,
    },
    {
      title: 'Get paid',
      text: 'When your approved balance reaches $50, request a payout on the Payouts page — in USDT (TRC20) or by bank transfer. Payouts go out weekly. VPN and software offers can take up to a month after they become payable. Approved money becomes payable 30 days after the end of the month it was approved in — that is what Net-30 means. Until 25 February 2027, the 100% payout promo applies to standard offers; some categories carry their own published rates, shown on each offer.',
      to: '/app/affiliate/payouts',
      link: 'Request a payout',
    },
  ]
  const shownSteps = isMember ? steps.filter((s) => s.member) : steps
  return (
    <div className="space-y-4">
      <Card title="Getting started">
        <p className="text-sm text-slate-600">{isMember ? 'Three steps from your team link to your first result. Each step links to the page that does it.' : 'Seven steps from a new account to your first payout. Each step links to the page that does it — nothing here is a demo, and every number is the real term.'}</p>
        {isMember && (
          <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">You are on a team — your team head handles approval and payouts. Your steps are below: pick an offer, make a link with the team's code, and share it.</p>
        )}
      </Card>
      <Card title="How we work">
        <p className="text-sm leading-relaxed text-slate-600">
          Register → confirm your email → your application is reviewed by hand → make a tracking link → share it →
          results are recorded → approved money becomes payable Net-30, and payouts go out weekly. That is the whole path — no step is skipped and no step is automatic.
        </p>
        <Link to="/how-it-works" className="mt-3 inline-block text-sm font-semibold text-amber-700">Read how it works, step by step →</Link>
      </Card>
      {shownSteps.map((s, i) => {
        // Honest progress only: the one step with tracked real state
        // is email confirmation. Every other step shows as a plain
        // numbered step — never marked done without evidence.
        const isDone = !isMember && i === 0 && !!user?.emailConfirmed
        return (
          <Card key={s.title}>
            <div className="flex gap-4">
              <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-base font-bold ${isDone ? 'bg-green-600 text-white' : 'bg-gradient-to-br from-amber-600 via-amber-500 to-amber-400 text-[#0B1220]'}`}>{isDone ? '✓' : i + 1}</span>
              <div className="min-w-0 flex-1">
                <div className="flex items-baseline gap-2">
                  <h3 className="text-base font-bold text-slate-900">{s.title}</h3>
                  {isDone ? <span className="text-sm font-semibold text-green-700">Done</span> : null}
                </div>
                <p className="mt-1 text-sm leading-relaxed text-slate-600">{isMember && s.memberText ? s.memberText : s.text}</p>
                <Link to={s.to} className={`${btnCls} mt-3 inline-block`}>{s.link} →</Link>
              </div>
            </div>
          </Card>
        )
      })}
      <Card title="New to affiliate marketing?">
        <p className="text-sm leading-relaxed text-slate-600">The newcomer pack explains your first week in plain words — what you do, and what the team does for you while you do it.</p>
        <Link to="/app/affiliate/newcomer" className={`${btnCls} mt-3 inline-block`}>Read the newcomer pack →</Link>
      </Card>
      <Card title="Stuck on a step?">
        <p className="text-sm leading-relaxed text-slate-600">Check the FAQ first — most money and account questions are answered there. Otherwise open a ticket and a person will answer — describe what you tried and what you saw.</p>
        <div className="mt-3 flex flex-wrap gap-3">
          <Link to="/app/affiliate/faq" className="inline-block rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700">Read the FAQ →</Link>
          <Link to="/app/affiliate/tickets" className="inline-block rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700">Open a ticket →</Link>
        </div>
      </Card>
    </div>
  )
}

/** Running-Plan Phase 2 (2.1) — who may run live traffic. An
 *  approved standalone affiliate, or a team member (whose links
 *  carry the team head's approved code). A pending standalone
 *  account may browse offers and stats, but must not create a live
 *  tracking link — the Worker enforces the same rule at click time
 *  (migration 022: a pending code's click is a 403, never recorded). */
function canRunLive(user: { status?: string; teamContext?: unknown } | null): boolean {
  if (!user) return false
  return !!user.teamContext || user.status === 'approved'
}

/** Design-gap #6 — offer state that reads at a glance: live and on
 *  request each get a distinct colour AND label,
 *  never the same badge in different words.
 *  - Live ("Open", green): no approval needed, link works now.
 *  - On request (amber): approval needed, no application yet.
 *  - Requested (sky): application sent, waiting for review.
 *  - Approved (emerald outline): application approved, link works. */
export function OfferStatusBadge({ offer, application }: { offer: Offer; application?: OfferApplication | null }) {
  if (offer.requestOnly && offer.status !== 'active') {
    if (application?.status === 'approved') {
      return <span className="shrink-0 rounded-full border border-emerald-600 bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-800">Approved — waiting to go live</span>
    }
    if (application?.status === 'pending') {
      return <span className="shrink-0 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800">Requested — waiting for review</span>
    }
    return <span className="shrink-0 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800">Request access</span>
  }
  if (application?.status === 'approved') {
    return <span className="shrink-0 rounded-full border border-emerald-600 bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-800">Approved — you can run it</span>
  }
  if (application?.status === 'pending') {
    return <span className="shrink-0 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800">Requested — waiting for review</span>
  }
  if (offer.approvalRequired) {
    return <span className="shrink-0 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-800">On request</span>
  }
  return <span className="shrink-0 rounded-full bg-green-50 px-2 py-0.5 text-xs font-semibold text-green-700">Open</span>
}

/** Running-Plan Phase 2 (2.4) — announcements feed. Published posts
 *  only, newest first, dated. Posts name real offers, payouts and
 *  dates only — nothing here is invented. */
export function AnnouncementsFeed() {
  const { data: posts, loading } = useLoad(getAnnouncements, [] as Announcement[])
  if (loading) return null
  if (posts.length === 0) return null
  return (
    <Card title="News from AffiLayer">
      <ul className="space-y-3">
        {posts.map((p) => (
          <li key={p.id} className="rounded-xl border border-slate-100 px-3 py-3">
            <p className="text-sm font-semibold text-slate-900">{p.title}</p>
            <p className="mt-0.5 text-xs text-slate-500">{p.createdAt.slice(0, 10)}</p>
            <p className="mt-1 text-sm leading-relaxed text-slate-600">{p.body}</p>
          </li>
        ))}
      </ul>
    </Card>
  )
}

/** Running-Plan Phase 2 (2.5) — newcomer pack. Copy only: welcome
 *  steps + what the manager does in week one. No bonus, no lower
 *  payout threshold — those cost real money and stay out. Every
 *  claim here is the real process as the Getting-started guide
 *  already states it. */
export function AffiliateNewcomerPack() {
  const { user } = useAuth()
  const isMember = !!user?.teamContext
  const steps = [
    { title: 'Confirm your email', text: 'Click the confirmation link we emailed you when you signed up. You cannot log in until your email is confirmed.' },
    { title: 'Complete your profile', text: 'Tell us who you are and where your traffic comes from — a website, a social account, a channel, or anywhere else you share links. You do not need a website to join.' },
    { title: 'Add a payout method', text: 'A USDT wallet on the TRON network (TRC20), or your bank details. You can add this now or later — but nothing can be paid out until one is saved.' },
    { title: 'Pick one offer', text: 'Browse the Offers page and start with one offer your audience already wants. Each offer shows what it pays, which countries it accepts, and what the visitor has to do.' },
    { title: 'Make your first tracking link', text: 'Open Tracking links, pick your offer, and copy the link it makes. That link is yours — anyone who clicks it is counted as yours.' },
    { title: 'Share it where your audience already is', text: 'A post, a video description, a message, a website. Clicks and results show up in Reports, so you can see what is working.' },
  ]
  const managerDoes = [
    { title: 'Reviews your application by hand', text: 'A person reads every application — nothing is approved automatically.' },
    { title: 'Answers your questions', text: 'Open a ticket any time and a person replies — describe what you tried and what you saw. The FAQ answers the money questions first.' },
    { title: 'Checks your first results', text: 'Every result is reviewed before it pays — approved results earn, the rest pay nothing. If a result is turned down, it shows in your Earnings with its status.' },
  ]
  return (
    <div className="space-y-4">
      <Card title="Welcome to AffiLayer — your first week">
        <p className="text-sm leading-relaxed text-slate-600">
          AffiLayer is a network that connects you with offers to promote — VPNs, security tools, payment services and more.
          You share a tracking link, people click it, and when they buy or sign up you earn a commission. Payouts are $50 minimum,
          in USDT (TRC20) or by bank transfer, paid weekly (Net-30). VPN and software offers can take up to a month after they become payable. This pack is your first week, in order.
        </p>
        {isMember && <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">You are on a team — your team head handles approval and payouts. Your steps are the same, but your links use the team's code and earnings go to the team.</p>}
      </Card>
      <Card title="Your steps">
        <ol className="space-y-3">
          {steps.map((s, i) => (
            <li key={s.title} className="flex gap-3">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-amber-600 via-amber-500 to-amber-400 text-sm font-bold text-[#0B1220]">{i + 1}</span>
              <div>
                <p className="text-sm font-semibold text-slate-900">{s.title}</p>
                <p className="mt-0.5 text-sm leading-relaxed text-slate-600">{s.text}</p>
              </div>
            </li>
          ))}
        </ol>
        <Link to="/app/affiliate/guide" className={`${btnCls} mt-4 inline-block`}>Open the full getting-started guide →</Link>
      </Card>
      <Card title="What your manager does in week one">
        <ul className="space-y-3">
          {managerDoes.map((m) => (
            <li key={m.title} className="flex gap-3">
              <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-700"><Icon name="check" className="h-4 w-4" /></span>
              <div>
                <p className="text-sm font-semibold text-slate-900">{m.title}</p>
                <p className="mt-0.5 text-sm leading-relaxed text-slate-600">{m.text}</p>
              </div>
            </li>
          ))}
        </ul>
      </Card>
      <Card title="When do I get paid?">
        <p className="text-sm leading-relaxed text-slate-600">
          When your approved balance reaches $50, request a payout on the Payouts page. Payouts go out weekly. VPN and software offers can take up to a month after they become payable. Approved money becomes payable 30 days
          after the end of the month it was approved in — that is Net-30. Until 25 February 2027 you earn the full rate on standard offers; some categories carry their own published rates, shown on each offer.
        </p>
        <div className="mt-3 flex flex-wrap gap-3">
          <Link to="/app/affiliate/offers" className={`${btnCls} inline-block`}>Browse offers →</Link>
          <Link to="/app/affiliate/faq" className="inline-block rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700">Read the FAQ →</Link>
        </div>
      </Card>
    </div>
  )
}

/** The Dating Smartlink: one link, 1,000+ dating offers inside. The line
 *  is shown verbatim on the smartlink card and at the top of its detail
 *  page — it is the whole point of the product, so it cannot be buried
 *  in the description. No provider name, no backend mechanics. */
const SMARTLINK_OFFER_NAME = 'Dating Smartlink'
const SMARTLINK_LINE = 'One link with 1,000+ dating offers inside — each visitor sees the best match for their country and device.'
const isSmartlink = (o: Offer) => o.name === SMARTLINK_OFFER_NAME

/** The Gambling Smartlink: one link rotating the South Asia casino and
 *  sports betting brands (migration 033). Same shape as the dating line
 *  above — no provider name, no backend mechanics. The live card below
 *  renders only when at least one Gambling offer is active; all rows
 *  are paused at build time, so nothing shows yet. */
const GAMBLING_SMARTLINK_CODE = 'gambling'
const GAMBLING_SMARTLINK_LINE = 'One link that rotates South Asia casino and sports betting — each visitor sees the best match for their country and device.'
const isGamblingOffer = (o: Offer) => o.vertical === 'Gambling'

function countriesText(o: Offer): string {
  return !o.countries || o.countries.length === 0 || o.countries.includes('ALL') ? 'All countries' : o.countries.join(', ')
}

/** Per-offer targeting, from the offer row only (Phase 1.4): countries,
 *  devices, payout model and the action that earns. There is no OS
 *  column on offers, so no OS is shown — devices is what the row
 *  holds. Conversion rate IS shown on the card, from the migration
 *  043 RPC (approved results ÷ human clicks, real numbers only, "—"
 *  when an offer has no real visits yet). eCPM is never shown:
 *  AffiLayer tracks no impressions, so no honest eCPM exists. */
function offerTargeting(o: Offer): string {
  const devices = !o.devices || o.devices.length === 0 ? 'All devices' : o.devices.join(', ')
  const action = resultNoun(o.conversionType) === 'result' ? 'a completed action' : `a ${resultNoun(o.conversionType)}`
  return `${devices} · ${o.payoutModel} · Pays per ${action}`
}

/** Offer categories — the dashboard splits live offers one category at
 *  a time (Sojib, 29 Nov 2026). Raw DB verticals fold into a clean
 *  display category with its own icon + gradient tile, Mobidea-card
 *  style: no photos, gradient tile per category. The tab bar is built
 *  ONLY from categories that hold at least one live offer — a
 *  category with zero live offers (Finance, E-commerce, Gambling
 *  today) gets no tab and no "coming soon" card; it appears on its
 *  own the day an offer in it goes live. Adult / Dating / Gambling
 *  stay in-app only, never public — this file is the signed-in
 *  dashboard, so they render here like any other category. */
type OfferCategory = { id: string; label: string; icon: IconName; gradient: string }
const OFFER_CATEGORIES: OfferCategory[] = [
  { id: 'vpn-security', label: 'VPN & Security', icon: 'shield', gradient: 'from-[#1e1b4b] to-[#294ffc]' },
  { id: 'crypto', label: 'Crypto', icon: 'wallet', gradient: 'from-[#78350f] to-[#f59e0b]' },
  { id: 'finance', label: 'Finance', icon: 'banknote', gradient: 'from-[#065f46] to-[#10b981]' },
  { id: 'ecommerce', label: 'E-commerce', icon: 'tag', gradient: 'from-[#7c2d12] to-[#ea580c]' },
  { id: 'dating', label: 'Dating', icon: 'link', gradient: 'from-[#9d174d] to-[#ec4899]' },
  { id: 'adult', label: 'Adult', icon: 'lock', gradient: 'from-[#3f3f46] to-[#71717a]' },
  { id: 'gambling', label: 'Gambling', icon: 'dollar', gradient: 'from-[#422006] to-[#ca8a04]' },
  { id: 'entertainment', label: 'Entertainment', icon: 'sparkle', gradient: 'from-[#312e81] to-[#2e8cff]' },
  { id: 'gaming-software', label: 'Gaming & Software', icon: 'grid', gradient: 'from-[#1e3a8a] to-[#3b82f6]' },
  { id: 'mobile-games', label: 'Mobile Games', icon: 'layers', gradient: 'from-[#4c1d95] to-[#8b5cf6]' },
  { id: 'downloads', label: 'Downloads', icon: 'file', gradient: 'from-[#0f766e] to-[#14b8a6]' },
  { id: 'videos', label: 'Videos', icon: 'play', gradient: 'from-[#7f1d1d] to-[#ef4444]' },
  { id: 'wellness', label: 'Wellness', icon: 'user', gradient: 'from-[#14532d] to-[#22c55e]' },
  { id: 'glamour', label: 'Glamour', icon: 'eye', gradient: 'from-[#831843] to-[#db2777]' },
  { id: 'sweeps', label: 'Sweeps', icon: 'ticket', gradient: 'from-[#713f12] to-[#eab308]' },
  { id: 'education', label: 'Education', icon: 'compass', gradient: 'from-[#0c4a6e] to-[#0284c7]' },
  { id: 'surveys', label: 'Surveys', icon: 'chart', gradient: 'from-[#1c1917] to-[#78716c]' },
  { id: 'pets', label: 'Pets', icon: 'home', gradient: 'from-[#3f6212] to-[#65a30d]' },
  { id: 'telecom', label: 'Telecom', icon: 'send', gradient: 'from-[#155e75] to-[#06b6d4]' },
  { id: 'software', label: 'Software', icon: 'settings', gradient: 'from-[#334155] to-[#64748b]' },
  { id: 'marketing', label: 'Marketing', icon: 'megaphone', gradient: 'from-[#500724] to-[#be185d]' },
  { id: 'equipment', label: 'Equipment', icon: 'grid', gradient: 'from-[#292524] to-[#57534e]' },
]
const CATEGORY_BY_VERTICAL: Record<string, string> = {
  'VPN & Security': 'vpn-security', 'VPN': 'vpn-security', 'Web Security': 'vpn-security',
  'Crypto Payments': 'crypto', 'Crypto': 'crypto',
  'Finance': 'finance',
  'E-commerce': 'ecommerce',
  'Dating': 'dating',
  'Adult': 'adult', 'Adult - AI Companions': 'adult', 'Adult - Cams': 'adult', 'Adult - Dating': 'adult', 'Adult - Paysites': 'adult',
  'Gambling': 'gambling', 'Gambling - Casino': 'gambling', 'Gambling - Poker': 'gambling', 'Gambling - Sports': 'gambling',
  'Entertainment': 'entertainment',
  'Gaming & Software': 'gaming-software',
  'Mobile Content - Games': 'mobile-games',
  'Mobile Content - Downloads': 'downloads',
  'Mobile Content - Videos': 'videos',
  'Mobile Content - Wellness': 'wellness',
  'Mobile Content - Glamour': 'glamour',
  'Mobile Content - Education': 'education',
  'Sweeps': 'sweeps', 'Sweepstakes & Coupons - Electronics': 'sweeps', 'Sweepstakes & Coupons - Others': 'sweeps',
  'Surveys': 'surveys',
  'Pets': 'pets',
  'Telecom': 'telecom',
  'Software': 'software',
  'Marketing': 'marketing', 'Marketing Software': 'marketing',
  'Equipment': 'equipment',
}
const CATEGORY_BY_ID: Record<string, OfferCategory> = Object.fromEntries(OFFER_CATEGORIES.map((c) => [c.id, c]))
const OTHER_CATEGORY: OfferCategory = { id: 'other', label: 'Other', icon: 'tag', gradient: 'from-[#334155] to-[#64748b]' }
function offerCategory(o: Offer): OfferCategory {
  return CATEGORY_BY_ID[CATEGORY_BY_VERTICAL[o.vertical ?? ''] ?? ''] ?? OTHER_CATEGORY
}
/** Sojib's named order first (only the ones with live offers show),
 *  then every other live category by live count, biggest first. */
const CATEGORY_PIN_ORDER = ['vpn-security', 'crypto', 'finance', 'ecommerce', 'dating', 'adult', 'gambling']



/** Promo collections (Running-Plan Phase 2, 2.2 + design-gap #4).
 *  Derived from real data only — no grouping column, no invented
 *  membership. Fresh = the 3 most recently added live offers.
 *  Most popular = the 3 live offers with the most recorded clicks
 *  (migration 036 RPC — network-wide, not per-affiliate). Country
 *  specials = a country with 2+ live offers targeting it
 *  specifically; none exist today (every live offer takes all
 *  countries), so no country card shows. A collection with no real
 *  offers is never rendered. The choice lives in the URL
 *  (?collection=fresh|popular|…) so it can be shared. */
type PromoCollection = { id: string; title: string; blurb: string; icon: IconName; gradient: string; offerIds: string[] }
function promoCollections(offers: Offer[], clickCounts: Map<string, number>): PromoCollection[] {
  const active = offers.filter((o) => o.status === 'active')
  const out: PromoCollection[] = []
  const fresh = [...active].sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? '')).slice(0, 3)
  if (fresh.length > 0) {
    out.push({ id: 'fresh', title: 'Fresh offers', blurb: 'The newest live offers', icon: 'sparkle', gradient: 'from-[#1e1b4b] to-[#294ffc]', offerIds: fresh.map((o) => o.id) })
  }
  const popular = [...active]
    .filter((o) => (clickCounts.get(o.id) ?? 0) > 0)
    .sort((a, b) => (clickCounts.get(b.id) ?? 0) - (clickCounts.get(a.id) ?? 0))
    .slice(0, 3)
  if (popular.length > 0) {
    out.push({ id: 'popular', title: 'Most popular', blurb: 'The most-clicked live offers', icon: 'chart', gradient: 'from-[#312e81] to-[#2e8cff]', offerIds: popular.map((o) => o.id) })
  }
  const byCountry = new Map<string, Offer[]>()
  active.forEach((o) => {
    const specific = (o.countries ?? []).filter((c) => c !== 'ALL')
    if (specific.length === 0 || specific.length > 3) return
    specific.forEach((c) => {
      const list = byCountry.get(c) ?? []
      list.push(o)
      byCountry.set(c, list)
    })
  })
  ;[...byCountry.entries()]
    .filter(([, list]) => list.length >= 2)
    .sort((a, b) => b[1].length - a[1].length)
    .slice(0, 2)
    .forEach(([code, list]) => {
      out.push({ id: `country-${code.toLowerCase()}`, title: `${code} specials`, blurb: `Live offers for ${code}`, icon: 'globe', gradient: 'from-[#0f766e] to-[#2e8cff]', offerIds: list.map((o) => o.id) })
    })
  return out
}

export function AffiliateOffers() {
  const { user } = useAuth()
  const { data: offers, loading, error: offersError, reload: reloadOffers } = useLoad(loadOffers, [] as Offer[])
  const { data: applications } = useLoad(getMyOfferApplications, [] as OfferApplication[])
  const { data: clickCounts } = useLoad(getOfferClickCounts, new Map<string, number>())
  const { data: humanStats } = useLoad(getOfferHumanStats, new Map<string, OfferHumanStats>())
  const [searchParams, setSearchParams] = useSearchParams()
  const [q, setQ] = useState('')
  const [category, setCategory] = useState('')
  // Link address for the Dating Smartlink only (lets.getme.cam vs the
  // standard address); every other offer uses the standard address.
  const [linkDomain, setLinkDomain] = useState(TRACKING_URL)
  // Design-gap #3 — Cards / List toggle, remembered in this browser.
  const [view, setView] = useState<'cards' | 'list'>(() => {
    try { return localStorage.getItem('affilayer-offers-view') === 'list' ? 'list' : 'cards' } catch { return 'cards' }
  })
  const setOffersView = (v: 'cards' | 'list') => {
    setView(v)
    try { localStorage.setItem('affilayer-offers-view', v) } catch { /* storage unavailable */ }
  }
  const [requesting, setRequesting] = useState('')
  const [requestError, setRequestError] = useState('')
  const [apps, setApps] = useState<OfferApplication[]>([])
  useEffect(() => { setApps(applications) }, [applications])
  const appFor = (offerId: string) => apps.find((a) => a.offerId === offerId) ?? null
  // Phase 2.3 — request path: applies to the offer, which lands as a
  // pending application row for the advertiser to decide. Never an
  // approval — applyToOffer records 'pending' for approval-required
  // offers and the admin decides.
  const requestAccess = async (offer: Offer) => {
    setRequesting(offer.id)
    setRequestError('')
    const r = await applyToOffer(offer)
    setRequesting('')
    if (r.error) { setRequestError(r.error); return }
    trackEvent('offer_applied', { offer_id: offer.id, offer_name: offer.name })
    setApps(await getMyOfferApplications())
  }
  const live = canRunLive(user)
  const collections = promoCollections(offers, clickCounts)
  const activeCollection = collections.find((c) => c.id === searchParams.get('collection'))
  /** Offers page sections (Sojib, 2 Dec 2026): four blocks on one
   *  page — Smartlink, Gambling, Adult, Other. Every live offer sits
   *  in exactly one section: the Dating Smartlink row belongs to
   *  Smartlink only, Gambling and Adult by category, and everything
   *  else in Other, where the category chips still filter. Search
   *  and the collection filter apply across all sections; a section
   *  with nothing matching hides. Adult and Gambling stay in-app
   *  only — this is the signed-in dashboard. */
  const matchesSearch = (o: Offer) => !q || o.name.toLowerCase().includes(q.toLowerCase())
  const sectionBase = offers.filter((o) => (o.status === 'active' || (o.requestOnly && o.status === 'paused')) && matchesSearch(o) && (!activeCollection || activeCollection.offerIds.includes(o.id)))
  const smartlinkOffers = sectionBase.filter(isSmartlink)
  const gamblingOffers = sectionBase.filter((o) => !isSmartlink(o) && offerCategory(o).id === 'gambling')
  const adultOffers = sectionBase.filter((o) => !isSmartlink(o) && offerCategory(o).id === 'adult')
  const otherOffersAll = sectionBase.filter((o) => !isSmartlink(o) && offerCategory(o).id !== 'gambling' && offerCategory(o).id !== 'adult')
  const otherOffers = otherOffersAll.filter((o) => !category || offerCategory(o).id === category)
  /** Category chips inside the Other section, from live Other offers
   *  only: each chip is a category with at least one live offer,
   *  with its live count. Counts are computed before the search
   *  filter, so searching never moves the numbers. */
  const liveOtherOffers = offers.filter((o) => o.status === 'active' && !isSmartlink(o) && offerCategory(o).id !== 'gambling' && offerCategory(o).id !== 'adult')
  const categories = useMemo(() => {
    const counts = new Map<string, number>()
    liveOtherOffers.forEach((o) => {
      const id = offerCategory(o).id
      counts.set(id, (counts.get(id) ?? 0) + 1)
    })
    const list = [...counts.entries()].map(([id, count]) => ({ ...(CATEGORY_BY_ID[id] ?? OTHER_CATEGORY), count }))
    const pinned = CATEGORY_PIN_ORDER.flatMap((id) => {
      const c = list.find((x) => x.id === id)
      return c ? [c] : []
    })
    const rest = list.filter((c) => !CATEGORY_PIN_ORDER.includes(c.id)).sort((a, b) => b.count - a.count || a.label.localeCompare(b.label))
    return [...pinned, ...rest]
  }, [offers])
  // Gambling Smartlink: renders only once a Gambling offer is active.
  // Team members share their head's code (same pattern as the promo kit).
  const gamblingActive = offers.filter((o) => o.status === 'active' && isGamblingOffer(o))
  const gamblingCode = user?.teamContext?.parentCode ?? user?.affiliateCode ?? ''
  /** Phase 2.1 + 2.3 — one action per offer state. The request path
   *  is open to every account (the advertiser decides); a live
   *  tracking link is not — a pending account sees the activation
   *  step instead of a link button. */
  const offerActions = (o: Offer) => {
    const app = appFor(o.id)
    // A pending application shows its status once, in the Status column
    // / card badge — the action cell stays empty instead of repeating it.
    if (app?.status === 'pending') {
      return null
    }
    // Request-only (paused): request is the only action — never a link.
    if (o.requestOnly && o.status !== 'active') {
      if (app?.status === 'approved') return <span className="text-sm font-semibold text-slate-600">Waiting to go live</span>
      if (app?.status === 'rejected') return <span className="text-sm font-semibold text-slate-600">Not approved for this offer</span>
      return (
        <button type="button" className={btnCls} disabled={requesting === o.id} onClick={() => requestAccess(o)}>
          {requesting === o.id ? 'Requesting…' : 'Request access'}
        </button>
      )
    }
    // A rejected application is not a pass (audit H3): no link for it.
    if (o.approvalRequired && app?.status === 'rejected') {
      return <span className="text-sm font-semibold text-slate-600">Not approved for this offer</span>
    }
    if (o.approvalRequired && !app) {
      return (
        <button type="button" className={btnCls} disabled={requesting === o.id} onClick={() => requestAccess(o)}>
          {requesting === o.id ? 'Requesting…' : 'Request access'}
        </button>
      )
    }
    if (!live) {
      return <Link to="/pending" className="text-sm font-semibold text-amber-700">Complete activation to make a live link →</Link>
    }
    // Mobidea-style card: one-tap copy of the same tracking link the
    // Tracking links page builds (tags are optional there). No code
    // yet → keep the link to the Tracking links page instead.
    const code = user?.teamContext?.parentCode ?? user?.affiliateCode ?? ''
    if (!code) {
      return <Link to={`/app/affiliate/tracking-links?offer=${o.id}`} className={btnCls}>Get tracking link</Link>
    }
    if (o.id === DATING_SMARTLINK_OFFER_ID) {
      return (
        <span className="flex flex-col items-start gap-1.5">
          <LinkDomainChoice value={linkDomain} onChange={setLinkDomain} />
          <CopyButton text={trackingLink(code, o.id, {}, linkDomain)} label="Copy link" />
        </span>
      )
    }
    return <CopyButton text={trackingLink(code, o.id)} label="Copy link" />
  }
  /** Conversion rate from the migration 043 RPC: approved results ÷
   *  human clicks, real numbers only. "—" when the offer has no real
   *  visits yet. Never a provider number, never invented. */
  const conversionRateText = (o: Offer) => {
    const s = humanStats.get(o.id)
    if (!s || s.humanClicks <= 0) return '—'
    return `${((s.approvedConversions / s.humanClicks) * 100).toFixed(1)}%`
  }
  /** Design-gap #3 — GEO as code chips, devices as labelled chips.
   *  Each GEO chip carries its country flag (free emoji from the ISO
   *  code via countryFlag, no asset) so the GEO reads at a glance.
   *  There is no OS column on offers, so no OS is shown or invented. */
  const geoChips = (o: Offer) => {
    const codes = (o.countries ?? []).filter((c) => c !== 'ALL')
    if (codes.length === 0) return <span className="text-xs text-slate-500">All countries</span>
    return (
      <span className="flex flex-wrap gap-1">
        {codes.slice(0, 4).map((c) => <span key={c} className="rounded bg-slate-100 px-1.5 py-0.5 text-xs font-semibold text-slate-700">{countryFlag(c) ? `${countryFlag(c)} ` : ''}{c}</span>)}
        {codes.length > 4 && <span className="text-xs text-slate-500">+{codes.length - 4}</span>}
      </span>
    )
  }
  const deviceChips = (o: Offer) => {
    const devices = o.devices ?? []
    if (devices.length === 0) return <span className="text-xs text-slate-500">All devices</span>
    return (
      <span className="flex flex-wrap gap-1">
        {devices.map((d) => <span key={d} className="rounded bg-slate-100 px-1.5 py-0.5 text-xs font-semibold capitalize text-slate-700">{d}</span>)}
      </span>
    )
  }
  /** One section's offers, in the chosen view. Same card and list
   *  row as before the section split — only the grouping changed. */
  const renderOffers = (list: Offer[]) => view === 'list' ? (
    <div className="overflow-x-auto"><table className="w-full min-w-[720px] text-sm">
      <thead><tr className="text-left text-slate-500"><th className="py-2">Offer</th><th>Payout</th><th>GEO</th><th>Devices</th><th>Status</th><th /></tr></thead>
      <tbody>{list.map((o) => (
        <tr key={o.id} className="border-t border-slate-100 align-top">
          <td className="py-2 pr-2">
            <Link to={`/app/affiliate/offers/${o.id}`} className="font-semibold text-slate-900 hover:text-amber-700">{o.name}</Link>
            <span className="block text-xs text-slate-500">{offerCategory(o).label} · {offerTargeting(o)}</span>
          </td>
          <td className="py-2 pr-2">
            <span className="font-semibold text-slate-900">{offerHeadline(o)}</span>
            <span className="block text-xs text-slate-500">{offerPayoutPlain(o)}</span>
          </td>
          <td className="py-2 pr-2">{geoChips(o)}</td>
          <td className="py-2 pr-2">{deviceChips(o)}</td>
          <td className="py-2 pr-2"><OfferStatusBadge offer={o} application={appFor(o.id)} /></td>
          <td className="whitespace-nowrap py-2 text-right">{offerActions(o)}</td>
        </tr>
      ))}</tbody>
    </table></div>
  ) : (
    <div className="grid gap-4 sm:grid-cols-2">
      {list.map((o) => (
        <div key={o.id} className="flex flex-col rounded-xl border border-slate-200 bg-white p-4">
          <div className="flex items-start gap-3">
            <span className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br ${offerCategory(o).gradient} text-white`}>
              <Icon name={offerCategory(o).icon} className="h-6 w-6" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-base font-semibold break-words text-slate-900">{o.name}</span>
              <span className="mt-0.5 block text-xs text-slate-500">{offerCategory(o).label} · {countriesText(o)}</span>
            </span>
          </div>
          <div className="mt-2"><OfferStatusBadge offer={o} application={appFor(o.id)} /></div>
          <dl className="mt-3 space-y-1.5 text-sm">
            <div className="flex items-baseline justify-between gap-2 border-b border-slate-100 pb-1.5">
              <dt className="shrink-0 text-slate-500">Payout</dt>
              <dd className="text-right font-semibold text-slate-900">{offerPayoutPlain(o)}</dd>
            </div>
            <div className="flex items-baseline justify-between gap-2 border-b border-slate-100 pb-1.5">
              <dt className="shrink-0 text-slate-500">Country</dt>
              <dd className="text-right">{geoChips(o)}</dd>
            </div>
            <div className="flex items-baseline justify-between gap-2 border-b border-slate-100 pb-1.5">
              <dt className="shrink-0 text-slate-500">Price model</dt>
              <dd className="font-semibold text-slate-900">{o.payoutModel}</dd>
            </div>
            <div className="flex items-baseline justify-between gap-2 border-b border-slate-100 pb-1.5">
              <dt className="shrink-0 text-slate-500">Type</dt>
              <dd className="text-right text-slate-700">{offerCategory(o).label}</dd>
            </div>
            <div className="flex items-baseline justify-between gap-2 border-b border-slate-100 pb-1.5">
              <dt className="shrink-0 text-slate-500">Daily cap</dt>
              <dd className="font-semibold text-slate-900">{o.capDaily != null ? `${o.capDaily} / day` : '—'}</dd>
            </div>
            <div className="flex items-baseline justify-between gap-2">
              <dt className="shrink-0 text-slate-500">Conversion rate</dt>
              <dd className="font-semibold text-slate-900" title="Approved results ÷ real visits on AffiLayer">{conversionRateText(o)}</dd>
            </div>
          </dl>
          {isSmartlink(o) && (
            <p className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">{SMARTLINK_LINE}</p>
          )}
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <Link to={`/app/affiliate/offers/${o.id}`} className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700">View</Link>
            {offerActions(o)}
          </div>
        </div>
      ))}
    </div>
  )
  // The Gambling Smartlink card sits in the Smartlink section. It
  // follows the search like any offer and hides under a collection
  // filter, since it is not itself a collection offer.
  const showGamblingSmartlink = gamblingActive.length > 0 && gamblingCode !== '' && !activeCollection && (!q || 'gambling smartlink'.includes(q.toLowerCase()))
  const smartlinkCount = smartlinkOffers.length + (showGamblingSmartlink ? 1 : 0)
  const anySection = smartlinkCount > 0 || gamblingOffers.length > 0 || adultOffers.length > 0 || otherOffersAll.length > 0
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <input className={`${inputCls} min-w-0 flex-1`} placeholder="Search offers…" aria-label="Search offers" value={q} onChange={(e) => setQ(e.target.value)} />
        <div className="ml-auto flex shrink-0 rounded-lg border border-slate-300 p-0.5" role="group" aria-label="Offers view">
          <button type="button" onClick={() => setOffersView('cards')} aria-pressed={view === 'cards'} className={`rounded-md px-3 py-1.5 text-sm font-semibold ${view === 'cards' ? 'bg-slate-900 text-white' : 'text-slate-700'}`}>Cards</button>
          <button type="button" onClick={() => setOffersView('list')} aria-pressed={view === 'list'} className={`rounded-md px-3 py-1.5 text-sm font-semibold ${view === 'list' ? 'bg-slate-900 text-white' : 'text-slate-700'}`}>List</button>
        </div>
      </div>
      {activeCollection && (
        <p className="text-sm text-slate-600">
          Showing: <span className="font-semibold text-slate-900">{activeCollection.title}</span>{' '}
          <button type="button" className="font-semibold text-amber-700" onClick={() => setSearchParams({})}>Clear filter ×</button>
        </p>
      )}
      {requestError && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{requestError}</p>}
      {offersError && <LoadErrorNotice error={offersError} onRetry={reloadOffers} />}
      {loading ? <p className="py-2 text-sm text-slate-500">Loading offers…</p>
      : offersError && offers.length === 0 ? null
      : !anySection ? <Empty text="No offers match your filters. Clear the search or pick a different category." />
      : (
        <>
          {smartlinkCount > 0 && (
            <Card title={`Smartlink · ${smartlinkCount}`}>
              {showGamblingSmartlink && (
                <div className={`rounded-xl border border-slate-200 bg-white p-4 ${smartlinkOffers.length > 0 ? 'mb-4' : ''}`}>
                  <p className="text-base font-semibold text-slate-900">Gambling Smartlink</p>
                  <p className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">{GAMBLING_SMARTLINK_LINE}</p>
                  <p className="mt-2 text-sm text-slate-600">You earn 22.5%–45% of net revenue, depending on the brand. Paid in USDT (TRC20) once your approved balance reaches $50, Net-30. Gambling payouts can take up to a month after they become payable.</p>
                  {live ? (
                    <>
                      <p className="mt-3 break-all rounded-lg bg-slate-50 px-3 py-2 font-mono text-sm text-slate-900">{smartLink(gamblingCode, GAMBLING_SMARTLINK_CODE)}</p>
                      <CopyButton text={smartLink(gamblingCode, GAMBLING_SMARTLINK_CODE)} label="Copy smartlink" className="mt-3" />
                    </>
                  ) : (
                    <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">Your account is not approved yet, so this link is hidden — a live link cannot run until activation is complete. <Link to="/pending" className="font-semibold underline">Check approval status →</Link></p>
                  )}
                </div>
              )}
              {smartlinkOffers.length > 0 && renderOffers(smartlinkOffers)}
            </Card>
          )}
          {gamblingOffers.length > 0 && (
            <Card title={`Gambling · ${gamblingOffers.length}`}>{renderOffers(gamblingOffers)}</Card>
          )}
          {adultOffers.length > 0 && (
            <Card title={`Adult · ${adultOffers.length}`}>{renderOffers(adultOffers)}</Card>
          )}
          {otherOffersAll.length > 0 && (
            <Card title={`Other · ${otherOffersAll.length}`}>
              {/* Category chips filter within Other only. The row
                  scrolls sideways on phones (390px) instead of
                  wrapping or clipping; "All other" is first. */}
              <div className="mb-4 flex gap-2 overflow-x-auto pb-1" role="tablist" aria-label="Other offer categories">
                <button type="button" role="tab" aria-selected={category === ''} onClick={() => setCategory('')} className={`flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1.5 text-sm font-semibold ${category === '' ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-300 bg-white text-slate-700'}`}>
                  <span className="flex h-5 w-5 items-center justify-center rounded-md bg-gradient-to-br from-[#1e1b4b] to-[#294ffc] text-white"><Icon name="grid" className="h-3.5 w-3.5" /></span>
                  All other · {liveOtherOffers.length}
                </button>
                {categories.map((c) => (
                  <button key={c.id} type="button" role="tab" aria-selected={category === c.id} onClick={() => setCategory(c.id)} className={`flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full border px-3 py-1.5 text-sm font-semibold ${category === c.id ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-300 bg-white text-slate-700'}`}>
                    <span className={`flex h-5 w-5 items-center justify-center rounded-md bg-gradient-to-br ${c.gradient} text-white`}><Icon name={c.icon} className="h-3.5 w-3.5" /></span>
                    {c.label} · {c.count}
                  </button>
                ))}
              </div>
              {otherOffers.length > 0 ? renderOffers(otherOffers) : <Empty text="No offers match your filters. Clear the search or pick a different category." />}
            </Card>
          )}
          {view === 'cards' && (
            <p className="text-xs text-slate-500">Conversion rate = approved results ÷ real visits on AffiLayer. “—” means no real visits yet. Daily cap is the most results the offer takes in one day.</p>
          )}
        </>
      )}
      {collections.length > 0 && (
        <Card title="Collections">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {collections.map((c) => {
              const selected = activeCollection?.id === c.id
              return (
                <Link
                  key={c.id}
                  to={`/app/affiliate/offers?collection=${c.id}`}
                  aria-current={selected ? 'true' : undefined}
                  className={`block overflow-hidden rounded-xl border text-left shadow-sm ${selected ? 'border-amber-500 ring-2 ring-amber-500/40' : 'border-slate-200'}`}
                >
                  {/* Design-gap #4 — clean, brand-safe tile: gradient +
                      icon, no photos, no provider imagery. */}
                  <div className={`flex h-20 items-center gap-3 bg-gradient-to-r px-4 ${c.gradient} text-white`}>
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white/15">
                      <Icon name={c.icon} className="h-5 w-5" />
                    </span>
                    <span className="min-w-0">
                      <span className="block text-base font-bold">{c.title}</span>
                      <span className="block text-xs text-white/80">{c.blurb}</span>
                    </span>
                  </div>
                  <span className="block bg-white px-4 py-2 text-sm text-slate-600">{c.offerIds.length} offer{c.offerIds.length === 1 ? '' : 's'} — tap to filter</span>
                </Link>
              )
            })}
          </div>
        </Card>
      )}
    </div>
  )
}

/** Escape text for embedding in an HTML snippet. */
function escHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
}

function CopyButton({ text, label, className = '' }: { text: string; label: string; className?: string }) {
  const [copied, setCopied] = useState(false)
  return (
    <button
      type="button"
      className={`${btnCls} ${className}`}
      onClick={() => {
        navigator.clipboard?.writeText(text).catch(() => undefined)
        setCopied(true)
        window.setTimeout(() => setCopied(false), 2000)
      }}
    >
      {copied ? 'Copied' : label}
    </button>
  )
}

/** Link address choice for the Dating Smartlink only: the standard
 *  go.affilayer.com address, or lets.getme.cam — a dating-branded
 *  address that reads as an invitation on social posts and in DMs.
 *  Every other offer has one address and shows no choice. */
function LinkDomainChoice({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const goLabel = (() => { try { return new URL(TRACKING_URL).host } catch { return 'go.affilayer.com' } })()
  const options = [
    { value: TRACKING_URL, label: goLabel },
    { value: LETS_GETME_CAM_URL, label: 'lets.getme.cam' },
  ]
  return (
    <span className="flex flex-wrap gap-1" role="group" aria-label="Link address">
      {options.map((o) => (
        <button key={o.value} type="button" aria-pressed={value === o.value} onClick={() => onChange(o.value)}
          className={`rounded-full px-2.5 py-1 text-xs font-semibold ${value === o.value ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'}`}>
          {o.label}
        </button>
      ))}
    </span>
  )
}

const STEP_ICONS = {
  link: (
    <svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" /><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" /></svg>
  ),
  image: (
    <svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="2" ry="2" /><circle cx="8.5" cy="8.5" r="1.5" /><polyline points="21 15 16 10 5 21" /></svg>
  ),
  share: (
    <svg viewBox="0 0 24 24" width="28" height="28" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="18" cy="5" r="3" /><circle cx="6" cy="12" r="3" /><circle cx="18" cy="19" r="3" /><line x1="8.59" y1="13.51" x2="15.42" y2="17.49" /><line x1="15.41" y1="6.51" x2="8.59" y2="10.49" /></svg>
  ),
}

/** Ready-made promotion material for one active offer: banners, a
 *  poster, bio lines, and the steps to share them. Every template
 *  carries the affiliate's own tracking link — team members use their
 *  team head's code, same as the tracking-links page. Active offers
 *  only; coming-soon cards get no promo kit. */
function AffiliatePromoKit({ offer }: { offer: Offer }) {
  const { user } = useAuth()
  const code = user?.teamContext?.parentCode ?? user?.affiliateCode ?? ''
  // Phase 2.1 — no live link for a pending account: the templates
  // carry a tracking link, so the whole kit stays hidden until
  // activation is complete (the Worker would refuse the click anyway).
  const live = canRunLive(user)
  const url = live && code ? trackingLink(code, offer.id) : ''
  const payout = offerPayoutPlain(offer)
  const headline = offerHeadline(offer)
  const [done, setDone] = useState<string[]>([])
  const toggle = (k: string) => setDone((d) => (d.includes(k) ? d.filter((x) => x !== k) : [...d, k]))

  const wideHtml = `<a href="${url}" style="display:block;max-width:728px;background:linear-gradient(135deg,#1e1b4b,#294ffc);color:#ffffff;padding:18px 24px;border-radius:12px;text-decoration:none;font-family:sans-serif;"><span style="font-size:20px;font-weight:700;">${escHtml(offer.name)}</span><br><span style="font-size:14px;">${escHtml(payout)}</span></a>`
  const squareHtml = `<a href="${url}" style="display:block;width:300px;background:linear-gradient(160deg,#312e81,#2e8cff);color:#ffffff;padding:24px;border-radius:16px;text-decoration:none;font-family:sans-serif;text-align:center;"><span style="font-size:22px;font-weight:700;">${escHtml(offer.name)}</span><br><span style="font-size:14px;">${escHtml(payout)}</span><br><span style="display:inline-block;margin-top:12px;background:#fbbf24;color:#0b1220;font-weight:700;font-size:14px;padding:8px 16px;border-radius:999px;">Start now</span></a>`
  const posterHtml = `<div style="width:360px;background:#f4f5f9;border-radius:16px;padding:28px 24px;font-family:sans-serif;text-align:center;"><p style="color:#294ffc;font-weight:700;letter-spacing:2px;font-size:12px;">AFFILAYER</p><h2 style="font-size:26px;margin:8px 0;color:#1e1b4b;">${escHtml(offer.name)}</h2><p style="font-size:15px;color:#2b2b4d;">${escHtml(offerCommissionLabel(offer))}</p><p style="margin-top:16px;"><a href="${url}" style="color:#294ffc;font-weight:700;word-break:break-all;">${escHtml(url)}</a></p></div>`

  const bios = [
    `Earning with AffiLayer — ${offer.name}: ${payout}. My link: ${url} · Code: ${code}`,
    `${offer.name} pays ${headline} — I promote it with AffiLayer. Join me: ${url} · Code: ${code}`,
    `My AffiLayer link for ${offer.name} — ${payout}. ${url} · Code: ${code}`,
  ]
  const todos = [
    'Copy your tracking link',
    'Put the banner on your page or in a post',
    'Add a bio line to your profile',
    'Share your link in one place today',
  ]
  const steps = [
    { key: 'link', icon: STEP_ICONS.link, title: '1. Copy your link', text: user?.teamContext ? 'Your team link for this offer. Anyone who uses it counts for the team.' : 'Your own link for this offer. Anyone who uses it counts as yours.', action: 'Copy your link', copy: url },
    { key: 'banner', icon: STEP_ICONS.image, title: '2. Get your banner', text: 'A ready-made banner with your link built in. Paste it on your page or in a post.', action: 'Copy banner HTML', copy: wideHtml },
    { key: 'share', icon: STEP_ICONS.share, title: '3. Share it', text: 'Post it where your people are — WhatsApp, Facebook, Telegram, or your own page.', action: 'Copy link to share', copy: url },
  ]

  return (
    <Card title="Promote this offer">
      <p className="text-sm text-slate-600">Everything below is ready to use — your tracking link is already built into every template. Copy, paste, share.</p>
      {user?.teamContext && <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">These templates use your team head's code — clicks and earnings go to the team.</p>}
      {!live && <p className="mt-3 rounded-lg bg-amber-50 p-3 text-sm text-amber-800">Your account is not approved yet — the banners and bio lines below stay hidden until activation is complete, because every template carries your live tracking link. <Link to="/pending" className="font-semibold underline">Check approval status →</Link></p>}
      {live && !url && <p className="mt-3 rounded-lg bg-amber-50 p-3 text-sm text-amber-800">Your affiliate code is not available on this account yet, so a working link cannot be generated. Please contact support@affilayer.com.</p>}
      {url && (
        <>
          <p className="mt-4 text-sm font-semibold text-slate-900">Your code: <span className="font-mono">{code}</span></p>
          <div className="mt-4 grid gap-4 md:grid-cols-3">
            {steps.map((s) => (
              <div key={s.key} className="flex flex-col rounded-2xl border border-indigo-100 bg-gradient-to-b from-indigo-50/70 to-white p-4 shadow-sm">
                <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-gradient-to-br from-[#1e1b4b] to-[#294ffc] text-white">{s.icon}</div>
                <h3 className="mt-3 text-base font-semibold text-slate-900">{s.title}</h3>
                <p className="mt-1 flex-1 text-sm text-slate-600">{s.text}</p>
                <CopyButton text={s.copy} label={s.action} className="mt-3 self-start" />
              </div>
            ))}
          </div>
          <div className="mt-4 rounded-xl border border-slate-200 bg-white p-4">
            <p className="text-sm font-semibold text-slate-900">Your to-do list <span className="font-normal text-slate-500">— {done.length} of {todos.length} done</span></p>
            <ul className="mt-2 space-y-2">
              {todos.map((t) => (
                <li key={t}>
                  <button type="button" onClick={() => toggle(t)} className="flex items-center gap-2 text-left text-sm text-slate-700" aria-pressed={done.includes(t)}>
                    <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded border ${done.includes(t) ? 'border-amber-500 bg-amber-500 text-white' : 'border-slate-300 bg-white text-transparent'}`}>✓</span>
                    <span className={done.includes(t) ? 'line-through text-slate-400' : ''}>{t}</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
          <h3 className="mt-6 text-base font-semibold text-slate-900">Banners — your link is built in</h3>
          <div className="mt-3 space-y-4">
            <div>
              <p className="mb-1 text-sm font-medium text-slate-700">Wide banner</p>
              <div className="rounded-xl bg-gradient-to-r from-[#1e1b4b] to-[#294ffc] px-6 py-4 text-white">
                <p className="text-lg font-bold">{offer.name}</p>
                <p className="text-sm text-indigo-100">{payout}</p>
              </div>
              <CopyButton text={wideHtml} label="Copy HTML" className="mt-2" />
            </div>
            <div>
              <p className="mb-1 text-sm font-medium text-slate-700">Square banner</p>
              <div className="flex aspect-square w-full max-w-[300px] flex-col items-center justify-center rounded-2xl bg-gradient-to-br from-[#312e81] to-[#2e8cff] p-6 text-center text-white">
                <p className="text-xl font-bold">{offer.name}</p>
                <p className="mt-1 text-sm text-indigo-100">{payout}</p>
                <span className="mt-3 rounded-full bg-amber-400 px-4 py-2 text-sm font-bold text-[#0b1220]">Start now</span>
              </div>
              <CopyButton text={squareHtml} label="Copy HTML" className="mt-2" />
            </div>
          </div>
          <h3 className="mt-6 text-base font-semibold text-slate-900">Poster</h3>
          <div className="mt-3 w-full max-w-[360px] rounded-2xl bg-[#f4f5f9] p-7 text-center">
            <p className="text-xs font-bold tracking-[2px] text-[#294ffc]">AFFILAYER</p>
            <p className="mt-2 text-2xl font-bold text-[#1e1b4b]">{offer.name}</p>
            <p className="mt-1 text-sm text-[#2b2b4d]">{offerCommissionLabel(offer)}</p>
            <p className="mt-4 break-all text-sm font-semibold text-[#294ffc]">{url}</p>
          </div>
          <CopyButton text={posterHtml} label="Copy poster HTML" className="mt-2" />
          <h3 className="mt-6 text-base font-semibold text-slate-900">Bio lines — paste one on your profile</h3>
          <div className="mt-3 space-y-3">
            {bios.map((b, i) => (
              <div key={i} className="rounded-xl border border-slate-200 bg-slate-50 p-3">
                <p className="break-words text-sm text-slate-700">{b}</p>
                <CopyButton text={b} label="Copy bio" className="mt-2" />
              </div>
            ))}
          </div>
        </>
      )}
    </Card>
  )
}

export function AffiliateOfferDetail() {
  const { id } = useParams()
  const { user } = useAuth()
  // Team members cannot apply to offers (design §3) — the team head
  // applies. The button is hidden; the tracking-link shortcut stays,
  // since members generate links with the team head's code.
  const isMember = !!user?.teamContext
  const [offer, setOffer] = useState<Offer | undefined>()
  const [loaded, setLoaded] = useState(false)
  const [application, setApplication] = useState<OfferApplication | null>(null)
  const [applyError, setApplyError] = useState('')
  const [applying, setApplying] = useState(false)
  const [loadError, setLoadError] = useState('')
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    if (!id) return
    let alive = true
    setLoaded(false)
    setLoadError('')
    loadOffer(id)
      .then((o) => { if (alive) { setOffer(o); setLoaded(true) } })
      .catch((e: unknown) => { if (alive) { setLoadError(e instanceof LoadError ? e.message : 'This offer could not be loaded.'); setLoaded(true) } })
    return () => { alive = false }
  }, [id, attempt])
  // PostHog offer_viewed (27 Nov 2026): once per offer shown, with id
  // + name only. The ref guard skips the StrictMode double-effect in dev.
  const viewedRef = useRef('')
  useEffect(() => {
    if (offer && viewedRef.current !== offer.id) {
      viewedRef.current = offer.id
      trackEvent('offer_viewed', { offer_id: offer.id, offer_name: offer.name })
    }
  }, [offer])
  useEffect(() => {
    if (id) getMyOfferApplications().then((apps) => setApplication(apps.find((a) => a.offerId === id) ?? null))
  }, [id])
  // Show a loading state until the offers arrive — rendering "not found"
  // first flashed it on every click-through from the Offers page.
  if (!loaded) return <Card><p className="text-sm text-slate-500">Loading offer…</p></Card>
  if (loadError) return <Card><LoadErrorNotice error={loadError} onRetry={() => setAttempt((n) => n + 1)} /></Card>
  if (!offer) return <Card><Empty text="Offer not found." /></Card>
  const apply = async () => {
    setApplying(true)
    const r = await applyToOffer(offer)
    setApplying(false)
    if (r.error) { setApplyError(r.error); return }
    trackEvent('offer_applied', { offer_id: offer.id, offer_name: offer.name })
    const apps = await getMyOfferApplications()
    setApplication(apps.find((a) => a.offerId === offer.id) ?? null)
  }
  return (
    <>
    <Card title={offer.name}>
      <p className="text-sm text-slate-600">{offer.description}</p>
      <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-sm font-semibold text-slate-900">{offerPayoutPlain(offer)}</p>
      {isSmartlink(offer) && (
        <div className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">
          <span className="font-semibold text-amber-900">{SMARTLINK_LINE}</span>
        </div>
      )}
      <div className="mt-3 rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-700">
        <span className="font-semibold text-slate-900">How you earn: </span>
        {isMember
          ? 'Share your tracking link. When a visitor buys or registers through it, the sale counts for your team and shows in your reports. Payouts go to your team head.'
          : `Share your tracking link. When a visitor buys or registers through it, the sale counts as yours and shows in your reports. You get paid ${offerPayoutSpeed(offer.landingUrl) === 'weekly' ? 'weekly ' : ''}in USDT (TRC20) once your approved balance reaches $50, Net-30.${offerPayoutSpeed(offer.landingUrl) === 'weekly' ? '' : ' This offer can take up to a month after it becomes payable, because the advertiser pays us late.'}`}
      </div>
      <dl className="mt-4 grid gap-2 text-sm sm:grid-cols-2">
        <div><dt className="text-slate-500">Category</dt><dd>{offerCategory(offer).label}</dd></div>
        <div><dt className="text-slate-500">What earns you money</dt><dd>{resultNoun(offer.conversionType) === 'result' ? 'A completed action' : `A ${resultNoun(offer.conversionType)}`}</dd></div>
        <div><dt className="text-slate-500">How it pays</dt><dd>{offerCommissionLabel(offer)}</dd></div>
        <div><dt className="text-slate-500">Countries</dt><dd>{!offer.countries || offer.countries.length === 0 || offer.countries.includes('ALL') ? 'All countries' : offer.countries.join(', ')}</dd></div>
        <div><dt className="text-slate-500">Devices</dt><dd>{(offer.devices ?? []).join(', ') || 'All devices'}</dd></div>
        <div><dt className="text-slate-500">Where you can promote it</dt><dd>{(offer.trafficSources ?? []).join(', ') || 'Anywhere — ask the team if unsure'}</dd></div>
        <div><dt className="text-slate-500">Limits</dt><dd>{offer.capDaily != null ? `At most ${offer.capDaily} results a day` : 'No daily limit'}{offer.capTotal != null ? `, ${offer.capTotal} in total` : ''}.</dd></div>
        <div><dt className="text-slate-500">Do you need approval first?</dt><dd>{isMember ? (offer.approvalRequired ? 'Yes — your team head applies for the team. You use the team\'s link.' : 'No — you can start right away.') : (offer.approvalRequired ? 'Yes — apply below and the advertiser reviews it.' : 'No — you can start right away.')}</dd></div>
        <div><dt className="text-slate-500">Status</dt><dd><OfferStatusBadge offer={offer} application={application} /></dd></div>
      </dl>
      {application
        ? <p className="mt-4 rounded-lg bg-green-50 px-3 py-2 text-sm text-green-800">{application.status === 'approved' ? 'You are approved to run this offer.' : application.status === 'pending' ? 'Application submitted. You will be notified when the advertiser reviews it.' : `Application status: ${application.status}.`}</p>
        : !isMember && <button className={`${btnCls} mt-4`} onClick={apply} disabled={applying}>{applying ? 'Submitting…' : offer.approvalRequired ? 'Request access' : 'Join this offer'}</button>}
      {applyError && <p className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{applyError}</p>}
      {!(offer.requestOnly && offer.status !== 'active') && (
      <div className="mt-4 rounded-lg bg-amber-50 px-3 py-3">
        <p className="text-sm font-semibold text-slate-900">Get your tracking link</p>
        <p className="mt-1 text-sm text-slate-600">{isMember ? 'Your tracking link sends people there — clicks and earnings go to the team. Pick this offer, copy your link, and share it anywhere you promote.' : 'Your tracking link sends people there — and counts them as yours. Pick this offer, copy your link, and share it anywhere you promote.'}</p>
        {canRunLive(user)
          ? <Link to={`/app/affiliate/tracking-links?offer=${offer.id}`} className={`${btnCls} mt-3 inline-block`}>Get your tracking link →</Link>
          : <p className="mt-3 rounded-lg bg-white px-3 py-2 text-sm text-amber-800">Your account is not approved yet, so no live link is made here — complete activation first. <Link to="/pending" className="font-semibold underline">Check approval status →</Link></p>}
      </div>
      )}
    </Card>
    {offer.status === 'active' && <AffiliatePromoKit offer={offer} />}
    </>
  )
}

export function AffiliateMyCampaigns() {
  const { data: offers } = useLoad(getOffers, [] as Offer[])
  const { data: applications } = useLoad(getMyOfferApplications, [] as OfferApplication[])
  // Only offers this affiliate actually joined or applied for — listing
  // every active offer here told a new affiliate these were theirs.
  const mine = applications.map((a) => ({ app: a, offer: offers.find((o) => o.id === a.offerId) })).filter((x): x is { app: OfferApplication; offer: Offer } => !!x.offer)
  return (
    <Card title="My campaigns">
      <p className="mb-3 text-sm text-slate-500">Offers you have joined or applied for — and where each application stands.</p>
      {mine.length === 0 ? <Empty text="You haven't joined any offer yet." /> : mine.map(({ app, offer }) => (
        <div key={offer.id} className="flex items-center justify-between border-b border-slate-100 py-2 text-sm last:border-0">
          <span>{offer.name} — {offerPayoutPlain(offer)} <span className="text-slate-500">· {app.status === 'approved' ? 'Approved — you can run it' : app.status === 'pending' ? 'Waiting for review' : `Application: ${app.status}`}</span></span>
          <Link to={`/app/affiliate/offers/${offer.id}`} className="font-semibold text-amber-700">View</Link>
        </div>
      ))}
      {mine.length === 0 && <p className="mt-2 text-center text-sm"><Link to="/app/affiliate/offers" className="font-semibold text-amber-700">Browse offers →</Link></p>}
    </Card>
  )
}

export function AffiliateTrackingLinks() {
  const { user } = useAuth()
  const { data: offers, error: offersError, reload: reloadOffers } = useLoad(loadOffers, [] as Offer[])
  const [searchParams] = useSearchParams()
  const [offerId, setOfferId] = useState(searchParams.get('offer') ?? '')
  // Audit H3: "On request" offers need an approved application before a
  // link is made — same rule the Worker enforces per click (migration
  // 045). null = not known (045 not applied yet): the server decides.
  const [allowed, setAllowed] = useState<boolean | null>(null)
  useEffect(() => {
    let alive = true
    setAllowed(null)
    if (offerId) canPromoteOffer(offerId).then((v) => { if (alive) setAllowed(v) })
    return () => { alive = false }
  }, [offerId])
  const blocked = allowed === false
  const [subs, setSubs] = useState({ sub1: '', sub2: '', sub3: '', sub4: '', sub5: '' })
  // Link address for the Dating Smartlink only; every other offer uses
  // the standard address.
  const [linkDomain, setLinkDomain] = useState(TRACKING_URL)
  // A team member's links carry the team head's code, not their own
  // (their own code does not work while they are on a team).
  const isMember = !!user?.teamContext
  const code = user?.teamContext?.parentCode ?? user?.affiliateCode ?? ''
  // Phase 2.1 — a pending account browses and picks, but no live link
  // is built: the URL stays empty until activation is complete. The
  // Worker would refuse the click anyway (migration 022 → 403).
  const live = canRunLive(user)
  const url = useMemo(
    () => (offerId && code && live && !blocked ? trackingLink(code, offerId, subs, linkDomain) : ''),
    [offerId, code, subs, live, linkDomain, blocked],
  )
  const [copied, setCopied] = useState(false)
  // PostHog tracking_link_generated (27 Nov 2026): the copy click is
  // the moment a link actually goes out into the world — a link built
  // but never copied is never used. Offer id + name only.
  const copyLink = () => {
    navigator.clipboard?.writeText(url).catch(() => undefined)
    setCopied(true)
    const o = offers.find((x) => x.id === offerId)
    trackEvent('tracking_link_generated', { offer_id: offerId, offer_name: o?.name ?? offerId })
  }
  return (
    <Card title="Tracking link generator">
      <p className="mb-4 text-sm text-slate-500">{isMember ? 'Your tracking link is the team\'s web address for one offer. Anyone who clicks it is counted for the team — if they buy or sign up, the team earns the commission.' : 'Your tracking link is your own web address for one offer. Anyone who clicks it is counted as yours — if they buy or sign up, you earn the commission.'}</p>
      {isMember && <p className="mb-4 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">This link uses your team head's code — clicks and earnings go to the team.</p>}
      {!live && <p className="mb-4 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">Your account is not approved yet — pick an offer below to see how it works, but no live link is made until activation is complete. Confirm your email, then wait for review. <Link to="/pending" className="font-semibold underline">Check approval status →</Link></p>}
      <div className="space-y-3">
        <div><label className="mb-1 block text-sm font-medium" htmlFor="tlg-offer">Offer</label>
          <select id="tlg-offer" className={`${inputCls} w-full`} value={offerId} onChange={(e) => setOfferId(e.target.value)}>
            <option value="">Select an offer…</option>
            {offers.filter((o) => o.status === 'active' && !o.requestOnly).map((o) => <option key={o.id} value={o.id}>{offerOptionLabel(o)}</option>)}
          </select>
        </div>
        {offersError && <LoadErrorNotice error={offersError} onRetry={reloadOffers} />}
        {!offerId && <p className="text-sm text-slate-500">Pick an offer above to make your link.</p>}
        {offerId && blocked && (
          <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">
            This offer is “On request”: {isMember ? 'your team head needs an approved application' : 'you need an approved application'} before a link will count clicks.{' '}
            <Link to={`/app/affiliate/offers/${offerId}`} className="font-semibold underline">{isMember ? 'See the offer →' : 'Request access →'}</Link>
          </p>
        )}
        {offerId === DATING_SMARTLINK_OFFER_ID && (
          <div>
            <p className="mb-1 text-sm font-medium">Link address</p>
            <p className="mb-2 text-xs text-slate-500">Pick the address your link uses — lets.getme.cam reads as a dating link, good for social posts and DMs. go.affilayer.com is the standard address.</p>
            <LinkDomainChoice value={linkDomain} onChange={setLinkDomain} />
          </div>
        )}
        <div>
          <p className="mb-1 text-sm font-medium">Tags (optional)</p>
          <p className="mb-2 text-xs text-slate-500">Tags let you tell clicks apart — for example, Tag 1 could be the post or ad where you shared the link. Leave them empty if you do not need them.</p>
          <div className="grid gap-2 sm:grid-cols-5">
            {(Object.keys(subs) as (keyof typeof subs)[]).map((k, i) => (
              <input key={k} className={inputCls} placeholder={`Tag ${i + 1}`} aria-label={`Tag ${i + 1} (optional)`} value={subs[k]} onChange={(e) => setSubs((s) => ({ ...s, [k]: e.target.value }))} />
            ))}
          </div>
        </div>
        {offerId && !code && (
          <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">Your affiliate code is not available on this account yet, so a working link cannot be generated. Please contact support@affilayer.com.</p>
        )}
        {url && (
          <div className="rounded-lg bg-slate-50 p-3">
            {offerId === DATING_SMARTLINK_OFFER_ID && <p className="mb-1 text-sm font-medium">Direct Link</p>}
            <p className="break-all text-sm font-mono">{url}</p>
            <button className={`${btnCls} mt-3`} onClick={copyLink}>{copied ? 'Copied' : 'Copy link'}</button>
            <p className="mt-3 text-xs text-slate-500">Share this link anywhere you promote the offer. Clicks and results appear in Reports.</p>
          </div>
        )}
      </div>
    </Card>
  )
}

/** "Show hint" for the stats tables (Phase 1.5): the words report
 *  tables use, in plain words. Copy only — no numbers, no new
 *  columns. On AffiLayer your reports show Clicks and Results; the
 *  other words are the ones networks use in report tables, so you
 *  know them when you meet them. */
function StatsHint() {
  const [open, setOpen] = useState(false)
  const terms: [string, string][] = [
    ['Hits', 'Every time a link is opened — the same person opening it twice counts twice.'],
    ['uHits (unique hits)', 'Each person counted once, no matter how many times they open the link.'],
    ['Clicks', 'People who clicked your tracking link and were sent on to the offer.'],
    ['CR (conversion rate)', 'Results out of clicks. 2 results from 100 clicks is a 2% rate.'],
    ['EPC (earnings per click)', 'Money earned divided by clicks. $10 earned from 100 clicks is $0.10 per click.'],
    ['EPM (earnings per thousand)', 'Money earned per 1,000 clicks — the same idea as EPC, scaled up.'],
    ['Decl. (declined)', 'Results the advertiser turned down on review. They pay nothing.'],
    ['Adj. (adjustments)', 'Changes made after review — a result’s amount corrected, or a result taken back.'],
  ]
  return (
    <div className="mb-3">
      <button type="button" className="text-sm font-semibold text-amber-700" onClick={() => setOpen((v) => !v)} aria-expanded={open}>
        {open ? 'Hide hint ↑' : 'Show hint — what do these words mean?'}
      </button>
      {open && (
        <dl className="mt-2 space-y-1.5 rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-600">
          {terms.map(([term, def]) => (
            <div key={term} className="flex flex-wrap gap-x-2"><dt className="font-semibold text-slate-900">{term}</dt><dd>{def}</dd></div>
          ))}
        </dl>
      )}
    </div>
  )
}

export function ReportFiltersForm({ filters, setFilters }: { filters: ReportFilters; setFilters: (f: ReportFilters) => void }) {
  const { data: offers } = useLoad(getOffers, [] as Offer[])
  return (
    <div className="mb-4 flex flex-wrap gap-2">
      <input type="date" className={inputCls} value={filters.from ?? ''} onChange={(e) => setFilters({ ...filters, from: e.target.value || undefined })} aria-label="From date" />
      <input type="date" className={inputCls} value={filters.to ?? ''} onChange={(e) => setFilters({ ...filters, to: e.target.value || undefined })} aria-label="To date" />
      <select className={inputCls} aria-label="Filter by offer" value={filters.offerId ?? ''} onChange={(e) => setFilters({ ...filters, offerId: e.target.value || undefined })}>
        <option value="">All offers</option>
        {offers.map((o) => <option key={o.id} value={o.id}>{offerOptionLabel(o)}</option>)}
      </select>
      <select className={inputCls} aria-label="Filter by country" value={filters.country ?? ''} onChange={(e) => setFilters({ ...filters, country: e.target.value || undefined })}>
        <option value="">All countries</option>{['US', 'GB', 'CA', 'DE', 'FR'].map((c) => <option key={c}>{c}</option>)}
      </select>
      <select className={inputCls} aria-label="Filter by device" value={filters.device ?? ''} onChange={(e) => setFilters({ ...filters, device: e.target.value || undefined })}>
        <option value="">All devices</option>{['desktop', 'mobile', 'tablet'].map((d) => <option key={d}>{d}</option>)}
      </select>
      <select className={inputCls} aria-label="Filter by source" value={filters.source ?? ''} onChange={(e) => setFilters({ ...filters, source: e.target.value || undefined })}>
        <option value="">All sources</option>{([['SEO', 'Search'], ['Social', 'Social media'], ['Email', 'Email'], ['PPC', 'Paid ads'], ['Content', 'Content']] as const).map(([v, label]) => <option key={v} value={v}>{label}</option>)}
      </select>
    </div>
  )
}

export function AffiliateReports() {
  const { user } = useAuth()
  const isMember = !!user?.teamContext
  const [filters, setFilters] = useState<ReportFilters>({ affiliateCode: user?.affiliateCode })
  const [clicks, setClicks] = useState<Click[]>([])
  const [convs, setConvs] = useState<Conversion[]>([])
  const [ledger, setLedger] = useState<CommissionLedgerEntry[]>([])
  const [offers, setOffers] = useState<Offer[]>([])
  const [loading, setLoading] = useState(true)
  // Phase 3.3: saved filter sets + CSV export.
  const [savedFilters, setSavedFilters] = useState<SavedReportFilter[]>([])
  const [filterName, setFilterName] = useState('')
  const [filterMsg, setFilterMsg] = useState('')
  useEffect(() => { getSavedReportFilters().then(setSavedFilters) }, [])
  useEffect(() => {
    // Same rule as the dashboard home (isHumanClick / isRealResult):
    // real browser visits only, waiting-or-approved results only, so
    // Reports agrees with the dashboard tiles. Reversed rows (undone
    // test conversions) and automated clicks never appear here — that
    // was the Dashboard-0-vs-Reports-4/5 gap: Reports used to count
    // every recorded row, the dashboard only real activity.
    // Walk-through fix (30 Nov 2026): the stats and the By-offer table
    // read zeros until these loads resolve, so the page briefly flashed
    // "0" and "No clicks or results yet" on every visit. The loading
    // flag stays true until every load settles, and the page shows a
    // loading line instead of a zero state while it is true.
    setLoading(true)
    Promise.all([
      getClicks(filters).then((cs) => setClicks(cs.filter(isHumanClick))),
      getConversions(filters).then((cs) => setConvs(cs.filter(isRealResult))),
      getLedgerEntries(filters).then(setLedger),
      getOffers().then(setOffers),
    ]).catch(() => undefined).finally(() => setLoading(false))
  }, [filters])
  const byOffer = useMemo(() => {
    const m = new Map<string, { clicks: number; convs: number }>()
    clicks.forEach((c) => m.set(c.offerId, { clicks: (m.get(c.offerId)?.clicks ?? 0) + 1, convs: m.get(c.offerId)?.convs ?? 0 }))
    convs.forEach((c) => m.set(c.offerId, { clicks: m.get(c.offerId)?.clicks ?? 0, convs: (m.get(c.offerId)?.convs ?? 0) + 1 }))
    return [...m.entries()]
  }, [clicks, convs])
  const saveCurrentFilter = async () => {
    if (!filterName.trim()) { setFilterMsg('Give the saved set a name first.'); return }
    const r = await saveReportFilter(filterName.trim(), filters)
    if (r.error) { setFilterMsg(r.error); return }
    setFilterName('')
    setFilterMsg('Filter set saved.')
    getSavedReportFilters().then(setSavedFilters)
  }
  const applySaved = (id: string) => {
    const f = savedFilters.find((s) => s.id === id)
    if (!f) return
    setFilters({ ...f.filters, affiliateCode: user?.affiliateCode })
  }
  const removeSaved = async (id: string) => {
    await deleteSavedReportFilter(id)
    getSavedReportFilters().then(setSavedFilters)
  }
  const exportCsv = () => {
    const head = ['Offer', 'Clicks', 'Results', 'Approved revenue (USD)']
    const lines = byOffer.map(([id, v]) => [
      offers.find((o) => o.id === id)?.name ?? id,
      String(v.clicks),
      String(v.convs),
      sumCommissions(convs.filter((c) => c.offerId === id && c.status === 'approved'), ledger, offers).toFixed(2),
    ])
    const csv = [head, ...lines].map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(',')).join('\n')
    const blob = new Blob([csv], { type: 'text/csv' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `affilayer-report-${new Date().toISOString().slice(0, 10)}.csv`
    a.click()
    URL.revokeObjectURL(a.href)
    trackEvent('report_csv_export', { rows: lines.length })
  }
  return (
    <div className="space-y-4">
      <Card title="Reports">
        {isMember && <p className="mb-3 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">Team totals — these are your whole team's numbers, not just yours.</p>}
        <ReportFiltersForm filters={filters} setFilters={setFilters} />
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <select className={inputCls} aria-label="Apply a saved filter set" value="" onChange={(e) => applySaved(e.target.value)}>
            <option value="">Saved filter sets…</option>
            {savedFilters.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
          <input className={inputCls} placeholder="Name this filter set" aria-label="Saved filter set name" value={filterName} onChange={(e) => setFilterName(e.target.value)} />
          <button type="button" className={ghostCls} onClick={saveCurrentFilter}>Save filter set</button>
          <button type="button" className={btnCls} onClick={exportCsv}>Download CSV</button>
          {filterMsg && <span className="text-sm text-slate-600">{filterMsg}</span>}
        </div>
        {savedFilters.length > 0 && (
          <p className="mb-4 text-sm text-slate-500">
            {savedFilters.map((s) => (
              <span key={s.id} className="mr-3 inline-block">{s.name} <button type="button" className="font-semibold text-red-700" onClick={() => removeSaved(s.id)}>Delete</button></span>
            ))}
          </p>
        )}
        <div className="grid gap-4 sm:grid-cols-3">
          <Stat label="Clicks" value={loading ? '…' : String(clicks.length)} sub="Real visits to your links — automated clicks are not counted" icon="chart" />
          <Stat label="Results" value={loading ? '…' : String(convs.length)} sub="Real visits that turned into a sale, sign-up or install — reversed results don't count" icon="check" />
          {/* M-05: approved revenue is ledger commission, not the sum of
              conversion payouts — for CPS the payout is the sale value. */}
          <Stat label="Approved revenue" value={loading ? '…' : `$${sumCommissions(convs.filter((c) => c.status === 'approved'), ledger, offers).toFixed(2)}`} sub="Only approved results count — waiting ones pay nothing yet" icon="wallet" />
        </div>
      </Card>
      <Card title="By offer">
        <StatsHint />
        {loading ? <p className="text-sm text-slate-500">Loading your reports…</p> : byOffer.length === 0 ? <><Empty text="No clicks or results yet for these filters." /><p className="text-center text-sm"><Link to="/app/affiliate/tracking-links" className="font-semibold text-amber-700">Make your first tracking link →</Link></p></> : (
          <div className="overflow-x-auto"><table className="w-full min-w-[640px] text-sm">
            <thead><tr className="text-left text-slate-500"><th className="py-2" title="The offer the clicks and results belong to.">Offer</th><th title="People who clicked your tracking link for this offer and were sent on to it.">Clicks</th><th title="Clicks that turned into a sale, sign-up or install.">Results</th></tr></thead>
            {/* Walk audit 20 Nov 2026: show the offer name, not the bare UUID. */}
            <tbody>{byOffer.map(([id, v]) => <tr key={id} className="border-t border-slate-100"><td className="py-2">{offers.find((o) => o.id === id)?.name ?? id}</td><td>{v.clicks}</td><td>{v.convs}</td></tr>)}</tbody>
          </table></div>
        )}
      </Card>
      <Card title="Clicks"><BarChart data={last7DaysSeries(clicks)} /></Card>
    </div>
  )
}

/** Reports tabs (Phase 4.2): the Reports page and the Competitions tab
 *  share one route. The tab bar lives here so AffiliateReports itself
 *  stays untouched. */
export function AffiliateReportsTabs() {
  const [tab, setTab] = useState<'reports' | 'competitions'>('reports')
  return (
    <div className="space-y-4">
      <div className="flex gap-2" role="tablist" aria-label="Reports sections">
        <button type="button" role="tab" aria-selected={tab === 'reports'} className={tab === 'reports' ? btnCls : ghostCls} onClick={() => setTab('reports')}>Reports</button>
        <button type="button" role="tab" aria-selected={tab === 'competitions'} className={tab === 'competitions' ? btnCls : ghostCls} onClick={() => setTab('competitions')}>Competitions</button>
      </div>
      {tab === 'reports' ? <AffiliateReports /> : <AffiliateCompetitions />}
    </div>
  )
}

/** Phase 4.2 — Competitions. The leaderboard counts APPROVED results
 *  only, from real conversions inside the competition period. If no
 *  competition is defined, the tab says so plainly — never a fake
 *  contest. A prize is shown only when the admin wrote one. */
export function AffiliateCompetitions() {
  const [competitions, setCompetitions] = useState<Competition[]>([])
  const [selectedId, setSelectedId] = useState('')
  const [leaderboard, setLeaderboard] = useState<LeaderboardRow[]>([])
  useEffect(() => {
    getCompetitions().then((cs) => {
      setCompetitions(cs)
      const active = cs.find((c) => c.status === 'active') ?? cs[0]
      if (active) setSelectedId(active.id)
    })
  }, [])
  useEffect(() => {
    if (selectedId) getCompetitionLeaderboard(selectedId).then(setLeaderboard)
    else setLeaderboard([])
  }, [selectedId])
  const selected = competitions.find((c) => c.id === selectedId)
  const visible = competitions.filter((c) => c.status === 'active' || c.status === 'ended')
  return (
    <div className="space-y-4">
      <Card title="Competitions">
        {visible.length === 0 ? (
          <Empty text="No competition is running right now. When the team starts one, it will appear here with its leaderboard." />
        ) : (
          <>
            <div className="mb-4 flex flex-wrap gap-2">
              {visible.map((c) => (
                <button key={c.id} type="button" className={c.id === selectedId ? btnCls : ghostCls} onClick={() => setSelectedId(c.id)}>{c.name}</button>
              ))}
            </div>
            {selected && (
              <div className="text-sm">
                <p className="font-semibold text-slate-900">{selected.name} <span className="ml-2 font-normal text-slate-500">{selected.status === 'active' ? 'Running now' : 'Ended'}</span></p>
                <p className="mt-1 text-slate-600">{selected.startsAt.slice(0, 10)} to {selected.endsAt.slice(0, 10)}</p>
                {selected.description && <p className="mt-1 text-slate-600">{selected.description}</p>}
                <p className="mt-1 text-slate-600">Prize: {selected.prizeDescription ? selected.prizeDescription : 'Not announced yet.'}</p>
                <p className="mt-3 text-xs text-slate-500">The leaderboard counts approved results only, from real conversions in the competition period.</p>
              </div>
            )}
          </>
        )}
      </Card>
      {selected && (
        <Card title="Leaderboard">
          {leaderboard.length === 0 ? (
            <Empty text="No approved results in this competition yet." />
          ) : (
            <div className="overflow-x-auto"><table className="w-full min-w-[480px] text-sm">
              <thead><tr className="text-left text-slate-500"><th className="py-2">Place</th><th>Affiliate</th><th>Approved results</th></tr></thead>
              <tbody>{leaderboard.map((row) => (
                <tr key={row.affiliateCode} className="border-t border-slate-100">
                  <td className="py-2">{row.rank}</td>
                  <td className="font-mono text-xs">{row.affiliateCode}</td>
                  <td>{row.approvedResults}</td>
                </tr>
              ))}</tbody>
            </table></div>
          )}
        </Card>
      )}
    </div>
  )
}

/** Phase 4.1 — Referral programme. The mechanics (link + count +
 *  attribution) are built; the RATE is Sojib's call and no rate has
 *  been set, so no percentage appears anywhere here. The earnings
 *  line renders only once an admin sets a rate — until then the page
 *  says plainly the terms are being set.
 *  Phase 6 (6.4): the referral_programme kill switch gates this
 *  page — while OFF the link and the count are hidden and the page
 *  says the programme is paused. */
export function AffiliateReferrals() {
  const { user } = useAuth()
  const isMember = !!user?.teamContext
  const code = user?.affiliateCode ?? ''
  const link = code ? `${window.location.origin}/register?ref=${encodeURIComponent(code)}` : ''
  const [rateSet, setRateSet] = useState(false)
  const [programmeOn, setProgrammeOn] = useState(true)
  const [referrals, setReferrals] = useState<ReferralRow[]>([])
  const [refEarnings, setRefEarnings] = useState(0)
  const [copied, setCopied] = useState(false)
  useEffect(() => {
    getReferralRateStatus().then((r) => setRateSet(r.rateSet))
    getOpsSwitch('referral_programme').then(setProgrammeOn)
    getMyReferrals().then(setReferrals)
    getLedgerEntries().then((ledger) => setRefEarnings(referralEarnings(ledger, user?.id)))
  }, [user?.id])
  const copy = async () => {
    try { await navigator.clipboard.writeText(link); setCopied(true) } catch { setCopied(false) }
  }
  if (!programmeOn) {
    return (
      <div className="space-y-4">
        <Card title="Referrals">
          <p className="text-sm text-slate-600">Referrals are paused right now — check back later.</p>
        </Card>
      </div>
    )
  }
  return (
    <div className="space-y-4">
      <Card title="Referrals">
        {isMember ? (
          <p className="text-sm text-slate-600">You are on a team — referrals are counted for your team head. Ask them for their referral link.</p>
        ) : !code ? (
          <p className="text-sm text-slate-600">Your affiliate code is not assigned yet, so there is no referral link to share. Once it is assigned, your link appears here.</p>
        ) : (
          <>
            <p className="text-sm text-slate-600">Share your link. When someone registers through it, they count here as your referral.</p>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <input className={`${inputCls} min-w-64 flex-1 font-mono text-xs`} readOnly value={link} aria-label="Your referral link" onFocus={(e) => e.target.select()} />
              <button type="button" className={btnCls} onClick={copy}>{copied ? 'Copied' : 'Copy link'}</button>
            </div>
            {rateSet ? (
              <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">You earn <strong>5% of everything your referrals earn</strong> — for life. It is credited automatically when their earnings are approved, and paid out with your normal balance.</p>
            ) : (
              <p className="mt-3 rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-600">Programme terms are being set — the earnings line will appear here once they are.</p>
            )}
          </>
        )}
      </Card>
      <Card title="Your referrals">
        <div className="grid gap-4 sm:grid-cols-2">
          <Stat label="Referred signups" value={String(referrals.length)} sub="People who registered through your link" icon="users" />
          <Stat label="Referral earnings" value={`$${refEarnings.toFixed(2)}`} sub="5% of your referrals' approved earnings" icon="wallet" />
        </div>
        {referrals.length === 0 ? (
          <p className="mt-4 text-sm text-slate-500">No referrals yet.</p>
        ) : (
          <div className="mt-4 overflow-x-auto"><table className="w-full min-w-[480px] text-sm">
            <thead><tr className="text-left text-slate-500"><th className="py-2">Signed up</th><th>Account status</th></tr></thead>
            <tbody>{referrals.map((r, i) => (
              <tr key={`${r.signedUpOn}-${i}`} className="border-t border-slate-100">
                <td className="py-2">{r.signedUpOn.slice(0, 10)}</td>
                <td>{r.accountStatus}</td>
              </tr>
            ))}</tbody>
          </table></div>
        )}
      </Card>
    </div>
  )
}

/** Phase 4.3 — Traffic-source integrations (UI shell). No provider is
 *  named or claimed: the list starts empty, and a row added here stays
 *  "Requested — not connected yet" until one is actually wired. */
export function AffiliateIntegrations() {
  const [rows, setRows] = useState<TrafficIntegration[]>([])
  const [name, setName] = useState('')
  const [destination, setDestination] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const reload = () => { getMyIntegrations().then(setRows) }
  useEffect(() => { reload() }, [])
  const add = async (e: FormEvent) => {
    e.preventDefault()
    if (!name.trim()) { setError('Give the integration a name first.'); return }
    const r = await addIntegration(name.trim(), destination.trim())
    if (r.error) { setError(r.error); return }
    setError('')
    setNotice('Integration request saved — it is recorded as requested, not connected.')
    setName('')
    setDestination('')
    reload()
  }
  const remove = async (id: string) => {
    const r = await deleteIntegration(id)
    if (r.error) { setError(r.error); return }
    reload()
  }
  return (
    <div className="space-y-4">
      <Card title="Traffic-source integrations">
        <p className="mb-3 text-sm text-slate-500">No integrations are connected yet. Integrations appear here only when one is actually wired — adding one below records the request; it does not claim a live connection.</p>
        {error && <p className="mb-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
        {notice && <p className="mb-3 rounded-lg bg-green-50 px-3 py-2 text-sm text-green-800">{notice}</p>}
        <form onSubmit={add} className="flex flex-wrap gap-2">
          <input className={`${inputCls} min-w-48 flex-1`} placeholder="Integration name" aria-label="Integration name" value={name} onChange={(e) => setName(e.target.value)} />
          <input className={`${inputCls} min-w-48 flex-1`} placeholder="Destination or address (optional)" aria-label="Destination or address" value={destination} onChange={(e) => setDestination(e.target.value)} />
          <button className={btnCls}>Add integration</button>
        </form>
        {rows.length === 0 ? (
          <p className="mt-4 text-sm text-slate-500">No integrations yet.</p>
        ) : rows.map((row) => (
          <div key={row.id} className="mt-3 rounded-lg bg-slate-50 px-3 py-2">
            <p className="text-sm font-semibold">{row.name} <span className="ml-2 font-normal text-slate-500">{row.status === 'requested' ? 'Requested — not connected yet' : row.status === 'connected' ? 'Connected' : 'Error'}</span></p>
            <p className="text-xs text-slate-500">{row.destination ? `${row.destination} · ` : ''}Last export: {row.lastExportAt ? row.lastExportAt.slice(0, 10) : 'Never exported'} · Added {row.createdAt.slice(0, 10)}</p>
            <button type="button" className="mt-1 text-sm font-semibold text-red-700" onClick={() => remove(row.id)}>Remove</button>
          </div>
        ))}
      </Card>
    </div>
  )
}

/** Phase 4.4 — Custom tracking domains. Registration + DNS
 *  instructions ship now; activation is the owed step (the team
 *  switches a domain on after the DNS check, once the connection
 *  step on our side is done). Until then a domain stays waiting and
 *  your tracking links keep working on the standard address. */
export function AffiliateDomains() {
  const [rows, setRows] = useState<TrackingDomain[]>([])
  const [hostname, setHostname] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const reload = () => { getMyDomains().then(setRows) }
  useEffect(() => { reload() }, [])
  const add = async (e: FormEvent) => {
    e.preventDefault()
    const r = await addDomain(hostname)
    if (r.error) { setError(r.error); return }
    setError('')
    setNotice('Domain registered. Point it at AffiLayer with the CNAME record below, then the team verifies it and switches it on.')
    setHostname('')
    reload()
  }
  const remove = async (id: string) => {
    const r = await deleteDomain(id)
    if (r.error) { setError(r.error); return }
    reload()
  }
  const statusPlain = (d: TrackingDomain) =>
    d.status === 'pending_dns' ? 'Waiting for DNS — not live yet'
    : d.status === 'verifying' ? 'Verifying'
    : d.status === 'active' ? 'Live' : 'Failed — check the DNS record and ask the team'
  const sslPlain = (d: TrackingDomain) =>
    d.sslStatus === 'not_issued' ? 'No certificate yet'
    : d.sslStatus === 'pending' ? 'Certificate pending'
    : d.sslStatus === 'active' ? 'Certificate active' : 'Certificate failed'
  return (
    <div className="space-y-4">
      <Card title="Custom tracking domains">
        <p className="mb-3 text-sm text-slate-500">Use your own domain for tracking links instead of the standard address. Point your domain at AffiLayer with a CNAME record to <span className="font-mono">go.affilayer.com</span>, register it below, and the team verifies the DNS and switches it on.</p>
        <p className="mb-3 text-sm text-slate-500">Custom domains are switched on by the team after the DNS check. The connection step on our side is still being set up — a domain you register stays waiting until that step is done. Your tracking links keep working on the standard address in the meantime.</p>
        {error && <p className="mb-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
        {notice && <p className="mb-3 rounded-lg bg-green-50 px-3 py-2 text-sm text-green-800">{notice}</p>}
        <form onSubmit={add} className="flex flex-wrap gap-2">
          <input className={`${inputCls} min-w-64 flex-1 font-mono text-sm`} placeholder="track.example.com" aria-label="Domain name" value={hostname} onChange={(e) => setHostname(e.target.value)} />
          <button className={btnCls}>Register domain</button>
        </form>
        {rows.length === 0 ? (
          <p className="mt-4 text-sm text-slate-500">No custom domains yet.</p>
        ) : rows.map((d) => (
          <div key={d.id} className="mt-3 rounded-lg bg-slate-50 px-3 py-2">
            <p className="font-mono text-sm font-semibold">{d.hostname}</p>
            <p className="text-xs text-slate-500">Status: {statusPlain(d)} · SSL: {sslPlain(d)} · Registered {d.createdAt.slice(0, 10)}{d.verifiedAt ? ` · Live since ${d.verifiedAt.slice(0, 10)}` : ''}</p>
            {d.status === 'pending_dns' && <p className="mt-1 text-xs text-slate-500">DNS record: CNAME {d.hostname} → go.affilayer.com</p>}
            {d.status !== 'active' && <button type="button" className="mt-1 text-sm font-semibold text-red-700" onClick={() => remove(d.id)}>Remove</button>}
          </div>
        ))}
      </Card>
    </div>
  )
}

/** Phase 4.6 — documents the team asked this publisher for. No upload
 *  in this phase: send the document through a support ticket and
 *  mention the document type so the team can match it. */
export function MyDocumentRequests() {
  const [rows, setRows] = useState<KycDocumentRequest[]>([])
  useEffect(() => { getMyDocumentRequests().then(setRows) }, [])
  if (rows.length === 0) return null
  return (
    <Card title="Documents asked for">
      <p className="mb-3 text-sm text-slate-500">The team asked for these supporting documents. Send each one through a support ticket and mention the document type so the team can match it.</p>
      {rows.map((r) => (
        <div key={r.id} className="border-b border-slate-100 py-2 text-sm last:border-0">
          <p className="font-medium">{r.documentType} <span className="ml-2 text-slate-500">· {r.status}</span></p>
          {r.note && <p className="text-slate-600">{r.note}</p>}
          <p className="text-xs text-slate-500">Asked {r.createdAt.slice(0, 10)}{r.resolvedAt ? ` · Decided ${r.resolvedAt.slice(0, 10)}` : ''}</p>
        </div>
      ))}
      <Link to="/app/affiliate/tickets" className={`${btnCls} mt-3 inline-block`}>Open a ticket to send a document →</Link>
    </Card>
  )
}

/** Phase 3.2 — Conversion alerts. The affiliate-facing name for the
 *  saved alert setup (the word "postback" stays in code identifiers
 *  and admin views only — never in affiliate-facing copy). One
 *  global alert, one per offer, or several: each row is one address,
 *  with its own offer scope and result filter, and each can be
 *  tested, paused, or deleted on its own. */
export function AffiliatePostbacks() {
  const { user } = useAuth()
  const [configs, setConfigs] = useState<PostbackConfig[]>([])
  const [offers, setOffers] = useState<Offer[]>([])
  const [url, setUrl] = useState('')
  const [offerId, setOfferId] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [saved, setSaved] = useState(false)
  const [error, setError] = useState('')
  const [testResult, setTestResult] = useState<Record<string, string>>({})
  const reload = () => getMyPostbackConfigs().then(setConfigs)
  useEffect(() => { reload(); getOffers().then(setOffers) }, [])
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!url.trim()) return
    let parsed: URL
    try { parsed = new URL(url.trim()) } catch { setError('Enter a valid URL starting with http:// or https://.'); return }
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') { setError('Alert address must start with http:// or https://.'); return }
    const events = statusFilter === 'approved' ? ['approved'] : statusFilter === 'pending' ? ['pending'] : ['conversion']
    const r = await savePostbackConfig(url.trim(), { offerId: offerId || undefined, events })
    if (r.error) { setError(r.error); return }
    setUrl('')
    setOfferId('')
    setStatusFilter('all')
    setError('')
    setSaved(true)
    reload()
  }
  const test = async (c: PostbackConfig) => {
    setTestResult((t) => ({ ...t, [c.id]: 'Sending a test alert…' }))
    const r = await testPostbackConfig(c.id)
    setTestResult((t) => ({
      ...t,
      [c.id]: r.error
        ? `Test failed: ${r.error}`
        : r.delivered
          ? `Test delivered — your address answered ${r.statusCode ?? ''} after ${r.attempts ?? 1} try.`
          : 'Test did not deliver — check the address and try again.',
    }))
  }
  const remove = async (c: PostbackConfig) => {
    const r = await deletePostbackConfig(c.id)
    if (r.error) { setError(r.error); return }
    reload()
  }
  const toggle = async (c: PostbackConfig) => {
    const r = await setPostbackConfigActive(c.id, !(c.isActive !== false))
    if (r.error) { setError(r.error); return }
    reload()
  }
  const statusLabel = (c: PostbackConfig) => {
    if (c.events?.includes('approved')) return 'Approved only'
    if (c.events?.includes('pending')) return 'Waiting only'
    return 'All results'
  }
  // Team members have no alerts of their own — a member's
  // conversions sit under the team head, so an alert of theirs could
  // never fire. The page is hidden from member navigation; a direct
  // URL opens the dashboard with a plain message instead.
  if (user?.teamContext) return <Navigate to="/app/affiliate" replace state={{ notice: 'Conversion alerts are handled by your team head.' }} />
  return (
    <Card title="Conversion alerts">
      <p className="mb-3 text-sm text-slate-500">An alert is an automatic message our system sends to your own website or tracker the moment a result is recorded for you. Most affiliates never need this — only set it up if you run your own tracking.</p>
      <p className="mb-3 text-sm text-slate-500">Your alert address can include these placeholders, which we fill in for each result: {'{click_id}'} is the click that earned, {'{conversion_id}'} is the result itself, {'{payout}'} is the commission in dollars, {'{currency}'} is the currency, {'{status}'} is approved or pending, and {'{sub1}'} is your Tag 1 from the tracking link.</p>
      <form onSubmit={submit} className="flex flex-wrap gap-2">
        <input className={`${inputCls} min-w-64 flex-1`} type="url" required placeholder="https://example.com/alerts?click_id={click_id}&payout={payout}" aria-label="Alert address" value={url} onChange={(e) => setUrl(e.target.value)} />
        <select className={inputCls} aria-label="Alert for offer" value={offerId} onChange={(e) => setOfferId(e.target.value)}>
          <option value="">All offers</option>
          {offers.map((o) => <option key={o.id} value={o.id}>{offerOptionLabel(o)}</option>)}
        </select>
        <select className={inputCls} aria-label="Alert for results" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
          <option value="all">All results</option>
          <option value="approved">Approved only</option>
          <option value="pending">Waiting only</option>
        </select>
        <button className={btnCls}>Save alert</button>
      </form>
      {error && <p className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
      {saved && <p className="mt-3 rounded-lg bg-green-50 px-3 py-2 text-sm text-green-800">Alert saved. Send a test below to prove your address answers.</p>}
      {configs.length === 0 ? <p className="mt-4 text-sm text-slate-500">No alerts set up. That is fine — this is optional, and everything works without one.</p> : configs.map((c) => (
        <div key={c.id} className="mt-3 rounded-lg bg-slate-50 px-3 py-2">
          <p className="break-all text-sm font-mono">{c.url}</p>
          <p className="mt-1 text-xs text-slate-500">{c.offerId ? (offers.find((o) => o.id === c.offerId)?.name ?? 'One offer') : 'All offers'} · {statusLabel(c)} · {c.isActive !== false ? 'On' : 'Paused'}</p>
          {testResult[c.id] && <p className="mt-1 text-sm text-slate-700">{testResult[c.id]}</p>}
          <p className="mt-2 flex flex-wrap gap-2">
            <button type="button" className="text-sm font-semibold text-amber-700" onClick={() => test(c)}>Send test</button>
            <button type="button" className="text-sm font-semibold text-amber-700" onClick={() => toggle(c)}>{c.isActive !== false ? 'Pause' : 'Resume'}</button>
            <button type="button" className="text-sm font-semibold text-red-700" onClick={() => remove(c)}>Delete</button>
          </p>
        </div>
      ))}
    </Card>
  )
}

export function AffiliateEarnings() {
  const { user } = useAuth()
  const isMember = !!user?.teamContext
  const { data: convs } = useLoad(() => getConversions(), [] as Conversion[])
  const { data: ledger } = useLoad(() => getLedgerEntries(), [] as CommissionLedgerEntry[])
  const { data: offers } = useLoad(() => getOffers(), [] as Offer[])
  const approved = convs.filter((c) => c.status === 'approved')
  const pending = convs.filter((c) => c.status === 'pending')
  return (
    <div className="space-y-4">
      {isMember && <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">Team totals — these are your whole team's numbers, not just yours.</p>}
      <div className="grid gap-4 sm:grid-cols-3">
        {/* M-05: earnings are ledger commission, not conversion payout sums. */}
        <Stat label="Approved earnings" icon="wallet" value={`$${(sumCommissions(approved, ledger, offers) + referralEarnings(ledger, user?.id)).toFixed(2)}`} sub={isMember ? 'Money from approved results — payouts go to your team head' : 'Money from approved results and referrals — this is what you can withdraw'} />
        <Stat label="Waiting for approval" value={`$${sumCommissions(pending, ledger, offers).toFixed(2)}`} sub="Results not confirmed yet — they pay nothing until approved" icon="clock" />
        <Stat label="Not paid" value={String(convs.filter((c) => c.status === 'rejected' || c.status === 'reversed').length)} sub="Results the advertiser did not approve" icon="alert" />
      </div>
      <Card title="Results">
        <StatsHint />
        {convs.length === 0 ? <><Empty text="No results yet." /><p className="text-center text-sm"><Link to="/app/affiliate/tracking-links" className="font-semibold text-amber-700">Make a tracking link for an offer, share it, and your sales and sign-ups will show up here →</Link></p></> : (
          <div className="overflow-x-auto"><table className="w-full min-w-[640px] text-sm">
            <thead><tr className="text-left text-slate-500"><th className="py-2" title="The day the result was recorded.">Date</th><th title="The offer the result came from.">Offer</th><th title="The commission for this result — from the ledger, not the sale value.">Commission</th><th title="Pending means waiting for review; approved means it earns; rejected or reversed means it pays nothing.">Status</th></tr></thead>
            {/* Walk audit 26 Nov 2026: show the offer name, not the bare UUID. */}
            <tbody>{convs.map((c) => <tr key={c.id} className="border-t border-slate-100"><td className="py-2">{c.createdAt.slice(0, 10)}</td><td>{offers.find((o) => o.id === c.offerId)?.name ?? 'Unknown offer'}</td><td>${conversionCommission(c, ledger, offers).toFixed(2)} {c.currency}</td><td>{c.status}</td></tr>)}</tbody>
          </table></div>
        )}
      </Card>
    </div>
  )
}

export const PAYOUT_METHOD_USDT = 'USDT (TRC20)'
export const PAYOUT_METHOD_BANK = 'Bank transfer'

export function AffiliatePayouts() {
  const { user } = useAuth()
  const [live, setLive] = useState<{ payouts: PayoutRequest[]; conversions: Conversion[]; method: string; wallet?: PayoutWallet; npPayouts: NpPayout[] } | null>(null)
  const [amount, setAmount] = useState('')
  const [requested, setRequested] = useState(false)
  const [error, setError] = useState('')
  const [walletAddress, setWalletAddress] = useState('')
  const [walletSaved, setWalletSaved] = useState(false)
  const [walletError, setWalletError] = useState('')
  const [walletBusy, setWalletBusy] = useState(false)
  // Bank transfer (second payout method, 27 Nov 2026, manual): the
  // affiliate picks the method per request; bank details are saved on
  // their account and snapshotted onto the request row at submit time.
  const [reqMethod, setReqMethod] = useState(PAYOUT_METHOD_USDT)
  const [bank, setBank] = useState<BankDetails>({})
  const [bankSaved, setBankSaved] = useState(false)
  const [bankError, setBankError] = useState('')
  const [bankBusy, setBankBusy] = useState(false)
  const { data: ledger } = useLoad(() => getLedgerEntries(), [] as CommissionLedgerEntry[])
  const { data: offers } = useLoad(() => getOffers(), [] as Offer[])
  // There is no network-settings table yet, so the published terms live
  // in lib/network-settings.ts as constants.
  const settings = NETWORK_SETTINGS
  useEffect(() => {
    Promise.all([getPayouts(), getConversions(), getMyAffiliateProfile(), getNpPayouts(), getBankDetails()]).then(([payouts, conversions, ap, npPayouts, savedBank]) => {
      setLive({ payouts, conversions, method: ap.paymentMethod ?? PAYOUT_METHOD_USDT, wallet: ap.payoutWallet, npPayouts })
      if (ap.paymentMethod === PAYOUT_METHOD_BANK) setReqMethod(PAYOUT_METHOD_BANK)
      if (ap.payoutWallet?.address) setWalletAddress(ap.payoutWallet.address)
      if (savedBank) setBank(savedBank)
    })
  }, [])
  const payouts = live?.payouts ?? []
  const conversions = live?.conversions ?? []
  // Match rows by owner id (the affiliate code is a display/tracking
  // identifier, not the row owner).
  const mine = payouts.filter((p) => p.affiliateId === user?.id)
  // M-05: the payoutable balance is ledger commission — summing
  // conversion payout would let a CPS affiliate request up to 10x
  // their real balance (sale value instead of commission).
  // Per-provider settlement (29 Nov 2026): the approved balance splits
  // by how fast the money reaches us — weekly for the fast providers,
  // up to a month for CJ-sourced and unverified offers
  // (offerPayoutSpeed, lib/payout-speed.ts). The total is the sum of
  // the two rounded buckets, so the breakdown always adds up.
  const approvedMine = conversions.filter((c) => c.affiliateId === user?.id && c.status === 'approved')
  const offerById = new Map(offers.map((o) => [o.id, o]))
  // Referral commission settles on the weekly cycle.
  const weeklyBalance = Math.round((sumCommissions(approvedMine.filter((c) => offerPayoutSpeed(offerById.get(c.offerId)?.landingUrl) === 'weekly'), ledger, offers) + referralEarnings(ledger, user?.id)) * 100) / 100
  const slowBalance = sumCommissions(approvedMine.filter((c) => offerPayoutSpeed(offerById.get(c.offerId)?.landingUrl) !== 'weekly'), ledger, offers)
  const approvedBalance = Math.round((weeklyBalance + slowBalance) * 100) / 100
  const bankValid = (d: BankDetails): string | null => {
    if (!d.accountHolder?.trim()) return 'Enter the account holder name.'
    if (!d.bankName?.trim()) return 'Enter the bank name.'
    if (!d.accountNumber?.trim()) return 'Enter the account number.'
    if (!d.country?.trim()) return 'Enter the country of the bank.'
    return null
  }
  const saveBank = async (e: FormEvent) => {
    e.preventDefault()
    const problem = bankValid(bank)
    if (problem) { setBankError(problem); return }
    setBankBusy(true)
    setBankError('')
    const r = await saveBankDetails(bank)
    setBankBusy(false)
    if (r.error) { setBankError(r.error); return }
    setBankSaved(true)
  }
  const request = async (e: FormEvent) => {
    e.preventDefault()
    const value = Number(amount)
    if (!Number.isFinite(value) || value <= 0) { setError('Enter an amount greater than 0.'); return }
    if (value < settings.minPayout) { setError(`Minimum payout is $${settings.minPayout.toFixed(2)} ${settings.defaultCurrency}.`); return }
    if (value > approvedBalance) { setError(`Amount exceeds your approved balance of $${approvedBalance.toFixed(2)}.`); return }
    let details: BankDetails | undefined
    if (reqMethod === PAYOUT_METHOD_BANK) {
      // Bank transfer is manual: the details are saved on the account
      // and snapshotted onto the request, so the admin reviews exactly
      // what was submitted.
      const problem = bankValid(bank)
      if (problem) { setError(`Add your bank details first — ${problem}`); return }
      details = { ...bank, currency: bank.currency?.trim() || settings.defaultCurrency }
      const s = await saveBankDetails(details)
      if (s.error) { setError(s.error); return }
      setBank(details)
      setBankSaved(true)
    }
    const r = await requestPayout(value, settings.defaultCurrency, reqMethod, details)
    if (r.error) { setError(r.error); return }
    trackEvent('payout_requested', { amount: value, currency: settings.defaultCurrency })
    const fresh = await getPayouts()
    setLive((prev) => (prev ? { ...prev, payouts: fresh } : prev))
    setAmount('')
    setError('')
    setRequested(true)
  }
  const saveWallet = async (e: FormEvent) => {
    e.preventDefault()
    const address = walletAddress.trim()
    if (!looksLikeTrc20(address)) { setWalletError('Enter a valid USDT TRC20 address (starts with T, 34 characters).'); return }
    setWalletBusy(true)
    setWalletError('')
    const v = await validatePayoutAddress(address, 'usdttrc20')
    if (v.error || v.valid === false) { setWalletBusy(false); setWalletError(v.error ?? 'This address was rejected. Check it and try again.'); return }
    const r = await savePayoutWallet({ currency: 'usdttrc20', address })
    setWalletBusy(false)
    if (r.error) { setWalletError(r.error); return }
    // PostHog wallet_added (27 Nov 2026): no address or value — the
    // wallet address itself must never leave the app in analytics.
    trackEvent('wallet_added')
    setLive((prev) => (prev ? { ...prev, wallet: { currency: 'usdttrc20', address } } : prev))
    setWalletSaved(true)
  }
  const npByRequest = new Map((live?.npPayouts ?? []).map((n) => [n.payoutRequestId, n]))
  // Payouts are handled by the team head: a member has no payout
  // wallet step and no payout of their own to request. The page is
  // hidden from member navigation; a direct URL opens the dashboard
  // with a plain message instead.
  if (user?.teamContext) return <Navigate to="/app/affiliate" replace state={{ notice: 'Payouts are handled by your team head.' }} />
  return (
    <div className="space-y-4">
      <p className="rounded-lg bg-slate-50 px-3 py-2 text-sm text-slate-600">How you get paid: in USDT on TRON (TRC20), to the wallet below — or by bank transfer, which we pay by hand after checking your details. Minimum payout ${settings.minPayout.toFixed(2)}. Payouts go out weekly after review. VPN and software offers can take up to a month after they become payable, because the advertiser pays us late. Approved money becomes payable 30 days after the end of the month it was approved (Net-30).</p>
      <div className="grid gap-4 sm:grid-cols-2">
        <Stat label="Approved balance" icon="banknote" value={`$${approvedBalance.toFixed(2)}`} sub="Money from approved results — this is what you can withdraw" />
        <Stat label="Minimum payout" icon="banknote" value={`$${settings.minPayout.toFixed(2)} ${settings.defaultCurrency}`} sub="You can withdraw once your approved balance reaches this" />
      </div>
      {approvedBalance > 0 && (
        <p className="text-sm text-slate-600">Of your ${approvedBalance.toFixed(2)} approved balance, ${weeklyBalance.toFixed(2)} is paid weekly and ${slowBalance.toFixed(2)} can take up to a month after it becomes payable (VPN and software offers — the advertiser pays us late).</p>
      )}
      {(
        <Card title="Payout wallet (crypto)">
          <form onSubmit={saveWallet} className="flex gap-2">
            <input className={inputCls} type="text" placeholder="USDT TRC20 address (starts with T)" aria-label="USDT TRC20 address" value={walletAddress} onChange={(e) => setWalletAddress(e.target.value)} />
            <button className={btnCls} disabled={walletBusy}>{walletBusy ? 'Checking…' : 'Save wallet'}</button>
          </form>
          {walletError && <p className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{walletError}</p>}
          {walletSaved && <p className="mt-3 rounded-lg bg-green-50 px-3 py-2 text-sm text-green-800">Wallet saved and verified.</p>}
          <p className="mt-3 text-xs text-slate-400">Payouts are sent in USDT on TRON (TRC20) to this address. We check the address before it is saved — a wrong address means the payout cannot be sent. {live?.wallet?.address ? `Saved: ${live.wallet.address}` : 'No wallet saved yet — add one before requesting a payout.'}</p>
        </Card>
      )}
      {reqMethod === PAYOUT_METHOD_BANK && (
        <Card title="Bank details">
          <form onSubmit={saveBank} className="grid gap-2 sm:grid-cols-2">
            <input className={inputCls} type="text" placeholder="Account holder name" aria-label="Account holder name" value={bank.accountHolder ?? ''} onChange={(e) => setBank((b) => ({ ...b, accountHolder: e.target.value }))} />
            <input className={inputCls} type="text" placeholder="Bank name" aria-label="Bank name" value={bank.bankName ?? ''} onChange={(e) => setBank((b) => ({ ...b, bankName: e.target.value }))} />
            <input className={inputCls} type="text" placeholder="Account number" aria-label="Account number" value={bank.accountNumber ?? ''} onChange={(e) => setBank((b) => ({ ...b, accountNumber: e.target.value }))} />
            <input className={inputCls} type="text" placeholder="Branch" aria-label="Branch" value={bank.branch ?? ''} onChange={(e) => setBank((b) => ({ ...b, branch: e.target.value }))} />
            <input className={inputCls} type="text" placeholder="Routing / SWIFT / IFSC" aria-label="Routing, SWIFT or IFSC" value={bank.routing ?? ''} onChange={(e) => setBank((b) => ({ ...b, routing: e.target.value }))} />
            <input className={inputCls} type="text" placeholder="Country" aria-label="Country" value={bank.country ?? ''} onChange={(e) => setBank((b) => ({ ...b, country: e.target.value }))} />
            <input className={inputCls} type="text" placeholder="Currency (USD)" aria-label="Currency" value={bank.currency ?? ''} onChange={(e) => setBank((b) => ({ ...b, currency: e.target.value }))} />
            <button className={btnCls} disabled={bankBusy}>{bankBusy ? 'Saving…' : 'Save bank details'}</button>
          </form>
          {bankError && <p className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{bankError}</p>}
          {bankSaved && <p className="mt-3 rounded-lg bg-green-50 px-3 py-2 text-sm text-green-800">Bank details saved.</p>}
          <p className="mt-3 text-xs text-slate-400">Bank transfers are paid by hand after we check your details — no automatic transfer. Your details are saved on your account and sent with each bank-transfer request.</p>
        </Card>
      )}
      <Card title="Request a payout">
        <fieldset className="mb-3 flex flex-wrap gap-4 text-sm">
          <legend className="sr-only">Payout method</legend>
          <label className="flex cursor-pointer items-center gap-2">
            <input type="radio" name="payout-method" checked={reqMethod === PAYOUT_METHOD_USDT} onChange={() => setReqMethod(PAYOUT_METHOD_USDT)} />
            USDT (TRC20)
          </label>
          <label className="flex cursor-pointer items-center gap-2">
            <input type="radio" name="payout-method" checked={reqMethod === PAYOUT_METHOD_BANK} onChange={() => setReqMethod(PAYOUT_METHOD_BANK)} />
            Bank transfer
          </label>
        </fieldset>
        <form onSubmit={request} className="flex gap-2">
          <input className={inputCls} type="number" min="0" step="0.01" placeholder={`Amount (${settings.defaultCurrency})`} aria-label={`Amount (${settings.defaultCurrency})`} value={amount} onChange={(e) => setAmount(e.target.value)} />
          <button className={btnCls}>Request payout</button>
        </form>
        {error && <p className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
        {requested && <p className="mt-3 rounded-lg bg-green-50 px-3 py-2 text-sm text-green-800">Payout request submitted for review.</p>}
        <p className="mt-3 text-xs text-slate-400">Payouts are calculated from approved commissions in the ledger and paid in USDT (TRC20) or by bank transfer. Approved commissions become payable Net-30 — 30 days after the end of the month in which they were approved. Requests are reviewed by the network admin and paid weekly — VPN and software offers can take up to a month after they become payable.</p>
      </Card>
      <Card title="Payout history">
        {mine.length === 0 ? <><Empty text="No payouts yet." /><p className="text-center text-sm text-slate-500">Once your approved balance reaches ${settings.minPayout.toFixed(2)} and your wallet above is saved, you can request your first payout.</p></> : (
          <div className="overflow-x-auto"><table className="w-full min-w-[640px] text-sm">
            <thead><tr className="text-left text-slate-500"><th className="py-2">Date</th><th>Amount</th><th>Method</th><th>Status</th><th>Payment status</th></tr></thead>
            <tbody>{mine.map((p) => { const np = npByRequest.get(p.id); return (
              <tr key={p.id} className="border-t border-slate-100"><td className="py-2">{p.createdAt.slice(0, 10)}</td><td>${p.amount.toFixed(2)} {p.currency}</td><td>{p.method ?? '—'}</td><td>{p.status}</td><td>{np ? `${np.currency} · ${np.status}` : '—'}</td></tr>
            ) })}</tbody>
          </table></div>
        )}
      </Card>
    </div>
  )
}

export function AffiliateProfile() {
  const { user } = useAuth()
  const isMember = !!user?.teamContext
  // A member stays pending by design and is not waiting for any
  // review — saying so is the defect this fixes.
  const statusPlain = isMember
    ? "On your team head's team — no approval wait"
    : user?.status === 'approved' ? 'Approved' : user?.status === 'pending' ? 'Waiting for review' : user?.status === 'rejected' ? 'Not approved' : user?.status ?? '—'
  return (
    <div className="space-y-4">
    <Card title="Profile">
      <dl className="text-sm">
        <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-slate-100 py-3 first:pt-0">
          <dt className="text-slate-500">Name</dt><dd className="font-semibold text-slate-900">{user?.fullName ?? '—'}</dd>
        </div>
        <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-slate-100 py-3">
          <dt className="text-slate-500">Email</dt><dd className="break-all font-semibold text-slate-900">{user?.email}</dd>
        </div>
        <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-slate-100 py-3">
          <dt className="text-slate-500">Account type</dt><dd className="font-semibold text-slate-900">{isMember ? 'Team member' : user?.role === 'affiliate' ? 'Affiliate' : user?.role === 'advertiser' ? 'Advertiser' : user?.role ?? '—'}</dd>
        </div>
        {isMember && (
          <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-slate-100 py-3">
            <dt className="text-slate-500">Team head</dt><dd className="break-all font-semibold text-slate-900">{user?.teamContext?.parentEmail ?? '—'}</dd>
          </div>
        )}
        <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-slate-100 py-3">
          <dt className="text-slate-500">Approval status</dt><dd className="font-semibold text-slate-900">{statusPlain}</dd>
        </div>
        <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-slate-100 py-3">
          <dt className="text-slate-500">{isMember ? "Your team head's code" : 'Your affiliate code'}</dt><dd className="font-mono font-semibold text-slate-900">{isMember ? (user?.teamContext?.parentCode ?? '—') : (user?.affiliateCode ?? '—')}</dd>
        </div>
      </dl>
      <p className="mt-3 text-xs text-slate-500">{isMember ? "This is your team head's code — it is inside every tracking link you make." : 'This code is inside every tracking link you make — it is how clicks and results are counted as yours.'}</p>
      <Link to="/onboarding" className={`${btnCls} mt-4 inline-block`}>Edit onboarding details →</Link>
    </Card>
    <AffiliateApiKeys />
    <AffiliateTelegramLink />
    <MyDocumentRequests />
    </div>
  )
}

/** Telegram bot link (migration 044): shows the one-time code that links
 *  this account to @Affilayer_Bot. The code lasts 15 minutes and works
 *  once; the bot then shows the affiliate's own balance, live offers and
 *  takes messages to the team. Team members do not get a card — their
 *  results are paid to their team head. */
function AffiliateTelegramLink() {
  const { user } = useAuth()
  const [status, setStatus] = useState<{ linked: boolean; linkedAt?: string }>({ linked: false })
  const [code, setCode] = useState('')
  const [expiresAt, setExpiresAt] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  useEffect(() => { getTelegramLinkStatus().then(setStatus) }, [])
  if (user?.teamContext) return null
  const makeCode = async () => {
    setLoading(true)
    setError('')
    const r = await createTelegramLinkCode()
    setLoading(false)
    if (r.error || !r.code) { setError(r.error ?? 'Could not make a code — try again.'); return }
    setCode(r.code)
    setExpiresAt(r.expiresAt ?? '')
  }
  return (
    <Card title="Telegram activation">
      {status.linked ? (
        <p className="text-sm text-slate-600">Your Telegram account is linked — <a href="https://t.me/Affilayer_Bot" target="_blank" rel="noreferrer" className="font-semibold text-amber-700">@Affilayer_Bot</a> can show your balance, live offers and take messages to the team. Follow updates on the <a href="https://t.me/Affilayer" target="_blank" rel="noreferrer" className="font-semibold text-amber-700">@Affilayer channel</a>. Send /unlink to the bot any time to disconnect it.</p>
      ) : (
        <>
          <p className="text-sm text-slate-600">Link Telegram for activation help: check your balance, see live offers and message the team from <a href="https://t.me/Affilayer_Bot" target="_blank" rel="noreferrer" className="font-semibold text-amber-700">@Affilayer_Bot</a>. Updates are posted on the <a href="https://t.me/Affilayer" target="_blank" rel="noreferrer" className="font-semibold text-amber-700">@Affilayer channel</a>.</p>
          {code ? (
            <>
              <p className="mt-3 text-sm font-semibold text-slate-900">Your one-time code</p>
              <p className="mt-1 break-all rounded-lg bg-slate-50 px-3 py-2 font-mono text-lg text-slate-900">{code}</p>
              <p className="mt-1 text-xs text-slate-500">Use it once within 15 minutes{expiresAt ? ` (until ${new Date(expiresAt).toLocaleTimeString()})` : ''}.</p>
              <p className="mt-3 text-sm text-slate-600">Open Telegram, find <span className="font-semibold text-slate-900">@Affilayer_Bot</span> and send:</p>
              <p className="mt-1 break-all rounded-lg bg-slate-50 px-3 py-2 font-mono text-sm text-slate-900">/start {code}</p>
              <CopyButton text={`/start ${code}`} label="Copy /start command" className="mt-3" />
              <p className="mt-3 text-sm"><button type="button" className="font-semibold text-amber-700" onClick={makeCode}>Get a fresh code →</button></p>
            </>
          ) : (
            <button type="button" className={`${btnCls} mt-3`} onClick={makeCode} disabled={loading}>{loading ? 'Making your code…' : 'Get a link code'}</button>
          )}
          {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
        </>
      )}
    </Card>
  )
}

/** Phase 3.5 — the affiliate's own read-only API keys. The raw key is
 *  shown once, right after creation, and never again — only its
 *  first characters are stored for display. A key reads only this
 *  account's own clicks, results and approved revenue. */
export function AffiliateApiKeys() {
  const { user } = useAuth()
  const [keys, setKeys] = useState<ApiKey[]>([])
  const [name, setName] = useState('')
  const [newKey, setNewKey] = useState('')
  const [error, setError] = useState('')
  const reload = () => getApiKeys().then(setKeys)
  useEffect(() => { reload() }, [])
  const create = async (e: FormEvent) => {
    e.preventDefault()
    const r = await createApiKey(name.trim() || 'API key')
    if (r.error || !r.key) { setError(r.error ?? 'The key was not created.'); return }
    setError('')
    setNewKey(r.key)
    setName('')
    reload()
  }
  const revoke = async (k: ApiKey) => {
    const r = await revokeApiKey(k.id)
    if (r.error) { setError(r.error); return }
    reload()
  }
  if (user?.teamContext) return null
  return (
    <Card title="API access">
      <p className="mb-3 text-sm text-slate-500">A key lets your own tools read your numbers — your clicks, results and approved revenue. It can only read, never change anything, and only your own account. Keep it secret like a password.</p>
      {newKey && (
        <p className="mb-3 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">
          Your new key — copy it now, it will never be shown again: <span className="break-all font-mono font-semibold">{newKey}</span>
        </p>
      )}
      {error && <p className="mb-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
      <form onSubmit={create} className="flex flex-wrap gap-2">
        <input className={`${inputCls} min-w-48 flex-1`} placeholder="Key name, e.g. My dashboard" aria-label="API key name" value={name} onChange={(e) => setName(e.target.value)} />
        <button className={btnCls}>Create key</button>
      </form>
      {keys.length === 0 ? <p className="mt-4 text-sm text-slate-500">No keys yet.</p> : keys.map((k) => (
        <div key={k.id} className="mt-3 rounded-lg bg-slate-50 px-3 py-2">
          <p className="text-sm font-semibold">{k.name} <span className="font-mono font-normal text-slate-500">{k.keyPrefix}…</span></p>
          <p className="text-xs text-slate-500">Created {k.createdAt.slice(0, 10)}{k.lastUsedAt ? ` · Last used ${k.lastUsedAt.slice(0, 10)}` : ' · Never used'}{k.revokedAt ? ' · Revoked' : ''}</p>
          {!k.revokedAt && <button type="button" className="mt-1 text-sm font-semibold text-red-700" onClick={() => revoke(k)}>Revoke</button>}
        </div>
      ))}
      <p className="mt-3 text-xs text-slate-500">Send the key as an Authorization header: Bearer afk_… — see the API guide for the two addresses (offers and stats).</p>
    </Card>
  )
}

/** In-app FAQ (Phase 1.1 + 1.2): the same answers as the public FAQ
 *  page, from the same source (FAQ_GROUPS in lib/faq-data.ts), so
 *  the two can never drift apart. Payout terms up front, in plain
 *  words: Net-30, $50 minimum, USDT (TRC20) or bank transfer,
 *  manual and admin-approved, no fee on either method. */
export function AffiliateFaq() {
  return (
    <div className="space-y-4">
      <Card title="Getting paid — the short version">
        <p className="text-sm leading-relaxed text-slate-600">
          Payouts are manual and admin-approved. Approved commissions become payable 30 days after the end of the
          month they were approved in — that is Net-30. Once your payable balance passes $50, request a payout
          from the Payouts page, in USDT (TRC20) or by bank transfer. Payouts go out weekly. VPN and software offers can take up to a month after they become payable. AffiLayer charges no fee on either method.
        </p>
        <div className="mt-3 flex flex-wrap gap-3">
          <Link to="/app/affiliate/payouts" className={`${btnCls} inline-block`}>Go to Payouts →</Link>
          <Link to="/app/affiliate/earnings" className="inline-block rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700">See your earnings →</Link>
        </div>
      </Card>
      {FAQ_GROUPS.map((g) => (
        <section key={g.group}>
          <h2 className="mb-2 text-lg font-bold text-slate-900">{g.group}</h2>
          <div className="space-y-3">
            {g.items.map((item) => (
              <details key={item.q} className="rounded-xl bg-white p-4 text-slate-900 shadow-sm">
                <summary className="cursor-pointer font-semibold">{item.q}</summary>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">{item.a}</p>
              </details>
            ))}
          </div>
        </section>
      ))}
      <Card title="Still stuck?">
        <p className="text-sm leading-relaxed text-slate-600">Open a ticket and a person will answer — describe what you tried and what you saw.</p>
        <Link to="/app/affiliate/tickets" className="mt-3 inline-block rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700">Open a ticket →</Link>
      </Card>
    </div>
  )
}

export function AffiliateTickets() {
  const [tickets, setTickets] = useState<SupportTicket[]>([])
  const [subject, setSubject] = useState('')
  const [message, setMessage] = useState('')
  const [sent, setSent] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => { getTickets().then(setTickets) }, [])
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const r = await createTicket(subject.trim(), message.trim())
    if (r.error) { setError(r.error); return }
    setSent(true)
    setSubject('')
    setMessage('')
    getTickets().then(setTickets)
  }
  return (
    <div className="space-y-4">
      {/* New-System Phase 1 (1.1 + 1.5): the same live presence state
          as the dashboard — offline means "leave a message", and the
          form below is that message. */}
      <Card title="Support">
        <SupportPresence />
      </Card>
      <Card title="Message the team">
        <form onSubmit={submit} className="space-y-3">
          <input className={`${inputCls} w-full`} placeholder="Subject" aria-label="Subject" required value={subject} onChange={(e) => setSubject(e.target.value)} />
          <textarea className={`${inputCls} w-full`} rows={4} placeholder="Describe the issue…" aria-label="Describe the issue" required value={message} onChange={(e) => setMessage(e.target.value)} />
          {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
          <button className={btnCls}>Submit ticket</button>
        </form>
        {sent && <p className="mt-3 rounded-lg bg-green-50 px-3 py-2 text-sm text-green-800">Ticket submitted.</p>}
        <p className="mt-3 flex items-center gap-2 text-sm text-slate-600">
          <Icon name="telegram" className="h-4 w-4" />
          Need a faster reply? Message the support admin on Telegram:{' '}
          <a href="https://t.me/teefop" target="_blank" rel="noreferrer" className="font-semibold text-amber-600 underline">@teefop</a>
        </p>
      </Card>
      <Card title="My tickets">
        {tickets.length === 0 ? <Empty text="No messages yet. If something is unclear or broken, send us a message — we reply by email." /> : tickets.map((t) => (
          <div key={t.id} className="border-b border-slate-100 py-2 text-sm last:border-0">
            <p className="font-medium">{t.subject} <span className="ml-2 text-slate-500">· {t.status}</span></p>
            <p className="text-slate-600">{t.message}</p>
          </div>
        ))}
      </Card>
    </div>
  )
}

/** Team sub-panel (design 2026-11-26 §6). Two views, one route:
 *  - Parent (no team context): invite by email, members table with
 *    Remove, pending invites table with Cancel invite.
 *  - Member (has a team context): read-only banner + Leave team.
 *  No demo data: every row comes from the team_invites /
 *  affiliate_profiles reads in lib/data.ts, which fail closed (empty)
 *  until migration 030 is applied. */
export function AffiliateTeam() {
  const { user, refreshTeamContext } = useAuth()
  const navigate = useNavigate()
  const isMember = !!user?.teamContext
  const [members, setMembers] = useState<TeamMember[]>([])
  const [invites, setInvites] = useState<TeamInvite[]>([])
  const [email, setEmail] = useState('')
  const [inviteUrl, setInviteUrl] = useState('')
  const [inviteNote, setInviteNote] = useState('')
  const [copied, setCopied] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [leaving, setLeaving] = useState(false)
  // Leaving is destructive and cannot be undone by the member — the
  // first click only asks, the second click actually leaves.
  const [confirmLeave, setConfirmLeave] = useState(false)
  const [loaded, setLoaded] = useState(false)
  const load = () => {
    Promise.all([getMyTeamMembers().then(setMembers), getMyTeamInvites().then(setInvites)])
      .then(() => setLoaded(true))
  }
  useEffect(load, [])
  const pending = invites.filter((i) => i.status === 'pending')
  // The copyable link for the last invite sent — the one just sent
  // this visit, else the newest invite still waiting for a reply.
  const lastInviteUrl = inviteUrl || pending[0]?.inviteUrl || ''

  const sendInvite = async (e: FormEvent) => {
    e.preventDefault()
    const address = email.trim()
    if (!address) return
    setBusy(true)
    setError('')
    setInviteNote('')
    const r = await inviteTeamMember(address)
    setBusy(false)
    if (r.error) { setError(r.error); return }
    if (r.inviteUrl) setInviteUrl(r.inviteUrl)
    if (r.emailSent === false) setInviteNote(r.emailNote ?? 'Email not sent — share the invite link directly.')
    setEmail('')
    setCopied(false)
    load()
  }

  const remove = async (m: TeamMember) => {
    const r = await removeTeamMember(m.id)
    if (r.error) { setError(r.error); return }
    load()
  }

  const cancel = async (inv: TeamInvite) => {
    const r = await cancelTeamInvite(inv.id)
    if (r.error) { setError(r.error); return }
    load()
  }

  const leave = async () => {
    setLeaving(true)
    setError('')
    const r = await leaveTeam()
    setLeaving(false)
    if (r.error) { setError(r.error); return }
    await refreshTeamContext()
    navigate('/pending')
  }

  if (isMember && user?.teamContext) {
    return (
      <Card title="Your team">
        <div className="space-y-3">
          <div className="flex items-start gap-3 rounded-xl border border-slate-100 px-3 py-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#1e1b4b] to-[#294ffc] text-white"><Icon name="users" className="h-5 w-5" /></span>
            <div className="min-w-0">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Team head</p>
              <p className="break-all text-sm font-semibold text-slate-900">{user.teamContext.parentEmail}</p>
              <p className="text-xs text-slate-500">Team code: <span className="font-mono">{user.teamContext.parentCode}</span></p>
            </div>
          </div>
          <div className="flex items-start gap-3 rounded-xl border border-slate-100 px-3 py-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-700"><Icon name="user" className="h-5 w-5" /></span>
            <div className="min-w-0">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">You</p>
              <p className="break-all text-sm font-semibold text-slate-900">{user.email}</p>
              <p className="text-xs text-slate-500">Team member</p>
            </div>
          </div>
          <p className="text-sm leading-relaxed text-slate-600">Your links earn for the team — payouts go to your team head.</p>
        </div>
        <div className="mt-4 border-t border-slate-100 pt-4">
          {!confirmLeave ? (
            <button className="rounded-lg border border-red-300 px-4 py-2.5 text-sm font-semibold text-red-700" onClick={() => setConfirmLeave(true)}>Leave team</button>
          ) : (
            <div className="rounded-lg bg-amber-50 px-3 py-3">
              <p className="text-sm font-semibold text-slate-900">Leave this team?</p>
              <p className="mt-1 text-sm text-amber-800">You'll lose access to the team's dashboard. Your account stays pending.</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <button className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white" onClick={leave} disabled={leaving}>{leaving ? 'Leaving…' : 'Yes, leave the team'}</button>
                <button className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700" onClick={() => setConfirmLeave(false)}>Stay on the team</button>
              </div>
            </div>
          )}
          {error && <p className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
        </div>
      </Card>
    )
  }

  return (
    <div className="space-y-4">
      <Card title="Your team">
        <p className="text-sm text-slate-600">People on your team use your tracking links. Every click and every payout stays with you — your team members cannot see or change your payout wallet.</p>
        <form onSubmit={sendInvite} className="mt-4 flex gap-2">
          <input className={`${inputCls} flex-1`} type="email" required placeholder="Email address" aria-label="Email address" value={email} onChange={(e) => setEmail(e.target.value)} />
          <button className={btnCls} disabled={busy}>{busy ? 'Sending…' : 'Send invite'}</button>
        </form>
        {error && <p className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
        {lastInviteUrl && (
          <div className="mt-3 rounded-lg bg-slate-50 p-3">
            <p className="text-sm font-medium">Invite link (share it anywhere):</p>
            <p className="break-all text-sm font-mono">{lastInviteUrl}</p>
            <button className={`${btnCls} mt-3`} onClick={() => { navigator.clipboard?.writeText(lastInviteUrl).catch(() => undefined); setCopied(true) }}>{copied ? 'Copied' : 'Copy'}</button>
            {inviteNote && <p className="mt-2 text-xs text-slate-500">{inviteNote}</p>}
          </div>
        )}
      </Card>
      <Card title={`Team members (${loaded ? members.length : '…'})`}>
        {!loaded ? <p className="text-sm text-slate-500">Loading team…</p> : members.length === 0 ? <Empty text="No team members yet. Invite someone above — they join with one click." /> : (
          <div className="overflow-x-auto"><table className="w-full min-w-[420px] text-sm">
            <thead><tr className="text-left text-slate-500"><th className="py-2">Email</th><th>Date added</th><th /></tr></thead>
            <tbody>{members.map((m) => (
              <tr key={m.id} className="border-t border-slate-100">
                <td className="break-all py-2 font-medium">{m.email}{m.fullName ? <span className="ml-2 text-slate-500">· {m.fullName}</span> : ''}</td>
                <td>{m.dateAdded || '—'}</td>
                <td className="whitespace-nowrap pl-4 text-right"><button className="font-semibold text-red-700" onClick={() => remove(m)}>Remove</button></td>
              </tr>
            ))}</tbody>
          </table></div>
        )}
      </Card>
      <Card title={`Waiting for a reply (${loaded ? pending.length : '…'})`}>
        {!loaded ? <p className="text-sm text-slate-500">Loading team…</p> : pending.length === 0 ? <Empty text="No invites waiting for a reply." /> : (
          <div className="overflow-x-auto"><table className="w-full min-w-[420px] text-sm">
            <thead><tr className="text-left text-slate-500"><th className="py-2">Email</th><th>Sent</th><th /></tr></thead>
            <tbody>{pending.map((inv) => (
              <tr key={inv.id} className="border-t border-slate-100">
                <td className="break-all py-2 font-medium">{inv.email}</td>
                <td>{inv.createdAt.slice(0, 10)}</td>
                <td className="whitespace-nowrap pl-4 text-right"><button className="font-semibold text-red-700" onClick={() => cancel(inv)}>Cancel invite</button></td>
              </tr>
            ))}</tbody>
          </table></div>
        )}
      </Card>
    </div>
  )
}
