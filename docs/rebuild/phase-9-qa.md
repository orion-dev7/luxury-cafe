# Phase 9G — QA, accessibility, performance, trilingual audit & regression

Date: 2026-12-24 · Branch: `rebuild` (on top of Phase 9F `9022b9a`)

This document records the automated Phase 9G audit, the measurements taken from a
local production build, the regression checklist with library/test evidence, and
the **operator-executed manual QA matrix** that still needs a real browser/device
pass before launch.

> Automated checks are green. Manual browser/device rows below are intentionally
> left unchecked — they require a human pass with a running backend, MongoDB and
> the real external accounts.

---

## 1. Automated check results

| Check | Command | Result |
| --- | --- | --- |
| Frontend lint | `cd frontend && npm run lint` | 0 errors / 0 warnings |
| Frontend types | `cd frontend && npx tsc --noEmit` | pass |
| Frontend unit tests | `cd frontend && npm test` | **19 files / 208 tests passed** |
| Frontend production build | `cd frontend && npm run build` | pass — 20 routes incl. dynamic `/manifest.webmanifest` and admin proxy; no `/admin/tables` route |
| Backend types | `cd backend && npx tsc --noEmit` | pass |
| Backend pure Jest suites | 24 suites listed in §5 | **24 suites / 232 tests passed** |
| Backend DB-backed suites (Atlas `digital_menu_test`) | `cd backend && npm test` | last full pass **22 suites / 211 tests**; after settings fix, `validation.test.ts` **10 / 10 passed** (full re-run is slow over remote Atlas; CI uses `mongo:7`) |
| Backend build | `cd backend && npm run build` | pass (`tsc`) |
| Diff hygiene | `git diff --check` | pass before commit |

### Backend suites requiring MongoDB

`src/tests/auth.test.ts`, `src/tests/validation.test.ts` and
`src/tests/e2eSmoke.test.ts` are DB-backed and need a reachable test MongoDB.
The Jest config now transpiles `web-push` v4's ESM dependencies so these suites
load and run. On 2026-12-28 the full backend suite (`npm test`, 22 suites / 211
tests) passed against the Atlas test database (`digital_menu_test`), including
the critical-path E2E smoke test. After the settings-save fix (new pure schema
suite + settings integration test), the pure suites passed (20 suites / 198
tests); the pure set now stands at 24 suites / 232 tests, including the
launch-readiness/smoke/load suite. Run the complete suite against CI's local
`mongo:7` before release.

`e2eSmoke.test.ts` is the critical-path E2E smoke test: it drives the real
Express app against the test database through public menu → quote → order
creation (`AWAITING_PAYMENT`) → payment reference submission (Verify.ET mocked
as unconfigured, so it deterministically enters `NEEDS_REVIEW`) → payment review
queue → manual approve (`PAID`) → kitchen board → `PREPARING` → `READY` →
`COMPLETED` → public tracking, then a customer cancellation-request on a second
unpaid order → idempotent repeat → staff opens the hidden unpaid order from the
alert → staff cancel → tracking shows `CANCELLED`, then a third order whose
payment is rejected in one click with an empty body (`{}`) → `FAILED` while the
order stays `AWAITING_PAYMENT` and leaves the review queue; a repeat reject is
idempotent, and `/api/admin/payments/summary` returns counts matching the scoped
lists. It also asserts the pay-first invariant (unpaid orders never appear on
the kitchen board). It has a
120 s per-suite timeout so it still passes when run against a remote Atlas test
database; CI runs it in the backend job against the fast local `mongo:7` service
via `npm test`.

---

## 2. Accessibility audit

### 2.1 Colour contrast (AA)

Design tokens in `frontend/app/globals.css` were darkened so every surface pair
clears WCAG AA, including the darkest surface (`surface-container-highest`):

