// Smoke test for the tracking Worker — runs the compiled handler in Node
// (Request/Response + WebCrypto are available in Node 20+). No network,
// no wrangler, no Cloudflare account needed.
//
// Usage: npm run build && node test/smoke.mjs
import worker from '../dist/index.js';
import { createHmac } from 'node:crypto';

// Audit 29 Nov 2026 (C1): conversions are verified with the offer
// owner's own key (ADVERTISER_POSTBACK_SECRETS), not a shared secret.
const SECRET = 'test-secret-do-not-use-in-production';
const OTHER_ADVERTISER_SECRET = 'other-advertiser-secret-do-not-use';
const LEGACY_SECRET = 'legacy-shared-secret-do-not-use-in-prod';
const OPERATOR_TOKEN = 'test-operator-token-for-smoke-do-not-use';
const env = {
  ADVERTISER_POSTBACK_SECRETS: JSON.stringify({
    'offer:demo-offer-1': SECRET,
    'offer:demo-offer-2': OTHER_ADVERTISER_SECRET,
  }),
  // Present but NOT accepted: the legacy flag is off by default.
  POSTBACK_SECRET: LEGACY_SECRET,
  OPERATOR_TOKEN,
};
let failures = 0;

function check(name, cond, extra = '') {
  if (cond) {
    console.log(`ok   ${name}`);
  } else {
    failures++;
    console.log(`FAIL ${name} ${extra}`);
  }
}

const call = (req) => worker.fetch(req, env);
const auth = { Authorization: `Bearer ${OPERATOR_TOKEN}` };

const clickRes = await call(new Request('https://go.affilayer.test/c/AFF1/demo-offer-1?sub1=hello', { method: 'GET' }));
check('click -> 302', clickRes.status === 302, `got ${clickRes.status}`);
const location = clickRes.headers.get('Location') ?? '';
check('click redirects to finance-card with click_id', location.startsWith('https://example.com/finance-card?click_id=clk_'), location);
const clickId = new URL(location).searchParams.get('click_id');

const signBody = (body) => {
  const raw = JSON.stringify(body);
  return {
    raw,
    sig: createHmac('sha256', SECRET).update(raw, 'utf8').digest('hex'),
  };
};

const postConversion = async (body) => {
  const { raw, sig } = signBody(body);
  return call(
    new Request('https://go.affilayer.test/conversion', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-affilayer-signature': sig },
      body: raw,
    }),
  );
};

const convRes = await postConversion({
  click_id: clickId,
  offer_id: 'demo-offer-1',
  payout: 45,
  currency: 'USD',
  idempotency_key: 'idem-smoke-1',
  sub1: 'hello',
});
const conv = await convRes.json();
check('conversion -> 201', convRes.status === 201, `got ${convRes.status} ${JSON.stringify(conv)}`);
check('conversion not duplicate', conv.duplicate === false);
check('commission is 45', conv.commission === 45, `got ${conv.commission}`);

const replayRes = await postConversion({
  click_id: clickId,
  offer_id: 'demo-offer-1',
  payout: 45,
  currency: 'USD',
  idempotency_key: 'idem-smoke-1',
  sub1: 'hello',
});
const replay = await replayRes.json();
check('replay -> 200 duplicate', replayRes.status === 200 && replay.duplicate === true, `got ${replayRes.status}`);

const badSigRes = await call(
  new Request('https://go.affilayer.test/conversion', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-affilayer-signature': 'deadbeef' },
    body: JSON.stringify({
      click_id: clickId,
      offer_id: 'demo-offer-1',
      payout: 45,
      currency: 'USD',
      idempotency_key: 'idem-smoke-2',
    }),
  }),
);
check('bad signature -> 400', badSigRes.status === 400, `got ${badSigRes.status}`);

// Unknown click: conversions for clicks that never happened are rejected.
const ghostRes = await postConversion({
  click_id: 'clk_doesnotexist000000000000',
  offer_id: 'demo-offer-1',
  payout: 45,
  currency: 'USD',
  idempotency_key: 'idem-ghost-1',
});
check('unknown click_id -> 422', ghostRes.status === 422, `got ${ghostRes.status}`);

// Unsupported currency and absurd payout are rejected.
const badCurRes = await postConversion({
  click_id: clickId,
  offer_id: 'demo-offer-1',
  payout: 45,
  currency: 'XXX',
  idempotency_key: 'idem-bad-cur-1',
});
check('bad currency -> 400', badCurRes.status === 400, `got ${badCurRes.status}`);

const bigRes = await postConversion({
  click_id: clickId,
  offer_id: 'demo-offer-1',
  payout: 1e12,
  currency: 'USD',
  idempotency_key: 'idem-big-1',
});
check('payout over cap -> 400', bigRes.status === 400, `got ${bigRes.status}`);

// Operator endpoints: 401 without the bearer token, data with it.
const statsNoAuth = await call(new Request('https://go.affilayer.test/api/stats', { method: 'GET' }));
check('stats without token -> 401', statsNoAuth.status === 401, `got ${statsNoAuth.status}`);

