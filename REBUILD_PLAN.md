# Luxury Café — Rebuild Plan (v2)

**Multi-branch digital menu → pay-first ordering with receipt verification (Verify.ET + manual review) → owner dashboard → instant multi-channel notifications.**

Status: proposal. No code changed yet. Based on a full read of `backend/` and `frontend/`, plus research on Verify.ET, AfroMessage, Telegram, and the Ethiopian payment context.

> **Implementation note (2026-12-29):** This document is the historical design
> spec. The per-table QR / Tables admin described below was **removed** during
> implementation: each branch has one QR code (`/b/<slug>`), downloadable and
> printable from **Admin → Branches**; old `/b/<slug>?t=...` links simply open
> the branch menu. Dine-in checkout accepts an optional free-form table number
> (phone still required for dine-in/pickup; delivery may use the address phone).
> Launch/ops steps live in `docs/runbook.md`; current QA/test counts live in
> `docs/rebuild/phase-9-qa.md`.

**Decisions locked in this revision**

| Decision | Choice |
|---|---|
| Branches | 2 to start, admin can add more; per-branch menu, tables, receiving accounts, and orders |
| QR purpose | Table QR opens the menu (browsing first, ordering optional); public link lets anyone order for pickup or delivery |
| Payment | **No gateway.** Customer pays directly to the branch's Telebirr/CBE/wallet account, then submits the transaction reference (optionally with the SMS screenshot); Verify.ET confirms it automatically, admin can review manually |
| Kitchen visibility | Strictly pay-first — unpaid orders never reach the kitchen |
| Alerts | Owner gets Telegram/SMS/push; dashboard users and the branch's own Telegram group also see orders |
| Tax | Prices VAT-inclusive (15%), no service charge |

---

## 1. Executive summary

Today this repo is a **multi-branch restaurant operations platform**: waiter ordering, cashier POS, cash shifts and handovers, settlement, waiter debts, inventory, recipes, purchases, expenses, staff performance, activity logs, analytics, promotions, QR management, reports — 25 models, 28 route modules, 24 admin pages. Payments are a manual `Cash | Card | Transfer` label, and notifications are a DB row plus in-memory SSE.

The product we want is much smaller and much more specific:

> A café has two branches. Each has a QR on every table and a public menu link. A customer opens the menu, orders to the table, for pickup, or for delivery, **pays to that branch's Telebirr/CBE account from their own phone**, types the transaction number, and the system verifies it automatically. The owner's dashboard, Telegram and phone light up the moment the money is confirmed — no screenshot checking, no app to install.

So the work is:

1. **Delete ~65% of the codebase** — cashier, shifts, settlement, waiter flows, inventory, purchases, expenses, performance, analytics.
2. **Keep branches**, but make them simple: menu, tables, receiving accounts, notification targets.
3. **Build the payment-verification core** around Verify.ET with a manual admin review queue as the guaranteed fallback.
4. **Replace fire-and-forget notifications** with a durable outbox across dashboard, Telegram, SMS, and Web Push.
5. **Harden the public surface** — unguessable order tokens, signed table tokens, one-time payment references, idempotency, rate limits.
6. **Localize** — ETB, VAT-inclusive pricing, `Africa/Addis_Ababa`, Amharic/English, `+251` phones.

---

## 2. Target product

### 2.1 In scope

| Area | What it does |
|---|---|
| Branches | 2+ branches; each with name, address, phone, hours, logo override, tables, receiving accounts, Telegram group |
| Public menu | `/b/[slug]` — branding, categories, items, prices, photos, availability, open/closed, Amharic + English, search |
| Table QR | `/b/[slug]?t=<tableToken>` — opens the same menu with table context; customer may order to the table or switch to pickup/delivery |
| Cart & checkout | Quantities, per-item notes, order type (dine-in / pickup / delivery), name, phone, delivery address + zone fee when applicable, server-computed total |
| Payment instructions | Exact amount, branch wallet/bank details with copy buttons, a unique payment reference, step-by-step instructions |
| Payment submission | Customer enters bank + transaction reference (optionally uploads the SMS screenshot); duplicate-reference guard |
| Auto verification | Verify.ET API + webhook; amount, currency, and **receiver account** must match |
| Manual review | Admin queue for anything unverified, mismatched, ambiguous, or paid after expiry; approve/reject with an audit trail |
| Order tracking | `/order/[token]`: payment status, verification progress, then Paid → Preparing → Ready → Out for delivery → Completed |
| Delivery | Per-branch delivery zones with fee + minimum, address/landmark/phone capture, Ready → Out for delivery → Delivered |
| Owner dashboard | Live paid-order feed, today's revenue, review queue badge, order board (New / Preparing / Ready / Out for delivery / Done) |
| Menu admin | Per-branch category/item CRUD, photos, prices, sold-out, copy menu between branches |
| Tables & QR | Add tables, rotate tokens, print QR sheets |
| Notifications | Dashboard SSE, Telegram (owner DM + branch group, inline action buttons), SMS, Web Push, delivery log |
| Settings | Café profile, branch accounts, tax, hours, notification targets, staff |
| Reports | Daily sales, item counts, order-type mix, delivery fees, payment-method mix, CSV export |

### 2.2 Explicit non-goals (deleted, not hidden)

Organization/multi-tenant management, waiter assignment, waiter call button, cashier POS, cash shifts, handover, settlement, waiter debt, Z-report, split payment, void/bill-request, tips, inventory, recipes, stock deduction, purchases, suppliers, expenses, staff performance, activity log, analytics events, QR scan analytics, feedback, customer accounts, loyalty, rider tracking/dispatch, mobile app, promo engine.

Cash is not a customer-facing option. The owner may record a cash payment manually as an exception (audit-logged).

### 2.3 Roles

| Role | Scope |
|---|---|
| `OWNER` | All branches, all settings, staff, payment accounts, reports |
| `ADMIN` | Assigned branch(es): orders, payment review, menu, tables, delivery zones, notifications |

`User.branchIds[]` for ADMIN; OWNER ignores it. There is no separate kitchen role — branch staff work from the same order board, which only shows paid orders.

---

## 3. Audit of the current codebase

### 3.1 What exists

