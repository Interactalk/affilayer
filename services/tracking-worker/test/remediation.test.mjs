// Remediation unit tests (audit 4 Dec 2026, P1/P2 local slice):
//  (b) outbound postback SSRF validation + redirect handling
//  (c) referral-ledger dedupe in SupabaseStore list paths
//  (d) payout double-create guard primitives
// Runs against the compiled dist/ output, no network: fetch is stubbed.
//
// Usage: npm run build && node test/remediation.test.mjs
import { validatePostbackUrl, deliverPostbacks } from '../dist/postbacks.js';
import { tryAcquirePayoutExecution, hasActiveNpPayout } from '../dist/payout-guard.js';
import { SupabaseStore } from '../dist/supabase-store.js';

let failures = 0;
function check(name, cond, extra = '') {
  if (cond) {
    console.log(`ok   ${name}`);
  } else {
    failures++;
    console.log(`FAIL ${name} ${extra}`);
  }
}

// --- (b) validatePostbackUrl -------------------------------------------
const blocked = [
  'http://127.0.0.1/hook',
  'http://127.1/hook', // URL parser normalises to 127.0.0.1
  'http://2130706433/hook', // decimal loopback
  'http://0x7f000001/hook', // hex loopback
  'http://10.0.0.5/hook',
  'http://172.16.3.4/hook',
  'http://172.31.255.255/hook',
  'http://192.168.1.1/hook',
  'http://169.254.169.254/latest/meta-data/', // cloud metadata
  'http://100.64.1.1/hook', // CGNAT
  'http://0.0.0.0/hook',
  'http://[::1]/hook',
  'http://[::]/hook',
  'http://[fe80::1]/hook',
  'http://[fd00::1]/hook',
  'http://[::ffff:127.0.0.1]/hook', // v4-mapped loopback
  'http://[::ffff:169.254.169.254]/hook',
  'https://localhost/hook',
  'https://localhost./hook', // trailing root dot
  'https://foo.localhost/hook',
  'https://metadata.google.internal/computeMetadata/v1/',
  'https://printer.local/hook',
  'https://db.internal/hook',
  'https://intranet/hook', // single-label
  'ftp://example.com/hook',
  'file:///etc/passwd',
  'gopher://example.com/hook',
  'https://user:pass@example.com/hook', // embedded credentials
  'https://example.com:22/hook', // ssh port
  'https://example.com:2375/hook', // docker port
  'https://example.com:6379/hook', // redis port
  'not a url',
];
for (const u of blocked) {
  check(`ssrf blocks ${u}`, validatePostbackUrl(u).ok === false, JSON.stringify(validatePostbackUrl(u)));
}
const allowed = [
  'https://example.com/hook?click_id={click_id}',
  'http://tracker.example.co.uk/postback',
  'https://example.com:8443/hook',
  'http://example.com:8080/hook',
  'https://8.8.8.8/hook', // public IP literal
  'https://[2606:4700:4700::1111]/hook', // public IPv6 literal
  'https://172.32.0.1/hook', // just outside 172.16/12
];
for (const u of allowed) {
  check(`ssrf allows ${u}`, validatePostbackUrl(u).ok === true, JSON.stringify(validatePostbackUrl(u)));
}

// --- (b) deliverPostbacks: blocked URL never fetched, never retried ----
function stubStore() {
  const events = [];
  return { events, recordPostbackEvent: async (e) => { events.push(e); return e; } };
}
{
  const store = stubStore();
  let fetches = 0;
  const events = await deliverPostbacks(
    store,
    [{ id: 'c1', url: 'http://169.254.169.254/latest/meta-data/' }],
    { conversion_id: 'conv-1' },
    { fetchFn: async () => { fetches++; return new Response('x'); }, sleep: async () => {} },
  );
  check('blocked postback not fetched', fetches === 0, `fetches=${fetches}`);
  check('blocked postback recorded failed, 0 attempts',
    events[0].status === 'failed' && events[0].attempts === 0 && /blocked/.test(events[0].error ?? ''),
    JSON.stringify(events[0]));
}