const statsRes = await call(new Request('https://go.affilayer.test/api/stats', { method: 'GET', headers: auth }));
const stats = await statsRes.json();
check('stats: 1 click', stats.clicks === 1, JSON.stringify(stats));
check('stats: 1 pending conversion', stats.pending === 1, JSON.stringify(stats));
check('stats: revenue 45', stats.revenue === 45, JSON.stringify(stats));
check('stats: commission 45', stats.commission === 45, JSON.stringify(stats));
check('stats: epc 45', stats.epc === 45, JSON.stringify(stats));
check('stats: cr 1', stats.cr === 1, JSON.stringify(stats));

const lookupNoAuth = await call(new Request(`https://go.affilayer.test/api/clicks/${clickId}`, { method: 'GET' }));
check('click lookup without token -> 401', lookupNoAuth.status === 401, `got ${lookupNoAuth.status}`);

const lookupRes = await call(new Request(`https://go.affilayer.test/api/clicks/${clickId}`, { method: 'GET', headers: auth }));
const lookup = await lookupRes.json();
check('click lookup finds conversion', lookup.conversion?.clickId === clickId, JSON.stringify(lookup));

const smartRes = await call(new Request('https://go.affilayer.test/s/demo', { method: 'GET' }));
check('smartlink -> 302', smartRes.status === 302, `got ${smartRes.status}`);
const smartLoc = smartRes.headers.get('Location') ?? '';
check('smartlink picks highest payout (demo-offer-1)', smartLoc.startsWith('https://example.com/finance-card?click_id=clk_'), smartLoc);

// R24: a paused offer never redirects, even though it exists.
const pausedRes = await call(new Request('https://go.affilayer.test/c/AFF1/demo-offer-3', { method: 'GET' }));
check('paused demo-offer-3 -> 404 (no 302)', pausedRes.status === 404, `got ${pausedRes.status}`);

// R22: separate OPERATOR_TOKEN. Once it is set, the POSTBACK_SECRET
// (the advertiser HMAC key) must no longer open the operator endpoints.
const OPERATOR = 'test-operator-token-do-not-use-in-production';
const envOp = { POSTBACK_SECRET: SECRET, OPERATOR_TOKEN: OPERATOR };
const callOp = (req) => worker.fetch(req, envOp);
const statsOldSecret = await callOp(new Request('https://go.affilayer.test/api/stats', { method: 'GET', headers: { Authorization: `Bearer ${SECRET}` } }));
check('stats with POSTBACK_SECRET bearer -> 401 once OPERATOR_TOKEN is set', statsOldSecret.status === 401, `got ${statsOldSecret.status}`);
const statsOp = await callOp(new Request('https://go.affilayer.test/api/stats', { method: 'GET', headers: { Authorization: `Bearer ${OPERATOR}` } }));
check('stats with OPERATOR_TOKEN bearer -> 200', statsOp.status === 200, `got ${statsOp.status}`);
const statsOpNoAuth = await callOp(new Request('https://go.affilayer.test/api/stats', { method: 'GET' }));
check('stats with OPERATOR_TOKEN set, no bearer -> 401', statsOpNoAuth.status === 401, `got ${statsOpNoAuth.status}`);

const healthRes = await call(new Request('https://go.affilayer.test/health', { method: 'GET' }));
check('health ok', healthRes.status === 200 && (await healthRes.json()).ok === true);

// --- H-07/P0-5: security headers on every response -----------------------
import {
  ensureLedgerEntry,
  isAffiliateNotApprovedError,
  isCapReachedError,
  isUnknownAffiliateCodeError,
} from '../dist/index.js';
import { DEMO_OFFERS, InMemoryStore } from '../dist/store.js';

const SEC_HEADERS = {
  'strict-transport-security': 'max-age=31536000; includeSubDomains',
  'x-content-type-options': 'nosniff',
  'x-frame-options': 'DENY',
  'content-security-policy': "default-src 'none'; frame-ancestors 'none'; base-uri 'none'",
};
const checkHeaders = (name, res) => {
  for (const [k, v] of Object.entries(SEC_HEADERS)) {
    check(`${name} header ${k}`, res.headers.get(k) === v, `got ${res.headers.get(k)}`);
  }
};

const health2 = await call(new Request('https://go.affilayer.test/health', { method: 'GET' }));
checkHeaders('health', health2);
const click302 = await call(new Request('https://go.affilayer.test/c/AFF1/demo-offer-1', { method: 'GET' }));
check('headers: 302 keeps Location', click302.status === 302 && (click302.headers.get('Location') ?? '').includes('click_id=clk_'), `got ${click302.status}`);
checkHeaders('302 redirect', click302);
const err404 = await call(new Request('https://go.affilayer.test/c/AFF1/demo-offer-3', { method: 'GET' }));
checkHeaders('404 error', err404);

// --- H-08/P1-6: geo/device enforcement on direct links --------------------
const IPHONE_UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1';
const IPAD_UA = 'Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1';
const DESKTOP_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36';
const getClick = (path, headers = {}) => call(new Request(`https://go.affilayer.test${path}`, { method: 'GET', headers }));

