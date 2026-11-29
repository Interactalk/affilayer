# Postback secrets — per-advertiser / per-network keys (audit 29 Nov 2026)

Fixes audit findings **C1** (one shared `POSTBACK_SECRET` signed every
conversion and the body chose the payout), **H1** (network receivers skipped
the fraud hold and did not check the click belonged to that network), **H2**
(CPAlead accepted requests on source IP alone), **M3** (pixel `?click_id=` not
signed) and **M10** (master secret in query strings).

## What the Worker accepts now

| Path | Authenticated by | Payout recorded |
| --- | --- | --- |
| `POST /conversion` | HMAC-SHA256 of the raw body (`x-affilayer-signature`) with the **offer owner's key** from `ADVERTISER_POSTBACK_SECRETS` | CPA/CPL/CPC: `offers.payout` (body value ignored, kept as `metadata.reported_payout`). CPS: body `payout` = sale amount, in the offer currency |
| `GET /px` | `sig` = HMAC of `offer_id\|payout\|idempotency_key` (cookie identity) or `offer_id\|payout\|idempotency_key\|click_id` (when `?click_id=` is in the URL), with the offer owner's key | same as above |
| `GET /api/postbacks/cpalead` | `CPALEAD_POSTBACK_SECRET` (`?secret=` or header `x-affilayer-postback-secret`). Relay IP is logged only | `offers.payout` |
| `GET /api/postbacks/lospollos` | `LOSPOLLOS_POSTBACK_SECRET` | reported `sum` × share |
| `GET /api/postbacks/mobidea` | `MOBIDEA_POSTBACK_SECRET` | reported EUR × ECB rate × share |
| `GET /api/stats`, `/api/clicks/:id` | `OPERATOR_TOKEN` | — |

Every network receiver also requires the click to be on an offer of **that**
network (landing-URL marker), and records through the same fraud scoring +
hold queue as `/conversion`.

`POSTBACK_SECRET` is accepted **only** while `ALLOW_LEGACY_POSTBACK_SECRET` is
the string `true` (wrangler var or secret). Default: off. Every legacy use is
logged (`LEGACY shared POSTBACK_SECRET`) so you can see who still depends on it.

## `ADVERTISER_POSTBACK_SECRETS` format

One wrangler secret holding a JSON object. Keys are either an advertiser
profile id (`offers.advertiser_id`) — the key then verifies conversions for
**all** of that advertiser's offers — or `offer:<offer uuid>` for a single
offer. Values are random secrets of at least 16 characters (use
`openssl rand -hex 32`). Invalid JSON = no keys loaded (fails closed).

```json
{
  "3f0c…-advertiser-profile-uuid": "<64 hex chars>",
  "offer:59981861-0701-4dae-a2d6-456b3088c407": "<64 hex chars>"
}
```

Network-imported offers (CPAlead / LosPollos / Mobidea / CJ) need no entry:
they are credited only through their own receiver.

## Rollout (do in this order)

1. **Generate secrets** (locally, never in chat / tickets):
   `openssl rand -hex 32` once each for CPAlead, LosPollos, Mobidea, and one
   per direct advertiser that posts conversions.
2. **Set the Worker secrets** (`services/tracking-worker`):
   ```bash
   npx wrangler secret put CPALEAD_POSTBACK_SECRET
   npx wrangler secret put LOSPOLLOS_POSTBACK_SECRET
   npx wrangler secret put MOBIDEA_POSTBACK_SECRET      # dormant, still set it
   npx wrangler secret put ADVERTISER_POSTBACK_SECRETS  # paste the JSON
   ```
   Optional, only if a direct advertiser cannot switch keys on deploy day:
   `npx wrangler secret put ALLOW_LEGACY_POSTBACK_SECRET` → `true`
   (remove it as soon as they have switched; watch logs for "LEGACY").
3. **Update the network postback URLs** (before or right after the deploy —
   between the two, postbacks 403 and the networks retry):
   - CPAlead dashboard → Postback URL:
     `https://go.affilayer.com/api/postbacks/cpalead?subid={subid}&payout={payout}&lead_id={lead_id}&campaign_id={campaign_id}&secret=<CPALEAD_POSTBACK_SECRET>`
     (CPAlead used to be registered **without** a secret — it now needs one.)
   - LosPollos cabinet → Global Postback:
     `https://go.affilayer.com/api/postbacks/lospollos?s1={s1}&sum={sum}&cid={cid}&secret=<LOSPOLLOS_POSTBACK_SECRET>`
     (this replaces the URL that carried the master `POSTBACK_SECRET`).
   - Mobidea (at activation only):
     `https://go.affilayer.com/api/postbacks/mobidea?pub_click_id={{EXTERNAL_ID}}&money={{MONEY}}&secret=<MOBIDEA_POSTBACK_SECRET>`
4. **Send each direct advertiser their own key** (out of band) and the new
   pixel rule: when `click_id` is in the pixel URL it must be part of the
   signed message.
5. **Deploy** the Worker (`npx wrangler deploy`).
6. **Rotate `POSTBACK_SECRET`** (it has been in a third-party dashboard URL):
   `npx wrangler secret put POSTBACK_SECRET` with a fresh value, or delete it
   (`npx wrangler secret delete POSTBACK_SECRET`) once nothing logs "LEGACY".
   Confirm `OPERATOR_TOKEN` is set and differs from every other secret.
7. **Verify**: a CPAlead/LosPollos test conversion returns 200 with
   `held:false|true`; `curl -i "https://go.affilayer.com/api/postbacks/lospollos?s1=x&sum=1&cid=x&secret=<old POSTBACK_SECRET>"`
   returns 403.
8. **Review history**: conversions recorded before the fix through
   `/conversion`, `/px` or the receivers with a payout different from the
   offer payout, or on clicks whose offer is not that network's, should be
   checked in the admin queue before the next payout run.
