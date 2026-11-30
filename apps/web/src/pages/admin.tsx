import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { Card, Empty, Stat } from '../components/layout'
import { BarChart } from '../components/charts'
import { buildDailyClickSeries, conversionCommission, createAnnouncement, createCompetition, creditDepositManually, decideConversion, decideHeldConversion, decidePayout, decideProfile, firePostbacksForConversion, getAllAnnouncements, getAllDeposits, getAllDocumentRequests, getAllDomains, getAuditLogs, getAutoApprovalChecks, getAutoApprovalSettings, getCampaigns, getCanViewFinancialInfo, getClicks, getCompetitions, getConversions, getEmailEngineFailures, getFraudReviewDecisions, getLatestWeeklyReport, getLedgerEntries, getNpPayouts, getOffers, getOnboardingFunnel, getOpsSwitches, getPayouts, getProfiles, getReconciliations, getReferralSettings, getStaffPermissions, getStats, getSupportAvailability, getSupportMessages, getTeamSummary, getTickets, offerOptionLabel, offerPayoutLabel, recordProviderCredit, releasePayoutReservation, requestDocument, reverseConversion, runAutoApprovalCheck, sendSupportMessage, setAnnouncementPublished, setAutoApproveEnabled, setCompetitionStatus, setDocumentRequestStatus, setDomainStatus, setOpsSwitch, setReconciliationStatus, setReferralRate, setStaffFinancialPermission, setSupportAvailability, updateOfferStatus } from '../lib/data'
import { listLinkDeliveries, retryLinkDelivery } from '../lib/data'
import type { Announcement, AuditLogEntry, AutoApprovalCheck, AutoApprovalSettings, Competition, EmailEngineFailure, FraudReviewDecision, KycDocumentRequest, OnboardingFunnel, OpsSwitch, OpsSwitchKey, ProviderReconciliation, SupportMessage, TrackingDomain, WeeklyReport } from '../lib/data'
import { FUNNEL_TARGET } from '../lib/data'
import type { LinkDelivery } from '../lib/data'
import { executePayout, getCustodyBalance, refreshPayoutStatus, verifyPayout } from '../lib/payments'
import { NETWORK_SETTINGS } from '../lib/network-settings'
import { supabase } from '../lib/supabase'
import { detectFraudSignals, ledgerTransition } from '@affilayer/shared'
import { useAuth } from '../lib/auth'
import type { AdvertiserDeposit, Campaign, CommissionLedgerEntry, Conversion, NpPayout, Offer, PayoutRequest, Profile, SupportTicket } from '../lib/types'

const inputCls = 'rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900'
const btnCls = 'rounded-lg bg-gradient-to-r from-amber-600 via-amber-500 to-amber-400 px-3 py-2.5 text-sm font-semibold text-[#0B1220] disabled:opacity-50'
const ghostCls = 'rounded-lg border border-slate-300 px-3 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50'
const dangerCls = 'rounded-lg border border-red-300 px-3 py-2.5 text-sm font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50'

export function AdminOverview() {
  const [stats, setStats] = useState({ clicks: 0, conversions: 0, approved: 0, pending: 0, revenue: 0 })
  const [dailyClicks, setDailyClicks] = useState(() => buildDailyClickSeries([]))
  const [profiles, setProfiles] = useState<Profile[]>([])
  // Chart reads the same click rows the Clicks counter counts
  // (getStats -> getClicks), bucketed per UTC day, zero-filled.
  useEffect(() => {
    getStats().then(setStats)
    getClicks().then((clicks) => setDailyClicks(buildDailyClickSeries(clicks)))
    getProfiles().then(setProfiles)
  }, [])
  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Stat label="Users" value={String(profiles.length)} icon="users" />
        <Stat label="Clicks" value={String(stats.clicks)} icon="chart" />
        <Stat label="Conversions" value={String(stats.conversions)} icon="check" />
        <Stat label="Pending conversions" value={String(stats.pending)} icon="clock" />
      </div>
      <Card title="Clicks — last 7 days"><BarChart data={dailyClicks} /></Card>
      <p className="text-sm"><Link to="/app/admin/funnel" className="font-semibold text-amber-700">200 funnel — who is onboarded and who is stuck →</Link></p>
    </div>
  )
}

/** New-System Phase 5 (5.2): the 200 funnel — admin only.
 *
 *  "X of 200 onboarded" counts affiliates in the cohort who reached the
 *  final step: a first real result. The cohort is affiliates who signed
 *  up on or after 29 November 2026, the day the system was approved.
 *  There is no deadline — none was set — so no date or projection
 *  appears anywhere here. Every count is a live query (see
 *  getOnboardingFunnel); a zero is a real zero. */
