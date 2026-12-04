/**
 * @affilayer/tracking-worker — Cloudflare Worker port of services/tracking.
 *
 * Same routes and behavior as the Fastify service:
 *   GET  /health
 *   GET  /c/:affiliateCode/:offerId   -> 302 to landing URL (records a click)
 *   GET  /s/:smartlinkCode           -> 302 to the deterministic SmartLink pick
 *   POST /conversion                  -> HMAC-signed, idempotent, deduped (201 / 200 duplicate)
 *   GET  /px                           -> pixel fallback: 1x1 GIF, resolves the click from
 *                                          the aff_click cookie when no click ID survives
 *                                          the hop (Instagram/TikTok in-app browsers);
 *                                          with payout + idempotency_key + sig it records
 *                                          the conversion like POST /conversion (Phase 3.4)
 *   GET  /api/postbacks/cpalead       -> CPAlead S2S postback receiver (CPALEAD_POSTBACK_SECRET gated)
 *   GET  /api/postbacks/lospollos     -> LosPollos S2S postback receiver (secret gated)
 *   GET  /api/postbacks/mobidea       -> Mobidea S2S postback receiver (secret gated; DORMANT —
 *                                          no Mobidea offer is active, no postback URL is
 *                                          registered, no live-traffic E2E until activation)
 *   POST /api/postbacks/test          -> signed-in affiliate: fire one saved alert config
 *                                          with test values, report delivered/failed (Phase 3.2)
 *   POST /api/postbacks/fire          -> admin: fire the saved alert configs for one
 *                                          (already approved) conversion — used after a
 *                                          held conversion is approved (Phase 3.1)
 *   GET  /api/v1/offers               -> public API: active offers, key auth (Phase 3.5)
 *   GET  /api/v1/stats                -> public API: own clicks/results/revenue, key auth (Phase 3.5)
 *   GET  /api/stats                   -> operator-only aggregation (Bearer OPERATOR_TOKEN)
 *   GET  /api/clicks/:clickId         -> operator-only click + its conversion
 *   POST /api/payments/deposits       -> advertiser deposit (NOWPayments invoice, JWT)
 *   POST /api/ipn/nowpayments         -> NOWPayments IPN (public; verified by API re-fetch)
 *   POST /api/payouts/execute         -> admin: create NOWPayments payout for an approved request
 *   POST /api/payouts/:batchId/verify -> admin: verify a payout with a 2FA code
 *   GET  /api/payouts/:batchId/status -> admin: re-fetch payout status, sync + settle
 *   GET  /api/payments/balance        -> admin: NOWPayments custody balances
 *   POST /api/payments/validate-address -> signed-in user: validate a payout wallet address
 *   POST /api/team/invite              -> approved affiliate: create a team invite + Resend email
 *                                          (design ~/workspace/work/affilayer-team-subpanel-design-2026-11-26.md §2a)
 *
 * Money (migration 010, NOWPayments all-rounder): deposits are priced in
 * USD and credited only when NOWPayments reports the payment `finished`
 * (re-fetched via API — the IPN body is never trusted, because the
 * account IPN secret is shared with InboxNumber). Payouts run only for
 * admin-approved payout requests (H-5 gate) and settle the ledger only
 * when the batch reports FINISHED. See
 * ~/workspace/work/affilayer-nowpayments-brief.md.
 *
 * Env (audit 29 Nov 2026 — see src/postback-auth.ts and
 * docs/POSTBACK-SECRETS.md):
 *   ADVERTISER_POSTBACK_SECRETS (wrangler secret, JSON) — per-advertiser /
 *     per-offer HMAC keys for POST /conversion and GET /px. A key only
 *     verifies conversions for offers it owns.
 *   CPALEAD_ / LOSPOLLOS_ / MOBIDEA_POSTBACK_SECRET — one dedicated
 *     secret per network receiver; required (no IP-only path).
 *   POSTBACK_SECRET — LEGACY shared key, accepted only while
 *     ALLOW_LEGACY_POSTBACK_SECRET='true' (default off; time-boxed
 *     migration aid, every use logged).
 *   OPERATOR_TOKEN — Bearer token for /api/stats and /api/clicks (R22).
 * Fixed-rate offers (CPA/CPL/CPC) record the offer's own payout; the
 * reported value is only kept in metadata. CPS records the reported
 * sale amount (signed with the offer owner's key).
 * SUPABASE_URL + SUPABASE_ANON_KEY (wrangler [vars], both public values)
 * enable the durable store; without them the Worker runs fully in-memory
 * (demo mode).
 * NOWPayments (wrangler secrets; unset NOWPAYMENTS_ENV disables payments):
 *   NOWPAYMENTS_API_KEY, NOWPAYMENTS_EMAIL, NOWPAYMENTS_PASSWORD
 *   (dashboard login, mints the 5-minute payout JWT),
 *   NOWPAYMENTS_TOTP_SECRET (optional app-based 2FA seed for auto-verify),
 *   NP_WORKER_PROOF (shared with the DB worker_secrets.np_ipn_proof),
 *   NOWPAYMENTS_ENV ('production' | 'sandbox').
 */
import {
  computeCommission,
  demoAffiliateStatus,
  deviceFromUserAgent,
  generateClickId,
  isAffiliateNotApprovedError,
  isCapReachedError,
  isDemoSmartlinkCode,
  isOfferEligible,
  isUnknownAffiliateCodeError,
  scoreConversionFraud,
  smartlinkRank,
  type Click,
  type CommissionLedgerEntry,
  type Conversion,
  type FraudScore,
  type Offer,
} from '@affilayer/shared';
// Re-exported for the smoke test (test/smoke.mjs imports the matchers
// from the Worker's dist entry point).
export {
  isAffiliateNotApprovedError,
  isCapReachedError,
  isUnknownAffiliateCodeError,
} from '@affilayer/shared';
import { InMemoryStore } from './store.js';
import { SupabaseStore, isRealOfferId } from './supabase-store.js';
import type { Store } from './store.js';
import { computeSignature, deliverPostbacks, verifySignature } from './postbacks.js';
import {
  conversionKeysForOffer,
  legacySecretAllowed,
  matchSecret,
  presentedProviderSecret,
  providerSecrets,
  resolveConversionAmount,
  type KeySource,
  type Provider,
} from './postback-auth.js';
export {
  advertiserSecrets,
  conversionKeysForOffer,
  providerSecrets,
  resolveConversionAmount,
} from './postback-auth.js';
import {
  ALLOWED_PAYOUT_CURRENCIES,
  DEFAULT_PAYOUT_CURRENCY,
  MAX_DEPOSIT_USD,
  MIN_DEPOSIT_USD,
  NP_IPN_CALLBACK_URL,
  NP_TERMINAL_PAYMENT_STATUSES,
  NowPaymentsClient,
  NpError,
  parseIpn,
} from './nowpayments.js';
import {
  isAdminUser,
  supabaseRpc,
  supabaseSelect,
  verifyUserJwt,
  type SupabaseClient,
  type SupabaseUser,
} from './supabase-auth.js';
import { hasActiveNpPayout, tryAcquirePayoutExecution } from './payout-guard.js';

export interface Env {
  /** LEGACY shared HMAC key. Accepted ONLY while
   *  ALLOW_LEGACY_POSTBACK_SECRET === 'true' (default off) — see
   *  src/postback-auth.ts. Never a fallback for provider receivers or
   *  operator endpoints otherwise. */
  POSTBACK_SECRET?: string;
  /** 'true' = temporarily accept POSTBACK_SECRET as a migration aid
   *  (every acceptance is logged). Anything else / unset = off. */
  ALLOW_LEGACY_POSTBACK_SECRET?: string;
  /** JSON object (wrangler secret): { "<advertiser profile uuid>": "<key>",
   *  "offer:<offer uuid>": "<key>" } — per-advertiser / per-offer HMAC
   *  keys for POST /conversion and GET /px. A key verifies only
   *  conversions for offers it owns. */
  ADVERTISER_POSTBACK_SECRETS?: string;
  /** Dedicated secret for the CPAlead receiver (?secret= or the
   *  x-affilayer-postback-secret header). REQUIRED: the relay source
   *  IP alone no longer authenticates (audit 29 Nov, H2). Unset = the
   *  receiver answers 403 (unless the legacy flag is on). */
  CPALEAD_POSTBACK_SECRET?: string;
  /** Dedicated secret for the LosPollos receiver. LosPollos publishes
   *  no relay IP, so the secret in the registered postback URL is the
   *  caller check. Unset = 403 (no POSTBACK_SECRET fallback unless the
   *  legacy flag is on). */
  LOSPOLLOS_POSTBACK_SECRET?: string;
  /** Dedicated secret for the Mobidea receiver's ?secret= path — same
   *  pattern as LOSPOLLOS_POSTBACK_SECRET. Unset = 403. DORMANT: no Mobidea offer is active and no Global
   *  Postback URL is registered until activation (design
   *  ~/workspace/work/affilayer-balance-mirror-design-2026-11-27.md
   *  §3.4); set the dedicated secret when the URL is registered. */
  MOBIDEA_POSTBACK_SECRET?: string;
  /** Bearer token for /api/stats and /api/clicks (R22). Falls back to
   *  POSTBACK_SECRET only while the legacy flag is on — see isOperator(). */
  OPERATOR_TOKEN?: string;
  SUPABASE_URL?: string;
  SUPABASE_ANON_KEY?: string;
  NOWPAYMENTS_API_KEY?: string;
  NOWPAYMENTS_EMAIL?: string;
  NOWPAYMENTS_PASSWORD?: string;
  NOWPAYMENTS_TOTP_SECRET?: string;
  NOWPAYMENTS_ENV?: string;
  NP_WORKER_PROOF?: string;
  /** Sending-only Resend API key for the team-invite email
   *  (POST /api/team/invite). Provisioning: create a sending-only key
   *  named `worker-team-invites` in the Resend account and set it as
   *  this Worker secret. Unset = the route still works and returns the
   *  invite URL, but no email is sent (see handleTeamInvite). Never
   *  reuse the Supabase SMTP key here. */
  RESEND_TEAM_INVITE_KEY?: string;
}

// One store per isolate. Memoized: env does not change across requests
// in a deployment. Supabase-backed when the vars are set, in-memory
// (demo mode) otherwise.
let cachedStore: Store | null = null;
function getStore(env: Env): Store {
  if (cachedStore) return cachedStore;
  if (env.SUPABASE_URL && env.SUPABASE_ANON_KEY) {
    cachedStore = new SupabaseStore({ url: env.SUPABASE_URL, anonKey: env.SUPABASE_ANON_KEY, workerProofSecret: env.NP_WORKER_PROOF });
  } else {
    cachedStore = new InMemoryStore();
  }
  return cachedStore;
}

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

/**
 * Security headers (H-07/P0-5, Worker half). The Worker serves only
 * JSON + 302 redirects — never HTML documents — so the policy is
 * strict: no document source at all, no framing. Applied in one place
 * (the fetch wrapper) so every route gets them, including /health and
 * error responses. A new Response is built so the original status,
 * Location header (302s) and body survive untouched.
 */
const SECURITY_HEADERS: Record<string, string> = {
  'strict-transport-security': 'max-age=31536000; includeSubDomains',
  'x-content-type-options': 'nosniff',
  'x-frame-options': 'DENY',
  'content-security-policy': "default-src 'none'; frame-ancestors 'none'; base-uri 'none'",
  // Audit v4 (W4-01 / v3 M-03): the two headers Pages already sends
  // but the Worker never did.
  'referrer-policy': 'strict-origin-when-cross-origin',
  'permissions-policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
};

function withSecurityHeaders(res: Response): Response {
  const headers = new Headers(res.headers);
  for (const [k, v] of Object.entries(SECURITY_HEADERS)) headers.set(k, v);
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers });
}

/**
 * CORS for the browser app (affilayer.com -> go.affilayer.com).
 * The dashboard calls the /api/* money routes with a Supabase JWT from
 * the browser; without these headers the browser blocks every call
 * before it is sent (found 15 Nov 2026: deposits and payouts from the
 * website never worked — the audits tested the Worker server-side,
 * where CORS does not apply). Origins are pinned to the production
 * site: no wildcard, no credentials mode.
 */
const CORS_ORIGINS = new Set(['https://affilayer.com', 'https://www.affilayer.com']);

function corsOrigin(request: Request): string | null {
  const origin = request.headers.get('origin');
  return origin && CORS_ORIGINS.has(origin) ? origin : null;
}

function withCors(res: Response, origin: string): Response {
  const headers = new Headers(res.headers);
  headers.set('access-control-allow-origin', origin);
  headers.append('vary', 'Origin');
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers });
}

function corsPreflight(origin: string): Response {
  return new Response(null, {
    status: 204,
    headers: {
      'access-control-allow-origin': origin,
      'access-control-allow-methods': 'GET, POST, OPTIONS',
      'access-control-allow-headers': 'authorization, content-type',
      'access-control-max-age': '86400',
      vary: 'Origin',
    },
  });
}

function appendQuery(url: string, key: string, value: string): string {
  const sep = url.includes('?') ? '&' : '?';
  return `${url}${sep}${encodeURIComponent(key)}=${encodeURIComponent(value)}`;
}

/**
 * CPAlead tracking links carry a signed `_src_sig` parameter on
 * rotating mirror domains (qckclk.com, cdnnd.com, lnksforyou.com, …),
 * so the signature param — not the hostname — is the stable marker of
 * a CPAlead link. CPAlead's docs require the API-returned link to be
 * used exactly as given; sub-ID parameters are the one sanctioned
 * addition (appended, never rebuilt).
 */
function isCpaleadLandingUrl(url: string): boolean {
  return /[?&]_src_sig=/.test(url);
}

/**
 * CJ (Commission Junction) click links for AffiLayer's own website
 * property carry the stable path marker /click-101928483-<link id> on
 * rotating CJ domains (anrdoezrs.net, jdoqocy.com, tkqlhce.com,
 * kqzyfj.com, …), so the path — not the hostname — is the stable
 * marker of one of our CJ links. CJ accepts a sid parameter on click
 * links (verified in CJ's Get Code panel, 14 Nov 2026); sub-affiliate
 * sales are credited by sid and reconciled from CJ commission
 * reports — CJ has no S2S postback.
 */
function isCjLandingUrl(url: string): boolean {
  return /\/click-101928483-\d+/.test(url);
}

/** LosPollos smartlink landings. The account's Dating smartlink lives
 *  on kissableheart.org; LosPollos assigns one smartlink domain per
 *  account, so a new smartlink domain gets added here when issued. */
function isLospollosLandingUrl(url: string): boolean {
  return /kissableheart\.org/.test(url);
}