| Token | Value | Worst surface ratio | Requirement |
| --- | --- | --- | --- |
| `--color-on-surface` | `#241a15` | 11.10 | ≥ 7 (AAA body) |
| `--color-on-surface-muted` | `#5a4c43` | 5.37 | ≥ 4.5 |
| `--color-on-surface-faint` | `#66574d` | 4.51 | ≥ 4.5 |
| `--color-outline` | `#7f6d61` | 3.21 | ≥ 3 (UI boundaries) |

Ratios per surface (surfaces: `surface`, `surface-bright`/`container-lowest`,
`container-low`, `container`, `container-high`, `container-highest`):

| Surface | Ink | Muted | Faint | Outline |
| --- | --- | --- | --- | --- |
| `#fbf7f1` | 15.95 | 7.72 | 6.48 | 4.62 |
| `#fffdf9` | 16.76 | 8.11 | 6.81 | 4.85 |
| `#f6f0e6` | 15.02 | 7.27 | 6.10 | 4.35 |
| `#efe7da` | 13.87 | 6.71 | 5.64 | 4.01 |
| `#e6dbcb` | 12.45 | 6.02 | 5.06 | 3.60 |
| `#dccfbc` | 11.10 | 5.37 | 4.51 | 3.21 |

`frontend/tests/theme.test.ts` asserts this full matrix, every `on-*` /
`container` semantic pair, and derived branch colours (`deriveTheme` clamps
contrast and picks foregrounds from the resulting palette).

### 2.2 Keyboard, focus, landmarks and live regions

- Customer menu, checkout (all return states), order tracking, food detail,
  admin shell and branch QR print sheet have skip links (`#main-content`) and
  `<main id="main-content">` landmarks; the menu keeps an `sr-only` `<h1>` for
  the regular menu branch.
- Admin shell keeps its skip link and `main#main-content`; the topbar heading was
  changed from `<h1>` to a `<span>` so each admin page has exactly one `<h1>`
  (dashboard uses `SectionTitle as="h1"`, 404/offline/login/tracking each have
  one `<h1>`). The old Tables admin/print sheet was removed in favour of the
  single branch QR sheet.
- `Sheet`, `Modal` and `CommandPalette` trap focus, close on Escape/backdrop and
  restore focus to the trigger on close. `Sheet`/`Modal` close labels are
  trilingual by default; the command palette keeps combobox/listbox semantics and
  its shortcut is owned by `AdminShell` so it survives lazy mounting.
- Visible focus rings are global via `*:focus-visible` plus per-control
  `focus-visible` rings; interactive controls use semantic `<button>`/`<a>`.
- `aria-live`: toasts are a labelled region with `role="status"` (errors use
  `role="alert"`); `CartBar` includes a polite `role="status"` live cart count;
  `CartToast` announces additions; loading skeletons/spinners expose translated
  status labels; error summaries use `role="alert"`.
- Checkout inputs wire `aria-invalid` and `aria-describedby` to field errors;
  shared `SearchInput`, `DataTable`, `LoadingSpinner`/`PageLoader` defaults and
  `Skeleton` labels are trilingual instead of hardcoded English.
- Touch targets: header branch button, search clear, category pills, food and
  featured cards (add + favorite), cart rows/steppers/notes, item-sheet gallery
  and quantity controls, sheet/modal/toast close buttons, language switcher,
  command palette rows/controls, admin shell controls, notification bell/toast,
  sound toggle, install prompt, tracking panels, payment section, checkout
  controls, QR actions, verification form and offline actions are 44px minimum
  (`h-11` / `h-11 w-11` / `min-h-11`), and icons are `aria-hidden`.
- Motion: `MotionConfig reducedMotion="user"` in `Providers.tsx` plus the CSS
  `@media (prefers-reduced-motion: reduce)` kill-switch for animations,
  transitions, smooth scrolling and skeleton shimmer.
- `lang`: `LanguageProvider` keeps `<html lang>` in sync with `en` / `am` / `om`;
  fonts are merged globally by `unicode-range` (no `.font-amharic` class).

**Pending manual confirmation:** screen-reader spot check and full keyboard walk
in a real browser (see §7).

---

## 3. Performance audit