// demo-offer-1 allows countries US/GB, devices desktop/mobile.
const geoDe = await getClick('/c/AFF1/demo-offer-1', { 'cf-ipcountry': 'DE' });
check('geo-blocked direct click (DE vs US/GB) -> 404', geoDe.status === 404, `got ${geoDe.status}`);
const geoUs = await getClick('/c/AFF1/demo-offer-1', { 'cf-ipcountry': 'US' });
check('geo-allowed direct click (US) -> 302', geoUs.status === 302, `got ${geoUs.status}`);
const geoSpoofRescue = await getClick('/c/AFF1/demo-offer-1?country=US', { 'cf-ipcountry': 'DE' });
check('?country=US cannot rescue a DE visitor -> 404', geoSpoofRescue.status === 404, `got ${geoSpoofRescue.status}`);
const geoSpoofBlock = await getClick('/c/AFF1/demo-offer-1?country=FR', { 'cf-ipcountry': 'US' });
check('?country=FR cannot block a US visitor -> 302', geoSpoofBlock.status === 302, `got ${geoSpoofBlock.status}`);
const devTablet = await getClick('/c/AFF1/demo-offer-1', { 'cf-ipcountry': 'US', 'user-agent': IPAD_UA });
check('tablet UA blocked on desktop/mobile-only offer -> 404', devTablet.status === 404, `got ${devTablet.status}`);
const devTabletSpoof = await getClick('/c/AFF1/demo-offer-1?device=desktop', { 'cf-ipcountry': 'US', 'user-agent': IPAD_UA });
check('?device=desktop cannot rescue a tablet UA -> 404', devTabletSpoof.status === 404, `got ${devTabletSpoof.status}`);
const devMobile = await getClick('/c/AFF1/demo-offer-1', { 'cf-ipcountry': 'US', 'user-agent': IPHONE_UA });
check('iPhone UA -> 302', devMobile.status === 302, `got ${devMobile.status}`);
// The recorded click carries the header-derived country/device, not the query.
const mobileClickId = new URL(devMobile.headers.get('Location') ?? '').searchParams.get('click_id');
const mobileLookup = await call(new Request(`https://go.affilayer.test/api/clicks/${mobileClickId}`, { method: 'GET', headers: auth }));
const mobileClick = await mobileLookup.json();
check('recorded click country=device from headers', mobileClick.click?.country === 'US' && mobileClick.click?.device === 'mobile', JSON.stringify(mobileClick.click));

// --- H-08/P1-6: SmartLink pick uses headers, never ?country= --------------
const smartSpoof = await getClick('/s/demo?country=FR');
const smartSpoofLoc = smartSpoof.headers.get('Location') ?? '';
check('smartlink ?country=FR ignored -> still picks demo-offer-1', smartSpoof.status === 302 && smartSpoofLoc.startsWith('https://example.com/finance-card?click_id=clk_'), `got ${smartSpoof.status} ${smartSpoofLoc}`);
const smartFr = await getClick('/s/demo', { 'cf-ipcountry': 'FR' });
check('smartlink cf-ipcountry FR -> 404 (no offer covers FR)', smartFr.status === 404, `got ${smartFr.status}`);
const smartFrSpoof = await getClick('/s/demo?country=US', { 'cf-ipcountry': 'FR' });
check('smartlink ?country=US cannot rescue FR visitor -> 404', smartFrSpoof.status === 404, `got ${smartFrSpoof.status}`);
const smartCa = await getClick('/s/demo', { 'cf-ipcountry': 'CA' });
const smartCaLoc = smartCa.headers.get('Location') ?? '';
check('smartlink cf-ipcountry CA -> demo-offer-2 (shop)', smartCa.status === 302 && smartCaLoc.startsWith('https://example.com/shop?click_id=clk_'), `got ${smartCa.status} ${smartCaLoc}`);
const smartTablet = await getClick('/s/demo', { 'cf-ipcountry': 'US', 'user-agent': IPAD_UA });
const smartTabletLoc = smartTablet.headers.get('Location') ?? '';
check('smartlink tablet UA (US) -> demo-offer-2 (tablet allowed)', smartTablet.status === 302 && smartTabletLoc.startsWith('https://example.com/shop?click_id=clk_'), `got ${smartTablet.status} ${smartTabletLoc}`);

// --- M-08: SmartLink codes validated; demo offers never serve real
// --- traffic; pending-affiliate demo clicks gated (403) ------------------
const smartUnknown = await getClick('/s/NOPE', { 'cf-ipcountry': 'US' });
check('unknown SmartLink code -> 404 (was 302 to example.com)', smartUnknown.status === 404, `got ${smartUnknown.status}`);
const smartDemo = await getClick('/s/demo', { 'cf-ipcountry': 'US' });
const smartDemoLoc = smartDemo.headers.get('Location') ?? '';
check('known demo SmartLink code -> 302', smartDemo.status === 302 && smartDemoLoc.startsWith('https://example.com/finance-card?click_id=clk_'), `got ${smartDemo.status} ${smartDemoLoc}`);
const pendClick = await getClick('/c/AFF-DEMO-002/demo-offer-1', { 'cf-ipcountry': 'US' });
check('pending-affiliate demo click -> 403', pendClick.status === 403, `got ${pendClick.status}`);
const pendSmart = await getClick('/s/demo?affiliate_code=AFF-DEMO-002', { 'cf-ipcountry': 'US' });
check('pending-affiliate SmartLink demo click -> 403', pendSmart.status === 403, `got ${pendSmart.status}`);
const apprClick = await getClick('/c/AFF-DEMO-001/demo-offer-1', { 'cf-ipcountry': 'US' });
check('approved demo-affiliate click -> 302', apprClick.status === 302, `got ${apprClick.status} ${apprClick.headers.get('Location') ?? ''}`);
const apprSmart = await getClick('/s/demo?affiliate_code=AFF-DEMO-001', { 'cf-ipcountry': 'US' });
check('approved demo-affiliate SmartLink click -> 302', apprSmart.status === 302, `got ${apprSmart.status}`);