- **Backend** — Express 5 + TypeScript + Mongoose 9, JWT, Cloudinary, SSE, Zod, Jest. 25 models, 28 route modules, 25 controllers. Port `5001`.
- **Frontend** — Next.js 16 App Router, React 19, Tailwind v4, React Query, framer-motion. 24 admin pages, 13 customer components, `LanguageContext` (en/am), `CartContext`, `BranchContext`.
- **Ordering today** — `/?branchId=<24hex>` → menu → cart → `/checkout` → `POST /api/orders/draft` → `/order/[orderId]` → waiter confirms → cashier collects later.
- **Payments today** — `paymentMethod: 'Cash' | 'Card' | 'Transfer'` set by a human. No `paymentStatus`, no verification, no evidence, no refund record.
- **Notifications today** — `createNotification()` writes a row and calls `broadcastToAdmin()` (in-memory SSE). No Telegram, SMS, push, retry, or delivery record.

### 3.2 Defects that must not survive

| # | Defect | Where | Consequence |
|---|---|---|---|
| 1 | Public order create falls back to "first branch in DB" | `backend/src/controllers/orderController.ts` (~994–1280) | Orders land in the wrong branch |
| 2 | Food/category branch not validated against the order's branch | same | Cross-branch items can be ordered |
| 3 | Public `GET /api/orders/:id` accepts a raw ObjectId | `backend/src/routes/publicOrderRoutes.ts` | Anyone can enumerate orders, names, phones |
| 4 | Table/branch come from query string / localStorage | `frontend/contexts/CartContext.tsx`, `app/page.tsx` | Table and branch are spoofable; QR is not a token |
| 5 | Totals computed on the client, incl. demo promo codes | `frontend/app/checkout/page.tsx:26-30` | Price manipulation |
| 6 | Menu cache never invalidated | `frontend/lib/menuCache.ts` + admin pages | Stale prices after edits |
| 7 | SSE registry in-process, no auth ticket, no replay | `backend/src/controllers/sseController.ts`, `frontend/hooks/useAdminSSE.ts` | Missed orders after restart |
| 8 | Notifications fire-and-forget inside the request | `backend/src/utils/notification.ts` | Lost alerts, no retries, no audit |
| 9 | 22 admin nav items and role logic for roles we're deleting | `frontend/components/admin/AdminShell.tsx` | Unmaintainable |
| 10 | Stale docs/scripts describe a different product | `plan.md`, `10-PHASE_PLAN.md`, `PROJECT_ANALYSIS.md`, `generate_postman.js` | New devs build the wrong thing |

---

## 4. Ethiopia research findings

### 4.1 Payments — direct transfer + receipt verification

There is no gateway in this design. The café receives money into its own wallet/bank account, and Verify.ET proves the transaction happened and that it landed in the right account. This is cheaper than a gateway (no MDR), works with any bank the customer already uses, and settles instantly to the café.

**Verify.ET — confirmed from its docs**

| Item | Detail |
|---|---|
| Base URL | `https://verify.et` |
| Auth | `x-api-key: VERIFY_BANK_ET_...`; `Idempotency-Key` on submits |
| Submit | `POST /api/verify` with `{ bank, reference \| transactionNumber \| receiptNumber, phone?, settlementAccount? }` |
| Banks | `cbe`, `telebirr`, `cbebirr`, `mpesa`, `boa`, `dashen`, `awash`, `siinqee`, `kaafiebirr`, `coopayebirr` (Zemen: unsupported for direct submission) |
| Sync result | `200` → `data[]` with `status: "success"`, `verified: true`, `amount`, `currency`, `senderName`, `receiverName` |
| Async | `202` → `requestId` + `statusUrl`; poll `GET /api/verify/:id` (≤125s) or SSE `/events` |
| Webhook | `verification.completed`; headers `X-Webhook-Event-Id`, `X-Webhook-Timestamp`, `X-Webhook-Signature` = HMAC-SHA256(`timestamp + "." + rawBody`, `whsec_...`); 5 retries; dedupe by event id |
| Settlement matching | `settlementAccount` → `settlementAccountMatch { matched, confidence, ambiguous, reason }`; wallet numbers are canonicalized, bank accounts matched by suffix/mask |
| Image/OCR | Optional add-on; 1 credit per accepted image, 1,000 credits = 500 ETB; **not included** in the Dev API plans |
| Pricing | Starter free, 200 verifications/mo; Dev Plus 500 ETB/mo, 5,000; Dev Pro 3,000 ETB/mo, 30,000 |
| Errors to handle | `402` insufficient credits, `429` rate limited (`Retry-After`), `422` field conflicts, `503` provider unavailable |

**How the money moves**

```
customer picks items
   → server prices items (+ delivery fee if delivery), creates order, AWAITING_PAYMENT, 30-min expiry
   → customer sees: "Pay 480.00 Br to Telebirr 0911 223 344 (Luxury Café Bole)"
                    "Reference: LC-BOLE-0042"
   → customer pays in their own Telebirr/CBE app
   → customer types the transaction number (or uploads the SMS screenshot)
   → server calls Verify.ET with bank + reference + settlementAccount
        ├─ verified, amount matches, receiver matches  → PAID  → notify + kitchen
        ├─ verified, amount/receiver mismatch         → NEEDS_REVIEW → admin queue
        ├─ not found / failed                         → FAILED → retry allowed
        ├─ 202 queued                                 → VERIFYING → webhook/poll finishes it
        └─ provider unavailable / no credits          → NEEDS_REVIEW → manual check
   → admin can always approve or reject manually (audit-logged)
```

**Fraud controls (each one is a concrete rule in the code)**

1. **Server owns the amount.** The submitted reference is checked against the server-computed total, never the client's.
2. **Settlement account matching.** `settlementAccount` = the branch's own wallet/bank. A real receipt paid to someone else is rejected.
3. **One reference, one order.** Unique index on `(branchId, bank, normalizedReference)`. Reusing a receipt for a second order fails.
4. **Amount comparison.** `verifiedAmount >= order.total`; overpayment is allowed and recorded, underpayment goes to review.
5. **Currency check.** Must be `ETB`.
6. **Expiry is not a free pass.** A verified payment arriving for an expired order becomes `NEEDS_REVIEW` ("paid after expiry"), never silently dropped.
7. **Screenshots are evidence, not proof.** Stored for the admin, never trusted on their own.
8. **Idempotency.** `Idempotency-Key = orderId + attempt` on every Verify.ET call; webhook event ids deduped.
9. **Manual approval is logged** with user, time, reason, and the raw verification payload.

**Manual review is a first-class path, not a fallback hack.** It covers: Verify.ET down, out of credits, an unsupported bank, a customer who paid cash at the counter, or an ambiguous masked account match.

**Operational notes**

