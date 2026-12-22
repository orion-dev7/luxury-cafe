# Things you have to do (manual / external)

Everything the code cannot do for you. Details and context live in
`docs/rebuild/phase-0.md` and `REBUILD_PLAN.md` §8.

**Never commit real secrets.** Put values in the server's `backend/.env`
(gitignored), not in the repository.

---

## Now — accounts that need lead time

### Verify.ET (payment verification — needed for Phase 4)

- [ ] Create an account at <https://verify.et> — the free **Starter** plan
      (200 verifications/month) is enough for development and launch.
- [ ] Generate an API key with `verification:write` + `verification:read`;
      put it in `VERIFY_ET_API_KEY`.
- [ ] Register the webhook URL `https://<api-host>/api/webhooks/verify-et`
      in the Verify.ET dashboard; copy the `whsec_...` secret into
      `VERIFY_ET_WEBHOOK_SECRET` (endpoint arrives in Phase 4; use "Send test"
      once it exists).
- [ ] Optional: enable **Image Processing** and top up image credits
      (1,000 = 500 ETB) for receipt-screenshot checks; then set
      `VERIFY_ET_IMAGE_PROCESSING=true`. Reference-number entry works without it.

### Telegram bot (owner DM + branch groups — needed for Phase 5)

- [ ] Create a bot with `@BotFather`; put the token in `TELEGRAM_BOT_TOKEN`.
- [ ] Pick a random webhook secret; put it in `TELEGRAM_WEBHOOK_SECRET`.
- [ ] `TELEGRAM_OWNER_CHAT_ID` is filled by the `/start <code>` pairing flow
      (Phase 5), or set it manually.
- [ ] At launch: create one Telegram group per branch, add the bot, and save
      each group's chat id in Branch settings.

### SMS sender ID (AfroMessage — needed for Phase 5, long lead time)

- [ ] Create an AfroMessage account; put the API key in `AFROMESSAGE_API_KEY`.
- [ ] Request sender-ID registration (alphanumeric sender ID approved by Ethio
      Telecom — takes days); put it in `AFROMESSAGE_SENDER_ID`.

### Cloudinary (menu item images)

- [ ] Create a Cloudinary account; put cloud name, API key and API secret in
      `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`.

### Production server environment

- [ ] Fill the real server `backend/.env`:
  - `MONGODB_URI`
  - `JWT_SECRET` (long random string)
  - `CORS_ORIGINS` (comma-separated allowed browser origins)
  - `PUBLIC_BASE_URL`, `ADMIN_BASE_URL` (customer/admin URLs used in QR codes and links)
  - `ORDER_EXPIRY_MINUTES` (default 30), `ORDER_TIMEZONE` (`Africa/Addis_Ababa`)
  - `ERROR_WEBHOOK_URL` (optional)
- [ ] Generate production Web Push VAPID keys:
      `node backend/scripts/generateVapidKeys.cjs` → `VAPID_PUBLIC_KEY`,
      `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`.
- [ ] Set `NEXT_PUBLIC_API_URL` for the deployed frontend.
- [ ] Run `npm run env:check` from `backend/` to confirm what is ready.

---

## At launch — data entered in the admin (Phase 9)

Per branch (2 branches at launch; owner can add more):

- [ ] **Branch receiving accounts** — Telebirr numbers / CBE accounts / M-Pesa
      and account names. Verify.ET matches transfers against these.
- [ ] **Delivery zones** — zone names, delivery fee, minimum order per branch.
- [ ] **Delivery hours** per branch.
- [ ] **Branch Telegram group ids** (one group per branch, bot added).
- [ ] **Owner Telegram pairing** (`/start <code>` flow).

---

## Before first real use

- [ ] Run the seed on a fresh database (`cd backend && npm run seed`) — or
      create the real owner account and change the seeded demo passwords.
- [ ] Change the seeded demo credentials:
      `owner@luxurycafe.et / Owner123!`,
      `bole@luxurycafe.et / Admin123!`,
      `kazanchis@luxurycafe.et / Admin123!`.
