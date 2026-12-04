// Data layer — Supabase only. There is no demo mode (removed entirely
// on 20 Nov 2026 under the production-grade rule): every read hits the
// real database and RLS scopes rows to the caller. We only SELECT
// user-visible tables with the anon key; clicks / conversions /
// commission_ledger writes are service-role only (see 002_rls.sql) and
// never happen from this browser code. Database rows are snake_case;
// the mappers below convert them to the shared camelCase domain types.
import { supabase, isSupabaseConfigured } from './supabase'
import { TRACKING_URL } from './tracking'
import { computeCommission } from '@affilayer/shared'
import type { AdvertiserBalance, AdvertiserDeposit, BankDetails, Campaign, Click, CommissionLedgerEntry, Conversion, NpPayout, Offer, PayoutRequest, PayoutWallet, Profile, Stats, SupportTicket } from './types'

export { isSupabaseConfigured }

export interface ReportFilters {
  from?: string
  to?: string
  offerId?: string
  country?: string
  device?: string
  source?: string
  affiliateCode?: string
}

function inRange(iso: string, f: ReportFilters): boolean {
  if (f.from && iso.slice(0, 10) < f.from) return false
  if (f.to && iso.slice(0, 10) > f.to) return false
  return true
}

type Row = Record<string, unknown>

/** In-flight request dedupe (2 Dec 2026 bug-walk): the dashboard home,
 *  the top-bar balance and getStats() all mount together and each asked
 *  for the same broad reads (offers / conversions / ledger / clicks),
 *  so one page load fired each query 3–4 times. Concurrent identical
 *  reads now share one promise; the entry is dropped when it settles,
 *  so nothing is cached past the load and no screen can go stale. */
const inFlightReads = new Map<string, Promise<unknown>>()
function dedupeRead<T>(key: string, run: () => Promise<T>): Promise<T> {
  const existing = inFlightReads.get(key) as Promise<T> | undefined
  if (existing) return existing
  const promise = run().finally(() => {
    if (inFlightReads.get(key) === promise) inFlightReads.delete(key)
  })
  inFlightReads.set(key, promise)
  return promise
}
function filterKey(f: ReportFilters): string {
  // source / affiliateCode do not change these queries (RLS scopes the
  // rows), so they are not part of the key — getStats({affiliateCode})
  // and a plain getConversions() are the same read.
  return JSON.stringify([f.from ?? '', f.to ?? '', f.offerId ?? '', f.country ?? '', f.device ?? ''])
}
const str = (r: Row, k: string): string | undefined => (typeof r[k] === 'string' ? (r[k] as string) : undefined)
const num = (r: Row, k: string): number | undefined => (typeof r[k] === 'number' ? (r[k] as number) : undefined)
const arr = (r: Row, k: string): string[] | undefined => (Array.isArray(r[k]) ? (r[k] as string[]) : undefined)

export function mapOffer(r: Row): Offer {
  return {
    id: String(r.id), name: String(r.name ?? ''), advertiserId: str(r, 'advertiser_id'),
    organizationId: str(r, 'organization_id'),
    campaignId: str(r, 'campaign_id'), payout: num(r, 'payout') ?? 0, currency: String(r.currency ?? 'USD'),
    payoutModel: (r.payout_model as Offer['payoutModel']) ?? 'CPA', status: (r.status as Offer['status']) ?? 'active',
    // M-05: rate_bps was dropped here, so the UI showed a CPS offer's
    // SALE value ($12) as if it were the payout — the real commission
    // is payout * rateBps / 10000 ($1.20 at 10%). Mapped through now.
    rateBps: num(r, 'rate_bps') ?? undefined,
    landingUrl: String(r.landing_url ?? ''), countries: arr(r, 'countries'), devices: arr(r, 'devices'),
    trafficSources: arr(r, 'traffic_sources'), capDaily: num(r, 'cap_daily') ?? null,
    capTotal: num(r, 'cap_total') ?? null, vertical: str(r, 'vertical'),
    conversionType: str(r, 'conversion_type'), approvalRequired: Boolean(r.approval_required),
    requestOnly: r.request_only === true,
    creatives: arr(r, 'creatives'), description: str(r, 'description'), createdAt: str(r, 'created_at'),
  }
}

export function mapCampaign(r: Row): Campaign {
  return {
    id: String(r.id), name: String(r.name ?? ''), advertiserId: String(r.advertiser_id ?? ''),
    organizationId: str(r, 'organization_id'),
    status: (r.status as Campaign['status']) ?? 'draft', budget: num(r, 'budget'),
    currency: String(r.currency ?? 'USD'), description: str(r, 'description'),
    startDate: str(r, 'start_date'), endDate: str(r, 'end_date'), createdAt: str(r, 'created_at'),
  }
}

export function mapClick(r: Row): Click {
  return {
    id: String(r.id), clickId: String(r.click_id ?? r.id), affiliateCode: String(r.affiliate_code ?? ''),
    offerId: String(r.offer_id ?? ''), sub1: str(r, 'sub1'), sub2: str(r, 'sub2'), sub3: str(r, 'sub3'),
    sub4: str(r, 'sub4'), sub5: str(r, 'sub5'), source: str(r, 'source'), referrer: str(r, 'referrer'),
    ip: str(r, 'ip'), userAgent: str(r, 'user_agent'), country: str(r, 'country'), device: str(r, 'device'),
    createdAt: String(r.created_at ?? ''),
  }
}

export function mapConversion(r: Row): Conversion {
  return {
    id: String(r.id), clickId: String(r.click_id ?? ''), offerId: String(r.offer_id ?? ''),
    affiliateCode: str(r, 'affiliate_code'), affiliateId: str(r, 'affiliate_id'), payout: num(r, 'payout') ?? 0, currency: String(r.currency ?? 'USD'),
    status: (r.status as Conversion['status']) ?? 'pending', idempotencyKey: String(r.idempotency_key ?? ''),
    sub1: str(r, 'sub1'), createdAt: String(r.created_at ?? ''),
    // Phase 3.1: fraud score + hold flag (migration 037). Held rows
    // never reach the affiliate — RLS hides them — but the admin
    // hold queue reads them here.
    fraudScore: num(r, 'fraud_score'),
    fraudReasons: Array.isArray(r.fraud_reasons) ? (r.fraud_reasons as Conversion['fraudReasons']) : undefined,
    held: r.held === true,
  }
}

export function mapProfile(r: Row): Profile {
  return {
    id: String(r.id), email: String(r.email ?? ''), role: (r.role as Profile['role']) ?? 'affiliate',
    fullName: str(r, 'full_name'), status: (r.status as Profile['status']) ?? 'pending',
    affiliateCode: str(r, 'affiliate_code'), trafficSource: str(r, 'traffic_source'),
    vertical: str(r, 'vertical'), geo: str(r, 'geo'), volume: str(r, 'volume'),
    paymentMethod: str(r, 'payment_method'), paymentDetails: str(r, 'payment_details'),
    company: str(r, 'company'), createdAt: str(r, 'created_at'),
    // New-System Phase 5 (migration 041): email confirmation recorded on
    // the profile so the 200 funnel can read it — auth.users is not
    // readable with the anon key.
    emailConfirmed: r.email_confirmed === true,
  }
}

/** A click counts as a real visit only — the same rule the network stats
 *  strip uses (win #4, 29 Nov 2026, see affi-stats-pull.py): the user
 *  agent starts with "Mozilla" and carries no bot / crawler / spider /
 *  facebookexternalhit / WhatsApp / headless / python / httpclient
 *  marker. A missing user agent is never human. The dashboard tiles,
 *  the onboarding track and the 200 funnel all use this one rule, so
 *  the numbers agree wherever they appear. */
export function isHumanClick(c: Click): boolean {
  const ua = c.userAgent
  if (!ua) return false
  const lower = ua.toLowerCase()
  if (!lower.startsWith('mozilla')) return false
  for (const marker of ['bot', 'crawler', 'spider', 'facebookexternalhit', 'whatsapp', 'headless', 'python', 'httpclient']) {
    if (lower.includes(marker)) return false
  }
  return true
}

/** A conversion counts as a real result when it is waiting or approved.
 *  Rejected conversions never happened as far as the affiliate is
 *  concerned, and reversed rows are undone test conversions — neither
 *  counts toward a first result, on the dashboard or in the funnel. */
export function isRealResult(c: Conversion): boolean {
  return c.status === 'approved' || c.status === 'pending'
}

/** Record this sign-in's email confirmation on the caller's own
 *  profiles row (migration 041). Fire-and-forget: a failed write is
 *  silent — the session flag in auth.tsx is the live source of truth
 *  for the signed-in user, this column is the funnel's record. Only
 *  ever called when the session user is confirmed. */
export async function markEmailConfirmed(): Promise<void> {
  if (!isSupabaseConfigured || !supabase) return
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return
  await supabase.from('profiles').update({ email_confirmed: true }).eq('id', user.id)
}

/** Parse the bank-details snapshot on a payout request row
 *  (payout_requests.payment_details jsonb). Returns undefined unless
 *  the row actually carries bank fields — USDT rows store {}. */
export function parseBankDetails(raw: unknown): BankDetails | undefined {
  let obj: Record<string, unknown> | null = null
  if (raw && typeof raw === 'object') obj = raw as Record<string, unknown>
  else if (typeof raw === 'string') {
    try { obj = JSON.parse(raw) as Record<string, unknown> } catch { return undefined }
  }
  if (!obj || typeof obj !== 'object') return undefined
  const pick = (k: string): string | undefined => (typeof obj[k] === 'string' && (obj[k] as string).trim() ? (obj[k] as string) : undefined)
  const details: BankDetails = {
    accountHolder: pick('accountHolder'), bankName: pick('bankName'), accountNumber: pick('accountNumber'),
    branch: pick('branch'), routing: pick('routing'), country: pick('country'), currency: pick('currency'),
  }
  return (details.accountHolder || details.bankName || details.accountNumber) ? details : undefined
}

export function mapPayout(r: Row): PayoutRequest {
  // The database status is 'pending'; the UI calls that state 'requested'.
  // Without this translation the admin action buttons (which check for
  // 'requested') never render for a live payout request.
  const dbStatus = String(r.status ?? 'pending')
  return {
    id: String(r.id), affiliateCode: String(r.affiliate_code ?? ''), affiliateId: str(r, 'affiliate_id'), amount: num(r, 'amount') ?? 0,
    currency: String(r.currency ?? 'USD'), status: (dbStatus === 'pending' ? 'requested' : dbStatus) as PayoutRequest['status'],
    method: str(r, 'payment_method') ?? str(r, 'method'), bankDetails: parseBankDetails(r.payment_details),
    createdAt: String(r.created_at ?? ''),
  }
}

export function mapTicket(r: Row): SupportTicket {
  return {
    // support_tickets stores the body in `description` and the owner in
    // `profile_id` (verified against the live schema 20 Nov 2026) —
    // mapping `message`/`user_id` rendered every ticket body blank.
    id: String(r.id), userId: str(r, 'profile_id'), subject: String(r.subject ?? ''),
    message: str(r, 'description') ?? str(r, 'message') ?? '', status: (r.status as SupportTicket['status']) ?? 'open',
    createdAt: String(r.created_at ?? ''),
  }
}

/** Offers loader (audit FM8, 29 Nov 2026). PostgREST caps one response
 *  at the project's max-rows (1,000 on Supabase), so a single select
 *  silently dropped every offer past the first page; and an error or a
 *  hung request rendered as "0 offers". Offers are now read page by page
 *  (stable order: created_at, then id) with a per-request timeout, and
 *  loadOffers() reports failures so screens can show a retry. */
export const OFFERS_PAGE_SIZE = 1000
export const REQUEST_TIMEOUT_MS = 15_000
const OFFERS_MAX_PAGES = 50

export class LoadError extends Error {
  constructor(message: string, readonly timedOut = false) {
    super(message)
    this.name = 'LoadError'
  }
}

function timeoutSignal(ms: number): AbortSignal | undefined {
  return typeof AbortSignal !== 'undefined' && 'timeout' in AbortSignal ? AbortSignal.timeout(ms) : undefined
}

function asLoadError(error: { message?: string; code?: string } | null, what: string): LoadError {
  const msg = error?.message ?? ''
  const timedOut = /abort|timeout|timed out/i.test(msg) || error?.code === '20'
  return new LoadError(timedOut ? `${what} took too long to load.` : `${what} could not be loaded${msg ? ` (${msg})` : ''}.`, timedOut)
}

/** Every offer the caller can read (RLS decides which), all pages. Throws LoadError. */
export function loadOffers(): Promise<Offer[]> {
  return dedupeRead('offers', loadOffersOnce)
}

async function loadOffersOnce(): Promise<Offer[]> {
  if (!isSupabaseConfigured || !supabase) return []
  const rows: Row[] = []
  for (let page = 0; page < OFFERS_MAX_PAGES; page++) {
    const from = page * OFFERS_PAGE_SIZE
    let q = supabase.from('offers').select('*')
      .order('created_at', { ascending: false })
      .order('id', { ascending: false })
      .range(from, from + OFFERS_PAGE_SIZE - 1)
    const signal = timeoutSignal(REQUEST_TIMEOUT_MS)
    if (signal) q = q.abortSignal(signal)
    const { data, error } = await q
    if (error || !data) throw asLoadError(error, 'Offers')
    rows.push(...(data as Row[]))
    if (data.length < OFFERS_PAGE_SIZE) break
  }
  return rows.map(mapOffer)
}

/** Back-compat for callers that only render a list: an error is an empty
 *  list. Screens that must tell "no offers" from "could not load" use
 *  loadOffers(). */
export async function getOffers(): Promise<Offer[]> {
  try {
    return await loadOffers()
  } catch {
    return []
  }
}

/** One offer by id (a single-row read, not the whole catalogue). Throws LoadError. */
export async function loadOffer(id: string): Promise<Offer | undefined> {
  if (!isSupabaseConfigured || !supabase) return undefined
  let q = supabase.from('offers').select('*').eq('id', id)
  const signal = timeoutSignal(REQUEST_TIMEOUT_MS)
  if (signal) q = q.abortSignal(signal)
  const { data, error } = await q.maybeSingle()
  if (error) throw asLoadError(error, 'This offer')
  return data ? mapOffer(data as Row) : undefined
}

export async function getOffer(id: string): Promise<Offer | undefined> {
  try {
    return await loadOffer(id)
  } catch {
    return undefined
  }
}

/** May the signed-in affiliate (or their team head) earn on this offer?
 *  Same rule the tracking Worker enforces at click time (migration 045,
 *  can_promote_offer). Before 045 is applied the RPC does not exist:
 *  answer "unknown" (null) and let the UI fall back to the application
 *  status — the server stays the authority either way. */
export async function canPromoteOffer(offerId: string): Promise<boolean | null> {
  if (!isSupabaseConfigured || !supabase) return null
  const { data, error } = await supabase.rpc('can_promote_offer', { p_offer_id: offerId })
  if (error || typeof data !== 'boolean') return null
  return data
}

