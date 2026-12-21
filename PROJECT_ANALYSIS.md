# Digital Menu System — Full Code-Level Analysis

This document is a complete, code-level analysis of the project. It was produced by reading **every source file** (excluding `node_modules`, generated lock files, and `.md` documentation). It covers architecture, data model, API surface, business logic, the frontend, real-time behavior, infrastructure, and known issues.

---

## 1. Overview

`digital-menu-system` is a **multi-branch QSR/restaurant management platform** with two halves:

1. **A public/customer-facing digital menu** that customers open on their phones (typically via a QR code placed on a table). They can browse the menu, add items to a cart, place an order (direct or draft), call a waiter, request the bill, and receive a digital receipt/PDF.
2. **A full admin & staff dashboard** used by owners, managers, cashiers, and waiters to run the restaurant: menu/CM, table management, order lifecycle, cashier POS + cash register (shifts), inventory, purchases, expenses, settlements (cash remittance), real-time service requests, analytics, reports, promotions, staff, and multi-branch settings.

The stack:

| Layer | Technology |
|---|---|
| Backend | Node.js + **Express 5** + **TypeScript** + **Mongoose 9 (MongoDB)** + **Zod (validation)** + **JWT** + **Cloudinary** + **qrcode** + **multer** |
| Frontend | **Next.js 16 (App Router)** + **React 19** + **@tanstack/react-query** + **Tailwind CSS v4** + **framer-motion** + **lucide-react** + **jsPDF/html-to-image** |
| Real-time | **Server-Sent Events (SSE)** — admin dashboards push updates from backend |
| Package mgmt | pnpm (workspaces) + npm (lock files both present) |
| Test | Jest + ts-jest + supertest (backend) |

Repository layout:

```
backend/                     # Express API (TypeScript)
frontend/                    # Next.js app (App Router)
docs/                        # (md documentation)
Digital_Menu_Postman_Collection.json
generate_postman.js          # Script that regenerates the Postman collection
install.cmd                  # Windows installer script (community "agy" tool)
fix_orderController.js       # ad-hoc patch script for order controller
```

---

## 2. Architecture

### 2.1 Backend / Frontend split

- Backend is a self-contained REST API on port **5000** (`PORT || 5000`). All logic (orders, cash, inventory) lives server-side in **Mongoose controllers**.
- Frontend is a Next.js app (dev on port **4000**) that consumes the API. It is split into two experience areas:
  - **Customer scope** (`app/page.tsx`, `checkout`, `food/[foodId]`, `order/[orderId]`) — public, no auth.
  - **Admin scope** (`app/admin/**`) — JWT-protected staff dashboard.

### 2.2 Layered backend design

```
HTTP request
   │
   ▼
Express app (app.ts)  ── global middleware (cors, json, urlencoded)
   │
   ▼
Route modules (routes/*)  ── middleware chain + validation
   │   • protect        (JWT auth)
   │   • authorize(...) (role gate)
   │   • scopeToOrgAndBranch (org/branch tenancy)
   │   • validate(schema) (Zod, body/query/params)
   │
   ▼
Controllers (controllers/*)  ── business logic
   │   • runInTransaction / transactional (MongoDB sessions)
   │   • broadcastToAdmin(...) (SSE)
   │
   ▼
Mongoose models (models/*)   ── MongoDB collections
```

### 2.3 Tenancy model (multi-branch)

The data model is **strongly tenanted** by `organizationId` → `branchId`:

- **Organization** — top-level business group (e.g. "Bella Italia Group").
- **Branch** — a physical restaurant location (Bole, etc.). Most domain entities (`Category`, `Food`, `Order`, `Table`, `InventoryItem`, `Purchase`, `Expense`, `Promotion`, `QRCode`, `CashShift`, `ServiceRequest`) carry `branchId` (and usually `organizationId`).
- **User / Staff** — a staff account belonging to an `organizationId` with an optional primary `branchId`, plus secondary branch assignments through the `StaffBranch` join model.

The `scopeToOrgAndBranch` middleware (`middlewares/authMiddleware.ts:73`) is the enforcement point:

