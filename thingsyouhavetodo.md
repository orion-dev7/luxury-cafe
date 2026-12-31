# Things you have to do (manual / external)

Everything the code cannot do for you. Details and context live in
`docs/rebuild/phase-0.md` and `REBUILD_PLAN.md` §8.

**Never commit real secrets.** Put values in the server's `backend/.env`
(gitignored), not in the repository.

---

## Now — accounts that need lead time

### Verify.ET (payment verification — needed for Phase 4)

- [x] Create an account at <https://verify.et> — the free **Starter** plan
      (200 verifications/month) is enough for development and launch.
      (Verified 2026-12-30: Starter plan active, 192 credits remaining.)
- [x] Generate an API key with `verification:write` + `verification:read`;
      put it in `VERIFY_ET_API_KEY`.
      (Verified against the Verify.ET API on 2026-12-30.)
- [x] Register the webhook URL `https://<api-host>/api/webhooks/verify-et`
      in the Verify.ET dashboard; copy the `whsec_...` secret into
      `VERIFY_ET_WEBHOOK_SECRET` (endpoint arrives in Phase 4; use "Send test"
      once it exists).
      (Done on the current preview tunnel: Send test returned 204 and the
      endpoint is active. Re-register it on the permanent domain after cutover.)
- [ ] Optional: enable **Image Processing** and top up image credits
      (1,000 = 500 ETB) for receipt-screenshot checks; then set
      `VERIFY_ET_IMAGE_PROCESSING=true`. Reference-number entry works without it.
      (Intentionally off for now.)

### Telegram bot (owner DM + branch groups — needed for Phase 5)

- [x] Create a bot with `@BotFather`; put the token in `TELEGRAM_BOT_TOKEN`.
      (Bot `@luxury_cafebot` verified with `getMe` on 2026-12-30.)
- [x] Pick a random webhook secret; put it in `TELEGRAM_WEBHOOK_SECRET`.
- [x] Register the webhook with Telegram (the secret is sent back in the
      `X-Telegram-Bot-Api-Secret-Token` header and validated by the API).
      Currently registered on the preview tunnel; update the URL after cutover
      to the permanent domain:
      ```bash
      curl -sS "https://api.telegram.org/bot$TELEGRAM_BOT_TOKEN/setWebhook" \
        -d "url=https://<api-host>/api/webhooks/telegram" \
        -d "secret_token=$TELEGRAM_WEBHOOK_SECRET" \
        -d 'allowed_updates=["message","callback_query"]'
      ```
- [ ] Pair the owner chat: (owner action required) open **Admin → Notifications → Telegram**, generate
      an owner pairing code, then open the deep link (or send `/start <code>`
      to the bot in a private chat). Alternatively set `TELEGRAM_OWNER_CHAT_ID`
      manually. Owner chat ids are stored on the owner user; env is a fallback.
- [ ] Pair each branch group: (owner action required) create one Telegram group per branch, add the
      bot, generate a **branch group** pairing code while that branch is selected
      in the admin, and send `/start <code>` inside the group. The group chat id
      is saved on the branch (`telegramGroupId`).
- [ ] Test each channel from **Admin → Notifications → Test** (needs paired
      owner/branch chats and an approved SMS sender ID).

### SMS sender ID (AfroMessage — needed for Phase 5, long lead time)

- [x] Create an AfroMessage account; put the API key in `AFROMESSAGE_API_KEY`.
      (Key is present in `backend/.env`; live sending is still gated on the
      sender ID below.)
- [ ] Request sender-ID registration (alphanumeric sender ID approved by Ethio
      Telecom — takes days); put it in `AFROMESSAGE_SENDER_ID`. **Still missing.**
- [x] Set `API_BASE_URL` to the public API origin (e.g.
      `https://api.<domain>`) so each send includes the DLR callback
      `https://<api-host>/api/webhooks/afromessage`; delivery reports update the
      outbox delivery (`dlrStatus`, `deliveredAt`, errors).
      (Set in `backend/.env`; the preview Compose override points it at the
      current tunnel.)
- [x] Recommended: set a long random `AFROMESSAGE_DLR_SECRET`. It is appended
      to the callback URL as `?secret=...` and enforced on the DLR webhook
      (header `X-AfroMessage-Secret` is also accepted). If left blank, the DLR
      webhook accepts unauthenticated posts.
      (Generated and configured; `env:check` reports SMS DLR secret ready.)
- [x] Keep `SMS_PROVIDER=afromessage` (or `none` to disable sending).

### Cloudinary (menu item images)