// --- M-13: unknown affiliate code -> 404 (Supabase mode) -----------------
// The 404 fires where the 022 gate exists: the DB lookup in
// tracking_record_click raises before inserting, and recordClickOrReject
// maps it to 404. Demo mode has no affiliate DB — the in-memory store
// accepts any code (AFF1 clicks above) — so demo mode keeps its sandbox
// behaviour, and the unknown-code 404 is covered handler-level by
// test/smoke-supabase.mjs (mock PostgREST, real UUID offer, 0 rows).
// Matcher unit tests for the exact 022 strings:
const unknownErr = (code) => new Error(`supabase rpc tracking_record_click failed: 400 {"code":"23503","message":"tracking_record_click: unknown affiliate_code ${code}"}`);
check('matcher: unknown affiliate code', isUnknownAffiliateCodeError(unknownErr('AFF-NOPE-XYZ99')) === true);
check('matcher: unknown code is not not-approved', isAffiliateNotApprovedError(unknownErr('AFF-NOPE-XYZ99')) === false);
check('matcher: not-approved is not unknown code', isUnknownAffiliateCodeError(new Error('supabase rpc tracking_record_click failed: 400 {"message":"tracking_record_click: affiliate not approved (status pending)"}')) === false);
check('matcher: cap is not unknown code', isUnknownAffiliateCodeError(new Error('supabase rpc tracking_record_click failed: 400 {"message":"tracking_record_click: offer 00000000-0000-0000-0000-000000000000 daily cap reached (10 clicks today, cap 10)"}')) === false);
check('matcher: unrelated error is not unknown code', isUnknownAffiliateCodeError(new Error('supabase rpc tracking_record_click failed: 500 boom')) === false);
// The 'smartlink' sentinel keeps its existing behaviour in demo mode:
// bare SmartLink clicks (and an explicit ?affiliate_code=smartlink)
// record with affiliate_id NULL and 302.
const smartSentinel = await getClick('/s/demo?affiliate_code=smartlink', { 'cf-ipcountry': 'US' });
const smartSentinelLoc = smartSentinel.headers.get('Location') ?? '';
check('smartlink sentinel SmartLink click -> 302', smartSentinel.status === 302 && smartSentinelLoc.startsWith('https://example.com/finance-card?click_id=clk_'), `got ${smartSentinel.status} ${smartSentinelLoc}`);
// Demo-mode sandbox, pinned: an arbitrary code still 302s here because
// there is no affiliate DB to reject it — the 404 is a Supabase-mode
// behaviour (see smoke-supabase.mjs).
const demoUnknown = await getClick('/c/AFF-NOPE-XYZ99/demo-offer-1', { 'cf-ipcountry': 'US' });
check('unknown code in demo mode -> 302 (sandbox, no affiliate DB)', demoUnknown.status === 302, `got ${demoUnknown.status}`);

// --- M-14: duplicate-path ledger backfill (unit level) ---------------------
// A conversion written straight to the store has no ledger row —
// exactly the crash-between-writes state. ensureLedgerEntry must
// create it once, and a second call must not duplicate it.
const unitStore = new InMemoryStore();
const unitConv = {
  id: 'conv-unit-1', clickId: 'clk_unit1', offerId: 'demo-offer-1', affiliateCode: 'AFF1',
  payout: 45, currency: 'USD', status: 'pending', idempotencyKey: 'idem-unit-1',
  createdAt: new Date().toISOString(),
};
await unitStore.recordConversion(unitConv);
check('backfill fixture: no ledger row yet', (await unitStore.listLedgerEntries()).length === 0);
check('backfill creates the ledger row', (await ensureLedgerEntry(unitStore, unitConv, DEMO_OFFERS[0])) === true);
const unitLedger = await unitStore.listLedgerEntries();
check('backfill ledger amount is 45', unitLedger.length === 1 && unitLedger[0].amount === 45 && unitLedger[0].conversionId === 'conv-unit-1', JSON.stringify(unitLedger));
check('backfill is idempotent (no second row)', (await ensureLedgerEntry(unitStore, unitConv, DEMO_OFFERS[0])) === true && (await unitStore.listLedgerEntries()).length === 1);