- Sets `req.organizationId` from the authenticated user.
- Defaults non-Owners to their primary branch.
- If an `x-branch-id` header / `branchId` body/query field is supplied, it verifies the caller can access that branch — Owners may access any branch in their org, others must match their primary branch or an active `StaffBranch` assignment. Otherwise it returns 403.

### 2.4 Roles

Defined in `models/User.ts`:

- **OWNER** — full access across the organization; can create branches.
- **MANAGER** — manage menu, staff (below them), inventory, purchases, expenses, reports.
- **CASHIER** — POS, cash registers/shifts, settlement, walk-in orders.
- **WAITER** — table orders, order lifecycle, requesting bills/voids.

---

## 3. Backend — Data Layer (Mongoose Models)

All models live in `backend/src/models/`. Summary of shape and purpose:

### Identity & Tenancy
- **Organization** (`Organization.ts`) — `name`, optional `ownerId`, contact info, `isActive`, **`currency` (default `"ETB"` — Ethiopian Birr)**.
- **Branch** (`Branch.ts`) — the core tenancy entity. `organizationId`, `name`, `nameAm`, contact, **`taxRate` (percent)**, `operatingHours`, `isOpen`, `bannerUrl`, `settings{logoUrl, primaryColor, secondaryColor, bannerUrl}`, typed `openingHours[]`, `socialLinks[]`, `isActive`. This now carries branding that used to live on a legacy `Restaurant` model.
- **Restaurant** (`Restaurant.ts`) — **legacy singleton** model that still exists. A migration (`scripts/migrateRestaurantToBranch.ts`) copies its branding/settings onto `Branch` documents. Marked as unused/archive.
- **User** (`User.ts`) — `organizationId`, `branchId?`, `name`, `email` (unique), `passwordHash` (bcrypt, pre-save hook), `role` (enum), `isActive`, `comparePassword()`.
- **StaffBranch** (`StaffBranch.ts`) — join table mapping a user to secondary branches with optional `roleOverride`. Unique `(userId, branchId)` index.

### Menu / Catalogue
- **Category** (`Category.ts`) — `branchId`, `name`, `nameAm`, `displayOrder`, `isActive`.
- **Food** (`Food.ts`) — `branchId`, `categoryId`, `name`, `nameAm`, descriptions (EN/AM), `price`, `imageUrls[]`, availability, and a rich set of dietary/feature flags (`isPopular`, `isChefRecommended`, `isNewItem`, `isVegetarian`, `isVegan`, `isHalal`, `isSpicy`, `containsNuts`, `isGlutenFree`).
- **Promotion** (`Promotion.ts`) — `branchId`, title/desc (EN/AM), `discountType` (percentage/fixed/none), `discountValue`, date range, `isActive`, optional `foodId`.

### Orders & Fulfilment
- **Order** (`Order.ts`) — `organizationId`, `branchId`, optional `tableId`, `orderType` (`DINE_IN`/`WALK_IN`), `waiterId`, customer contact, `orderNumber`, `trackingCode`, `status`, `subtotal`, `discount`, `tax`, `total`, `paymentMethod`, `notes`, **`cashRemittanceStatus` (`NOT_APPLICABLE`/`PENDING`/`REMITTED`)**, `tipAmount`, `guestsCount`, `voidReason`, `billRequested`. Virtual `items` → OrderItem.
- **OrderItem** (`OrderItem.ts`) — `orderId`, `foodId`, `quantity`, `unitPrice`, `subtotal`, `notes`, per-item `status` (`PENDING`/`PREPARING`/`READY`/`SERVED`/`VOID_REQUESTED`/`VOIDED`).
- **Table** (`Table.ts`) — `organizationId`, `branchId`, `tableNumber`, `capacity`, `status` (`AVAILABLE`/`OCCUPIED`/`RESERVED`/`CLEANING`), `assignedWaiterId`. Unique `(branchId, tableNumber)` index.
- **ServiceRequest** (`ServiceRequest.ts`) — `branchId`, `tableId`, `type` (`CALL_WAITER`/`REQUEST_BILL`/`ASSISTANCE`), `status` (`PENDING`/`ACCEPTED`/`RESOLVED`), acceptance/resolution audit fields.
- **Feedback** (`Feedback.ts`) — `orderId` (unique), `rating` (1–5), `comment`. Attached to a completed order.