/** Mobidea landings. The tracking domains rotate
 *  (frictionstrange.wiki, bingogreen.help, …), so the stable markers
 *  are our publisher id and the click-id placeholder in the link we
 *  store: `...&pub_id=299169&pub_click_id=ADD_CLICK_ID_HERE&site=PASS_SITE_HERE`.
 *  The click handler substitutes the placeholders (see redirectLocation)
 *  and the postback receiver resolves pub_click_id back to the click. */
function isMobideaLandingUrl(url: string): boolean {
  return /[?&]pub_click_id=/.test(url) && /[?&]pub_id=299169/.test(url);
}

/**
 * Redirect target for a recorded click: the offer landing URL plus the
 * AffiLayer click id. CPAlead offers additionally receive the click id
 * and affiliate code as CPAlead sub-IDs (subid / subid2) so CPAlead's
 * S2S postback can return {subid} = this click (see
 * handleCpaleadPostback). CJ offers additionally receive the click id
 * as CJ's sid so CJ's commission reports can be reconciled back to
 * this click. LosPollos smartlinks additionally receive t = affiliate
 * code (source id), cid = click id and subid1 = affiliate code, per
 * Anna's 3 Dec 2026 instruction (&t={SOURCEID}&cid={CLICKID}); the
 * cabinet postback s1={subid1} therefore returns the affiliate code
 * and cid={cid} returns the click id (see handleLospollosPostback).
 * s1 = click id is kept for backward compatibility. Mobidea offers additionally receive the
 * click id as pub_click_id and the affiliate code as site, replacing
 * the placeholders in the stored link (see handleMobideaPostback).
 * All other offers get click_id only, exactly as before.
 */
function redirectLocation(offer: Offer, clickId: string, affiliateCode: string): string {
  let target = appendQuery(offer.landingUrl, 'click_id', clickId);
  if (isCpaleadLandingUrl(offer.landingUrl)) {
    target = appendQuery(target, 'subid', clickId);
    target = appendQuery(target, 'subid2', affiliateCode);
  }
  if (isCjLandingUrl(offer.landingUrl)) {
    target = appendQuery(target, 'sid', clickId);
  }
  if (isLospollosLandingUrl(offer.landingUrl)) {
    target = appendQuery(target, 't', affiliateCode);
    target = appendQuery(target, 'cid', clickId);
    // Anna 4 Dec 2026: macro values must be passed beforehand using
    // s1..s4 params — s1={subid1} returns affiliate code, s2={subid2}
    // returns click id. {cid} alone returns LosPollos internal id,
    // which caused unknown-click 404 on her test conversion.
    target = appendQuery(target, 's1', affiliateCode);
    target = appendQuery(target, 's2', clickId);
  }
  if (isMobideaLandingUrl(offer.landingUrl)) {
    target = target.replace('pub_click_id=ADD_CLICK_ID_HERE', `pub_click_id=${encodeURIComponent(clickId)}`);
    target = target.replace('site=PASS_SITE_HERE', `site=${encodeURIComponent(affiliateCode)}`);
  }
  return target;
}

/** Constant-time string comparison (same pattern as postbacks.ts). */
function timingSafeEqualStr(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/** CPAlead's S2S postback relay. Informational only since the 29 Nov
 *  audit (H2): the source IP is logged for reconciliation but never
 *  authenticates a postback on its own — any CPAlead publisher can make
 *  the relay call our URL. */
const CPALEAD_POSTBACK_IP = '34.69.179.33';

function clientIp(request: Request): string | undefined {
  // Audit v4 (W4-08): cf-connecting-ip only. The x-forwarded-for
  // fallback was spoofable on any path where the Cloudflare header is
  // absent, and both the CPAlead relay-IP gate and the rate limiters
  // key off this helper. No header = undefined = limiter treats the
  // caller as unmetered (same as before for missing IPs) and the
  // CPAlead IP check simply fails over to the secret check.
  return request.headers.get('cf-connecting-ip') ?? undefined;
}

/** Currencies the network settles in (ISO-4217). Anything else is rejected. */
const ALLOWED_CURRENCIES = new Set([
  'USD', 'EUR', 'GBP', 'CAD', 'AUD', 'JPY', 'CHF', 'NZD', 'SGD', 'HKD',
  'INR', 'BRL', 'MXN', 'ZAR', 'PLN', 'SEK', 'NOK', 'DKK', 'CZK', 'HUF',
  'ILS', 'KRW', 'TWD', 'THB', 'MYR', 'IDR', 'PHP', 'VND', 'TRY', 'AED', 'SAR',
]);

/** Per-conversion payout ceiling — blocks absurd values (e.g. 1e12). */
const MAX_PAYOUT = 10000;

/** Bare SmartLink clicks carry no affiliate (affiliate_code 'smartlink',
 *  affiliate_id NULL), so their conversions cannot resolve an affiliate.
 *  They attribute to the network's own house affiliate instead — its
 *  commissions are never paid out (migration 016 rejects house payout
 *  requests at the DB, and handleExecutePayout refuses them too). */
const SMARTLINK_AFFILIATE_CODE = 'smartlink';
const HOUSE_AFFILIATE_CODE = 'AFF-HOUSE';

/** Best-effort per-IP click rate limit (per isolate): 60 clicks / 60s.
 *  Not a security boundary — it only slows automated click floods. */
const clickRate = new Map<string, number[]>();
function clickRateLimited(ip: string | undefined): boolean {
  if (!ip) return false;
  const now = Date.now();
  const hits = (clickRate.get(ip) ?? []).filter((t) => t > now - 60_000);
  if (hits.length >= 60) return true;
  hits.push(now);
  clickRate.set(ip, hits);
  if (clickRate.size > 5000) {
    for (const [k, v] of clickRate) {
      if (v.length === 0 || v[v.length - 1] < now - 60_000) clickRate.delete(k);
    }
  }
  return false;
}

/** Operator endpoints (/api/stats, /api/clicks) are not public: they
 *  expose revenue and raw click data (IP, user agent). Auth is Bearer
 *  OPERATOR_TOKEN (R22). POSTBACK_SECRET opens them only while the
 *  legacy flag ALLOW_LEGACY_POSTBACK_SECRET='true' is on and
 *  OPERATOR_TOKEN is unset — a leak of an advertiser HMAC secret must
 *  not expose all stats. Bearer auth, never a query param. */
function isOperator(request: Request, env: Env): boolean {
  const token = env.OPERATOR_TOKEN ?? (legacySecretAllowed(env) ? env.POSTBACK_SECRET : undefined);
  if (!token) return false;
  // Audit v4 (W4-09): constant-time compare — the operator token is
  // the highest-value credential of the three auth paths and was the
  // only one compared with plain string equality.
  return timingSafeEqualStr(request.headers.get('authorization') ?? '', `Bearer ${token}`);
}

function geoFrom(request: Request): string | undefined {
  // Country comes from Cloudflare's header only. A ?geo= query param must
  // never override it — the visitor could spoof their country.
  return request.headers.get('cf-ipcountry') ?? undefined;
}

function deviceFrom(request: Request): string | undefined {
  // Device comes from the User-Agent only — never the spoofable
  // ?device= query param (H-08).
  return deviceFromUserAgent(request.headers.get('user-agent') ?? undefined);
}

function recordClickFields(
  request: Request,
  url: URL,
  affiliateCode: string,
  offerId: string,
  extra: Partial<Click> = {},
): Click {
  return {
    id: crypto.randomUUID(),
    clickId: generateClickId(),
    affiliateCode,
    offerId,
    sub1: url.searchParams.get('sub1') ?? undefined,
    sub2: url.searchParams.get('sub2') ?? undefined,
    sub3: url.searchParams.get('sub3') ?? undefined,
    sub4: url.searchParams.get('sub4') ?? undefined,
    sub5: url.searchParams.get('sub5') ?? undefined,
    source: url.searchParams.get('source') ?? undefined,
    referrer: request.headers.get('referer') ?? request.headers.get('referrer') ?? undefined,
    ip: clientIp(request),
    userAgent: request.headers.get('user-agent') ?? undefined,
    country: geoFrom(request),
    device: deviceFrom(request),
    createdAt: new Date().toISOString(),
    ...extra,
  };
}

/**
 * Best-effort click write for the redirect handlers — with two
 * exceptions: a click the DB *rejects* (022) is not a transient failure
 * and must not redirect. A pending/unapproved affiliate gets a clear
 * 403 (H-03), an unknown affiliate code a 404 (M-13), a capped offer
 * a 409; anything else (DB blip, proof misconfig) keeps the old
 * behaviour — log it and redirect anyway so a durable-write outage
 * never breaks the redirect.
 *
 * M-13: the 022 RPC raises "unknown affiliate_code" BEFORE inserting,
 * so no click row exists — the validation IS the recorder's own
 * lookup (same source of truth, no extra round-trip, no check-then-
 * act race). The 'smartlink' sentinel is exempt by the RPC itself,
 * and the RPC checks unknown-code before approval status, so a
 * pending code reaches the 403 below, never the 404.
 */
async function recordClickOrReject(
  store: Store,
  click: Click,
): Promise<Response | null> {
  // M-08: the in-memory demo path bypassed the 022 approval gate — a
  // pending affiliate's demo-offer click 302'd. Demo offers are non-UUID
  // ids; a known demo affiliate whose status is not approved is rejected
  // here, exactly like the DB gate rejects for real offers. Unknown codes
  // (including the 'smartlink' sentinel) are not demo affiliates and pass
  // — the DB gate still covers real offers. Placed here so it covers both
  // the /c/ handler and the SmartLink handler.
  if (!isRealOfferId(click.offerId)) {
    const status = demoAffiliateStatus(click.affiliateCode);
    if (status !== undefined && status !== 'approved') {
      return json({ error: 'affiliate not approved' }, 403);
    }
  }
  try {
    await store.recordClick(click);
    return null;
  } catch (err) {
    // M-13: unknown affiliate code — the click was never recorded, so
    // redirecting would send converting traffic that can never pay.
    // Same 404 shape as the offer-not-found check in the /c/ handler.
    if (isUnknownAffiliateCodeError(err)) {
      return json({ error: 'affiliate not found' }, 404);
    }
    if (isAffiliateNotApprovedError(err)) {
      return json({ error: 'affiliate not approved' }, 403);
    }
    if (isCapReachedError(err)) {
      return json({ error: 'offer cap reached' }, 409);
    }
    console.error('recordClick failed (redirecting anyway):', err);
    return null;
  }
}

interface ConversionBody {
  click_id?: unknown;
  offer_id?: unknown;
  payout?: unknown;
  currency?: unknown;
  status?: unknown;
  idempotency_key?: unknown;
  sub1?: unknown;
}

/**
 * M-14: ensure a conversion has its ledger row. Idempotent — the
 * ledger has a unique index on conversion_id and recordLedgerEntry
 * returns the existing row on a conflict, so a concurrent backfill is
 * a no-op; an already-exists style error is likewise treated as
 * success, never a 500. Returns true when a row exists afterwards.
 *
 * M-08 fold-in: the backfill is status-guarded — only pending or
 * approved conversions earn a ledger row (migration 001 status machine:
 * pending / approved / rejected / reversed; 003 approves/rejects only
 * from pending). Replaying a reversed/rejected conversion's idempotency
 * key must never mint a `pending` row for a dead conversion, so those
 * return false with no write.
 */
export async function ensureLedgerEntry(
  store: Store,
  conversion: Conversion,
  offer: Offer,
): Promise<boolean> {
  if (conversion.status !== 'pending' && conversion.status !== 'approved') return false;
  const existing = await store.listLedgerEntries();
  if (existing.some((e) => e.conversionId === conversion.id)) return true;
  const commission = computeCommission(conversion.payout, offer.payoutModel ?? 'CPA', offer.rateBps);
  try {
    await store.recordLedgerEntry({
      id: crypto.randomUUID(),
      conversionId: conversion.id,
      affiliateCode: conversion.affiliateCode ?? '',
      offerId: conversion.offerId,
      amount: commission,
      currency: conversion.currency,
      status: 'pending',
      createdAt: new Date().toISOString(),
    });
    return true;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err ?? '');
    if (/duplicate|already exists|unique/i.test(msg)) return true;
    throw err;
  }
}

/**
 * Phase 3.1 + 3.2 — one conversion-recording core shared by
 * POST /conversion and GET /px (pixel fallback). Scores the
 * conversion with the shared scorer, records it (the DB only
 * honours held=true at score >= 50), writes the ledger row, and
 * fires the affiliate's saved alert configs — EXCEPT when held:
 * a held conversion fires nothing, so a suspected-fraud result
 * cannot leak to the affiliate through their own alert URL while
 * it is hidden from them. The admin fires the alerts after an
 * approval via POST /api/postbacks/fire.
 *
 * Configs fire per their events list: 'conversion' (the default)
 * fires for every result; 'approved' / 'pending' fire only for
 * results in that state (Phase 3.2 per-status alerts).
 */
export interface RecordConversionResult {
  recordedConversion: Conversion;
  ledgerEntry: CommissionLedgerEntry;
  commission: number;
  fraud: FraudScore;
  postbacks: Awaited<ReturnType<typeof deliverPostbacks>>;
}

export function configFiresForStatus(config: { events?: string[] }, status: string): boolean {
  const events = config.events ?? ['conversion'];
  return events.includes('conversion') || events.includes(status);
}

