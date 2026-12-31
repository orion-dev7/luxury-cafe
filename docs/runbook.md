# Launch & Operations Runbook — Luxury Café

This runbook covers the operational work around launch: environment checks,
deployment, smoke/load checks, branch QR printing, payment verification
fallbacks, key rotation, backup/restore and the first 48 hours after go-live.

External accounts, credentials and real branch data are tracked in
`thingsyouhavetodo.md`; this document assumes those are provided in the
server's gitignored `backend/.env` and entered in the admin. Never commit
real secrets or treat a code check as proof that an external account works.

---

## 0. Product invariants to protect

- **Pay-first:** `AWAITING_PAYMENT` orders never appear on the order board or
  kitchen preparation. Only verified/manually approved/paid orders move
  forward. Unpaid orders expire after `ORDER_EXPIRY_MINUTES` (default 30).
- **One QR code per branch:** `Public URL /b/<slug>`. There are no per-table
  QR codes, tokens or Tables admin. Old `/b/<slug>?t=...` links simply open
  the branch menu.
- **Optional table number:** dine-in checkout accepts an optional positive
  integer table number; it is free-form and not validated against a table
  collection. Phone is required for dine-in/pickup; delivery may use the
  address phone.
- **Branch scoping:** `OWNER` sees all branches; `ADMIN` only assigned
  branches. Verify branch scoping after any staff/role change.
- **Pricing:** server-owned ETB totals, 15% VAT-inclusive, no service charge;
  delivery zones own their fee and minimum order.
- **Direct transfer + verification:** branch Telebirr/CBE/other accounts are
  shown to customers; Verify.ET automates checks when configured; manual admin
  review is always available.

---

## 1. Pre-launch preflight

Run from the repository root unless noted. Required human/external items are
in `thingsyouhavetodo.md`.

### 1.1 Environment and configuration

```bash
cd backend
cp .env.example .env   # only if .env does not exist
# Fill real values in .env (never commit it)
npm run env:check
```

`env:check` prints secret-free readiness for MongoDB, JWT secret, public/admin
URLs, CORS allowlist, order timezone, Cloudinary, Verify.ET, Telegram,
AfroMessage SMS, DLR secret and Web Push. In production (`NODE_ENV=production`)
it exits non-zero for a weak/placeholder `JWT_SECRET`, missing/invalid
`CORS_ORIGINS`, and reports pending production checks. The server also refuses
to boot with invalid production JWT/CORS config.

Production checklist:

- [ ] `NODE_ENV=production`.
- [ ] `MONGODB_URI` is the Atlas URI (never local MongoDB for launch).
- [ ] `JWT_SECRET` is 32+ random characters (`openssl rand -base64 48`).
- [ ] `CORS_ORIGINS` lists the exact `https://` browser origins, comma-separated,
      no paths or trailing slashes. If admin and API are on different sites
      (not subdomains), set `ADMIN_COOKIE_SAMESITE=none`.
- [ ] `PUBLIC_BASE_URL` and `ADMIN_BASE_URL` are the public HTTPS URLs; QR codes
      and admin deep links use them. `API_BASE_URL` is the public API HTTPS
      origin (SMS DLR callback uses it).
- [ ] `ORDER_TIMEZONE=Africa/Addis_Ababa`, `ORDER_EXPIRY_MINUTES=30` (or agreed).
- [ ] Verify.ET key + webhook secret set; webhook URL registered as
      `https://<api-host>/api/webhooks/verify-et`.
- [ ] Telegram bot token + webhook secret set; webhook registered as
      `https://<api-host>/api/webhooks/telegram`; owner and branch groups paired.
- [ ] AfroMessage API key + approved sender ID set; DLR secret set if desired;
      `API_BASE_URL` points at the public API.
- [ ] Cloudinary cloud name/key/secret set.
- [ ] VAPID public/private keys generated and set; frontend served over HTTPS.
- [ ] `NEXT_PUBLIC_API_URL` on the frontend points at the public API.

### 1.2 Database and data