// --- M-08 fold-in: the backfill is status-guarded ------------------------
// Replaying a reversed/rejected conversion must not mint a ledger row.
const deadStore = new InMemoryStore();
for (const status of ['rejected', 'reversed']) {
  const deadConv = {
    id: `conv-dead-${status}`, clickId: `clk_dead_${status}`, offerId: 'demo-offer-1', affiliateCode: 'AFF1',
    payout: 45, currency: 'USD', status, idempotencyKey: `idem-dead-${status}`,
    createdAt: new Date().toISOString(),
  };
  await deadStore.recordConversion(deadConv);
  check(`backfill skips ${status} conversion`, (await ensureLedgerEntry(deadStore, deadConv, DEMO_OFFERS[0])) === false);
}
check('no ledger rows minted for dead conversions', (await deadStore.listLedgerEntries()).length === 0);
// An approved conversion whose row was lost still backfills.
const apprConv = {
  id: 'conv-dead-approved', clickId: 'clk_dead_approved', offerId: 'demo-offer-1', affiliateCode: 'AFF1',
  payout: 45, currency: 'USD', status: 'approved', idempotencyKey: 'idem-dead-approved',
  createdAt: new Date().toISOString(),
};
await deadStore.recordConversion(apprConv);
check('backfill still covers approved conversions', (await ensureLedgerEntry(deadStore, apprConv, DEMO_OFFERS[0])) === true);
check('approved backfill minted exactly one row', (await deadStore.listLedgerEntries()).length === 1);

// --- H-03: 022 error mapping matches the live migration strings -----------
const rpcErr = (msg) => new Error(`supabase rpc tracking_record_conversion failed: 400 {"code":"42501","message":"${msg}"}`);
check('matcher: conversion not-approved', isAffiliateNotApprovedError(rpcErr('tracking_record_conversion: affiliate not approved (status pending)')) === true);
check('matcher: click not-approved', isAffiliateNotApprovedError(new Error('supabase rpc tracking_record_click failed: 400 {"message":"tracking_record_click: affiliate not approved (status suspended)"}')) === true);
check('matcher: daily cap', isCapReachedError(rpcErr('tracking_record_click: offer 00000000-0000-0000-0000-000000000000 daily cap reached (10 clicks today, cap 10)')) === true);
check('matcher: monthly cap', isCapReachedError(rpcErr('tracking_record_click: offer 00000000-0000-0000-0000-000000000000 monthly cap reached (300 clicks this month, cap 300)')) === true);
check('matcher: unrelated error is neither', isAffiliateNotApprovedError(new Error('supabase rpc tracking_record_click failed: 500 boom')) === false && isCapReachedError(new Error('supabase rpc tracking_record_click failed: 500 boom')) === false);

// --- M-14 end-to-end: replaying the original conversion must not double-count
const replay2 = await postConversion({
  click_id: clickId, offer_id: 'demo-offer-1', payout: 45, currency: 'USD', idempotency_key: 'idem-smoke-1', sub1: 'hello',
});
check('replay after backfill work -> still 200 duplicate', replay2.status === 200 && (await replay2.json()).duplicate === true, `got ${replay2.status}`);
const stats2Res = await call(new Request('https://go.affilayer.test/api/stats', { method: 'GET', headers: auth }));
const stats2 = await stats2Res.json();
check('stats after replays: still 1 conversion, commission 45 (no double ledger)', stats2.conversions === 1 && stats2.commission === 45 && stats2.revenue === 45, JSON.stringify(stats2));

// --- Phase 3.1: bot UA + instant conversion scores 60 and is held --------
const botClickRes = await call(
  new Request('https://go.affilayer.test/c/AFF1/demo-offer-1', {
    method: 'GET',
    headers: { 'user-agent': 'curl/8.5.0' },
  }),
);
check('bot-UA click -> 302', botClickRes.status === 302, `got ${botClickRes.status}`);
const botClickId = new URL(botClickRes.headers.get('Location') ?? '').searchParams.get('click_id');
const botConvRes = await postConversion({
  click_id: botClickId,
  offer_id: 'demo-offer-1',
  payout: 45,
  currency: 'USD',
  idempotency_key: 'idem-smoke-bot-1',
});
const botConv = await botConvRes.json();
check(
  'bot-UA instant conversion -> 201 held with score 60',
  botConvRes.status === 201 && botConv.held === true && botConv.fraud_score === 60,
  `got ${botConvRes.status} ${JSON.stringify(botConv)}`,
);
check(
  'held conversion carries bot + instant reasons',
  Array.isArray(botConv.fraud_reasons) &&
    botConv.fraud_reasons.map((r) => r.code).sort().join(',') === 'bot_user_agent,instant_conversion',
  JSON.stringify(botConv.fraud_reasons),
);