async function recordConversionCore(
  store: Store,
  args: {
    click: Click;
    offer: Offer;
    payout: number;
    currency: string;
    idempotencyKey: string;
    sub1?: string;
    metadata?: Record<string, unknown>;
    /** Optional one-line ledger provenance (e.g. Mobidea FX summary). */
    ledgerNote?: string;
    /** Always send this conversion to the admin hold queue, with this reason.
     *  KNOWN GAP (audit 4 Dec 2026): the DB (migration 037) only
     *  honours held=true at fraud score >= 50, so a forced hold with
     *  a clean score is dropped DB-side — the row stays visible and
     *  normally approvable even though postbacks are suppressed here.
     *  Fix is a DB migration (p_force_hold), proposal in
     *  ~/workspace/work/affilayer-p1p2-migration-proposals-2026-12-04.md.
     *  Do NOT send p_force_hold from the Worker before that migration
     *  lands: PostgREST rejects unknown RPC arguments. */
    forceHoldReason?: string;
  },
): Promise<RecordConversionResult> {
  const { click, offer, payout, currency, idempotencyKey, sub1 } = args;
  const clickId = click.clickId;
  const offerId = offer.id;
  // Bare SmartLink clicks carry no affiliate — attribute their
  // conversions to the house affiliate (never paid out).
  const affiliateCode =
    click.affiliateCode === SMARTLINK_AFFILIATE_CODE || !click.affiliateCode
      ? HOUSE_AFFILIATE_CODE
      : click.affiliateCode;

  // Phase 3.1: score BEFORE recording. Velocity needs the recent
  // history; the lists are best-effort — a list failure must never
  // block the conversion, so it scores clean (0) instead.
  let fraud: FraudScore = { score: 0, held: false, reasons: [] };
  try {
    const [recentClicks, allConversions] = await Promise.all([
      store.listClicks(),
      store.listConversions(),
    ]);
    fraud = scoreConversionFraud({
      click: {
        ip: click.ip,
        userAgent: click.userAgent,
        country: click.country,
        device: click.device,
        createdAt: click.createdAt,
      },
      offer: { countries: offer.countries, devices: offer.devices },
      conversionAt: new Date(),
      recentClicks: recentClicks.map((c) => ({
        clickId: c.clickId,
        id: c.id,
        ip: c.ip,
        userAgent: c.userAgent,
        createdAt: c.createdAt,
      })),
      recentConversionsByAffiliate: allConversions
        .filter((c) => c.affiliateCode === affiliateCode)
        .map((c) => ({ createdAt: c.createdAt })),
    });
  } catch (err) {
    console.error('fraud scoring failed, recording unscored:', err);
  }
  if (args.forceHoldReason) {
    fraud = { ...fraud, held: true, reasons: [...fraud.reasons, { code: args.forceHoldReason, detail: 'held for review: click is not on this network\'s offer (legacy migration window)', points: 0 }] };
  }

  const conversion: Conversion = {
    id: crypto.randomUUID(),
    clickId,
    offerId,
    affiliateCode,
    payout,
    currency,
    status: 'pending',
    idempotencyKey,
    sub1,
    metadata: args.metadata,
    fraudScore: fraud.score,
    fraudReasons: fraud.reasons,
    held: fraud.held,
    createdAt: new Date().toISOString(),
  };
  const recordedConversion = await store.recordConversion(conversion);

  const commission = computeCommission(payout, offer?.payoutModel ?? 'CPA', offer?.rateBps);
  const ledgerEntry = await store.recordLedgerEntry({
    id: crypto.randomUUID(),
    conversionId: recordedConversion.id,
    affiliateCode: conversion.affiliateCode ?? '',
    offerId,
    amount: commission,
    currency,
    status: 'pending',
    ...(args.ledgerNote ? { note: args.ledgerNote } : {}),
    createdAt: new Date().toISOString(),
  });

  // Held conversions fire no alerts (see the header comment).
  let postbacks: Awaited<ReturnType<typeof deliverPostbacks>> = [];
  if (!fraud.held) {
    postbacks = await fireConversionPostbacks(store, recordedConversion, click, sub1);
  }

  return { recordedConversion, ledgerEntry, commission, fraud, postbacks };
}

/** Fire the saved alert configs for one conversion (status-filtered). */
async function fireConversionPostbacks(
  store: Store,
  conversion: Conversion,
  click?: Click,
  sub1?: string,
): Promise<Awaited<ReturnType<typeof deliverPostbacks>>> {
  const configs = (await store.getPostbackConfigs(conversion.offerId, conversion.affiliateCode)).filter(
    (c) => configFiresForStatus(c, conversion.status),
  );
  const vars: Record<string, string> = {
    click_id: conversion.clickId,
    // Audit v4 (W4-03 / v3 L-13): use the recorded conversion's DB id
    // everywhere. The create path used to return the local public id
    // in the 201 body while the replay path returned the DB PK in the
    // same field; the response, the ledger entry and the postback
    // macro now all carry recordedConversion.id, matching replay and
    // the CPAlead handler.
    conversion_id: conversion.id,
    payout: String(conversion.payout),
    currency: conversion.currency,
    status: conversion.status,
    sub1: sub1 ?? click?.sub1 ?? '',
  };
  // Dispatch configured postbacks (recorded as postback_events; failures
  // never fail the conversion itself).
  return deliverPostbacks(store, configs, vars);
}

/** Verify an advertiser HMAC signature against every key allowed for
 *  this offer. Returns which key matched, or null. */
async function verifyOfferSignature(
  env: Env,
  offer: Offer,
  message: string,
  signature: string | undefined,
): Promise<KeySource | null> {
  if (!signature) return null;
  let hit: KeySource | null = null;
  for (const key of conversionKeysForOffer(env, offer)) {
    // Every candidate is checked (no early exit) so timing does not
    // reveal which key slot exists for the offer.
    if ((await verifySignature(key.secret, message, signature)) && hit === null) hit = key.source;
  }
  if (hit === 'legacy') {
    console.warn('conversion accepted with the LEGACY shared POSTBACK_SECRET', { offerId: offer.id });
  }
  return hit;
}

async function handleConversion(request: Request, env: Env): Promise<Response> {
  const store = getStore(env);
  // Audit v4 (W4-02 / v3 M-06): this endpoint had no rate-limit call.
  // The HMAC gate still runs before any recording work; the limit
  // only sheds flood traffic before signature verification burns CPU.
  if (moneyRateLimited(clientIp(request))) return json({ error: 'rate limited' }, 429);
  const rawBody = await request.text();
  const signature = request.headers.get('x-affilayer-signature') ?? undefined;

  // Audit 29 Nov (C1): the key that verifies a conversion depends on
  // WHICH offer it is for (per-advertiser / per-offer keys), so the
  // body is parsed first — but nothing from it is trusted or recorded
  // until the signature has been verified with that offer's own key.
  let body: ConversionBody = {};
  try {
    body = JSON.parse(rawBody) as ConversionBody;
  } catch {
    return json({ error: 'bad signature' }, 400);
  }
  const offerIdForAuth = typeof body.offer_id === 'string' ? body.offer_id : '';
  const authOffer = offerIdForAuth ? await store.getOffer(offerIdForAuth) : undefined;
  // Unknown offer and wrong key answer identically, so the endpoint is
  // not an offer-id oracle for unauthenticated callers.
  if (!authOffer || !(await verifyOfferSignature(env, authOffer, rawBody, signature))) {
    return json({ error: 'bad signature' }, 400);
  }

  const clickId = typeof body.click_id === 'string' ? body.click_id : '';
  const offerId = authOffer.id;
  const reportedPayout = typeof body.payout === 'number' ? body.payout : undefined;
  const reportedCurrency = typeof body.currency === 'string' ? body.currency : undefined;
  const idempotencyKey = typeof body.idempotency_key === 'string' ? body.idempotency_key : '';
  const sub1 = typeof body.sub1 === 'string' ? body.sub1 : undefined;

  if (!clickId || !idempotencyKey) {
    return json(
      { error: 'missing or invalid fields: click_id, offer_id, idempotency_key are required (payout for CPS offers)' },
      400,
    );
  }
  if (reportedCurrency !== undefined && !ALLOWED_CURRENCIES.has(reportedCurrency)) {
    return json({ error: 'unsupported currency' }, 400);
  }
  if (reportedPayout !== undefined && (!Number.isFinite(reportedPayout) || reportedPayout < 0)) {
    return json({ error: 'missing or invalid fields: payout must be a non-negative number' }, 400);
  }
  if (reportedPayout !== undefined && reportedPayout > MAX_PAYOUT) {
    return json({ error: 'payout exceeds the per-conversion maximum' }, 400);
  }

  // Dedup: same idempotency_key OR same click_id+offer_id returns the original.
  const existing =
    (await store.findConversionByIdempotencyKey(idempotencyKey)) ??
    (await store.findConversionByClickAndOffer(clickId, offerId));
  if (existing) {
    // A key for offer A must not be able to read back a conversion
    // recorded on offer B through a reused idempotency key.
    if (existing.offerId !== offerId) {
      return json({ error: 'idempotency_key already used for another offer' }, 409);
    }
    // M-14 backfill: a replay must not silently confirm a conversion
    // whose ledger row was never written (e.g. the Worker crashed
    // between recordConversion and recordLedgerEntry). Best-effort —
    // a backfill failure never turns the duplicate 200 into a 500,
    // and the response shape is unchanged.
    try {
      await ensureLedgerEntry(store, existing, authOffer);
    } catch (err) {
      console.error('duplicate-path ledger backfill failed:', err, { conversionId: existing.id });
    }
    return json(
      {
        ok: true,
        duplicate: true,
        conversion: existing,
        held: existing.held === true,
        fraud_score: existing.fraudScore ?? 0,
      },
      200,
    );
  }

  // A conversion must belong to a real click on a real offer — never
  // record conversions for clicks that never happened.
  const click = await store.getClick(clickId);
  if (!click) return json({ error: 'unknown click_id' }, 422);
  if (click.offerId !== offerId) return json({ error: 'click_id does not belong to offer_id' }, 422);
  const offer = authOffer;
  // M-05: a CPS offer without a commission rate must fail visibly here,
  // before the conversion (and its ledger row) is recorded — never a
  // silent $0 commission. Migration 025 blocks such offers at the DB
  // layer too; this is the Worker-side guard for any row that predates
  // it, and computeCommission throws as the last line of defence.
  if (offer.payoutModel === 'CPS' && (offer.rateBps == null || offer.rateBps <= 0 || offer.rateBps > 10000)) {
    return json({ error: 'CPS offer has no commission rate' }, 422);
  }
  // Audit 29 Nov (C1): fixed-rate offers record the offer's own payout
  // from the DB; the body value is ignored (kept in metadata for
  // reconciliation). CPS records the reported sale amount.
  const amount = resolveConversionAmount(offer, { payout: reportedPayout, currency: reportedCurrency }, MAX_PAYOUT);
  if ('error' in amount) return json({ error: amount.error }, 422);
  if (!ALLOWED_CURRENCIES.has(amount.currency)) return json({ error: 'unsupported currency' }, 422);
  // Bare SmartLink clicks carry no affiliate — attribute their
  // conversions to the house affiliate (never paid out). Scoring,
  // recording, ledger and alerts all run in recordConversionCore
  // (shared with the /px pixel fallback).
  let result: RecordConversionResult;
  try {
    result = await recordConversionCore(store, {
      click,
      offer,
      payout: amount.payout,
      currency: amount.currency,
      idempotencyKey,
      sub1,
      metadata: amount.reportedPayout !== undefined ? { reported_payout: amount.reportedPayout } : undefined,
    });
  } catch (err) {
    // H-03 (022): the DB raises before inserting, so no conversion row
    // exists — and the ledger write below is never reached, so no
    // ledger entry is created for a rejected conversion either.
    if (isAffiliateNotApprovedError(err)) {
      return json({ error: 'affiliate not approved' }, 403);
    }
    if (isOfferAccessError(err)) {
      return json({ error: 'affiliate not approved for this offer' }, 403);
    }
    throw err;
  }
  const { recordedConversion, ledgerEntry, commission, fraud, postbacks } = result;

  return json(
    {
      ok: true,
      duplicate: false,
      conversion: recordedConversion,
      ledgerEntry,
      commission,
      // Phase 3.1: the score and hold ride in the response so the
      // caller (and the admin queue) can see why a result is held.
      fraud_score: fraud.score,
      fraud_reasons: fraud.reasons,
      held: fraud.held,
      postbacks: postbacks.map((p) => ({ url: p.url, status: p.status, attempts: p.attempts })),
    },
    201,
  );
}

/** PR2 (migration 045) raises 'not approved for offer' from the DB when
 *  an affiliate records traffic on an approval-required offer without
 *  an approved application / access grant. Matched by message so the
 *  Worker maps it to a 403 instead of a 500 (or, for clicks, a silent
 *  redirect). Harmless before 045 is applied. */
export function isOfferAccessError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err ?? '');
  return /not approved for offer/i.test(msg);
}

/**
 * Phase 3.4 — pixel fallback (cookie tracking for Instagram/TikTok).
 *
 * Where a click ID cannot be passed along — in-app browsers strip
 * query params between the tap and the thank-you page — the click
 * still leaves a first-party cookie on go.affilayer.com (planted by
 * the /c/ and /s/ redirects, refreshed here). The advertiser puts
 * this 1x1 pixel on the thank-you page:
 *
 *   <img src="https://go.affilayer.com/px?offer_id=...&payout=...&currency=USD&idempotency_key=...&sig=...">
 *
 * The browser supplies the click identity from the cookie, so no
 * click ID has to survive the hop. sig is HMAC-SHA256 with the
 * offer owner's key (ADVERTISER_POSTBACK_SECRETS) over
 * `offer_id|payout|idempotency_key` — the advertiser computes it
 * server-side when rendering the page, so the pixel cannot be forged
 * by a visitor. A ?click_id= param overrides the cookie when the ID
 * did survive; it must then be signed too:
 * `offer_id|payout|idempotency_key|click_id`. For CPA/CPL/CPC offers
 * the recorded payout is the offer's own payout (the param is only
 * part of the signed message). The conversion
 * goes through recordConversionCore, so scoring, the hold queue,
 * the ledger and the alerts behave exactly like POST /conversion.
 * Answers the 1x1 transparent GIF either way (200 on a recorded or
 * duplicate conversion); parameter/identity problems answer JSON
 * 4xx instead, so a broken pixel is visible in the page, not
 * silently swallowed.
 */
const PIXEL_GIF = new Uint8Array([
  0x47, 0x49, 0x46, 0x38, 0x39, 0x61, 0x01, 0x00, 0x01, 0x00, 0x80, 0x00, 0x00, 0x00, 0x00,
  0x00, 0xff, 0xff, 0xff, 0x21, 0xf9, 0x04, 0x01, 0x00, 0x00, 0x00, 0x00, 0x2c, 0x00, 0x00,
  0x00, 0x00, 0x01, 0x00, 0x01, 0x00, 0x00, 0x02, 0x02, 0x44, 0x01, 0x00, 0x3b,
]);

/** First-party click cookie: 30 days, sent with the pixel request. */
function affClickCookie(clickId: string): string {
  return `aff_click=${encodeURIComponent(clickId)}; Max-Age=2592000; Path=/; Secure; SameSite=None`;
}

function affClickFromCookie(request: Request): string | undefined {
  const header = request.headers.get('cookie') ?? '';
  for (const part of header.split(';')) {
    const [name, ...rest] = part.trim().split('=');
    if (name === 'aff_click') {
      const value = rest.join('=').trim();
      if (!value) return undefined;
      try {
        return decodeURIComponent(value);
      } catch {
        return value;
      }
    }
  }
  return undefined;
}

function pixelResponse(clickId: string, held: boolean): Response {
  return new Response(PIXEL_GIF, {
    status: 200,
    headers: {
      'Content-Type': 'image/gif',
      'Cache-Control': 'no-store',
      'Set-Cookie': affClickCookie(clickId),
      'x-affilayer-click-id': clickId,
      'x-affilayer-held': held ? 'true' : 'false',
    },
  });
}