- [ ] **Back up/snapshot the Atlas cluster** before seeding or migrating.
- [ ] Create indexes on the production database:
      `cd backend && npm run db:indexes`
      (enforces unique `publicToken`, branch/order number, globally unique
      transaction references across all branches/days/banks and notification
      dedupe; Mongoose autoIndex is off in production).
- [ ] Seed only if provisioning a fresh demo/lab database; for real launch
      create the real owner account or immediately change the seeded demo
      credentials:
      `owner@luxurycafe.et / Owner123!`,
      `bole@luxurycafe.et / Admin123!`,
      `kazanchis@luxurycafe.et / Admin123!`.
- [ ] Per branch: localized names, TIN (optional), receipt print profile,
      receiving accounts (Telebirr/CBE/other), delivery zones/fees/minimums,
      delivery hours, opening hours, open/accepting-orders state, Telegram
      group id, logo/banner (if used).
- [ ] Menu: categories/foods with prices, availability, translated names and
      descriptions, options/allergens/prep/pairings, images. Use the admin
      trilingual completeness indicators.
- [ ] Owner Telegram pairing complete; branch group pairing complete.
- [ ] Change demo passwords if the database was seeded.

### 1.3 Automated checks before deploy

```bash
# Backend types, build, pure tests (full DB-backed suite needs a test DB)
cd backend && npx tsc --noEmit && npm run build
npm test -- --runInBand   # CI runs this against mongo:7 / a test DB

# Frontend lint, types, unit tests, production build
cd ../frontend && npm run lint && npx tsc --noEmit && npm test && npm run build
```

Do not point the test suite at production: test setup drops the
`digital_menu_test` database.

### 1.4 Print and place branch QR codes

- [ ] In Admin → **Branches**, open **Branch QR** for each active branch.
- [ ] Confirm the link uses the production `PUBLIC_BASE_URL` and resolves to
      `/b/<slug>`.
- [ ] Download PNG or Print the one-page sheet; use a clear contrast, test scan
      with a real phone camera on the printed size, and make sure no per-table
      QR sheets from the old system remain in use.
- [ ] Table-number stickers can stay optional: guests may enter the table
      number at checkout or leave it blank. Old `/b/<slug>?t=...` table QR
      links still open the branch menu but do not carry table context.
- [ ] If a branch slug changes, reprint its QR code (the old URL stops
      resolving).

---

## 2. Deployment

Topology: one Node API process (`backend/dist/server.js`), one Next.js app
(`next start`), Atlas MongoDB, Cloudinary, reverse proxy/HTTPS. The API has
in-memory rate limiting and menu cache, designed for a single API instance; if
scaling horizontally, move the rate-limit store to Redis and verify menu cache
invalidation across instances.

The repo ships a Docker Compose stack (`docker-compose.prod.yml`, `deploy/`)
that runs the API, web app and Caddy on one VPS. Caddy terminates HTTPS and
serves the web app and API from **one origin** (`/api/*` → API, everything else
→ web), so the admin session cookie is first-party and only one certificate is
needed.

### Option A — Docker Compose on a VPS (recommended)

1. Point the domain's DNS `A`/`AAAA` record at the VPS and allow inbound ports
   `80`/`443` in the firewall (Caddy obtains/renews TLS automatically).
2. Fill `backend/.env` with the production values from §1.1. For the single
   origin `https://menu.example.com`, set:
   - `PUBLIC_BASE_URL=https://menu.example.com`
   - `ADMIN_BASE_URL=https://menu.example.com`
   - `API_BASE_URL=https://menu.example.com` (webhooks/DLR callbacks use this)
   - `CORS_ORIGINS=https://menu.example.com`
   - `NODE_ENV=production`, strong `JWT_SECRET`, Atlas `MONGODB_URI` with an
     explicit database name (e.g. `.../luxury_cafe`), and the provider secrets.
3. Create the Compose settings:
   ```bash
   cp deploy/env.example deploy/.env
   # edit APP_DOMAIN; keep NEXT_PUBLIC_API_URL=same-origin for the single-origin
   # stack (or use a full https:// API origin if web and API are on separate hosts)
   ```
