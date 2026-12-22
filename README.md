# Luxury Café — Digital Menu & Pay-First Ordering

Multi-branch digital menu for Luxury Café (Addis Ababa). Customers scan a table
QR code or open a branch link, browse the menu, and order — **strictly pay-first**:
an order only reaches the kitchen after payment is verified. No payment gateway;
customers transfer directly to the branch's Telebirr/CBE accounts and payments
are verified with [Verify.ET](https://verify.et) or reviewed manually by staff.

> **Rebuild status:** this repository is being rebuilt on the `rebuild` branch.
> `REBUILD_PLAN.md` is the source of truth for the target product and phases.
> `thingsyouhavetodo.md` lists the external accounts and launch data you must
> provide.

## Product rules (short version)

- **Roles:** `OWNER` and `ADMIN` only. Owner sees all branches; branch admins see
  only their assigned branches.
- **Pay-first:** `AWAITING_PAYMENT` orders are never shown on the kitchen/order
  board and never trigger preparation. Unpaid orders expire.
- **Verification:** Verify.ET API/webhook for automatic checks; owner + branch
  admins can approve or reject manually. Every decision is audited.
- **Service modes:** dine-in (table QR), pickup, delivery by branch staff.
- **Pricing:** server-owned, ETB numbers, VAT-inclusive 15%, no service charge.
  Delivery fees come from per-branch delivery zones.
- **Notifications:** owner DM + one Telegram group per branch + in-dashboard
  notifications (SSE).

## Stack

- `backend/` — Node 20, Express 5, TypeScript (strict), Mongoose 9, Zod 4,
  Jest + Supertest. Port `5001`.
- `frontend/` — Next.js 16 App Router, React 19, TanStack Query, Tailwind CSS 4,
  framer-motion, lucide-react. Port `4000`.

## Repository layout

```
backend/
  src/config/        env schema (Zod) + permissions
  src/models/        Branch, User, Category, Food, Table, Order, OrderItem, Notification
  src/controllers/   auth, branch, category, food, table, order, payment, dashboard,
                     reports, notifications, menu
  src/routes/        public + admin API routers
  src/scripts/       seed.ts, checkEnv.ts, createIndexes.ts
  src/tests/         auth + validation tests
frontend/
  app/               customer (/, /food/[foodId], /checkout, /order/[orderId])
                     and admin (/admin, orders, payments, categories, foods,
                     tables, branches, staff, notifications, reports, settings)
  components/        customer/, admin/, shared/
  contexts/          BranchContext, CartContext, LanguageContext
  lib/               api client/admin/public, format, menuCache
  types/             domain types (source of truth for frontend shapes)
docs/rebuild/        phase notes and manual checklists
REBUILD_PLAN.md      full rebuild plan and phased roadmap
thingsyouhavetodo.md manual accounts / launch data checklist
```

## Local development

### 1. Backend

```bash
cd backend
cp .env.example .env        # fill values as accounts become available
npm install
npm run seed                # 2 branches, menus, tables, demo orders
npm run dev                 # http://localhost:5001
```

Seeded demo logins (change before any real use):

| Role | Email | Password |
| --- | --- | --- |
| Owner | `owner@luxurycafe.et` | `Owner123!` |
| Branch admin (Bole) | `bole@luxurycafe.et` | `Admin123!` |
| Branch admin (Kazanchis) | `kazanchis@luxurycafe.et` | `Admin123!` |

Useful scripts: `npm run build`, `npm run env:check`, `npm test`,
`npm run db:indexes`.

### 2. Frontend

```bash
cd frontend
npm install
npm run dev                 # http://localhost:4000
```

Environment: `NEXT_PUBLIC_API_URL` (defaults to `http://localhost:5001`).

### 3. Where to go

- Customer menu: `http://localhost:4000/` (branch picker when more than one
  branch exists; `/?branchId=<id>` opens a branch directly).
- Admin: `http://localhost:4000/admin/login`.
- Payment verification UI is at `/admin/payments`; order board at `/admin/orders`.

## Checks

```bash
cd backend  && npm run build && npm test
cd frontend && npx tsc --noEmit && npm run lint && npm run build
```

## Current rebuild phase

Phase 0 (accounts, env, decisions) and **Phase 1 (cut to the skeleton)** are
implemented on `rebuild`:

- Backend cut to Branch/User/Category/Food/Table/Order/OrderItem/Notification,
  auth, branch-scoped admin APIs, paid-order board, manual payment review queue,
  dashboard, reports + CSV export, SSE notifications, public menu/order APIs.
- Frontend cut to the customer menu, token-based order tracking, cart/checkout
  shell, and admin screens (dashboard, orders, payments, menu, tables, branches,
  staff, notifications, reports, settings).

Placeholders until later phases:

- `/checkout` displays the cart and table editor; placement + direct-payment
  instructions arrive in Phase 3/4.
- `/order/[orderId]` tracks by public token (10s polling); payment submission
  and verification feedback arrive in Phase 4.

Next: **Phase 2 — Branches, menu, tables** (see `REBUILD_PLAN.md` §8).

## Docs

- `REBUILD_PLAN.md` — target product, keep/delete lists, architecture, phases.
- `thingsyouhavetodo.md` — external accounts and launch-time data checklist.
- `docs/rebuild/phase-0.md` — Phase 0 tracker and environment details.