export interface CreateOfferInput {
  name: string
  description: string
  vertical: string
  countries: string[]
  devices: string[]
  trafficSources: string[]
  conversionType: string
  payoutModel: Offer['payoutModel']
  payout: number
  /** CPS only: commission rate in basis points (1000 = 10%). */
  rateBps?: number | null
  currency: string
  capDaily: number | null
  capTotal: number | null
  landingUrl: string
  creatives: string[]
  approvalRequired: boolean
}

/** Create a real offer (H-02). In Supabase mode this inserts into
 *  `offers` with the caller's own identity as owner:
 *  - organization_id comes from the caller's own `profiles` row
 *    (readable via `profiles_select_own_or_admin`); the insert RLS
 *    policy `offers_insert_member` admits exactly org members/admins,
 *    so a caller with no organization cannot insert at all.
 *  - advertiser_id is the caller's user id.
 *  - campaign_id is left NULL: campaigns are optional (the column is
 *    nullable, the campaigns table is empty) — no campaign UI is needed
 *    to list an offer.
 *  App-level gate on top of RLS: only advertisers (or admins) whose
 *  account is approved may list an offer, so a pending account cannot
 *  put a live offer in the marketplace (same lesson as H-03).
 *  Returns the inserted offer mapped to the domain type, or an error
 *  the caller must show instead of claiming success. */
export async function createOffer(input: CreateOfferInput): Promise<{ offer?: Offer; error?: string }> {
  if (!isSupabaseConfigured || !supabase) return { error: 'Supabase is not configured.' }
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'You are not signed in.' }
  const currency = input.currency.trim().toUpperCase()
  if (currency.length !== 3) return { error: 'Currency must be a 3-letter code (e.g. USD).' }
  if (!Number.isFinite(input.payout) || input.payout < 0) return { error: 'Payout must be a number of 0 or more.' }
  if (input.payoutModel === 'CPS' && (input.rateBps == null || input.rateBps <= 0 || input.rateBps > 10000)) {
    return { error: 'Commission rate must be greater than 0 and at most 100%.' }
  }
  const { data: profile, error: profileError } = await supabase
    .from('profiles').select('organization_id, role, status').eq('id', user.id).maybeSingle()
  if (profileError) return { error: profileError.message }
  const row = profile as Row | null
  const organizationId = row?.organization_id as string | undefined
  const role = row?.role as string | undefined
  const status = row?.status as string | undefined
  if (!organizationId) return { error: 'Your account has no organization yet. Ask an admin to assign your account to an organization before creating offers.' }
  const isAdmin = role === 'super_admin' || role === 'network_manager'
  if (role !== 'advertiser' && !isAdmin) return { error: 'Only advertiser accounts can create offers.' }
  if (!isAdmin && status !== 'approved') return { error: 'Your advertiser account is awaiting approval. You can create offers once an admin approves it.' }
  const { data, error } = await supabase.from('offers').insert({
    organization_id: organizationId,
    advertiser_id: user.id,
    campaign_id: null,
    name: input.name,
    description: input.description || null,
    vertical: input.vertical || null,
    countries: input.countries,
    devices: input.devices,
    traffic_sources: input.trafficSources,
    conversion_type: input.conversionType || 'purchase',
    payout_model: input.payoutModel,
    payout: input.payout,
    rate_bps: input.payoutModel === 'CPS' ? (input.rateBps ?? null) : null,
    currency,
    daily_cap: input.capDaily,
    monthly_cap: input.capTotal,
    landing_url: input.landingUrl,
    creatives: input.creatives,
    approval_required: input.approvalRequired,
    status: 'active',
  }).select('*').single()
  if (error || !data) return { error: error?.message ?? 'Offer insert failed.' }
  const offer = mapOffer(data as Row)
  // NOTE: no client-side log_audit here — migration 021 restricts
  // log_audit to admins or worker-proof, and offer creation is done by
  // advertisers, so the call would always 401. Server-side offer audit
  // logging (e.g. an INSERT trigger) is the follow-up if that row is wanted.
  return { offer }
}

export async function getCampaigns(): Promise<Campaign[]> {
  if (!isSupabaseConfigured || !supabase) return []
  const { data, error } = await supabase.from('campaigns').select('*').order('created_at', { ascending: false })
  if (error || !data) return []
  return (data as Row[]).map(mapCampaign)
}

async function fetchAllRows(makeQuery: () => any): Promise<Row[] | null> {
  const rows: Row[] = []
  const pageSize = 1000
  for (let from = 0; ; from += pageSize) {
    const { data, error } = await makeQuery().range(from, from + pageSize - 1)
    if (error || !data) return null
    rows.push(...(data as Row[]))
    if (data.length < pageSize) return rows
  }
}

export function getClicks(filters: ReportFilters = {}): Promise<Click[]> {
  return dedupeRead(`clicks:${filterKey(filters)}`, () => getClicksOnce(filters))
}

async function getClicksOnce(filters: ReportFilters = {}): Promise<Click[]> {
  if (!isSupabaseConfigured || !supabase) return []
  const data = await fetchAllRows(() => {
    let q = supabase!.from('clicks').select('*').order('created_at', { ascending: false })
    if (filters.offerId) q = q.eq('offer_id', filters.offerId)
    if (filters.country) q = q.eq('country', filters.country)
    if (filters.device) q = q.eq('device', filters.device)
    return q
  })
  if (!data) return []
  return data.map(mapClick).filter((c) => inRange(c.createdAt, filters))
}

export function getConversions(filters: ReportFilters = {}): Promise<Conversion[]> {
  return dedupeRead(`conversions:${filterKey(filters)}`, () => getConversionsOnce(filters))
}

async function getConversionsOnce(filters: ReportFilters = {}): Promise<Conversion[]> {
  if (!isSupabaseConfigured || !supabase) return []
  const data = await fetchAllRows(() => {
    let q = supabase!.from('conversions').select('*').order('created_at', { ascending: false })
    if (filters.offerId) q = q.eq('offer_id', filters.offerId)
    return q
  })
  if (!data) return []
  const rows = data.map(mapConversion).filter((c) => inRange(c.createdAt, filters))
  // conversions carries only affiliate_id — resolve a display code for
  // the admin table from affiliate_profiles (code) or profiles (email),
  // same as getPayouts.
  const { data: codes } = await supabase.from('affiliate_profiles').select('profile_id, affiliate_code')
  const { data: profs } = await supabase.from('profiles').select('id, email')
  const codeById = new Map(((codes as Row[] | null) ?? []).map((c) => [String(c.profile_id), String(c.affiliate_code ?? '')]))
  const emailById = new Map(((profs as Row[] | null) ?? []).map((p) => [String(p.id), String(p.email ?? '')]))
  for (const c of rows) {
    if (!c.affiliateCode && c.affiliateId) c.affiliateCode = codeById.get(c.affiliateId) ?? emailById.get(c.affiliateId) ?? ''
  }
  return rows
}

export function mapLedgerEntry(r: Row): CommissionLedgerEntry {
  return {
    id: String(r.id), conversionId: String(r.conversion_id ?? ''),
    // The ledger row carries affiliate_id, not a code; callers that need
    // a display code resolve it through the conversion (see AdminLedger).
    affiliateCode: '',
    affiliateId: str(r, 'affiliate_id'),
    entryType: str(r, 'entry_type') ?? 'commission',
    offerId: String(r.offer_id ?? ''), amount: num(r, 'amount') ?? 0,
    currency: String(r.currency ?? 'USD'),
    status: (r.status as CommissionLedgerEntry['status']) ?? 'pending',
    createdAt: String(r.created_at ?? ''),
  }
}

/** Commission ledger rows. RLS scopes the rows to the caller's own /
 *  org / admin rows; a select error yields [] and the caller falls
 *  back, so stats never break on a ledger read failure. */
export function getLedgerEntries(filters: ReportFilters = {}): Promise<CommissionLedgerEntry[]> {
  return dedupeRead(`ledger:${filterKey(filters)}`, () => getLedgerEntriesOnce(filters))
}

async function getLedgerEntriesOnce(filters: ReportFilters = {}): Promise<CommissionLedgerEntry[]> {
  if (!isSupabaseConfigured || !supabase) return []
  const data = await fetchAllRows(() => {
    let q = supabase!.from('commission_ledger').select('*').order('created_at', { ascending: false })
    if (filters.offerId) q = q.eq('offer_id', filters.offerId)
    return q
  })
  if (!data) return []
  return data.map(mapLedgerEntry)
}

export async function getProfiles(): Promise<Profile[]> {
  if (!isSupabaseConfigured || !supabase) return []
  const { data, error } = await supabase.from('profiles').select('*').order('created_at', { ascending: false })
  if (error || !data) return []
  return (data as Row[]).map(mapProfile)
}

export type TeamSummary = {
  memberCount: number
  parentId?: string
  parentEmail?: string
}

/** Admin view of team links (migration 030): for each profile id, how many
 *  team members they head and, when they are a member, who their parent is.
 *  Admins can read affiliate_profiles in full, so this is one query. */
export async function getTeamSummary(): Promise<Map<string, TeamSummary>> {
  const out = new Map<string, TeamSummary>()
  if (!isSupabaseConfigured || !supabase) return out
  const { data, error } = await supabase.from('affiliate_profiles').select('profile_id, parent_affiliate_id')
  if (error || !data) return out
  const { data: profs } = await supabase.from('profiles').select('id, email')
  const emailById = new Map(((profs as Row[] | null) ?? []).map((p) => [String(p.id), String(p.email ?? '')]))
  for (const row of data as Row[]) {
    const pid = String(row.profile_id)
    const parent = row.parent_affiliate_id ? String(row.parent_affiliate_id) : ''
    if (!out.has(pid)) out.set(pid, { memberCount: 0 })
    if (parent) {
      const s = out.get(pid)!
      s.parentId = parent
      s.parentEmail = emailById.get(parent) ?? ''
      if (!out.has(parent)) out.set(parent, { memberCount: 0 })
      out.get(parent)!.memberCount += 1
    }
  }
  return out
}

export async function getPayouts(): Promise<PayoutRequest[]> {
  if (!isSupabaseConfigured || !supabase) return []
  const { data, error } = await supabase.from('payout_requests').select('*').order('created_at', { ascending: false })
  if (error || !data) return []
  // payout_requests carries only affiliate_id — resolve a display name for
  // the admin table from affiliate_profiles (code) or profiles (email).
  const rows = (data as Row[]).map(mapPayout)
  const { data: codes } = await supabase.from('affiliate_profiles').select('profile_id, affiliate_code')
  const { data: profs } = await supabase.from('profiles').select('id, email')
  const codeById = new Map(((codes as Row[] | null) ?? []).map((c) => [String(c.profile_id), String(c.affiliate_code ?? '')]))
  const emailById = new Map(((profs as Row[] | null) ?? []).map((p) => [String(p.id), String(p.email ?? '')]))
  for (const p of rows) {
    if (!p.affiliateCode && p.affiliateId) p.affiliateCode = codeById.get(p.affiliateId) ?? emailById.get(p.affiliateId) ?? ''
  }
  return rows
}

/** Admin financial actions (H-5). These call the SECURITY DEFINER
 *  RPCs (003 approve/reject_conversion, 008 payout RPCs), which enforce
 *  the admin gate and the ledger state machine. */

export async function decideConversion(id: string, to: 'approved' | 'rejected', actorId: string): Promise<{ error?: string }> {
  if (!isSupabaseConfigured || !supabase) return { error: 'Supabase is not configured.' }
  const { error } = await supabase.rpc(to === 'approved' ? 'approve_conversion' : 'reject_conversion', {
    p_conversion_id: id, p_actor: actorId,
  })
  return error ? { error: error.message } : {}
}

/** Balance mirror (migration 032): provider reconciliation rows.
 *  Admin-only table; a non-admin read yields [] via RLS. */
export type ProviderReconciliation = {
  id: string
  provider: 'lospollos' | 'cj' | 'nowpayments' | 'mobidea'
  periodStart: string
  periodEnd: string
  providerTotal: number
  ledgerTotal: number
  difference: number
  status: 'open' | 'matched' | 'mismatch' | 'explained'
  details: Record<string, unknown>
  createdAt: string
  updatedAt: string
}

export async function getReconciliations(): Promise<ProviderReconciliation[]> {
  if (!isSupabaseConfigured || !supabase) return []
  const { data, error } = await supabase.from('provider_reconciliations').select('*').order('period_start', { ascending: false }).limit(200)
  if (error || !data) return []
  return (data as Row[]).map((r) => ({
    id: String(r.id),
    provider: String(r.provider) as ProviderReconciliation['provider'],
    periodStart: String(r.period_start ?? ''),
    periodEnd: String(r.period_end ?? ''),
    providerTotal: num(r, 'provider_total') ?? 0,
    ledgerTotal: num(r, 'ledger_total') ?? 0,
    difference: num(r, 'difference') ?? 0,
    status: String(r.status ?? 'open') as ProviderReconciliation['status'],
    details: (r.details as Record<string, unknown>) ?? {},
    createdAt: String(r.created_at ?? ''),
    updatedAt: String(r.updated_at ?? ''),
  }))
}

export async function setReconciliationStatus(id: string, status: ProviderReconciliation['status'], note: string, actorId: string): Promise<{ error?: string }> {
  if (!isSupabaseConfigured || !supabase) return { error: 'Supabase is not configured.' }
  const { error } = await supabase.rpc('set_reconciliation_status', {
    p_row_id: id, p_status: status, p_note: note || null, p_actor: actorId,
  })
  return error ? { error: error.message } : {}
}

/** Admin: reverse a pending/approved conversion (and its ledger row) —
 *  the correction path for a wrong credit. Payable/paid rows are
 *  refused by the RPC (they are reserved in a payout request). The
 *  ledger is immutable: a reversal never edits a row, it flips the
 *  status to 'reversed', and a corrected credit is recorded fresh. */
export async function reverseConversion(id: string, reason: string, actorId: string): Promise<{ error?: string; result?: string }> {
  if (!isSupabaseConfigured || !supabase) return { error: 'Supabase is not configured.' }
  const { data, error } = await supabase.rpc('reverse_conversion', {
    p_conversion_id: id, p_actor: actorId, p_reason: reason,
  })
  if (error) return { error: error.message }
  return { result: typeof data === 'string' ? data : undefined }
}

export type ProviderCreditResult = {
  duplicate: boolean
  amountMismatch: boolean
  existingAmount?: number
  requestedAmount?: number
  conversionId?: string
  idempotencyKey?: string
}

/** Admin: record a provider credit by hand (NOWPayments self-report +
 *  admin verify, or a CJ/Mobidea/LosPollos correction). The amount is
 *  already the affiliate amount in USD — no rate math happens here.
 *  Idempotent on `manual:<provider>:<reference>`: a repeat with the
 *  same amount reports duplicate, a repeat with a different amount
 *  reports amountMismatch and records nothing. The conversion starts
 *  pending and goes through the normal approval flow. */