4. Build and start (from repo root):
   ```bash
   docker compose --env-file deploy/.env -f docker-compose.prod.yml up -d --build
   docker compose --env-file deploy/.env -f docker-compose.prod.yml ps
   ```
   `NEXT_PUBLIC_API_URL` is baked into the web bundle at build time — rebuild
   (`up -d --build`) after changing the domain.
5. Run indexes once against the production database:
   ```bash
   docker compose --env-file deploy/.env -f docker-compose.prod.yml \
     exec api npm run db:indexes:prod
   ```
   For a fresh demo/lab database only, seed with unique production passwords
   (`SEED_OWNER_PASSWORD`, `SEED_BOLE_ADMIN_PASSWORD`,
   `SEED_KAZANCHIS_ADMIN_PASSWORD` in `backend/.env`; the production seed
   refuses the built-in demo passwords and deletes existing collections):
   ```bash
   docker compose --env-file deploy/.env -f docker-compose.prod.yml \
     exec api npm run seed:prod
   ```
6. Verify `https://<domain>/api/health` reports `db=connected`, then run the
   smoke checks below (`SMOKE_API_URL` and `SMOKE_WEB_URL` are the same origin).
7. Confirm webhook delivery with provider test pings (Verify.ET "Send test",
   Telegram test message, SMS test in Admin → Notifications). Register webhooks
   at `https://<domain>/api/webhooks/verify-et`,
   `https://<domain>/api/webhooks/telegram` and
   `https://<domain>/api/webhooks/afromessage`.
8. Verify branch QR, admin login, one real small payment/order per branch
   (or a controlled test order per bank) before announcing the launch.

### Option B — systemd / manual processes

1. Confirm preflight (§1) and take an Atlas snapshot.
2. Deploy backend: `cd backend && npm ci && npm run build`, then start with
   pm2/systemd (example below).
3. Run `npm run db:indexes` once with production env (or confirm indexes).
4. Deploy frontend: `cd frontend && npm ci && npm run build`, then
   `npm run start` behind HTTPS.
5. Verify `/api/health` reports `db=connected` and run the smoke checks below.
6. Confirm webhook delivery with provider test pings (Verify.ET "Send test",
   Telegram test message, SMS test in Admin → Notifications).
7. Verify branch QR, admin login, one real small payment/order per branch
   (or a controlled test order per bank) before announcing the launch.

Example systemd units (adjust paths/user):

```ini
# /etc/systemd/system/luxury-cafe-api.service
[Service]
WorkingDirectory=/srv/luxury-cafe/backend
EnvironmentFile=/srv/luxury-cafe/backend/.env
ExecStart=/usr/bin/node dist/server.js
Restart=always
RestartSec=5
```

```ini
# /etc/systemd/system/luxury-cafe-web.service
[Service]
WorkingDirectory=/srv/luxury-cafe/frontend
Environment=NODE_ENV=production
ExecStart=/usr/bin/npm run start
Restart=always
RestartSec=5
```

Reverse proxy (nginx/Caddy) terminates TLS and forwards to API port `5001` and
web port `4000`. Ensure `X-Forwarded-For` reaches the API (Express `trust proxy`
is enabled in production) so rate limits are per client IP, and never expose
MongoDB/Cloudinary secrets to the frontend.

### Post-deploy smoke

```bash
cd backend
# Read-only checks against the live stack (API health + DB, branches, menu +
# ETag 304, branch page + admin login HTML)
SMOKE_API_URL=https://api.example.com \
SMOKE_WEB_URL=https://menu.example.com \
SMOKE_BRANCH_SLUG=bole \
npm run smoke:launch

# Read load: 50 concurrent menu reads
LOAD_SMOKE_API_URL=https://api.example.com \
LOAD_SMOKE_BRANCH_SLUG=bole \
npm run load:smoke

# Order load smoke ONLY on staging/test DB (writes real AWAITING_PAYMENT
# orders; expects 201 up to the 30/min limiter then 429s)
LOAD_SMOKE_API_URL=https://api-staging.example.com \
LOAD_SMOKE_BRANCH_SLUG=bole \
LOAD_SMOKE_MODE=orders LOAD_SMOKE_ALLOW_WRITES=1 \
npm run load:smoke
```

