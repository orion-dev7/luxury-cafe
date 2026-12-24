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
- [ ] Register the webhook with Telegram (the secret is sent back in the
      `X-Telegram-Bot-Api-Secret-Token` header and validated by the API):
      ```bash
      curl -sS "https://api.telegram.org/bot$TELEGRAM_BOT_TOKEN/setWebhook" \
        -d "url=https://<api-host>/api/webhooks/telegram" \
        -d "secret_token=$TELEGRAM_WEBHOOK_SECRET" \
        -d 'allowed_updates=["message","callback_query"]'
      ```
- [ ] Pair the owner chat: open **Admin → Notifications → Telegram**, generate
      an owner pairing code, then open the deep link (or send `/start <code>`
      to the bot in a private chat). Alternatively set `TELEGRAM_OWNER_CHAT_ID`
      manually. Owner chat ids are stored on the owner user; env is a fallback.
- [ ] Pair each branch group: create one Telegram group per branch, add the
      bot, generate a **branch group** pairing code while that branch is selected
      in the admin, and send `/start <code>` inside the group. The group chat id
      is saved on the branch (`telegramGroupId`).
- [ ] Test each channel from **Admin → Notifications → Test**.

### SMS sender ID (AfroMessage — needed for Phase 5, long lead time)

- [ ] Create an AfroMessage account; put the API key in `AFROMESSAGE_API_KEY`.
- [ ] Request sender-ID registration (alphanumeric sender ID approved by Ethio
      Telecom — takes days); put it in `AFROMESSAGE_SENDER_ID`.
- [ ] Set `API_BASE_URL` to the public API origin (e.g.
      `https://api.<domain>`) so each send includes the DLR callback
      `https://<api-host>/api/webhooks/afromessage`; delivery reports update the
      outbox delivery (`dlrStatus`, `deliveredAt`, errors).
- [ ] Recommended: set a long random `AFROMESSAGE_DLR_SECRET`. It is appended
      to the callback URL as `?secret=...` and enforced on the DLR webhook
      (header `X-AfroMessage-Secret` is also accepted). If left blank, the DLR
      webhook accepts unauthenticated posts.
- [ ] Keep `SMS_PROVIDER=afromessage` (or `none` to disable sending).

### Cloudinary (menu item images)

- [ ] Create a Cloudinary account; put cloud name, API key and API secret in
      `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`.

### Production server environment

- [ ] Fill the real server `backend/.env`:
  - `MONGODB_URI`
  - `JWT_SECRET` — at least 32 random characters; placeholders/weak values
    make the production server refuse to boot (generate with
    `openssl rand -base64 48`)
  - `CORS_ORIGINS` — comma-separated allowed browser origins (required in
    production; a blank value logs a warning and allows all origins)
  - `PUBLIC_BASE_URL`, `ADMIN_BASE_URL` (customer/admin URLs used in QR codes and links)
  - `API_BASE_URL` (public API origin, used for the SMS DLR callback URL)
  - `AFROMESSAGE_DLR_SECRET` (optional shared secret for the SMS DLR callback)
  - `ORDER_EXPIRY_MINUTES` (default 30), `ORDER_TIMEZONE` (`Africa/Addis_Ababa`)
  - `ERROR_WEBHOOK_URL` (optional)
- [ ] Generate production Web Push VAPID keys:
      `node backend/scripts/generateVapidKeys.cjs` → `VAPID_PUBLIC_KEY`,
      `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`. Web Push needs HTTPS (localhost is
      allowed during development) and the service worker at `/sw.js`.
      On iOS 16.4+ Safari, push only works after **Share → Add to Home Screen**
      (the admin Notifications page shows this hint on iOS).
- [ ] Set `NEXT_PUBLIC_API_URL` for the deployed frontend.
- [ ] Serve the frontend over **HTTPS** at a stable public site URL (the
      customer menus, PWA install prompt, service worker `/sw.js` and Web Push
      only work on a secure origin, or localhost during development). Add the
      same site origin to `CORS_ORIGINS` (and set `PUBLIC_BASE_URL` /
      `ADMIN_BASE_URL` to the public customer/admin URLs so QR codes and links
      point at the deployed site).
- [ ] Install the PWA once on a phone from the browser ("Add to Home Screen" /
      Install app) to confirm the offline shell (`/offline`) and cached menu
      work. The service worker caches static assets, locale files and the
      offline page; order/payment API calls always require a connection.
- [ ] Run `npm run env:check` from `backend/` to confirm what is ready, then
      use **Admin → Notifications** to send test notifications per channel
      (SMS test supports `en`, `am` and `om`).

---

## At launch — data entered in the admin (Phase 10)

Per branch (2 branches at launch; owner can add more):

- [ ] **Localized branch details** — English, Amharic and Afaan Oromoo names
      (`name` / `nameAm` / `nameOm`). Add `nameAm`/`nameOm` (and food
      descriptions in `descriptionAm`/`descriptionOm`) for menu categories and
      dishes so all three customer languages read naturally.
- [ ] **Branch TIN** (optional) — printed on the thermal receipt below the VAT
      breakdown when set.
- [ ] **Receipt print profile** — paper width (80mm default), header/footer
      text, logo toggle and item-name language (`en`, `am` or `om`). Test with
      **Print receipt** on an order page.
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
- [ ] Create/sync the database indexes after configuring `MONGODB_URI`
      (`cd backend && npm run db:indexes`). This is what enforces unique
      `publicToken`, `(branchId, orderNumber)`, `(branchId, bank, reference)`
      duplicate-receipt protection, and notification dedupe keys in production
      (Mongoose autoIndex is off there).
- [ ] Change the seeded demo credentials:
      `owner@luxurycafe.et / Owner123!`,
      `bole@luxurycafe.et / Admin123!`,
      `kazanchis@luxurycafe.et / Admin123!`.