export async function recordProviderCredit(args: {
  affiliateId: string
  offerId: string
  provider: string
  reference: string
  amount: number
  note: string
  actorId: string
  metadata?: Record<string, unknown>
}): Promise<{ error?: string; result?: ProviderCreditResult }> {
  if (!isSupabaseConfigured || !supabase) return { error: 'Supabase is not configured.' }
  const { data, error } = await supabase.rpc('record_provider_credit', {
    p_affiliate_id: args.affiliateId,
    p_offer_id: args.offerId,
    p_provider: args.provider,
    p_provider_reference: args.reference,
    p_amount: args.amount,
    p_currency: 'USD',
    p_note: args.note || null,
    p_actor: args.actorId,
    p_metadata: args.metadata ?? {},
  })
  if (error) return { error: error.message }
  const r = (data ?? {}) as Record<string, unknown>
  return {
    result: {
      duplicate: r.duplicate === true,
      amountMismatch: r.amount_mismatch === true,
      existingAmount: typeof r.existing_amount === 'number' ? r.existing_amount : undefined,
      requestedAmount: typeof r.requested_amount === 'number' ? r.requested_amount : undefined,
      conversionId: typeof r.conversion_id === 'string' ? r.conversion_id : (typeof r.id === 'string' ? r.id : undefined),
      idempotencyKey: typeof r.idempotency_key === 'string' ? r.idempotency_key : undefined,
    },
  }
}

/** Admin: approve / reject / suspend / reinstate an affiliate account.
 *  In Supabase mode this updates `profiles.status` directly. That is safe
 *  because the table's UPDATE policy (`profiles_update_own_or_admin`)
 *  admits admins, and the `profiles_enforce_role_status` trigger lets
 *  admins set status while forcing any non-admin's row back to
 *  affiliate / pending / not_started — so a non-admin calling this can
 *  never escalate or change anyone's status. The decision is also
 *  recorded in `audit_logs` via the `log_audit` RPC (admin JWT); a
 *  logging failure never blocks the decision itself. */
export async function decideProfile(
  id: string,
  to: 'approved' | 'rejected' | 'suspended',
  actorId: string,
  detail: string,
): Promise<{ error?: string }> {
  if (!isSupabaseConfigured || !supabase) return { error: 'Supabase is not configured.' }
  const { error } = await supabase.from('profiles').update({ status: to }).eq('id', id)
  if (error) return { error: error.message }
  // Best-effort audit trail; the decision already landed.
  const action = to === 'suspended' ? 'account.suspend' : to === 'approved' ? 'kyc.approved' : 'kyc.rejected'
  await supabase.rpc('log_audit', {
    p_actor_id: actorId,
    p_action: action,
    p_entity_type: 'profile',
    p_entity_id: id,
    p_details: { detail },
  })
  return {}
}

export async function decidePayout(
  id: string,
  to: 'approved' | 'rejected' | 'paid',
  actorId: string,
  opts?: { reason?: string; provider?: string; transactionRef?: string },
): Promise<{ error?: string }> {
  if (!isSupabaseConfigured || !supabase) return { error: 'Supabase is not configured.' }
  const fn = to === 'approved' ? 'approve_payout_request' : to === 'rejected' ? 'reject_payout_request' : 'complete_payout_request'
  const params: Record<string, unknown> = { p_request_id: id, p_actor: actorId }
  if (to === 'rejected' && opts?.reason) params.p_reason = opts.reason
  if (to === 'paid') {
    if (opts?.provider) params.p_provider = opts.provider
    if (opts?.transactionRef) params.p_transaction_ref = opts.transactionRef
  }
  const { error } = await supabase.rpc(fn, params)
  return error ? { error: error.message } : {}
}

/** Admin: release an approved payout's reservation (ledger payable ->
 *  approved, request back to pending) — e.g. after a failed crypto
 *  payout, so it can be retried or rejected. */
export async function releasePayoutReservation(id: string, actorId: string): Promise<{ error?: string }> {
  if (!isSupabaseConfigured || !supabase) return { error: 'Supabase is not configured.' }
  const { error } = await supabase.rpc('np_release_payout_reservation', {
    p_request_id: id, p_actor: actorId,
  })
  return error ? { error: error.message } : {}
}

/** Admin: credit a partially-paid deposit by a USD amount read off the
 *  NOWPayments dashboard (no invented rate). */
export async function creditDepositManually(id: string, amountUsd: number, actorId: string): Promise<{ error?: string }> {
  if (!isSupabaseConfigured || !supabase) return { error: 'Supabase is not configured.' }
  const { error } = await supabase.rpc('np_admin_credit_deposit', {
    p_deposit_id: id, p_amount_usd: amountUsd, p_actor: actorId,
  })
  return error ? { error: error.message } : {}
}
export async function requestPayout(amount: number, currency: string, method: string, details?: BankDetails): Promise<{ error?: string }> {
  if (!isSupabaseConfigured || !supabase) return { error: 'Supabase is not configured.' }
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'You are not signed in.' }
  // Bank transfer: the details ride on the request row as a snapshot
  // (payout_requests.payment_details jsonb, already in the schema),
  // so the admin sees exactly what was submitted — even if the
  // affiliate changes their saved details later. USDT rows store {}.
  const { error } = await supabase.from('payout_requests').insert({
    affiliate_id: user.id, amount, currency, payment_method: method,
    payment_details: details ?? {},
  })
  return error ? { error: error.message } : {}
}

/** The affiliate's saved bank-transfer details
 *  (affiliate_profiles.payment_details jsonb, key "bank_transfer"),
 *  so the form is prefilled next time. Same read-merge-write pattern
 *  as saveFirstSteps — other keys are never dropped. */
export async function getBankDetails(): Promise<BankDetails | undefined> {
  if (!isSupabaseConfigured || !supabase) return undefined
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return undefined
  const { data } = await supabase.from('affiliate_profiles').select('payment_details').eq('profile_id', user.id).maybeSingle()
  const details = (data as Row | null)?.payment_details
  if (!details || typeof details !== 'object') return undefined
  const saved = (details as Record<string, unknown>).bank_transfer
  if (!saved || typeof saved !== 'object') return undefined
  return parseBankDetails(saved)
}

export async function saveBankDetails(details: BankDetails): Promise<{ error?: string }> {
  if (!isSupabaseConfigured || !supabase) return { error: 'Supabase is not configured.' }
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'You are not signed in.' }
  const { data: row } = await supabase.from('affiliate_profiles').select('payment_details').eq('profile_id', user.id).maybeSingle()
  const current = ((row as Row | null)?.payment_details ?? {}) as Record<string, unknown>
  const next = { ...current, bank_transfer: details }
  if (row) {
    const { error } = await supabase.from('affiliate_profiles').update({ payment_details: next }).eq('profile_id', user.id)
    return error ? { error: error.message } : {}
  }
  const { error } = await supabase.from('affiliate_profiles').insert({ profile_id: user.id, payment_details: next })
  return error ? { error: error.message } : {}
}

/** Persist the signed-in user's full name on their profiles row.
 *  Walk audit 20 Nov 2026: the name was collected at registration
 *  and at onboarding and saved nowhere. Registration now stores it
 *  via the signup trigger; this is the backstop for accounts that
 *  registered before that fix (and for the onboarding form, which
 *  doubles as the profile editor). Ordinary self-edits of full_name
 *  pass through RLS, and the 024 trigger clamps role/status/kyc
 *  back to the row's values, so an approved user stays approved. */
export async function saveMyFullName(fullName: string): Promise<{ error?: string }> {
  if (!isSupabaseConfigured || !supabase) return { error: 'Supabase is not configured.' }
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'You are not signed in.' }
  const { error } = await supabase.from('profiles').update({ full_name: fullName }).eq('id', user.id)
  return error ? { error: error.message } : {}
}

export interface OnboardingAnswers {
  trafficSources: string[]
  verticals: string[]
  geos: string[]
  paymentMethod?: string
  payoutAddress?: string
}

/** The signed-in affiliate's saved onboarding answers
 *  (affiliate_profiles), if any — so the /onboarding form can
 *  pre-fill instead of showing empty for an approved account.
 *  30 Nov 2026: before this, the form collected the answers and
 *  discarded them (local state only), so every row stayed empty. */
export async function getMyOnboardingAnswers(): Promise<OnboardingAnswers | undefined> {
  if (!isSupabaseConfigured || !supabase) return undefined
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return undefined
  const { data } = await supabase.from('affiliate_profiles').select('traffic_sources, verticals, geos, payment_method, payout_address').eq('profile_id', user.id).maybeSingle()
  const row = data as Row | null
  if (!row) return undefined
  return {
    trafficSources: arr(row, 'traffic_sources') ?? [],
    verticals: arr(row, 'verticals') ?? [],
    geos: arr(row, 'geos') ?? [],
    paymentMethod: str(row, 'payment_method'),
    payoutAddress: str(row, 'payout_address'),
  }
}

/** Persist the signed-in affiliate's onboarding answers to their own
 *  affiliate_profiles row. RLS allows self-update (002 policy
 *  affiliate_profiles_update_own_or_admin, verified live), and the
 *  045 freeze trigger only blocks affiliate code / referrer /
 *  Telegram — none of these columns. Only non-empty fields are
 *  written, so a re-submit never blanks a value saved earlier; the
 *  wallet is only written when one was typed, and the payment
 *  method is only set when the row has none yet (the form fixes it
 *  to USDT — it must not overwrite a bank-transfer choice made on
 *  the Payouts page). Same update-if-row-else-insert pattern as
 *  saveBankDetails. */
export async function saveMyOnboardingAnswers(a: OnboardingAnswers): Promise<{ error?: string }> {
  if (!isSupabaseConfigured || !supabase) return { error: 'Supabase is not configured.' }
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'You are not signed in.' }
  const { data: row } = await supabase.from('affiliate_profiles').select('id, payment_method').eq('profile_id', user.id).maybeSingle()
  const patch: Record<string, unknown> = {}
  if (a.trafficSources.length > 0) patch.traffic_sources = a.trafficSources
  if (a.verticals.length > 0) patch.verticals = a.verticals
  if (a.geos.length > 0) patch.geos = a.geos
  if (a.paymentMethod && !(row as Row | null)?.payment_method) patch.payment_method = a.paymentMethod
  if (a.payoutAddress) { patch.payout_address = a.payoutAddress; patch.payout_currency = 'usdttrc20' }
  if (Object.keys(patch).length === 0) return {}
  if (row) {
    const { error } = await supabase.from('affiliate_profiles').update(patch).eq('profile_id', user.id)
    return error ? { error: error.message } : {}
  }
  const { error } = await supabase.from('affiliate_profiles').insert({ profile_id: user.id, ...patch })
  return error ? { error: error.message } : {}
}

/** First-steps checklist progress, saved on the affiliate's own account
 *  (affiliate_profiles.payment_details jsonb, key "first_steps_<role>")
 *  so it follows the affiliate to any device. payment_details is
 *  otherwise unused by the app (onboarding's wallet field is saved
 *  to payout_address instead — see saveMyOnboardingAnswers), and
 *  the read-merge-write below never drops other keys. Local storage
 *  stays as the fallback when the account save cannot land (no row
 *  yet, RLS, or offline). */
export async function getFirstSteps(role: 'affiliate' | 'advertiser' | 'member'): Promise<Record<number, boolean>> {
  if (!isSupabaseConfigured || !supabase) return {}
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return {}
  const { data } = await supabase.from('affiliate_profiles').select('payment_details').eq('profile_id', user.id).maybeSingle()
  const details = (data as Row | null)?.payment_details
  if (!details || typeof details !== 'object') return {}
  const steps = (details as Record<string, unknown>)[`first_steps_${role}`]
  if (!steps || typeof steps !== 'object') return {}
  return steps as Record<number, boolean>
}

export async function saveFirstSteps(role: 'affiliate' | 'advertiser' | 'member', checked: Record<number, boolean>): Promise<{ error?: string }> {
  if (!isSupabaseConfigured || !supabase) return { error: 'Supabase is not configured.' }
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'You are not signed in.' }
  const key = `first_steps_${role}`
  const { data: row } = await supabase.from('affiliate_profiles').select('payment_details').eq('profile_id', user.id).maybeSingle()
  const current = ((row as Row | null)?.payment_details ?? {}) as Record<string, unknown>
  const next = { ...current, [key]: checked }
  if (row) {
    const { error } = await supabase.from('affiliate_profiles').update({ payment_details: next }).eq('profile_id', user.id)
    return error ? { error: error.message } : {}
  }
  const { error } = await supabase.from('affiliate_profiles').insert({ profile_id: user.id, payment_details: next })
  return error ? { error: error.message } : {}
}

/** The affiliate's saved payment method (affiliate_profiles), if any. */
export async function getMyAffiliateProfile(): Promise<{ paymentMethod?: string; payoutWallet?: PayoutWallet }> {
  if (!isSupabaseConfigured || !supabase) return {}
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return {}
  const { data } = await supabase.from('affiliate_profiles').select('payment_method, payout_currency, payout_address').eq('profile_id', user.id).maybeSingle()
  const row = data as Row | null
  return {
    paymentMethod: row?.payment_method as string | undefined,
    payoutWallet: row ? {
      currency: String(row.payout_currency ?? 'usdttrc20'),
      address: row.payout_address as string | undefined,
    } : undefined,
  }
}

/** Telegram bot link (migration 044): the signed-in affiliate's link
 *  status, and minting a one-time code. The code is shown once in the
 *  dashboard; the affiliate sends /start <code> to @Affilayer_Bot, and
 *  the bot Worker redeems it. Codes last 15 minutes and work once. */
export async function getTelegramLinkStatus(): Promise<{ linked: boolean; linkedAt?: string }> {
  if (!isSupabaseConfigured || !supabase) return { linked: false }
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { linked: false }
  const { data } = await supabase.from('affiliate_profiles').select('telegram_chat_id, telegram_linked_at').eq('profile_id', user.id).maybeSingle()
  const row = data as Row | null
  return { linked: !!row?.telegram_chat_id, linkedAt: row?.telegram_linked_at as string | undefined }
}

export async function createTelegramLinkCode(): Promise<{ error?: string; code?: string; expiresAt?: string }> {
  if (!isSupabaseConfigured || !supabase) return { error: 'Supabase is not configured.' }
  const { data, error } = await supabase.rpc('telegram_create_link_code')
  if (error || !data) return { error: error?.message ?? 'Could not make a code — try again.' }
  const row = data as Row
  if (!row.code) return { error: 'Could not make a code — try again.' }
  return { code: String(row.code), expiresAt: String(row.expires_at ?? '') }
}

/** Save the affiliate's payout wallet (USDT TRC20 address). The caller
 *  validates the address with NOWPayments first (lib/payments); this only
 *  writes the row the affiliate owns (RLS: update own). */
export async function savePayoutWallet(wallet: PayoutWallet): Promise<{ error?: string }> {
  if (!isSupabaseConfigured || !supabase) return { error: 'Supabase is not configured.' }
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'You are not signed in.' }
  const { error } = await supabase.from('affiliate_profiles').update({
    payout_currency: wallet.currency,
    payout_address: wallet.address ?? null,
  }).eq('profile_id', user.id)
  return error ? { error: error.message } : {}
}

