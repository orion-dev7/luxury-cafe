# Client Demo Readiness Plan — Digital Menu

> This document is **Phase 1** of the master plan.
> See [`10-PHASE_PLAN.md`](./10-PHASE_PLAN.md) for the full production + experience roadmap (Phases 2–10).

Goal: a **client demo tomorrow** that is deep, clean, modern, and impressive per role.
This is the working plan. Status reflects what's done vs. remaining.

---

## 0. Demo scenario (30–40 min)

1. Warm up: open the customer QR kiosk (Bole branch), show scrolling menu, Amharic toggle, dietary badges, promo carousel.
2. Take an order as a guest → watch it appear **live** on owner/manager/cashier screens (SSE).
3. Walk the floor as the WAITER: tables view → tap table → modify order → submit → cook → served → complete.
4. Cash the check as the CASHIER: pick order, take payment (cash tender/change, card, transfer), print receipt.
5. End with the OWNER: dashboard, revenue ETB charts, branch comparison, reports, low-stock alerts, activity log.
6. Failover bit: kill network quickly to show offline cached menu (and Amharic fonts always load).

Credentials (demo DB `digital_menu_demo`, password `password123`):

| Role    | Email            | Notes                     |
|---------|------------------|---------------------------|
| OWNER   | owner@demo.com   | all branches             |
| MANAGER | manager@demo.com | Bole                     |
| MANAGER | liya@demo.com    | Piassa                   |
| CASHIER | cashier@demo.com | Bole                     |
| WAITER  | waiter@demo.com  | Bole                     |
| WAITER  | meron@demo.com   | Bole                     |

Run (from `demo.md`):

```
cd backend
npm run dev:demo          # demo DB digital_menu_demo on :5001 (auto-bumps if busy)

cd frontend
NEXT_PUBLIC_API_URL=http://localhost:5001 npm run dev    # http://localhost:4000
```

---

## 1. Deep analysis — findings (done)

Four explorations completed (design system/shared, customer UI, admin UI + role flows, backend integrations):

- Customer-facing UI is polished; **admin chrome + CRUD pages** used raw Tailwind `slate`/`white` instead of the design tokens.
- Brand colors (primary/secondary per branch) were only applied on the menu page — not food/checkout/order pages.
- Piassa demo QR was broken (`?branch=Piasa` slug not resolvable; public API only accepts ObjectId `branchId`).
- Currency mixed: hardcoded `$` in several admin charts/pages vs ETB everywhere else.
- Amharic font (Noto Sans Ethiopic) referenced but never loaded → Amharic UI risk on a low-end tablet.
- SSE events (`ORDER_UPDATED`, `orders-bulk-cancelled`) not handled frontend → real-time feed drifted.
- Dead/scratch artifacts: debug scripts, a committed-looking JWT (`auth.json`), `FIXED` comments, `alert()` fallbacks.

---

## 2. Cleanup & redundancy removal

Status legend: **[X] done** · **[ ] pending**

- [X] Remove scratch/debug files (`check_mongo.js`, `checkTable5.ts`, `test_sse.js`, `scratch_mongoose.js`).
- [X] Remove `auth.json` (JWT) and gitignore it. Confirmed real `.env` secrets are **not** committed.
- [X] Remove `FIXED` comment in `CashierWorkspace`, replace `alert()` error with inline modal error (foods).
- [X] Unify product brand → **Digital Menu** (shell logo, onboarding, login footer, cashier receipt); receipt now prints the real branch/restaurant name.
- [X] Design tokens applied end-to-end on admin chrome (sidebar, switcher, loading, all CRUD pages).
- [X] Role-lockout blockers fixed (see §6) — `getStaff` is now gated behind OWNER/MANAGER; no more 403 Access-Denied swaps for CASHIER/WAITER.
- [X] Cashier screen fully tokenized (success/warning/accent/danger — zero raw emerald/amber/rose left).
- [ ] WalkInPOS: add cash tendered / change calculation (nice for the cashier demo).
- [ ] Game-time guard: final raw-color sweep sweep in customer components + `DigitalReceipt` grays.

---

## 3. UI modernization / beauty