`smoke:launch` exits non-zero on any failed step. `load:smoke` reports status
counts and p50/p95/max latency; in `read` mode no writes occur, and in `orders`
mode 429s above the per-IP limit are expected while any 5xx fails the run.

---

## 3. Payment verification and fallbacks

### Normal flow

1. Customer orders and receives branch payment instructions (exact amount,
   order reference as transfer remark, branch accounts).
2. Customer transfers and submits bank + transaction reference (optionally a
   receipt screenshot if Cloudinary + Verify.ET image processing are enabled).
3. Verify.ET API/webhook checks the transfer; verified orders become `PAID` and
   appear on the order board, trigger Telegram/SMS/push/dashboard alerts.
4. If Verify.ET is unconfigured, unavailable, out of credits, or the result is
   ambiguous, the attempt lands in **Admin → Payments** for manual review.

### Verify.ET down / out of credits

- Orders must keep flowing for manual review — do **not** disable ordering or
  turn off the review queue. The review queue is the guaranteed fallback.
- In **Payments**, compare the submitted reference, amount and receiving
  account against the branch's bank statement/SMS, then **Approve** or
  **Reject**. Every decision is audited with the reviewer and time.
- Rejection is one click and keeps the order `AWAITING_PAYMENT` (`FAILED`
  attempt) so the customer can retry with a correct reference; duplicate
  references are blocked.
- If Verify.ET is out of credits, top up or leave manual review active; record
  the incident and check backlog twice per shift until restored.
- Never click **Mark paid / Cash** unless cash was actually received.

### Duplicate references, underpayment, wrong account

- Every transaction reference is unique globally across all branches, days
  and banks. Reusing a receipt reference on another branch or a later day is
  rejected by the duplicate-reference guard; the order stays unpaid/rejected
  for review. Rejected, expired and refunded attempts keep their reference
  consumed permanently — the customer must pay again and submit a new
  reference. Do not delete payment attempts to "free" a reference.
- Underpayment or wrong-account cases land in manual review or are rejected;
  approve only after confirming the money reached the branch account.
- Amount/account mismatch lands in review or is rejected by verification;
  approve only after confirming the money reached the branch account.
- If a customer paid to the wrong account or overpaid, handle per branch policy
  and record the decision in the payment audit note.

### Cancellation requests and refunds

- Customers can request cancellation from tracking while `AWAITING_PAYMENT` or
  `PAID`; staff see the alert and confirm cancellation from the order drawer.
- Later-stage orders hide the request action; handle exceptions by contacting
  the customer and using staff cancellation/refund flows, recording reference
  and note.
- Refunds are recorded on the paid order and excluded from paid revenue in
  reports; reconcile the actual transfer outside the app.

### Verify.ET webhook replay/test

- Webhook endpoint: `POST /api/webhooks/verify-et` with raw-body HMAC
  verification against `VERIFY_ET_WEBHOOK_SECRET`; replay is idempotent via
  attempt/event handling. Use the Verify.ET dashboard "Send test" after deploy.
- If a webhook is missed, the verification poller and manual review queue still
  recover the state; do not manually edit MongoDB payment fields to force paid.

---

## 4. Notifications (Telegram, SMS, Web Push, dashboard)

- **Telegram:** webhook `POST /api/webhooks/telegram` validates
  `X-Telegram-Bot-Api-Secret-Token`. Re-register with `setWebhook` if the
  secret changes. If Telegram is down, SMS/push/dashboard notifications still
  proceed; the outbox retries with backoff and shows `DEAD` deliveries visibly.
