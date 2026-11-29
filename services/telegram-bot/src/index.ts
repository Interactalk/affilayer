/**
 * AffiLayer Telegram affiliate bot Worker — @Affilayer_Bot.
 *
 * Webhook endpoint for Telegram updates (migration 044). The bot shows an
 * affiliate ONLY their own earnings, their own actions, and when they get
 * paid (USDT, $50 minimum, Net-30). It never names backend providers, the
 * business model, tracking mechanics, margins, or another affiliate's data.
 * Offer lists are mainstream only — Adult / Dating / Gambling verticals
 * are filtered out in the DB (telegram_list_offers).
 *
 * Env (wrangler secrets, never values in code):
 *   TELEGRAM_BOT_TOKEN       — @BotFather token (dashboard ferry only).
 *   TELEGRAM_WEBHOOK_SECRET  — Telegram sends it back in the
 *     X-Telegram-Bot-Api-Secret-Token header; verified when set.
 *   NP_WORKER_PROOF          — shared with the tracking Worker; proofs are
 *     hex(HMAC-SHA256(function name, secret)) — same as np_check_proof.
 * Env (wrangler [vars], public values):
 *   SUPABASE_URL, SUPABASE_ANON_KEY
 *
 * Routes:
 *   GET  /health            — liveness probe.
 *   POST /telegram/webhook  — Telegram updates.
 */

interface Env {
  TELEGRAM_BOT_TOKEN?: string;
  TELEGRAM_WEBHOOK_SECRET?: string;
  NP_WORKER_PROOF?: string;
  SUPABASE_URL: string;
  SUPABASE_ANON_KEY: string;
}

type Json = Record<string, unknown>;

const TRACKING_URL = 'https://go.affilayer.com';
const DASHBOARD_URL = 'https://affilayer.com/app/affiliate';
const MIN_PAYOUT_USD = 50;

function money(n: unknown): string {
  const v = typeof n === 'number' ? n : Number(n ?? 0);
  return `$${(Number.isFinite(v) ? v : 0).toFixed(2)}`;
}

function str(v: unknown): string | undefined {
  return typeof v === 'string' && v !== '' ? v : undefined;
}

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

/** hex(HMAC-SHA256(subject, secret)) — mirrors np_check_proof. */
async function workerProof(subject: string, secret: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(subject));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function rpc<T>(env: Env, fn: string, params: Json): Promise<T> {
  if (!env.NP_WORKER_PROOF) throw new Error(`supabase rpc ${fn}: NP_WORKER_PROOF is not configured`);
  const res = await fetch(`${env.SUPABASE_URL}/rest/v1/rpc/${fn}`, {
    method: 'POST',
    headers: {
      apikey: env.SUPABASE_ANON_KEY,
      Authorization: `Bearer ${env.SUPABASE_ANON_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ ...params, p_proof: await workerProof(fn, env.NP_WORKER_PROOF) }),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`supabase rpc ${fn} failed: ${res.status} ${text.slice(0, 200)}`);
  }
  return (await res.json()) as T;
}

async function tgSend(env: Env, chatId: number | string, text: string): Promise<void> {
  if (!env.TELEGRAM_BOT_TOKEN) throw new Error('TELEGRAM_BOT_TOKEN is not configured');
  const res = await fetch(`https://api.telegram.org/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ chat_id: chatId, text }),
  });
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(`telegram sendMessage failed: ${res.status} ${body.slice(0, 200)}`);
  }
}

const HELP_TEXT =
  'AffiLayer bot — commands:\n' +
  '/balance — your approved balance and pending earnings\n' +
  '/offers — top live offers with your tracking links\n' +
  '/link — how to make your first tracking link\n' +
  '/support <message> — send a message to the team\n' +
  '/unlink — disconnect this Telegram account\n' +
  '/help — this list';

const LINK_STEPS =
  'To link your AffiLayer account:\n' +
  '1. Open your dashboard → Profile → Telegram bot\n' +
  '2. Copy your one-time code (it lasts 15 minutes)\n' +
  '3. Send it here as /start YOURCODE\n' +
  '\n' +
  'Your dashboard: ' + DASHBOARD_URL;

interface Profile {
  profile_id: string;
  affiliate_code: string;
}

async function getProfile(env: Env, chatId: string): Promise<Profile | null> {
  const row = await rpc<Json | null>(env, 'telegram_get_profile', { p_chat_id: chatId });
  if (!row || typeof row !== 'object') return null;
  const code = str(row.affiliate_code);
  const id = str(row.profile_id);
  return code && id ? { profile_id: id, affiliate_code: code } : null;
}