- [X] Admin shell: token-based surfaces, grouped nav sections per role, icon polish, active-state design.
- [X] Admin shell redesigned (Phase 6): glass topbar with page context + live/offline pill + bell + language + avatar chip; soft-pill sidebar active; restyled mobile bottom tab bar; `--breakpoint-xs`.
- [X] Cart toast redesigned with framer-motion (spring enter/exit, success state).
- [X] Order tracking stepper: real connectors, per-step coloring, `BellRing` for "Ready".
- [X] Glyphs → lucide icons everywhere (`★`→Star, `→`→ArrowRight, `✕`→X).
- [X] Real (scannable) QR on the digital receipt; downloadable PDF receipt via `qrcode` + `jspdf`.
- [X] Self-host Amharic fonts; `font-amharic` css wired to local assets.
- [X] RevenueChart redesigned: no gridlines, gradient bars, peak highlight, dark ETB tooltip; dashboard KPIs tabular ETB.
- [X] Status/payment pills tokenized across orders, order-history, waiter panel, foods, categories, promotions.
- [X] QR hub card restyled (brand preview frame, Print + Regenerate row).
- [X] FoodDetail: lone-feature tile removed (compact availability pill when no dietary flags), dietary tiles tokenized; parallax respects reduced-motion.
- [X] Customer-component raw colors swept to tokens (badges, open/closed pill, call-waiter, low-stock banner).
- [ ] Header parallax: closing the top-band gap (cosmetic).

---

## 4. Cool features (demo talking points)

- Real-time orders across roles via SSE (`ORDER_UPDATED`, bulk-cancel, draft-created).
- Waiters ping cashier → live toast on cashier screen.
- Offline cached menu (localStorage) survives an airplane-mode blip.
- Branch-level branding: each QR → brand color + name applied app-wide.
- ETB-first reporting (RevenueChart, order history, food performance).
- Digital receipt with real QR + PDF download; feedback + star rating post-meal.
- Smart upsell modal + fly-to-cart animation + low-stock alerts.

---

## 5. Role-based demo flow & checks

### Guest (customer kiosk) — `www/`
- [X] Scan seeded QR (now real ObjectIds) → menu for that branch only.
- [X] Amharic toggle, dietary badges, promo banner, call-waiter, cart bar, upsell.
- [X] Order → live SSE to admin.
- [X] Order tracking page: stepper, VAT labeled from real `taxRate`, receipt download with QR + brand.

### WAITER — `/admin/tables`
- [X] Own tables view, order builder, status flow (submit → cooking → served → complete), service requests.
- [X] **BUG fixed:** `TableDetailModal` no longer calls `GET /api/admin/staff` for WAITER (`canAssignWaiter` = OWNER/MANAGER only → waiter-assign select hidden, getStaff disabled; staff fetch gated).

### CASHIER — `/admin/cashier`
- [X] **BUG (blocker) fixed:** `CashierWorkspace` `getStaff` query now `enabled: canManageStaff` (OWNER/MANAGER); "Assign Waiter" section hidden for CASHIER. No more 403 Access-Denied swap.
- [X] Settlement, waiter debts, handover logs, open/close shift all reachable (verified non-403 for CASHIER).
- [X] Queue cards, pay sheet (quick-cash chips, change-due), receipt + settle flows tokenized for consistent look.

### OWNER / MANAGER
- [X] Dashboard, revenue ETB, branch comparison, analytics, reports, inventory low-stock, activity, staff, menu CRUD, QR, branding/settings.
- [X] Owner sees both branches (Bole + Piassa) for comparison.
- [ ] Rehearse: piassa QR → Piassa brand; verify manager cannot see Piassa (branch scoping).

---

## 6. Known defects to fix before demo

Priority order:

1. [X] **[BLOCKER] CASHIER role locked out of Cashier page** — `getStaff` 403 on page load. Fixed: gated behind OWNER/MANAGER. (`components/admin/CashierWorkspace.tsx`)
2. [X] **[BLOCKER] WAITER locked out of Tables page after tapping a table** — `TableDetailModal` `getStaff` 403. Fixed: `canAssignWaiter` gating + staff fetch disabled for WAITER. (`components/admin/TableDetailModal.tsx`)
3. [ ] **[MEDIUM] WalkInPOS cash tendered/change** — cashier demo needs Tendered/Change fields ("Cash" payment).
4. [ ] **[LOW]** Header parallax top-band gap (remaining cosmetic).
5. [ ] **[LOW]** Final hardcoded-palette sweep (remaining `-600`/`gray-` in a few admin analytics/inventory/performance pages).

---

## 7. Verification checklist (done)

- [X] Frontend `npx tsc --noEmit` — clean.
- [X] Backend `npx tsc --noEmit` — clean.
- [X] `npm run lint` — 0 errors / 0 warnings.
- [X] `npm run build` — full production build ok (28 routes).
- [X] `npm run seed:demo` — reseeds `digital_menu_demo`; QR URLs now real ObjectIds.
- [X] Demo backend boots on demo DB; owner login; public order API round-trips `taxRate 0.15` and VAT labels.
- [X] API smoke test: confirmed CASHIER/WAITER `GET /api/admin/staff` → 403 (root cause above).
- [X] Root cause fixed via `enabled` gating (both roles) — staff never fetched for non-managers, no more Access-Denied swaps.
- [ ] Full browser run-through on the actual demo device (tablet for guest, laptop for admin) — including CASHIER login → Cashier page and WAITER login → tap a table.