- Start on the free Starter plan (200/month) for development; move to Dev Plus (500 ETB/month) for production.
- Screenshot OCR costs extra credits — make screenshot upload **optional** and keep manual reference entry primary. Store our own copy of the screenshot for review.
- Register the webhook URL in the Verify.ET dashboard and store the `whsec_` secret in env.
- Keep a kill switch: if verification is unavailable, orders still get created and land in the review queue instead of failing.

### 4.2 Notifications

| Channel | Why | Caveats |
|---|---|---|
| **Dashboard SSE** | Owner/staff have it open at the counter | Needs ticket auth + `Last-Event-ID` replay |
| **Telegram** | Free, instant, inline action buttons; owner already uses it | Needs public HTTPS webhook + one-time `/start` pairing; group needs the bot added |
| **SMS** | Works on any phone, no data | Costs per message, sender ID registration takes days |
| **Web Push** | Works with the tab closed on Android/desktop | iOS requires "Add to Home Screen" |

- **SMS provider**: AfroMessage — verified live endpoint `POST https://api.afromessage.com/api/send` requiring `Authorization: Bearer <token>` (returns `401 Authorization header is missing` without it). Sender ID must be registered with Ethio Telecom; start on day 1. Ethio Telecom enterprise SMS sits behind the same interface.
- **Telegram**: bot messages go to the owner DM **and** the branch group (bot must be a member). Inline buttons carry an HMAC so they can't be forged.
- **Recipients**: owner = all branches; branch admins = their branch; dashboard = whoever is logged in.

**Event matrix (defaults, configurable)**

| Event | Dashboard | Push | Telegram owner | Telegram branch group | SMS |
|---|---|---|---|---|---|
| Order paid | ✅ | ✅ | ✅ + buttons | ✅ + buttons | optional |
| Payment needs review | ✅ + badge | ✅ | ✅ | ✅ | optional |
| Payment failed | ✅ | – | ✅ | – | – |
| Order preparing | ✅ | – | – | ✅ | – |
| Order ready | ✅ | ✅ | ✅ | ✅ | ✅ customer (pickup) |
| Out for delivery | ✅ | – | ✅ | ✅ | ✅ customer |
| Delivered | ✅ | – | – | ✅ | ✅ customer |
| Order cancelled / refunded | ✅ | – | ✅ | ✅ | ✅ customer |
| Daily summary 21:00 | – | – | ✅ | – | – |

**Delivery architecture**: `NotificationEvent` per event with a `deliveries[]` array (one per channel) holding `status`, `attempts`, `nextAttemptAt`, `lastError`, `providerMessageId`. A worker claims due deliveries atomically (lease + `findOneAndUpdate`), sends, records, retries with backoff (5s → 30s → 2m → 10m → 1h, 5 attempts, then `DEAD`). Dedupe key `${event}:${orderId}:${channel}` prevents double sends.

### 4.3 Local context

- **Money**: integer santim internally; `Intl.NumberFormat` + "Br" at render; ETB only.
- **Tax**: prices are VAT-inclusive at 15% (Ethiopian menu convention); VAT is extracted for the receipt, not added at checkout. No service charge.
- **Time**: store UTC, compute day boundaries in `Africa/Addis_Ababa`. Ethiopian calendar display is optional and read-only.
- **Language**: English + Amharic across the customer flow; Amharic names on menu items.
- **Phones**: normalize to `+251[79]\d{8}`; accept `09…`, `07…`, `251…`, `+251…`.
- **Network**: assume 3G, intermittent power. Idempotent order creation, retries, skeletons, cached menu shell, and no dependency on a live socket for correctness.

---

## 5. Target architecture

### 5.1 Stack (unchanged on purpose)

Node 20 + Express 5 + TypeScript + Mongoose + Zod + Jest; Next.js 16 + React 19 + Tailwind v4 + React Query; MongoDB; Cloudinary. One backend, one frontend. No queue, no Redis, no microservices — a two-branch café does tens of orders a day.

### 5.2 Backend module map

```
src/
  app.ts, server.ts
  config/env.ts                 # zod-validated, fails fast
  models/
    Branch.ts                   # name, slug, address, phone, hours, paymentAccounts, telegramGroupId
    User.ts                     # OWNER | ADMIN, branchIds[]
    Category.ts                 # branchId
    Food.ts                     # branchId, categoryId, priceSantim
    Table.ts                    # branchId, number, tokenHash
    Order.ts                    # totals snapshot, paymentStatus, publicToken
    OrderItem.ts                # name/price snapshot
    PaymentAttempt.ts           # every submission + verification evidence
    NotificationEvent.ts        # outbox
    PushSubscription.ts
  services/
    pricing.ts                  # single source of truth
    orderService.ts             # create/transition/cancel, guards
    paymentService.ts           # submit reference, apply verification result, review
    verify/provider.ts          # interface
    verify/verifyEt.ts          # API adapter (submit, poll, webhook parse)
    verify/manual.ts            # admin approve/reject
    notify/{outbox,sse,telegram,sms,push}.ts
    tokens.ts                   # order tokens, table tokens, SSE tickets, action HMAC
  routes/
    publicMenu.ts, publicOrder.ts, publicPayment.ts
    adminAuth.ts, adminOrders.ts, adminPayments.ts, adminMenu.ts,
    adminTables.ts, adminBranches.ts, adminSettings.ts, adminStaff.ts,
    adminNotifications.ts, adminReports.ts
    webhooks/verifyEt.ts, webhooks/telegram.ts
  middlewares/{auth,validate,rateLimit,rawBody,errorHandler}.ts
```

### 5.3 Data model

**`Branch`**: `name`, `nameAm`, `slug` (unique), `address`, `phone`, `openingHours[]`, `isActive`, `isAcceptingOrders`, `logoUrl?`, `coverUrl?`, `paymentAccounts[]` (`{ bank, accountName, accountNumber, isDefault }`), `telegramGroupId?`, `orderNumberPrefix` (e.g. `BOLE`), `deliveryEnabled`, `deliveryZones[]` (`{ name, feeSantim, minOrderSantim }`), `defaultDeliveryFeeSantim`, `minDeliveryOrderSantim`.

**`User`**: `name`, `phone` (unique), `passwordHash`, `role`, `branchIds[]`, `isActive`, `telegramChatId?`, `lastLoginAt`.

**`Category`**: `branchId`, `name`, `nameAm`, `sortOrder`, `isActive`, `availableFrom/To?`.