- **Fonts:** Latin display/UI fonts load through `next/font` with
  `display: "swap"` and automatic preload. Ethiopic faces (`Noto Sans Ethiopic`
  body, `Noto Serif Ethiopic` display) are declared with `unicode-range` and
  `font-display: swap` and are intentionally **not** preloaded so English-only
  visitors do not download Ethiopic files; Amharic pages fetch them on demand.
- **Images:** featured row marks the first two items `priority` and sets
  responsive `sizes`; cards use responsive `sizes` and Cloudinary transforms
  (with low-bandwidth width caps); item-sheet hero uses `priority` only on the
  full page variant.
- **Code splitting:** `next/dynamic` with `ssr: false` and conditional mounting:
  - `CartSheet`, `FoodItemSheet` in `CustomerMenu`
  - `CommandPalette` in `AdminShell`
  - `OrderDrawer` in `/admin/orders`
  - `PaymentReviewDrawer` in `/admin/payments`
- **Layout stability:** fixed aspect-ratio media frames, skeleton placeholders
  and reserved sheet/drawer containers avoid hero/row shift.
- **Dependencies:** removed unused frontend packages (`recharts`,
  `html-to-image`, `html2canvas`, `jspdf`, `qrcode`, `@types/qrcode`); the
  runtime bundle only carries app/framework/Lucide/Framer Motion packages.
- **Build footprint (local production build):** total `.next/static/chunks`
  ≈ **2.2 MB** (66 chunks); largest JS chunk **224 KB**; CSS chunk **88 KB**.
  Split chunks measured by content: `CartSheet` ≈ 52 KB, `CommandPalette`
  ≈ 16 KB, `OrderDrawer` ≈ 28 KB, `PaymentReviewDrawer` ≈ 44 KB, shared
  tracking/receipt chunk ≈ 112 KB.
- **Pending manual measurement:** simulated throttled-3G mobile LCP < 2.5 s must
  be measured in a browser/Lighthouse against a running backend (§7).

---

## 4. Trilingual audit

- **Automated `t()` argument test:** `frontend/tests/trilingual.test.ts` scans
  `app/`, `components/`, `contexts/`, `hooks/` and `lib/` for every `t(` / `.t(`
  call and requires exactly three non-empty string arguments (or a three-element
  tuple/spread). Template literals are parsed.
- **Hardcoded accessibility text test:** `frontend/tests/phase9g.test.ts` scans
  JSX `aria-label`, `title`, `placeholder` and `alt` literals; only empty values
  and the allow-listed phone/email example placeholders remain. Loading spinners,
  skeletons, search inputs, data table defaults and the 404 page were moved to
  `t()` triples in this phase.
- **Customer + admin coverage:** all customer surfaces (menu, featured/regular
  cards, search/filters, favorites, category rail, item sheet, cart sheet,
  checkout, tracking, payment/verification, receipt/print, offline, 404) and all
  admin surfaces (shell, dashboard, orders/drawer, payments/review drawer, menu
  editor, categories, branches incl. one-branch QR sheet, staff, notifications,
  reports, settings, command palette, login) take explicit triples. Shared status
  labels live in `lib/labels.ts`; dates and numbers use `getIntlLocale()`.
- **Fonts / rendering:** Ethiopic classes were removed in favour of the merged
  global stacks; Amharic and Afaan Oromoo names render in the serif display and
  sans body faces. Print/receipt layout resolves item names in the branch’s
  configured receipt language (`en` / `am` / `om`).
- **PWA + admin 404:** `/manifest.webmanifest` negotiates `Accept-Language`
  between English, Amharic and Afaan Oromoo metadata (warm `#fbf7f1` / `#8c5e24`
  palette matching the app shell and icons). Unknown `/admin/*` URLs keep a real
  HTTP 404 and render the fallback in the negotiated language (or `?lang=`),
  with working language links on the page.
- **Pending manual pass:** native-speaker read-through of every page in `am` and
  `om`, plus Ethiopic glyph check on real devices (§7).

---