function payoutLabel(o: Json): string {
  const model = str(o.payout_model) ?? 'CPA';
  const payout = typeof o.payout === 'number' ? o.payout : 0;
  const rateBps = typeof o.rate_bps === 'number' ? o.rate_bps : null;
  const kind = str(o.conversion_type) ?? 'sale';
  if (model === 'CPS' && rateBps !== null) return `${(rateBps / 100).toFixed(rateBps % 100 === 0 ? 0 : 2)}% per sale`;
  return `${money(payout)} per ${kind}`;
}

function countriesLabel(o: Json): string {
  const countries = Array.isArray(o.countries) ? (o.countries as unknown[]).filter((c): c is string => typeof c === 'string') : [];
  if (countries.length === 0) return 'Worldwide';
  if (countries.length <= 3) return countries.join(', ');
  return `${countries.slice(0, 3).join(', ')} +${countries.length - 3} more`;
}

async function handleBalance(env: Env, chatId: string): Promise<string> {
  const profile = await getProfile(env, chatId);
  if (!profile) return 'This Telegram account is not linked yet.\n\n' + LINK_STEPS;
  const bal = await rpc<Json>(env, 'telegram_get_balance', { p_chat_id: chatId });
  if (bal.ok !== true) return 'Could not read your balance right now — try again in a minute.';
  const approved = money(bal.approved_balance);
  const pending = money(bal.pending_earnings);
  const ready =
    typeof bal.approved_balance === 'number' && bal.approved_balance >= MIN_PAYOUT_USD
      ? 'You can request a payout from the Payouts page in your dashboard.'
      : `You can request a payout once your approved balance reaches $${MIN_PAYOUT_USD}.`;
  return (
    `Your balance\n` +
    `Approved: ${approved}\n` +
    `Waiting to be approved: ${pending}\n` +
    `\n${ready}\n` +
    `Payouts go out monthly (Net-30), by USDT or bank transfer.`
  );
}

async function handleOffers(env: Env, chatId: string): Promise<string> {
  const profile = await getProfile(env, chatId);
  if (!profile) return 'This Telegram account is not linked yet.\n\n' + LINK_STEPS;
  const res = await rpc<Json>(env, 'telegram_list_offers', { p_chat_id: chatId, p_limit: 10 });
  if (res.ok !== true || !Array.isArray(res.offers) || res.offers.length === 0) {
    return 'No live offers right now — check back soon.';
  }
  const lines = (res.offers as Json[]).map((o) => {
    const name = str(o.name) ?? 'Offer';
    const link = `${TRACKING_URL}/c/${profile.affiliate_code}/${str(o.id) ?? ''}`;
    const approval = o.approval_required === true ? ' (needs approval — apply in your dashboard)' : '';
    return `• ${name} — ${payoutLabel(o)} (${countriesLabel(o)})${approval}\n  ${link}`;
  });
  return `Top live offers:\n\n${lines.join('\n\n')}\n\nShare a link and results from it earn to you.`;
}

const LINK_HOWTO =
  'Your first tracking link, in 2 minutes:\n' +
  '1. Open your dashboard → Offers\n' +
  '2. Pick an offer and tap Get tracking link\n' +
  '3. Copy it and share it where your people are — your channel, a group, your page\n' +
  '\n' +
  'Or send /offers here and use a link straight from the list.';

async function handleSupport(env: Env, chatId: string, text: string): Promise<string> {
  const profile = await getProfile(env, chatId);
  if (!profile) return 'This Telegram account is not linked yet.\n\n' + LINK_STEPS;
  if (!text) {
    return 'Send your message like this:\n/support I need help with my payout\n\nThe team will reply in your dashboard.';
  }
  if (text.length > 2000) return 'That message is too long — keep it under 2000 characters.';
  const res = await rpc<Json>(env, 'telegram_create_ticket', {
    p_chat_id: chatId,
    p_subject: text.slice(0, 80),
    p_description: text,
  });
  if (res.ok !== true) return 'Could not send that right now — try again in a minute.';
  const shortId = String(res.ticket_id ?? '').slice(0, 8);
  return `Sent to the team. They will reply in your dashboard.${shortId ? `\nTicket: ${shortId}` : ''}`;
}