async function handlePixel(request: Request, env: Env, url: URL): Promise<Response> {
  const store = getStore(env);
  if (moneyRateLimited(clientIp(request))) return json({ error: 'rate limited' }, 429);

  // Identity: explicit param wins, cookie is the fallback.
  const clickIdParam = url.searchParams.get('click_id');
  const clickId = clickIdParam ?? affClickFromCookie(request) ?? '';
  const offerId = url.searchParams.get('offer_id') ?? '';
  const payoutRaw = url.searchParams.get('payout') ?? '';
  const payout = Number(payoutRaw);
  const currencyParam = url.searchParams.get('currency') ?? undefined;
  const idempotencyKey = url.searchParams.get('idempotency_key') ?? '';
  const sig = url.searchParams.get('sig') ?? '';
  const sub1 = url.searchParams.get('sub1') ?? undefined;

  if (!clickId) return json({ error: 'no click identity: pass click_id or visit from a tracked click' }, 422);
  if (!offerId || !Number.isFinite(payout) || payout < 0 || !idempotencyKey || !sig) {
    return json({ error: 'missing or invalid fields: offer_id, payout, idempotency_key, sig are required' }, 400);
  }
  if (currencyParam !== undefined && !ALLOWED_CURRENCIES.has(currencyParam)) {
    return json({ error: 'unsupported currency' }, 400);
  }
  if (payout > MAX_PAYOUT) {
    return json({ error: 'payout exceeds the per-conversion maximum' }, 400);
  }
  // The signature covers everything the visitor could forge, with the
  // offer owner's own key (audit 29 Nov, C1). When the click id rides
  // in the URL it must be signed too (M3: an unsigned ?click_id= let
  // one signed pixel be re-pointed at any click): the message is then
  // `offer_id|payout|idempotency_key|click_id`. Cookie-only pixels keep
  // the 3-part message — the cookie is set by our own redirect.
  const offer = await store.getOffer(offerId);
  const message = clickIdParam != null
    ? `${offerId}|${payout}|${idempotencyKey}|${clickIdParam}`
    : `${offerId}|${payout}|${idempotencyKey}`;
  if (!offer || !(await verifyOfferSignature(env, offer, message, sig))) {
    return json({ error: 'bad signature' }, 400);
  }

  // Dedup: same idempotency_key OR same click_id+offer_id answers the
  // pixel again without recording twice.
  const existing =
    (await store.findConversionByIdempotencyKey(idempotencyKey)) ??
    (await store.findConversionByClickAndOffer(clickId, offerId));
  if (existing) return pixelResponse(clickId, existing.held === true);

  const click = await store.getClick(clickId);
  if (!click) return json({ error: 'unknown click_id' }, 422);
  if (click.offerId !== offerId) return json({ error: 'click_id does not belong to offer_id' }, 422);
  if (offer.payoutModel === 'CPS' && (offer.rateBps == null || offer.rateBps <= 0 || offer.rateBps > 10000)) {
    return json({ error: 'CPS offer has no commission rate' }, 422);
  }
  const amount = resolveConversionAmount(offer, { payout, currency: currencyParam }, MAX_PAYOUT);
  if ('error' in amount) return json({ error: amount.error }, 422);
  if (!ALLOWED_CURRENCIES.has(amount.currency)) return json({ error: 'unsupported currency' }, 422);

  let result: RecordConversionResult;
  try {
    result = await recordConversionCore(store, {
      click,
      offer,
      payout: amount.payout,
      currency: amount.currency,
      idempotencyKey,
      sub1,
      metadata: {
        source: 'pixel',
        ...(amount.reportedPayout !== undefined ? { reported_payout: amount.reportedPayout } : {}),
      },
    });
  } catch (err) {
    if (isAffiliateNotApprovedError(err)) {
      return json({ error: 'affiliate not approved' }, 403);
    }
    if (isOfferAccessError(err)) {
      return json({ error: 'affiliate not approved for this offer' }, 403);
    }
    throw err;
  }
  return pixelResponse(clickId, result.fraud.held);
}

/**
 * Phase 3.2 — POST /api/postbacks/test. Signed-in affiliate fires
 * ONE of their own saved alert configs with test values and gets the
 * delivery result back (delivered/failed + status code + attempts),
 * so they can prove the URL works before real results depend on it.
 * The test values are plainly labelled test — payout 1.00, test IDs —
 * so a test can never be mistaken for a real result downstream.
 */
async function handlePostbackTest(request: Request, env: Env): Promise<Response> {
  const store = getStore(env);
  const auth = await requireUser(request, env);
  if (auth instanceof Response) return auth;
  if (moneyRateLimited(clientIp(request))) return json({ error: 'rate limited' }, 429);

  let body: { config_id?: unknown } = {};
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return json({ error: 'Invalid JSON' }, 400);
  }
  const configId = typeof body.config_id === 'string' ? body.config_id : '';
  if (!configId) return json({ error: 'config_id is required' }, 400);

  const sb = supabaseClient(env);
  if (!sb) return json({ error: 'postback test is not available right now' }, 503);
  let rows: { id: string; affiliate_id: string | null; url: string; secret: string | null; events: string[] | null; offer_id: string | null }[];
  try {
    rows = await supabaseSelect(sb, 'postback_configs', `select=id,affiliate_id,url,secret,events,offer_id&id=eq.${encodeURIComponent(configId)}&limit=1`, auth.jwt);
  } catch (err) {
    return json({ error: `could not load the alert: ${err instanceof Error ? err.message : 'unknown error'}` }, 502);
  }
  const row = rows[0];
  if (!row) return json({ error: 'alert not found' }, 404);
  // Ownership: the config must be the caller's (admins may test any).
  if (row.affiliate_id !== auth.user.id) {
    if (!(await isAdminUser(sb, auth.jwt))) return json({ error: 'not your alert' }, 403);
  }

  const events = await deliverPostbacks(
    store,
    [{ id: row.id, offerId: row.offer_id ?? undefined, url: row.url, secret: row.secret ?? undefined, events: row.events ?? undefined }],
    {
      click_id: 'test',
      conversion_id: 'test',
      payout: '1.00',
      currency: 'USD',
      status: 'approved',
      sub1: 'test',
    },
  );
  const event = events[0];
  if (!event) return json({ error: 'test did not run' }, 500);
  return json({
    ok: event.status === 'delivered',
    status: event.status,
    status_code: event.statusCode ?? null,
    attempts: event.attempts,
    error: event.error ?? null,
    url: event.url,
  });
}

/**
 * Phase 3.1 — POST /api/postbacks/fire. Admin only. Fires the saved
 * alert configs for one conversion that was held and then approved
 * (decide_held_conversion in the DB). Held conversions fire nothing
 * at record time, so this is the only path their alerts ever take —
 * and it refuses held or non-approved conversions outright.
 */
async function handlePostbackFire(request: Request, env: Env): Promise<Response> {
  const store = getStore(env);
  const auth = await requireAdmin(request, env);
  if (auth instanceof Response) return auth;
  if (moneyRateLimited(clientIp(request))) return json({ error: 'rate limited' }, 429);

  let body: { conversion_id?: unknown } = {};
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return json({ error: 'Invalid JSON' }, 400);
  }
  const conversionId = typeof body.conversion_id === 'string' ? body.conversion_id : '';
  if (!conversionId) return json({ error: 'conversion_id is required' }, 400);

  const conversion = await store.getConversion(conversionId);
  if (!conversion) return json({ error: 'conversion not found' }, 404);
  if (conversion.held === true) {
    return json({ error: 'conversion is still held — decide it first' }, 409);
  }
  if (conversion.status !== 'approved') {
    return json({ error: 'alerts only fire for approved conversions' }, 409);
  }
  const postbacks = await fireConversionPostbacks(store, conversion);
  return json({
    ok: true,
    conversion_id: conversion.id,
    status: conversion.status,
    postbacks: postbacks.map((p) => ({ url: p.url, status: p.status, attempts: p.attempts })),
  });
}

/**
 * Phase 3.5 — small public API, read-only, key-authenticated.
 *
 *   GET /api/v1/offers — active offers (id, name, vertical,
 *     countries, devices, payout model + payout, conversion type,
 *     approval flag). No landing URLs, no provider names.
 *   GET /api/v1/stats?from&to&offer_id — the key owner's own
 *     clicks, results (held results excluded — they are not the
 *     affiliate's until an admin approves them), approved results,
 *     and approved revenue (their own ledger rows only).
 *
 * Auth: Authorization: Bearer afk_... — the key is hashed and
 * verified in the DB (tracking_verify_api_key), never compared in
 * the Worker. No key, unknown key or revoked key = 401. 60
 * requests per key per minute. The lists cap at the 1000 most
 * recent rows the store returns; the response says so when the
 * window is capped.
 */
const apiKeyRate = new Map<string, number[]>();
function apiKeyRateLimited(key: string): boolean {
  const now = Date.now();
  const hits = (apiKeyRate.get(key) ?? []).filter((t) => t > now - 60_000);
  if (hits.length >= 60) return true;
  hits.push(now);
  apiKeyRate.set(key, hits);
  if (apiKeyRate.size > 5000) {
    for (const [k, v] of apiKeyRate) {
      if (v.length === 0 || v[v.length - 1] < now - 60_000) apiKeyRate.delete(k);
    }
  }
  return false;
}

async function requireApiKey(
  request: Request,
  env: Env,
): Promise<{ affiliateId: string; affiliateCode: string | null } | Response> {
  const auth = request.headers.get('authorization') ?? '';
  const key = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
  if (!key.startsWith('afk_')) return json({ error: 'unauthorized' }, 401);
  if (apiKeyRateLimited(key)) return json({ error: 'rate limited' }, 429);
  const store = getStore(env);
  if (!store.verifyApiKey) return json({ error: 'public API is not available right now' }, 503);
  const owner = await store.verifyApiKey(key);
  if (!owner) return json({ error: 'unauthorized' }, 401);
  return owner;
}

async function handlePublicApiOffers(request: Request, env: Env, url: URL): Promise<Response> {
  const owner = await requireApiKey(request, env);
  if (owner instanceof Response) return owner;
  const store = getStore(env);
  const vertical = url.searchParams.get('vertical') ?? undefined;
  const offers = (await store.listOffers()).filter(
    (o) => o.status === 'active' && (!vertical || o.vertical === vertical),
  );
  return json({
    offers: offers.map((o) => ({
      id: o.id,
      name: o.name,
      vertical: o.vertical ?? null,
      countries: o.countries ?? [],
      devices: o.devices ?? [],
      payout_model: o.payoutModel,
      payout: o.payout,
      currency: o.currency,
      conversion_type: o.conversionType ?? null,
      approval_required: o.approvalRequired,
    })),
  });
}

async function handlePublicApiStats(request: Request, env: Env, url: URL): Promise<Response> {
  const owner = await requireApiKey(request, env);
  if (owner instanceof Response) return owner;
  const store = getStore(env);
  const q = url.searchParams;
  const from = q.get('from') ? new Date(q.get('from') as string).getTime() : Number.NEGATIVE_INFINITY;
  const to = q.get('to') ? new Date(q.get('to') as string).getTime() : Number.POSITIVE_INFINITY;
  const offerId = q.get('offer_id') ?? undefined;
  const inRange = (iso: string) => {
    const t = new Date(iso).getTime();
    return t >= from && t <= to;
  };

  const clicks = (await store.listClicks()).filter(
    (c) =>
      inRange(c.createdAt) &&
      c.affiliateCode === owner.affiliateCode &&
      (!offerId || c.offerId === offerId),
  );
  // Held results are excluded: they are not the affiliate's until
  // an admin approves them (and RLS hides them in the dashboard too).
  // Scoped by affiliate code — the list rows carry the code, not
  // the profile id (same as clicks and ledger rows below).
  const conversions = (await store.listConversions()).filter(
    (c) =>
      inRange(c.createdAt) &&
      c.affiliateCode === owner.affiliateCode &&
      c.held !== true &&
      (!offerId || c.offerId === offerId),
  );
  const approved = conversions.filter((c) => c.status === 'approved');
  const pending = conversions.filter((c) => c.status === 'pending');
  // Approved revenue is the affiliate's own ledger rows in
  // approved / payable / paid — the money actually owed or paid.
  // Ledger rows carry the affiliate code, not the profile id.
  // (The shared ledger type only names the conversion states, so
  // the payable/paid states are matched as strings.)
  const billableLedger = new Set(['approved', 'payable', 'paid']);
  const ledger = (await store.listLedgerEntries()).filter(
    (e) =>
      e.affiliateCode === owner.affiliateCode &&
      billableLedger.has(e.status as string) &&
      inRange(e.createdAt) &&
      (!offerId || e.offerId === offerId),
  );
  const approvedRevenue = Math.round(ledger.reduce((sum, e) => sum + e.amount, 0) * 100) / 100;
  return json({
    affiliate_code: owner.affiliateCode,
    from: q.get('from') ?? null,
    to: q.get('to') ?? null,
    clicks: clicks.length,
    conversions: conversions.length,
    approved: approved.length,
    pending: pending.length,
    approved_revenue: approvedRevenue,
    currency: 'USD',
    window_capped_at: 1000,
  });
}

// ---------------------------------------------------------------------------
// Network S2S postback receivers (CPAlead, LosPollos, Mobidea).
//
// Audit 29 Nov 2026 (H1 / H2 / C1 / M10) — common rules for all three:
//  1. Caller check = the receiver's DEDICATED secret only (header
//     x-affilayer-postback-secret, or ?secret= where the network can
//     only template a URL). No POSTBACK_SECRET fallback unless
//     ALLOW_LEGACY_POSTBACK_SECRET='true'; no source-IP-only path.
//  2. The click must belong to an offer of THAT network (landing URL
//     marker), so a leaked/abused key for one network cannot credit
//     clicks on another network's or an advertiser's offers.
//  3. Recording goes through recordConversionCore — the same fraud
//     scoring + hold queue + ledger + alert fan-out as POST /conversion
//     (previously the receivers called store.recordConversion directly
//     and skipped the hold queue).
// Attribution always comes from the stored click row; nothing in the
// query string can choose the affiliate or the offer.
// ---------------------------------------------------------------------------

function providerAuthorized(request: Request, env: Env, url: URL, provider: Provider): boolean {
  const source = matchSecret(presentedProviderSecret(request, url), providerSecrets(env, provider));
  if (source === 'legacy') {
    console.warn(`${provider} postback accepted with the LEGACY shared POSTBACK_SECRET — set ${provider.toUpperCase()}_POSTBACK_SECRET`);
  }
  return source !== null;
}

const PROVIDER_OFFER_MATCHERS: Record<Provider, (landingUrl: string) => boolean> = {
  cpalead: isCpaleadLandingUrl,
  lospollos: isLospollosLandingUrl,
  mobidea: isMobideaLandingUrl,
};

/** Shared tail of the three receivers: dedup, provider/offer binding,
 *  then recordConversionCore. `amount` is computed by the caller from
 *  the offer + provider report (after the binding check). */
