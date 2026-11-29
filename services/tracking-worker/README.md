# @affilayer/tracking-worker

Cloudflare Worker port of `services/tracking` (the Fastify tracking service).
Same routes, same behavior, same in-memory store semantics.

## Routes

| Method | Path | Behavior |
| --- | --- | --- |
| GET | `/health` | `{ ok: true }` |
| GET | `/c/:affiliateCode/:offerId` | Records a click, 302 to the offer landing URL with `?click_id=clk_…` |
| GET | `/s/:smartlinkCode` | Deterministic SmartLink pick (highest payout, id asc), records a click, 302 |
| POST | `/conversion` | HMAC-signed JSON (offer owner's key from `ADVERTISER_POSTBACK_SECRETS`), idempotent, deduped. CPA/CPL/CPC record the offer's payout (body payout ignored). 201 new, 200 `{ duplicate: true }` on replay, 400 bad signature / invalid fields |
| GET | `/api/stats` | Server-side aggregation over recorded events only |
| GET | `/api/clicks/:clickId` | Click + its conversion (if any) |

Postback macros: `{click_id} {conversion_id} {payout} {currency} {status} {sub1}`.
Signature header: `x-affilayer-signature` (HMAC-SHA256 hex over the raw body,
optional `sha256=` prefix).

## Store — read this

**In-memory only, per Worker isolate, ephemeral.** Clicks, conversions, and
ledger entries recorded in one isolate are not visible in another and are lost
when the isolate recycles. This is the same as the Fastify service's dev
default (in-memory when `DATABASE_URL` is unset). Do not treat Worker stats as
financial truth for production volume — use `services/tracking` with Postgres
for durable tracking.

## Secrets

See [`docs/POSTBACK-SECRETS.md`](../../docs/POSTBACK-SECRETS.md):
`ADVERTISER_POSTBACK_SECRETS` (JSON, per-advertiser / per-offer keys),
`CPALEAD_POSTBACK_SECRET`, `LOSPOLLOS_POSTBACK_SECRET`,
`MOBIDEA_POSTBACK_SECRET`, `OPERATOR_TOKEN`. The old shared `POSTBACK_SECRET`
is only honoured while `ALLOW_LEGACY_POSTBACK_SECRET=true` (default off).
Values are kept outside the repo. Never commit them.

## Develop

```bash
npm install
npm run build        # tsc
npm test             # build + node smoke test (no Cloudflare account needed)
npx wrangler dev --remote
```

## Deploy

```bash
npx wrangler deploy            # Worker affilayer-tracking, route go.affilayer.com
# secrets: see docs/POSTBACK-SECRETS.md (set them BEFORE deploying)
```

The `[[routes]]` entry in `wrangler.toml` attaches `go.affilayer.com`
(zone `affilayer.com`) at deploy time; Cloudflare provisions the DNS record.