export function mapDeposit(r: Row): AdvertiserDeposit {
  return {
    id: String(r.id), advertiserId: String(r.advertiser_id ?? ''), amountUsd: num(r, 'amount_usd') ?? 0,
    currency: String(r.currency ?? 'USD'), npPaymentId: str(r, 'np_payment_id'), npInvoiceId: str(r, 'np_invoice_id'),
    npPayAddress: str(r, 'np_pay_address'), npPayAmount: num(r, 'np_pay_amount'), npPayCurrency: str(r, 'np_pay_currency'),
    orderId: String(r.order_id ?? ''), status: (r.status as AdvertiserDeposit['status']) ?? 'waiting',
    actuallyPaid: num(r, 'actually_paid'), outcomeAmount: num(r, 'outcome_amount'), outcomeCurrency: str(r, 'outcome_currency'),
    adminNote: str(r, 'admin_note'), confirmedAt: str(r, 'confirmed_at'), createdAt: String(r.created_at ?? ''),
  }
}

export function mapNpPayout(r: Row): NpPayout {
  return {
    id: String(r.id), batchId: String(r.batch_id ?? ''), withdrawalId: str(r, 'withdrawal_id'),
    payoutRequestId: String(r.payout_request_id ?? ''), affiliateId: String(r.affiliate_id ?? ''),
    address: String(r.address ?? ''), currency: String(r.currency ?? 'usdttrc20'),
    amount: num(r, 'amount') ?? 0, fee: num(r, 'fee'),
    status: (r.status as NpPayout['status']) ?? 'created', createdAt: String(r.created_at ?? ''),
  }
}

/** The signed-in advertiser's deposits (RLS: own rows). */
export async function getMyDeposits(): Promise<AdvertiserDeposit[]> {
  if (!isSupabaseConfigured || !supabase) return []
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return []
  const { data, error } = await supabase.from('advertiser_deposits').select('*').eq('advertiser_id', user.id).order('created_at', { ascending: false })
  if (error || !data) return []
  return (data as Row[]).map(mapDeposit)
}

/** The signed-in advertiser's balances (RLS: own rows). */
export async function getMyAdvertiserBalances(): Promise<AdvertiserBalance[]> {
  if (!isSupabaseConfigured || !supabase) return []
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return []
  const { data, error } = await supabase.from('advertiser_balances').select('*').eq('advertiser_id', user.id)
  if (error || !data) return []
  return (data as Row[]).map((r) => ({
    advertiserId: String(r.advertiser_id ?? ''), currency: String(r.currency ?? 'USD'),
    balance: num(r, 'balance') ?? 0, updatedAt: str(r, 'updated_at'),
  }))
}

/** NOWPayments payout batches (admin sees all via RLS; affiliates see
 *  their own). Used by the admin payouts screen. */
export async function getNpPayouts(): Promise<NpPayout[]> {
  if (!isSupabaseConfigured || !supabase) return []
  const { data, error } = await supabase.from('np_payouts').select('*').order('created_at', { ascending: false })
  if (error || !data) return []
  return (data as Row[]).map(mapNpPayout)
}

export async function getTickets(): Promise<SupportTicket[]> {
  if (!isSupabaseConfigured || !supabase) return []
  const { data, error } = await supabase.from('support_tickets').select('*').order('created_at', { ascending: false })
  if (error || !data) return []
  return (data as Row[]).map(mapTicket)
}

/** File a support ticket for the signed-in user.
 *  The public contact form uses this — a message must reach the team,
 *  never just localStorage. RLS allows the insert when profile_id is
 *  the caller's own id. */
export async function createTicket(subject: string, description: string): Promise<{ error?: string; id?: string }> {
  if (!isSupabaseConfigured || !supabase) return { error: 'Tickets are not available right now.' }
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'Sign in to send a message.' }
  const { data, error } = await supabase.from('support_tickets').insert({
    profile_id: user.id,
    subject,
    description,
    category: 'contact',
  }).select('id').single()
  return error ? { error: error.message } : { id: (data as { id?: string } | null)?.id ? String((data as { id: string }).id) : undefined }
}

/** One message inside a support ticket — the in-app chat thread
 *  (migration 034). The tickets table holds one description only. */
export interface SupportMessage {
  id: string
  ticketId: string
  sender: 'affiliate' | 'admin' | 'system'
  body: string
  createdAt: string
}

function mapSupportMessage(r: Row): SupportMessage {
  return {
    id: String(r.id), ticketId: String(r.ticket_id),
    sender: (r.sender as SupportMessage['sender']) ?? 'affiliate',
    body: String(r.body ?? ''), createdAt: String(r.created_at ?? ''),
  }
}

/** Live support availability (New-System Phase 1, 1.1): the single
 *  admin-controlled flag in support_settings (migration 034).
 *  Default false — no row / no read means offline, never online. */
export function getSupportAvailability(): Promise<boolean> {
  return dedupeRead('support-availability', getSupportAvailabilityOnce)
}

async function getSupportAvailabilityOnce(): Promise<boolean> {
  if (!isSupabaseConfigured || !supabase) return false
  const { data, error } = await supabase.from('support_settings').select('is_available').eq('id', 1).maybeSingle()
  if (error || !data) return false
  return (data as { is_available?: boolean }).is_available === true
}

/** Admin-only (RLS: is_admin()). Flips the flag the dashboard reads. */
export async function setSupportAvailability(available: boolean): Promise<{ error?: string }> {
  if (!isSupabaseConfigured || !supabase) return { error: 'Support settings are not available right now.' }
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'Sign in first.' }
  const { error } = await supabase.from('support_settings').update({
    is_available: available, updated_at: new Date().toISOString(), updated_by: user.id,
  }).eq('id', 1)
  return error ? { error: error.message } : {}
}

/** Messages in one ticket, oldest first. RLS: owner or admin only. */
export async function getSupportMessages(ticketId: string): Promise<SupportMessage[]> {
  if (!isSupabaseConfigured || !supabase) return []
  const { data, error } = await supabase.from('support_messages').select('*').eq('ticket_id', ticketId).order('created_at', { ascending: true })
  if (error || !data) return []
  return (data as Row[]).map(mapSupportMessage)
}

/** Append a message to a ticket. Affiliates may only send as
 *  'affiliate' on their own tickets (RLS); admins as 'admin'. */
export async function sendSupportMessage(ticketId: string, body: string, sender: 'affiliate' | 'admin'): Promise<{ error?: string }> {
  if (!isSupabaseConfigured || !supabase) return { error: 'Messages are not available right now.' }
  const { error } = await supabase.from('support_messages').insert({ ticket_id: ticketId, sender, body: body.trim() })
  return error ? { error: error.message } : {}
}

// ---------------------------------------------------------------------------
// Running-Plan Phase 2 — Activation (2.2 + 2.4).
// Announcements: admin posts, affiliates read published rows only
// (migration 036 RLS). Every post must state a verified fact.
// offer_click_counts(): aggregate network-wide clicks per offer for
// the "Most popular" collection — clicks RLS shows an affiliate only
// their own rows, so the app cannot rank from getClicks().
// ---------------------------------------------------------------------------

export interface Announcement {
  id: string
  title: string
  body: string
  published: boolean
  createdAt: string
}

function mapAnnouncement(r: Row): Announcement {
  return {
    id: String(r.id), title: String(r.title ?? ''), body: String(r.body ?? ''),
    published: Boolean(r.published), createdAt: String(r.created_at ?? ''),
  }
}

/** Published announcements, newest first — the affiliate dashboard feed. */
export async function getAnnouncements(): Promise<Announcement[]> {
  if (!isSupabaseConfigured || !supabase) return []
  const { data, error } = await supabase.from('announcements').select('*').eq('published', true).order('created_at', { ascending: false })
  if (error || !data) return []
  return (data as Row[]).map(mapAnnouncement)
}

/** All announcements, newest first — admin only (RLS). */
export async function getAllAnnouncements(): Promise<Announcement[]> {
  if (!isSupabaseConfigured || !supabase) return []
  const { data, error } = await supabase.from('announcements').select('*').order('created_at', { ascending: false })
  if (error || !data) return []
  return (data as Row[]).map(mapAnnouncement)
}

/** Post an announcement (admin only — RLS rejects anyone else). */
export async function createAnnouncement(title: string, body: string): Promise<{ error?: string }> {
  if (!isSupabaseConfigured || !supabase) return { error: 'Announcements are not available right now.' }
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'You are not signed in.' }
  const { error } = await supabase.from('announcements').insert({ title: title.trim(), body: body.trim(), published: true, created_by: user.id })
  return error ? { error: error.message } : {}
}

/** Hide / show an announcement (admin only — RLS rejects anyone else). */
export async function setAnnouncementPublished(id: string, published: boolean): Promise<{ error?: string }> {
  if (!isSupabaseConfigured || !supabase) return { error: 'Announcements are not available right now.' }
  const { error } = await supabase.from('announcements').update({ published }).eq('id', id)
  return error ? { error: error.message } : {}
}

/** Network-wide click totals per offer (aggregate only — no affiliate
 *  identity). Drives the "Most popular" promo collection. */
export async function getOfferClickCounts(): Promise<Map<string, number>> {
  if (!isSupabaseConfigured || !supabase) return new Map()
  const { data, error } = await supabase.rpc('offer_click_counts')
  if (error || !data) return new Map()
  return new Map((data as { offer_id: string; clicks: number }[]).map((r) => [String(r.offer_id), Number(r.clicks) || 0]))
}

/** Network-wide human clicks + approved conversions per active offer
 *  (aggregate only — no affiliate identity). Drives the Conversion
 *  Rate row on the dashboard offer cards (migration 043 RPC
 *  offer_human_stats — the app cannot compute this from
 *  getClicks()/getConversions(), whose RLS hides other affiliates'
 *  rows, and offer_click_counts counts bots too). */
export interface OfferHumanStats { humanClicks: number; approvedConversions: number }
export async function getOfferHumanStats(): Promise<Map<string, OfferHumanStats>> {
  if (!isSupabaseConfigured || !supabase) return new Map()
  const { data, error } = await supabase.rpc('offer_human_stats')
  if (error || !data) return new Map()
  return new Map((data as { offer_id: string; human_clicks: number; approved_conversions: number }[]).map((r) => [String(r.offer_id), { humanClicks: Number(r.human_clicks) || 0, approvedConversions: Number(r.approved_conversions) || 0 }]))
}

// ---------------------------------------------------------------------------
// New-System Phase 2 — Auto-approval engine, LIVE since the switch-on
// (migration 038, 2.1–2.5). The check scores a signup against the
// approved rules (email confirmed + no fraud signals); in live mode
// with the switch ON, a passed check on a still-pending signup
// approves it, and the check row + audit row record the reason.
// Flagged signups still wait for a person (decideProfile). The score
// does NOT include the Phase 3.1 anti-fraud scoring — that scores
// conversions, not signups. There is also no signup IP or user agent
// captured today, so per-IP velocity and the bot-UA exclusion cannot
// run in the score; what runs is the global signup burst +
// same-domain burst (see migration 035 for the exact gates).
// ---------------------------------------------------------------------------

export type AutoApprovalMode = 'review' | 'live'

export interface AutoApprovalSettings {
  autoApproveEnabled: boolean
  mode: AutoApprovalMode
  updatedAt: string
}

export interface AutoApprovalReason {
  code: string
  detail: string
  points: number
}

export interface AutoApprovalCheck {
  id: string
  profileId?: string
  profileEmail: string
  verdict: 'would_approve' | 'flagged'
  score: number
  reasons: AutoApprovalReason[]
  emailConfirmed: boolean
  autoApproveEnabled: boolean
  autoApproved?: boolean
  mode: AutoApprovalMode
  createdAt: string
  createdBy?: string
}

function mapAutoApprovalCheck(r: Row): AutoApprovalCheck {
  const reasons = Array.isArray(r.reasons) ? (r.reasons as AutoApprovalReason[]) : []
  return {
    id: String(r.id),
    profileId: typeof r.profile_id === 'string' ? r.profile_id : undefined,
    profileEmail: String(r.profile_email ?? ''),
    verdict: r.verdict === 'flagged' ? 'flagged' : 'would_approve',
    score: typeof r.score === 'number' ? r.score : 0,
    reasons,
    emailConfirmed: r.email_confirmed === true,
    autoApproveEnabled: r.auto_approve_enabled === true,
    autoApproved: undefined, // the list rows carry no approve flag; runAutoApprovalCheck returns it
    mode: r.mode === 'live' ? 'live' : 'review',
    createdAt: String(r.created_at ?? ''),
    createdBy: typeof r.created_by === 'string' ? r.created_by : undefined,
  }
}

/** The kill-switch row (migration 035). Default OFF + review mode.
 *  A missing row / failed read means OFF — never auto-approve. */
export async function getAutoApprovalSettings(): Promise<AutoApprovalSettings> {
  const off: AutoApprovalSettings = { autoApproveEnabled: false, mode: 'review', updatedAt: '' }
  if (!isSupabaseConfigured || !supabase) return off
  const { data, error } = await supabase.from('auto_approval_settings').select('*').eq('id', 1).maybeSingle()
  if (error || !data) return off
  const row = data as Row
  return {
    autoApproveEnabled: row.auto_approve_enabled === true,
    mode: row.mode === 'live' ? 'live' : 'review',
    updatedAt: String(row.updated_at ?? ''),
  }
}

/** Admin-only (RLS: is_admin()). Flips the kill switch (2.5). In live
 *  mode this takes effect at once: ON approves clean confirmed
 *  signups automatically, OFF falls back to manual approvals. In
 *  review mode it changes the stored switch only — the check still
 *  approves nothing, because the mode gate sits in front of it. */
export async function setAutoApproveEnabled(enabled: boolean): Promise<{ error?: string }> {
  if (!isSupabaseConfigured || !supabase) return { error: 'Auto-approval settings are not available right now.' }
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'Sign in first.' }
  const { error } = await supabase.from('auto_approval_settings').update({
    auto_approve_enabled: enabled, updated_at: new Date().toISOString(), updated_by: user.id,
  }).eq('id', 1)
  return error ? { error: error.message } : {}
}

// ---------------------------------------------------------------------
// New-System Phase 6 (6.4): the ops kill switches (migration 042).
//
// ops_switches holds email_engine, referral_programme and
// smartlink_auto_assign — all default ON. The auto-approve switch
// stays in auto_approval_settings (above) and is surfaced on the
// Switches page from there. Every flip writes an audit row via a
// database trigger, so the Switches page never writes audit rows
// itself. A missing row / failed read means ON — the switches only
// ever turn a system OFF, so a read failure must never silently
// pause one.
// ---------------------------------------------------------------------
export type OpsSwitchKey = 'email_engine' | 'referral_programme' | 'smartlink_auto_assign'

export interface OpsSwitch {
  key: OpsSwitchKey
  enabled: boolean
  updatedAt: string
}