// --- (b) redirect to private host blocked; cross-origin drops signature -
{
  const store = stubStore();
  const seen = [];
  const fetchFn = async (url, init) => {
    seen.push({ url, headers: init.headers, redirect: init.redirect });
    if (seen.length === 1) {
      return new Response(null, { status: 302, headers: { location: 'http://127.0.0.1/admin' } });
    }
    return new Response('ok');
  };
  const events = await deliverPostbacks(
    store,
    [{ id: 'c2', url: 'https://example.com/hook', secret: 's3cret' }],
    { conversion_id: 'conv-2' },
    { fetchFn, sleep: async () => {} },
  );
  check('redirect to loopback blocked after 1 fetch', seen.length === 1 && events[0].status === 'failed'
    && /blocked redirect/.test(events[0].error ?? ''), JSON.stringify({ seen, events }));
  check('fetch uses manual redirects', seen[0].redirect === 'manual');
}
{
  const store = stubStore();
  const seen = [];
  const fetchFn = async (url, init) => {
    seen.push({ url, sig: init.headers['x-affilayer-signature'] });
    if (seen.length === 1) {
      return new Response(null, { status: 302, headers: { location: 'https://other.example.net/hook' } });
    }
    return new Response('ok');
  };
  const events = await deliverPostbacks(
    store,
    [{ id: 'c3', url: 'https://example.com/hook', secret: 's3cret' }],
    { conversion_id: 'conv-3' },
    { fetchFn, sleep: async () => {} },
  );
  check('cross-origin redirect delivered', events[0].status === 'delivered', JSON.stringify(events[0]));
  check('signature sent to origin, dropped cross-origin',
    typeof seen[0].sig === 'string' && seen[1].sig === undefined, JSON.stringify(seen));
}
{
  // Redirect loop: capped, not retried endlessly.
  const store = stubStore();
  let fetches = 0;
  const events = await deliverPostbacks(
    store,
    [{ id: 'c4', url: 'https://example.com/loop' }],
    { conversion_id: 'conv-4' },
    {
      fetchFn: async () => { fetches++; return new Response(null, { status: 302, headers: { location: 'https://example.com/loop' } }); },
      sleep: async () => {},
    },
  );
  check('redirect loop capped at 1 + maxRedirects fetches, 1 attempt',
    fetches === 4 && events[0].attempts === 1 && events[0].status === 'failed',
    `fetches=${fetches} ${JSON.stringify(events[0])}`);
}

// --- (d) payout guard ----------------------------------------------------
{
  const release = tryAcquirePayoutExecution('req-1');
  check('payout guard acquires', typeof release === 'function');
  check('payout guard refuses concurrent same request', tryAcquirePayoutExecution('req-1') === null);
  const other = tryAcquirePayoutExecution('req-2');
  check('payout guard allows different request', typeof other === 'function');
  release();
  release(); // idempotent
  const again = tryAcquirePayoutExecution('req-1');
  check('payout guard re-acquires after release', typeof again === 'function');
  again?.();
  other?.();
  check('active payout: created blocks', hasActiveNpPayout([{ status: 'created' }]) === true);
  check('active payout: awaiting_2fa blocks', hasActiveNpPayout([{ status: 'awaiting_2fa' }]) === true);
  check('active payout: unknown status blocks (fail closed)', hasActiveNpPayout([{ status: 'mystery' }]) === true);
  check('active payout: rejected/failed do not block',
    hasActiveNpPayout([{ status: 'rejected' }, { status: 'failed' }]) === false);
  check('active payout: none do not block', hasActiveNpPayout([]) === false);
}

// --- (c) referral dedupe in SupabaseStore --------------------------------
// tracking_list_conversions joins ledger on conversion_id alone, so a
// conversion with commission + referral rows returns twice.
{
  const convRow = {
    id: 'conv-uuid-1', click_id: 'clk_1', offer_id: '11111111-1111-1111-1111-111111111111',
    affiliate_code: 'AFF1', payout: 20, currency: 'USD', status: 'approved',
    idempotency_key: 'k1', created_at: '2026-12-04T00:00:00Z',
  };
  const rows = [
    { ...convRow, ledger_id: 'led-referral', ledger_amount: 1, ledger_status: 'approved' },
    { ...convRow, ledger_id: 'led-commission', ledger_amount: 20, ledger_status: 'approved' },
    { ...convRow, id: 'conv-uuid-2', click_id: 'clk_2', ledger_id: 'led-2', ledger_amount: 5, ledger_status: 'pending' },
  ];
  const realFetch = globalThis.fetch;
  globalThis.fetch = async () => new Response(JSON.stringify(rows), {
    status: 200, headers: { 'content-type': 'application/json' },
  });
  try {
    const store = new SupabaseStore({
      url: 'https://example.supabase.co', anonKey: 'anon', workerProofSecret: 'proof-secret',
    });
    const conversions = await store.listConversions();
    check('listConversions dedupes referral join rows',
      conversions.length === 2 && conversions[0].id === 'conv-uuid-1',
      JSON.stringify(conversions.map((c) => c.id)));
    const ledger = await store.listLedgerEntries();
    const first = ledger.find((e) => e.conversionId === 'conv-uuid-1');
    check('listLedgerEntries one row per conversion, commission kept',
      ledger.length === 2 && first?.id === 'led-commission' && first?.amount === 20,
      JSON.stringify(ledger));
  } finally {
    globalThis.fetch = realFetch;
  }
}

if (failures > 0) {
  console.log(`\n${failures} failure(s)`);
  process.exit(1);
}
console.log('\nall remediation tests passed');