async function handleStart(env: Env, chatId: string, arg: string): Promise<string> {
  if (!arg) {
    const profile = await getProfile(env, chatId);
    if (profile) {
      return (
        `Welcome back — your account ${profile.affiliate_code} is linked.\n\n` +
        HELP_TEXT +
        `\n\nSend /balance to check your earnings.`
      );
    }
    return 'Welcome to AffiLayer.\n\n' + LINK_STEPS;
  }
  const res = await rpc<Json>(env, 'telegram_redeem_link_code', {
    p_code: arg.toUpperCase(),
    p_chat_id: chatId,
  });
  if (res.ok !== true) {
    const err = str(res.error);
    if (err === 'chat_linked_elsewhere') {
      return 'This Telegram account is already linked to another AffiLayer account. Use /unlink on that account first, or link with a different Telegram account.';
    }
    return 'That code did not work — codes last 15 minutes and work once.\n\nGet a fresh one in your dashboard → Profile → Telegram bot, then send /start YOURCODE here.';
  }
  const code = str(res.affiliate_code) ?? '';
  const already = res.already_linked === true;
  return (
    `${already ? 'Already linked' : 'Your account is linked'} — welcome, ${code}.\n\n` +
    HELP_TEXT +
    `\n\nSend /balance to check your earnings.`
  );
}

async function handleUnlink(env: Env, chatId: string): Promise<string> {
  const res = await rpc<Json>(env, 'telegram_unlink', { p_chat_id: chatId });
  if (res.ok === true) return 'Unlinked. This Telegram account is no longer connected to AffiLayer. Send /start YOURCODE any time to link again.';
  return 'Nothing to unlink — this Telegram account is not linked to AffiLayer.';
}

/** Tiny per-isolate rate guard: 30 messages per chat per minute. */
const rateWindow = new Map<string, { count: number; resetAt: number }>();
function rateLimited(chatId: string): boolean {
  const now = Date.now();
  const entry = rateWindow.get(chatId);
  if (!entry || now >= entry.resetAt) {
    rateWindow.set(chatId, { count: 1, resetAt: now + 60_000 });
    return false;
  }
  entry.count += 1;
  return entry.count > 30;
}

async function handleUpdate(env: Env, update: Json): Promise<void> {
  const message = update.message as Json | undefined;
  if (!message || typeof message !== 'object') return;
  const text = str(message.text);
  const chat = message.chat as Json | undefined;
  const chatIdRaw = chat?.id;
  if (!text || chatIdRaw === undefined || chatIdRaw === null) return;
  const chatId = String(chatIdRaw);
  if (rateLimited(chatId)) return;

  const [command, ...rest] = text.trim().split(/\s+/);
  const base = command.split('@')[0].toLowerCase();
  const arg = rest.join(' ').trim();

  let reply: string;
  try {
    switch (base) {
      case '/start':
        reply = await handleStart(env, chatId, arg);
        break;
      case '/balance':
        reply = await handleBalance(env, chatId);
        break;
      case '/offers':
        reply = await handleOffers(env, chatId);
        break;
      case '/link':
        reply = LINK_HOWTO;
        break;
      case '/support':
        reply = await handleSupport(env, chatId, arg);
        break;
      case '/unlink':
        reply = await handleUnlink(env, chatId);
        break;
      case '/help':
        reply = HELP_TEXT;
        break;
      default:
        reply = `I did not understand that.\n\n${HELP_TEXT}`;
    }
  } catch (e) {
    console.error('telegram handler error', e instanceof Error ? e.message : String(e));
    reply = 'Something went wrong on our side — try again in a minute.';
  }
  await tgSend(env, chatId, reply);
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);
    if (request.method === 'GET' && url.pathname === '/health') {
      return jsonResponse({ ok: true, service: 'affilayer-telegram-bot' });
    }
    if (request.method === 'POST' && url.pathname === '/telegram/webhook') {
      // The secret header is verified first: an update without it is
      // rejected even while the bot token is still missing, so a forged
      // update can never reach the handler.
      if (env.TELEGRAM_WEBHOOK_SECRET) {
        const header = request.headers.get('x-telegram-bot-api-secret-token');
        if (header !== env.TELEGRAM_WEBHOOK_SECRET) {
          return jsonResponse({ error: 'unauthorized' }, 401);
        }
      }
      // Fail closed when the bot token is not set: Telegram retries the
      // delivery, so the update is not silently dropped.
      if (!env.TELEGRAM_BOT_TOKEN) {
        return jsonResponse({ error: 'bot token not configured' }, 503);
      }
      let update: Json;
      try {
        update = (await request.json()) as Json;
      } catch {
        return jsonResponse({ error: 'invalid json' }, 400);
      }
      // Answer Telegram at once; run the handler in the background so a
      // slow DB call cannot make Telegram retry the update.
      ctx.waitUntil(handleUpdate(env, update));
      return jsonResponse({ ok: true });
    }
    return jsonResponse({ error: 'not found' }, 404);
  },
};