- **SMS (AfroMessage):** requires API key + approved sender ID. DLR callback is
  `POST /api/webhooks/afromessage` (signed with `AFROMESSAGE_DLR_SECRET` when
  set, or `?secret=` appended to the callback URL). If provider is down, retry
  from outbox logic or use dashboard/Telegram; watch outbox backlog.
- **Web Push:** requires VAPID keys and HTTPS. On iOS 16.4+ Safari, push only
  works after **Share → Add to Home Screen**. Test from Admin → Notifications
  (send test per channel). Re-subscribe the counter device if keys rotate.
- **Dashboard SSE:** in-memory replay via `Last-Event-ID`; a single API process
  keeps replay stable. On reconnect, the dashboard refetches missed state.

---

## 5. Key rotation and credential changes

Rotate after any suspected exposure or staff departure; schedule routine
rotation for provider secrets. Update `.env`/provider dashboards, restart the
API, and re-test.

| Secret | Rotation steps / effects |
| --- | --- |
| `JWT_SECRET` | Generate `openssl rand -base64 48`, update `.env`, restart API. All admin sessions are invalidated immediately; staff sign in again. |
| `VERIFY_ET_API_KEY` / `VERIFY_ET_WEBHOOK_SECRET` | Create new key/secret in Verify.ET dashboard; update `.env`; re-register/confirm webhook URL and use "Send test"; restart API. Old key revoked after new one works. |
| `TELEGRAM_BOT_TOKEN` / `TELEGRAM_WEBHOOK_SECRET` | Revoke/regenerate bot token with BotFather (old token stops working); generate a new webhook secret; update `.env`; re-run `setWebhook` with the new secret; restart API and test owner/branch pairing. |
| `AFROMESSAGE_API_KEY` / sender ID | Rotate key in AfroMessage dashboard; update `.env`; verify DLR secret/callback; restart API; send test SMS. Sender ID changes require re-approval and can take days. |
| `AFROMESSAGE_DLR_SECRET` | Set a new random secret, update `.env`, restart API; new DLR URLs include the new secret (old callbacks rejected if secret enforced). |
| VAPID keys | Generate new pair (`node backend/scripts/generateVapidKeys.cjs`), update `.env`, restart API. Existing browser push subscriptions become invalid and must re-subscribe. |
| Cloudinary keys | Roll keys in Cloudinary console, update `.env`, restart API; verify upload/delete and image URLs. |
| Atlas DB credentials | Rotate DB user password in Atlas, update `MONGODB_URI` in `.env`, restart API, confirm `/api/health` `db=connected`. Update backups/ops scripts. |
| Admin passwords | Staff change via sidebar key button (requires current password; current device stays signed in, other sessions revoked). Owner can reset/disable staff from Admin → Staff. |

---

## 6. Backup and restore drill

- **Backups:** Atlas automated snapshots (check retention), plus periodic
  offsite `mongodump` if required by policy. Back up `.env`/provider config in a
  secrets manager, never in git.
- **Drill (quarterly and before major changes):**
  1. Restore the latest snapshot to a separate staging cluster or dump into a
     fresh `luxury_cafe_restore_test` database (never overwrite production).
  2. Point a staging backend at the restored URI, run `npm run db:indexes`,
     start API and run `smoke:launch` plus `e2eSmoke.test.ts`/DB-backed tests.
  3. Spot-check an order, payment attempt, branch QR slug and admin login.
  4. Record restore duration and any errors in the release ticket.
- **Manual restore commands (staging only):**
  ```bash
  mongodump --uri="$PROD_READONLY_URI" --archive=backup-$(date +%F).gz --gzip
  mongorestore --uri="$STAGING_URI" --archive=backup-YYYY-MM-DD.gz --gzip --drop
  ```
  Use Atlas credentials with least privilege; never run `--drop` against
  production.

---

## 7. Observability, logs and uptime

- **Health:** `GET /api/health` returns uptime, timestamp and `db` state. Alert
  when the request fails/times out or `db != "connected"`.