### Cash & Finance
- **CashShift** (`CashShift.ts`) — register shift. `openedBy`/`closedBy`, `startingFloat`, `cashSales`, `cardSales`, `transferSales`, `cashRefunds`, `expectedCash` (= float + cash sales − refunds), `actualCash` (physical count), `overageShortage`, `status` (`OPEN`/`CLOSED`).
- **CashHandover** (`CashHandover.ts`) — record of a waiter remitting collected cash to a cashier (`shiftId`, `waiterId`, `cashierId`, `amount`).
- **Expense** (`Expense.ts`) — `branchId`, free-text `category`, `amount`, `description`, `date`, `recordedBy`.
- **InventoryItem** (`InventoryItem.ts`) — `branchId`, `name`, `currentQuantity`, `minQuantity`, `unit`.
- **Purchase** (`Purchase.ts`) — `branchId`, `inventoryItemId`, `quantity`, `cost`, `supplier`, `date`.
- **Recipe** (`Recipe.ts`) — maps a `foodId` to a list of `{inventoryItemId, quantity}` ingredients (used to deduct stock on order completion).

### Analytics
- **AnalyticsEvent** (`AnalyticsEvent.ts`) — event log with `eventType` (`QR_SCAN`/`FOOD_VIEW`), `branchId`, optional `foodId`, `createdAt`.

---

## 4. Backend — API Surface & Business Logic

### 4.1 Infrastructure files

- **`app.ts`** — builds the Express app, mounts all routes under `/api/*`, returns 404 via a centralized `NotFoundError`, and terminates with the `errorHandler` middleware.
- **`server.ts`** — loads `.env`, calls `connectDB()`, starts listening.
- **`config/db.ts`** — connects to MongoDB via `MONGODB_URI`.
- **`utils/errors.ts`** — custom `AppError` hierarchy (`ValidationError`, `NotFoundError`, `ConflictError`, `UnauthorizedError`, `ForbiddenError`).
- **`middlewares/errorHandler.ts`** — maps errors to consistent `{ success:false, message, fieldErrors? }` responses, handling Zod/mongoose validation, duplicate keys (11000), CastError, and JWT errors; hides stack traces in production.
- **`middlewares/authMiddleware.ts`** — `protect`, `authorize(...)`, `scopeToOrgAndBranch` (described above). Supports both `Authorization: Bearer` and `?token=` (for SSE).
- **`middlewares/validate.ts`** — Zod validation wrapper; on success replaces `req.body/query/params` with parsed (stripped/coerced) data. Handles an Express 5 quirk where `req.query` is a read-only getter.
- **`middlewares/uploadMiddleware.ts`** — Multer with Cloudinary storage, 5 MB limit.
- **`utils/cloudinary.ts`** — Cloudinary config + storage, images under `digital-menu-system` folder.
- **`utils/transaction.ts`** — `runInTransaction` / `transactional` helpers wrapping handlers in MongoDB sessions.
- **`utils/branchSettings.ts`** — `toRestaurantSettings(branch)` normalizes a Branch to the shape the public/admin frontend expects.

### 4.2 Full route index

Public (no auth):

| Method & Path | Handler | Middleware |
|---|---|---|
| POST `/api/auth/login` | `loginAdmin` | `validate(loginSchema)` |
| POST `/api/auth/logout` | `logoutAdmin` | `protect` |
| GET `/api/auth/me` | `getMe` | `protect` |
| PATCH `/api/auth/password` | `changePassword` | `protect`, `validate` |
| GET `/api/menu` | `getCompleteMenu` | — |
| GET `/api/menu/categories` | `getPublicCategories` | — |
| GET `/api/menu/foods` | `getPublicFoods` | — |
| GET `/api/menu/foods/:foodId` | `getPublicFoodDetail` | — |
| GET `/api/menu/promotions` | `getPublicPromotions` | — |
| GET `/api/menu/restaurant` | `getPublicRestaurantInfo` | — |
| POST `/api/analytics/event` | `trackEvent` | `validate(trackEventSchema)` |
| POST `/api/orders` | `createPublicOrder` | `validate` |
| POST `/api/orders/draft` | `submitDraftOrder` | `validate` |
| GET `/api/orders/:id` | `getOrderById` | — |
| POST `/api/orders/:id/feedback` | `submitFeedback` | `validate` |
| POST `/api/waiter-call` | `createServiceRequest` | `validate` |