**`Food`**: `branchId`, `categoryId`, `title`, `titleAm`, `description`, `descriptionAm`, `priceSantim`, `imageUrl`, `isAvailable`, `isSoldOut`, `prepMinutes`, `sortOrder`, `tags[]`.

**`Table`**: `branchId`, `number`, `label`, `tokenHash`, `isActive`, `lastTokenRotatedAt`. Unique `(branchId, number)`.

**`Order`**:
```
orderNumber        "BOLE-0042" (per branch, per day counter)
publicToken        32-byte base64url, unique index  ← the only public handle
branchId, tableId?, orderType: DINE_IN | PICKUP | DELIVERY
customerName, customerPhone (E.164), notes
delivery?          { zoneName?, feeSantim, address: { subcity, woreda, landmark, line1 }, notes, phone }
items[]            { foodId, title, unitPriceSantim, qty, lineTotalSantim, note }
subtotalSantim, discountSantim, deliveryFeeSantim, vatRate, vatSantim, totalSantim
status             AWAITING_PAYMENT | PAID | PREPARING | READY | OUT_FOR_DELIVERY | COMPLETED | CANCELLED | EXPIRED
paymentStatus      UNPAID | SUBMITTED | VERIFYING | NEEDS_REVIEW | PAID | FAILED | REFUNDED
paymentMethod?     TELEBIRR | CBE | CBEBIRR | MPESA | BOA | DASHEN | AWASH | SIINQEE | CASH | OTHER
paidAmountSantim?, paidAt?, refundedSantim?, refundNote?
timeline[]         { at, from, to, byUserId?, note? }
clientRequestId    unique per browser attempt
expiresAt, readyAt?, completedAt?, cancelReason?
```

**`PaymentAttempt`** (evidence, 1:many per order): `orderId`, `branchId`, `bank`, `reference` (normalized), `referenceRaw`, `phone?`, `screenshotUrl?`, `submittedBy` (`CUSTOMER` | `ADMIN`), `verifyRequestId?`, `verifyStatus` (`PENDING` | `VERIFIED` | `NOT_FOUND` | `MISMATCH` | `ERROR`), `verifiedAmountSantim?`, `currency?`, `senderName?`, `receiverName?`, `settlementMatch { matched, confidence, ambiguous, reason }`, `rawSubmit`, `rawResult`, `reviewedBy?`, `reviewedAt?`, `reviewNote?`, `createdAt`.

Unique index: `(branchId, bank, reference)` where reference is set — one receipt can pay exactly one order.

**`NotificationEvent`**: `type`, `branchId`, `orderId?`, `dedupeKey` (unique), `payload`, `deliveries[]`, `createdAt`.

**Money**: integer santim everywhere. Convert to decimal only at display and in the Verify.ET amount comparison.

### 5.4 State machines

```
Order.status:
  AWAITING_PAYMENT ──paid──▶ PAID ──▶ PREPARING ──▶ READY ──▶ COMPLETED
        │                       │           │          │
        ├──expired──▶ EXPIRED    └───────────┴──────────┴──▶ CANCELLED
        └──(never paid) stays AWAITING_PAYMENT until expiry

  DELIVERY only:  READY ──▶ OUT_FOR_DELIVERY ──▶ COMPLETED

Order.paymentStatus:
  UNPAID ──submit──▶ SUBMITTED ──▶ VERIFYING ──┬──▶ PAID
                                                ├──▶ NEEDS_REVIEW ──approve──▶ PAID
                                                │                 └─reject──▶ FAILED
                                                └──▶ FAILED ──retry──▶ SUBMITTED
  PAID ──refund──▶ REFUNDED
```

Invariants enforced in `orderService` / `paymentService`:

- `status` may only advance to `PAID` when `paymentStatus === 'PAID'` (single `markPaid()` path).
- Kitchen board queries filter `paymentStatus: 'PAID'`.
- Every transition is an atomic `findOneAndUpdate({_id, status|paymentStatus: expected})`.
- Every transition appends a timeline entry and enqueues its notification event.
- `EXPIRED` orders can be revived by an admin only after a verified payment, with a note.

### 5.5 Pricing engine (`services/pricing.ts`)

1. Load foods for the order's branch; reject missing, inactive, sold-out, or cross-branch items.
2. `lineTotal = priceSantim * qty`.
3. Add the delivery fee when `orderType === 'DELIVERY'`: zone fee from the branch config, else `defaultDeliveryFeeSantim`; reject if below `minDeliveryOrderSantim`.
4. Prices are VAT-inclusive: `net = round(total / 1.15)`, `vat = total - net`. Treat the delivery fee as part of the taxable supply (configurable; confirm with the accountant).
5. No service charge (setting exists but defaults to 0).
6. Optional single discount (owner-applied, server-side only).
7. Enforce `minOrderAmount`.
8. Return the immutable snapshot stored on the order.

The client sees the breakdown for display; the order is always built from the server's own numbers.

### 5.6 Security model

| Surface | Control |
|---|---|
| Customer order URL | `publicToken` (32 random bytes), not ObjectId; `Cache-Control: no-store` |
| Table identity | QR encodes `/b/[slug]?t=<tableToken>`; server hashes and resolves branch + table; no `branchId` in URLs |
| Order creation | `clientRequestId` unique index; rate limit 5/min/IP; phone normalized |
| Payment submit | rate limit 5/min/order; one in-flight attempt; reference normalized + unique per branch/bank |
| Screenshot upload | MIME + 8 MB limit; Cloudinary; admin-only read; never trusted as proof |
| Delivery address | PII: returned only on the token-scoped order and to branch staff; redacted in logs |
| Verify.ET webhook | `express.raw()` on that route only; HMAC over `timestamp.body`; event-id dedupe; 204 fast, process async |
| Telegram webhook | `X-Telegram-Bot-Api-Secret-Token` + chat-id allowlist |
| Telegram buttons | `callback_data = orderId:action:hmac` verified server-side |
| Admin auth | JWT 12h, login rate-limited, bcrypt cost 12, no tokens in URLs |
| SSE | `POST /api/admin/sse-ticket` → 60s single-use ticket |
| Headers/CORS | helmet, strict origin allowlist from env |
| Logs | never log API keys, full phone numbers, or raw webhook bodies at info level |

### 5.7 Notification flow

```
payment verified ──▶ orderService.markPaid()
                        ├─ atomic update (AWAITING_PAYMENT → PAID, paymentStatus → PAID)
                        ├─ timeline entry
                        └─ outbox.enqueue('ORDER_PAID', order)
                                ├─ SSE   → dashboard toast + chime + board refresh
                                ├─ push  → service worker notification
                                ├─ Telegram → owner DM + branch group, [Preparing] [Ready] [Out for delivery] [View]
                                └─ SMS   → optional, owner and/or customer
```