// --- Phase 3.4: pixel fallback -------------------------------------------
const pixelSig = createHmac('sha256', SECRET).update('demo-offer-1|45|idem-smoke-pixel-1', 'utf8').digest('hex');
const pixelRes = await call(
  new Request(
    `https://go.affilayer.test/px?offer_id=demo-offer-1&payout=45&currency=USD&idempotency_key=idem-smoke-pixel-1&sig=${pixelSig}`,
    { method: 'GET', headers: { cookie: `aff_click=${clickId}` } },
  ),
);
check(
  'pixel with cookie identity -> 200 GIF',
  pixelRes.status === 200 && (pixelRes.headers.get('content-type') ?? '').includes('image/gif'),
  `got ${pixelRes.status} ${pixelRes.headers.get('content-type')}`,
);
check('pixel answers the click id header', pixelRes.headers.get('x-affilayer-click-id') === clickId);
const pixelNoId = await call(new Request('https://go.affilayer.test/px?offer_id=demo-offer-1&payout=45&idempotency_key=idem-smoke-pixel-2&sig=x', { method: 'GET' }));
check('pixel with no identity -> 422', pixelNoId.status === 422, `got ${pixelNoId.status}`);
const pixelBadSig = await call(
  new Request(
    `https://go.affilayer.test/px?offer_id=demo-offer-1&payout=45&idempotency_key=idem-smoke-pixel-3&sig=deadbeef&click_id=${clickId}`,
    { method: 'GET' },
  ),
);
check('pixel with bad signature -> 400', pixelBadSig.status === 400, `got ${pixelBadSig.status}`);

// --- Phase 3.5: public API without a key -> 401 ---------------------------
const v1NoKey = await call(new Request('https://go.affilayer.test/api/v1/offers', { method: 'GET' }));
check('public API without a key -> 401', v1NoKey.status === 401, `got ${v1NoKey.status}`);
const v1BadKey = await call(
  new Request('https://go.affilayer.test/api/v1/stats', {
    method: 'GET',
    headers: { authorization: 'Bearer afk_000000000000000000000000000000000000000000000000' },
  }),
);
check('public API with an unknown key -> 401', v1BadKey.status === 401, `got ${v1BadKey.status}`);

// --- Audit 29 Nov 2026: postback security (C1 / H1 / H2 / M3) -------------
const freshClick = async (offerId = 'demo-offer-1') => {
  const r = await call(new Request(`https://go.affilayer.test/c/AFF1/${offerId}`, { method: 'GET' }));
  return new URL(r.headers.get('Location') ?? 'https://x.invalid/').searchParams.get('click_id');
};
const postSigned = (envX, key, body) => {
  const raw = JSON.stringify(body);
  const sig = createHmac('sha256', key).update(raw, 'utf8').digest('hex');
  return worker.fetch(
    new Request('https://go.affilayer.test/conversion', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-affilayer-signature': sig },
      body: raw,
    }),
    envX,
  );
};

// C1a: the legacy shared secret no longer signs conversions (flag off).
const c1Click = await freshClick();
const legacyRes = await postSigned(env, LEGACY_SECRET, {
  click_id: c1Click, offer_id: 'demo-offer-1', payout: 45, currency: 'USD', idempotency_key: 'idem-c1-legacy',
});
check('C1: conversion signed with legacy POSTBACK_SECRET -> 400 (flag off)', legacyRes.status === 400, `got ${legacyRes.status}`);

// C1b: another advertiser's key cannot sign for this offer.
const crossRes = await postSigned(env, OTHER_ADVERTISER_SECRET, {
  click_id: c1Click, offer_id: 'demo-offer-1', payout: 45, currency: 'USD', idempotency_key: 'idem-c1-cross',
});
check("C1: other advertiser's key -> 400", crossRes.status === 400, `got ${crossRes.status}`);

// C1c: unknown offer answers like a bad signature (no offer-id oracle).
const unknownOfferRes = await postSigned(env, SECRET, {
  click_id: c1Click, offer_id: 'no-such-offer', payout: 45, currency: 'USD', idempotency_key: 'idem-c1-unknown',
});
check('C1: unknown offer -> 400 bad signature', unknownOfferRes.status === 400, `got ${unknownOfferRes.status}`);

// C1d: a forged payout on a CPA offer is ignored — the offer payout is recorded.
const forgedRes = await postSigned(env, SECRET, {
  click_id: c1Click, offer_id: 'demo-offer-1', payout: 9999, currency: 'USD', idempotency_key: 'idem-c1-forged',
});
const forged = await forgedRes.json();
check(
  'C1: CPA body payout 9999 -> recorded at offer payout 45',
  forgedRes.status === 201 && forged.commission === 45 && forged.conversion?.payout === 45,
  `got ${forgedRes.status} ${JSON.stringify(forged)}`,
);
check('C1: reported payout kept for reconciliation', forged.conversion?.metadata?.reported_payout === 9999, JSON.stringify(forged.conversion?.metadata));

// C1e: CPA conversion without payout/currency is accepted (offer decides).
const noPayoutClick = await freshClick();
const noPayoutRes = await postSigned(env, SECRET, { click_id: noPayoutClick, offer_id: 'demo-offer-1', idempotency_key: 'idem-c1-nopayout' });
const noPayout = await noPayoutRes.json();
check('C1: CPA without payout -> 201 at offer payout', noPayoutRes.status === 201 && noPayout.commission === 45, `got ${noPayoutRes.status} ${JSON.stringify(noPayout)}`);