Admin (JWT-protected; role scopes noted):

| Method & Path | Handler | Notes |
|---|---|---|
| POST `/api/admin/organizations` | `createOrganization` | OWNER |
| GET `/api/admin/organizations` | `getOrganizations` | any |
| GET/PUT `/api/admin/organizations/:id` | `get/updateOrganization` | PUT OWNER, self-scoped |
| POST/PUT `/api/admin/branches` | `create/updateBranch` | OWNER |
| GET `/api/admin/branches` | `getBranches` | any (role-based visibility) |
| GET `/api/admin/branches/:id` | `getBranchById` | any |
| CRUD `/api/admin/categories` | `categoryController` | + PATCH `/reorder` |
| CRUD `/api/admin/foods` | `foodController` | + availability, image upload/delete |
| CRUD `/api/admin/promotions` | `promotionController` | |
| GET/PATCH `/api/admin/settings` | `restaurantController` | + logo/banner upload/delete |
| CRUD `/api/admin/qrcode` | `qrCodeController` | generate/delete |
| GET `/api/admin/analytics` | `getAnalytics` | |
| GET `/api/admin/analytics/waiter-performance` | `getWaiterPerformance` | |
| GET `/api/admin/analytics/waiter-orders` | `getWaiterOrders` | |
| GET `/api/admin/analytics/cashier-performance` | `getCashierPerformance` | |
| Orders: see §4.4 | `orderController` | the largest, most complex |
| GET `/api/admin/service-requests` | `getServiceRequests` | |
| POST `/api/admin/service-requests/:id/accept\|resolve` | `accept/resolveServiceRequest` | |
| Table CRUD `/api/admin/tables` | `tableController` | create/update/delete OWNER,MANAGER; + status, assign-waiter |
| GET `/api/admin/settlement/waiter-debts` | `getWaiterDebts` | OWNER,MANAGER,CASHIER |
| POST `/api/admin/settlement/waiter-debts/settle` | `settleWaiterCash` | OWNER,MANAGER,CASHIER |
| GET `/api/admin/settlement/handover-logs` | `getHandoverLogs` | OWNER,MANAGER,CASHIER |
| GET `/api/admin/events` | `sseConnect` | SSE endpoint (`?token=`) |
| Cashier `/api/admin/cashier/shift*`, `/ping` | `cashierController` | |
| Inventory CRUD `/api/admin/inventory` | `inventoryController` | OWNER,MANAGER |
| Purchases `/api/admin/purchases` | `purchaseController` | OWNER,MANAGER |
| Expenses `/api/admin/expenses` | `expenseController` | OWNER,MANAGER |
| GET `/api/admin/reports` | `getReports` | OWNER,MANAGER |
| Staff CRUD `/api/admin/staff` | `staffController` | OWNER,MANAGER |

### 4.3 Key controllers (business logic)

**authController** — login issues a 30-day JWT and returns the user profile plus `assignedBranchIds` (primary `branchId` merged with `StaffBranch` records). Password change goes through the User pre-save hash hook.

**categoryController** — branch-scoped CRUD; refuses deletion (409) if foods reference the category; `reorderCategories` batch-updates `displayOrder` concurrently.

**foodController** — CRUD plus Cloudinary image lifecycle. `uploadFoodImage` implements a merge strategy: keeps `existingImageUrls`, deletes the rest, uploads new files (max 5 via multer). Public list supports name/description regex search.

**menuController** — builds the nested public menu `{ restaurant: settings, categories: [{ ... foods }] }` for a given branch (or first active branch). Uses `.lean()`.

**qrCodeController** — generates a QR (error-correction level H, 400px) from a `menuUrl`, uploads to Cloudinary, persists a `QRCode` record; delete cleans up the asset.

**promotionController** — admin CRUD; public listing filters active + date-valid promotions (null dates always shown).

**restaurantController** — manages Branch branding/settings; whitelisted field updates; logo/banner uploads replace Cloudinary assets.

