# Luxury Café — Digital Menu & Pay-First Ordering

Multi-branch digital menu for Luxury Café (Addis Ababa). Each branch has one
QR code (`/b/<slug>`); customers scan it or open the branch link, browse the
menu, and order — **strictly pay-first**:
an order only reaches the kitchen after payment is verified. No payment gateway;
customers transfer directly to the branch's Telebirr/CBE accounts and payments
are verified with [Verify.ET](https://verify.et) or reviewed manually by staff.

> **Rebuild status:** Phases 0–9 (including the Phase 9 redesign through 9G QA)
> are implemented on the `rebuild` branch. `REBUILD_PLAN.md` is the source of
> truth for the target product and phases. `thingsyouhavetodo.md` lists the
> external accounts and launch data you must provide, and
> `docs/rebuild/phase-9-qa.md` records the automated audit plus the manual QA
> matrix to run before launch.

## Product rules (short version)

- **Roles:** `OWNER` and `ADMIN` only. Owner sees all branches; branch admins see
  only their assigned branches.
- **Pay-first:** `AWAITING_PAYMENT` orders are never shown on the kitchen/order
  board and never trigger preparation. Unpaid orders expire.
- **Verification:** Verify.ET API/webhook for automatic checks; owner + branch
  admins can approve or reject manually. Every decision is audited.
- **Service modes:** dine-in (optional free-form table number at checkout),
  pickup, delivery by branch staff.
- **Online branch choice:** the root `/` shows the default branch menu first,
  then opens a small centered branch chooser after a short delay; QR visitors at
  `/b/<slug>` go straight to that branch without a prompt. At checkout the customer
  confirms “Is this branch correct?” before the order is created and can switch
  to another branch. The active branch is shown prominently at the top of
  checkout; switching clears only branch-specific values (cart, table number,
  delivery zone), keeps the customer’s name/phone/address, and opens that
  branch’s menu.
- **QR codes:** one QR code per branch, printable/downloadable from Admin →
  Branches; there is no per-table QR or Tables admin.
- **Pricing:** server-owned, ETB numbers, VAT-inclusive 15%, no service charge.
  Delivery fees come from per-branch delivery zones. Option deltas are validated
  and snapshotted server-side.
- **Notifications:** owner DM + one Telegram group per branch + in-dashboard
  notifications (SSE), with a durable outbox, SMS and Web Push.
- **No KDS and no customer accounts:** staff use the paid-order board; guests
  order with a tracking token, not a login. Guests can request cancellation of
  an awaiting-payment or paid order from tracking; staff review and confirm it.
- **Trilingual everywhere:** English, Amharic and Afaan Oromoo for the customer
  menu, checkout/tracking/receipts, admin UI, labels and dates/numbers.

## Stack

- `backend/` — Node 20, Express 5, TypeScript (strict), Mongoose 9, Zod 4,
  Jest + Supertest. Port `5001`.
- `frontend/` — Next.js 16 App Router, React 19, TanStack Query, Tailwind CSS 4,
  framer-motion, lucide-react. Port `4000`.

## Repository layout

```
backend/
  src/config/        env schema (Zod) + permissions
  src/models/        Branch, User, Category, Food, Order, OrderItem, PaymentAttempt, Notification
  src/controllers/   auth, branch (incl. branch QR), category, food, order, payment,
                     dashboard, reports, notifications, menu
  src/routes/        public + admin API routers
  src/scripts/       seed.ts, checkEnv.ts, createIndexes.ts, smokeLaunch.ts, loadSmoke.ts
  src/tests/         pure + DB-backed Jest suites
frontend/
  app/               customer (/, /b/[slug], /food/[foodId], /checkout,
                     /order/[orderId], /offline, 404) and admin (/admin,
                     orders, payments, categories, foods, branches (incl. branch QR),
                     staff, notifications, reports, settings, login)
  components/        customer/, admin/, shared/
  contexts/          BranchContext, CartContext, LanguageContext
  lib/               api client/admin/public, format, menuCache, labels, theme
  tests/             Vitest suites (theme, labels, favorites, cart, options,
                     checkout, polling, i18n, trilingual, Phase 9G audits)
  types/             domain types (source of truth for frontend shapes)
docs/                runbook.md (launch/ops runbook) and rebuild/ (phase-9 spec + QA matrix)
REBUILD_PLAN.md      full rebuild plan and phased roadmap
thingsyouhavetodo.md manual accounts / launch data checklist
```

## Local development

### 1. Backend

```bash
cd backend
cp .env.example .env        # fill values as accounts become available
npm install
npm run seed                # 2 branches, menus, demo orders (prints branch QR URLs)
npm run dev                 # http://localhost:5001
```

Seeded demo logins (change before any real use):

| Role | Email | Password |
| --- | --- | --- |
| Owner | `owner@luxurycafe.et` | `Owner123!` |
| Branch admin (Bole) | `bole@luxurycafe.et` | `Admin123!` |
| Branch admin (Kazanchis) | `kazanchis@luxurycafe.et` | `Admin123!` |

Useful scripts: `npm run build`, `npm run env:check`, `npm test`,
`npm run db:indexes`, `npm run smoke:launch` (read-only against a running
stack), `npm run load:smoke` (50 concurrent menu reads by default; order mode
is opt-in for staging/test only). See `docs/runbook.md` for launch/ops steps.

### 2. Frontend

```bash
cd frontend
npm install
npm run dev                 # http://localhost:4000
```

Environment: `NEXT_PUBLIC_API_URL` (defaults to `http://localhost:5001`).

### 3. Where to go

- Customer menu: `http://localhost:4000/` (shows the default branch menu, then
  offers a branch chooser after 3 s when more than one branch exists;
  `/?branchId=<id>` opens a branch directly; `/b/<slug>` is the per-branch QR
  link and never prompts).
- Admin: `http://localhost:4000/admin/login`. Signed-in staff can change their
  own password from the key button beside Log out in the sidebar; the current
  device stays signed in while other sessions are revoked.
- Payment verification UI is at `/admin/payments`; order board at `/admin/orders`.

## Checks

```bash
# Frontend: lint + types + unit tests + production build
cd frontend && npm run lint && npx tsc --noEmit && npm test && npm run build

# Backend: types + pure Jest suites + build (full `npm test` needs MongoDB)
cd backend && npx tsc --noEmit && npm run build && npm test
```

Production deployment: `docker-compose.prod.yml` + `deploy/` run the API, web
app and Caddy HTTPS proxy on one VPS from a single origin. See
`docs/runbook.md` §2 (Option A).

The pure backend suites that run without MongoDB are listed in
`docs/rebuild/phase-9-qa.md` §5. CI also runs the DB-backed suites — including
the critical-path E2E smoke (`backend/src/tests/e2eSmoke.test.ts`) — against a
`mongo:7` service container.

## Phase 9 — warm editorial rebuild

The Phase 9 series is complete on `rebuild`:

- **Design system (9A):** parchment/cream surfaces, espresso ink, brass primary
  actions and coffee-cherry accent; Fraunces + Plus Jakarta Sans + Noto
  Ethiopic fonts merged by `unicode-range`; shared primitives and AA contrast
  tokens (including derived branch palettes).
- **Customer experience (9B–9C):** editorial menu with featured row, category
  rail/search/filters, persistent favorites, option/allergen/prep/pairing item
  sheet, responsive cart sheet, trilingual checkout, payment instructions with
  copyable exact amount and order reference, verification form, live tracking
  timeline, receipts and re-order flow.
- **Admin command center (9D–9E):** redesigned dashboard/order board/payment
  review drawer, menu editor fast operations (crop/reorder/duplicate/inline
  sold-out), trilingual settings, reports with period comparison, peak hours,
  refunds summary and CSV exports, receipt print profiles/auto-print, alert
  sound, and a Ctrl/Cmd+K command palette.
- **Menu depth & trilingual polish (9F, 8):** option groups with live server
  pricing, allergens, prep time, pairings, re-order re-choice, full `en`/`am`/`om`
  UI and receipts, PWA offline shell, durable notification outbox + SSE replay.
- **9G QA:** AA contrast matrix, skip links/single `h1`/focus restore/live
  regions/44 px targets/reduced motion, trilingual 404 and loading defaults,
  code-split sheets/drawers/palette, font/image performance settings, and new
  audit tests. Manual browser/device QA remains in
  `docs/rebuild/phase-9-qa.md` §7.

## Docs

- `REBUILD_PLAN.md` — target product, keep/delete lists, architecture, phases.
- `docs/runbook.md` — launch preflight, deploy, smoke/load checks, QR workflow,
  payment fallbacks, key rotation, backup/restore and first-48-hours watch.
- `thingsyouhavetodo.md` — external accounts and launch-time data checklist.
- `docs/rebuild/phase-0.md` — Phase 0 tracker and environment details.
- `docs/rebuild/phase-9-ui.md` — Phase 9 redesign specification.
- `docs/rebuild/phase-9-qa.md` — 9G accessibility/performance/trilingual audit,
  regression checklist and manual QA matrix.