## 5. Test suite coverage added in Phase 9

Frontend (Vitest, node environment, `npm test` — 19 files / 208 tests):

| File | Covers |
| --- | --- |
| `theme.test.ts` | hex maths, branch palette derivation, token integrity, full AA contrast matrix |
| `labels.test.ts` | unified order/payment/user status metadata, labels |
| `favorites.test.ts` | persistent favorites store |
| `adminOperations.test.ts` | order urgency, attention queue, transitions, alert store, sound preference, SSE invalidation/deep links incl. cancellation requests, payment review helpers, password-change validation, localized order items |
| `cart.test.ts` | line keys/notes, option snapshots & pricing, persisted cart normalization |
| `foodOptions.test.ts` | option validation, payload normalization, translation completeness, pairings, allergens/prep |
| `checkout.test.ts` | phone mask, validation, server error mapping, menu drift analysis |
| `checkoutMemory.test.ts` | remembered customer details normalization, storage round-trip and delivery-zone filtering |
| `tracking.test.ts` | adaptive polling policy, tracking timeline, cancellation-request next-step copy, order-again planning |
| `i18n.test.ts` | locale files, locale-aware formatting, receipt maths, localized labels, low-bandwidth images |
| `menu.test.ts` | menu option helpers, opening hours |
| `search.test.ts` | trilingual search normalization, matching, highlighting |
| `payment.test.ts` | configured providers, payment references |
| `apiClient.test.ts` | preserves server `fieldErrors` on `ApiError` |
| `adminTools.test.ts` | menu editor helpers, crop maths, report presets/compare/hour labels, palette filtering, auto-print, receipt helpers |
| `trilingual.test.ts` | every `t()` has three arguments, visible-copy audit |
| `phase9g.test.ts` | reduced motion, landmarks/single h1, skip links on checkout/tracking/food detail, one branch QR + no Tables admin, focus restore, live regions, 44px targets, input error wiring, change-password dialog wiring, payment-card order reference, one-click payment rejection (no reason prompt), settings section decomposition, admin foods editor decomposition, checkout progress/summary decomposition, delayed root branch chooser modal + checkout branch confirmation/change-branch flow, trilingual 404/loading/search, PWA manifest locale negotiation + admin 404 localization, hardcoded-attribute scan, code-split imports, image priority/sizes |

Backend pure Jest suites (24 suites / 232 tests):

`time`, `notifications`, `paymentSchemas`, `paymentVerification`,
`verifyEtProvider`, `verifyWebhook`, `paymentService`, `pricing`, `tokens`,
`orderLifecycle`, `orderSchemas`, `cancelRequest`, `reportMetrics`,
`hardening`, `uploadHardening`, `apiHardening`, `rateLimit`, `phase9`,
`adminSession`, `settingsSchemas`, `latePaymentRecovery`,
`paymentGuardrails`, `paymentRejection`, `refundPolicy`, `launchReadiness`.

---

## 6. Regression checklist