Worker runs every 5s in-process. The DB lease makes it safe if a second instance is ever added; SSE fan-out would then move to a change stream or 2s polling (noted, not built).

---

## 6. Keep / remove / rewrite

### 6.1 Backend — delete

**Models**: `Organization`, `StaffBranch`, `CashShift`, `CashHandover`, `InventoryItem`, `Recipe`, `Purchase`, `Expense`, `ServiceRequest`, `ActivityLog`, `AnalyticsEvent`, `QRCode`, `Restaurant` (legacy), `Feedback`, `Promotion`.

**Controllers**: `organizationController`, `cashierController`, `settlementController`, `inventoryController`, `purchaseController`, `expenseController`, `activityLogController`, `analyticsController`, `serviceRequestController`, `qrCodeController` (fold into tables), `promotionController`. Rewrite: `staffController`, `reportsController`, `dashboardController`, `sseController`, `orderController`, `branchController`, `notificationController`.

**Routes**: `adminOrganizationRoutes`, `adminCashierRoutes`, `adminSettlementRoutes`, `adminInventoryRoutes`, `adminPurchaseRoutes`, `adminExpenseRoutes`, `adminActivityRoutes`, `adminAnalyticsRoutes`, `adminServiceRequestRoutes`, `adminQrCodeRoutes`, `adminPromotionRoutes`, `publicWaiterRoutes`, `publicAnalyticsRoutes`, `adminEventRoutes`. Rewrite: `adminBranchRoutes`, `adminStaffRoutes`, `adminReportRoutes`, `adminOrderRoutes`, `publicOrderRoutes`, `publicMenuRoutes`.

**Utils/schemas/scripts**: `activityLogger`, `branchSettings` (replace with `Branch` fields), `menuEnrichment` (simplify), deleted-domain validation schemas, `seedDemo.ts` (rewrite), debug scripts.

### 6.2 Backend — keep and refactor

`authController`, `authMiddleware`, `categoryController`, `foodController`, `menuController`, `tableController` (tokens), `restaurantController` → branch/settings, `uploadMiddleware`, `errorHandler`, `validate`, `errors`, `cloudinary`, `validObjectId`, `transaction`, `csv`, `errorReporter`.

### 6.3 Frontend — delete

**Pages**: `admin/cashier`, `admin/cashier-performance`, `admin/settlement`, `admin/waiter-performance`, `admin/performance`, `admin/inventory`, `admin/expenses`, `admin/purchases`, `admin/activity`, `admin/analytics`, `admin/order-history` (merge into orders), `admin/qr` (merge into tables), `admin/promotions`.

**Components**: `CashierWorkspace`, `WalkInPOS`, `CashShiftModal`, `CashierReceipt`, `CashFlowView`, `HandoverTimeline`, `ZReport`, `WaiterDebtCard`, `WaiterOrderPanel`, `WaitersPingButton`, `ServiceRequestsPanel`, `StaffPerformanceTable`, `BranchComparisonCard`, `ConsolidatedStats`, `ExpenseCategoryChart`, `ExpenseSummary`, `LowStockAlerts`, `TableStatusLegend`, `OrderBuilderModal`, `QuickNoteChips`, `SmartUpsellModal`, `CallWaiterButton`, `reports/*` except sales.

**Contexts/types/hooks**: `types/inventory|expense|purchase|report`, branch-related legacy fields, `useAdminSSE` (rewrite).

### 6.4 Frontend — keep and refactor

`app/page.tsx` → branch router, `app/food/[foodId]`, `app/checkout` (rewrite), `app/order/[token]` (rewrite), `admin/{login,page,orders,payments,categories,foods,tables,branches,settings,staff,notifications,reports}`, `AdminShell` (rewrite), `BranchSwitcher` (keep, simplify), `CustomerMenu`, `FoodCard`, `CategoryPills`, `CartBar`, `CartToast`, `Header`, `ActiveOrderBanner`, `BrandTheme`, `LanguageContext`, `CartContext` (token-based), `lib/api/*`, `lib/menuCache` (invalidate), `lib/format`, `MenuPrintSheet`, `PrintButton`, `ExportButton`.

### 6.5 Add (new)

Backend: `Branch` rewrite, `PaymentAttempt`, `NotificationEvent`, `PushSubscription`, `services/pricing`, `services/orderService`, `services/paymentService`, `services/verify/{provider,verifyEt,manual}`, `services/notify/*`, `services/tokens`, `webhooks/{verifyEt,telegram}`, `middlewares/{rawBody,rateLimit}`, `config/env`, `jobs/{verificationPoller,orderExpiry}`.

Frontend: `/b/[slug]` menu, `/b/[slug]/checkout` with delivery fields, `/order/[token]` with payment instructions + verification form, `/admin/payments` review queue, `/admin/branches` (incl. delivery zones + accounts), `/admin/settings` (accounts, Telegram pairing, SMS), PWA manifest + service worker.

### 6.6 Docs/scripts

Delete or rewrite: `plan.md`, `10-PHASE_PLAN.md`, `PROJECT_ANALYSIS.md`, `CLIENT_DEMO_PLAN.md`, `demo.md`, `frontend.md`, `frontend-playbook.md`, `generate_postman.js`, `Digital_Menu_Postman_Collection.json`, `install.cmd`, stale `docs/*`. Replace with `README.md`, `docs/architecture.md`, `docs/payments.md`, `docs/notifications.md`, `docs/runbook.md`, `docs/ethiopia.md`.

---

## 7. Target file tree

