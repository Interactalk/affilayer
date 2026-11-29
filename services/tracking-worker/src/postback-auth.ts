/**
 * Postback authentication + payout resolution (audit 29 Nov 2026,
 * C1 / H1 / H2 / M10).
 *
 * Before this module, one shared POSTBACK_SECRET signed every
 * advertiser's conversions (POST /conversion, GET /px) AND was the
 * fallback ?secret= for every network receiver (CPAlead, LosPollos,
 * Mobidea), and the signed body chose the payout. Anyone holding the
 * key — every advertiser, and anyone who saw the LosPollos postback URL
 * — could mint a conversion for ANY click on ANY offer at up to $10,000.
 *
 * Now:
 *  - Advertiser conversions are verified with a key scoped to the
 *    offer's owner: ADVERTISER_POSTBACK_SECRETS is a JSON object
 *    (wrangler secret) mapping either `offer:<offer uuid>` or an
 *    advertiser profile id (offers.advertiser_id) to that party's own
 *    HMAC key. A key only ever verifies conversions for its own offers.
 *  - Network receivers accept only their dedicated secret
 *    (CPALEAD_/LOSPOLLOS_/MOBIDEA_POSTBACK_SECRET). Source IP alone is
 *    never enough.
 *  - The legacy shared POSTBACK_SECRET is accepted ONLY while
 *    ALLOW_LEGACY_POSTBACK_SECRET === 'true' (default off), as a
 *    time-boxed migration aid. Every legacy acceptance is logged.
 *  - For fixed-rate offers (CPA / CPL / CPC) the recorded payout is
 *    the offer's own payout from the DB; the body/query value is
 *    ignored (logged for reconciliation). Only CPS takes the reported
 *    amount, because there it is the sale value the commission rate
 *    applies to — and the key that signs it is the offer owner's own.
 */
import type { Offer } from '@affilayer/shared';

export interface PostbackAuthEnv {
  POSTBACK_SECRET?: string;
  ALLOW_LEGACY_POSTBACK_SECRET?: string;
  ADVERTISER_POSTBACK_SECRETS?: string;
  CPALEAD_POSTBACK_SECRET?: string;
  LOSPOLLOS_POSTBACK_SECRET?: string;
  MOBIDEA_POSTBACK_SECRET?: string;
}

export type Provider = 'cpalead' | 'lospollos' | 'mobidea';

/** Secrets shorter than this are treated as unset (a 1-char secret is a
 *  misconfiguration, not a credential). */
const MIN_SECRET_LENGTH = 16;

export function legacySecretAllowed(env: PostbackAuthEnv): boolean {
  // Any non-empty legacy value: the flag exists to keep TODAY's live
  // postback URLs working unchanged during the switch, whatever length
  // the old secret has. New dedicated secrets still need 16+ chars.
  return env.ALLOW_LEGACY_POSTBACK_SECRET === 'true' && typeof env.POSTBACK_SECRET === 'string' && env.POSTBACK_SECRET.length > 0;
}

function usable(secret: string | undefined): secret is string {
  return typeof secret === 'string' && secret.length >= MIN_SECRET_LENGTH;
}

let cachedRaw: string | undefined;
let cachedMap: Map<string, string> = new Map();

/** Parse ADVERTISER_POSTBACK_SECRETS. Invalid JSON or non-string values
 *  are ignored (fail closed: no key = no conversion), and never logged. */
export function advertiserSecrets(env: PostbackAuthEnv): Map<string, string> {
  const raw = env.ADVERTISER_POSTBACK_SECRETS;
  if (raw === cachedRaw) return cachedMap;
  const map = new Map<string, string>();
  if (raw) {
    try {
      const parsed = JSON.parse(raw) as unknown;
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
          if (typeof v === 'string' && usable(v)) map.set(k.trim().toLowerCase(), v);
        }
      }
    } catch {
      console.error('ADVERTISER_POSTBACK_SECRETS is not valid JSON; no advertiser keys loaded');
    }
  }
  cachedRaw = raw;
  cachedMap = map;
  return map;
}

export type KeySource = 'offer' | 'advertiser' | 'legacy';

export interface CandidateKey {
  secret: string;
  source: KeySource;
}

