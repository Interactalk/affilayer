/**
 * Postback helpers for the Worker: HMAC-SHA256 via WebCrypto
 * (node:crypto is not available in Workers) and delivery with retries.
 * Ported from services/tracking/src/postbacks.ts — same semantics:
 * signature `x-affilayer-signature` is HMAC-SHA256 hex over the raw
 * body, optional `sha256=` prefix accepted. Delivery never throws.
 *
 * SSRF guard (audit 4 Dec 2026, P2): affiliate-supplied postback URLs
 * are fetched server-side, so every URL — and every redirect hop — is
 * validated before any fetch: http/https only, no embedded
 * credentials, web ports only, and no private / loopback /
 * link-local / metadata / reserved host literals or internal names.
 * Residual risk: a public hostname that resolves (or rebinds) to a
 * private address cannot be detected from the Worker fetch API; the
 * literal/name checks below close the direct-address surface.
 */
import { expandPostbackMacros } from '@affilayer/shared';
import type { PostbackConfig, PostbackEvent, Store } from './store.js';

const enc = new TextEncoder();

async function hmacKey(secret: string): Promise<CryptoKey> {
  return crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, [
    'sign',
  ]);
}

export async function computeSignature(secret: string, rawBody: string): Promise<string> {
  const key = await hmacKey(secret);
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(rawBody));
  return Array.from(new Uint8Array(sig), (b) => b.toString(16).padStart(2, '0')).join('');
}

/** Constant-time comparison over the two hex strings. */
function timingSafeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export async function verifySignature(
  secret: string,
  rawBody: string,
  signature: string | undefined,
): Promise<boolean> {
  if (!signature) return false;
  const given = signature.startsWith('sha256=') ? signature.slice('sha256='.length) : signature;
  const expected = await computeSignature(secret, rawBody);
  return timingSafeEqualHex(given.toLowerCase(), expected);
}

// ---------------------------------------------------------------------------
// SSRF validation for outbound affiliate postbacks
// ---------------------------------------------------------------------------

export type PostbackUrlCheck = { ok: true; url: URL } | { ok: false; reason: string };

/** Only ordinary web ports may be fetched (default, or the two common
 *  alternate web ports trackers use). Everything else — SSH, DB,
 *  cache, admin panels — is refused. */
const ALLOWED_PORTS = new Set(['', '80', '443', '8080', '8443']);

/** Internal / metadata names that must never be fetched, whatever DNS says. */
const BLOCKED_HOST_SUFFIXES = ['.localhost', '.local', '.internal', '.lan', '.home', '.corp', '.intranet'];
const BLOCKED_HOSTS = new Set([
  'localhost',
  'metadata.google.internal',
  'metadata.google',
  'instance-data',
]);

/** True for IPv4 literals in private, loopback, link-local (incl. the
 *  169.254.169.254 cloud metadata address), CGNAT, documentation,
 *  benchmarking, multicast, or reserved ranges. The WHATWG URL parser
 *  normalises exotic forms (0x7f.1, 2130706433, 0177.0.0.1) to dotted
 *  quad before we see them, so a dotted-quad check is sufficient. */
function isBlockedIpv4(host: string): boolean | null {
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  if (!m) return null;
  const [a, b] = [Number(m[1]), Number(m[2])];
  if (a === 0 || a === 10 || a === 127) return true; // this-net, private, loopback
  if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT 100.64/10
  if (a === 169 && b === 254) return true; // link-local + metadata
  if (a === 172 && b >= 16 && b <= 31) return true; // private 172.16/12
  if (a === 192 && (b === 0 || b === 168)) return true; // 192.0.0/24, private
  if (a === 192 && b === 0 && Number(m[3]) === 2) return true; // TEST-NET-1 (covered above)
  if (a === 198 && (b === 18 || b === 19)) return true; // benchmarking 198.18/15
  if (a === 198 && b === 51 && Number(m[3]) === 100) return true; // TEST-NET-2
  if (a === 203 && b === 0 && Number(m[3]) === 113) return true; // TEST-NET-3
  if (a >= 224) return true; // multicast + reserved + broadcast
  return false;
}

/** Expand an IPv6 literal (URL.hostname form, brackets already stripped
 *  by the parser) to its 8 groups, or null if unparseable. */