```
backend/src/
  config/env.ts
  models/{Branch,User,Category,Food,Table,Order,OrderItem,PaymentAttempt,NotificationEvent,PushSubscription}.ts
  services/{pricing,orderService,paymentService,tokens}.ts
  services/verify/{provider,verifyEt,manual}.ts
  services/notify/{outbox,sse,telegram,sms,push}.ts
  jobs/{verificationPoller,orderExpiry}.ts
  controllers/{auth,menu,order,payment,table,branch,settings,staff,notification,report}.ts
  routes/{publicMenu,publicOrder,publicPayment,adminAuth,adminOrders,adminPayments,adminMenu,adminTables,adminBranches,adminSettings,adminStaff,adminNotifications,adminReports,webhooks}.ts
  middlewares/{auth,validate,rateLimit,rawBody,errorHandler}.ts
  scripts/seed.ts
frontend/
  app/page.tsx                      # → /b/<default slug>
  app/b/[slug]/{page,checkout}/…
  app/order/[token]/page.tsx
  app/food/[foodId]/page.tsx
  app/admin/{login,page,orders,orders/[id],payments,categories,foods,tables,branches,settings,staff,notifications,reports}/…
  components/customer/{Menu,FoodCard,CategoryPills,CartBar,ActiveOrderBanner,Header,PaymentInstructions,VerificationForm,DeliveryFields}.tsx
  components/admin/{Shell,OrderBoard,OrderCard,OrderDetail,ReviewQueue,MenuEditor,TableManager,BranchForm,NotificationLog,SettingsForm}.tsx
  components/ui/*
  contexts/{Cart,Language}.tsx
  lib/{api,format,tokens}.ts
  public/{sw.js,manifest.webmanifest,icons/*}
```

---

## 8. Phased implementation plan

Estimates assume one experienced developer. Each phase ends green (`tsc`, lint, tests) and demoable.

### Phase 0 — Accounts & decisions (0.5–1 day + waiting)

**Done in the repo**
- Branch `rebuild` created from `main`; `main` stays untouched until cutover.
- `backend/src/config/env.ts` extended with every variable below (Zod-validated, fail-fast in production, safe dev defaults).
- `backend/.env.example` rewritten for the target product.
- VAPID key pair generated into the local, gitignored `backend/.env`.
- Manual-account checklist lives in `docs/rebuild/phase-0.md`.

**Manual accounts (none block Phase 1; needed for Phases 4–5)**
1. Create the Verify.ET account on the free **Starter** plan; generate an API key (`verification:write`, `verification:read`); register the webhook `https://<api-domain>/api/webhooks/verify-et` and save `whsec_...`.
2. Register an SMS sender ID (AfroMessage / Ethio Telecom) — long lead time, start now.
3. Create the Telegram bot with `@BotFather`, note the token; create one group per branch and add the bot (group IDs are entered in Branch settings at launch).
4. Branch receiving accounts, delivery zones/fees and delivery hours are entered in the admin at launch (Phase 10).
5. Fill real values into the server `.env` as each account is ready.

```env
PORT=5001
MONGODB_URI=
JWT_SECRET=
CORS_ORIGINS=
PUBLIC_BASE_URL=https://menu.example.com
ADMIN_BASE_URL=https://admin.example.com
CLOUDINARY_CLOUD_NAME= / API_KEY= / API_SECRET=
VERIFY_ET_BASE_URL=https://verify.et
VERIFY_ET_API_KEY=
VERIFY_ET_WEBHOOK_SECRET=
VERIFY_ET_IMAGE_PROCESSING=false
TELEGRAM_BOT_TOKEN=
TELEGRAM_WEBHOOK_SECRET=
TELEGRAM_OWNER_CHAT_ID=
SMS_PROVIDER=afromessage
AFROMESSAGE_API_KEY=
AFROMESSAGE_SENDER_ID=
VAPID_PUBLIC_KEY= / VAPID_PRIVATE_KEY= / VAPID_SUBJECT=mailto:owner@example.com
ORDER_EXPIRY_MINUTES=30
```

**Acceptance**: builds pass; env schema loads; the Verify.ET webhook test ping returns 2xx once the account exists.

### Phase 1 — Cut to the skeleton (1–2 days)

1. Delete everything in §6.1/§6.3.
2. Rewrite `app.ts` with only the target routers.
3. Rewrite `AdminShell`: Dashboard, Orders, Payments, Menu, Tables, Branches, Notifications, Reports, Settings, Staff.
4. Rewrite `seed.ts`: 2 branches, owner + 2 branch admins, 4 categories + 12 foods per branch, 6 tables per branch, test payment accounts and delivery zones.
5. Delete stale docs/scripts; write the new `README.md` skeleton.
6. Boot both servers; verify every kept screen renders.

**Acceptance**: zero references to deleted models (`rg "Organization|CashShift|Inventory|Expense|Recipe"`), login works, menu renders for both branches.

### Phase 2 — Branches, menu, tables (3–4 days)

1. `Branch` CRUD (OWNER): profile, hours, slug, accepting-orders toggle, payment accounts (with `isDefault`), delivery zones + fees + minimums, Telegram group ID.
2. Per-branch `Category`/`Food` CRUD with Cloudinary upload, Amharic fields, availability, sold-out, drag order; "copy menu from branch" action.
3. `Table` CRUD + token generation/rotation; QR PNG endpoint encoding `${PUBLIC_BASE_URL}/b/<slug>?t=<token>`; printable sheet per branch.
4. `services/pricing.ts` + unit tests (VAT-inclusive extraction, rounding, min order, cross-branch rejection).
5. Public menu API: one payload per branch (settings + categories + foods), ETag, invalidated on write; frontend cache versioned by `updatedAt`.
6. `BranchContext` (rewritten): current branch for admin, resolved from route/selector, persisted.

**Acceptance**: pricing tests green; price edit in branch A doesn't affect branch B; QR resolves the right branch and table; cache invalidates.

### Phase 3 — Pay-first ordering (3–4 days)

1. `POST /api/public/orders`: `{ branchSlug, tableToken?, orderType, customerName, phone, delivery?, items[], note, clientRequestId }`. Server resolves branch + table, validates items, applies the zone fee, prices, creates `AWAITING_PAYMENT` / `UNPAID`, sets `expiresAt`.
2. Idempotency: unique `clientRequestId`; retries return the same order.
3. `GET /api/public/orders/:token` — sanitized status payload.
4. Checkout rewrite: name, phone mask, dine-in/pickup/delivery, address + zone + fee when delivering, item notes, server-quoted total, "Continue to payment".
5. `/order/[token]` page shell with status polling and clear states.
6. `jobs/orderExpiry.ts`: expire unpaid orders after 30 min; notify admin on expiry (optional).
7. Dev-only "mark paid" admin action so the kitchen flow is testable before Phase 4.
8. Order board (New/Preparing/Ready/Done); staff only ever see paid orders.

**Acceptance**: double-click Pay creates one order; a cross-branch item is rejected; expired orders cannot be paid; kitchen never sees an unpaid order.

### Phase 4 — Payment instructions, submission, verification (5–6 days)