| Invariant / flow | Automated evidence | Status |
| --- | --- | --- |
| **Pay-first** — unpaid orders never reach kitchen/board lists or preparation | `orderLifecycle.test.ts`, `phase9.test.ts`, admin order filtering; UI queries paid/allowed statuses; `e2eSmoke.test.ts` (CI Mongo) | pass (pure); E2E in CI |
| **Critical-path order journey** — menu → order → payment submit → manual approve → kitchen board → tracking updates | `e2eSmoke.test.ts` (CI `mongo:7`, Verify.ET mocked unconfigured) | pass locally against Atlas (120 s timeout); runs in CI |
| **One-click payment rejection** — no reason prompt; `{}` body accepted; order stays unpaid, attempt marked rejected, audit entry recorded, order leaves review queue; rejected state stays visible in Payments/Orders lists with repeat reject hidden; sidebar summary endpoint works | `paymentSchemas.test.ts`, `phase9g.test.ts`, frontend `adminOperations.test.ts`, `e2eSmoke.test.ts` (step 11) | pass |
| **Customer cancellation request** — request on `AWAITING_PAYMENT`/`PAID` leaves status unchanged, notifies staff, idempotent repeats, 409 later stages; staff cancels from alert and tracking reflects `CANCELLED` | `cancelRequest.test.ts`, `notifications.test.ts`, `rateLimit.test.ts`, `orderSchemas.test.ts`, `phase9.test.ts`, frontend `tracking.test.ts`/`adminOperations.test.ts`, `e2eSmoke.test.ts` (CI) | pass (pure); E2E in CI |
| **Self-service password change** — wrong current password returns `INVALID_CURRENT_PASSWORD` inline without logout; success rotates `tokenVersion`, keeps current session and revokes other sessions | `auth.test.ts` (CI Mongo), frontend `adminOperations.test.ts`, `phase9g.test.ts`; manual row in §7.3 | pure pass; DB test in CI |
| **Reports depth** — hourly breakdown in Addis time, refunds summary excluded from paid revenue, top items ranked by quantity, hours CSV export | `reportMetrics.test.ts`, frontend `adminTools.test.ts`; manual row in §7.3 | pass |
| **Settings save** — blank optional email/website fields are accepted; clearing them persists; server validation errors map back to fields | `settingsSchemas.test.ts`, `validation.test.ts` (DB), `apiClient.test.ts`, `phase9g.test.ts` | pass |
| **Payment clarity** — unified pay card shows copyable exact amount and order reference with transfer-remark hint next to live transfer instructions | frontend `phase9g.test.ts`, `trilingual.test.ts`; manual row in §7.2 | pass |
| **Server pricing & VAT** — option deltas validated, 15% VAT-inclusive, no service charge, ETB | `pricing.test.ts`, `paymentService.test.ts`, `phase9.test.ts`, frontend `cart.test.ts`/`i18n.test.ts` | pass |
| **`publicToken` scoping** — public tracking only by random token; admin routes authenticated | `tokens.test.ts`, `apiHardening.test.ts`, `orderLifecycle.test.ts` | pass |
| **Role/branch scoping** — `OWNER`/`ADMIN` only, `User.branchIds[]`, branch-scoped admin APIs | `apiHardening.test.ts`, `hardening.test.ts`, route tests; DB-backed `auth.test.ts` | pass (full suite incl. `auth.test.ts` passed against Atlas) |
| **SSE replay** — dashboard notifications replay via `Last-Event-ID` | `notifications.test.ts`, `adminOperations.test.ts` SSE helpers | pass |
| **Webhook verification** — Verify.ET HMAC/signature verification | `verifyWebhook.test.ts`, `verifyEtProvider.test.ts`, `paymentVerification.test.ts` | pass |
| **Telegram HMAC callback + View deep link** | `notifications.test.ts`, `phase9.test.ts`, `adminOperations.test.ts` deep links | pass |
| **Outbox** — durable notification outbox, retry/DLR handling | `notifications.test.ts`, `hardening.test.ts` | pass |
| **PWA offline** — offline page, service worker, cached warm manifest/icons | `phase9g.test.ts` static audit + localized manifest route; manual install/offline check pending (§7) | code audit pass; manual pending |
| **404 routes** — trilingual customer 404 + localized admin not-found | `phase9g.test.ts`; route/proxy build + runtime curl | pass |
| **Print/receipt** — shared receipt layout, profile, TIN, language, 58/80 mm | `i18n.test.ts` receipt maths, `adminTools.test.ts` receipt helpers; visual print check pending (§7) | logic pass; visual pending |
| **One QR per branch + optional table number** — branch QR endpoint/UI on Branches (copy/download/print), Tables admin removed, old `/b/<slug>?t=...` opens the menu, dine-in table number optional and free-form | `phase9g.test.ts` static assertions; backend QR/table tests; manual print/scan pending (§7) | code audit pass; manual pending |
| **Online branch chooser + checkout branch confirmation** — root `/` renders the default branch menu immediately and opens a centered small chooser after 3 s; QR `/b/<slug>` never prompts; checkout shows the active branch prominently at the top and asks “Is this branch correct?” before order creation/payment; switching clears only cart/table/zone, keeps name/phone/address, and opens that menu | `phase9g.test.ts` static assertions; manual browser pass pending (§7.2) | code audit pass; manual pending |
| **Launch readiness/smoke/load** — secret-free 14-check env readiness, blocking production errors, read-only smoke runner, load summary | `launchReadiness.test.ts`; `npm run env:check`; manual `smoke:launch`/`load:smoke` against deployed stack pending | pure pass; deployed checks pending |
| **No KDS, no Chapa/SantimPay, no customer accounts** | route/schema/client review; no KDS components or gateway references | pass |