// C1f: CPS keeps the reported sale amount (owner-signed), commission = rate.
const cpsClick = await freshClick('demo-offer-2');
const cpsRes = await postSigned(env, OTHER_ADVERTISER_SECRET, {
  click_id: cpsClick, offer_id: 'demo-offer-2', payout: 100, currency: 'USD', idempotency_key: 'idem-c1-cps',
});
const cps = await cpsRes.json();
check('C1: CPS sale 100 at 10% -> commission 10', cpsRes.status === 201 && cps.commission === 10, `got ${cpsRes.status} ${JSON.stringify(cps)}`);
const cpsNoAmount = await postSigned(env, OTHER_ADVERTISER_SECRET, { click_id: await freshClick('demo-offer-2'), offer_id: 'demo-offer-2', idempotency_key: 'idem-c1-cps-none' });
check('C1: CPS without a sale amount -> 422', cpsNoAmount.status === 422, `got ${cpsNoAmount.status}`);

// C1g: an idempotency key from offer A cannot read back offer B's conversion.
const reuseRes = await postSigned(env, OTHER_ADVERTISER_SECRET, {
  click_id: c1Click, offer_id: 'demo-offer-2', payout: 1, currency: 'USD', idempotency_key: 'idem-c1-forged',
});
check('C1: cross-offer idempotency key reuse -> 409', reuseRes.status === 409, `got ${reuseRes.status}`);

// Legacy flag ON (time-boxed migration aid): POSTBACK_SECRET accepted again.
const envLegacy = { ...env, ALLOW_LEGACY_POSTBACK_SECRET: 'true' };
const legacyClick = await freshClick();
const legacyOnRes = await postSigned(envLegacy, LEGACY_SECRET, {
  click_id: legacyClick, offer_id: 'demo-offer-1', payout: 45, currency: 'USD', idempotency_key: 'idem-c1-legacy-on',
});
check('legacy flag on: POSTBACK_SECRET-signed conversion -> 201', legacyOnRes.status === 201, `got ${legacyOnRes.status}`);
const envLegacyNoOp = { POSTBACK_SECRET: LEGACY_SECRET };
const statsLegacyOff = await worker.fetch(new Request('https://go.affilayer.test/api/stats', { headers: { Authorization: `Bearer ${LEGACY_SECRET}` } }), envLegacyNoOp);
check('operator endpoints: POSTBACK_SECRET bearer -> 401 without the legacy flag', statsLegacyOff.status === 401, `got ${statsLegacyOff.status}`);

// M3: a pixel whose ?click_id= is not covered by the signature is rejected.
const pxClick = await freshClick();
const sig3 = createHmac('sha256', SECRET).update('demo-offer-1|45|idem-px-m3', 'utf8').digest('hex');
const pxUnsigned = await call(new Request(`https://go.affilayer.test/px?offer_id=demo-offer-1&payout=45&idempotency_key=idem-px-m3&sig=${sig3}&click_id=${pxClick}`));
check('M3: pixel with unsigned ?click_id= -> 400', pxUnsigned.status === 400, `got ${pxUnsigned.status}`);
const sig4 = createHmac('sha256', SECRET).update(`demo-offer-1|45|idem-px-m3|${pxClick}`, 'utf8').digest('hex');
const pxSigned = await call(new Request(`https://go.affilayer.test/px?offer_id=demo-offer-1&payout=45&idempotency_key=idem-px-m3&sig=${sig4}&click_id=${pxClick}`));
check('M3: pixel with signed ?click_id= -> 200', pxSigned.status === 200, `got ${pxSigned.status}`);
const pxLegacySig = createHmac('sha256', LEGACY_SECRET).update('demo-offer-1|45|idem-px-legacy', 'utf8').digest('hex');
const pxLegacy = await call(new Request(`https://go.affilayer.test/px?offer_id=demo-offer-1&payout=45&idempotency_key=idem-px-legacy&sig=${pxLegacySig}`, { headers: { cookie: `aff_click=${pxClick}` } }));
check('C1: pixel signed with legacy POSTBACK_SECRET -> 400', pxLegacy.status === 400, `got ${pxLegacy.status}`);