/** Keys that may sign a conversion for this offer, most specific first. */
export function conversionKeysForOffer(env: PostbackAuthEnv, offer: Offer): CandidateKey[] {
  const map = advertiserSecrets(env);
  const keys: CandidateKey[] = [];
  const perOffer = map.get(`offer:${offer.id.toLowerCase()}`);
  if (perOffer) keys.push({ secret: perOffer, source: 'offer' });
  if (offer.advertiserId) {
    const perAdvertiser = map.get(offer.advertiserId.toLowerCase());
    if (perAdvertiser) keys.push({ secret: perAdvertiser, source: 'advertiser' });
  }
  if (legacySecretAllowed(env)) keys.push({ secret: env.POSTBACK_SECRET as string, source: 'legacy' });
  return keys;
}

/** Secrets that authenticate one network receiver. */
export function providerSecrets(env: PostbackAuthEnv, provider: Provider): CandidateKey[] {
  const dedicated =
    provider === 'cpalead'
      ? env.CPALEAD_POSTBACK_SECRET
      : provider === 'lospollos'
        ? env.LOSPOLLOS_POSTBACK_SECRET
        : env.MOBIDEA_POSTBACK_SECRET;
  const keys: CandidateKey[] = [];
  // Any non-empty dedicated secret counts (a network URL registered with
  // an existing secret must keep working); a short one is only warned.
  if (typeof dedicated === 'string' && dedicated.length > 0) {
    if (!usable(dedicated)) console.warn(`${provider.toUpperCase()}_POSTBACK_SECRET is shorter than ${MIN_SECRET_LENGTH} chars — rotate it`);
    keys.push({ secret: dedicated, source: 'advertiser' });
  }
  if (legacySecretAllowed(env)) keys.push({ secret: env.POSTBACK_SECRET as string, source: 'legacy' });
  return keys;
}

/** Constant-time string comparison. */
export function timingSafeEqualStr(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/** Match a presented plain secret against the candidates (all compared,
 *  constant time per candidate). Returns the matching key's source. */
export function matchSecret(presented: string, keys: CandidateKey[]): KeySource | null {
  if (!presented) return null;
  let hit: KeySource | null = null;
  for (const k of keys) {
    if (timingSafeEqualStr(presented, k.secret) && hit === null) hit = k.source;
  }
  return hit;
}

/** Provider secret from the request: header first (keeps it out of
 *  access logs where the network supports custom headers), then the
 *  ?secret= query param that the network dashboards require today. */
export function presentedProviderSecret(request: Request, url: URL): string {
  return (
    request.headers.get('x-affilayer-postback-secret') ??
    url.searchParams.get('secret') ??
    ''
  );
}

export interface ResolvedAmount {
  payout: number;
  currency: string;
  /** What the caller sent, when it was ignored or differs. */
  reportedPayout?: number;
}

/**
 * Amount to record for an advertiser-signed conversion.
 * CPA / CPL / CPC: the offer's own payout + currency (body ignored).
 * CPS: the reported sale amount (must be finite, >= 0, <= maxPayout)
 * in the offer's currency (a different currency is rejected rather
 * than silently booked at the wrong unit).
 */
export function resolveConversionAmount(
  offer: Offer,
  reported: { payout?: number; currency?: string },
  maxPayout: number,
): ResolvedAmount | { error: string } {
  const offerCurrency = offer.currency || 'USD';
  if (offer.payoutModel === 'CPS') {
    const p = reported.payout;
    if (p == null || !Number.isFinite(p) || p < 0) return { error: 'CPS conversions require a sale amount in payout' };
    if (p > maxPayout) return { error: 'payout exceeds the per-conversion maximum' };
    if (reported.currency && reported.currency !== offerCurrency) {
      return { error: `currency must match the offer currency (${offerCurrency})` };
    }
    return { payout: p, currency: offerCurrency };
  }
  const resolved: ResolvedAmount = { payout: offer.payout, currency: offerCurrency };
  if (reported.payout != null && Number.isFinite(reported.payout) && reported.payout !== offer.payout) {
    resolved.reportedPayout = reported.payout;
  }
  return resolved;
}