export async function getOpsSwitches(): Promise<OpsSwitch[]> {
  if (!isSupabaseConfigured || !supabase) return []
  const { data, error } = await supabase.from('ops_switches').select('*').order('key')
  if (error || !data) return []
  return (data as Row[]).map((r) => ({
    key: String(r.key) as OpsSwitchKey,
    enabled: r.enabled === true,
    updatedAt: String(r.updated_at ?? ''),
  }))
}

/** One switch, default ON when the row is missing or unreadable. */
export async function getOpsSwitch(key: OpsSwitchKey): Promise<boolean> {
  const switches = await getOpsSwitches()
  return switches.find((s) => s.key === key)?.enabled ?? true
}

/** Admin-only (RLS: is_admin()). Flips one switch; the database
 *  trigger writes the audit row with the before/after values. */
export async function setOpsSwitch(key: OpsSwitchKey, enabled: boolean): Promise<{ error?: string }> {
  if (!isSupabaseConfigured || !supabase) return { error: 'Switches are not available right now.' }
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'Sign in first.' }
  const { error } = await supabase.from('ops_switches').update({
    enabled, updated_at: new Date().toISOString(), updated_by: user.id,
  }).eq('key', key)
  return error ? { error: error.message } : {}
}

// ---------------------------------------------------------------------
// New-System Phase 6 (6.1): email-engine failures (migration 042).
// One row per event the bridge tried to fire and Resend did not
// accept. The bridge writes them; the admin alerts page reads them.
// ---------------------------------------------------------------------
export interface EmailEngineFailure {
  id: string
  event: string
  email: string
  statusCode?: number
  attemptedAt: string
}

export async function getEmailEngineFailures(limit = 50): Promise<EmailEngineFailure[]> {
  if (!isSupabaseConfigured || !supabase) return []
  const { data, error } = await supabase.from('email_engine_failures').select('*').order('attempted_at', { ascending: false }).limit(limit)
  if (error || !data) return []
  return (data as Row[]).map((r) => ({
    id: String(r.id),
    event: String(r.event ?? ''),
    email: String(r.email ?? ''),
    statusCode: typeof r.status_code === 'number' ? r.status_code : undefined,
    attemptedAt: String(r.attempted_at ?? ''),
  }))
}

// ---------------------------------------------------------------------
// New-System Phase 6 (6.2): the latest weekly report (migration 042).
// Written by weekly-funnel-report.py; the admin page shows the
// latest row, nothing else.
// ---------------------------------------------------------------------
export interface WeeklyReport {
  weekStart: string
  weekEnd: string
  generatedAt: string
  reportMd: string
}

export async function getLatestWeeklyReport(): Promise<WeeklyReport | null> {
  if (!isSupabaseConfigured || !supabase) return null
  const { data, error } = await supabase.from('weekly_reports').select('*').order('generated_at', { ascending: false }).limit(1).maybeSingle()
  if (error || !data) return null
  const r = data as Row
  return {
    weekStart: String(r.week_start ?? ''),
    weekEnd: String(r.week_end ?? ''),
    generatedAt: String(r.generated_at ?? ''),
    reportMd: typeof r.report_md === 'string' ? r.report_md : '',
  }
}

// ---------------------------------------------------------------------
// New-System Phase 6 (6.3): fraud review decisions (migration 042).
// One row per held-conversion decision — decision + reason + the
// score and rules the admin saw + who + when. Append-only.
// ---------------------------------------------------------------------
export interface FraudReviewDecision {
  id: string
  conversionId: string
  decision: 'approved' | 'rejected'
  reason: string
  fraudScore: number
  fraudReasons: { code?: string; detail?: string }[]
  decidedAt: string
}

export async function getFraudReviewDecisions(limit = 50): Promise<FraudReviewDecision[]> {
  if (!isSupabaseConfigured || !supabase) return []
  const { data, error } = await supabase.from('fraud_review_decisions').select('*').order('decided_at', { ascending: false }).limit(limit)
  if (error || !data) return []
  return (data as Row[]).map((r) => ({
    id: String(r.id),
    conversionId: String(r.conversion_id ?? ''),
    decision: r.decision === 'rejected' ? 'rejected' : 'approved',
    reason: typeof r.reason === 'string' ? r.reason : '',
    fraudScore: typeof r.fraud_score === 'number' ? r.fraud_score : 0,
    fraudReasons: Array.isArray(r.fraud_reasons) ? (r.fraud_reasons as FraudReviewDecision['fraudReasons']) : [],
    decidedAt: String(r.decided_at ?? ''),
  }))
}

/** Run the check on one signup (2.1/2.2). Calls the SECURITY DEFINER
 *  function; the database scores, logs the check row + audit row, and
 *  returns the verdict. In live mode with the switch ON, a passed
 *  check on a still-pending signup approves it (autoApproved=true);
 *  flagged signups stay pending for a person. */
export async function runAutoApprovalCheck(profileId: string): Promise<{ check?: AutoApprovalCheck; error?: string }> {
  if (!isSupabaseConfigured || !supabase) return { error: 'Auto-approval check is not available right now.' }
  const { data, error } = await supabase.rpc('run_auto_approval_check', { p_profile_id: profileId })
  if (error) return { error: error.message }
  const r = (data ?? {}) as Row
  return {
    check: {
      id: String(r.check_id ?? ''),
      profileId,
      profileEmail: '',
      verdict: r.verdict === 'flagged' ? 'flagged' : 'would_approve',
      score: typeof r.score === 'number' ? r.score : 0,
      reasons: Array.isArray(r.reasons) ? (r.reasons as AutoApprovalReason[]) : [],
      emailConfirmed: r.email_confirmed === true,
      autoApproveEnabled: r.auto_approve_enabled === true,
      autoApproved: r.auto_approved === true,
      mode: r.mode === 'live' ? 'live' : 'review',
      createdAt: new Date().toISOString(),
    },
  }
}

/** Latest checks, newest first (admin-only by RLS). The review queue
 *  (2.4) reads this to show each signup's score and flag reasons. */
export async function getAutoApprovalChecks(limit = 100): Promise<AutoApprovalCheck[]> {
  if (!isSupabaseConfigured || !supabase) return []
  const { data, error } = await supabase.from('auto_approval_checks').select('*').order('created_at', { ascending: false }).limit(limit)
  if (error || !data) return []
  return (data as Row[]).map(mapAutoApprovalCheck)
}

/** New-System Phase 3 (3.1–3.4): the first-link delivery state for one
 *  affiliate (migration 039). One row per profile, written by the
 *  approval trigger — never by the client — so the status the
 *  dashboard shows is the real state: 'ready' with the built link
 *  and the measured seconds from approval, or 'failed' with a
 *  plain-words reason. slaSeconds is null on backfilled rows. */
export interface LinkDelivery {
  profileId: string
  profileEmail?: string
  affiliateCode?: string
  linkUrl?: string
  status: 'ready' | 'failed'
  approvedAt?: string
  readyAt?: string
  slaSeconds?: number
  failureReason?: string
  source: 'approval_trigger' | 'backfill' | 'retry'
  createdAt: string
}

function mapLinkDelivery(r: Row): LinkDelivery {
  return {
    profileId: String(r.profile_id ?? ''),
    affiliateCode: typeof r.affiliate_code === 'string' ? r.affiliate_code : undefined,
    linkUrl: typeof r.link_url === 'string' ? r.link_url : undefined,
    status: r.status === 'ready' ? 'ready' : 'failed',
    approvedAt: typeof r.approved_at === 'string' ? r.approved_at : undefined,
    readyAt: typeof r.ready_at === 'string' ? r.ready_at : undefined,
    slaSeconds: typeof r.sla_seconds === 'number' ? r.sla_seconds : undefined,
    failureReason: typeof r.failure_reason === 'string' ? r.failure_reason : undefined,
    source: r.source === 'backfill' ? 'backfill' : r.source === 'retry' ? 'retry' : 'approval_trigger',
    createdAt: String(r.created_at ?? ''),
  }
}

/** The signed-in affiliate's own delivery row (RLS: own row only).
 *  Null means no row exists yet — approved, but the delivery has not
 *  been recorded (the trigger writes in the same transaction as the
 *  approval, so this is transient, or the trigger never ran). */
export async function getMyLinkDelivery(): Promise<LinkDelivery | null> {
  if (!isSupabaseConfigured || !supabase) return null
  const { data, error } = await supabase.from('link_deliveries').select('*').maybeSingle()
  if (error || !data) return null
  return mapLinkDelivery(data as Row)
}

/** All delivery rows, newest first (admin-only by RLS). The admin
 *  Link setup list reads this: failed rows are the alert, and
 *  approved accounts with no row at all are the silent-failure case. */
export async function listLinkDeliveries(limit = 100): Promise<LinkDelivery[]> {
  if (!isSupabaseConfigured || !supabase) return []
  const { data, error } = await supabase.from('link_deliveries').select('*').order('created_at', { ascending: false }).limit(limit)
  if (error || !data) return []
  return (data as Row[]).map(mapLinkDelivery)
}

// ---------------------------------------------------------------------
// New-System Phase 5 (5.2): the 200 funnel — admin only.
//
// Cohort: affiliates who signed up on or after 2026-11-29 (the day the
// system was approved). No deadline — none was set — so none is shown
// or computed anywhere here. "Onboarded" means reached the final step:
// a first real result. Every count is a live query against the tables
// the dashboard already reads; nothing is cached or invented.
//
// Steps, in order: signed up → email confirmed → approved → first link
// ready → first real click → first real result. A step counts an
// affiliate only when the underlying row exists: confirmation from
// profiles.email_confirmed (migration 041), approval from
// profiles.status, link readiness from a 'ready' link_deliveries row,
// clicks from human clicks only (isHumanClick — the same rule as the
// dashboard tiles), results from real conversions only (isRealResult).
// Team members are in the cohort like anyone else: they share their
// head's links, so their link step counts as ready — there is no
// delivery row to wait for on their side.
//
// "Days stuck" counts whole days since the affiliate entered their
// current step: since signup for the confirmed / approved steps, since
// approval for the link step, since the link was ready for the click
// step, since the first real click for the result step. */
export const FUNNEL_COHORT_ANCHOR = '2026-11-29T00:00:00.000Z'
export const FUNNEL_TARGET = 200

export type FunnelStepKey = 'signedUp' | 'confirmed' | 'approved' | 'linkReady' | 'firstClick' | 'firstResult'

export interface FunnelStepCount { key: FunnelStepKey; label: string; count: number }

export interface FunnelStuckRow {
  profileId: string
  email: string
  currentStep: FunnelStepKey
  currentStepLabel: string
  daysStuck: number
  signedUpAt: string
}

export interface OnboardingFunnel {
  cohortSize: number
  onboarded: number
  steps: FunnelStepCount[]
  stuck: FunnelStuckRow[]
}

const FUNNEL_STEP_LABELS: Record<FunnelStepKey, string> = {
  signedUp: 'Signed up',
  confirmed: 'Email confirmed',
  approved: 'Approved',
  linkReady: 'First link ready',
  firstClick: 'First real click',
  firstResult: 'First result',
}

function daysBetween(fromIso: string | undefined, nowMs: number): number {
  if (!fromIso) return 0
  const ms = nowMs - Date.parse(fromIso)
  if (!Number.isFinite(ms) || ms < 0) return 0
  return Math.floor(ms / 86400000)
}

export async function getOnboardingFunnel(): Promise<OnboardingFunnel> {
  const empty: OnboardingFunnel = {
    cohortSize: 0, onboarded: 0,
    steps: (Object.keys(FUNNEL_STEP_LABELS) as FunnelStepKey[]).map((key) => ({ key, label: FUNNEL_STEP_LABELS[key], count: 0 })),
    stuck: [],
  }
  if (!isSupabaseConfigured || !supabase) return empty
  const profiles = (await getProfiles()).filter(
    (p) => p.role === 'affiliate' && p.createdAt && p.createdAt >= FUNNEL_COHORT_ANCHOR,
  )
  if (profiles.length === 0) return empty
  const ids = profiles.map((p) => p.id)
  const byId = new Map(profiles.map((p) => [p.id, p]))
  // Team members share their head's links — no delivery row of their own.
  const { data: teamRows } = await supabase.from('affiliate_profiles').select('profile_id, parent_affiliate_id').in('profile_id', ids)
  const isMember = new Set(((teamRows as Row[] | null) ?? []).filter((r) => r.parent_affiliate_id).map((r) => String(r.profile_id)))
  const { data: deliveryRows } = await supabase.from('link_deliveries').select('profile_id, status, approved_at, ready_at').in('profile_id', ids)
  const deliveryById = new Map<string, Row>()
  for (const r of (deliveryRows as Row[] | null) ?? []) deliveryById.set(String(r.profile_id), r)
  const { data: clickRows } = await supabase.from('clicks').select('affiliate_id, affiliate_code, user_agent, created_at').in('affiliate_id', ids)
  const idByCode = new Map(profiles.map((p) => [p.affiliateCode ?? '', p.id]))
  const firstHumanClickAt = new Map<string, string>()
  for (const r of (clickRows as Row[] | null) ?? []) {
    const click: Click = {
      id: '', clickId: '', affiliateCode: String(r.affiliate_code ?? ''),
      offerId: '', userAgent: typeof r.user_agent === 'string' ? r.user_agent : undefined,
      createdAt: String(r.created_at ?? ''),
    }
    if (!isHumanClick(click)) continue
    const pid = r.affiliate_id ? String(r.affiliate_id) : idByCode.get(String(r.affiliate_code ?? '')) ?? ''
    if (!pid || !byId.has(pid)) continue
    const at = String(r.created_at ?? '')
    const prev = firstHumanClickAt.get(pid)
    if (!prev || at < prev) firstHumanClickAt.set(pid, at)
  }
  const { data: convRows } = await supabase.from('conversions').select('affiliate_id, status').in('affiliate_id', ids)
  const hasResult = new Set<string>()
  for (const r of (convRows as Row[] | null) ?? []) {
    if (isRealResult({ status: (r.status as Conversion['status']) ?? 'pending' } as Conversion)) hasResult.add(String(r.affiliate_id))
  }
  const nowMs = Date.now()
  const counts: Record<FunnelStepKey, number> = { signedUp: 0, confirmed: 0, approved: 0, linkReady: 0, firstClick: 0, firstResult: 0 }
  const stuck: FunnelStuckRow[] = []
  for (const p of profiles) {
    const delivery = deliveryById.get(p.id)
    const approved = p.status === 'approved'
    const linkReady = isMember.has(p.id) || delivery?.status === 'ready'
    const clicked = firstHumanClickAt.has(p.id)
    const resulted = hasResult.has(p.id)
    const reached: Record<FunnelStepKey, boolean> = {
      signedUp: true,
      confirmed: p.emailConfirmed === true,
      approved,
      linkReady,
      firstClick: clicked,
      firstResult: resulted,
    }
    for (const key of Object.keys(counts) as FunnelStepKey[]) if (reached[key]) counts[key] += 1
    if (resulted) continue
    // First step not yet reached — that is where this affiliate is stuck.
    const order: FunnelStepKey[] = ['signedUp', 'confirmed', 'approved', 'linkReady', 'firstClick', 'firstResult']
    const current = order.find((k) => !reached[k]) ?? 'firstResult'
    const approvedAt = typeof delivery?.approved_at === 'string' ? delivery.approved_at : undefined
    const readyAt = typeof delivery?.ready_at === 'string' ? delivery.ready_at : undefined
    const stuckSince = current === 'confirmed' || current === 'approved'
      ? p.createdAt
      : current === 'linkReady'
        ? approvedAt ?? p.createdAt
        : current === 'firstClick'
          ? readyAt ?? approvedAt ?? p.createdAt
          : firstHumanClickAt.get(p.id) ?? p.createdAt
    stuck.push({
      profileId: p.id, email: p.email, currentStep: current,
      currentStepLabel: FUNNEL_STEP_LABELS[current],
      daysStuck: daysBetween(stuckSince, nowMs),
      signedUpAt: p.createdAt ?? '',
    })
  }
  stuck.sort((a, b) => b.daysStuck - a.daysStuck || a.email.localeCompare(b.email))
  return {
    cohortSize: profiles.length,
    onboarded: counts.firstResult,
    steps: (Object.keys(FUNNEL_STEP_LABELS) as FunnelStepKey[]).map((key) => ({ key, label: FUNNEL_STEP_LABELS[key], count: counts[key] })),
    stuck,
  }
}