---

## 7. Manual QA matrix (operator-executed)

Run against a seeded local or staging stack (`backend` + `frontend` + MongoDB).
Check every row; attach screenshots/notes to the release ticket. Record device,
browser/OS and build SHA at the top of the run.

### 7.1 Core matrix dimensions

- **Devices:** Mobile (iOS Safari + Android Chrome, ~360–390 px) and Desktop
  (Chrome/Firefox, ≥ 1280 px).
- **Languages:** `en`, `am`, `om` (switch via header/admin language switcher;
  verify `<html lang>` and Ethiopic font rendering).
- **Fulfilment:** dine-in (one branch QR; optional free-form table number), pickup, delivery (zone + fee + address).
- **Branch state:** open and closed (hours or manual closed/not-accepting).
- **Network:** online and offline (airplane mode / devtools offline).
- **Payment outcomes:** Verify.ET verified, manual approve, needs proof,
  rejected, cash, refund.

Cross-product coverage: for each device × language, exercise all fulfilment
modes and both branch states; then verify payment outcome paths with a mobile
run per language and a desktop run in `en`. Offline checks are required at
least once per device and language.

### 7.2 Customer journey checklist

- [ ] **Menu (mobile/desktop × en/am/om):** header, branch switcher, open/closed
  badge, featured row priority/LCP, categories/filters/favorites, search, cards,
  sold-out states; no horizontal overflow; Amharic/Oromo names render correctly.
- [ ] **Online branch chooser:** open `/` (no branch slug) with multiple active
  branches; the default branch menu is visible immediately, then a small centered
  chooser opens after ~3 s. Cancel keeps browsing; selecting another branch
  navigates to `/b/<slug>` and any cross-branch cart is handled with the notice.
  Opening `/b/<slug>` or an old `/b/<slug>?t=...` QR link never prompts. Verify
  `en`/`am`/`om` copy, focus/Escape handling and mobile sizing.
- [ ] **Checkout branch confirmation:** the active branch card (“Ordering
  from”, name/address/phone) is visible at the top of checkout before any fields,
  with a **Change branch** control. Fill name/phone/address/zone, then press
  **Continue to Payment**; the “Is this branch correct?” modal shows the current
  branch and address. Confirm proceeds to order creation/payment instructions;
  **Choose another branch** opens the chooser. Selecting another branch clears
  the cart, table number and delivery zone only, keeps the customer name/phone
  and delivery address, and opens that branch’s menu; returning to checkout
  restores the kept details with no stale zone. No order is created before
  confirmation.
- [ ] **Keyboard path (desktop):** skip link → header → branch switcher →
  search → category rail → food card → item sheet (gallery, option groups,
  quantity, add to cart, close) → cart sheet (steppers, notes, remove, upsell) →
  checkout → tracking → receipt. Visible focus at every stop; focus returns to
  trigger on overlay close.
- [ ] **Item sheet:** options validation, live price, allergens/prep/pairings,
  trilingual labels, 44 px controls; keyboard-operable and Escape closes.
- [ ] **Cart/checkout:** line options and notes persist, quantity/price update,
  cart live region announces count, validation errors associate to fields,
  delivery zone/fee, closed-branch and menu-drift guards.