async function recordProviderConversion(
  store: Store,
  provider: Provider,
  args: {
    clickId: string;
    idempotencyKey: string;
    /** ALLOW_LEGACY_POSTBACK_SECRET is on (migration window). */
    legacyMode?: boolean;
    computeAmount: (offer: Offer) => Promise<
      | { payout: number; currency: string; metadata?: Record<string, unknown>; ledgerNote?: string }
      | Response
    >;
  },
): Promise<Response> {
  const click = await store.getClick(args.clickId);
  if (!click) return json({ error: 'unknown click' }, 404);
  const offer = await store.getOffer(click.offerId);
  if (!offer) return json({ error: 'unknown offer' }, 404);
  // H1: the click must be on one of this network's offers. During the
  // legacy migration window a mismatch is not dropped (a live offer
  // whose landing URL lacks the network marker would silently lose
  // revenue) — it is recorded but always HELD for admin review.
  let forceHoldReason: string | undefined;
  if (!PROVIDER_OFFER_MATCHERS[provider](offer.landingUrl)) {
    if (!args.legacyMode) {
      console.warn(`${provider} postback for a click on a non-${provider} offer rejected`, { offerId: offer.id });
      return json({ error: `click does not belong to a ${provider} offer` }, 422);
    }
    console.warn(`${provider} postback for a click on a non-${provider} offer — LEGACY mode: recorded and HELD for review`, { offerId: offer.id });
    forceHoldReason = 'provider_offer_mismatch';
  }

  // Dedup: a repeated network transaction id (networks retry
  // postbacks) returns 200 with the original conversion and records
  // nothing new. The click+offer pair is the secondary key.
  const existing =
    (await store.findConversionByIdempotencyKey(args.idempotencyKey)) ??
    (await store.findConversionByClickAndOffer(args.clickId, click.offerId));
  if (existing) {
    try {
      await ensureLedgerEntry(store, existing, offer);
    } catch (err) {
      console.error(`${provider} duplicate-path ledger backfill failed:`, err, { conversionId: existing.id });
    }
    return json({ ok: true, duplicate: true, conversion_id: existing.id });
  }

  if (offer.payoutModel === 'CPS' && (offer.rateBps == null || offer.rateBps <= 0 || offer.rateBps > 10000)) {
    return json({ error: 'CPS offer has no commission rate' }, 422);
  }
  const amount = await args.computeAmount(offer);
  if (amount instanceof Response) return amount;
  if (!ALLOWED_CURRENCIES.has(amount.currency)) {
    return json({ error: 'unsupported currency' }, 422);
  }

  let result: RecordConversionResult;
  try {
    result = await recordConversionCore(store, {
      click,
      offer,
      payout: amount.payout,
      currency: amount.currency,
      idempotencyKey: args.idempotencyKey,
      sub1: click.sub1,
      metadata: { provider, ...(amount.metadata ?? {}), ...(forceHoldReason ? { provider_offer_mismatch: true } : {}) },
      ledgerNote: amount.ledgerNote,
      forceHoldReason,
    });
  } catch (err) {
    // 022 gate: the DB raises before inserting, so no conversion row
    // and no ledger row exist for a rejected affiliate.
    if (isAffiliateNotApprovedError(err)) {
      return json({ error: 'affiliate not approved' }, 403);
    }
    if (isOfferAccessError(err)) {
      return json({ error: 'affiliate not approved for this offer' }, 403);
    }
    throw err;
  }
  const { recordedConversion, ledgerEntry, fraud } = result;
  return json({
    ok: true,
    duplicate: false,
    conversion_id: recordedConversion.id,
    ledger_entry_id: ledgerEntry.id,
    payout: amount.payout,
    currency: amount.currency,
    held: fraud.held,
  });
}

/**
 * GET /api/postbacks/cpalead — CPAlead S2S postback receiver.
 *
 * Registered URL (CPAlead dashboard → Postback):
 *   https://go.affilayer.com/api/postbacks/cpalead?subid={subid}&payout={payout}
 *     &lead_id={lead_id}&campaign_id={campaign_id}&secret=<CPALEAD_POSTBACK_SECRET>
 * subid = the AffiLayer click id appended at click time (see
 * redirectLocation); subid2 is not trusted.
 *
 * Caller validation: CPALEAD_POSTBACK_SECRET (constant-time). The relay
 * IP 34.69.179.33 is logged but no longer authenticates on its own
 * (audit 29 Nov, H2: any CPAlead publisher can make the relay call us
 * with subid=<any AffiLayer click id>).
 *
 * Amount: the offer's affiliate payout from the DB (offers.payout — the
 * margin was applied at import), never the {payout} CPAlead reports;
 * the reported value and campaign_id go to conversion metadata for
 * reconciliation. Dedup: `cpalead:<lead_id>`. Every response is JSON,
 * never 3xx (CPAlead requires a fast 2xx with no redirects).
 */
async function handleCpaleadPostback(request: Request, env: Env, url: URL): Promise<Response> {
  const store = getStore(env);
  if (!providerAuthorized(request, env, url, 'cpalead')) {
    // Migration aid: the CPAlead postback URL was registered WITHOUT a
    // secret and authenticated by the relay IP. While the legacy flag
    // is on, a secret-less call from the relay IP is still accepted (and
    // logged) so live CPAlead conversions keep flowing until the owner
    // adds &secret=<CPALEAD_POSTBACK_SECRET> to the CPAlead dashboard.
    // A WRONG secret is never accepted, and with the flag off (default)
    // the IP alone is never enough (audit H2).
    const relayLegacy =
      legacySecretAllowed(env) &&
      clientIp(request) === CPALEAD_POSTBACK_IP &&
      !presentedProviderSecret(request, url);
    if (!relayLegacy) return json({ error: 'forbidden' }, 403);
    console.warn('cpalead postback accepted on the relay IP alone (LEGACY, ALLOW_LEGACY_POSTBACK_SECRET=true) — add &secret=<CPALEAD_POSTBACK_SECRET> to the CPAlead postback URL');
  }

  const clickId = url.searchParams.get('subid') ?? '';
  const leadId = url.searchParams.get('lead_id') ?? '';
  if (!clickId || !leadId) {
    return json({ error: 'subid and lead_id are required' }, 400);
  }
  const reportedRaw = url.searchParams.get('payout');
  const reportedPayout = reportedRaw != null ? Number(reportedRaw) : Number.NaN;
  const campaignId = url.searchParams.get('campaign_id') ?? undefined;
  const fromRelay = clientIp(request) === CPALEAD_POSTBACK_IP;

  return recordProviderConversion(store, 'cpalead', {
    legacyMode: legacySecretAllowed(env),
    clickId,
    idempotencyKey: `cpalead:${leadId}`,
    computeAmount: async (offer) => {
      // The affiliate rate from the DB — NOT the reported {payout}.
      const payout = offer.payout;
      if (Number.isFinite(reportedPayout) && reportedPayout !== payout) {
        console.log('cpalead postback: reported payout differs from affiliate rate', {
          leadId,
          reportedPayout,
          recordedPayout: payout,
        });
      }
      return {
        payout,
        currency: offer.currency ?? 'USD',
        metadata: {
          provider_txn: leadId,
          ...(Number.isFinite(reportedPayout) ? { provider_amount: reportedPayout } : {}),
          ...(campaignId ? { provider_campaign_id: campaignId } : {}),
          from_relay_ip: fromRelay,
        },
      };
    },
  });
}

/** Affiliate share of a variable smartlink payout, applied at record
 *  time in handleLospollosPostback.
 *  ZERO-PROFIT LAUNCH PROMO (25 Nov 2026): share is 1.0 — 100% of the
 *  reported value goes to the affiliate until 25 Feb 2027. On
 *  26 Feb 2027 revert to 0.75 (the proposed 25% network keep) unless
 *  Sojib extends the promo. History recorded before the promo keeps
 *  its 75% amounts; only conversions from the promo window record 100%. */
const LOSPOLLOS_AFFILIATE_SHARE = 1.0;

/**
 * GET /api/postbacks/lospollos — LosPollos S2S postback receiver.
 *
 * Registered Global Postback URL (LosPollos cabinet):
 *   https://go.affilayer.com/api/postbacks/lospollos?s1={subid1}&sum={sum}&cid={cid}
 *     &secret=<LOSPOLLOS_POSTBACK_SECRET>
 * Campaign link carries t=<affiliate code>&cid=<click id>&subid1=<affiliate
 * code> (Anna, 3 Dec 2026), so s1 returns the affiliate code and cid
 * returns the AffiLayer click id — attribution resolves via cid.
 * Legacy postbacks with s1=<click id> still resolve via s1. cid is
 * also the dedupe key (`lospollos:<cid>`).
 *
 * Caller validation: LOSPOLLOS_POSTBACK_SECRET only (audit 29 Nov, C1:
 * the cabinet URL used to carry the master POSTBACK_SECRET).
 * The click must be on a LosPollos smartlink offer (H1).
 *
 * Amount: a smartlink has no fixed rate, so the reported {sum} x
 * LOSPOLLOS_AFFILIATE_SHARE, rounded to cents (offer.payout stays 0).
 * Because the amount is provider-reported, every conversion runs
 * through fraud scoring / the hold queue like any other (H1).
 */
async function handleLospollosPostback(request: Request, env: Env, url: URL): Promise<Response> {
  const store = getStore(env);
  if (!providerAuthorized(request, env, url, 'lospollos')) {
    return json({ error: 'forbidden' }, 403);
  }

  const s1 = url.searchParams.get('s1') ?? '';
  const s2 = url.searchParams.get('s2') ?? '';
  const cid = url.searchParams.get('cid') ?? '';
  if (!s1 || !cid) {
    return json({ error: 's1 and cid are required' }, 400);
  }
  // s1={subid1} returns affiliate code, s2={subid2} returns click id
  // (Anna 4 Dec 2026). Legacy s1=<click id> resolves directly; cid
  // fallback only when it carries our clk_ id.
  const clickId = s2.startsWith('clk_') ? s2 : /^AFF-/i.test(s1) ? cid : s1;
  const reportedRaw = url.searchParams.get('sum');
  const reportedPayout = reportedRaw != null ? Number(reportedRaw) : Number.NaN;
  if (!Number.isFinite(reportedPayout) || reportedPayout <= 0 || reportedPayout > MAX_PAYOUT) {
    return json({ error: 'sum must be a positive payout within the per-conversion ceiling' }, 422);
  }

  return recordProviderConversion(store, 'lospollos', {
    legacyMode: legacySecretAllowed(env),
    clickId,
    idempotencyKey: `lospollos:${cid}`,
    computeAmount: async (offer) => {
      const payout = Math.round(reportedPayout * LOSPOLLOS_AFFILIATE_SHARE * 100) / 100;
      console.log('lospollos postback', { cid, reportedPayout, recordedPayout: payout });
      return {
        payout,
        currency: offer.currency ?? 'USD',
        metadata: { provider_txn: cid, provider_amount: reportedPayout, affiliate_share: LOSPOLLOS_AFFILIATE_SHARE },
      };
    },
  });
}

/** Affiliate share of a Mobidea payout, applied at record time in
 *  handleMobideaPostback.
 *  ZERO-PROFIT LAUNCH PROMO (25 Nov 2026): share is 1.0 — 100% of the
 *  reported value goes to the affiliate until 25 Feb 2027. On
 *  26 Feb 2027 revert to 0.75 (the proposed 25% network keep) unless
 *  Sojib extends the promo. */
const MOBIDEA_AFFILIATE_SHARE = 1.0;

/** ECB daily reference rate for EUR->USD, fetched at record time.
 *  Free, no key. Fail-closed: on any fetch/parse failure the caller
 *  gets a 502 and nothing is recorded — a conversion must never be
 *  booked at a stale or unknown rate. Mobidea retries failed
 *  postbacks, so a transient ECB outage only delays the credit. */