**branchController** — Owner creates/updates branches; role-based visibility (owners all org branches; others primary + StaffBranch).

**organizationController** — strict self-scoping (403 if requesting another org).

**staffController** — hierarchical role enforcement (Managers can’t touch Owners/Managers); creates a `StaffBranch` mapping; handles email duplicate and password updates gracefully.

**inventoryController** — CRUD; `minQuantity` exists but no active low-stock alert in this controller (low-stock is surfaced in reports/dashboard counts).

**purchaseController** — **transactional**: creates a Purchase and increments inventory stock atomically.

**expenseController** — records expenses with `recordedBy` auto-set to the user.

**tableController** — CRUD with unique `tableNumber` per branch; `updateTableStatus` and `assignWaiter` broadcast SSE `table-updated`.

**cashierController** — one OPEN shift per user+branch; open sets `expectedCash = startingFloat`; close computes `overageShortage = actualCash − expectedCash`; `pingCashier` broadcasts `waiter-ping`.

**settlementController** — waiter cash remittance: finds all `PENDING` cash orders for a waiter, sums them, marks `REMITTED`, adds to the active shift’s cash sales, creates a `CashHandover`. Fails if no open shift.

**reportsController** — `getReports(period)` aggregates `COMPLETED` orders, expenses, purchases in parallel (`Promise.all`). Computes sales trend (hourly/daily/monthly buckets), top foods by revenue, expense-by-category, estimated profit. `inventoryUsage` and `wasteCost` are placeholders (0/empty).

**analyticsController** — `trackEvent` records QR_SCAN/FOOD_VIEW. `getAnalytics` returns scan/view counts, top-10 foods, 24-hour busy-hour heatmap. `getWaiterPerformance` computes tables/guests served, sales, tips, avg time/table, hours worked, top items, daily sales. `getWaiterOrders` and `getCashierPerformance` aggregate walk-in vs table orders, payment breakdowns, shift/drawer accuracy.

### 4.4 Order controller — the core (928 lines)

**Status lifecycle:**

```
DRAFT ──► OPEN ──► SUBMITTED ──► SERVED ──► COMPLETED
  │         │          │                     │
  ├───── confirm ──────┤                     │
  │                    └──────────► CANCELLED ◄┘
  └──────────────────────────────► CANCELLED
Public walk-in / draft: SUBMITTED (skips OPEN)
```

**Order numbers:** walk-in `W-XXXX`, public `ORD-XXXXXX`, split `SPLIT-XXXX`; draft orders get a 4-digit numeric `trackingCode`.

**Endpoints** (all admin routes under `scopeToOrgAndBranch`):
- `getOrders` — list with populated items/table/waiter.
- `createOrder` — waiter opens a DRAFT/OPEN table order (no items yet).
- `createWalkInOrder` — **transactional**; creates a SUBMITTED walk-in order with items; computes subtotal, `tax = max(0,(subtotal−discount)*0.15)`, `total`; updates the active CashShift cash/card/transfer totals; broadcasts SSE.
- `getActiveOrderForTable` — returns most recent non-terminal order for a table (or null).
- `add/update/removeOrderItem` — only for OPEN/DRAFT orders; each recalcs totals via `recalculateOrderTotals` (15% tax on subtotal).
- `submitOrder` — OPEN → SUBMITTED.
- `markServed` — SUBMITTED → SERVED.
- `completeOrder` — **transactional** and complex (from SUBMITTED/SERVED): applies discount/tip/guests; computes totals; **if Cash + collectedByWaiter sets `cashRemittanceStatus=PENDING`, else adds to active CashShift**; **deducts inventory via Recipe ingredients**; releases the table to AVAILABLE; broadcasts `order-completed`.
- `cancelOrder` — sets CANCELLED with `voidReason`, frees the table.
- `createPublicOrder` — direct SUBMITTED order for a table (no QR token resolution — picks first branch).
- `getOrderById` — public lookup.
- `submitFeedback` — upsert feedback for an order.
- `submitDraftOrder` — **transactional**; finds/creates an active draft order for a table, **merges duplicate items by quantity**, reverts SUBMITTED/SERVED orders back to OPEN if items were added, auto-marks table OCCUPIED, broadcasts `draft-created`.
- `confirmDraftOrder` — DRAFT → SUBMITTED, assigns waiter, recalcs.
- `splitOrder` — **transactional**; `mode: amount` (adds a synthetic "Custom Amount" item + discounts the parent) or `mode: item` (moves items/partial quantities to a new child `SPLIT` order); recalcs parent + child.
- `requestBill` — sets `billRequested=true`, broadcasts SSE.
- `requestVoid` / `approveVoid` — per-item void workflow with `VOID_REQUESTED` → `VOIDED` state and SSE.

