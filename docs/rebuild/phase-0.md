# Phase 0 — Accounts, decisions, environment

Tracker for the Phase 0 items in `REBUILD_PLAN.md`. Phase 1 is not blocked by anything below;
the manual accounts are needed for Phases 4 (Verify.ET) and 5 (Telegram, SMS, push).

## Done in the repo

- [x] Branch `rebuild` created from `main`; `main` untouched until cutover.
- [x] `backend/src/config/env.ts` extended with every target variable
      (Zod-validated, fail-fast in production, dev defaults).
- [x] `backend/.env.example` rewritten for the target product.
- [x] `backend/scripts/generateVapidKeys.cjs` added; a key pair was generated into the
      local, gitignored `backend/.env`.
- [x] `npm run env:check` prints integration readiness without revealing secrets.
- [x] Product decisions locked in `REBUILD_PLAN.md` §11 (2 branches, pickup + delivery,
      Verify.ET + manual review, no kitchen role, VAT-inclusive 15%, owner + branch admin approvals).

## Manual accounts

### 1. Verify.ET (payment verification)

- [ ] Create an account at https://verify.et — the **free Starter plan** (200 verifications/month)
      is enough for development and launch.
- [ ] Create an API key with `verification:write` + `verification:read`; put it in
      `VERIFY_ET_API_KEY`.
- [ ] Register the webhook URL `https://<api-host>/api/webhooks/verify-et` in the Verify.ET
      dashboard; copy the `whsec_...` secret into `VERIFY_ET_WEBHOOK_SECRET` and use
      "Send test" once the endpoint exists (Phase 4).
- [ ] Optional: enable **Image Processing** and top up image credits (1,000 = 500 ETB)
      for screenshot verification; then set `VERIFY_ET_IMAGE_PROCESSING=true`.
      Reference-number entry works without it.

### 2. Telegram bot

- [ ] Create a bot with `@BotFather`; put the token in `TELEGRAM_BOT_TOKEN`.
- [ ] Pick a random webhook secret; put it in `TELEGRAM_WEBHOOK_SECRET`.
- [ ] Set `TELEGRAM_OWNER_CHAT_ID` (filled automatically by the `/start <code>` pairing
      flow built in Phase 5, or set manually).
- [ ] At launch: create one group per branch, add the bot, and save each group's chat id in
      Branch settings.

### 3. SMS sender ID

- [ ] Create an AfroMessage account; put the API key in `AFROMESSAGE_API_KEY`.
- [ ] Request sender-ID registration (alphanumeric sender ID, approved by Ethio Telecom —
      this takes days, so start early); put it in `AFROMESSAGE_SENDER_ID`.

### 4. Launch-time data (entered in the admin in Phase 10, not in `.env`)

- Branch receiving accounts: Telebirr numbers / CBE accounts / M-Pesa and account names.
- Delivery zones: names, fees, minimum order per branch.
- Delivery hours per branch.
- Branch Telegram group ids.

## Verify

From `backend/`:

```bash
npm install
npm run env:check   # readiness report, no secrets printed
npm run build
```

Expected now: MongoDB + Web Push ready; Verify.ET, Telegram and SMS show `pending` until
the accounts above are created. `backend/.env` is gitignored — never commit it.

## Exit criteria

- [x] `rebuild` branch exists.
- [x] Environment schema, example and readiness check committed.
- [x] VAPID key pair generated locally.
- [ ] Verify.ET API key + webhook secret present in the server `.env` (needed for Phase 4).
- [ ] Telegram bot token + webhook secret present (needed for Phase 5).
- [ ] SMS key + sender ID present (needed for Phase 5; registration can trail).