/** Admin: retry one failed delivery (calls the admin-only RPC, which
 *  re-runs the same assignment the approval trigger runs). Returns
 *  the result — ready with the link, or failed with the reason. */
export async function retryLinkDelivery(profileId: string): Promise<{ status?: string; linkUrl?: string; reason?: string; error?: string }> {
  if (!isSupabaseConfigured || !supabase) return { error: 'Link delivery is not available right now.' }
  const { data, error } = await supabase.rpc('retry_link_delivery', { p_profile_id: profileId })
  if (error) return { error: error.message }
  const r = (data ?? {}) as Row
  return {
    status: typeof r.status === 'string' ? r.status : undefined,
    linkUrl: typeof r.link_url === 'string' ? r.link_url : undefined,
    reason: typeof r.reason === 'string' ? r.reason : undefined,
  }
}

/** Rate in basis points as a display percentage: 1000 -> "10", 1250 -> "12.5". */
function ratePct(rateBps: number): string {
  const p = rateBps / 100
  return Number.isInteger(p) ? String(p) : p.toFixed(2).replace(/0$/, '')
}

/** Money with its currency code attached — a EUR offer must never
 *  render as $. "$40.00 USD" / "€5.47 EUR". */
export function money(amount: number, currency: string): string {
  const code = (currency || 'USD').toUpperCase()
  const symbol = code === 'EUR' ? '€' : '$'
  return `${symbol}${amount.toFixed(2)} ${code}`
}

/** What a CPS offer pays on a $100 / €100 example order. CPS rows store
 *  payout 0 — the sale value is unknown until a visitor buys — so a
 *  label must never multiply the stored payout (that renders $0.00). */
function exampleCommission(offer: Offer): number | null {
  if (offer.payoutModel !== 'CPS' || offer.rateBps == null) return null
  try {
    return computeCommission(100, 'CPS', offer.rateBps)
  } catch {
    return null
  }
}

/** Big payout figure for an offer card: the % for CPS, the flat amount
 *  otherwise, "Varies" when the amount is not a fixed number. */
export function offerHeadline(offer: Offer): string {
  if (offer.payoutModel === 'CPS') {
    if (offer.rateBps == null) return 'Rate missing'
    return `${ratePct(offer.rateBps)}%`
  }
  if (offer.payout <= 0) return 'Varies'
  return money(offer.payout, offer.currency)
}

/** Commission for one offer (what the affiliate earns per conversion),
 *  or null when it cannot be calculated — a CPS offer with no rate.
 *  Never the sale value: computeCommission throws for rateless CPS. */
export function offerCommission(offer: Offer): number | null {
  try {
    return computeCommission(offer.payout, offer.payoutModel, offer.rateBps)
  } catch {
    return null
  }
}

/** How an offer pays, as shown in lists and tables. M-05: for CPS this
 *  is the percentage of the sale plus the commission on a $100 / €100
 *  example order — never the stored payout (CPS rows store payout 0).
 *  E.g. a 40% CPS offer: "CPS — 40% of sale ($40.00 USD on a
 *  $100.00 USD order)". A flat offer with no fixed amount renders
 *  "varies", never $0.00. */
export function offerPayoutLabel(offer: Offer): string {
  if (offer.payoutModel === 'CPS') {
    if (offer.rateBps == null) return 'CPS — rate missing'
    const commission = exampleCommission(offer)
    return `CPS — ${ratePct(offer.rateBps)}% of sale (${commission == null ? '—' : `${money(commission, offer.currency)} on a ${money(100, offer.currency)} order`})`
  }
  if (offer.payout <= 0) return `${offer.payoutModel} — varies per ${resultNoun(offer.conversionType)}`
  return `${offer.payoutModel} ${money(offer.payout, offer.currency)}`
}

/** Commission line for an offer detail view. CPS shows the commission on
 *  a $100 / €100 example order, never the stored payout (which is 0). */
export function offerCommissionLabel(offer: Offer): string {
  if (offer.payoutModel === 'CPS') {
    if (offer.rateBps == null) return 'Rate missing — commission cannot be calculated'
    const commission = exampleCommission(offer)
    if (commission == null) return 'Rate missing — commission cannot be calculated'
    return `${money(commission, offer.currency)} per sale (${ratePct(offer.rateBps)}% of a ${money(100, offer.currency)} order)`
  }
  if (offer.payout <= 0) return `Varies per ${resultNoun(offer.conversionType)}`
  return `${money(offer.payout, offer.currency)} per ${resultNoun(offer.conversionType)}`
}

/** Short payout figure for badges — the one number that matters, with
 *  no example-order maths. CPS shows the rate; flat models show the
 *  amount per result; variable offers say so. */
export function offerPayoutBadge(offer: Offer): string {
  if (offer.payoutModel === 'CPS') {
    if (offer.rateBps == null) return 'Rate missing'
    return `${ratePct(offer.rateBps)}% of each sale`
  }
  if (offer.payout <= 0) return `Varies per ${resultNoun(offer.conversionType)}`
  return `${money(offer.payout, offer.currency)} per ${resultNoun(offer.conversionType)}`
}

/** Dropdown label that tells same-named offers apart: name + GEO + payout.
 *  Imported rows repeat names across GEOs (123 Quiz 21x, D3d3 11x, Movie
 *  Reviews 7x), so the bare name is useless in a <select> — the affiliate
 *  cannot tell which row they picked. GEO + payout is affiliate-safe
 *  (no provider name, no backend detail). */
export function offerOptionLabel(offer: Offer): string {
  const geo = !offer.countries || offer.countries.length === 0 || offer.countries.includes('ALL')
    ? 'All countries' : offer.countries.join(', ')
  return `${offer.name} — ${geo} · ${offerPayoutBadge(offer)}`
}

/** Plain words for a conversion type: what the visitor does that earns money. */
export function resultNoun(conversionType?: string): string {
  switch ((conversionType ?? '').toLowerCase()) {
    case 'sale':
    case 'purchase':
      return 'sale'
    case 'lead':
      return 'sign-up'
    case 'registration':
      return 'registration'
    case 'ftd':
      return 'first deposit'
    default:
      return 'result'
  }
}

/** What the affiliate earns, in plain words: "You earn $57.25 USD for
 *  each sale" / "You earn 40% of each sale ($40.00 USD on a
 *  $100.00 USD order)". A flat offer with no fixed amount renders
 *  "varies", never $0.00. */
export function offerPayoutPlain(offer: Offer): string {
  if (offer.payoutModel === 'CPS') {
    if (offer.rateBps == null) return 'You earn a share of each sale — rate missing'
    const commission = exampleCommission(offer)
    if (commission == null) return 'You earn a share of each sale — rate missing'
    return `You earn ${ratePct(offer.rateBps)}% of each sale (${money(commission, offer.currency)} on a ${money(100, offer.currency)} order)`
  }
  if (offer.payout <= 0) return `You earn a commission for each ${resultNoun(offer.conversionType)} — the amount varies`
  return `You earn ${money(offer.payout, offer.currency)} for each ${resultNoun(offer.conversionType)}`
}

/** Commission owed for one conversion. M-05: the ledger is the money
 *  truth — when a ledger row exists for the conversion, its live rows
 *  win (reversed / rejected rows pay $0, and a fully-reversed
 *  conversion is $0 rather than the offer rate resurrected by the
 *  fallback). Only with NO ledger row at all (legacy rows)
 *  do we compute from the offer's rate — so a CPS conversion counts
 *  its commission ($1.20), never its sale value ($12). A rateless CPS
 *  offer yields 0 here (unknowable, never the sale value); the offer
 *  itself renders "rate missing" so the gap stays visible. */
export function conversionCommission(conv: Conversion, ledger: CommissionLedgerEntry[] = [], offers: Offer[] = []): number {
  // Referral rows share the conversion_id but belong to the referrer —
  // they are never part of this conversion's own commission.
  const rows = ledger.filter((l) => l.conversionId === conv.id && l.entryType !== 'referral')
  if (rows.length > 0) {
    return Math.round(rows.filter((l) => l.status !== 'reversed' && l.status !== 'rejected').reduce((s, l) => s + l.amount, 0) * 100) / 100
  }
  const offer = offers.find((o) => o.id === conv.offerId)
  if (!offer) return conv.payout // legacy fallback: unknown offer, keep old behaviour
  const commission = (() => {
    try {
      return computeCommission(conv.payout, offer.payoutModel, offer.rateBps)
    } catch {
      return 0
    }
  })()
  return commission
}

export function sumCommissions(convs: Conversion[], ledger: CommissionLedgerEntry[] = [], offers: Offer[] = []): number {
  return Math.round(convs.reduce((s, c) => s + conversionCommission(c, ledger, offers), 0) * 100) / 100
}

/** Referral commission credited to this affiliate (5% of referred
 *  affiliates' approved earnings, migration 046). Counts the same
 *  ledger states sumCommissions counts: approved/payable/paid. */
export function referralEarnings(ledger: CommissionLedgerEntry[] = [], userId?: string): number {
  if (!userId) return 0
  const sum = ledger
    .filter((l) => l.entryType === 'referral' && l.affiliateId === userId
      && l.status !== 'reversed' && l.status !== 'rejected' && l.status !== 'pending')
    .reduce((s, l) => s + l.amount, 0)
  return Math.round(sum * 100) / 100
}

export function computeStats(clicks: Click[], conversions: Conversion[], ledger: CommissionLedgerEntry[] = [], offers: Offer[] = []): Stats {
  const approved = conversions.filter((c) => c.status === 'approved')
  // M-05: revenue AND commission come from the ledger (via
  // conversionCommission), never from summing conversion payout as
  // both. For CPS the conversion payout is the SALE value ($12) while
  // the commission is the ledger amount ($1.20 at 10%) — the old sum
  // overstated affiliate revenue up to 10x. Only approved conversions
  // count; pending/rejected/reversed never contribute.
  const commission = sumCommissions(approved, ledger, offers)
  return {
    clicks: clicks.length,
    uniqueClicks: new Set(clicks.map((c) => c.clickId)).size,
    conversions: conversions.length,
    approved: approved.length,
    rejected: conversions.filter((c) => c.status === 'rejected').length,
    pending: conversions.filter((c) => c.status === 'pending').length,
    revenue: commission,
    commission,
    epc: clicks.length ? commission / clicks.length : 0,
    cr: clicks.length ? conversions.length / clicks.length : 0,
  }
}

export interface DailyClickPoint {
  /** ISO date (UTC), e.g. "2026-11-13". */
  date: string
  /** Short weekday label for that UTC date, e.g. "Fri". */
  label: string
  value: number
}

/** Real clicks per day for the last 7 UTC days (today included),
 *  oldest → newest, zero-filled for days with no clicks. Buckets by
 *  the UTC date prefix of `createdAt` — the same convention `inRange`
 *  and the admin tables (createdAt.slice(0, 10)) already use, and the
 *  same click rows `getStats` counts, so the series always reconciles
 *  with the Clicks counter: sum(series) = clicks in the last 7 days. */
export function buildDailyClickSeries(clicks: Click[], now: Date = new Date()): DailyClickPoint[] {
  const dayMs = 86400000
  const todayUtc = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate())
  const days: DailyClickPoint[] = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(todayUtc - (6 - i) * dayMs)
    return {
      date: d.toISOString().slice(0, 10),
      label: d.toLocaleDateString('en-US', { weekday: 'short', timeZone: 'UTC' }),
      value: 0,
    }
  })
  const indexByDate = new Map(days.map((d, i) => [d.date, i]))
  for (const c of clicks) {
    const i = indexByDate.get(c.createdAt.slice(0, 10))
    if (i !== undefined) days[i].value += 1
  }
  return days
}

/** Stats: prefer the tracking service /api/stats when reachable, else compute locally. */
export async function getStats(filters: ReportFilters = {}): Promise<Stats> {
  const [clicks, conversions, ledger, offers] = await Promise.all([
    getClicks(filters), getConversions(filters), getLedgerEntries(filters), getOffers(),
  ])
  // The ledger is RLS-scoped to the caller's own/org rows; keep only rows
  // for conversions in this result set so the affiliateCode filter holds.
  const convIds = new Set(conversions.map((c) => c.id))
  return computeStats(clicks, conversions, ledger.filter((l) => convIds.has(l.conversionId)), offers)
}

// ---------------------------------------------------------------------
// Offer applications + postback configs (real tables; these replaced
// the demo store's local-only copies when demo mode was removed).

export interface OfferApplication {
  id: string
  offerId: string
  status: string
  createdAt: string
}

export async function getMyOfferApplications(): Promise<OfferApplication[]> {
  if (!isSupabaseConfigured || !supabase) return []
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return []
  const { data, error } = await supabase.from('offer_applications').select('*').eq('affiliate_id', user.id).order('created_at', { ascending: false })
  if (error || !data) return []
  return (data as Row[]).map((r) => ({
    id: String(r.id), offerId: String(r.offer_id ?? ''), status: String(r.status ?? 'pending'), createdAt: String(r.created_at ?? ''),
  }))
}

/** Apply to (or join) an offer. Approval-required offers land as
 *  'pending' for the advertiser to review; open offers are recorded as
 *  'approved' immediately. RLS restricts inserts to the caller's own
 *  affiliate id. */
export async function applyToOffer(offer: Offer): Promise<{ error?: string }> {
  if (!isSupabaseConfigured || !supabase) return { error: 'Applications are not available right now.' }
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'You are not signed in.' }
  const { error } = await supabase.from('offer_applications').insert({
    offer_id: offer.id,
    affiliate_id: user.id,
    status: offer.approvalRequired ? 'pending' : 'approved',
  })
  return error ? { error: error.message } : {}
}

export interface PostbackConfig {
  id: string
  url: string
  /** Offer this alert is for; undefined = every offer (global). */
  offerId?: string
  /** Which results fire it: ['conversion'] = every result (default),
   *  ['approved'] = approved only, ['pending'] = waiting only. */
  events?: string[]
  isActive?: boolean
  createdAt: string
}