async function fetchEcbUsdRate(): Promise<number> {
  const res = await fetch('https://www.ecb.europa.eu/stats/eurofxref/eurofxref-daily.xml', {
    signal: AbortSignal.timeout(5000),
  });
  if (!res.ok) throw new Error(`ECB rate fetch failed: HTTP ${res.status}`);
  const xml = await res.text();
  const m = xml.match(/currency=["']USD["']\s+rate=["']([\d.]+)["']/);
  const rate = m ? Number(m[1]) : Number.NaN;
  if (!Number.isFinite(rate) || rate <= 0) throw new Error('ECB USD rate not found in feed');
  return rate;
}

/**
 * GET /api/postbacks/mobidea — Mobidea S2S postback receiver.
 *
 * DORMANT until activation: no Mobidea offer is active, no Global
 * Postback URL is registered in the Mobidea dashboard. The URL to
 * register at activation is:
 *   https://go.affilayer.com/api/postbacks/mobidea
 *     ?pub_click_id={{EXTERNAL_ID}}&money={{MONEY}}&secret=<MOBIDEA_POSTBACK_SECRET>
 *
 * Same rules as LosPollos (dedicated secret, click must be on a
 * Mobidea offer, recordConversionCore). Amount arrives in EUR and is
 * converted to USD at the ECB daily rate (fail-closed); the offer must
 * be a EUR offer. Dedup: `mobidea:<pub_click_id>`.
 */
async function handleMobideaPostback(request: Request, env: Env, url: URL): Promise<Response> {
  const store = getStore(env);
  if (!providerAuthorized(request, env, url, 'mobidea')) {
    return json({ error: 'forbidden' }, 403);
  }

  const clickId = url.searchParams.get('pub_click_id') ?? url.searchParams.get('external_id') ?? '';
  const moneyRaw = url.searchParams.get('money');
  if (!clickId || moneyRaw == null) {
    return json({ error: 'pub_click_id and money are required' }, 400);
  }
  const reportedEur = Number(moneyRaw);
  if (!Number.isFinite(reportedEur) || reportedEur <= 0 || reportedEur > MAX_PAYOUT) {
    return json({ error: 'money must be a positive payout within the per-conversion ceiling' }, 422);
  }

  return recordProviderConversion(store, 'mobidea', {
    legacyMode: legacySecretAllowed(env),
    clickId,
    idempotencyKey: `mobidea:${clickId}`,
    computeAmount: async (offer) => {
      if ((offer.currency ?? 'USD') !== 'EUR') {
        return json({ error: 'mobidea reports EUR only' }, 422);
      }
      // EUR -> USD at the locked ECB daily rate. Fail closed on any FX
      // failure: nothing is recorded at an unknown rate.
      let fxRate: number;
      try {
        fxRate = await fetchEcbUsdRate();
      } catch (err) {
        console.error('mobidea FX unavailable:', err);
        return json({ error: 'fx unavailable' }, 502);
      }
      const fxDate = new Date().toISOString().slice(0, 10);
      const payout = Math.round(reportedEur * fxRate * MOBIDEA_AFFILIATE_SHARE * 100) / 100;
      if (!Number.isFinite(payout) || payout <= 0 || payout > MAX_PAYOUT) {
        return json({ error: 'converted payout outside the per-conversion ceiling' }, 422);
      }
      const metadata: Record<string, unknown> = {
        provider_amount: reportedEur,
        provider_currency: 'EUR',
        fx_rate: fxRate,
        fx_source: 'ECB daily reference rate',
        fx_date: fxDate,
      };
      for (const key of ['data1', 'data2', 'data4', 'data5'] as const) {
        const v = url.searchParams.get(key);
        if (v != null) metadata[key] = v;
      }
      return {
        payout,
        currency: 'USD',
        metadata,
        ledgerNote: `Mobidea €${reportedEur.toFixed(2)} @ ${fxRate} ECB ${fxDate}`,
      };
    },
  });
}

async function handleStats(url: URL, env: Env): Promise<Response> {
  const store = getStore(env);
  const q = url.searchParams;
  const from = q.get('from') ? new Date(q.get('from') as string).getTime() : Number.NEGATIVE_INFINITY;
  const to = q.get('to') ? new Date(q.get('to') as string).getTime() : Number.POSITIVE_INFINITY;
  const inRange = (iso: string) => {
    const t = new Date(iso).getTime();
    return t >= from && t <= to;
  };

  const clicks = (await store.listClicks()).filter(
    (c) =>
      inRange(c.createdAt) &&
      (!q.get('offer_id') || c.offerId === q.get('offer_id')) &&
      (!q.get('affiliate_code') || c.affiliateCode === q.get('affiliate_code')) &&
      (!q.get('country') || c.country === q.get('country')) &&
      (!q.get('device') || c.device === q.get('device')) &&
      (!q.get('source') || c.source === q.get('source')),
  );

  const clickById = new Map(clicks.map((c) => [c.clickId, c]));
  const allConversions = await store.listConversions();
  const conversions = allConversions.filter((conv) => {
    if (!inRange(conv.createdAt)) return false;
    if (q.get('offer_id') && conv.offerId !== q.get('offer_id')) return false;
    const click = clickById.get(conv.clickId);
    if (q.get('affiliate_code') && conv.affiliateCode !== q.get('affiliate_code')) return false;
    if (q.get('country') && click?.country !== q.get('country')) return false;
    if (q.get('device') && click?.device !== q.get('device')) return false;
    if (q.get('source') && click?.source !== q.get('source')) return false;
    return true;
  });

  const approved = conversions.filter((c) => c.status === 'approved');
  const rejected = conversions.filter((c) => c.status === 'rejected');
  const pending = conversions.filter((c) => c.status === 'pending');
  // Revenue / commission count pending + approved only (rejected/reversed pay nothing).
  const billable = conversions.filter((c) => c.status === 'pending' || c.status === 'approved');
  const revenue = billable.reduce((sum, c) => sum + c.payout, 0);
  const ledger = await store.listLedgerEntries();
  const ledgerByConversion = new Map(ledger.map((e) => [e.conversionId, e]));
  const commission = billable.reduce((sum, c) => sum + (ledgerByConversion.get(c.id)?.amount ?? 0), 0);
  const uniqueClicks = new Set(clicks.map((c) => c.ip ?? c.clickId)).size;

  return json({
    clicks: clicks.length,
    unique_clicks: uniqueClicks,
    conversions: conversions.length,
    approved: approved.length,
    rejected: rejected.length,
    pending: pending.length,
    revenue: Math.round(revenue * 100) / 100,
    commission: Math.round(commission * 100) / 100,
    epc: clicks.length > 0 ? Math.round((revenue / clicks.length) * 10000) / 10000 : 0,
    cr: clicks.length > 0 ? Math.round((conversions.length / clicks.length) * 10000) / 10000 : 0,
  });
}

// ---------------------------------------------------------------------------
// NOWPayments all-rounder (migration 010)
// ---------------------------------------------------------------------------

function npClient(env: Env): NowPaymentsClient | null {
  if (!env.NOWPAYMENTS_ENV || !env.NOWPAYMENTS_API_KEY) return null;
  return new NowPaymentsClient({
    env: env.NOWPAYMENTS_ENV,
    apiKey: env.NOWPAYMENTS_API_KEY,
    email: env.NOWPAYMENTS_EMAIL,
    password: env.NOWPAYMENTS_PASSWORD,
    totpSecret: env.NOWPAYMENTS_TOTP_SECRET,
    workerProof: env.NP_WORKER_PROOF,
  });
}

function supabaseClient(env: Env): SupabaseClient | null {
  if (!env.SUPABASE_URL || !env.SUPABASE_ANON_KEY) return null;
  return { url: env.SUPABASE_URL, anonKey: env.SUPABASE_ANON_KEY };
}

function bearerJwt(request: Request): string | null {
  const h = request.headers.get('authorization') ?? '';
  return h.startsWith('Bearer ') ? h.slice(7) : null;
}

/** Verify the caller's Supabase JWT. 401 when missing/invalid. */
async function requireUser(
  request: Request,
  env: Env,
): Promise<{ user: SupabaseUser; jwt: string } | Response> {
  const jwt = bearerJwt(request);
  const sb = supabaseClient(env);
  if (!jwt || !sb) return json({ error: 'unauthorized' }, 401);
  const user = await verifyUserJwt(sb, jwt);
  if (!user) return json({ error: 'unauthorized' }, 401);
  return { user, jwt };
}

/** Verify the caller is an admin (JWT + is_admin RPC). 403 otherwise. */
async function requireAdmin(
  request: Request,
  env: Env,
): Promise<{ user: SupabaseUser; jwt: string } | Response> {
  const auth = await requireUser(request, env);
  if (auth instanceof Response) return auth;
  const sb = supabaseClient(env);
  if (!sb || !(await isAdminUser(sb, auth.jwt))) {
    return json({ error: 'admin only' }, 403);
  }
  return auth;
}

/** Light per-IP rate limit for the money-creating endpoints (per isolate). */
const moneyRate = new Map<string, number[]>();
function moneyRateLimited(ip: string | undefined, limit = 30): boolean {
  if (!ip) return false;
  const now = Date.now();
  const hits = (moneyRate.get(ip) ?? []).filter((t) => t > now - 60_000);
  if (hits.length >= limit) return true;
  hits.push(now);
  moneyRate.set(ip, hits);
  // Audit v4 (W4-13): prune like clickRateLimited does — entries
  // previously accumulated forever within an isolate.
  if (moneyRate.size > 5000) {
    for (const [k, v] of moneyRate) {
      if (v.length === 0 || v[v.length - 1] < now - 60_000) moneyRate.delete(k);
    }
  }
  return false;
}

const NP_DEPOSIT_SUCCESS_URL = 'https://affilayer.com/app/advertiser/billing?deposit=success';
const NP_DEPOSIT_CANCEL_URL = 'https://affilayer.com/app/advertiser/billing?deposit=cancelled';

/** POST /api/payments/deposits — advertiser creates a USD deposit invoice. */
async function handleCreateDeposit(request: Request, env: Env): Promise<Response> {
  const np = npClient(env);
  if (!np) return json({ error: 'payments not configured' }, 503);
  if (moneyRateLimited(clientIp(request))) return json({ error: 'rate limited' }, 429);
  const auth = await requireUser(request, env);
  if (auth instanceof Response) return auth;
  const sb = supabaseClient(env);
  if (!sb) return json({ error: 'supabase not configured' }, 500);

  let body: { amount_usd?: unknown } = {};
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return json({ error: 'Invalid JSON' }, 400);
  }
  const amount = typeof body.amount_usd === 'number' ? body.amount_usd : Number.NaN;
  if (!Number.isFinite(amount) || amount < MIN_DEPOSIT_USD || amount > MAX_DEPOSIT_USD) {
    return json(
      { error: `amount_usd must be between ${MIN_DEPOSIT_USD} and ${MAX_DEPOSIT_USD}` },
      400,
    );
  }

  const orderId = `dep_${crypto.randomUUID()}`;
  let invoice;
  try {
    invoice = await np.createInvoice({
      amountUsd: amount,
      orderId,
      successUrl: NP_DEPOSIT_SUCCESS_URL,
      cancelUrl: NP_DEPOSIT_CANCEL_URL,
    });
  } catch (err) {
    return json({ error: err instanceof Error ? err.message : 'NOWPayments error' }, 502);
  }
  if (!invoice.invoice_url) return json({ error: 'NOWPayments returned no invoice_url' }, 502);

  try {
    const depositId = await supabaseRpc<string>(sb, 'np_create_deposit', {
      p_advertiser_id: auth.user.id,
      p_amount_usd: amount,
      p_np_payment_id: null,
      p_np_invoice_id: invoice.id ?? null,
      p_pay_address: null,
      p_pay_amount: null,
      p_pay_currency: null,
      p_order_id: orderId,
    }, auth.jwt);
    return json(
      { ok: true, deposit_id: depositId, order_id: orderId, invoice_url: invoice.invoice_url },
      201,
    );
  } catch (err) {
    // The invoice exists at NOWPayments but has no deposit row — the IPN
    // will arrive with an unknown order_id and be logged for manual
    // reconciliation. Never fail the advertiser's checkout for this.
    console.error('np_create_deposit failed after invoice creation:', err, { orderId });
    return json(
      { ok: true, order_id: orderId, invoice_url: invoice.invoice_url, deposit_recorded: false },
      201,
    );
  }
}

/** POST /api/ipn/nowpayments — NOWPayments IPN (public).
 *  The body is UNTRUSTED: it only wakes us up. Every status is re-fetched
 *  from the NOWPayments API with the API key before any DB write. */
async function handleIpn(request: Request, env: Env): Promise<Response> {
  const np = npClient(env);
  if (!np) return json({ error: 'payments not configured' }, 503);
  const sb = supabaseClient(env);
  if (!sb) return json({ error: 'supabase not configured' }, 500);
  // Audit v4 (W4-02 / v3 M-06): the IPN handler had no rate-limit
  // call, so an unauthenticated caller could make the Worker burn
  // NOWPayments API re-fetches at line rate. The limit is generous
  // (legit IPNs are sparse and NOWPayments retries on non-2xx, so a
  // shed burst is retried later, never lost).
  if (moneyRateLimited(clientIp(request), 120)) return json({ error: 'rate limited' }, 429);

  let body: unknown = null;
  try {
    body = await request.json();
  } catch {
    return json({ error: 'Invalid JSON' }, 400);
  }
  const parsed = parseIpn(body);

  try {
    if (parsed.kind === 'payment' && parsed.paymentId) {
      const payment = await np.getPayment(parsed.paymentId);
      const status = payment.payment_status;
      if (!NP_TERMINAL_PAYMENT_STATUSES.has(status)) {
        return json({ ok: true, ignored: `payment status ${status} is not terminal` });
      }
      const orderId = payment.order_id ?? parsed.orderId;
      if (!orderId) {
        console.error('NOWPayments IPN: payment has no order_id', { payment: payment.payment_id });
        return json({ ok: true, ignored: 'payment has no order_id' });
      }
      const result = await supabaseRpc<string>(sb, 'np_confirm_deposit', {
        p_order_id: orderId,
        p_proof: await np.proof(orderId),
        p_status: status,
        p_actually_paid: payment.actually_paid ?? null,
        p_outcome_amount: payment.outcome_amount ?? null,
        p_outcome_currency: payment.outcome_currency ?? null,
        p_np_payment_id: String(payment.payment_id),
      });
      return json({ ok: true, deposit: result, status });
    }

    if (parsed.kind === 'payout' && parsed.batchId) {
      const batch = await np.getPayout(parsed.batchId);
      const status = String(batch.status ?? '');
      if (!status) return json({ ok: true, ignored: 'payout has no status' });
      const result = await supabaseRpc<string>(sb, 'np_sync_payout_status', {
        p_batch_id: String(batch.id ?? parsed.batchId),
        p_proof: await np.proof(String(batch.id ?? parsed.batchId)),
        p_status: status,
      });
      return json({ ok: true, payout: result, status });
    }

    console.error('NOWPayments IPN: unrecognized body', JSON.stringify(body).slice(0, 500));
    return json({ ok: true, ignored: 'unrecognized IPN body' });
  } catch (err) {
    console.error('NOWPayments IPN handling failed:', err);
    return json({ error: err instanceof Error ? err.message : 'IPN handling failed' }, 502);
  }
}

interface PayoutRequestRow {
  id: string;
  affiliate_id: string;
  amount: number;
  currency: string;
  status: string;
}

interface AffiliateWalletRow {
  profile_id: string;
  affiliate_code: string | null;
  payout_address: string | null;
  payout_currency: string | null;
}

/** POST /api/payouts/execute — admin: pay an approved payout request via
 *  NOWPayments. Preflights balance/address/fee, creates the batch, records
 *  it, and auto-verifies with TOTP when configured. */
async function handleExecutePayout(request: Request, env: Env): Promise<Response> {
  const np = npClient(env);
  if (!np) return json({ error: 'payments not configured' }, 503);
  if (moneyRateLimited(clientIp(request))) return json({ error: 'rate limited' }, 429);
  const auth = await requireAdmin(request, env);
  if (auth instanceof Response) return auth;
  const sb = supabaseClient(env);
  if (!sb) return json({ error: 'supabase not configured' }, 500);

  let body: { payout_request_id?: unknown } = {};
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return json({ error: 'Invalid JSON' }, 400);
  }
  const requestId = typeof body.payout_request_id === 'string' ? body.payout_request_id : '';
  if (!requestId) return json({ error: 'payout_request_id is required' }, 400);

  // Double-create guard (audit 4 Dec 2026): the external batch is
  // created before np_record_payout's active-payout check runs, so a
  // concurrent execute could mint an orphan batch. Refuse a second
  // in-flight execution for the same request in this isolate; the
  // pre-create DB check below covers already-recorded batches. The
  // cross-isolate claim-before-create fix is DB-side (proposal file).
  const releasePayout = tryAcquirePayoutExecution(requestId);
  if (!releasePayout) {
    return json({ error: 'payout execution already in progress for this request' }, 409);
  }
  try {
  try {
    const rows = await supabaseSelect<PayoutRequestRow>(
      sb,
      'payout_requests',
      `select=id,affiliate_id,amount,currency,status&id=eq.${encodeURIComponent(requestId)}`,
      auth.jwt,
    );
    const payout = rows[0];
    if (!payout) return json({ error: 'payout request not found' }, 404);
    if (payout.status !== 'approved') {
      return json({ error: `payout request is ${payout.status}, only approved can be paid` }, 409);
    }

    const wallets = await supabaseSelect<AffiliateWalletRow>(
      sb,
      'affiliate_profiles',
      `select=profile_id,affiliate_code,payout_address,payout_currency&profile_id=eq.${encodeURIComponent(payout.affiliate_id)}`,
      auth.jwt,
    );
    const wallet = wallets[0];
    // The house affiliate's commissions are never paid out: a house payout
    // request cannot be created (migration 016 rejects it at the DB), and
    // the executor refuses one even if it somehow exists — so a wallet
    // added to the house profile later cannot make it payable.
    if (wallet?.affiliate_code === HOUSE_AFFILIATE_CODE) {
      return json({ error: 'house affiliate payouts are disabled' }, 403);
    }
    const address = wallet?.payout_address ?? null;
    const currency = wallet?.payout_currency || DEFAULT_PAYOUT_CURRENCY;
    // H-03 (026): the ledger is USD-only and payouts go out as USDT
    // TRC20. The wallet currency is affiliate-controlled (RLS
    // update-own), so never pay it verbatim — reject anything outside
    // the allowlist before any money moves. (The DB CHECK on
    // affiliate_profiles.payout_currency backstops the save path.)
    if (!(ALLOWED_PAYOUT_CURRENCIES as readonly string[]).includes(currency)) {
      return json({ error: `payout currency ${currency} is not supported (only usdttrc20)` }, 422);
    }
    if (!address) {
      return json({ error: 'affiliate has no payout wallet address on file' }, 422);
    }

    // Preflight: address valid, custody funded, fee known.
    await np.validateAddress(address, currency);
    const balances = await np.getBalance();
    const available = balances[currency]?.amount ?? 0;
    if (available < payout.amount) {
      return json(
        { error: `NOWPayments custody holds ${available} ${currency}, need ${payout.amount}` },
        422,
      );
    }
    let fee: number | null = null;
    try {
      const feeRes = (await np.estimatePayoutFee(currency, payout.amount)) as {
        fee?: number;
        network_fee?: number;
      };
      fee = feeRes.fee ?? feeRes.network_fee ?? null;
    } catch {
      fee = null; // Fee estimate is best-effort; creation still reports the fee.
    }

    // Pre-create active-payout check (audit 4 Dec 2026): mirror
    // np_record_payout's rule BEFORE minting an external batch, so an
    // already-recorded active payout never spawns an orphan batch.
    // Fail closed: if this read throws, no batch is created.
    const existingPayouts = await supabaseSelect<{ status: string | null }>(
      sb,
      'np_payouts',
      `select=status&payout_request_id=eq.${encodeURIComponent(payout.id)}`,
      auth.jwt,
    );
    if (hasActiveNpPayout(existingPayouts)) {
      return json({ error: 'payout request already has an active NOWPayments payout' }, 409);
    }

    const batch = await np.createPayout({ address, currency, amount: payout.amount });
    // Audit v4 (W4-10): guard the raw id BEFORE String() — String(undefined)
    // is the truthy string "undefined", so the old order could never fire
    // and a malformed NOWPayments response would have been recorded with
    // batch_id "undefined".
    const batchId = batch.id ? String(batch.id) : '';
    const withdrawalId =
      batch.withdrawals && batch.withdrawals[0]?.id ? String(batch.withdrawals[0].id) : null;
    if (!batchId) return json({ error: 'NOWPayments returned no payout batch id' }, 502);

    await supabaseRpc(sb, 'np_record_payout', {
      p_request_id: payout.id,
      p_batch_id: batchId,
      p_withdrawal_id: withdrawalId,
      p_address: address,
      p_currency: currency,
      p_amount: payout.amount,
      p_fee: fee,
      p_actor: auth.user.id,
    }, auth.jwt);

    // Verify: TOTP auto-verify when configured, else leave awaiting_2fa.
    if (np.hasTotp) {
      try {
        await np.verifyPayout(batchId, await np.totpNow());
        await supabaseRpc(sb, 'np_verify_payout', {
          p_batch_id: batchId,
          p_actor: auth.user.id,
        }, auth.jwt);
        return json({
          ok: true, batch_id: batchId, status: 'verified',
          amount: payout.amount, currency, fee, auto_verified: true,
        });
      } catch (err) {
        console.error('NOWPayments payout auto-verify failed:', err, { batchId });
        await supabaseRpc(sb, 'np_sync_payout_status', {
          p_batch_id: batchId,
          p_proof: await np.proof(batchId),
          p_status: 'WAITING',
        });
        return json({
          ok: true, batch_id: batchId, status: 'awaiting_2fa',
          amount: payout.amount, currency, fee, auto_verified: false,
          verify_error: err instanceof Error ? err.message : 'verify failed',
        });
      }
    }

    await supabaseRpc(sb, 'np_sync_payout_status', {
      p_batch_id: batchId,
      p_proof: await np.proof(batchId),
      p_status: 'WAITING',
    });
    return json({
      ok: true, batch_id: batchId, status: 'awaiting_2fa',
      amount: payout.amount, currency, fee, auto_verified: false,
    });
  } catch (err) {
    if (err instanceof NpError) return json({ error: err.message }, err.status ?? 502);
    return json({ error: err instanceof Error ? err.message : 'payout failed' }, 502);
  }
  } finally {
    releasePayout();
  }
}