### 4.5 SSE controller

`broadcastToAdmin(branchId, eventType, data)` pushes to an in-memory registry of clients scoped by `branchId`. Events: `draft-created`, `order-confirmed`, `order-updated`, `order-completed`, `order-cancelled`, `service-request`, `bill-requested`, `void-requested`, `void-approved`, `table-updated`, `waiter-ping`, `connected`. Keeps a 30s keep-alive; sets `X-Accel-Buffering: no` for nginx.

### 4.6 Validation (Zod)

`validations/*` define schemas for every request; `index.ts` is a barrel. Highlights:
- Shared `mongoId` regex (24-hex).
- `order.schema.ts` — the richest: walk-in items, complete (discount/payment/collectedByWaiter/tip/guests), split (amount/item modes), public order & draft (tableNumber, customer, items), feedback (rating 1–5).
- `analytics.schema.ts` — `trackEventSchema` refines that `FOOD_VIEW` requires `foodId`.
- Field-level error messages are returned via `ValidationError`.

---

## 5. Frontend Analysis (Next.js 16 App Router)

### 5.1 Structure

```
frontend/
  app/                      # routes (pages)
    page.tsx                # customer menu (async server component)
    checkout/page.tsx       # customer draft-order checkout
    food/[foodId]/page.tsx  # customer food detail
    order/[orderId]/page.tsx# order tracking + feedback + PDF receipt
    admin/**                # staff dashboard (many pages)
  components/
    customer/  (10 files)   # menu UI for guests
    admin/     (14 files)   # dashboard UI for staff
    Providers.tsx
  contexts/                 # Cart, Branch, Language
  hooks/useAdminSSE.ts
  lib/api/                  # client, public, admin
  lib/expense.ts
  types/                    # domain TS types
  utils/                    # categoryIcons, timeFilter
```

### 5.2 State & data flow

- **Server data** is fetched with `@tanstack/react-query`. Query keys are named (`adminMenu`, `adminOrders`, `adminTables`, `adminServiceRequests`, `adminInventory`, `adminReports`, `adminShift`, …).
- **Auth** — `admin_token` in localStorage, sent as `Authorization: Bearer`; `x-branch-id` header carries the selected branch. 401 clears the token and redirects to `/admin/login`.
- **Cart** — `CartContext` + localStorage keys: `digital_menu_cart`, `digital_menu_table`, `digital_menu_branch`, `draft_order_id`, `draft_tracking_code`. Table/branch detection happens in the CartContext initializer from URL params (`table`, `tableNumber`, `branchId`, `branch`) with localStorage fallback.
- **Language** — `LanguageContext` with an EN/AM dictionary; helps render Amharic names/descriptions.
- **Branch** — `BranchContext` (wraps admin children) loads orgs/branches, allows branch switching for OWNER/MANAGER, and `showAllBranchesOption` for owners.

### 5.3 API layer (`lib/api`)

- `client.ts` — `fetcher()` wraps `fetch`: injects auth + branch headers, sets `no-store`, unwraps `{success,data}` envelopes, **recursively maps Mongo `_id` → `id`** (`mapObjectId`). It also **rewrites `localhost` in the API base URL to `window.location.hostname`** so phones on the same LAN can reach the backend.
- `public.ts` — customer endpoints (`getRestaurant`, `getCategories`, `getFoods`, `getFoodDetail`, `getPromotions`, `trackMenuView`, `trackFoodView`, `callWaiter`, `submitDraftOrder`, `getOrderById`, `submitFeedback`).
- `admin.ts` (507 lines) — the full admin surface: orgs/branches, tables, service requests, staff, inventory, purchases, expenses, reports, orders, cashier shift, settlements, auth, settings, categories, foods, promotions, QR, analytics.