export async function getMyPostbackConfigs(): Promise<PostbackConfig[]> {
  if (!isSupabaseConfigured || !supabase) return []
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return []
  const { data, error } = await supabase.from('postback_configs').select('*').eq('affiliate_id', user.id).order('created_at', { ascending: false })
  if (error || !data) return []
  return (data as Row[]).map((r) => ({
    id: String(r.id), url: String(r.url ?? ''), createdAt: String(r.created_at ?? ''),
    offerId: str(r, 'offer_id'), events: arr(r, 'events'), isActive: r.is_active !== false,
  }))
}

export async function savePostbackConfig(url: string, opts: { offerId?: string; events?: string[] } = {}): Promise<{ error?: string }> {
  if (!isSupabaseConfigured || !supabase) return { error: 'Alerts are not available right now.' }
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'You are not signed in.' }
  const { error } = await supabase.from('postback_configs').insert({
    affiliate_id: user.id, url, offer_id: opts.offerId ?? null,
    events: opts.events ?? ['conversion'], is_active: true,
  })
  return error ? { error: error.message } : {}
}

export async function deletePostbackConfig(id: string): Promise<{ error?: string }> {
  if (!isSupabaseConfigured || !supabase) return { error: 'Alerts are not available right now.' }
  const { error } = await supabase.from('postback_configs').delete().eq('id', id)
  return error ? { error: error.message } : {}
}

export async function setPostbackConfigActive(id: string, active: boolean): Promise<{ error?: string }> {
  if (!isSupabaseConfigured || !supabase) return { error: 'Alerts are not available right now.' }
  const { error } = await supabase.from('postback_configs').update({ is_active: active }).eq('id', id)
  return error ? { error: error.message } : {}
}

/** Call the Worker with the caller's JWT (same pattern as inviteTeamMember). */
async function workerCall(path: string, body: Record<string, unknown>): Promise<{ error?: string; data?: Row }> {
  if (!isSupabaseConfigured || !supabase) return { error: 'The alert service is not available right now.' }
  const { data: { session } } = await supabase.auth.getSession()
  if (!session?.access_token) return { error: 'You are not signed in.' }
  let res: Response
  try {
    res = await fetch(`${TRACKING_URL.replace(/\/$/, '')}${path}`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${session.access_token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(body),
    })
  } catch {
    return { error: 'Could not reach the alert service. Try again.' }
  }
  let data: Row = {}
  try { data = (await res.json()) as Row } catch { data = {} }
  if (!res.ok) return { error: typeof data.error === 'string' ? data.error : `Alert service returned ${res.status}.` }
  return { data }
}

/** Fire one saved alert with test values (Worker POST /api/postbacks/test). */
export async function testPostbackConfig(id: string): Promise<{ error?: string; delivered?: boolean; statusCode?: number; attempts?: number }> {
  const r = await workerCall('/api/postbacks/test', { config_id: id })
  if (r.error || !r.data) return { error: r.error ?? 'Test did not run.' }
  return {
    delivered: r.data.status === 'delivered',
    statusCode: typeof r.data.status_code === 'number' ? r.data.status_code : undefined,
    attempts: typeof r.data.attempts === 'number' ? r.data.attempts : undefined,
  }
}

/** Admin: fire the saved alerts for one approved conversion (Worker POST /api/postbacks/fire). */
export async function firePostbacksForConversion(id: string): Promise<{ error?: string; fired?: number }> {
  const r = await workerCall('/api/postbacks/fire', { conversion_id: id })
  if (r.error || !r.data) return { error: r.error ?? 'Alerts did not send.' }
  return { fired: Array.isArray(r.data.postbacks) ? (r.data.postbacks as unknown[]).length : 0 }
}

/** Admin: approve or decline one held conversion (migration 037, reason
 *  added by migration 042 Phase 6.3). The reason is recorded with the
 *  decision in fraud_review_decisions + an audit row, so the review
 *  loop is traceable. */
export async function decideHeldConversion(id: string, to: 'approved' | 'rejected', actorId: string, reason?: string): Promise<{ error?: string }> {
  if (!isSupabaseConfigured || !supabase) return { error: 'Supabase is not configured.' }
  const { error } = await supabase.rpc('decide_held_conversion', {
    p_conversion_id: id, p_decision: to, p_actor: actorId, p_reason: reason ?? null,
  })
  return error ? { error: error.message } : {}
}

// ---------------------------------------------------------------------
// Saved report filters (Phase 3.3, migration 037).
// ---------------------------------------------------------------------
export interface SavedReportFilter {
  id: string
  name: string
  filters: ReportFilters
  createdAt: string
}

export async function getSavedReportFilters(): Promise<SavedReportFilter[]> {
  if (!isSupabaseConfigured || !supabase) return []
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return []
  const { data, error } = await supabase.from('saved_report_filters').select('*').eq('affiliate_id', user.id).order('created_at', { ascending: false })
  if (error || !data) return []
  return (data as Row[]).map((r) => ({
    id: String(r.id), name: String(r.name ?? ''), createdAt: String(r.created_at ?? ''),
    filters: (r.filters as ReportFilters | null) ?? {},
  }))
}

export async function saveReportFilter(name: string, filters: ReportFilters): Promise<{ error?: string }> {
  if (!isSupabaseConfigured || !supabase) return { error: 'Saved filters are not available right now.' }
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'You are not signed in.' }
  const { error } = await supabase.from('saved_report_filters').insert({
    affiliate_id: user.id, name: name.trim(), filters,
  })
  return error ? { error: error.message } : {}
}

export async function deleteSavedReportFilter(id: string): Promise<{ error?: string }> {
  if (!isSupabaseConfigured || !supabase) return { error: 'Saved filters are not available right now.' }
  const { error } = await supabase.from('saved_report_filters').delete().eq('id', id)
  return error ? { error: error.message } : {}
}

// ---------------------------------------------------------------------
// Public API keys (Phase 3.5, migration 037). The raw key is returned
// once by create_api_key and never again — the UI must show it
// immediately and tell the affiliate to copy it now.
// ---------------------------------------------------------------------
export interface ApiKey {
  id: string
  name: string
  keyPrefix: string
  createdAt: string
  lastUsedAt?: string
  revokedAt?: string
}

export async function getApiKeys(): Promise<ApiKey[]> {
  if (!isSupabaseConfigured || !supabase) return []
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return []
  const { data, error } = await supabase.from('api_keys').select('*').eq('affiliate_id', user.id).order('created_at', { ascending: false })
  if (error || !data) return []
  return (data as Row[]).map((r) => ({
    id: String(r.id), name: String(r.name ?? 'API key'), keyPrefix: String(r.key_prefix ?? ''),
    createdAt: String(r.created_at ?? ''), lastUsedAt: str(r, 'last_used_at'), revokedAt: str(r, 'revoked_at'),
  }))
}

export async function createApiKey(name: string): Promise<{ error?: string; key?: string; keyPrefix?: string }> {
  if (!isSupabaseConfigured || !supabase) return { error: 'API keys are not available right now.' }
  const { data, error } = await supabase.rpc('create_api_key', { p_name: name.trim() || 'API key' })
  if (error) return { error: error.message }
  const row = data as Row | null
  if (!row || typeof row.key !== 'string') return { error: 'The key was not created. Try again.' }
  return { key: row.key, keyPrefix: typeof row.key_prefix === 'string' ? row.key_prefix : '' }
}

export async function revokeApiKey(id: string): Promise<{ error?: string }> {
  if (!isSupabaseConfigured || !supabase) return { error: 'API keys are not available right now.' }
  const { error } = await supabase.rpc('revoke_api_key', { p_key_id: id })
  return error ? { error: error.message } : {}
}

// ---------------------------------------------------------------------
// Admin reads (RLS admits admins; non-admins get empty results).

export interface AuditLogEntry {
  id: string
  actorId?: string
  action: string
  entityType?: string
  entityId?: string
  details?: string
  createdAt: string
}

/** The real audit trail (audit_logs table; admin-only by RLS). */
export async function getAuditLogs(): Promise<AuditLogEntry[]> {
  if (!isSupabaseConfigured || !supabase) return []
  const { data, error } = await supabase.from('audit_logs').select('*').order('created_at', { ascending: false }).limit(200)
  if (error || !data) return []
  return (data as Row[]).map((r) => ({
    id: String(r.id),
    actorId: str(r, 'actor_id'),
    action: String(r.action ?? ''),
    entityType: str(r, 'entity_type'),
    entityId: str(r, 'entity_id'),
    details: r.details == null ? undefined : (typeof r.details === 'string' ? r.details : JSON.stringify(r.details)),
    createdAt: String(r.created_at ?? ''),
  }))
}

/** All advertiser deposits (admin view; RLS admits admins). */
export async function getAllDeposits(): Promise<AdvertiserDeposit[]> {
  if (!isSupabaseConfigured || !supabase) return []
  const { data, error } = await supabase.from('advertiser_deposits').select('*').order('created_at', { ascending: false }).limit(200)
  if (error || !data) return []
  return (data as Row[]).map(mapDeposit)
}

/** Admin: pause / resume / expire a real offer. The offers UPDATE
 *  policy admits org members and admins. */
export async function updateOfferStatus(id: string, status: 'active' | 'paused' | 'expired'): Promise<{ error?: string }> {
  if (!isSupabaseConfigured || !supabase) return { error: 'Supabase is not configured.' }
  const { error } = await supabase.from('offers').update(status === 'active' ? { status, request_only: false } : { status }).eq('id', id)
  return error ? { error: error.message } : {}
}

// ---------------------------------------------------------------------
// Team sub-panel (design 2026-11-26; database side is migration 030:
// parent_affiliate_id on affiliate_profiles, the team_invites table,
// and the my_team_context / create_team_invite / accept_team_invite /
// decline_team_invite / remove_team_member / leave_team RPCs).
// Until 030 is applied every call below fails closed — an empty list
// or an error string — and never crashes the page. The invite email
// route POST /api/team/invite already exists on the Worker.

export interface TeamContext {
  parentId: string
  parentCode: string
  parentEmail: string
}

export interface TeamMember {
  id: string
  email: string
  fullName?: string
  /** parent_linked_at, ISO date. */
  dateAdded: string
}

export interface TeamInvite {
  id: string
  email: string
  status: string
  createdAt: string
  /** Email of the affiliate who sent the invite (pending invites to me). */
  inviterEmail?: string
  /** Copyable link, built from the invite token (parent view). */
  inviteUrl?: string
}

/** The caller's team context: their team head's id, code and email —
 *  or null when they are a standalone affiliate. The code is public
 *  by design (it sits in every tracking-link URL); the parent's payout
 *  wallet is never returned here. */
export async function getMyTeamContext(): Promise<TeamContext | null> {
  if (!isSupabaseConfigured || !supabase) return null
  const { data, error } = await supabase.rpc('my_team_context')
  if (error || !data) return null
  const row = data as Row
  const parentId = str(row, 'parent_id')
  const parentCode = str(row, 'parent_code')
  const parentEmail = str(row, 'parent_email')
  if (!parentId || !parentCode || !parentEmail) return null
  return { parentId, parentCode, parentEmail }
}

/** Members of the caller's team (parent view). Data comes from the
 *  extended profiles / affiliate_profiles SELECT policies (030): a
 *  parent reads members' rows, never the other way round. */
export async function getMyTeamMembers(): Promise<TeamMember[]> {
  if (!isSupabaseConfigured || !supabase) return []
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return []
  const { data, error } = await supabase.from('affiliate_profiles')
    .select('profile_id, parent_linked_at').eq('parent_affiliate_id', user.id)
    .order('parent_linked_at', { ascending: false })
  if (error || !data) return []
  const rows = data as Row[]
  const ids = rows.map((r) => String(r.profile_id ?? '')).filter(Boolean)
  if (ids.length === 0) return []
  const { data: profs } = await supabase.from('profiles').select('id, email, full_name').in('id', ids)
  const byId = new Map(((profs as Row[] | null) ?? []).map((p) => [String(p.id), p]))
  return rows.map((r) => {
    const p = byId.get(String(r.profile_id ?? ''))
    return {
      id: String(r.profile_id ?? ''),
      email: p ? String(p.email ?? '') : '',
      fullName: p ? str(p, 'full_name') : undefined,
      dateAdded: String(r.parent_linked_at ?? '').slice(0, 10),
    }
  })
}

/** Invites the caller sent (parent view), newest first. The invite
 *  link is rebuilt from the token — same base the Worker uses
 *  (TEAM_INVITE_URL_BASE in services/tracking-worker/src/index.ts) —
 *  so the copyable link survives a page reload. */
export async function getMyTeamInvites(): Promise<TeamInvite[]> {
  if (!isSupabaseConfigured || !supabase) return []
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return []
  const { data, error } = await supabase.from('team_invites')
    .select('id, invited_email, token, status, created_at').eq('inviter_id', user.id)
    .order('created_at', { ascending: false })
  if (error || !data) return []
  return (data as Row[]).map((r) => ({
    id: String(r.id),
    email: String(r.invited_email ?? ''),
    status: String(r.status ?? 'pending'),
    createdAt: String(r.created_at ?? ''),
    inviteUrl: typeof r.token === 'string' && r.token
      ? `https://affilayer.com/register?team=${r.token}`
      : undefined,
  }))
}

/** Invites sent TO the signed-in email that are still waiting for a
 *  reply — the accept / decline banner on the dashboard and /pending. */
export async function getMyPendingInvites(): Promise<TeamInvite[]> {
  if (!isSupabaseConfigured || !supabase) return []
  const { data: { user } } = await supabase.auth.getUser()
  if (!user || !user.email) return []
  const { data, error } = await supabase.from('team_invites')
    .select('id, inviter_id, invited_email, status, created_at').eq('status', 'pending')
    .order('created_at', { ascending: false })
  if (error || !data) return []
  const mine = (data as Row[]).filter(
    (r) => typeof r.invited_email === 'string' && r.invited_email.toLowerCase() === user.email!.toLowerCase(),
  )
  const inviterIds = [...new Set(mine.map((r) => String(r.inviter_id ?? '')).filter(Boolean))]
  let emailById = new Map<string, string>()
  if (inviterIds.length > 0) {
    const { data: profs } = await supabase.from('profiles').select('id, email').in('id', inviterIds)
    emailById = new Map(((profs as Row[] | null) ?? []).map((p) => [String(p.id), String(p.email ?? '')]))
  }
  return mine.map((r) => ({
    id: String(r.id),
    email: String(r.invited_email ?? ''),
    status: String(r.status ?? 'pending'),
    createdAt: String(r.created_at ?? ''),
    inviterEmail: emailById.get(String(r.inviter_id ?? '')),
  }))
}

/** Invite one email to the caller's team, via the Worker
 *  (POST /api/team/invite). Same call pattern as lib/payments.ts
 *  workerCall: the user's Supabase JWT in the Authorization header,
 *  JSON body, plain error on failure. The Worker calls the
 *  create_team_invite RPC and sends the email; if the email fails the
 *  invite still exists and the response carries the copyable link. */