function ipv6Groups(host: string): number[] | null {
  let h = host.toLowerCase();
  // Embedded dotted-quad tail (e.g. ::ffff:127.0.0.1) — URL parsing
  // usually rewrites this to hex groups, but handle both.
  const v4 = /(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(h);
  if (v4) {
    const hi = ((Number(v4[1]) << 8) | Number(v4[2])).toString(16);
    const lo = ((Number(v4[3]) << 8) | Number(v4[4])).toString(16);
    h = `${h.slice(0, v4.index)}${hi}:${lo}`;
  }
  const halves = h.split('::');
  if (halves.length > 2) return null;
  const parse = (s: string): number[] | null => {
    if (s === '') return [];
    const parts = s.split(':');
    const nums = parts.map((p) => (/^[0-9a-f]{1,4}$/.test(p) ? parseInt(p, 16) : NaN));
    return nums.some(Number.isNaN) ? null : nums;
  };
  const head = parse(halves[0]);
  const tail = halves.length === 2 ? parse(halves[1]) : [];
  if (!head || !tail) return null;
  if (halves.length === 1) return head.length === 8 ? head : null;
  const missing = 8 - head.length - tail.length;
  if (missing < 1) return null;
  return [...head, ...Array(missing).fill(0), ...tail];
}

function isBlockedIpv6(host: string): boolean | null {
  if (!host.includes(':')) return null;
  const g = ipv6Groups(host);
  if (!g) return true; // unparseable IP literal: fail closed
  const [a, b] = g;
  if (g.every((x) => x === 0)) return true; // :: unspecified
  if (g.slice(0, 7).every((x) => x === 0) && g[7] === 1) return true; // ::1 loopback
  if ((a & 0xffc0) === 0xfe80) return true; // fe80::/10 link-local
  if ((a & 0xfe00) === 0xfc00) return true; // fc00::/7 unique-local
  if ((a & 0xff00) === 0xff00) return true; // ff00::/8 multicast
  if (a === 0x2001 && b === 0x0db8) return true; // documentation
  if (a === 0x0100 && (b & 0xffc0) === 0) return true; // 100::/64 discard-only (approx: 0100:0:0:0::/64)
  // IPv4-mapped / compatible: judge the embedded IPv4 address.
  if (g.slice(0, 5).every((x) => x === 0) && (g[5] === 0xffff || g[5] === 0)) {
    const v4 = `${g[6] >> 8}.${g[6] & 0xff}.${g[7] >> 8}.${g[7] & 0xff}`;
    return isBlockedIpv4(v4) ?? true;
  }
  // 6to4 / Teredo embed an IPv4 too; refuse rather than decode.
  if (a === 0x2002 || (a === 0x2001 && b === 0x0000)) return true;
  return false;
}

/**
 * Validate one outbound postback URL. Pure and synchronous so it can
 * run on the macro-expanded URL and on every redirect hop.
 */
export function validatePostbackUrl(raw: string): PostbackUrlCheck {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return { ok: false, reason: 'unparseable URL' };
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    return { ok: false, reason: `scheme ${url.protocol} not allowed` };
  }
  if (url.username || url.password) {
    return { ok: false, reason: 'embedded credentials not allowed' };
  }
  if (!ALLOWED_PORTS.has(url.port)) {
    return { ok: false, reason: `port ${url.port} not allowed` };
  }
  // URL.hostname lowercases; IPv6 literals keep their brackets.
  // Drop brackets and a trailing root dot so "localhost." cannot
  // slip past the name checks.
  const host = url.hostname.replace(/^\[(.*)\]$/, '$1').replace(/\.$/, '');
  if (!host) return { ok: false, reason: 'empty host' };
  if (BLOCKED_HOSTS.has(host) || BLOCKED_HOST_SUFFIXES.some((s) => host.endsWith(s))) {
    return { ok: false, reason: `internal host ${host} not allowed` };
  }
  const v4 = isBlockedIpv4(host);
  if (v4 !== null) return v4 ? { ok: false, reason: `non-public IP ${host} not allowed` } : { ok: true, url };
  const v6 = isBlockedIpv6(host);
  if (v6 !== null) return v6 ? { ok: false, reason: `non-public IP ${host} not allowed` } : { ok: true, url };
  // A bare single-label name can only resolve via search domains /
  // intranet DNS — never a public affiliate endpoint.
  if (!host.includes('.')) {
    return { ok: false, reason: `single-label host ${host} not allowed` };
  }
  return { ok: true, url };
}