/** POST /api/payouts/:batchId/verify — admin: verify with a pasted 2FA code. */
async function handleVerifyPayout(
  request: Request,
  env: Env,
  batchId: string,
): Promise<Response> {
  const np = npClient(env);
  if (!np) return json({ error: 'payments not configured' }, 503);
  // Audit v4 (W4-07): the 6-digit verify code endpoint had no attempt
  // limit. Admin-gated, but a leaked admin token should not get
  // unlimited guesses forwarded to NOWPayments.
  if (moneyRateLimited(clientIp(request), 10)) return json({ error: 'rate limited' }, 429);
  const auth = await requireAdmin(request, env);
  if (auth instanceof Response) return auth;
  const sb = supabaseClient(env);
  if (!sb) return json({ error: 'supabase not configured' }, 500);

  let body: { code?: unknown } = {};
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return json({ error: 'Invalid JSON' }, 400);
  }
  const code = typeof body.code === 'string' ? body.code.trim() : '';
  if (!/^\d{6}$/.test(code)) return json({ error: 'code must be 6 digits' }, 400);

  try {
    await np.verifyPayout(batchId, code);
  } catch (err) {
    return json(
      { error: err instanceof Error ? err.message : 'verify failed' },
      err instanceof NpError ? (err.status ?? 502) : 502,
    );
  }
  try {
    await supabaseRpc(sb, 'np_verify_payout', { p_batch_id: batchId, p_actor: auth.user.id }, auth.jwt);
  } catch {
    // Batch may already be verified (e.g. TOTP ran first) — not fatal.
  }
  return json({ ok: true, batch_id: batchId, status: 'verified' });
}

/** GET /api/payouts/:batchId/status — admin: re-fetch + sync (settles on FINISHED). */
async function handlePayoutStatus(
  request: Request,
  env: Env,
  batchId: string,
): Promise<Response> {
  const np = npClient(env);
  if (!np) return json({ error: 'payments not configured' }, 503);
  if (moneyRateLimited(clientIp(request))) return json({ error: 'rate limited' }, 429);
  const auth = await requireAdmin(request, env);
  if (auth instanceof Response) return auth;
  const sb = supabaseClient(env);
  if (!sb) return json({ error: 'supabase not configured' }, 500);

  try {
    const batch = await np.getPayout(batchId);
    const status = String(batch.status ?? '');
    const synced = await supabaseRpc<string>(sb, 'np_sync_payout_status', {
      p_batch_id: batchId,
      p_proof: await np.proof(batchId),
      p_status: status,
    });
    return json({ ok: true, batch_id: batchId, status: synced, nowpayments_status: status });
  } catch (err) {
    return json(
      { error: err instanceof Error ? err.message : 'status check failed' },
      err instanceof NpError ? (err.status ?? 502) : 502,
    );
  }
}

/** GET /api/payments/balance — admin: NOWPayments custody balances. */
async function handleCustodyBalance(request: Request, env: Env): Promise<Response> {
  const np = npClient(env);
  if (!np) return json({ error: 'payments not configured' }, 503);
  if (moneyRateLimited(clientIp(request))) return json({ error: 'rate limited' }, 429);
  const auth = await requireAdmin(request, env);
  if (auth instanceof Response) return auth;
  try {
    const balances = await np.getBalance();
    return json({ ok: true, balances });
  } catch (err) {
    return json(
      { error: err instanceof Error ? err.message : 'balance check failed' },
      err instanceof NpError ? (err.status ?? 502) : 502,
    );
  }
}

/** POST /api/payments/validate-address — signed-in user: validate a payout
 *  wallet address with NOWPayments before saving it. */
async function handleValidateAddress(request: Request, env: Env): Promise<Response> {
  const np = npClient(env);
  if (!np) return json({ error: 'payments not configured' }, 503);
  if (moneyRateLimited(clientIp(request))) return json({ error: 'rate limited' }, 429);
  const auth = await requireUser(request, env);
  if (auth instanceof Response) return auth;

  let body: { address?: unknown; currency?: unknown } = {};
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return json({ error: 'Invalid JSON' }, 400);
  }
  const address = typeof body.address === 'string' ? body.address.trim() : '';
  const currency =
    typeof body.currency === 'string' && body.currency
      ? body.currency
      : DEFAULT_PAYOUT_CURRENCY;
  if (!address) return json({ error: 'address is required' }, 400);
  // Audit v4 (W4-11): the currency was forwarded to NOWPayments
  // verbatim. Payouts only ever settle in ALLOWED_PAYOUT_CURRENCIES,
  // so validating any other currency is a free oracle + unmetered
  // outbound API use.
  if (!(ALLOWED_PAYOUT_CURRENCIES as readonly string[]).includes(currency)) {
    return json({ error: `currency ${currency} is not supported (only usdttrc20)` }, 422);
  }
  try {
    await np.validateAddress(address, currency);
    return json({ ok: true, valid: true, address, currency });
  } catch (err) {
    return json(
      { ok: false, valid: false, error: err instanceof Error ? err.message : 'invalid address' },
      422,
    );
  }
}

/**
 * POST /api/team/invite — parent invites one email to their team
 * (design §2a steps 2–4, §5 last paragraph).
 *
 * 1. Verify the caller's Supabase JWT (verifyUserJwt via requireUser).
 * 2. Call the SECURITY DEFINER RPC create_team_invite(p_email) with the
 *    caller's JWT forwarded, so auth.uid() inside the RPC is the parent.
 *    The RPC enforces approved-affiliate / no-parent / valid-email /
 *    not-self / no-live-duplicate / team-size-cap and returns
 *    { invite_id, token, invite_url }.
 * 3. Send the invite email via Resend (from AffiLayer
 *    <support@affilayer.com>). Email failure is NEVER fatal: the invite
 *    row already exists and the response carries the copyable invite
 *    URL, so the parent can share the link directly. Same when the
 *    Resend key is not configured yet — the route still deploys and
 *    still returns the URL, with a note instead of an error.
 *
 * Errors: 401 missing/invalid JWT, 400 bad email, RPC rejections
 * surfaced as 400/403 with the RPC's message (never a 500 for an
 * expected failure).
 */
const TEAM_INVITE_URL_BASE = 'https://affilayer.com/register?team=';
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

interface TeamInviteResult {
  invite_id?: string;
  token?: string;
  invite_url?: string;
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** Map a supabaseRpc throw to a response. PostgREST surfaces a Postgres
 *  RAISE as 400 with a JSON body ({ message }) and RLS /
 *  insufficient_privilege as 403 — both pass through with the RPC's
 *  own message. Anything else (transport failure, upstream 5xx) is a
 *  502, never a 500 for an expected RPC rejection. */
function teamInviteRpcError(err: unknown): Response {
  const msg = err instanceof Error ? err.message : String(err ?? '');
  const m = msg.match(/supabase rpc \S+ failed: (\d{3})\s?([\s\S]*)$/);
  if (m) {
    const status = Number(m[1]);
    let detail = (m[2] ?? '').trim();
    try {
      const parsed = JSON.parse(detail) as { message?: string };
      if (parsed?.message) detail = parsed.message;
    } catch {
      // Not JSON — keep the raw text.
    }
    const mapped = status === 400 || status === 403 || status === 404 || status === 409 ? status : 502;
    return json({ error: detail || 'invite failed' }, mapped);
  }
  return json({ error: msg || 'invite failed' }, 502);
}

/** Best-effort Resend send. Returns true only on a 2xx. Failures are
 *  logged, never thrown — the caller still gets the invite URL. */
async function sendTeamInviteEmail(
  apiKey: string,
  to: string,
  inviterName: string,
  inviteUrl: string,
): Promise<boolean> {
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: 'AffiLayer <support@affilayer.com>',
        to: [to],
        subject: `${inviterName} invited you to join their team on AffiLayer`,
        html:
          `<p>${escapeHtml(inviterName)} invited you to join their team on AffiLayer.</p>` +
          `<p>Accept the invite here: <a href="${escapeHtml(inviteUrl)}">${escapeHtml(inviteUrl)}</a></p>` +
          `<p>The invite expires in 7 days. If you already have an AffiLayer account, sign in and accept it from your dashboard.</p>`,
        text:
          `${inviterName} invited you to join their team on AffiLayer.\n\n` +
          `Accept the invite here: ${inviteUrl}\n\n` +
          `The invite expires in 7 days. If you already have an AffiLayer account, sign in and accept it from your dashboard.`,
      }),
    });
    if (!res.ok) {
      console.error('team invite email failed:', res.status, (await res.text().catch(() => '')).slice(0, 200));
    }
    return res.ok;
  } catch (err) {
    console.error('team invite email failed:', err);
    return false;
  }
}