- [ ] **Payment flows:** transfer instructions, exact amount and order
  reference are both visible and copyable in the pay card, reference entry,
  Verify.ET verified, manual approve, needs-proof request + resubmission,
  rejection + retry, cash (admin) and refund (admin); status and timeline update
  on tracking (online polling + SSE).
- [ ] **Cancellation request:** on an awaiting-payment or paid order, request
  cancellation with/without a note; confirm the order stays active, payment form
  hides while pending, copy shows pending review in all three languages, admin
  gets the alert/badge/note, staff can open an unpaid requested order and cancel
  it, and tracking shows `CANCELLED`; later-stage orders hide the action.
- [ ] **Closed branch:** customer sees closed state, ordering blocked, existing
  tracking still readable; admin toggle updates customer view.
- [ ] **Offline/PWA:** install prompt on HTTPS/localhost, offline page, cached
  menu read-only notice, order/payment writes blocked gracefully, reconnect
  recovers; service worker `/sw.js` active.
- [ ] **404/error states:** unknown customer route shows trilingual editorial 404;
  unknown admin route shows the localized admin not-found (en/am/om) with working
  language links; API failure states offer retry.
- [ ] **Reduced motion:** enable OS reduce-motion; sheets/toasts/cards transition
  without motion; spinner/shimmer respect preference.
- [ ] **Screen reader spot check (VoiceOver or NVDA):** header/nav, cart count
  announcement, toast status/alert, item sheet dialog label, checkout field
  errors, tracking status.
- [ ] **Throttled 3G / Lighthouse mobile:** menu LCP under 2.5 s, minimal CLS;
  note score and device settings.
- [ ] **Print/receipt:** customer receipt view/print and admin auto-print/print
  preview for 58 mm and 80 mm, header/footer, logo, TIN, item language
  (`en`/`am`/`om`) and VAT breakdown.

### 7.3 Admin checklist (desktop + one mobile spot check)

- [ ] **Single-admin day:** login → dashboard KPIs/comparisons → orders board
  (live SSE, urgency, filters, drawer transitions) → payments queue (verify,
  approve, request proof, reject, cash, refund) → menu editor (options,
  allergens, prep, pairings, crop/reorder, preview) → branches (incl. Branch QR
  download/print) → staff → reports (presets/compare/CSV) → settings (receipt
  profile, device preferences) → notifications.
- [ ] **Command palette:** Ctrl/Cmd+K opens, searches pages/menu/orders, arrow
  navigation + Enter, Escape closes, focus returns; branch switch works.
- [ ] **Admin language switch:** every admin page in `en`/`am`/`om`, dates and
  numbers follow locale; no raw English labels or missing translations.
- [ ] **Role/branch scoping:** branch admin sees only assigned branches/data;
  owner sees all; unauthorized admin route shows access denied.
- [ ] **Notifications:** owner DM pairing, branch Telegram group pairing, test
  sends, paid-order alert + View deep link, alert sound toggle/test chime,
  outbox/deliveries view, Web Push subscription on phone.
- [ ] **SSE reconnect:** disconnect/reconnect dashboard and confirm missed alerts
  replay.
- [ ] **Admin accessibility:** keyboard drawer/palette path, focus rings, 44 px
  mobile controls, skip link, single `<h1>` per page.
- [ ] **Password change:** from the sidebar key button, submit a wrong current
  password (inline error, stays signed in), mismatched/short new passwords
  (inline validation), then a valid change (success toast, still signed in;
  another signed-in browser is logged out).
- [ ] **Reports depth:** peak-hours bars and top-items order (by quantity) match
  the selected range; a refunded order is excluded from paid revenue and counted
  in the refunds line; all five CSV export options (including hours) download
  usable files.

### 7.4 Release sign-off

- [ ] DB-backed backend suites run with MongoDB (`npm test` in `backend/`),
      including the critical-path `e2eSmoke.test.ts`.
- [ ] `thingsyouhavetodo.md` external accounts/environment items checked off.
- [ ] Any failed row fixed and re-run; final build SHA recorded.