// H1/H2: provider receivers.
const LP_SECRET = 'lospollos-dedicated-secret-do-not-use';
const envProv = { ...env, LOSPOLLOS_POSTBACK_SECRET: LP_SECRET, CPALEAD_POSTBACK_SECRET: 'cpalead-dedicated-secret-do-not-use', MOBIDEA_POSTBACK_SECRET: 'mobidea-dedicated-secret-do-not-use' };
const provClick = await freshClick();
const lpLegacy = await worker.fetch(new Request(`https://go.affilayer.test/api/postbacks/lospollos?s1=${provClick}&sum=5&cid=t1&secret=${LEGACY_SECRET}`), envProv);
check('C1: LosPollos with master POSTBACK_SECRET -> 403', lpLegacy.status === 403, `got ${lpLegacy.status}`);
const lpUnset = await worker.fetch(new Request(`https://go.affilayer.test/api/postbacks/lospollos?s1=${provClick}&sum=5&cid=t1&secret=${LEGACY_SECRET}`), env);
check('C1: LosPollos with no dedicated secret configured -> 403', lpUnset.status === 403, `got ${lpUnset.status}`);
const lpWrongOffer = await worker.fetch(new Request(`https://go.affilayer.test/api/postbacks/lospollos?s1=${provClick}&sum=5&cid=t1&secret=${LP_SECRET}`), envProv);
check('H1: LosPollos postback for a non-LosPollos offer click -> 422', lpWrongOffer.status === 422, `got ${lpWrongOffer.status}`);
const lpHeader = await worker.fetch(new Request(`https://go.affilayer.test/api/postbacks/lospollos?s1=${provClick}&sum=5&cid=t1`, { headers: { 'x-affilayer-postback-secret': LP_SECRET } }), envProv);
check('M10: LosPollos secret accepted from header (then offer check -> 422)', lpHeader.status === 422, `got ${lpHeader.status}`);
const cpaIpOnly = await worker.fetch(new Request(`https://go.affilayer.test/api/postbacks/cpalead?subid=${provClick}&lead_id=l1`, { headers: { 'cf-connecting-ip': '34.69.179.33' } }), envProv);
check('H2: CPAlead relay IP without secret -> 403', cpaIpOnly.status === 403, `got ${cpaIpOnly.status}`);
const envProvLegacy = { ...envProv, ALLOW_LEGACY_POSTBACK_SECRET: 'true' };
const cpaIpLegacy = await worker.fetch(new Request(`https://go.affilayer.test/api/postbacks/cpalead?subid=${provClick}&lead_id=l1`, { headers: { 'cf-connecting-ip': '34.69.179.33' } }), envProvLegacy);
const cpaIpLegacyBody = await cpaIpLegacy.json();
check('H2 migration: legacy flag on, relay IP without secret accepted; non-CPAlead offer recorded but HELD', cpaIpLegacy.status === 200 && cpaIpLegacyBody.held === true, `got ${cpaIpLegacy.status} ${JSON.stringify(cpaIpLegacyBody)}`);
const cpaIpLegacyWrong = await worker.fetch(new Request(`https://go.affilayer.test/api/postbacks/cpalead?subid=${provClick}&lead_id=l1&secret=wrong-secret-value-123456`, { headers: { 'cf-connecting-ip': '34.69.179.33' } }), envProvLegacy);
check('H2 migration: legacy flag on, relay IP with a WRONG secret -> 403', cpaIpLegacyWrong.status === 403, `got ${cpaIpLegacyWrong.status}`);
const cpaOtherIpLegacy = await worker.fetch(new Request(`https://go.affilayer.test/api/postbacks/cpalead?subid=${provClick}&lead_id=l1`, { headers: { 'cf-connecting-ip': '1.2.3.4' } }), envProvLegacy);
check('H2 migration: legacy flag on, other IP without secret -> 403', cpaOtherIpLegacy.status === 403, `got ${cpaOtherIpLegacy.status}`);
const provClick2 = await freshClick();
const lpLegacyOn = await worker.fetch(new Request(`https://go.affilayer.test/api/postbacks/lospollos?s1=${provClick2}&sum=5&cid=t1&secret=${LEGACY_SECRET}`), envProvLegacy);
const lpLegacyOnBody = await lpLegacyOn.json();
check('migration: legacy flag on, LosPollos with master POSTBACK_SECRET accepted; offer mismatch HELD', lpLegacyOn.status === 200 && lpLegacyOnBody.held === true, `got ${lpLegacyOn.status} ${JSON.stringify(lpLegacyOnBody)}`);
const lpLegacyOff = await worker.fetch(new Request(`https://go.affilayer.test/api/postbacks/lospollos?s1=${provClick2}&sum=5&cid=t2&secret=${LP_SECRET}`), envProv);
check('H1: legacy flag off, offer mismatch still -> 422 or duplicate of the held row', lpLegacyOff.status === 422 || lpLegacyOff.status === 200, `got ${lpLegacyOff.status}`);
const lpBadLegacyOn = await worker.fetch(new Request(`https://go.affilayer.test/api/postbacks/lospollos?s1=${provClick}&sum=5&cid=t1&secret=not-the-secret-0000000`), envProvLegacy);
check('migration: legacy flag on, LosPollos with an invalid secret -> 403', lpBadLegacyOn.status === 403, `got ${lpBadLegacyOn.status}`);
const mobLegacy = await worker.fetch(new Request(`https://go.affilayer.test/api/postbacks/mobidea?pub_click_id=${provClick}&money=1&secret=${LEGACY_SECRET}`), envProv);
check('C1: Mobidea with master POSTBACK_SECRET -> 403', mobLegacy.status === 403, `got ${mobLegacy.status}`);

// Config parsing fails closed.
import { advertiserSecrets as parseAdvKeys } from '../dist/index.js';
check('ADVERTISER_POSTBACK_SECRETS invalid JSON -> no keys', parseAdvKeys({ ADVERTISER_POSTBACK_SECRETS: '{nope' }).size === 0);
check('ADVERTISER_POSTBACK_SECRETS short secret ignored', parseAdvKeys({ ADVERTISER_POSTBACK_SECRETS: '{"offer:x":"short"}' }).size === 0);

// L1: Permissions-Policy is a valid directive list (usb=()).
check('L1: permissions-policy has usb=()', ((await call(new Request('https://go.affilayer.test/health'))).headers.get('permissions-policy') ?? '').endsWith('usb=()'));

if (failures > 0) {
  console.log(`${failures} failure(s)`);
  process.exit(1);
}
console.log('all smoke checks passed');