async function handleTeamInvite(request: Request, env: Env): Promise<Response> {
  if (moneyRateLimited(clientIp(request))) return json({ error: 'rate limited' }, 429);
  const auth = await requireUser(request, env);
  if (auth instanceof Response) return auth;
  const sb = supabaseClient(env);
  if (!sb) return json({ error: 'supabase not configured' }, 500);

  let body: { email?: unknown } = {};
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return json({ error: 'Invalid JSON' }, 400);
  }
  const email = typeof body.email === 'string' ? body.email.trim() : '';
  if (!email || email.length > 254 || !EMAIL_RE.test(email)) {
    return json({ error: 'a valid email address is required' }, 400);
  }
  // The RPC enforces this too; the local check gives the same 400
  // without a round-trip when the caller's email is known.
  if (auth.user.email && email.toLowerCase() === auth.user.email.toLowerCase()) {
    return json({ error: 'you cannot invite yourself' }, 400);
  }

  let invite: TeamInviteResult;
  try {
    const raw = await supabaseRpc<TeamInviteResult | TeamInviteResult[]>(
      sb,
      'create_team_invite',
      { p_email: email },
      auth.jwt,
    );
    invite = Array.isArray(raw) ? raw[0] : raw;
  } catch (err) {
    return teamInviteRpcError(err);
  }
  const inviteUrl = invite?.invite_url ?? (invite?.token ? `${TEAM_INVITE_URL_BASE}${invite.token}` : '');
  if (!inviteUrl) {
    return json({ error: 'invite created but no invite URL was returned' }, 502);
  }

  // Parent display name for the subject: full_name when set, else the
  // caller's email. Best-effort — a lookup failure falls back to email.
  let inviterName = auth.user.email ?? 'An AffiLayer affiliate';
  try {
    const rows = await supabaseSelect<{ full_name: string | null }>(
      sb,
      'profiles',
      `select=full_name&id=eq.${encodeURIComponent(auth.user.id)}&limit=1`,
      auth.jwt,
    );
    const name = rows[0]?.full_name?.trim();
    if (name) inviterName = name;
  } catch {
    // Keep the email fallback.
  }

  const resendKey = env.RESEND_TEAM_INVITE_KEY;
  if (!resendKey) {
    return json(
      {
        ok: true,
        invite_id: invite.invite_id ?? null,
        invite_url: inviteUrl,
        email_sent: false,
        email_note: 'email not sent — key not configured',
      },
      201,
    );
  }
  const sent = await sendTeamInviteEmail(resendKey, email, inviterName, inviteUrl);
  return json(
    sent
      ? { ok: true, invite_id: invite.invite_id ?? null, invite_url: inviteUrl, email_sent: true }
      : {
          ok: true,
          invite_id: invite.invite_id ?? null,
          invite_url: inviteUrl,
          email_sent: false,
          email_note: 'email failed to send — share the invite link directly',
        },
    201,
  );
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    // Every response leaves with the security headers (H-07), and an
    // unexpected throw becomes a JSON 500 with headers instead of the
    // runtime's bare 500. The 022 rejections in handleConversion are
    // mapped to 403 there, not here.
    const url = new URL(request.url);
    const origin = corsOrigin(request);
    const isApi = url.pathname.startsWith('/api/');
    // Browser preflight for the /api/* routes the dashboard calls.
    if (request.method === 'OPTIONS' && isApi && origin) {
      return withSecurityHeaders(corsPreflight(origin));
    }
    try {
      const res = withSecurityHeaders(await handleRequest(request, env));
      return origin && isApi ? withCors(res, origin) : res;
    } catch (err) {
      console.error('worker fetch failed:', err);
      const res = withSecurityHeaders(json({ error: 'internal error' }, 500));
      return origin && isApi ? withCors(res, origin) : res;
    }
  },
};

async function handleRequest(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    const path = url.pathname;

    if (request.method === 'GET' && path === '/health') {
      return json({ ok: true });
    }

    // GET /c/:affiliateCode/:offerId -> 302 to landing URL
    const clickMatch = path.match(/^\/c\/([^/]+)\/([^/]+)$/);
    if (request.method === 'GET' && clickMatch) {
      if (clickRateLimited(clientIp(request))) return json({ error: 'rate limited' }, 429);
      const [, affiliateCode, offerId] = clickMatch;
      const store = getStore(env);
      const offer = await store.getOffer(decodeURIComponent(offerId));
      if (!offer) return json({ error: 'offer not found' }, 404);
      // Paused (or draft/ended) offers never redirect: a paused offer must
      // not keep collecting clicks (R24 — demo-offer-3 was 'paused' yet 302'd).
      // SmartLink already excludes non-active offers via isOfferEligible in
      // smartlinkPick; this is the direct-link equivalent.
      if (offer.status !== 'active') return json({ error: 'offer not found' }, 404);
      // H-08 geo/device enforcement: country is cf-ipcountry only and
      // device is parsed from the User-Agent — never the spoofable
      // ?country= / ?device= query params. An ineligible visitor gets
      // the same 404 a paused/unknown offer gets, and no click is
      // recorded. countries=[] (the live offer) means unrestricted.
      // No traffic-source check here: there is no trustworthy header
      // for it, and a spoofable ?source= must not decide eligibility.
      if (!isOfferEligible(offer, { country: geoFrom(request), device: deviceFrom(request) })) {
        return json({ error: 'offer not found' }, 404);
      }
      const click = recordClickFields(request, url, decodeURIComponent(affiliateCode), decodeURIComponent(offerId));
      // A 022 rejection (unknown code -> 404, not approved -> 403,
      // cap reached -> 409) answers instead of redirecting; a transient
      // write failure still redirects.
      const rejected = await recordClickOrReject(store, click);
      if (rejected) return rejected;
      return new Response(null, {
        status: 302,
        // Phase 3.4: plant the click cookie so the pixel fallback can
        // recover the click identity where the ID itself is stripped.
        headers: { Location: redirectLocation(offer, click.clickId, click.affiliateCode), 'Set-Cookie': affClickCookie(click.clickId) },
      });
    }

    // GET /s/:smartlinkCode -> deterministic pick, 302
    const smartMatch = path.match(/^\/s\/([^/]+)$/);
    if (request.method === 'GET' && smartMatch) {
      if (clickRateLimited(clientIp(request))) return json({ error: 'rate limited' }, 429);
      const [, smartlinkCode] = smartMatch;
      const code = decodeURIComponent(smartlinkCode);
      // M-08: SmartLink codes were never validated — any /s/<anything>
      // 302'd, deterministically to demo-offer-1 in production. In demo
      // mode (no Supabase) the code must be a known demo code, else 404.
      // In Supabase mode the code is looked up in the smartlinks table
      // (migration 027) below; unknown codes 404. The pick is
      // real-offers-only because demo offers are stripped from
      // SupabaseStore (see supabase-store.ts).
      let pinnedOfferId: string | null = null;
      // 033: a code carrying a vertical only rotates offers of that
      // vertical — the gambling chain must never pick a VPN, dating
      // or other offer. NULL keeps the old whole-pool behaviour.
      let smartlinkVertical: string | null = null;
      if (!env.SUPABASE_URL || !env.SUPABASE_ANON_KEY) {
        if (!isDemoSmartlinkCode(code)) return json({ error: 'smartlink not found' }, 404);
      } else {
        // P1-12 (migration 027): Supabase mode now has a per-code
        // registry. Unknown codes 404 with the same error shape as
        // demo mode. The anon key can only see ACTIVE rows (RLS), so
        // any row returned is a valid code; a lookup failure fails
        // closed. offer_id NULL means the code is not pinned to one
        // offer and the existing pick flow runs unchanged.
        const sb = supabaseClient(env);
        let rows: { code: string; offer_id: string | null; vertical: string | null }[] | null = null;
        try {
          rows = sb
            ? await supabaseSelect<{ code: string; offer_id: string | null; vertical: string | null }>(
                sb,
                'smartlinks',
                `select=code,offer_id,vertical&code=eq.${encodeURIComponent(code)}&limit=1`,
                sb.anonKey,
              )
            : null;
        } catch {
          rows = null;
        }
        if (!rows || rows.length === 0) return json({ error: 'smartlink not found' }, 404);
        pinnedOfferId = rows[0].offer_id;
        smartlinkVertical = rows[0].vertical ?? null;
      }
      const store = getStore(env);
      const allOffers = await store.listOffers();
      let offers = pinnedOfferId ? allOffers.filter((o) => o.id === pinnedOfferId) : allOffers;
      if (smartlinkVertical) offers = offers.filter((o) => o.vertical === smartlinkVertical);
      // H-06: enforce per-offer click caps at the edge, in the same
      // windows migration 022 enforces in the record RPC (UTC calendar
      // day for daily_cap, UTC calendar month for monthly_cap, which
      // mapOffer exposes as capDaily / capTotal). The store has no
      // windowed list, so the counts are derived here from the clicks'
      // createdAt. listClicks returns the 1000 most recent clicks, so
      // the counts are exact while volume stays below that. The RPC
      // remains the authority: a stale edge count can only
      // under-filter, and the fallback loop below covers that.
      // (The old code filtered on `o.cap`, which mapOffer never sets,
      // so capped offers passed the filter, won the pick, and the RPC
      // 409'd with no fallback — one capped offer bricked all
      // SmartLink traffic.)
      const clicks = await store.listClicks();
      const now = new Date();
      const dayStart = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
      const monthStart = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1);
      const clicksTodayByOffer = new Map<string, number>();
      const clicksMonthByOffer = new Map<string, number>();
      const clicksTotalByOffer = new Map<string, number>();
      for (const c of clicks) {
        clicksTotalByOffer.set(c.offerId, (clicksTotalByOffer.get(c.offerId) ?? 0) + 1);
        const t = Date.parse(c.createdAt);
        if (Number.isNaN(t)) continue;
        if (t >= dayStart) clicksTodayByOffer.set(c.offerId, (clicksTodayByOffer.get(c.offerId) ?? 0) + 1);
        if (t >= monthStart) clicksMonthByOffer.set(c.offerId, (clicksMonthByOffer.get(c.offerId) ?? 0) + 1);
      }
      const uncapped = offers.filter((o) => {
        if (o.capDaily != null && (clicksTodayByOffer.get(o.id) ?? 0) >= o.capDaily) return false;
        if (o.capTotal != null && (clicksMonthByOffer.get(o.id) ?? 0) >= o.capTotal) return false;
        if (o.cap !== undefined && (clicksTotalByOffer.get(o.id) ?? 0) >= o.cap) return false;
        return true;
      });
      // H-08: the pick uses cf-ipcountry and the User-Agent only.
      // ?country= / ?device= must never steer it (live proof: ?country=FR
      // excluded demo-offer-1). ?source= is not passed either — there is
      // no trustworthy header for traffic source, so it cannot decide
      // eligibility; it is still recorded on the click as metadata.
      const ranked = smartlinkRank(uncapped, {
        country: geoFrom(request),
        device: deviceFrom(request),
      });
      if (ranked.length === 0) return json({ error: 'no eligible offer' }, 404);
      const affiliateCode = url.searchParams.get('affiliate_code') ?? 'smartlink';
      // H-06 fallback: the edge counts can be stale (or a cap can be
      // hit between the check and the record), and the record RPC is
      // the authority — when it rejects a pick with 409 'offer cap
      // reached', fall through to the next eligible offer instead of
      // 409ing the visitor. A capped top-pick must never brick
      // SmartLink traffic. Affiliate-level rejections (404 unknown
      // code, 403 not approved) do not depend on the offer, so they
      // return immediately.
      let lastCapRejection: Response | null = null;
      for (const picked of ranked) {
        const click = recordClickFields(request, url, affiliateCode, picked.id, {
          smartlink: true,
          smartlinkCode: code,
        });
        // A 022 rejection (unknown code -> 404, not approved -> 403,
        // cap reached -> 409) answers instead of redirecting; a transient
        // write failure still redirects.
        const rejected = await recordClickOrReject(store, click);
        if (!rejected) {
          return new Response(null, {
            status: 302,
            // Phase 3.4: plant the click cookie (see /c/ above).
            headers: { Location: redirectLocation(picked, click.clickId, click.affiliateCode), 'Set-Cookie': affClickCookie(click.clickId) },
          });
        }
        if (rejected.status === 409) {
          lastCapRejection = rejected;
          continue;
        }
        return rejected;
      }
      // Every eligible offer was cap-rejected: the caps really are hit.
      return lastCapRejection ?? json({ error: 'no eligible offer' }, 404);
    }

    // POST /conversion (HMAC-signed JSON)
    if (request.method === 'POST' && path === '/conversion') {
      return handleConversion(request, env);
    }

    // GET /px — pixel fallback (Phase 3.4): 1x1 GIF, click identity
    // from the aff_click cookie when no click_id survives the hop.
    if (request.method === 'GET' && path === '/px') {
      return handlePixel(request, env, url);
    }

    // POST /api/postbacks/test — fire one saved alert with test values (Phase 3.2)
    if (request.method === 'POST' && path === '/api/postbacks/test') {
      return handlePostbackTest(request, env);
    }

    // POST /api/postbacks/fire — admin: fire alerts for an approved conversion (Phase 3.1)
    if (request.method === 'POST' && path === '/api/postbacks/fire') {
      return handlePostbackFire(request, env);
    }

    // GET /api/v1/offers + /api/v1/stats — public API, key auth (Phase 3.5)
    if (request.method === 'GET' && path === '/api/v1/offers') {
      return handlePublicApiOffers(request, env, url);
    }
    if (request.method === 'GET' && path === '/api/v1/stats') {
      return handlePublicApiStats(request, env, url);
    }

    // GET /api/postbacks/cpalead — CPAlead S2S postback receiver
    if (request.method === 'GET' && path === '/api/postbacks/cpalead') {
      return handleCpaleadPostback(request, env, url);
    }

    // GET /api/postbacks/lospollos — LosPollos S2S postback receiver
    if (request.method === 'GET' && path === '/api/postbacks/lospollos') {
      return handleLospollosPostback(request, env, url);
    }

    // GET /api/postbacks/mobidea — Mobidea S2S postback receiver.
    // DORMANT until activation (no Mobidea offer active, no postback
    // URL registered, no live-traffic E2E). Gate probes (403/404/422)
    // are the only live checks until then.
    if (request.method === 'GET' && path === '/api/postbacks/mobidea') {
      return handleMobideaPostback(request, env, url);
    }

    // GET /api/stats — operator only
    if (request.method === 'GET' && path === '/api/stats') {
      if (!isOperator(request, env)) return json({ error: 'unauthorized' }, 401);
      return handleStats(url, env);
    }

    // GET /api/clicks/:clickId — operator only
    const lookupMatch = path.match(/^\/api\/clicks\/([^/]+)$/);
    if (request.method === 'GET' && lookupMatch) {
      if (!isOperator(request, env)) return json({ error: 'unauthorized' }, 401);
      const store = getStore(env);
      const click = await store.getClick(decodeURIComponent(lookupMatch[1]));
      if (!click) return json({ error: 'click not found' }, 404);
      const conversions = await store.listConversions();
      const conversion = conversions.find((c) => c.clickId === click.clickId);
      return json({ click, conversion: conversion ?? null });
    }

    // NOWPayments all-rounder (migration 010)
    if (request.method === 'POST' && path === '/api/payments/deposits') {
      return handleCreateDeposit(request, env);
    }
    if (request.method === 'POST' && path === '/api/ipn/nowpayments') {
      return handleIpn(request, env);
    }
    if (request.method === 'POST' && path === '/api/payouts/execute') {
      return handleExecutePayout(request, env);
    }
    const verifyMatch = path.match(/^\/api\/payouts\/([^/]+)\/verify$/);
    if (request.method === 'POST' && verifyMatch) {
      return handleVerifyPayout(request, env, decodeURIComponent(verifyMatch[1]));
    }
    const payoutStatusMatch = path.match(/^\/api\/payouts\/([^/]+)\/status$/);
    if (request.method === 'GET' && payoutStatusMatch) {
      return handlePayoutStatus(request, env, decodeURIComponent(payoutStatusMatch[1]));
    }
    if (request.method === 'GET' && path === '/api/payments/balance') {
      return handleCustodyBalance(request, env);
    }
    if (request.method === 'POST' && path === '/api/payments/validate-address') {
      return handleValidateAddress(request, env);
    }
    if (request.method === 'POST' && path === '/api/team/invite') {
      return handleTeamInvite(request, env);
    }

    return json({ error: 'not found' }, 404);
}