1. `PaymentInstructions` component: branch accounts, exact amount, copy buttons, order reference, step-by-step Telebirr/CBE instructions, "I've paid" CTA.
2. `VerificationForm`: bank select, transaction reference (with format hints per bank), optional screenshot upload (Verify.ET image processing + our own Cloudinary copy), submit → `POST /api/public/orders/:token/payment`.
3. `paymentService.submitReference()`: normalize reference, reject duplicates, create `PaymentAttempt`, set `SUBMITTED`, call Verify.ET with `Idempotency-Key = orderId:attempt` and `settlementAccount` from the branch's default account.
4. `verifyEt.ts`: handle `200` (verified/not found), `202` (store `requestId` → `VERIFYING`), `402`/`429`/`503` (→ `NEEDS_REVIEW` with a reason). Compare amount, currency, settlement match. For screenshots, send multipart `image` with the same idempotency key; if the image add-on is disabled, fall back to the typed reference.
5. `POST /api/webhooks/verify-et`: raw body, HMAC over `timestamp.body`, event-id dedupe, respond 204, process async (update attempt → order).
6. `jobs/verificationPoller.ts`: poll `GET /api/verify/:requestId` for `VERIFYING` attempts (2s, ≤125s).
7. `POST /api/admin/orders/:id/payment/approve|reject` (OWNER/ADMIN): one-click reject (optional note); audit fields set; approve → `PAID`.
8. `/admin/payments`: review queue with attempt evidence, screenshot, Verify.ET payload, amount comparison, one-click approve/reject; badge count in the sidebar.
9. Refund record: admin marks `REFUNDED` with amount, method, reference, note (money is returned manually).
10. Tests: duplicate reference, amount mismatch, receiver mismatch, expired-order payment, webhook replay, provider outage.

**Acceptance**: a real Telebirr sandbox/real receipt paid to the branch account marks the order paid automatically; a receipt paid to another account is rejected; a reused reference is blocked; with Verify.ET disabled, orders land in the review queue and can be approved manually.

### Phase 5 — Notifications (3–4 days)

1. `NotificationEvent` + outbox worker with lease, backoff, dead-letter; unit tests.
2. SSE rewrite: ticket auth, heartbeat, `Last-Event-ID` replay, branch filtering; frontend reconnect + refetch.
3. Telegram: owner DM + branch group; inline `[👨‍🍳 Preparing] [✅ Ready] [🛵 Out for delivery] [🧾 View]`; HMAC callback data; webhook validation; `/start <code>` pairing in Settings.
4. SMS: `SmsProvider` + AfroMessage adapter (Bearer, `to`, `from` sender ID, 160-char templates, DLR → delivery status); en/am templates.
5. Web Push: subscriptions per device, `web-push` send, service worker + manifest, iOS PWA hint.
6. `/admin/notifications`: channel status, test buttons, recent deliveries, retry, error detail.
7. Wire all events from §4.2.

**Acceptance**: dashboard closed → paid order produces a Telegram message within 5s, a push, and (if enabled) an SMS; pressing "Preparing" in Telegram moves the order and the dashboard updates; a 30s network drop loses nothing.

### Phase 6 — Admin completeness (2–3 days)

1. Dashboard: today's paid orders, revenue, average order, top items, review-queue badge, live feed, connection banner, accepting-orders toggle per branch.
2. Orders: filters (date, status, payment status, type), search by number/phone, detail with timeline + payment evidence + delivery address, cancel, refund, record cash payment, Ready → Out for delivery → Delivered for delivery orders.
3. Menu editor, table manager, branch manager (incl. delivery zones/fees), staff manager, reports (daily sales, order-type mix, delivery fees, payment-method mix) + CSV.
4. Remove dead links; 404 for old admin URLs.

**Acceptance**: an owner runs a full day for both branches without touching the DB.

### Phase 7 — Hardening (2 days)

1. Rate limits: order create, payment submit, tracking lookup, login, screenshot upload, webhook (loose).
2. Tokens: entropy checks, table token hashing + rotation, SSE tickets, Telegram HMAC.
3. Zod on every route; phone normalization; note length caps; image MIME/size.
4. Indexes: `publicToken` unique, `(branchId, orderNumber)` unique, `(branchId, bank, reference)` unique, `dedupeKey` unique, `createdAt`.
5. Errors: no stack traces to clients; provider errors mapped to friendly messages.
6. Security pass: helmet, CORS allowlist, dependency audit, secret hygiene.
7. Tests: pricing, transitions, webhook signature/replay, idempotency, duplicate reference, outbox retry, token resolution.

**Acceptance**: suite green; enumerating orders is impossible; price tampering rejected; forged webhook rejected; duplicate receipt blocked.

### Phase 8 — Ethiopian polish (2 days)

1. Full Amharic customer flow + admin labels; no hardcoded English in customer components.
2. ETB formatting, tabular numerals, `Intl` locales.
3. `Africa/Addis_Ababa` day boundaries for reports; UTC storage.
4. Printable receipt with VAT breakdown and branch TIN (optional).
5. Low-bandwidth: Cloudinary transforms, skeletons, `next/image`, compression.
6. PWA install + offline menu shell + offline banner.
7. SMS/Telegram copy pass (short, clear, Amharic option).

**Acceptance**: an Amharic-only customer can order; throttled 3G menu loads under ~3s; 80mm receipt prints correctly.

### Phase 9 — UI/UX overhaul (menu + admin) (~26 days)

Full specification: [`docs/rebuild/phase-9-ui.md`](docs/rebuild/phase-9-ui.md). Summary:

1. **9A Foundations** — warm editorial Ethiopian-luxury tokens (parchment/espresso/brass + burgundy accent), Fraunces display + Plus Jakarta Sans + Noto Sans/Serif Ethiopic, global font stacks and `<html lang>` sync, full branch-color token derivation, shared primitives (`StatusBadge`, `Sheet`, skeletons), unified semantic status tones, trilingual `t()` coverage test.
2. **9F-1 Menu-depth backend (parallel)** — food option groups/modifiers with server-owned price deltas, allergens, prep minutes, pairings; order-item option snapshots; pricing validation + tests; `NEEDS_PROOF`/request-proof, dashboard comparison, reports compare, duplicate-food endpoint, tracking timestamps, Telegram order deep link.
3. **9B Customer menu** — compact sticky header, branch switcher, single-row scroll-spy category rail, dense cards + featured row, quick-add, trilingual search, closed-state handling, item sheet + `/food/[id]` fallback, persistent favorites, cart sheet, minimal footer, localized empty/error/offline states.
4. **9C Cart, checkout, tracking** — two-column/sticky checkout, flow stepper, inline validation, only configured payment providers, clearer payment/tracking story with timestamps and next steps, order again, adaptive polling.
5. **9D Admin command center** — SSE-driven invalidation (no 30s polling), urgency queue + order age/stall timers, dashboard comparisons, prominent branch open/closed switch, notification bell, deep links from feed/payments/Telegram, order detail drawer, side-by-side payment review with approve / request-proof / reject, one-click cash entry, skeleton states.
6. **9E Admin polish** — inline sold-out toggle, duplicate/reorder/preview/crop, tri-lingual completeness indicators, options/allergens/pairings editor, sound + print preview settings, report presets/compare, Ctrl+K command palette, full admin trilingual pass.
7. **9G QA** — accessibility (AA contrast, keyboard, 44px, reduced motion), performance, full test suite, pay-first/pricing/SSE/webhook/PWA regression matrix across mobile/desktop and en/am/om.