- [x] Create a Cloudinary account; put cloud name, API key and API secret in
      `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`.
      (Credentials verified with a read-only Admin API call on 2026-12-30:
      HTTP 200, 1 existing resource.)

### Production server environment

- [x] Fill the real server `backend/.env` (done; all listed values set — Atlas
      `luxury_cafe` database, strong JWT, `https://luxurycafe.et` origins/CORS,
      order settings, DLR secret). For the temporary preview tunnel, public
      URLs/CORS are overridden by the Compose preview file:
  - `MONGODB_URI`
  - `JWT_SECRET` — at least 32 random characters; placeholders/weak values
    make the production server refuse to boot (generate with
    `openssl rand -base64 48`)
  - `CORS_ORIGINS` — comma-separated allowed browser origins (required in
    production; the server refuses to boot when blank). If the admin UI and API
    are on different sites (not just subdomains), also set
    `ADMIN_COOKIE_SAMESITE=none` (HTTPS required); subdomain deployments work
    with the default `lax`.
  - `PUBLIC_BASE_URL`, `ADMIN_BASE_URL` (customer/admin URLs used in QR codes and links)
  - `API_BASE_URL` (public API origin, used for the SMS DLR callback URL)
  - `AFROMESSAGE_DLR_SECRET` (optional shared secret for the SMS DLR callback)
  - `ORDER_EXPIRY_MINUTES` (default 30), `ORDER_TIMEZONE` (`Africa/Addis_Ababa`)
  - `ERROR_WEBHOOK_URL` (optional)
- [x] Generate production Web Push VAPID keys (present in `backend/.env`;
      `env:check` reports Web Push ready):
      `node backend/scripts/generateVapidKeys.cjs` → `VAPID_PUBLIC_KEY`,
      `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`. Web Push needs HTTPS (localhost is
      allowed during development) and the service worker at `/sw.js`.
      On iOS 16.4+ Safari, push only works after **Share → Add to Home Screen**
      (the admin Notifications page shows this hint on iOS).
- [x] Set `NEXT_PUBLIC_API_URL` for the deployed frontend (`same-origin` in
      `deploy/.env` and the Dockerfile default).
- [ ] Serve the frontend over **HTTPS** at a stable public site URL — **blocked
      on a permanent VPS/host and DNS control for `luxurycafe.et`**; a temporary
      HTTPS preview tunnel is running (theme/warning page on free tunnels, and
      free tunnel URLs expire/rotate):
      customer menus, PWA install prompt, service worker `/sw.js` and Web Push
      only work on a secure origin, or localhost during development). Add the
      same site origin to `CORS_ORIGINS` (and set `PUBLIC_BASE_URL` /
      `ADMIN_BASE_URL` to the public customer/admin URLs so QR codes and links
      point at the deployed site). The included `docker-compose.prod.yml` +
      `deploy/` stack (see `docs/runbook.md` §2 Option A) runs API + web + Caddy
      on one domain with HTTPS and routes `/api/*` on the same origin; set
      `APP_DOMAIN` and `NEXT_PUBLIC_API_URL` in `deploy/.env`.