export async function inviteTeamMember(email: string): Promise<{ inviteUrl?: string; emailSent?: boolean; emailNote?: string; error?: string }> {
  if (!isSupabaseConfigured || !supabase) return { error: 'Invites are not available right now.' }
  const { data: { session } } = await supabase.auth.getSession()
  if (!session?.access_token) return { error: 'You are not signed in.' }
  let res: Response
  try {
    res = await fetch(`${TRACKING_URL.replace(/\/$/, '')}/api/team/invite`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${session.access_token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ email: email.trim() }),
    })
  } catch {
    return { error: 'Could not reach the invite service. Try again.' }
  }
  let data: Row = {}
  try {
    data = (await res.json()) as Row
  } catch {
    data = {}
  }
  if (!res.ok) return { error: typeof data.error === 'string' ? data.error : `Invite service returned ${res.status}.` }
  return {
    inviteUrl: typeof data.invite_url === 'string' ? data.invite_url : undefined,
    emailSent: data.email_sent === true,
    emailNote: typeof data.email_note === 'string' ? data.email_note : undefined,
  }
}

async function teamRpc(fn: string, params?: Record<string, unknown>): Promise<{ error?: string }> {
  if (!isSupabaseConfigured || !supabase) return { error: 'Teams are not available right now.' }
  const { error } = params ? await supabase.rpc(fn, params) : await supabase.rpc(fn)
  return error ? { error: error.message } : {}
}

/** Accept a team invite (the invited affiliate). */
export async function acceptTeamInvite(id: string): Promise<{ error?: string }> {
  return teamRpc('accept_team_invite', { p_invite_id: id })
}

/** Decline a team invite (the invited affiliate). */
export async function declineTeamInvite(id: string): Promise<{ error?: string }> {
  return teamRpc('decline_team_invite', { p_invite_id: id })
}

/** Remove a member from the caller's team (the parent). */
export async function removeTeamMember(id: string): Promise<{ error?: string }> {
  return teamRpc('remove_team_member', { p_member_id: id })
}

/** Leave the caller's own team (the member). */
export async function leaveTeam(): Promise<{ error?: string }> {
  return teamRpc('leave_team')
}

/** Cancel a pending invite the caller sent (the parent).
 *  NOTE: design §4 requires a Cancel invite action, but §2d lists no
 *  cancel RPC (only accept/decline for the invitee). Migration 030
 *  defines `cancel_team_invite(p_invite_id)` as an extra RPC for
 *  exactly this action (inviter-only, marks the row `cancelled`) —
 *  this calls it. Do not rewire it to decline_team_invite — that RPC
 *  is invitee-only by design. */
export async function cancelTeamInvite(id: string): Promise<{ error?: string }> {
  return teamRpc('cancel_team_invite', { p_invite_id: id })
}

/* ==========================================================================
 * Running-Plan Phase 4 — Growth mechanics (29 Nov 2026, migration 040).
 * ========================================================================== */

/** 4.1 — Referrals. The rate is Sojib's call and no rate has been set:
 *  the app reads only a boolean (rate_set) for affiliates — the number
 *  itself is admin-only and is NEVER rendered in affiliate copy. */

export interface ReferralRow {
  referredAt: string
  signedUpOn: string
  accountStatus: string
}

export async function getReferralRateStatus(): Promise<{ rateSet: boolean }> {
  if (!isSupabaseConfigured || !supabase) return { rateSet: false }
  const { data, error } = await supabase.rpc('get_referral_rate_status')
  if (error || !data) return { rateSet: false }
  return { rateSet: (data as Row).rate_set === true }
}

export async function getMyReferrals(): Promise<ReferralRow[]> {
  if (!isSupabaseConfigured || !supabase) return []
  const { data, error } = await supabase.rpc('get_my_referrals')
  if (error || !data) return []
  return (data as Row[]).map((r) => ({
    referredAt: String(r.referred_at ?? ''),
    signedUpOn: String(r.signed_up_on ?? ''),
    accountStatus: String(r.account_status ?? ''),
  }))
}

export async function getReferralSettings(): Promise<{ rateBps: number | null }> {
  if (!isSupabaseConfigured || !supabase) return { rateBps: null }
  const { data, error } = await supabase.from('referral_settings').select('rate_bps').eq('id', 1).maybeSingle()
  if (error || !data) return { rateBps: null }
  const v = (data as Row).rate_bps
  return { rateBps: typeof v === 'number' ? v : null }
}

export async function setReferralRate(rateBps: number | null): Promise<{ error?: string }> {
  if (!isSupabaseConfigured || !supabase) return { error: 'Referral settings are not available right now.' }
  const { error } = await supabase.rpc('set_referral_rate', { p_rate_bps: rateBps })
  return error ? { error: error.message } : {}
}

/** 4.2 — Competitions. prize_description is admin-entered text, stored
 *  empty until the admin types it — never a pre-filled amount. */

export interface Competition {
  id: string
  name: string
  description: string
  startsAt: string
  endsAt: string
  prizeDescription: string
  status: 'draft' | 'active' | 'ended'
  createdAt: string
}

export interface LeaderboardRow {
  rank: number
  affiliateCode: string
  approvedResults: number
}

function mapCompetition(r: Row): Competition {
  return {
    id: String(r.id), name: String(r.name ?? ''), description: String(r.description ?? ''),
    startsAt: String(r.starts_at ?? ''), endsAt: String(r.ends_at ?? ''),
    prizeDescription: String(r.prize_description ?? ''),
    status: (r.status as Competition['status']) ?? 'draft',
    createdAt: String(r.created_at ?? ''),
  }
}

export async function getCompetitions(): Promise<Competition[]> {
  if (!isSupabaseConfigured || !supabase) return []
  const { data, error } = await supabase.from('competitions').select('*').order('starts_at', { ascending: false })
  if (error || !data) return []
  return (data as Row[]).map(mapCompetition)
}

export async function createCompetition(args: { name: string; description: string; startsAt: string; endsAt: string; prizeDescription: string }): Promise<{ error?: string }> {
  if (!isSupabaseConfigured || !supabase) return { error: 'Competitions are not available right now.' }
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'Sign in first.' }
  const { error } = await supabase.from('competitions').insert({
    name: args.name, description: args.description,
    starts_at: args.startsAt, ends_at: args.endsAt,
    prize_description: args.prizeDescription, status: 'draft', created_by: user.id,
  })
  return error ? { error: error.message } : {}
}

export async function setCompetitionStatus(id: string, status: 'draft' | 'active' | 'ended'): Promise<{ error?: string }> {
  if (!isSupabaseConfigured || !supabase) return { error: 'Competitions are not available right now.' }
  const { error } = await supabase.from('competitions').update({ status, updated_at: new Date().toISOString() }).eq('id', id)
  return error ? { error: error.message } : {}
}

export async function getCompetitionLeaderboard(competitionId: string): Promise<LeaderboardRow[]> {
  if (!isSupabaseConfigured || !supabase) return []
  const { data, error } = await supabase.rpc('get_competition_leaderboard', { p_competition_id: competitionId })
  if (error || !data) return []
  return (data as Row[]).map((r) => ({
    rank: Number(r.rank ?? 0),
    affiliateCode: String(r.affiliate_code ?? ''),
    approvedResults: Number(r.approved_results ?? 0),
  }))
}

/** 4.3 — Traffic-source integrations (shell). The table starts empty:
 *  no provider is named anywhere, and a row an affiliate adds stays
 *  'requested' — it records the ask, it does not claim a connection. */

export interface TrafficIntegration {
  id: string
  name: string
  destination?: string
  status: 'requested' | 'connected' | 'error'
  lastExportAt?: string
  createdAt: string
}

function mapIntegration(r: Row): TrafficIntegration {
  return {
    id: String(r.id), name: String(r.name ?? ''),
    destination: str(r, 'destination'),
    status: (r.status as TrafficIntegration['status']) ?? 'requested',
    lastExportAt: str(r, 'last_export_at'),
    createdAt: String(r.created_at ?? ''),
  }
}

export async function getMyIntegrations(): Promise<TrafficIntegration[]> {
  if (!isSupabaseConfigured || !supabase) return []
  const { data, error } = await supabase.from('traffic_integrations').select('*').order('created_at', { ascending: false })
  if (error || !data) return []
  return (data as Row[]).map(mapIntegration)
}

export async function addIntegration(name: string, destination: string): Promise<{ error?: string }> {
  if (!isSupabaseConfigured || !supabase) return { error: 'Integrations are not available right now.' }
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'You are not signed in.' }
  const { error } = await supabase.from('traffic_integrations').insert({
    affiliate_id: user.id, name: name.trim(),
    destination: destination.trim() || null, status: 'requested',
  })
  return error ? { error: error.message } : {}
}

export async function deleteIntegration(id: string): Promise<{ error?: string }> {
  if (!isSupabaseConfigured || !supabase) return { error: 'Integrations are not available right now.' }
  const { error } = await supabase.from('traffic_integrations').delete().eq('id', id)
  return error ? { error: error.message } : {}
}

/** 4.4 — Tracking domains. Registration + DNS instructions ship now;
 *  activation needs Cloudflare for SaaS custom hostnames (account-level,
 *  outside this repo) — until then a domain stays pending_dns with SSL
 *  not_issued, and the UI says so instead of claiming a working domain. */

export interface TrackingDomain {
  id: string
  hostname: string
  status: 'pending_dns' | 'verifying' | 'active' | 'failed'
  sslStatus: 'not_issued' | 'pending' | 'active' | 'failed'
  verificationToken: string
  createdAt: string
  verifiedAt?: string
}

function mapDomain(r: Row): TrackingDomain {
  return {
    id: String(r.id), hostname: String(r.hostname ?? ''),
    status: (r.status as TrackingDomain['status']) ?? 'pending_dns',
    sslStatus: (r.ssl_status as TrackingDomain['sslStatus']) ?? 'not_issued',
    verificationToken: String(r.verification_token ?? ''),
    createdAt: String(r.created_at ?? ''),
    verifiedAt: str(r, 'verified_at'),
  }
}

export async function getMyDomains(): Promise<TrackingDomain[]> {
  if (!isSupabaseConfigured || !supabase) return []
  const { data, error } = await supabase.from('tracking_domains').select('*').order('created_at', { ascending: false })
  if (error || !data) return []
  return (data as Row[]).map(mapDomain)
}

export async function getAllDomains(): Promise<TrackingDomain[]> {
  return getMyDomains()
}

export async function addDomain(hostname: string): Promise<{ error?: string }> {
  if (!isSupabaseConfigured || !supabase) return { error: 'Domains are not available right now.' }
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'You are not signed in.' }
  const clean = hostname.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '')
  if (!/^[a-z0-9]([a-z0-9.-]*[a-z0-9])?\.[a-z]{2,}$/.test(clean)) return { error: 'Enter a domain like track.example.com.' }
  const { error } = await supabase.from('tracking_domains').insert({
    affiliate_id: user.id, hostname: clean, status: 'pending_dns', ssl_status: 'not_issued',
  })
  if (error) return { error: error.message.includes('duplicate') || error.message.includes('unique') ? 'That domain is already registered.' : error.message }
  return {}
}

export async function deleteDomain(id: string): Promise<{ error?: string }> {
  if (!isSupabaseConfigured || !supabase) return { error: 'Domains are not available right now.' }
  const { error } = await supabase.from('tracking_domains').delete().eq('id', id)
  return error ? { error: error.message } : {}
}

export async function setDomainStatus(id: string, status: TrackingDomain['status'], sslStatus?: TrackingDomain['sslStatus']): Promise<{ error?: string }> {
  if (!isSupabaseConfigured || !supabase) return { error: 'Domains are not available right now.' }
  const { error } = await supabase.rpc('set_tracking_domain_status', { p_domain_id: id, p_status: status, p_ssl_status: sslStatus ?? null })
  return error ? { error: error.message } : {}
}

/** 4.6 — KYC document requests (minimal) + financial-info permission. */

export interface KycDocumentRequest {
  id: string
  profileId: string
  documentType: string
  note: string
  status: 'requested' | 'submitted' | 'approved' | 'declined'
  createdAt: string
  resolvedAt?: string
}

function mapDocRequest(r: Row): KycDocumentRequest {
  return {
    id: String(r.id), profileId: String(r.profile_id ?? ''),
    documentType: String(r.document_type ?? ''), note: String(r.note ?? ''),
    status: (r.status as KycDocumentRequest['status']) ?? 'requested',
    createdAt: String(r.created_at ?? ''),
    resolvedAt: str(r, 'resolved_at'),
  }
}

export async function getMyDocumentRequests(): Promise<KycDocumentRequest[]> {
  if (!isSupabaseConfigured || !supabase) return []
  const { data, error } = await supabase.from('kyc_document_requests').select('*').order('created_at', { ascending: false })
  if (error || !data) return []
  return (data as Row[]).map(mapDocRequest)
}

export async function getAllDocumentRequests(): Promise<KycDocumentRequest[]> {
  return getMyDocumentRequests()
}

export async function requestDocument(profileId: string, documentType: string, note: string): Promise<{ error?: string }> {
  if (!isSupabaseConfigured || !supabase) return { error: 'Document requests are not available right now.' }
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'Sign in first.' }
  const { error } = await supabase.from('kyc_document_requests').insert({
    profile_id: profileId, requested_by: user.id,
    document_type: documentType.trim(), note: note.trim(), status: 'requested',
  })
  return error ? { error: error.message } : {}
}

export async function setDocumentRequestStatus(id: string, status: KycDocumentRequest['status']): Promise<{ error?: string }> {
  if (!isSupabaseConfigured || !supabase) return { error: 'Document requests are not available right now.' }
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { error: 'Sign in first.' }
  const { error } = await supabase.from('kyc_document_requests').update({
    status, resolved_at: new Date().toISOString(), resolved_by: user.id,
  }).eq('id', id)
  return error ? { error: error.message } : {}
}

export async function getCanViewFinancialInfo(): Promise<boolean> {
  if (!isSupabaseConfigured || !supabase) return false
  const { data, error } = await supabase.rpc('can_view_financial_info')
  if (error) return false
  return data === true
}

export async function setStaffFinancialPermission(profileId: string, allowed: boolean): Promise<{ error?: string }> {
  if (!isSupabaseConfigured || !supabase) return { error: 'Staff permissions are not available right now.' }
  const { error } = await supabase.rpc('set_staff_financial_permission', { p_profile_id: profileId, p_allowed: allowed })
  return error ? { error: error.message } : {}
}

/** Admin-only: the staff_permissions rows (who on the team may see
 *  financial information). super_admin needs no row — access is
 *  unconditional — so only network_manager rows ever appear here. */
export async function getStaffPermissions(): Promise<Map<string, boolean>> {
  if (!isSupabaseConfigured || !supabase) return new Map()
  const { data, error } = await supabase.from('staff_permissions').select('profile_id, can_view_financial_info')
  if (error || !data) return new Map()
  return new Map((data as Row[]).map((r) => [String(r.profile_id), r.can_view_financial_info === true]))
}