### 5.4 Customer flow

- **Menu** — async server component fetches settings/categories/foods/promotions and renders `CustomerMenu` (search EN+AM, time-filtered category tabs, promo carousel, theme via CSS vars, floating cart bar, `SmartUpsellModal` for cross-sells). Fires `QR_SCAN` analytics on view.
- **Food detail** — carousel, quantity, native share, related foods, `FOOD_VIEW` analytics.
- **Cart → Checkout** — `checkout/page.tsx` validates cart + `tableNumber`, posts `submitDraftOrder`, persists `draft_order_id`/`draft_tracking_code`, clears cart, shows the tracking code + link.
- **Tracking** — `order/[orderId]` polls every 10s, renders a status stepper, then rating/feedback + a `DigitalReceipt` captured to **PDF via `html-to-image` + `jsPDF`**.
- **Call waiter** — floating button `POST /api/waiter-call`.

### 5.5 Admin flow

- **`AdminShell`** (685 lines) — auth guard with `ROUTE_RULES`/`DEFAULT_ROUTE_BY_ROLE` (OWNER/MANAGER → `/admin`, CASHIER → `/admin/cashier`, WAITER → `/admin/tables`), role-filtered sidebar, branch switcher, user chip. Wraps children in `BranchProvider`.
- **Real-time** — `useAdminSSE` opens an `EventSource` to `/api/admin/events?branchId=&token=`; on each event it invalidates react-query keys and shows a toast + base64 WAV chime. **Note: no auto-reconnect** (closes on first error).
- **Dashboard** — stats cards, recent orders, revenue trend, top sellers, low stock, pending requests.
- **Tables** — grid of `TableCard` with status styles, owner/`MY` filter, waiter assignment, per-table service requests, and an `OrderBuilderModal` for the waiter order lifecycle (open → add items → submit → serve → bill → complete → cancel, plus per-item void).
- **Orders** — global list with status filters and a read-only `OrderDetailsModal`.
- **Cashier** — `CashierWorkspace` (1128 lines) with Orders / Settlements / History tabs; `WalkInPOS` (537 lines) full POS with cart, customer name, payment method, discount, 15% VAT, 80mm thermal `CashierReceipt` print; `CashShiftModal` for open/close register (float, counted cash, overage/shortage, Z-report print).
- **Content & settings** — foods (multi-image upload), categories (reorder, EN/AM, availability times), promotions, inventory (low-stock, purchase history), expenses, reports (TODAY/WEEK/MONTH), analytics, staff, settings (branding/colors/logo/banner), branches, QR cards.

---

## 6. Scripts & Tooling

### Backend scripts
- `src/scripts/seed.ts` — seeds a demo org ("Bella Italia Group"), a branch, owner/manager users, categories, foods, and promotions.
- `scripts/seedAdmin.ts` — empty.
- `scripts/migrateRestaurantToBranch.ts` — idempotent migration merging legacy `Restaurant` branding onto `Branch` docs.
- `scripts/test*.ts/js` — ad-hoc API test/debug scripts.
- `check_mongo.js`, `checkTable5.ts` — quick DB/table inspection helpers.

### Root scripts
- `generate_postman.js` → `Digital_Menu_Postman_Collection.json` — regenerates the Postman collection from a JS source.
- `fix_orderController.js` — an ad-hoc patch script that rewrites a `catch` block in `orderController.ts` to log the error. Should be considered a throwaway debug remnant.

### Tests (backend, Jest + supertest)
- `tests/setup.ts` — connects to a **dedicated test DB** (`digital_menu_test`), clears collections between tests, and mocks Cloudinary.
- `tests/auth.test.ts` — login/me/auth guards.
- `tests/validation.test.ts` — Zod validation + centralized error shape.
- `tests/mvp-flow.test.ts` — vertical flow: login → category → food → promo → settings → public menu → analytics event → admin analytics.

---

## 7. Configuration & Infrastructure