**Locked**: no kitchen display mode; favorites persist in localStorage; trilingual customer + admin; pay-first and server-pricing invariants unchanged.

**Acceptance**: every audit issue fixed; full guest order works on mobile in en/am/om; admin is a live SSE command center with deep-linked order handling; all tests, lint, typecheck and builds green.

### Phase 10 — Launch (2 days)

1. Staging deploy (API + web + Mongo Atlas), HTTPS, envs, webhook URLs registered with Verify.ET and Telegram.
2. E2E: 10 orders across banks, 2 failures, 2 manual approvals, 1 duplicate reference, 1 expired-order payment, 1 refund, 1 webhook replay.
3. Load smoke: 50 concurrent order creates; rate limits and indexes behave.
4. Backup/restore drill; log rotation; `/health` uptime check.
5. Runbook: rotate keys, re-run verification, approve manually, restore DB, what to do when Verify.ET is down.
6. Go-live: live API key, real branch accounts, printed QRs, Telegram pairing, push on the counter device, one real 1 Br order.
7. Watch the review queue, delivery log, and poller for 48h.

**Acceptance**: a real customer pays to the café account and the owner's phone buzzes before the customer sits down.

**Total: ~52–59 working days** for one developer (Phases 0–8 ~26–33 days + Phase 9 ~26 days), plus sender-ID and provider onboarding lead time.

---

## 9. Testing strategy

- **Unit**: pricing (VAT extraction, rounding, min order, cross-branch), transition guards, reference normalization, duplicate detection, amount comparison, phone normalization, SMS encoding, backoff.
- **Integration** (Jest + supertest + `mongodb-memory-server`): order idempotency, payment submit, duplicate reference, amount/receiver mismatch, expired-order payment, webhook signature/replay, poller, outbox claim under concurrency.
- **Contract**: fake `VerificationProvider` + recorded Verify.ET fixtures; no network in CI.
- **E2E** (Playwright, optional): menu → checkout → instructions → submit reference (stubbed verify) → paid → admin board.
- **Manual**: iOS push after PWA install, Telegram buttons + group, SMS DLR, Amharic rendering, 80mm print, offline banner, review queue, refund.

---

## 10. Deployment & ops

- **Topology**: one Node API, one Next.js app, Mongo Atlas, Cloudinary, reverse proxy with HTTPS (required for webhooks, Telegram, push).
- **Process**: pm2/systemd for the API, `next start` for the web app, `/health` checks DB.
- **Config**: Zod-validated env at boot, fail fast.
- **Backups**: Atlas snapshots + weekly `mongodump` offsite.
- **Observability**: structured logs, request ids, Verify.ET latency + credit balance, outbox backlog, review-queue depth, uptime ping.
- **Failure modes**: Verify.ET down/out of credits → review queue, not lost orders; Telegram down → SMS/push still deliver; SMS down → retry + `DEAD` visible; Mongo down → 503 with a clear message.
- **Costs**: VPS ~$10–20/mo, Atlas shared tier, Cloudinary free tier, Telegram free, Verify.ET 500 ETB/mo (Dev Plus) once past 200/month + image credits for screenshots (1,000 = 500 ETB), SMS per message, no payment MDR.

---

## 11. Decisions

### Locked

1. **Branches** — 2 to start, admin can add more; per-branch menu, tables, accounts, delivery zones, Telegram group.
2. **Service** — table QR opens the menu (ordering optional); public link allows pickup **and delivery** orders.
3. **Payment** — direct transfer + Verify.ET automatic verification, manual admin review as the guaranteed fallback.
4. **Proof** — transaction reference required, SMS screenshot optional (Verify.ET image processing enabled).
5. **Approvals** — owner and branch admins can approve or reject a payment; every decision is audited.
6. **Pay-first** — strictly pay-first; unpaid orders never appear on the order board.
7. **Alerts** — owner DM + one Telegram group per branch + dashboard for logged-in staff.
8. **Tax** — VAT-inclusive 15%, no service charge.
9. **Verify.ET plan** — free Starter (200 verifications/month) until volume exceeds it, then Dev Plus.
10. **Delivery staff** — branch staff; no rider assignment in the app.

### Entered at launch (Phase 10)

Phases 2–4 are built and tested against test values in seed data; nothing below blocks development. These are data-entry tasks on launch day.

1. **Branch receiving accounts** — exact Telebirr numbers, CBE accounts, M-Pesa, and account names for each branch (entered in Branch settings; used for `settlementAccount` matching).
2. **Delivery zones and fees** — zone names, fees, and minimum order per branch (e.g. Bole 50 Br, min 300 Br; Kazanchis 80 Br, min 400 Br).
3. **Delivery hours** — same as opening hours or narrower, configured per branch.
4. **Screenshot image credits** — top up only if screenshot volume warrants it (1,000 credits = 500 ETB).

---

## 12. What "done" looks like

- A customer scans the table QR, browses, orders to the table (or orders pickup/delivery from the public link), pays to the branch's Telebirr account from their phone, types the transaction number, and sees "Payment confirmed — we're preparing your order" without talking to anyone.
- A delivery order carries its zone fee, address and landmark, and moves Ready → Out for delivery → Delivered with the customer notified at each step.
- The owner's dashboard, Telegram (DM + branch group) and phone show the paid order within seconds. No screenshots to check.
- A receipt paid to the wrong account, a reused reference, or an underpayment never becomes a paid order — it lands in the review queue with the evidence attached.
- If Verify.ET is down or out of credits, orders still flow and the admin approves them manually in one tap.
- The kitchen board only ever shows paid orders.
- The codebase has no cashier, inventory, expense, waiter, or analytics modules — because the product doesn't have those features.