export function AdminFunnel() {
  const [funnel, setFunnel] = useState<OnboardingFunnel | null>(null)
  const load = () => { setFunnel(null); getOnboardingFunnel().then(setFunnel) }
  useEffect(() => { load() }, [])
  if (!funnel) return <p className="py-6 text-center text-sm text-slate-500">Loading the funnel…</p>
  const { cohortSize, onboarded, steps, stuck } = funnel
  return (
    <div className="space-y-4">
      <Card title="200 funnel">
        <p className="text-4xl font-extrabold text-slate-900">{onboarded} of {FUNNEL_TARGET} onboarded</p>
        <p className="mt-2 text-sm text-slate-600">
          Onboarded means reached the final step: a first real result. Cohort: {cohortSize} {cohortSize === 1 ? 'affiliate' : 'affiliates'} who signed up on or after 29 November 2026, the day the system was approved. There is no deadline.
        </p>
        <div className="mt-4 space-y-3">
          {steps.map((s) => (
            <div key={s.key}>
              <div className="flex items-baseline justify-between gap-2 text-sm">
                <span className="font-semibold text-slate-900">{s.label}</span>
                <span className="text-slate-600">{s.count} of {cohortSize}</span>
              </div>
              <div className="mt-1 h-2 overflow-hidden rounded-full bg-slate-100">
                <div className="h-full rounded-full bg-amber-500" style={{ width: `${cohortSize === 0 ? 0 : Math.round((s.count / cohortSize) * 100)}%` }} />
              </div>
            </div>
          ))}
        </div>
        <p className="mt-4 text-xs text-slate-500">
          Counts are live: confirmation from the profile record, approval from the profile status, link readiness from the delivery record, clicks from real browser visits only, results from waiting or approved conversions.
        </p>
      </Card>
      <Card title="Who is stuck where">
        {stuck.length === 0 ? (
          <Empty text={cohortSize === 0 ? 'No signups in the cohort yet.' : 'Nobody is stuck — everyone in the cohort reached their first result.'} />
        ) : (
          <>
            <p className="mb-3 text-sm text-slate-600">Days stuck counts whole days since the affiliate reached this step.</p>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[560px] text-sm">
                <thead><tr className="text-left text-slate-500"><th className="py-2">Email</th><th>Stuck at</th><th>Days stuck</th><th>Signed up</th></tr></thead>
                <tbody>
                  {stuck.map((row) => (
                    <tr key={row.profileId} className="border-t border-slate-100">
                      <td className="py-2">{row.email}</td>
                      <td>{row.currentStepLabel}</td>
                      <td>{row.daysStuck}</td>
                      <td>{row.signedUpAt.slice(0, 10)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
        <button type="button" className={`${ghostCls} mt-4`} onClick={load}>Refresh</button>
      </Card>
    </div>
  )
}

function ProfilesTable({ filter, showTeam }: { filter?: (p: Profile) => boolean; showTeam?: boolean }) {
  const [profiles, setProfiles] = useState<Profile[]>([])
  const [team, setTeam] = useState<Map<string, { memberCount: number; parentId?: string; parentEmail?: string }>>(new Map())
  useEffect(() => { getProfiles().then(setProfiles) }, [])
  useEffect(() => { if (showTeam) getTeamSummary().then(setTeam) }, [showTeam])
  const list = filter ? profiles.filter(filter) : profiles
  const teamLabel = (p: Profile) => {
    const t = team.get(p.id)
    if (!t) return '—'
    if (t.parentEmail) return `On team: ${t.parentEmail}`
    if (t.memberCount > 0) return `Team: ${t.memberCount} member${t.memberCount === 1 ? '' : 's'}`
    return '—'
  }
  return (
    <Card title="Users">
      {list.length === 0 ? <Empty text="No users match." /> : (
        <div className="overflow-x-auto"><table className="w-full min-w-[640px] text-sm">
          <thead><tr className="text-left text-slate-500"><th className="py-2">Name</th><th>Email</th><th>Role</th><th>Status</th>{showTeam && <th>Team</th>}</tr></thead>
          <tbody>{list.map((p) => <tr key={p.id} className="border-t border-slate-100"><td className="py-2">{p.fullName ?? '—'}</td><td>{p.email}</td><td>{p.role}</td><td>{p.status}</td>{showTeam && <td>{teamLabel(p)}</td>}</tr>)}</tbody>
        </table></div>
      )}
      <p className="mt-3 text-xs text-slate-500">Approvals, rejections and suspensions are handled in Compliance → KYC review. This table is read-only.</p>
    </Card>
  )
}

export function AdminUsers() { return <ProfilesTable /> }

/** New-System Phase 6 (6.1): the one admin alerts surface. Four
 *  categories, every count a live query — no invented numbers, and a
 *  zero says so plainly. Each alert links to the place that resolves
 *  it: failed link setups and flagged signups to Compliance (the Link
 *  setup card and the flagged queue live there), held conversions to
 *  the Hold queue. Email failures have no retry button: a failed send
 *  is never marked sent, so the next bridge run retries it on its
 *  own — the card says that, and links to the Weekly report, which
 *  carries the email-engine summary. */
export function AdminAlerts() {
  const [profiles, setProfiles] = useState<Profile[]>([])
  const [checks, setChecks] = useState<AutoApprovalCheck[]>([])
  const [deliveries, setDeliveries] = useState<LinkDelivery[]>([])
  const [conversions, setConversions] = useState<Conversion[]>([])
  const [emailFailures, setEmailFailures] = useState<EmailEngineFailure[]>([])
  const [loaded, setLoaded] = useState(false)
  useEffect(() => {
    Promise.all([
      getProfiles().then(setProfiles),
      getAutoApprovalChecks().then(setChecks),
      listLinkDeliveries().then(setDeliveries),
      getConversions().then(setConversions),
      getEmailEngineFailures().then(setEmailFailures),
    ]).then(() => setLoaded(true))
  }, [])
  if (!loaded) return <p className="py-6 text-center text-sm text-slate-500">Loading the alerts…</p>
  const latestCheckByProfile = new Map<string, AutoApprovalCheck>()
  for (const c of checks) {
    if (c.profileId && !latestCheckByProfile.has(c.profileId)) latestCheckByProfile.set(c.profileId, c)
  }
  const flagged = profiles.filter((p) => p.status === 'pending' && latestCheckByProfile.get(p.id)?.verdict === 'flagged')
  const failedDeliveries = deliveries.filter((d) => d.status === 'failed')
  const deliveryByProfile = new Map(deliveries.map((d) => [d.profileId, d]))
  const missingDelivery = profiles.filter((p) => p.status === 'approved' && !deliveryByProfile.has(p.id))
  const failedLinkCount = failedDeliveries.length + missingDelivery.length
  const held = conversions.filter((c) => c.held)
  const deliveryEmail = (profileId: string) => profiles.find((p) => p.id === profileId)?.email ?? profileId
  return (
    <div className="space-y-4">
      <Card title={`Failed link setups — ${failedLinkCount}`}>
        {failedLinkCount === 0 ? <Empty text="No failed link setups — every approved account has its first link ready." /> : (
          <>
            <p className="mb-3 text-sm text-slate-600">{failedDeliveries.length} failed · {missingDelivery.length} approved with no link record.</p>
            {failedDeliveries.map((d) => (
              <p key={d.profileId} className="mt-2 text-sm text-slate-700">{deliveryEmail(d.profileId)} — {d.failureReason ?? 'No reason recorded.'}</p>
            ))}
            {missingDelivery.map((p) => (
              <p key={p.id} className="mt-2 text-sm text-slate-700">{p.email} — approved but no link record.</p>
            ))}
            <p className="mt-3 text-sm"><Link to="/app/admin/compliance" className="font-semibold text-amber-700">Resolve in Compliance → Link setup →</Link></p>
          </>
        )}
      </Card>
      <Card title={`Flagged signups awaiting review — ${flagged.length}`}>
        {flagged.length === 0 ? <Empty text="No flagged signups — nothing the check held back." /> : (
          <>
            {flagged.map((p) => (
              <p key={p.id} className="mt-2 text-sm text-slate-700">{p.email} — flagged, score {latestCheckByProfile.get(p.id)?.score ?? '—'}/100.</p>
            ))}
            <p className="mt-3 text-sm"><Link to="/app/admin/compliance" className="font-semibold text-amber-700">Resolve in Compliance → Flagged signups →</Link></p>
          </>
        )}
      </Card>
      <Card title={`Held conversions awaiting a decision — ${held.length}`}>
        {held.length === 0 ? <Empty text="No held conversions — nothing waiting on a fraud decision." /> : (
          <>
            {held.map((c) => (
              <p key={c.id} className="mt-2 text-sm text-slate-700">{c.createdAt.slice(0, 10)} · {c.affiliateCode ?? '—'} · score {c.fraudScore ?? '—'} · {(c.fraudReasons ?? []).map((r) => r.detail).join(' ') || 'No reason recorded.'}</p>
            ))}
            <p className="mt-3 text-sm"><Link to="/app/admin/hold-queue" className="font-semibold text-amber-700">Resolve in the Hold queue →</Link></p>
          </>
        )}
      </Card>
      <Card title={`Email-engine failures — ${emailFailures.length}`}>
        {emailFailures.length === 0 ? <Empty text="No email failures recorded — every event the bridge fired was accepted." /> : (
          <>
            <p className="mb-3 text-sm text-slate-600">A failed send is never marked sent, so the next bridge run retries it on its own. Newest first.</p>
            {emailFailures.map((f) => (
              <p key={f.id} className="mt-2 text-sm text-slate-700">{f.attemptedAt.slice(0, 19).replace('T', ' ')} · {f.event} to {f.email}{f.statusCode ? ` · status ${f.statusCode}` : ''}</p>
            ))}
            <p className="mt-3 text-sm"><Link to="/app/admin/weekly-report" className="font-semibold text-amber-700">See the email summary in the Weekly report →</Link></p>
          </>
        )}
      </Card>
    </div>
  )
}

/** New-System Phase 6 (6.4): the Switches page — one switch per
 *  system, each gating the thing it names (verified against the code
 *  path, not just this UI). Auto-approve lives in
 *  auto_approval_settings (035/038): the check approves only when the
 *  mode is live AND the switch is ON AND the signup passed AND the
 *  account is still pending. Email engine: the bridge reads the flag
 *  before firing anything — OFF fires nothing. Referral programme:
 *  the affiliate Referrals page hides the link and the count while
 *  OFF. Smartlink auto-assign: the delivery function returns paused
 *  and writes nothing while OFF, so approvals create no link row and
 *  the dashboard keeps showing the preparing state. Every change
 *  writes an audit row (database trigger) — see Audit logs,
 *  action ops_switch.changed. */
export function AdminSwitches() {
  const [aaSettings, setAaSettings] = useState<AutoApprovalSettings | null>(null)
  const [switches, setSwitches] = useState<OpsSwitch[]>([])
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const load = () => { getAutoApprovalSettings().then(setAaSettings); getOpsSwitches().then(setSwitches) }
  useEffect(() => { load() }, [])
  const switchByKey = (key: OpsSwitchKey) => switches.find((s) => s.key === key)
  const flipAutoApprove = async () => {
    if (!aaSettings) return
    const r = await setAutoApproveEnabled(!aaSettings.autoApproveEnabled)
    if (r.error) { setError(r.error); return }
    setError('')
    setNotice(`Auto-approve is now ${!aaSettings.autoApproveEnabled ? 'ON' : 'OFF'} — recorded in the audit log.`)
    load()
  }
  const flip = async (key: OpsSwitchKey, label: string) => {
    const s = switchByKey(key)
    if (!s) return
    const r = await setOpsSwitch(key, !s.enabled)
    if (r.error) { setError(r.error); return }
    setError('')
    setNotice(`${label} is now ${!s.enabled ? 'ON' : 'OFF'} — recorded in the audit log.`)
    load()
  }
  const row = (label: string, what: string, on: boolean | undefined, onFlip: () => void, updatedAt?: string) => (
    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 py-3 last:border-0">
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold text-slate-900">{label} — {on === undefined ? 'Loading…' : on ? 'ON' : 'OFF'}</p>
        <p className="mt-1 text-sm text-slate-600">{what}</p>
        {updatedAt ? <p className="mt-1 text-xs text-slate-500">Last changed {updatedAt.slice(0, 19).replace('T', ' ')}</p> : null}
      </div>
      <button className={btnCls} onClick={onFlip} disabled={on === undefined}>{on ? 'Turn off' : 'Turn on'}</button>
    </div>
  )
  return (
    <div className="space-y-4">
      {notice && <p className="rounded-lg bg-green-50 px-3 py-2 text-sm text-green-800">{notice}</p>}
      {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
      <Card title="Switches">
        <p className="mb-3 text-sm text-slate-500">Each switch gates the system it names. Turning one off takes effect at once; turning it back on resumes the system (smartlink auto-assign does not backfill — use Retry in Compliance → Link setup for approvals that landed while it was off).</p>
        {row(
          'Auto-approve',
          'Clean confirmed signups are approved automatically; flagged signups still wait for a person. Off falls back to manual approvals.',
          aaSettings?.autoApproveEnabled, flipAutoApprove, aaSettings?.updatedAt,
        )}
        {row(
          'Email engine',
          'The automated email sequence. Off stops every automated email — the bridge fires nothing until it is back on.',
          switchByKey('email_engine')?.enabled, () => flip('email_engine', 'Email engine'), switchByKey('email_engine')?.updatedAt,
        )}
        {row(
          'Referral programme',
          'The affiliate Referrals page. Off hides the referral link and the referral count from affiliates.',
          switchByKey('referral_programme')?.enabled, () => flip('referral_programme', 'Referral programme'), switchByKey('referral_programme')?.updatedAt,
        )}
        {row(
          'Smartlink auto-assign',
          'The first link on approval. Off means approvals create no link — the affiliate sees the preparing state until it is back on and the link is retried.',
          switchByKey('smartlink_auto_assign')?.enabled, () => flip('smartlink_auto_assign', 'Smartlink auto-assign'), switchByKey('smartlink_auto_assign')?.updatedAt,
        )}
      </Card>
    </div>
  )
}

/** New-System Phase 6 (6.2): the latest weekly report — the 200
 *  funnel + email-engine summary generated by
 *  weekly-funnel-report.py. This page only shows the latest stored
 *  report; it never computes one. If none exists yet, it says so. */
export function AdminWeeklyReport() {
  const [report, setReport] = useState<WeeklyReport | null | undefined>(undefined)
  useEffect(() => { getLatestWeeklyReport().then(setReport) }, [])
  if (report === undefined) return <p className="py-6 text-center text-sm text-slate-500">Loading the weekly report…</p>
  if (report === null) {
    return (
      <Card title="Weekly report">
        <Empty text="No weekly report generated yet — run weekly-funnel-report.py to generate the first one." />
      </Card>
    )
  }
  return (
    <Card title={`Weekly report — ${report.weekStart} to ${report.weekEnd}`}>
      <p className="mb-3 text-sm text-slate-500">Generated {report.generatedAt.slice(0, 19).replace('T', ' ')}. The report covers the last 7 days: the 200 funnel, who is stuck where, emails sent per step, and auto-approvals vs flags.</p>
      <pre className="overflow-x-auto whitespace-pre-wrap rounded-lg bg-slate-50 px-4 py-3 text-sm text-slate-800">{report.reportMd}</pre>
    </Card>
  )
}

export function AdminAffiliates() { return <ProfilesTable filter={(p) => p.role === 'affiliate'} showTeam /> }
export function AdminAdvertisers() { return <ProfilesTable filter={(p) => p.role === 'advertiser'} /> }

export function AdminOffers() {
  const [offers, setOffers] = useState<Offer[]>([])
  const [error, setError] = useState('')
  useEffect(() => { getOffers().then(setOffers) }, [])
  const toggle = async (o: Offer) => {
    const next = o.status === 'active' ? 'paused' : 'active'
    const r = await updateOfferStatus(o.id, next)
    if (r.error) { setError(r.error); return }
    setError('')
    getOffers().then(setOffers)
  }
  return (
    <Card title="Offers">
      {error && <p className="mb-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
      {offers.length === 0 ? <Empty text="No offers yet." /> : offers.map((o) => (
        <div key={o.id} className="flex items-center justify-between gap-3 border-b border-slate-100 py-2 text-sm last:border-0">
          <span>{o.name} — {o.vertical}</span>
          <span className="flex items-center gap-2">
            <span>{o.status} · {offerPayoutLabel(o)}</span>
            {o.status !== 'expired' && (
              <button className={ghostCls} onClick={() => toggle(o)}>{o.status === 'active' ? 'Pause' : 'Resume'}</button>
            )}
          </span>
        </div>
      ))}
    </Card>
  )
}

const CAMPAIGN_STATUSES = ['draft', 'active', 'paused', 'ended'] as const

export function AdminCampaigns() {
  const [campaigns, setCampaigns] = useState<Campaign[]>([])
  const [profiles, setProfiles] = useState<Profile[]>([])
  const [editBudget, setEditBudget] = useState<Record<string, string>>({})
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')

  const load = () => { getCampaigns().then(setCampaigns) }
  useEffect(() => { load(); getProfiles().then(setProfiles) }, [])

  const setStatus = async (c: Campaign, status: (typeof CAMPAIGN_STATUSES)[number]) => {
    if (!supabase) return
    const { error: e } = await supabase.from('campaigns').update({ status }).eq('id', c.id)
    if (e) { setError(e.message); return }
    setError('')
    setNotice(`${c.name} is now ${status}.`)
    load()
  }

  const saveBudget = async (c: Campaign) => {
    const raw = editBudget[c.id]
    if (raw === undefined) return
    const budget = Number(raw)
    if (!Number.isFinite(budget) || budget < 0) { setNotice('Budget must be a number of 0 or more.'); return }
    if (!supabase) return
    const { error: e } = await supabase.from('campaigns').update({ budget }).eq('id', c.id)
    if (e) { setError(e.message); return }
    setError('')
    setNotice(`Budget for ${c.name} saved.`)
    setEditBudget((x) => { const n = { ...x }; delete n[c.id]; return n })
    load()
  }

  const advName = (id: string) => profiles.find((p) => p.id === id)?.email ?? id
  return (
    <div className="space-y-4">
      <Card title="Campaigns">
        <p className="mb-3 text-sm text-slate-500">Campaigns are created by advertisers in their own accounts. Admins manage status and budgets here.</p>
        {error && <p className="mb-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
        {notice && <p className="mb-3 rounded-lg bg-green-50 px-3 py-2 text-sm text-green-800">{notice}</p>}
        {campaigns.length === 0 ? <Empty text="No campaigns yet." /> : campaigns.map((c) => (
          <div key={c.id} className="border-b border-slate-100 py-3 text-sm last:border-0">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-medium">{c.name} <span className="ml-2 text-slate-500">· {c.status} · {advName(c.advertiserId)}</span></p>
              <span className="flex gap-2">
                {c.status === 'active' && <button className={ghostCls} onClick={() => setStatus(c, 'paused')}>Pause</button>}
                {c.status === 'paused' && <button className={ghostCls} onClick={() => setStatus(c, 'active')}>Resume</button>}
                {c.status === 'draft' && <button className={ghostCls} onClick={() => setStatus(c, 'active')}>Activate</button>}
                {c.status !== 'ended' && <button className={dangerCls} onClick={() => setStatus(c, 'ended')}>End</button>}
              </span>
            </div>
            <p className="mt-1 text-slate-600">{c.description ?? ''} {c.budget !== undefined ? `· Budget $${c.budget} ${c.currency}` : ''}</p>
            <div className="mt-2 flex gap-2">
              <input className={inputCls} type="number" min="0" step="0.01" placeholder="New budget" aria-label="New budget" value={editBudget[c.id] ?? ''} onChange={(e) => setEditBudget((x) => ({ ...x, [c.id]: e.target.value }))} />
              <button className={ghostCls} disabled={editBudget[c.id] === undefined} onClick={() => saveBudget(c)}>Save budget</button>
            </div>
          </div>
        ))}
      </Card>
    </div>
  )
}

export function AdminConversions() {
  const { user } = useAuth()
  const [liveConversions, setLiveConversions] = useState<Conversion[] | null>(null)
  const [ledger, setLedger] = useState<CommissionLedgerEntry[]>([])
  const [offers, setOffers] = useState<Offer[]>([])
  const [error, setError] = useState('')
  const [reverseTarget, setReverseTarget] = useState<string | null>(null)
  const [reverseReason, setReverseReason] = useState('')
  useEffect(() => {
    getLedgerEntries().then(setLedger)
    getOffers().then(setOffers)
    getConversions().then(setLiveConversions)
  }, [])
  const conversions = liveConversions ?? []
  const decide = async (id: string, to: 'approved' | 'rejected') => {
    const conv = conversions.find((c) => c.id === id)
    if (!conv || !ledgerTransition(conv.status, to)) return
    if (!user) return
    const r = await decideConversion(id, to, user.id)
    if (r.error) { setError(r.error); return }
    setError('')
    getConversions().then(setLiveConversions)
    getLedgerEntries().then(setLedger)
  }
  // Balance mirror (migration 032): reverse an APPROVED conversion that
  // turns out to be wrong. Payable/paid rows are excluded — they are
  // reserved in a payout request, so release the reservation first.
  // The ledger is immutable: reversal flips the row to 'reversed' and a
  // corrected credit is recorded fresh (see Reconciliation).
  const reverse = async (id: string) => {
    const reason = reverseReason.trim()
    if (!reason) { setError('A reason is required to reverse a conversion.'); return }
    if (!user) return
    const r = await reverseConversion(id, reason, user.id)
    if (r.error) { setError(r.error); return }
    setError('')
    setReverseTarget(null)
    setReverseReason('')
    getConversions().then(setLiveConversions)
    getLedgerEntries().then(setLedger)
  }
  return (
    <Card title="Conversions">
      {error && <p className="mb-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
      {conversions.length === 0 ? <Empty text="No conversions yet." /> : (
        <div className="overflow-x-auto"><table className="w-full min-w-[640px] text-sm">
          <thead><tr className="text-left text-slate-500"><th className="py-2">Date</th><th>Click ID</th><th>Offer</th><th>Affiliate</th><th>Commission</th><th>Score</th><th>Status</th><th /></tr></thead>
          <tbody>{conversions.map((c) => (
            <tr key={c.id} className="border-t border-slate-100">
              <td className="py-2">{c.createdAt.slice(0, 10)}</td><td className="font-mono">{c.clickId || '—'}</td>
              {/* M-05: commission owed (ledger / rate), not the conversion
                  payout — for CPS the payout is the sale value. */}
              <td>{offers.find((o) => o.id === c.offerId)?.name ?? c.offerId}</td><td>{c.affiliateCode ?? '—'}</td><td>${conversionCommission(c, ledger, offers).toFixed(2)} {c.currency}</td><td>{c.held ? `Held (${c.fraudScore ?? '—'})` : (c.fraudScore ?? 0)}</td><td>{c.held ? 'held' : c.status}</td>
              <td className="text-right">
                {c.status === 'pending' && (
                  <span className="flex justify-end gap-2">
                    <button className={btnCls} onClick={() => decide(c.id, 'approved')}>Approve</button>
                    <button className={dangerCls} onClick={() => decide(c.id, 'rejected')}>Reject</button>
                  </span>
                )}
                {c.status === 'approved' && reverseTarget !== c.id && (
                  <button className={dangerCls} onClick={() => { setReverseTarget(c.id); setReverseReason('') }}>Reverse</button>
                )}
                {c.status === 'approved' && reverseTarget === c.id && (
                  <span className="flex justify-end gap-2">
                    <input className={`${inputCls} w-48`} placeholder="Reason (required)" aria-label="Reversal reason" value={reverseReason} onChange={(e) => setReverseReason(e.target.value)} />
                    <button className={dangerCls} onClick={() => reverse(c.id)}>Confirm reverse</button>
                    <button className={ghostCls} onClick={() => { setReverseTarget(null); setReverseReason('') }}>Cancel</button>
                  </span>
                )}
              </td>
            </tr>
          ))}</tbody>
        </table></div>
      )}
      <p className="mt-3 text-xs text-slate-500">Approvals follow the ledger state machine (pending → approved / rejected). Approved conversions can be reversed later; rejected ones are terminal.</p>
    </Card>
  )
}

export function AdminFraud() {
  const [clicks, setClicks] = useState<Awaited<ReturnType<typeof getClicks>>>([])
  useEffect(() => { getClicks().then(setClicks) }, [])
  const signals = detectFraudSignals(clicks.map((c) => ({ id: c.id, clickId: c.clickId, ip: c.ip, userAgent: c.userAgent, createdAt: c.createdAt })))
  return (
    <Card title="Fraud signals">
      <p className="mb-3 text-sm text-slate-500">Rule-based signals only: duplicate click IDs, more than 10 clicks from one IP in 60 seconds, empty user agent. Signals never auto-reject a conversion — a person reviews them. Conversions that score 50 or more go to the Hold queue instead of the affiliate; decide them there.</p>
      {signals.length === 0 ? <Empty text="No fraud signals in the current data." /> : signals.slice(0, 50).map((s, i) => <p key={`${s.type}-${i}`} className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">{s.message}</p>)}
      {signals.length > 50 && <p className="mt-2 text-xs text-slate-500">Showing 50 of {signals.length} signals.</p>}
    </Card>
  )
}

/** Phase 3.1 — the hold queue. Conversions that scored 50+ wait here,
 *  hidden from the affiliate (RLS hides held rows from them, ledger
 *  included), until an admin approves or declines them. Approving
 *  releases the result to the affiliate and sends their saved alerts;
 *  declining rejects it. Nothing here auto-decides. */
export function AdminHoldQueue() {
  const { user } = useAuth()
  const [conversions, setConversions] = useState<Conversion[]>([])
  const [ledger, setLedger] = useState<CommissionLedgerEntry[]>([])
  const [offers, setOffers] = useState<Offer[]>([])
  const [reviewed, setReviewed] = useState<FraudReviewDecision[]>([])
  const [reasons, setReasons] = useState<Record<string, string>>({})
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const load = () => {
    getConversions().then((cs) => setConversions(cs.filter((c) => c.held)))
    getLedgerEntries().then(setLedger)
    getOffers().then(setOffers)
    getFraudReviewDecisions().then(setReviewed)
  }
  useEffect(() => { load() }, [])
  const decide = async (id: string, to: 'approved' | 'rejected') => {
    if (!user) return
    // Phase 6 (6.3): the review loop records the decision + a short
    // reason, so a reason is required before either button works.
    const reason = (reasons[id] ?? '').trim()
    if (!reason) { setNotice('Write a short reason first — every held decision is recorded with its reason.'); return }
    const r = await decideHeldConversion(id, to, user.id, reason)
    if (r.error) { setError(r.error); return }
    setError('')
    setReasons((prev) => { const n = { ...prev }; delete n[id]; return n })
    if (to === 'approved') {
      // Held results fired no alerts while held — send them now that
      // the result is approved and visible to the affiliate.
      const f = await firePostbacksForConversion(id)
      setNotice(f.error ? `Approved. The affiliate's alerts did not send: ${f.error}` : 'Approved — the result is visible to the affiliate and their alerts were sent.')
    } else {
      setNotice('Declined — the result stays rejected and pays nothing.')
    }
    load()
  }
  // Phase 6 (6.3): held conversions decided in the last 7 days, with
  // the score, the rules that fired, the reason and the outcome.
  const reviewedThisWeek = reviewed.filter((d) => Date.parse(d.decidedAt) >= Date.now() - 7 * 86400000)
  return (
    <div className="space-y-4">
    <Card title="Hold queue">
      <p className="mb-3 text-sm text-slate-500">Results held by fraud scoring (score 50 or more). The affiliate cannot see these — not in Reports, not in earnings — until you decide. Each row shows the score and the rules that fired. A short reason is required with every decision, and the decision is recorded below.</p>
      {error && <p className="mb-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
      {notice && <p className="mb-3 rounded-lg bg-green-50 px-3 py-2 text-sm text-green-800">{notice}</p>}
      {conversions.length === 0 ? <Empty text="Nothing held. Clean results never reach this queue." /> : (
        <div className="overflow-x-auto"><table className="w-full min-w-[640px] text-sm">
          <thead><tr className="text-left text-slate-500"><th className="py-2">Date</th><th>Click ID</th><th>Offer</th><th>Affiliate</th><th>Commission</th><th>Score</th><th>Why held</th><th>Reason</th><th /></tr></thead>
          <tbody>{conversions.map((c) => (
            <tr key={c.id} className="border-t border-slate-100">
              <td className="py-2">{c.createdAt.slice(0, 10)}</td>
              <td className="font-mono">{c.clickId || '—'}</td>
              <td>{offers.find((o) => o.id === c.offerId)?.name ?? c.offerId}</td>
              <td>{c.affiliateCode ?? '—'}</td>
              <td>${conversionCommission(c, ledger, offers).toFixed(2)} {c.currency}</td>
              <td className="font-semibold">{c.fraudScore ?? '—'}</td>
              <td>{(c.fraudReasons ?? []).map((r) => r.detail).join(' ') || '—'}</td>
              <td><input className={`${inputCls} w-44`} placeholder="Reason (required)" aria-label="Reason for this decision" value={reasons[c.id] ?? ''} onChange={(e) => setReasons((r) => ({ ...r, [c.id]: e.target.value }))} /></td>
              <td className="text-right">
                <span className="flex justify-end gap-2">
                  <button className={btnCls} onClick={() => decide(c.id, 'approved')}>Approve</button>
                  <button className={dangerCls} onClick={() => decide(c.id, 'rejected')}>Decline</button>
                </span>
              </td>
            </tr>
          ))}</tbody>
        </table></div>
      )}
      <p className="mt-3 text-xs text-slate-500">Approving follows the normal ledger path (pending → approved) and sends the affiliate's saved alerts. Declining rejects the result and its ledger row. Held rows are hidden from the affiliate by the database, not just by this page.</p>
    </Card>
    <Card title="Reviewed this week">
      {reviewedThisWeek.length === 0 ? <Empty text="No held conversions decided in the last 7 days." /> : (
        <div className="overflow-x-auto"><table className="w-full min-w-[640px] text-sm">
          <thead><tr className="text-left text-slate-500"><th className="py-2">Decided</th><th>Outcome</th><th>Score</th><th>Rules that fired</th><th>Reason</th></tr></thead>
          <tbody>{reviewedThisWeek.map((d) => (
            <tr key={d.id} className="border-t border-slate-100">
              <td className="py-2 whitespace-nowrap">{d.decidedAt.slice(0, 19).replace('T', ' ')}</td>
              <td>{d.decision}</td>
              <td className="font-semibold">{d.fraudScore}</td>
              <td>{d.fraudReasons.map((r) => r.detail).join(' ') || '—'}</td>
              <td>{d.reason}</td>
            </tr>
          ))}</tbody>
        </table></div>
      )}
    </Card>
    </div>
  )
}

export function AdminLedger() {
  const [liveConversions, setLiveConversions] = useState<Conversion[]>([])
  const [ledger, setLedger] = useState<CommissionLedgerEntry[]>([])
  const [offers, setOffers] = useState<Offer[]>([])
  // Phase 4.6: the financial-info permission gates this page. A
  // super_admin always passes; a network_manager only when granted.
  const [canView, setCanView] = useState<boolean | null>(null)
  // Reads the ledger itself (previously this card rendered conversion
  // payout as if it were the ledger amount — for CPS that showed the
  // $12 sale value instead of the $1.20 commission).
  useEffect(() => {
    getCanViewFinancialInfo().then(setCanView)
    getLedgerEntries().then(setLedger)
    getOffers().then(setOffers)
    getConversions().then(setLiveConversions)
  }, [])
  if (canView === false) {
    return (
      <Card title="Commission ledger">
        <p className="text-sm text-slate-600">You do not have access to financial information. Ask a super_admin to grant it.</p>
      </Card>
    )
  }
  const conversions = liveConversions
  const codeByConversion = new Map(conversions.map((c) => [c.id, c.affiliateCode ?? c.affiliateId ?? '—']))
  const rows = ledger.map((l) => ({ id: l.id, conversionId: l.conversionId, code: codeByConversion.get(l.conversionId) ?? '—', amount: l.amount, currency: l.currency, status: l.status }))
  return (
    <Card title="Commission ledger">
      <p className="mb-3 text-sm text-slate-500">Append-only ledger (immutable trigger in the database). Entries mirror conversion status: pending → approved → reversed.</p>
      {rows.length === 0 ? <Empty text="No ledger entries yet." /> : (
        <div className="overflow-x-auto"><table className="w-full min-w-[640px] text-sm">
          <thead><tr className="text-left text-slate-500"><th className="py-2">Conversion</th><th>Affiliate</th><th>Amount</th><th>Status</th></tr></thead>
          <tbody>{rows.map((r) => <tr key={r.id} className="border-t border-slate-100"><td className="py-2 font-mono">{r.conversionId}</td><td>{r.code}</td><td>${r.amount.toFixed(2)} {r.currency}</td><td>{r.status}</td></tr>)}</tbody>
        </table></div>
      )}
    </Card>
  )
}

const RECONCILIATION_PROVIDERS = ['nowpayments', 'cj', 'mobidea', 'lospollos'] as const

/** Balance mirror (migration 032): the admin view of provider
 *  reconciliation. Admin-only — provider names and backend mechanics
 *  are visible here and nowhere affiliate-facing. The ledger is USD;
 *  mismatches are flagged and decided by a person, never auto-edited. */
export function AdminReconciliation() {
  const { user } = useAuth()
  const [rows, setRows] = useState<ProviderReconciliation[]>([])
  const [conversions, setConversions] = useState<Conversion[]>([])
  const [profiles, setProfiles] = useState<Profile[]>([])
  const [offers, setOffers] = useState<Offer[]>([])
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [statusNote, setStatusNote] = useState<Record<string, string>>({})
  const [statusPick, setStatusPick] = useState<Record<string, ProviderReconciliation['status']>>({})
  const [credit, setCredit] = useState({ affiliateId: '', offerId: '', provider: 'nowpayments', reference: '', amount: '', note: '' })

  const load = () => {
    getReconciliations().then(setRows)
    getConversions().then(setConversions)
    getProfiles().then(setProfiles)
    getOffers().then(setOffers)
  }
  useEffect(() => { load() }, [])

  const mismatches = rows.filter((r) => r.status === 'mismatch' || (r.status === 'open' && Math.abs(r.difference) > 0.005))
  const openCount = rows.filter((r) => r.status === 'open').length
  const stuck = conversions.filter((c) => c.status === 'pending' && Date.now() - new Date(c.createdAt).getTime() > 7 * 24 * 3600 * 1000)
  const approvedAffiliates = profiles.filter((p) => p.role === 'affiliate' && p.status === 'approved')
  const activeOffers = offers.filter((o) => o.status === 'active')
  const emailById = new Map(profiles.map((p) => [p.id, p.email]))
  const offerName = (id: string) => offers.find((o) => o.id === id)?.name ?? id
  const latestCj = rows.find((r) => r.provider === 'cj')
  const cjUnmatched = (latestCj?.details?.unmatched as Array<Record<string, unknown>> | undefined) ?? []

  const markStatus = async (row: ProviderReconciliation) => {
    const to = statusPick[row.id] ?? 'matched'
    if (!user) return
    const r = await setReconciliationStatus(row.id, to, (statusNote[row.id] ?? '').trim(), user.id)
    if (r.error) { setError(r.error); return }
    setError('')
    setNotice(`${row.provider} ${row.periodStart} marked ${to}.`)
    load()
  }

  const submitCredit = async () => {
    if (!user) return
    const amount = Number(credit.amount)
    if (!credit.affiliateId || !credit.offerId || !credit.reference.trim() || !Number.isFinite(amount) || amount <= 0) {
      setError('Pick an affiliate and an offer, enter a reference and a positive USD amount.')
      return
    }
    const r = await recordProviderCredit({
      affiliateId: credit.affiliateId, offerId: credit.offerId, provider: credit.provider,
      reference: credit.reference.trim(), amount, note: credit.note.trim(), actorId: user.id,
    })
    if (r.error) { setError(r.error); return }
    const res = r.result
    if (!res) { setError('No result returned.'); return }
    if (res.amountMismatch) {
      setError(`Already recorded at $${res.existingAmount?.toFixed(2)} — requested $${res.requestedAmount?.toFixed(2)}. Nothing was recorded; decide against the provider's own record.`)
      return
    }
    if (res.duplicate) {
      setNotice(`Already recorded (${res.idempotencyKey}). No duplicate created.`)
    } else {
      setNotice('Credit recorded as pending — it goes through the normal approval flow in Conversions.')
    }
    setError('')
    setCredit({ affiliateId: '', offerId: '', provider: 'nowpayments', reference: '', amount: '', note: '' })
    load()
  }

  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-3">
        <Stat label="Open reconciliations" icon="clock" value={String(openCount)} />
        <Stat label="Mismatches to decide" icon="eye" value={String(mismatches.length)} />
        <Stat label="Pending over 7 days" icon="chart" value={String(stuck.length)} />
      </div>
      {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
      {notice && <p className="rounded-lg bg-green-50 px-3 py-2 text-sm text-green-800">{notice}</p>}

      <Card title="Mismatches — decide, never auto-edit">
        <p className="mb-3 text-sm text-slate-500">A mismatch means what a provider reports and what the ledger holds disagree. Mark it matched (explained by the note), mismatch (still open), or explained — and fix the money by reversing the wrong conversion and recording a fresh credit, never by editing a ledger row.</p>
        {mismatches.length === 0 ? <Empty text="No mismatches. Open rows with a zero difference are fine." /> : mismatches.map((r) => (
          <div key={r.id} className="border-b border-slate-100 py-3 text-sm last:border-0">
            <p className="font-medium">{r.provider} · {r.periodStart} → {r.periodEnd} · provider ${r.providerTotal.toFixed(2)} vs ledger ${r.ledgerTotal.toFixed(2)} · <span className="text-red-700">difference ${r.difference.toFixed(2)}</span> · {r.status}</p>
            <div className="mt-2 flex flex-wrap gap-2">
              <select className={inputCls} aria-label="New status" value={statusPick[r.id] ?? 'matched'} onChange={(e) => setStatusPick((x) => ({ ...x, [r.id]: e.target.value as ProviderReconciliation['status'] }))}>
                <option value="matched">matched</option>
                <option value="mismatch">mismatch</option>
                <option value="explained">explained</option>
                <option value="open">open</option>
              </select>
              <input className={`${inputCls} min-w-48 flex-1`} placeholder="Note — what explains this?" aria-label="Status note" value={statusNote[r.id] ?? ''} onChange={(e) => setStatusNote((x) => ({ ...x, [r.id]: e.target.value }))} />
              <button className={btnCls} onClick={() => markStatus(r)}>Mark</button>
            </div>
          </div>
        ))}
      </Card>

      <Card title="Record a provider credit by hand">
        <p className="mb-3 text-sm text-slate-500">For earnings a provider reports with no automatic postback — NOWPayments referral earnings (affiliate self-report + admin verify) and corrections. The amount is already the affiliate amount in USD; no rate math happens here. A repeat with the same reference reports as a duplicate; a repeat with a different amount records nothing. The conversion starts pending and goes through the normal approval flow.</p>
        <div className="grid gap-2 sm:grid-cols-2">
          <select className={inputCls} aria-label="Affiliate" value={credit.affiliateId} onChange={(e) => setCredit((c) => ({ ...c, affiliateId: e.target.value }))}>
            <option value="">Affiliate…</option>
            {approvedAffiliates.map((p) => <option key={p.id} value={p.id}>{p.email}</option>)}
          </select>
          <select className={inputCls} aria-label="Offer" value={credit.offerId} onChange={(e) => setCredit((c) => ({ ...c, offerId: e.target.value }))}>
            <option value="">Offer…</option>
            {activeOffers.map((o) => <option key={o.id} value={o.id}>{offerOptionLabel(o)}</option>)}
          </select>
          <select className={inputCls} aria-label="Provider" value={credit.provider} onChange={(e) => setCredit((c) => ({ ...c, provider: e.target.value }))}>
            {RECONCILIATION_PROVIDERS.map((p) => <option key={p} value={p}>{p}</option>)}
          </select>
          <input className={inputCls} placeholder="Provider reference (merchant / transaction id)" aria-label="Provider reference" value={credit.reference} onChange={(e) => setCredit((c) => ({ ...c, reference: e.target.value }))} />
          <input className={inputCls} type="number" min="0" step="0.01" placeholder="Amount (USD)" aria-label="Amount in USD" value={credit.amount} onChange={(e) => setCredit((c) => ({ ...c, amount: e.target.value }))} />
          <input className={inputCls} placeholder="Note — what was verified, and where" aria-label="Credit note" value={credit.note} onChange={(e) => setCredit((c) => ({ ...c, note: e.target.value }))} />
        </div>
        <button className={`${btnCls} mt-3`} onClick={submitCredit}>Record credit</button>
      </Card>

      <Card title="Pending over 7 days">
        {stuck.length === 0 ? <Empty text="Nothing stuck — every pending conversion is under 7 days old." /> : (
          <div className="overflow-x-auto"><table className="w-full min-w-[640px] text-sm">
            <thead><tr className="text-left text-slate-500"><th className="py-2">Date</th><th>Affiliate</th><th>Offer</th><th>Amount</th></tr></thead>
            <tbody>{stuck.map((c) => (
              <tr key={c.id} className="border-t border-slate-100">
                <td className="py-2">{c.createdAt.slice(0, 10)}</td>
                <td>{emailById.get(c.affiliateId ?? '') ?? c.affiliateCode ?? '—'}</td>
                <td>{offerName(c.offerId)}</td><td>${c.payout.toFixed(2)} {c.currency}</td>
              </tr>
            ))}</tbody>
          </table></div>
        )}
        <p className="mt-3 text-xs text-slate-500">Approve, reject, or reverse these in Conversions — this list only surfaces them.</p>
      </Card>

      <Card title="CJ import — read-only">
        <p className="mb-3 text-sm text-slate-500">CJ has no postback: sales reconcile weekly from the Transaction Detail report, matched by sid (the click id). Approve only after CJ's 60-day locking passes. Unmatched SIDs are never auto-credited — they wait here for an admin decision.</p>
        <p className="text-sm">Script: <span className="font-mono text-xs">~/workspace/work/affilayer-cj-import-report.py</span> (dry-run by default; <span className="font-mono text-xs">--live</span> inserts)</p>
        <p className="mt-1 text-sm">Review list file: <span className="font-mono text-xs">~/workspace/work/affilayer-cj-unmatched.json</span></p>
        {cjUnmatched.length === 0 ? <p className="mt-3 text-sm text-slate-500">No unmatched SIDs on the latest CJ import.</p> : (
          <div className="mt-3 overflow-x-auto"><table className="w-full min-w-[640px] text-sm">
            <thead><tr className="text-left text-slate-500"><th className="py-2">Transaction</th><th>SID</th><th>Reason</th></tr></thead>
            <tbody>{cjUnmatched.map((u, i) => (
              <tr key={i} className="border-t border-slate-100">
                <td className="py-2 font-mono">{String(u.txid ?? '—')}</td>
                <td className="font-mono">{String(u.sid ?? '—')}</td>
                <td>{String(u.reason ?? '—')}</td>
              </tr>
            ))}</tbody>
          </table></div>
        )}
      </Card>

      <Card title="All reconciliation rows">
        {rows.length === 0 ? <Empty text="No reconciliation rows yet — the first CJ import or manual check creates one." /> : (
          <div className="overflow-x-auto"><table className="w-full min-w-[640px] text-sm">
            <thead><tr className="text-left text-slate-500"><th className="py-2">Provider</th><th>Period</th><th>Provider total</th><th>Ledger total</th><th>Difference</th><th>Status</th></tr></thead>
            <tbody>{rows.slice(0, 50).map((r) => (
              <tr key={r.id} className="border-t border-slate-100">
                <td className="py-2">{r.provider}</td><td>{r.periodStart} → {r.periodEnd}</td>
                <td>${r.providerTotal.toFixed(2)}</td><td>${r.ledgerTotal.toFixed(2)}</td>
                <td className={Math.abs(r.difference) > 0.005 ? 'text-red-700' : ''}>${r.difference.toFixed(2)}</td><td>{r.status}</td>
              </tr>
            ))}</tbody>
          </table></div>
        )}
        <p className="mt-3 text-xs text-slate-500">Daily checks run from the VM cron (reconciliation-daily.py) and the daily report flags anything new. Mobidea is dormant until activation; its receiver converts EUR to USD at the ECB daily rate at record time.</p>
      </Card>
    </div>
  )
}

export function AdminPayouts() {
  const { user } = useAuth()
  const [livePayouts, setLivePayouts] = useState<PayoutRequest[] | null>(null)
  const [npPayouts, setNpPayouts] = useState<NpPayout[]>([])
  const [custody, setCustody] = useState<Record<string, { amount: number }> | null>(null)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [payBusy, setPayBusy] = useState('')
  const [verifyCodes, setVerifyCodes] = useState<Record<string, string>>({})
  // Payout detail view (added 29 Nov 2026): the table never opened a
  // request — rows did nothing on click and paid/rejected rows showed a
  // blank action cell. selectedId drives the detail panel below.
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [auditForSelected, setAuditForSelected] = useState<AuditLogEntry[] | null>(null)
  // Phase 4.6: the financial-info permission gates this page (same rule
  // as the ledger — super_admin always passes).
  const [canView, setCanView] = useState<boolean | null>(null)
  useEffect(() => {
    getCanViewFinancialInfo().then(setCanView)
    getPayouts().then(setLivePayouts)
    getNpPayouts().then(setNpPayouts)
    getCustodyBalance().then((r) => {
      if (r.balances && typeof r.balances === 'object') setCustody(r.balances as Record<string, { amount: number }>)
    })
  }, [])
  if (canView === false) {
    return (
      <Card title="Payouts">
        <p className="text-sm text-slate-600">You do not have access to financial information. Ask a super_admin to grant it.</p>
      </Card>
    )
  }
  const payouts = livePayouts ?? []
  const payable = payouts.filter((p) => p.status === 'approved').reduce((s, p) => s + p.amount, 0)
  const npByRequest = new Map(npPayouts.map((n) => [n.payoutRequestId, n]))
  const refreshNp = () => { getNpPayouts().then(setNpPayouts); getPayouts().then(setLivePayouts) }
  const payViaNowPayments = async (p: PayoutRequest) => {
    if (!user) return
    setPayBusy(p.id)
    setError('')
    setNotice('')
    const r = await executePayout(p.id)
    setPayBusy('')
    if (r.error) { setError(r.error); return }
    setNotice(`NOWPayments payout ${String(r.batch_id ?? '')} created (${String(r.status ?? '')}).${r.auto_verified ? ' Verified automatically.' : ' Awaiting 2FA verification.'}`)
    refreshNp()
  }
  const verifyBatch = async (batchId: string) => {
    const code = (verifyCodes[batchId] ?? '').trim()
    if (!/^\d{6}$/.test(code)) { setError('Enter the 6-digit 2FA code.'); return }
    setError('')
    const r = await verifyPayout(batchId, code)
    if (r.error) { setError(r.error); return }
    setNotice(`Payout ${batchId} verified.`)
    refreshNp()
  }
  const refreshBatch = async (batchId: string) => {
    const r = await refreshPayoutStatus(batchId)
    if (r.error) { setError(r.error); return }
    setNotice(`Payout ${batchId} is ${String(r.status ?? '')}.`)
    refreshNp()
  }
  const release = async (p: PayoutRequest) => {
    if (!user) return
    const r = await releasePayoutReservation(p.id, user.id)
    if (r.error) { setError(r.error); return }
    setNotice(`Reservation for $${p.amount.toFixed(2)} released — the request is pending again.`)
    refreshNp()
  }
  const selected = payouts.find((p) => p.id === selectedId) ?? null
  const npSelected = selected ? npByRequest.get(selected.id) : undefined
  const openDetail = (p: PayoutRequest) => {
    setSelectedId(p.id)
    setAuditForSelected(null)
    getAuditLogs().then((logs) => setAuditForSelected(logs.filter((l) => l.entityId === p.id)))
  }
  // The status-gated action buttons, shared by the table row and the
  // detail panel. "Pay via NOWPayments" never shows for Bank transfer —
  // bank payouts are made by hand and settled with Mark paid.
  const actionButtons = (p: PayoutRequest, np: NpPayout | undefined) => (<>
    {p.status === 'requested' && (<>
      <button className={btnCls} onClick={() => setStatus(p, 'approved')}>Approve</button>
      <button className={dangerCls} onClick={() => setStatus(p, 'rejected')}>Reject</button>
    </>)}
    {p.status === 'approved' && (<>
      {p.method !== 'Bank transfer' && <button className={btnCls} disabled={payBusy === p.id} onClick={() => payViaNowPayments(p)}>{payBusy === p.id ? 'Paying…' : 'Pay via NOWPayments'}</button>}
      <button className={btnCls} onClick={() => setStatus(p, 'paid')}>Mark paid</button>
      {np && (np.status === 'rejected' || np.status === 'failed') && <button className={ghostCls} onClick={() => release(p)}>Release</button>}
    </>)}
  </>)
  const setStatus = async (p: PayoutRequest, status: PayoutRequest['status']) => {
    if (!user) return
    // approved = approve (reserves the ledger balance), rejected = reject,
    // paid = complete (records the settlement after money moved outside).
    const to = status === 'approved' ? 'approved' : status === 'rejected' ? 'rejected' : 'paid'
    const r = await decidePayout(p.id, to, user.id)
    if (r.error) { setError(r.error); return }
    setError('')
    getPayouts().then(setLivePayouts)
  }
  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-3">
        <Stat label="Approved, awaiting payment" icon="banknote" value={`$${payable.toFixed(2)}`} />
        <Stat label="Payout requests" icon="ticket" value={String(payouts.length)} />
        <Stat label="NOWPayments custody (USDT)" icon="wallet" value={custody ? `${(custody.usdttrc20?.amount ?? 0).toFixed(2)} USDT` : '—'} sub="Balance available for affiliate payouts" />
      </div>
      <Card title="Payouts">
        <p className="mb-3 text-sm text-slate-500">Approving a request reserves the ledger balance but does not move money. Pay via NOWPayments sends USDT (TRC20) to the affiliate's saved wallet — the ledger settles to paid only when NOWPayments reports the payout finished. "Mark paid" is for payouts made outside NOWPayments. Bank transfer requests are paid by hand from the details shown on the request — check them, send the money yourself, then use "Mark paid".</p>
        {error && <p className="mb-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
        {notice && <p className="mb-3 rounded-lg bg-green-50 px-3 py-2 text-sm text-green-800">{notice}</p>}
        {payouts.length === 0 ? <Empty text="No payout requests yet." /> : (
          <div className="overflow-x-auto"><table className="w-full min-w-[640px] text-sm">
            <thead><tr className="text-left text-slate-500"><th className="py-2">Date</th><th>Affiliate</th><th>Amount</th><th>Method</th><th>Status</th><th>NOWPayments</th><th /></tr></thead>
            <tbody>{payouts.map((p) => {
              const np = npByRequest.get(p.id)
              return (
              <tr key={p.id} className="cursor-pointer border-t border-slate-100 hover:bg-slate-50" onClick={() => openDetail(p)}>
                <td className="py-2">{p.createdAt.slice(0, 10)}</td><td>{p.affiliateCode}</td>
                <td>${p.amount.toFixed(2)} {p.currency}</td><td>{p.method ?? '—'}{p.method === 'Bank transfer' && p.bankDetails && (
                  <span className="mt-1 block text-xs text-slate-500">
                    {p.bankDetails.accountHolder} · {p.bankDetails.bankName} · Acct {p.bankDetails.accountNumber}
                    {p.bankDetails.branch ? ` · ${p.bankDetails.branch}` : ''}{p.bankDetails.routing ? ` · ${p.bankDetails.routing}` : ''}{p.bankDetails.country ? ` · ${p.bankDetails.country}` : ''}{p.bankDetails.currency ? ` · ${p.bankDetails.currency}` : ''}
                  </span>
                )}{p.method === 'Bank transfer' && !p.bankDetails && (
                  <span className="mt-1 block text-xs text-red-600">No bank details on this request.</span>
                )}</td><td>{p.status}</td>
                <td onClick={(e) => e.stopPropagation()}>{np ? (<>
                  <span className="font-mono text-xs">{np.batchId}</span> · {np.status}
                  <span className="mt-1 flex gap-2">
                    <button className={ghostCls} onClick={() => refreshBatch(np.batchId)}>Refresh</button>
                    {np.status === 'awaiting_2fa' && (<>
                      <input className={`${inputCls} w-24`} type="text" inputMode="numeric" maxLength={6} placeholder="2FA code" aria-label="2FA code" value={verifyCodes[np.batchId] ?? ''} onChange={(e) => setVerifyCodes((v) => ({ ...v, [np.batchId]: e.target.value }))} />
                      <button className={btnCls} onClick={() => verifyBatch(np.batchId)}>Verify</button>
                    </>)}
                  </span>
                </>) : '—'}</td>
                <td className="text-right">
                  <span className="flex justify-end gap-2" onClick={(e) => e.stopPropagation()}>
                    <button className={ghostCls} onClick={() => openDetail(p)}>View</button>
                    {actionButtons(p, np)}
                  </span>
                </td>
              </tr>
            )})}</tbody>
          </table></div>
        )}
        {selected && (
          <div className="mt-4 rounded-lg border border-slate-200 p-4">
            <div className="flex items-center justify-between gap-2">
              <p className="font-semibold">Payout request · {selected.status}</p>
              <button className={ghostCls} onClick={() => setSelectedId(null)}>Close</button>
            </div>
            <dl className="mt-3 grid gap-x-4 gap-y-2 text-sm sm:grid-cols-2">
              <div><dt className="text-slate-500">Affiliate</dt><dd>{selected.affiliateCode || '—'}</dd></div>
              <div><dt className="text-slate-500">Affiliate ID</dt><dd className="break-all font-mono text-xs">{selected.affiliateId ?? '—'}</dd></div>
              <div><dt className="text-slate-500">Amount</dt><dd>${selected.amount.toFixed(2)} {selected.currency}</dd></div>
              <div><dt className="text-slate-500">Method</dt><dd>{selected.method ?? 'Not recorded'}</dd></div>
              <div><dt className="text-slate-500">Requested</dt><dd>{selected.createdAt.slice(0, 10)}</dd></div>
              <div><dt className="text-slate-500">NOWPayments</dt><dd>{npSelected ? (<><span className="font-mono text-xs">{npSelected.batchId}</span> · {npSelected.status}</>) : '—'}</dd></div>
            </dl>
            {selected.method === 'Bank transfer' && (selected.bankDetails ? (
              <p className="mt-3 text-sm text-slate-600">Bank details on this request: {selected.bankDetails.accountHolder} · {selected.bankDetails.bankName} · Acct {selected.bankDetails.accountNumber}{selected.bankDetails.branch ? ` · ${selected.bankDetails.branch}` : ''}{selected.bankDetails.routing ? ` · ${selected.bankDetails.routing}` : ''}{selected.bankDetails.country ? ` · ${selected.bankDetails.country}` : ''}{selected.bankDetails.currency ? ` · ${selected.bankDetails.currency}` : ''}</p>
            ) : (
              <p className="mt-3 text-sm font-semibold text-red-600">No bank details were recorded on this request.</p>
            ))}
            {selected.method === 'Bank transfer' && selected.status === 'approved' && (
              <p className="mt-2 text-sm text-slate-500">Bank transfer is paid by hand — send the money yourself from the details above, then use Mark paid.</p>
            )}
            <div className="mt-3 flex flex-wrap gap-2">{actionButtons(selected, npSelected)}</div>
            {(selected.status === 'paid' || selected.status === 'rejected') && (
              <p className="mt-2 text-sm text-slate-500">No further action — this request is closed.</p>
            )}
            <div className="mt-4">
              <p className="text-sm font-semibold">History</p>
              {auditForSelected === null ? (
                <p className="text-sm text-slate-500">Loading…</p>
              ) : auditForSelected.length === 0 ? (
                <p className="text-sm text-slate-500">No audit entries for this request in the recent 200.</p>
              ) : auditForSelected.map((a) => (
                <p key={a.id} className="text-sm text-slate-600">{a.createdAt.slice(0, 19).replace('T', ' ')} — {a.action}{a.details ? ` — ${a.details.slice(0, 160)}` : ''}</p>
              ))}
            </div>
          </div>
        )}
      </Card>
    </div>
  )
}

/** Phase 4.6 (admin) — request a supporting document from a publisher
 *  (for On-Request campaigns). Minimal: the admin names the document,
 *  the publisher sees the request on their Profile and sends the
 *  document through a support ticket. No upload in this phase. */
function AdminDocumentRequests({ profiles }: { profiles: Profile[] }) {
  const [rows, setRows] = useState<KycDocumentRequest[]>([])
  const [profileId, setProfileId] = useState('')
  const [docType, setDocType] = useState('')
  const [note, setNote] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const load = () => { getAllDocumentRequests().then(setRows) }
  useEffect(() => { load() }, [])
  const emailOf = (id: string) => profiles.find((p) => p.id === id)?.email ?? id
  const ask = async (e: FormEvent) => {
    e.preventDefault()
    if (!profileId || !docType.trim()) { setError('Pick a publisher and name the document first.'); return }
    const r = await requestDocument(profileId, docType.trim(), note.trim())
    if (r.error) { setError(r.error); return }
    setError('')
    setNotice(`Document requested from ${emailOf(profileId)}.`)
    setDocType(''); setNote('')
    load()
  }
  const decide = async (row: KycDocumentRequest, to: 'approved' | 'declined') => {
    const r = await setDocumentRequestStatus(row.id, to)
    if (r.error) { setError(r.error); return }
    setNotice(`Request for ${emailOf(row.profileId)} marked ${to}.`)
    load()
  }
  const affiliates = profiles.filter((p) => p.role === 'affiliate')
  return (
    <Card title="Supporting documents">
      <p className="mb-3 text-sm text-slate-500">Ask a publisher for a supporting document (for On-Request campaigns). The publisher sees the request on their Profile and sends the document through a support ticket — there is no upload here.</p>
      {error && <p className="mb-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
      {notice && <p className="mb-3 rounded-lg bg-green-50 px-3 py-2 text-sm text-green-800">{notice}</p>}
      <form onSubmit={ask} className="flex flex-wrap gap-2">
        <select className={inputCls} aria-label="Publisher" value={profileId} onChange={(e) => setProfileId(e.target.value)}>
          <option value="">Publisher…</option>
          {affiliates.map((p) => <option key={p.id} value={p.id}>{p.email}</option>)}
        </select>
        <input className={`${inputCls} min-w-48 flex-1`} placeholder="Document, e.g. Government ID" aria-label="Document type" value={docType} onChange={(e) => setDocType(e.target.value)} />
        <input className={`${inputCls} min-w-48 flex-1`} placeholder="Note for the publisher (optional)" aria-label="Note for the publisher" value={note} onChange={(e) => setNote(e.target.value)} />
        <button className={btnCls}>Request document</button>
      </form>
      {rows.length === 0 ? (
        <p className="mt-4 text-sm text-slate-500">No document requests yet.</p>
      ) : rows.map((r) => (
        <div key={r.id} className="mt-3 rounded-lg bg-slate-50 px-3 py-2 text-sm">
          <p className="font-semibold">{r.documentType} <span className="ml-2 font-normal text-slate-500">{emailOf(r.profileId)} · {r.status} · {r.createdAt.slice(0, 10)}</span></p>
          {r.note && <p className="text-slate-600">{r.note}</p>}
          {(r.status === 'requested' || r.status === 'submitted') && (
            <p className="mt-1 flex gap-2">
              <button type="button" className="font-semibold text-amber-700" onClick={() => decide(r, 'approved')}>Approve</button>
              <button type="button" className="font-semibold text-red-700" onClick={() => decide(r, 'declined')}>Decline</button>
            </p>
          )}
        </div>
      ))}
    </Card>
  )
}

export function AdminCompliance() {
  const { user } = useAuth()
  const [liveProfiles, setLiveProfiles] = useState<Profile[] | null>(null)
  const [error, setError] = useState('')
  const [reasons, setReasons] = useState<Record<string, string>>({})
  const [notice, setNotice] = useState('')
  const [aaSettings, setAaSettings] = useState<AutoApprovalSettings | null>(null)
  const [aaChecks, setAaChecks] = useState<AutoApprovalCheck[]>([])
  const [checkingId, setCheckingId] = useState('')
  const loadChecks = () => { getAutoApprovalChecks().then(setAaChecks); getAutoApprovalSettings().then(setAaSettings) }
  // New-System Phase 3 (3.4): link delivery rows — failed rows are the
  // admin alert, and an approved account with no row at all is the
  // silent-failure case (the trigger never ran).
  const [deliveries, setDeliveries] = useState<LinkDelivery[]>([])
  const [retryingId, setRetryingId] = useState('')
  const loadDeliveries = () => { listLinkDeliveries().then(setDeliveries) }
  const retryDelivery = async (profileId: string, email: string) => {
    setRetryingId(profileId)
    const r = await retryLinkDelivery(profileId)
    setRetryingId('')
    if (r.error) { setError(r.error); return }
    setError('')
    setNotice(r.status === 'ready' ? `Link ready for ${email}.` : `Still failed for ${email}: ${r.reason ?? 'no reason recorded.'}`)
    loadDeliveries()
  }
  useEffect(() => { getProfiles().then(setLiveProfiles); loadChecks(); loadDeliveries() }, [])
  const profiles = liveProfiles ?? []
  const latestCheckByProfile = new Map<string, AutoApprovalCheck>()
  for (const c of aaChecks) {
    if (c.profileId && !latestCheckByProfile.has(c.profileId)) latestCheckByProfile.set(c.profileId, c)
  }

  const flipKillSwitch = async () => {
    if (!aaSettings) return
    const r = await setAutoApproveEnabled(!aaSettings.autoApproveEnabled)
    if (r.error) { setError(r.error); return }
    setError('')
    setNotice(`Auto-approve switch is now ${!aaSettings.autoApproveEnabled ? 'ON' : 'OFF'}.${aaSettings.mode === 'live' ? (!aaSettings.autoApproveEnabled ? ' Clean confirmed signups will now approve automatically; flagged signups still go to a person.' : ' Approvals fall back to manual.') : ' Review mode still applies: nothing is approved automatically.'}`)
    loadChecks()
  }

  const runCheck = async (p: Profile) => {
    setCheckingId(p.id)
    const r = await runAutoApprovalCheck(p.id)
    setCheckingId('')
    if (r.error) { setError(r.error); return }
    setError('')
    setNotice(`Check ran for ${p.email}: ${r.check?.verdict === 'flagged' ? `flagged (score ${r.check?.score})` : `passed the rules (score ${r.check?.score})`}${r.check?.verdict === 'flagged' ? ' — still pending until a person approves.' : (r.check?.autoApproved ? ' — approved automatically.' : ' — still pending (switch OFF or review mode); a person approves.')}`)
    loadChecks()
  }

  const decide = async (p: Profile, to: 'approved' | 'rejected') => {
    const reason = (reasons[p.id] ?? '').trim()
    if (to === 'rejected' && !reason) { setNotice(`A reason is required to reject ${p.email}.`); return }
    if (!user) return
    const r = await decideProfile(p.id, to, user.id, `${p.email} (${p.role}) ${to}${reason ? ` — ${reason}` : ''}.`)
    if (r.error) { setError(r.error); return }
    setError('')
    setNotice(`${p.email} ${to}.`)
    setReasons((r) => { const n = { ...r }; delete n[p.id]; return n })
    getProfiles().then(setLiveProfiles)
  }

  const suspend = async (p: Profile, to: 'suspended' | 'approved') => {
    const reason = (reasons[p.id] ?? '').trim()
    if (to === 'suspended' && !reason) { setNotice(`A reason is required to suspend ${p.email}.`); return }
    if (!user) return
    const detail = `${p.email} → ${to}${reason ? ` — ${reason}` : ''}.`
    const r = await decideProfile(p.id, to === 'suspended' ? 'suspended' : 'approved', user.id, detail)
    if (r.error) { setError(r.error); return }
    setError('')
    setNotice(`${p.email} ${to === 'suspended' ? 'suspended' : 'reinstated'}.`)
    setReasons((r) => { const n = { ...r }; delete n[p.id]; return n })
    getProfiles().then(setLiveProfiles)
  }

  const pending = profiles.filter((p) => p.status === 'pending')
  const decided = profiles.filter((p) => p.status !== 'pending')
  const flagged = pending.filter((p) => latestCheckByProfile.get(p.id)?.verdict === 'flagged')
  // New-System Phase 3 (3.4): failed deliveries are the alert; an
  // approved account with no delivery row means the trigger never ran.
  const failedDeliveries = deliveries.filter((d) => d.status === 'failed')
  const readyDeliveries = deliveries.filter((d) => d.status === 'ready')
  const deliveryByProfile = new Map(deliveries.map((d) => [d.profileId, d]))
  const missingDelivery = profiles.filter((p) => p.status === 'approved' && !deliveryByProfile.has(p.id))
  const deliveryEmail = (profileId: string) => profiles.find((p) => p.id === profileId)?.email ?? profileId
  const checkLine = (p: Profile) => {
    const c = latestCheckByProfile.get(p.id)
    if (!c) return 'No check run yet.'
    const why = c.reasons.length > 0 ? ` — ${c.reasons.map((r) => r.detail).join(' ')}` : ''
    return c.verdict === 'flagged'
      ? `Flagged · score ${c.score}/100${why}`
      : `Passed the rules · score ${c.score}/100${c.autoApproved ? ' — approved automatically.' : (aaSettings?.mode === 'live' ? ' — approved automatically once the check runs (switch ON).' : ' — still needs a person\'s approval.')}`
  }
  const reasonInput = (p: Profile, placeholder: string) => (
    <input className={`${inputCls} w-full`} placeholder={placeholder} aria-label={placeholder} value={reasons[p.id] ?? ''} onChange={(e) => setReasons((r) => ({ ...r, [p.id]: e.target.value }))} />
  )
  return (
    <div className="space-y-4">
      {notice && <p className="rounded-lg bg-green-50 px-3 py-2 text-sm text-green-800">{notice}</p>}
      {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
      <AdminDocumentRequests profiles={profiles} />
      {/* New-System Phase 2 (2.5): the kill switch. LIVE since the
          switch-on (migration 038): with the switch ON, a confirmed
          signup with no fraud signals is approved automatically the
          moment the email is confirmed; flagged signups still wait
          for a person below. Turning the switch OFF falls back to
          manual approvals instantly. */}
      <Card title={aaSettings?.mode === 'live' ? 'Auto-approval — live' : 'Auto-approval — review mode'}>
        <div className="flex flex-wrap items-center gap-3">
          <span className={`h-2.5 w-2.5 rounded-full ${aaSettings?.autoApproveEnabled ? 'bg-amber-500' : 'bg-slate-400'}`} />
          <p className="text-sm text-slate-700">
            {aaSettings === null ? 'Loading…' : aaSettings.mode === 'review'
              ? `Review mode — auto-approve is OFF. The check runs and scores, but no signup is approved automatically. Switch is ${aaSettings.autoApproveEnabled ? 'ON (still approves nothing while the mode is review)' : 'OFF'}.`
              : aaSettings.autoApproveEnabled
                ? 'Auto-approve is ON — clean confirmed signups are approved automatically; flagged signups wait for a person.'
                : 'Auto-approve is OFF — approvals are manual.'}
          </p>
          <button className={btnCls} onClick={flipKillSwitch} disabled={aaSettings === null}>
            {aaSettings?.autoApproveEnabled ? 'Turn auto-approve off' : 'Turn auto-approve on'}
          </button>
        </div>
        <p className="mt-2 text-xs text-slate-500">Rules: email confirmed + no fraud signals. The signup score is email confirmation + signup velocity only — the Phase 3.1 fraud scoring scores conversions, not signups, and holds suspicious conversions separately. It also has no per-signup IP or browser signal: none is captured at signup today. Every check is logged with its reason, and the log cannot be edited.</p>
      </Card>
      <Card title="Link setup">
        <p className="mb-3 text-sm text-slate-500">First-link delivery for approved accounts — the smartlink is assigned the moment an approval lands, on either approval path. {readyDeliveries.length} ready · {failedDeliveries.length} failed · {missingDelivery.length} approved with no link record.</p>
        {failedDeliveries.length === 0 && missingDelivery.length === 0 ? <Empty text="All approved accounts have their links ready." /> : (<>
          {failedDeliveries.map((d) => (
            <div key={d.profileId} className="border-b border-slate-100 py-3 last:border-0">
              <p className="text-sm font-medium">{deliveryEmail(d.profileId)} · link setup failed</p>
              <p className="mt-1 text-sm text-amber-800">{d.failureReason ?? 'No reason recorded.'}</p>
              <button className={`${ghostCls} mt-2`} onClick={() => retryDelivery(d.profileId, deliveryEmail(d.profileId))} disabled={retryingId === d.profileId}>{retryingId === d.profileId ? 'Retrying…' : 'Retry link setup'}</button>
            </div>
          ))}
          {missingDelivery.map((p) => (
            <div key={p.id} className="border-b border-slate-100 py-3 last:border-0">
              <p className="text-sm font-medium">{p.email} · approved but no link record — the approval trigger never wrote one</p>
              <button className={`${ghostCls} mt-2`} onClick={() => retryDelivery(p.id, p.email)} disabled={retryingId === p.id}>{retryingId === p.id ? 'Retrying…' : 'Retry link setup'}</button>
            </div>
          ))}
        </>)}
      </Card>
      <Card title="Flagged signups">
        <p className="mb-3 text-sm text-slate-500">Signups the check flagged, with the reason shown. Approve or decline with one tap — the decision uses the same approval path as the queue below, so the audit and status behaviour are identical.</p>
        {flagged.length === 0 ? <Empty text="No flagged signups — nothing the check held back." /> : flagged.map((p) => (
          <div key={p.id} className="border-b border-slate-100 py-3 last:border-0">
            <p className="text-sm font-medium">{p.fullName ?? '—'} · {p.email} · {p.role}</p>
            <p className="mt-1 text-sm text-amber-800">{checkLine(p)}</p>
            <div className="mt-2 flex flex-wrap gap-2">
              <div className="min-w-48 flex-1">{reasonInput(p, 'Reason (required to reject)')}</div>
              <button className={btnCls} onClick={() => decide(p, 'approved')}>Approve</button>
              <button className={dangerCls} onClick={() => decide(p, 'rejected')}>Reject</button>
            </div>
          </div>
        ))}
      </Card>
      <Card title="KYC review queue">
        <p className="mb-3 text-sm text-slate-500">Accounts pending review cannot run offers until approved. Rejection and suspension always need a written reason, and every decision is recorded in the audit log.</p>
        {pending.length === 0 ? <Empty text="No accounts waiting for review." /> : pending.map((p) => (
          <div key={p.id} className="border-b border-slate-100 py-3 last:border-0">
            <p className="text-sm font-medium">{p.fullName ?? '—'} · {p.email} · {p.role}</p>
            <p className="mt-1 text-sm text-slate-600">
              Traffic: {p.trafficSource ?? '—'} · Vertical: {p.vertical ?? '—'} · GEO: {p.geo ?? '—'} ·
              Volume: {p.volume ?? '—'} · Payment: {p.paymentMethod ?? '—'}
            </p>
            <p className="mt-1 text-sm text-slate-600">Auto-approval check: {checkLine(p)}</p>
            <div className="mt-2 flex flex-wrap gap-2">
              <div className="min-w-48 flex-1">{reasonInput(p, 'Reason (required to reject)')}</div>
              <button className={ghostCls} onClick={() => runCheck(p)} disabled={checkingId === p.id}>{checkingId === p.id ? 'Checking…' : 'Run check'}</button>
              <button className={btnCls} onClick={() => decide(p, 'approved')}>Approve</button>
              <button className={dangerCls} onClick={() => decide(p, 'rejected')}>Reject</button>
            </div>
          </div>
        ))}
      </Card>
      <Card title="Accounts">
        {decided.map((p) => (
          <div key={p.id} className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 py-2 text-sm last:border-0">
            <span>{p.fullName ?? '—'} · {p.email} · {p.role} · {p.status}{p.reviewNote ? ` — “${p.reviewNote}”` : ''}</span>
            <span className="flex gap-2">
              {p.status === 'approved' && (<>
                <div className="w-48">{reasonInput(p, 'Reason (required to suspend)')}</div>
                <button className={dangerCls} onClick={() => suspend(p, 'suspended')}>Suspend</button>
              </>)}
              {p.status === 'suspended' && <button className={ghostCls} onClick={() => suspend(p, 'approved')}>Reinstate</button>}
            </span>
          </div>
        ))}
      </Card>
      <Card title="Compliance rules">
        <ul className="list-disc space-y-2 pl-5 text-sm text-slate-600">
          <li>Offer terms must state the conversion definition, payout model and traffic rules.</li>
          <li>Accounts pending review cannot run offers until approved.</li>
          <li>Fraud signals are reviewed by a person; no conversion is auto-rejected.</li>
          <li>Auto-approval follows the switch in Settings: when it is on, a confirmed signup with no fraud signals is approved automatically; flagged signups always wait for a person, and the check log cannot be edited.</li>
          <li>Ledger entries are immutable; corrections are made by reversing and re-issuing, not by editing.</li>
        </ul>
      </Card>
    </div>
  )
}

export function AdminAuditLogs() {
  const [auditLog, setAuditLog] = useState<AuditLogEntry[]>([])
  const [q, setQ] = useState('')
  const [entity, setEntity] = useState('')
  const [action, setAction] = useState('')
  useEffect(() => { getAuditLogs().then(setAuditLog) }, [])
  const entities = [...new Set(auditLog.map((e) => e.entityType).filter((t): t is string => !!t))]
  const actions = [...new Set(auditLog.map((e) => e.action))]
  const filtered = auditLog.filter(
    (e) =>
      (!entity || e.entityType === entity) &&
      (!action || e.action === action) &&
      (!q || `${e.actorId ?? ''} ${e.action} ${e.entityId ?? ''} ${e.details ?? ''}`.toLowerCase().includes(q.toLowerCase())),
  )
  return (
    <Card title={`Audit logs (${filtered.length} of ${auditLog.length})`}>
      <p className="mb-3 text-sm text-slate-500">The network's audit trail from the database — KYC decisions, payout decisions, suspensions and other recorded actions.</p>
      <div className="mb-4 flex flex-wrap gap-2">
        <input className={inputCls} placeholder="Search actor, action, detail…" aria-label="Search actor, action, detail" value={q} onChange={(e) => setQ(e.target.value)} />
        <select className={inputCls} aria-label="Filter by entity" value={entity} onChange={(e) => setEntity(e.target.value)}>
          <option value="">All entities</option>
          {entities.map((t) => <option key={t}>{t}</option>)}
        </select>
        <select className={inputCls} aria-label="Filter by action" value={action} onChange={(e) => setAction(e.target.value)}>
          <option value="">All actions</option>
          {actions.map((a) => <option key={a}>{a}</option>)}
        </select>
      </div>
      {filtered.length === 0 ? <Empty text="No audit entries match the filters." /> : (
        <div className="overflow-x-auto"><table className="w-full min-w-[640px] text-sm">
          <thead><tr className="text-left text-slate-500"><th className="py-2">Time</th><th>Actor</th><th>Action</th><th>Entity</th><th>Detail</th></tr></thead>
          <tbody>{filtered.map((e) => (
            <tr key={e.id} className="border-t border-slate-100">
              <td className="py-2 whitespace-nowrap">{e.createdAt.slice(0, 19).replace('T', ' ')}</td>
              <td className="font-mono text-xs">{e.actorId ? `${e.actorId.slice(0, 8)}…` : '—'}</td><td className="font-mono">{e.action}</td>
              <td>{e.entityType ?? ''} <span className="font-mono text-slate-500">{e.entityId ?? ''}</span></td>
              <td>{e.details ?? ''}</td>
            </tr>
          ))}</tbody>
        </table></div>
      )}
    </Card>
  )
}

export function AdminSettings() {
  const s = NETWORK_SETTINGS
  const rows: [string, string][] = [
    ['Network name', s.networkName],
    ['Support email', s.supportEmail],
    ['Default currency', s.defaultCurrency],
    ['Minimum payout', `$${s.minPayout.toFixed(2)}`],
    ['Payout schedule', s.payoutSchedule],
    ['New accounts require approval', s.requireApproval ? 'Yes' : 'No'],
  ]
  return (
    <div className="space-y-4">
      <Card title="Network settings">
        <p className="mb-3 text-sm text-slate-500">These are the network's live terms. They are set in code (lib/network-settings.ts) and match the public pricing page — there is no settings table yet, so nothing here is editable in the browser.</p>
        <dl className="grid gap-2 text-sm sm:grid-cols-2">
          {rows.map(([k, v]) => (
            <div key={k}><dt className="text-slate-500">{k}</dt><dd className="font-medium">{v}</dd></div>
          ))}
        </dl>
      </Card>
      <AdminReferralSettings />
      <AdminCompetitions />
      <AdminDomains />
      <AdminStaffPermissions />
    </div>
  )
}

/** Phase 4.1 (admin) — the referral rate. No rate has been set and
 *  none is picked here: the field starts empty, and leaving it empty
 *  keeps the programme without an earnings line. Setting a rate is
 *  Sojib's call; this is only the control that records it. */
function AdminReferralSettings() {
  const [rateBps, setRateBps] = useState<number | null>(null)
  const [input, setInput] = useState('')
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const load = () => { getReferralSettings().then((r) => { setRateBps(r.rateBps); setInput(r.rateBps === null ? '' : String(r.rateBps / 100)) }) }
  useEffect(() => { load() }, [])
  const save = async (e: FormEvent) => {
    e.preventDefault()
    const pct = Number(input)
    if (input.trim() === '' || !Number.isFinite(pct) || pct < 0 || pct > 100) { setError('Enter a rate between 0 and 100, or clear it to unset.'); return }
    const r = await setReferralRate(Math.round(pct * 100))
    if (r.error) { setError(r.error); return }
    setError('')
    setNotice(`Referral rate set to ${pct}%.`)
    load()
  }
  const unset = async () => {
    const r = await setReferralRate(null)
    if (r.error) { setError(r.error); return }
    setError('')
    setNotice('Referral rate unset — the affiliate page hides the earnings line again.')
    load()
  }
  return (
    <Card title="Referral programme — rate">
      <p className="mb-3 text-sm text-slate-500">The referral rate is Sojib's call. Until a rate is set, affiliates see their link and their referral count, but no earnings line and no percentage anywhere.</p>
      <p className="mb-3 text-sm">Current rate: <span className="font-semibold">{rateBps === null ? 'Not set' : `${(rateBps / 100).toString()}%`}</span></p>
      {error && <p className="mb-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
      {notice && <p className="mb-3 rounded-lg bg-green-50 px-3 py-2 text-sm text-green-800">{notice}</p>}
      <form onSubmit={save} className="flex flex-wrap gap-2">
        <input className={`${inputCls} w-32`} type="number" min="0" max="100" step="0.5" placeholder="Rate %" aria-label="Referral rate percent" value={input} onChange={(e) => setInput(e.target.value)} />
        <button className={btnCls}>Save rate</button>
        <button type="button" className={ghostCls} onClick={unset}>Unset rate</button>
      </form>
    </Card>
  )
}

/** Phase 4.2 (admin) — define competitions. The prize is typed here in
 *  the admin's own words and stays blank until written — never a
 *  pre-filled amount. The leaderboard is built from real conversions. */
function AdminCompetitions() {
  const [rows, setRows] = useState<Competition[]>([])
  const [name, setName] = useState('')
  const [description, setDescription] = useState('')
  const [startsAt, setStartsAt] = useState('')
  const [endsAt, setEndsAt] = useState('')
  const [prize, setPrize] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const load = () => { getCompetitions().then(setRows) }
  useEffect(() => { load() }, [])
  const create = async (e: FormEvent) => {
    e.preventDefault()
    if (!name.trim() || !startsAt || !endsAt) { setError('Name, start and end are required.'); return }
    if (endsAt <= startsAt) { setError('The end must be after the start.'); return }
    const r = await createCompetition({ name: name.trim(), description: description.trim(), startsAt: new Date(startsAt).toISOString(), endsAt: new Date(endsAt).toISOString(), prizeDescription: prize.trim() })
    if (r.error) { setError(r.error); return }
    setError('')
    setNotice('Competition created as a draft — activate it when it should go live.')
    setName(''); setDescription(''); setStartsAt(''); setEndsAt(''); setPrize('')
    load()
  }
  const flip = async (c: Competition, to: 'draft' | 'active' | 'ended') => {
    const r = await setCompetitionStatus(c.id, to)
    if (r.error) { setError(r.error); return }
    setNotice(`“${c.name}” is now ${to}.`)
    load()
  }
  return (
    <Card title="Competitions">
      <p className="mb-3 text-sm text-slate-500">Manual first: define the contest, then activate it. The leaderboard counts approved results from real conversions in the period — nothing else.</p>
      {error && <p className="mb-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
      {notice && <p className="mb-3 rounded-lg bg-green-50 px-3 py-2 text-sm text-green-800">{notice}</p>}
      <form onSubmit={create} className="space-y-2">
        <input className={`${inputCls} w-full`} placeholder="Competition name" aria-label="Competition name" value={name} onChange={(e) => setName(e.target.value)} />
        <input className={`${inputCls} w-full`} placeholder="Description (optional)" aria-label="Competition description" value={description} onChange={(e) => setDescription(e.target.value)} />
        <div className="flex flex-wrap gap-2">
          <label className="text-sm text-slate-500">Starts <input type="datetime-local" className={inputCls} aria-label="Competition start" value={startsAt} onChange={(e) => setStartsAt(e.target.value)} /></label>
          <label className="text-sm text-slate-500">Ends <input type="datetime-local" className={inputCls} aria-label="Competition end" value={endsAt} onChange={(e) => setEndsAt(e.target.value)} /></label>
        </div>
        <input className={`${inputCls} w-full`} placeholder="Prize, in your own words — leave blank if not decided yet" aria-label="Prize description" value={prize} onChange={(e) => setPrize(e.target.value)} />
        <button className={btnCls}>Create competition</button>
      </form>
      {rows.length === 0 ? (
        <p className="mt-4 text-sm text-slate-500">No competitions defined yet — the affiliate tab says so until one is created.</p>
      ) : rows.map((c) => (
        <div key={c.id} className="mt-3 rounded-lg bg-slate-50 px-3 py-2 text-sm">
          <p className="font-semibold">{c.name} <span className="ml-2 font-normal text-slate-500">{c.status} · {c.startsAt.slice(0, 10)} to {c.endsAt.slice(0, 10)}</span></p>
          <p className="text-slate-600">Prize: {c.prizeDescription || 'Not written yet.'}</p>
          <p className="mt-1 flex gap-2">
            {c.status === 'draft' && <button type="button" className="font-semibold text-amber-700" onClick={() => flip(c, 'active')}>Activate</button>}
            {c.status === 'active' && <button type="button" className="font-semibold text-amber-700" onClick={() => flip(c, 'ended')}>End</button>}
            {c.status === 'ended' && <button type="button" className="font-semibold text-slate-600" onClick={() => flip(c, 'draft')}>Back to draft</button>}
          </p>
        </div>
      ))}
    </Card>
  )
}

/** Phase 4.4 (admin) — every registered custom tracking domain, with
 *  the status flip. A domain goes live only after the DNS check on
 *  the Cloudflare side; the connection step there is still owed, so
 *  nothing here can claim a domain is live before it is. */
function AdminDomains() {
  const [rows, setRows] = useState<TrackingDomain[]>([])
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const load = () => { getAllDomains().then(setRows) }
  useEffect(() => { load() }, [])
  const flip = async (d: TrackingDomain, status: TrackingDomain['status'], ssl: TrackingDomain['sslStatus']) => {
    const r = await setDomainStatus(d.id, status, ssl)
    if (r.error) { setError(r.error); return }
    setNotice(`${d.hostname} is now ${status}.`)
    load()
  }
  return (
    <Card title="Custom tracking domains">
      <p className="mb-3 text-sm text-slate-500">Domains affiliates registered. Switch one on only after its CNAME to go.affilayer.com is verified — the Cloudflare custom-hostname step that makes it actually resolve is still owed.</p>
      {error && <p className="mb-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
      {notice && <p className="mb-3 rounded-lg bg-green-50 px-3 py-2 text-sm text-green-800">{notice}</p>}
      {rows.length === 0 ? (
        <p className="text-sm text-slate-500">No domains registered yet.</p>
      ) : rows.map((d) => (
        <div key={d.id} className="mt-3 rounded-lg bg-slate-50 px-3 py-2 text-sm">
          <p className="font-mono font-semibold">{d.hostname} <span className="ml-2 font-sans font-normal text-slate-500">{d.status} · SSL {d.sslStatus}</span></p>
          <p className="text-xs text-slate-500">Registered {d.createdAt.slice(0, 10)}{d.verifiedAt ? ` · Live since ${d.verifiedAt.slice(0, 10)}` : ''}</p>
          <p className="mt-1 flex flex-wrap gap-2">
            {d.status !== 'verifying' && <button type="button" className="font-semibold text-amber-700" onClick={() => flip(d, 'verifying', 'pending')}>Mark verifying</button>}
            {d.status !== 'active' && <button type="button" className="font-semibold text-amber-700" onClick={() => flip(d, 'active', 'active')}>Mark live</button>}
            {d.status !== 'failed' && <button type="button" className="font-semibold text-red-700" onClick={() => flip(d, 'failed', 'failed')}>Mark failed</button>}
          </p>
        </div>
      ))}
    </Card>
  )
}

/** Phase 4.6 (admin) — who on the team may see financial information.
 *  Minimal on purpose: the team is one super_admin today, and a
 *  super_admin always sees financial information. The toggle below
 *  only ever applies to a network_manager, when one exists. */
function AdminStaffPermissions() {
  const [staff, setStaff] = useState<Profile[]>([])
  const [grants, setGrants] = useState<Map<string, boolean>>(new Map())
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const load = () => {
    getProfiles().then((ps) => setStaff(ps.filter((p) => p.role === 'super_admin' || p.role === 'network_manager')))
    getStaffPermissions().then(setGrants)
  }
  useEffect(() => { load() }, [])
  const toggle = async (p: Profile, allowed: boolean) => {
    const r = await setStaffFinancialPermission(p.id, allowed)
    if (r.error) { setError(r.error); return }
    setNotice(`${p.email} ${allowed ? 'can now' : 'can no longer'} see financial information.`)
    load()
  }
  return (
    <Card title="Financial-info permission">
      <p className="mb-3 text-sm text-slate-500">Controls who on the team sees financial information (ledger, payouts). The team is one super_admin today — a super_admin always sees it, so this gates nobody yet.</p>
      {error && <p className="mb-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
      {notice && <p className="mb-3 rounded-lg bg-green-50 px-3 py-2 text-sm text-green-800">{notice}</p>}
      {staff.length === 0 ? (
        <p className="text-sm text-slate-500">No team staff yet.</p>
      ) : staff.map((p) => (
        <div key={p.id} className="mt-3 rounded-lg bg-slate-50 px-3 py-2 text-sm">
          <p className="font-semibold">{p.email} <span className="ml-2 font-normal text-slate-500">{p.role}</span></p>
          {p.role === 'super_admin' ? (
            <p className="text-slate-600">Always sees financial information.</p>
          ) : (
            <p className="mt-1">
              {grants.get(p.id) ? 'Can see financial information. ' : 'Cannot see financial information. '}
              <button type="button" className="font-semibold text-amber-700" onClick={() => toggle(p, !grants.get(p.id))}>{grants.get(p.id) ? 'Revoke' : 'Grant'}</button>
            </p>
          )}
        </div>
      ))}
    </Card>
  )
}

export function AdminDeposits() {
  const { user } = useAuth()
  const [deposits, setDeposits] = useState<AdvertiserDeposit[]>([])
  const [amounts, setAmounts] = useState<Record<string, string>>({})
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const load = () => { getAllDeposits().then(setDeposits) }
  useEffect(() => { load() }, [])
  const credit = async (d: AdvertiserDeposit) => {
    const value = Number(amounts[d.id])
    if (!Number.isFinite(value) || value <= 0) { setError('Enter the USD amount actually received — read it off the NOWPayments dashboard, never guess.'); return }
    if (!user) return
    const r = await creditDepositManually(d.id, value, user.id)
    if (r.error) { setError(r.error); return }
    setError('')
    setNotice(`Deposit credited $${value.toFixed(2)}.`)
    load()
  }
  return (
    <div className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-3">
        <Stat label="Deposits" icon="wallet" value={String(deposits.length)} />
        <Stat label="Waiting / partial" icon="clock" value={String(deposits.filter((d) => d.status === 'waiting' || d.status === 'partially_paid').length)} />
        <Stat label="Credited (USD)" icon="banknote" value={`$${deposits.filter((d) => d.status === 'finished').reduce((sum, d) => sum + d.amountUsd, 0).toFixed(2)}`} />
      </div>
      <Card title="Advertiser deposits">
        <p className="mb-3 text-sm text-slate-500">Deposits credit automatically when NOWPayments confirms a full payment. A partially-paid deposit can be credited manually here — enter the USD amount actually received, read off the NOWPayments dashboard.</p>
        {error && <p className="mb-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
        {notice && <p className="mb-3 rounded-lg bg-green-50 px-3 py-2 text-sm text-green-800">{notice}</p>}
        {deposits.length === 0 ? <Empty text="No deposits yet." /> : (
          <div className="overflow-x-auto"><table className="w-full min-w-[640px] text-sm">
            <thead><tr className="text-left text-slate-500"><th className="py-2">Date</th><th>Advertiser</th><th>Amount</th><th>Paid in</th><th>Status</th><th>Invoice</th><th /></tr></thead>
            <tbody>{deposits.map((d) => (
              <tr key={d.id} className="border-t border-slate-100">
                <td className="py-2">{d.createdAt.slice(0, 10)}</td>
                <td className="font-mono text-xs">{d.advertiserId.slice(0, 8)}…</td>
                <td>${d.amountUsd.toFixed(2)} {d.currency}</td>
                <td>{d.npPayCurrency ? `${d.npPayAmount ?? ''} ${d.npPayCurrency}` : '—'}</td>
                <td>{d.status}{d.adminNote ? ` — ${d.adminNote}` : ''}</td>
                <td className="font-mono text-xs">{d.npInvoiceId ?? '—'}</td>
                <td className="text-right">
                  {(d.status === 'waiting' || d.status === 'partially_paid') && (
                    <span className="flex justify-end gap-2">
                      <input className={`${inputCls} w-28`} type="number" min="0" step="0.01" placeholder="USD received" aria-label="USD amount received" value={amounts[d.id] ?? ''} onChange={(e) => setAmounts((a) => ({ ...a, [d.id]: e.target.value }))} />
                      <button className={btnCls} onClick={() => credit(d)}>Credit manually</button>
                    </span>
                  )}
                </td>
              </tr>
            ))}</tbody>
          </table></div>
        )}
      </Card>
    </div>
  )
}

export function AdminTickets() {
  const [tickets, setTickets] = useState<SupportTicket[]>([])
  const [error, setError] = useState('')
  const [available, setAvailable] = useState<boolean | null>(null)
  const [openThread, setOpenThread] = useState<string | null>(null)
  const [threads, setThreads] = useState<Record<string, SupportMessage[]>>({})
  const [replies, setReplies] = useState<Record<string, string>>({})
  const load = () => { getTickets().then(setTickets) }
  useEffect(() => { load(); getSupportAvailability().then(setAvailable) }, [])
  const flip = async () => {
    if (available === null) return
    const r = await setSupportAvailability(!available)
    if (r.error) { setError(r.error); return }
    setAvailable(!available)
    setError('')
  }
  const toggleThread = async (t: SupportTicket) => {
    if (openThread === t.id) { setOpenThread(null); return }
    setOpenThread(t.id)
    const ms = await getSupportMessages(t.id)
    setThreads((th) => ({ ...th, [t.id]: ms }))
  }
  const reply = async (t: SupportTicket) => {
    const body = (replies[t.id] ?? '').trim()
    if (!body || !supabase) return
    const r = await sendSupportMessage(t.id, body, 'admin')
    if (r.error) { setError(r.error); return }
    setReplies((rp) => ({ ...rp, [t.id]: '' }))
    const ms = await getSupportMessages(t.id)
    setThreads((th) => ({ ...th, [t.id]: ms }))
    if (t.status === 'open') {
      await supabase.from('support_tickets').update({ status: 'in_progress' }).eq('id', t.id)
      load()
    }
  }
  const advance = async (t: SupportTicket) => {
    if (t.status === 'closed' || !supabase) return
    const next = t.status === 'open' ? 'in_progress' : 'closed'
    const { error: e } = await supabase.from('support_tickets').update({ status: next }).eq('id', t.id)
    if (e) { setError(e.message); return }
    setError('')
    load()
  }
  return (
    <div className="space-y-4">
      {/* New-System Phase 1 (1.1): the availability flag the affiliate
          dashboard reads live. Default offline; flip it on only when
          someone is actually watching tickets. No hours are set
          anywhere, so none are shown — and no response-time promise. */}
      <Card title="Support availability">
        <div className="flex flex-wrap items-center gap-3">
          <span className={`h-2.5 w-2.5 rounded-full ${available ? 'bg-green-600' : 'bg-slate-400'}`} />
          <p className="text-sm text-slate-700">
            {available === null ? 'Loading…' : available
              ? 'Support shows as online on the affiliate dashboard.'
              : 'Support shows as offline on the affiliate dashboard — affiliates see the leave-a-message form.'}
          </p>
          <button className={btnCls} onClick={flip} disabled={available === null}>
            {available ? 'Mark unavailable' : 'Mark available'}
          </button>
        </div>
        <p className="mt-2 text-xs text-slate-500">Telegram bridge: not connected — no AffiLayer support bot exists yet (migration 034 holds the placeholders). Tickets are answered here until the bridge is provisioned.</p>
      </Card>
      <Card title="Support tickets">
        {error && <p className="mb-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
        {tickets.length === 0 ? <Empty text="No tickets yet." /> : tickets.map((t) => (
          <div key={t.id} className="border-b border-slate-100 py-2 text-sm last:border-0">
            <div className="flex items-center justify-between gap-3">
              <div>
                <p className="font-medium">{t.subject} <span className="ml-2 text-slate-500">· {t.status}</span></p>
                <p className="text-slate-600">{t.message}</p>
              </div>
              <span className="flex shrink-0 gap-2">
                <button className={ghostCls} onClick={() => toggleThread(t)}>{openThread === t.id ? 'Hide conversation' : 'Conversation'}</button>
                {t.status !== 'closed' && (
                  <button className={ghostCls} onClick={() => advance(t)}>
                    {t.status === 'open' ? 'Start handling' : 'Close'}
                  </button>
                )}
              </span>
            </div>
            {openThread === t.id && (
              <div className="mt-3 space-y-2 rounded-xl bg-slate-50 px-3 py-3">
                {(threads[t.id] ?? []).length === 0
                  ? <p className="text-slate-500">No messages in this ticket yet — the ticket description above is the whole message so far.</p>
                  : (threads[t.id] ?? []).map((m) => (
                    <p key={m.id} className="text-slate-700"><span className="font-semibold">{m.sender === 'admin' ? 'Team: ' : 'Affiliate: '}</span>{m.body}</p>
                  ))}
                {t.status !== 'closed' && (
                  <div className="flex gap-2 pt-1">
                    <input className={`${inputCls} min-w-0 flex-1`} placeholder="Reply…" aria-label="Reply" value={replies[t.id] ?? ''} onChange={(e) => setReplies((rp) => ({ ...rp, [t.id]: e.target.value }))} />
                    <button className={btnCls} onClick={() => reply(t)}>Reply</button>
                  </div>
                )}
              </div>
            )}
          </div>
        ))}
      </Card>
    </div>
  )
}

/** Running-Plan Phase 2 (2.4) — announcements admin. Post a short
 *  update affiliates see on their dashboard, or hide one. Every post
 *  must state a verified fact — a real offer, payout or date — never
 *  an invented number. Published rows are visible to affiliates
 *  (migration 036 RLS); only admins can post or hide. */
export function AdminAnnouncements() {
  const [posts, setPosts] = useState<Announcement[]>([])
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [error, setError] = useState('')
  const [saved, setSaved] = useState(false)
  const load = () => { getAllAnnouncements().then(setPosts) }
  useEffect(load, [])
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!title.trim() || !body.trim()) { setError('Title and text are both needed.'); return }
    const r = await createAnnouncement(title, body)
    if (r.error) { setError(r.error); return }
    setTitle('')
    setBody('')
    setError('')
    setSaved(true)
    load()
  }
  const flip = async (p: Announcement) => {
    const r = await setAnnouncementPublished(p.id, !p.published)
    if (r.error) { setError(r.error); return }
    setError('')
    load()
  }
  return (
    <div className="space-y-4">
      <Card title="Post an announcement">
        <p className="mb-3 text-sm text-slate-500">Shows on the affiliate dashboard, newest first, with its date. Post only verified facts — a real offer, payout or date. Never an invented number.</p>
        <form onSubmit={submit} className="space-y-3">
          <input className={`${inputCls} w-full`} placeholder="Title" aria-label="Title" required value={title} onChange={(e) => setTitle(e.target.value)} />
          <textarea className={`${inputCls} w-full`} rows={4} placeholder="Text — plain words, real facts only…" aria-label="Announcement text" required value={body} onChange={(e) => setBody(e.target.value)} />
          {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
          {saved && <p className="rounded-lg bg-green-50 px-3 py-2 text-sm text-green-800">Announcement posted.</p>}
          <button className={btnCls}>Post announcement</button>
        </form>
      </Card>
      <Card title="All announcements">
        {posts.length === 0 ? <Empty text="No announcements yet." /> : posts.map((p) => (
          <div key={p.id} className="border-b border-slate-100 py-3 text-sm last:border-0">
            <p className="font-semibold text-slate-900">{p.title} <span className="ml-2 font-normal text-slate-500">· {p.createdAt.slice(0, 10)} · {p.published ? 'Published' : 'Hidden'}</span></p>
            <p className="mt-1 text-slate-600">{p.body}</p>
            <button className="mt-2 font-semibold text-amber-700" onClick={() => flip(p)}>{p.published ? 'Hide' : 'Publish'}</button>
          </div>
        ))}
      </Card>
    </div>
  )
}