- **Backend `package.json`** — Express 5, Mongoose 9, Zod 4, JWT, bcrypt, Cloudinary, multer, qrcode; dev behind `nodemon src/server.ts`; build via `tsc`; tests via `jest`.
- **Frontend `package.json`** — Next 16.2.12, React 19.2.4, react-query, Tailwind 4, framer-motion, lucide, jsPDF, html-to-image.
- **`next.config.ts`** — allowed dev origins (LAN IPs) + image remote patterns (localhost:5000, api.qrserver.com, res.cloudinary.com, images.unsplash.com).
- **`server.js`** (frontend) — custom Node HTTP server that boots Next in dev on port 4000 with a keep-alive interval (a workaround for dev-server exit).
- **`patch-fork.js` / `patch-exit.js`** — debug tooling that patches `process.exit`/`child_process.fork` to log exits (DevOps troubleshooting remnants).
- **`mise.toml`** — pins Node 22.
- **`.env.example`** — `PORT`, `MONGODB_URI`, `JWT_SECRET`, Cloudinary creds.
- **`jest.config.js`** — ts-jest preset, `node` env.
- **pnpm** workspaces both at repo root placeholder and per-app; **npm** lock files also present (mixed tooling).

---

## 8. Known Issues & Observations

1. **Broken nav link** — `AdminShell` links to `/admin/purchases`, but `app/admin/purchases/page.tsx` **does not exist** → 404 on click. `adminApi.getPurchases/createPurchase` are unused by any page (purchase history lives inside the inventory page).
2. **Mocked pages** — `app/admin/order-history/page.tsx` and `app/admin/performance/page.tsx` render hardcoded/mocked data; the real `getWaiterOrders` / `getWaiterPerformance` calls are commented out.
3. **Dead components** — `components/admin/ReceiptPrinter.tsx` and `components/customer/TableDetector.tsx` are never imported (receipts handled by `DigitalReceipt`/`CashierReceipt`; table detection lives in `CartContext`).
4. **Two overlapping order-tracking mechanisms** — `CartContext.draftOrderId` (`draft_order_id`) vs `CustomerMenu`’s local `activeOrderId` (`activeOrderId`) gate the same UX.
5. **SSE reliability** — no auto-reconnect; the `EventSource` closes on first error and remains closed until the effect re-runs. Token auth is passed via URL query param.
6. **Type duplication / `any`** — `AuthResponse` is declared twice in `types/index.ts` (identity-merged); `CartContext` re-declares a subset `Food` interface that can silently drop fields; much admin data flows as `any`.
7. **Mixed package managers** — both npm (`package-lock.json`) and pnpm (`pnpm-lock.yaml`) lockfiles exist; `pnpm-workspace.yaml` contains placeholder `allowBuilds` values (`set this to true or false`) which would break installs.
8. **Legacy/explanatory files** — `backend/src/models/Restaurant.ts` (legacy, archived), `fix_orderController.js`, `patch-fork.js`, `patch-exit.js`, `check_mongo.js`, `checkTable5.ts`, and multiple ad-hoc `test*.ts/js` scripts are debugging/transition remnants.
9. **Hardcoded tax** — order totals apply a **15% tax** both server-side and in the frontend; the Branch model has a `taxRate` field but it is not used for order computation (potential config drift).
10. **Walk-in/public branch resolution** — `createPublicOrder` and `submitDraftOrder` fall back to "first branch" when no branch is resolved (no QR token → branch mapping yet).
11. **Security note** — `admin_token` stored in localStorage and exposed in an SSE URL query param (token visible in logs/proxies).
12. **`applyToBranch` tenancy is strong** but a few routes (e.g. `adminQrCodeRoutes`, `adminAnalyticsRoutes`) omit the `scopeToOrgAndBranch` middleware and rely on controller-level filtering.

---

## 9. Suggested Next Steps (for reference)

- Fix the `/admin/purchases` route (create the page or remove the nav item).
- Wire the real waiter performance / order-history pages to the backend and remove mock data.
- Add SSE auto-reconnect and a safer token-delivery mechanism (e.g. cookie or short-lived token).
- Reconcile the two draft-order tracking mechanisms into one.
- Decide on a single package manager and clean workspace config; remove debug remnants.
- Consider using `Branch.taxRate` for order tax computation instead of a hardcoded 15%.

---

*Analyzed from the source tree on 2026-09-09. All findings are based on reading the code, not the project’s `.md` documentation.*