- **Logs:** request logger correlates API requests; error reporter can post to
  `ERROR_WEBHOOK_URL` if configured. Use pm2/systemd/journald or the host's log
  rotation (logrotate) and keep enough history to investigate payment/webhook
  incidents. Never log secrets, phone numbers or full provider payloads to
  third-party channels beyond error reporting policy.
- **What to watch:** payment review queue depth, Verify.ET latency/error rate
  and credit balance, notification outbox backlog and `DEAD` deliveries,
  webhook failures/replays, order expiry job runs, verification poller runs,
  rate-limit 429 spikes, disk/memory and Atlas connections.
- **Alerts to configure:** `/api/health` down or DB disconnected, review queue
  > threshold for 15 min, outbox dead deliveries > 0, API 5xx rate, disk/cert
  expiry.

---

## 8. Incident playbooks

### API down / 502

1. Check process manager logs (`systemctl status luxury-cafe-api`,
   `journalctl -u luxury-cafe-api -n 200`), port binding, recent `.env` edits.
2. Check `/api/health` locally and through the proxy; confirm TLS cert and
   reverse proxy.
3. If startup fails, run `npm run env:check`; production refuses to boot on
   weak JWT/CORS/Zod errors. Fix env, restart.
4. If caused by a bad deploy, roll back to the previous release artifact/git
   SHA, rebuild, restart; preserve DB changes (avoid restoring DB for an app
   bug unless data is corrupted).

### MongoDB down / degraded

- Public menu/list requests fail clearly; restore Atlas availability (check
  Atlas status/network/IP allowlist/credentials). Do not switch to a local
  MongoDB for production. After recovery, verify `/api/health`, indexes and
  retry webhooks/poller.

### Order/payment backlog

- Unpaid orders expire; paid orders appear on the board. If webhooks were
  delayed, the poller/manual review catches up. Watch `NEEDS_REVIEW` queue and
  duplicate references; do not bulk-approve without matching bank statements.

### Outbox/notifications failing

- Inspect Admin → Notifications deliveries/errors and server logs. Fix provider
  credentials/webhook config, then let retry/worker process; dead deliveries
  may need manual communication/customer contact. Notification failure must
  never block order/payment state.

---

## 9. Post-launch watch — first 48 hours

- [ ] Monitor review queue, orders board and notification deliveries at least
      every few hours (more often during meal peaks).
- [ ] Confirm each real payment reaches the branch account and owner alerts
      arrive (Telegram DM + branch group + dashboard; SMS/push if enabled).
- [ ] Check Verify.ET credit balance/errors; manually review any `NEEDS_REVIEW`.
- [ ] Check outbox backlog/DLR states and webhook logs for signature failures
      or replays.
- [ ] Verify `/api/health` and error logs; watch Atlas connection/metrics.
- [ ] Walk one real customer journey on a phone per branch: scan branch QR,
      browse menu, add to cart, optional table number, checkout, pay, track,
      receipt.
- [ ] Have a rollback plan ready (previous release SHA + Atlas snapshot) and a
      communication channel with branch staff for payment/order issues.
- [ ] Record metrics/incidents in the launch ticket; review open manual QA items
      in `docs/rebuild/phase-9-qa.md` and external tasks in
      `thingsyouhavetodo.md`.

---

## 10. Release checklist (sign-off)

- [ ] `npm run env:check` in production shows the intended ready integrations;
      no blocking errors.
- [ ] Backend and frontend build artifacts deployed and services running.
- [ ] Atlas backup taken, indexes created, demo credentials changed.
- [ ] Branch data/menu/payment accounts/delivery zones/Telegram pairing set.
- [ ] Branch QR printed and scan-tested for each branch.
- [ ] `smoke:launch` passes against production; read load smoke passes;
      staging order load smoke passed (50 concurrent creates, rate limits
      behaved, no 5xx).
- [ ] Webhook tests (Verify.ET, Telegram, SMS) and one real small order/payment
      verified end to end.
- [ ] Manual QA matrix and external account items in `thingsyouhavetodo.md`
      checked off or explicitly accepted as follow-ups with owners.