export interface DeliverOptions {
  fetchFn?: typeof fetch;
  /** Total attempts per postback: 1 initial + up to 3 retries = 4 by default. */
  maxAttempts?: number;
  baseDelayMs?: number;
  sleep?: (ms: number) => Promise<void>;
  /** Per-request timeout (each redirect hop). Default 5000ms. */
  timeoutMs?: number;
  /** Redirect hops followed (each re-validated). Default 3. */
  maxRedirects?: number;
}

const defaultSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * Deliver configured postbacks for one conversion. Each config URL is
 * macro-expanded, SSRF-validated, fetched with GET, retried up to 3
 * times with exponential backoff on network error or non-2xx.
 * Redirects are followed manually (max 3 hops) with the SSRF check
 * re-run on every hop; the signature header is dropped when a hop
 * crosses origins so the HMAC never leaks to a third party. A URL
 * that fails validation is never fetched and never retried. When the
 * config has a secret, the request carries x-affilayer-signature:
 * sha256=<HMAC of the expanded URL>. One postback_event is recorded
 * per config. Returns the recorded events.
 */
export async function deliverPostbacks(
  store: Store,
  configs: PostbackConfig[],
  vars: Record<string, string>,
  opts: DeliverOptions = {},
): Promise<PostbackEvent[]> {
  const fetchFn = opts.fetchFn ?? fetch;
  const maxAttempts = opts.maxAttempts ?? 4; // 1 + 3 retries
  const baseDelayMs = opts.baseDelayMs ?? 100;
  const sleep = opts.sleep ?? defaultSleep;
  const timeoutMs = opts.timeoutMs ?? 5000;
  const maxRedirects = opts.maxRedirects ?? 3;
  const events: PostbackEvent[] = [];

  for (const config of configs) {
    const url = expandPostbackMacros(config.url, vars);
    const check = validatePostbackUrl(url);
    let attempts = 0;
    let delivered = false;
    let statusCode: number | undefined;
    let lastError: string | undefined;

    if (!check.ok) {
      lastError = `blocked: ${check.reason}`;
    } else {
      // Sign the expanded URL when the config has a secret, so the
      // receiver can verify the postback really came from AffiLayer.
      const signature = config.secret
        ? `sha256=${await computeSignature(config.secret, url)}`
        : undefined;

      while (attempts < maxAttempts && !delivered) {
        attempts++;
        try {
          let hopUrl = check.url;
          let hopHeaders: Record<string, string> = signature
            ? { 'x-affilayer-signature': signature }
            : {};
          for (let hop = 0; ; hop++) {
            const res = await fetchFn(hopUrl.toString(), {
              method: 'GET',
              headers: hopHeaders,
              redirect: 'manual',
              signal: AbortSignal.timeout(timeoutMs),
            });
            statusCode = res.status;
            const location = res.headers.get('location');
            if (res.status >= 300 && res.status < 400 && location) {
              if (hop >= maxRedirects) {
                lastError = `too many redirects (>${maxRedirects})`;
                break;
              }
              const next = validatePostbackUrl(new URL(location, hopUrl).toString());
              if (!next.ok) {
                lastError = `blocked redirect: ${next.reason}`;
                break;
              }
              if (next.url.origin !== hopUrl.origin) hopHeaders = {};
              hopUrl = next.url;
              continue;
            }
            if (res.ok) {
              delivered = true;
            } else {
              lastError = `HTTP ${res.status}`;
            }
            break;
          }
          // A blocked redirect / redirect loop will not heal on retry.
          if (!delivered && lastError?.startsWith('blocked')) break;
          if (!delivered && lastError?.startsWith('too many redirects')) break;
        } catch (err) {
          lastError = err instanceof Error ? err.message : String(err);
        }
        if (!delivered && attempts < maxAttempts) {
          await sleep(baseDelayMs * 2 ** (attempts - 1));
        }
      }
    }

    const event = await store.recordPostbackEvent({
      id: crypto.randomUUID(),
      conversionId: vars.conversion_id,
      configId: config.id,
      url,
      status: delivered ? 'delivered' : 'failed',
      statusCode,
      attempts,
      error: delivered ? undefined : lastError,
      createdAt: new Date().toISOString(),
    });
    events.push(event);
  }

  return events;
}