- [ ] Install the PWA once on a phone (after the permanent HTTPS host is live) from the browser ("Add to Home Screen" /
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

- [x] Run the seed on a fresh database (`cd backend && npm run seed`) — or
      create the real owner account and change the seeded demo passwords.
      For a production-labelled seed set unique 12+ character
      `SEED_OWNER_PASSWORD`, `SEED_BOLE_ADMIN_PASSWORD` and
      `SEED_KAZANCHIS_ADMIN_PASSWORD` values in `backend/.env`; in production
      `npm run seed` / `seed:prod` refuses the built-in demo passwords and stops
      before touching the database.
      (Done on 2026-12-30: `seed:prod` seeded Atlas `luxury_cafe` with 2
      branches, 3 users, 8 categories and 24 foods. Unique 12+ character seed
      passwords are stored in `backend/.env` and were not committed.)
- [x] Create/sync the database indexes after configuring `MONGODB_URI`
      (`cd backend && npm run db:indexes`). This is what enforces unique
      `publicToken`, `(branchId, orderNumber)`, global unique `reference`
      duplicate-receipt protection (across all branches, days and banks), and
      notification dedupe keys in production
      (Mongoose autoIndex is off there).
      (Done on 2026-12-30: `db:indexes:prod` synced all indexes on
      `luxury_cafe`.)
- [x] Change the seeded demo credentials:
      `owner@luxurycafe.et / Owner123!`,
      `bole@luxurycafe.et / Admin123!`,
      `kazanchis@luxurycafe.et / Admin123!`.
      (Production seeding did not use the demo defaults; the accounts use the
      unique passwords in `backend/.env`. Rotate/transfer them via Admin before
      handoff if additional staff need access.)

---

## Admin device preferences and 9E operator notes

These settings are **device-local** (stored in the browser on each admin
terminal) — they are intentionally not saved to the server or synced between
devices.

- [ ] **Alert sound** — Settings → Device Preferences (or the bell/sound toggle):
      turn the paid-order chime on or off and press **Play test chime**. The
      preference key is `dms_admin_sound_muted_v1`. If the browser blocks audio
      until a user gesture, interact with the admin page once and test again.
- [ ] **Auto-print receipt** — Settings → Device Preferences: enable **Open
      receipt for printing on new paid order** (`dms_admin_auto_print_v1`).
      When a new order is paid, the admin opens a new pop-up window to the
      receipt page and triggers the browser print dialog once. **Allow pop-ups
      for the admin site** in the browser; the final print still goes through
      the browser print dialog (and the OS printer settings).
- [ ] **Print profile verification** — Settings → Receipt Printing shows the
      branch **TIN** and a live **Print preview** built from the same shared
      receipt layout used by customer receipts. Confirm the sample matches the
      real output for 58 mm and 80 mm paper widths, header/footer text, logo
      toggle, item-name language (`en` / `am` / `om`) and tax rate.
- [ ] **Trilingual menu completeness** — In Admin → Foods, each item shows a
      non-blocking completeness indicator for Amharic and Afaan Oromoo **name**
      and **description** fields. Use the incompleteness filter/count to find
      items still missing translations before launch. The editor groups fields
      into English / Amharic / Afaan Oromoo sections.
- [ ] **Menu editor fast operations** — From Admin → Foods you can toggle
      available/sold-out inline (optimistic with rollback), duplicate an item
      as an inactive `" (copy)"` copy, drag reorder (disabled while the
      incompleteness filter is on), crop/aspect-fit a new image before upload,
      reorder gallery images, set the primary image, and use **Preview menu**
      to open the branch customer menu. Crops are exported as JPEG up to 1600px
      on the longest edge; the first gallery image is the primary card image.
- [ ] **Reports** — Presets Today / Yesterday / Last 7 days / This month /
      Custom use `Africa/Addis_Ababa` calendar days (matching the backend).
      **Compare to previous period** returns equal-length previous range totals
      and deltas; CSV exports remain available for orders, items, days and
      payments.
- [ ] **Command palette** — Press **Ctrl+K / Cmd+K** in admin to jump to pages,
      switch branches, open a food for editing, or search orders by number,
      customer name or phone. Order search runs after 2 characters; local
      Ethiopian numbers such as `0911234567` are matched against `+251…`
      numbers. Selecting a food or order switches the active branch when needed.
- [ ] **Admin trilingual UI** — Use the admin language switch (English / አማርኛ /
      Afaan Oromoo) to verify dashboard, orders, payments, menu, reports,
      settings, notifications and error/empty states. Dates and numbers follow
      the selected locale.
- [ ] **Menu depth: options, allergens, prep time and pairings** — In Admin →
      Foods, add option groups (up to 8) with up to 20 options each, trilingual
      group/option names, required, min/max selections, extra price, default,
      availability and reordering. Live validation blocks saving invalid
      groups and shows translation completeness hints. Mark allergens
      (shown with a cross-contact note on the item sheet), enter prep time
      (0–240 minutes; leave blank/0 to hide the chip), and pick up to 4
      same-branch paired dishes under **Goes well with**. Verify a guest can
      configure the dish on the item sheet, sees live price and localized
      option names in cart, checkout, tracking and printed receipt, and that
      Admin → Orders and Telegram order notifications include the selected
      options. **Order again** restores selections when still valid and shows
      **Choose options again** for dishes whose options changed or are now
      required.

---

## Phase 9G — QA, accessibility and launch verification

Automated checks are complete and recorded in `docs/rebuild/phase-9-qa.md`
(frontend lint/types/208 tests/build, backend types/24 pure suites/232 tests/build,
including launch readiness/smoke/load summarizer). These items need a
human/browser or real environment:

- [ ] **Run the manual QA matrix** in `docs/rebuild/phase-9-qa.md` §7:
      mobile + desktop × `en`/`am`/`om` × dine-in/pickup/delivery × open/closed ×
      online/offline × payment outcomes (verified, manual approve, needs proof,
      rejected, cash, refund). Record device/browser/build SHA and attach notes.
- [ ] **Branch QR print + scan pass** — for each branch, open **Admin → Branches
      → Branch QR**, download the PNG or print the sheet, confirm the URL is
      `https://<public-site>/b/<slug>` (not localhost), scan it with a real phone
      camera at printed size, and remove any old per-table QR sheets from service.
      Confirm old `/b/<slug>?t=...` links simply open the branch menu.
- [ ] **Dine-in optional table number** — place a dine-in order with a table
      number and one without; confirm validation, tracking, admin order drawer,
      receipt and Telegram notification handle both. Phone remains required for
      dine-in/pickup; delivery may use the address phone.
- [ ] **Online branch chooser + checkout confirmation** — open `/` (no branch
      slug) on mobile and desktop: the default menu shows immediately, then the
      small centered “Which branch…” modal opens after ~3 s; cancel keeps browsing
      and selecting another branch opens `/b/<slug>` (with the cross-branch cart
      notice). A `/b/<slug>` or old `?t=` QR link never prompts. On checkout,
      confirm the prominent **Ordering from** branch card (name/address/phone +
      **Change branch**) appears at the top before the fields. Enter name/phone/
      address/zone, fill the form, press **Continue to Payment** and confirm the
      “Is this branch correct?” modal shows the right branch; test **Choose
      another branch** (clears only cart/table/zone, keeps name/phone/address,
      opens that menu) and the top **Change branch** control. Check `en`/`am`/`om`
      copy and keyboard/Escape use.
- [ ] **Keyboard + screen-reader spot check** — tab through header, category
      rail, item sheet, cart sheet, checkout, tracking, admin drawer and command
      palette; confirm visible focus, focus return on close, skip links (menu,
      checkout, tracking, food detail, admin) and single `<h1>` per page;
      spot-check VoiceOver/NVDA announcements for cart count, toasts and form
      errors.
- [ ] **Accessibility preferences** — test with OS reduce-motion enabled (no
      sheet/toast/shimmer motion) and verify AA contrast on a real screen,
      including derived branch colors.
- [ ] **Ethiopic font rendering** — check Amharic and Afaan Oromoo names on
      real iOS/Android devices (serif display + sans body), including item sheet,
      cart, checkout, tracking, admin and printed receipt language.
- [ ] **Mobile performance** — measure menu LCP under 2.5 s on simulated
      throttled 3G/Lighthouse and confirm minimal CLS on the featured row.
- [ ] **Forced 404/error states** — open an unknown customer URL and an unknown
      admin route; confirm the trilingual 404/not-found pages and retry actions.
- [ ] **PWA offline pass** — install on phone over HTTPS, open cached menu
      offline, confirm read-only notice and graceful recovery after reconnect.
- [ ] **Print/receipt pass** — verify customer receipt and admin auto-print/print
      preview at 58 mm and 80 mm (header/footer, logo, TIN, item language, VAT
      breakdown).
- [ ] **Launch smoke + load checks** — see `docs/runbook.md` §2:
      `npm run env:check`, `smoke:launch` against the deployed stack, read-only
      `load:smoke` (50 concurrent menu reads), and staging-only
      `LOAD_SMOKE_MODE=orders LOAD_SMOKE_ALLOW_WRITES=1 npm run load:smoke`
      (writes real `AWAITING_PAYMENT` orders; never against production).
      - Verified 2026-12-30 on the preview stack: public `smoke:launch` passed
        (API health, branches, menu + ETag 304, branch page, admin login) and
        read-only 50-concurrent load passed (50×200, p50 ~2.17s, no errors).
        Staging write-mode order load and the backup/restore drill remain.
- [ ] **Backup/restore drill** — take an Atlas snapshot and run the staging
      restore drill in `docs/runbook.md` §6 before go-live.
- [ ] **First-48-hours watch** — assign an owner for the post-launch checklist
      in `docs/runbook.md` §9 (payment review queue, notification outbox,
      webhooks, `/api/health`, one real phone journey per branch).
- [x] **Backend DB-backed suites** — full suite passed against Atlas
      `digital_menu_test` on 2026-12-28 (22 suites / 211 tests, including
      `auth.test.ts`, `validation.test.ts` and `e2eSmoke.test.ts`); after the
      settings-save fix, `validation.test.ts` passed 10 / 10 and all pure suites
      passed (20 suites / 198 tests). Since then the pure suite set grew to
      24 suites / 232 tests (including `launchReadiness.test.ts`); CI runs the
      complete suite against `mongo:7`.
