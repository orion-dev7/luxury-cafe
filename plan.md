# Digital Menu System — 20-Phase Implementation Plan

> **Context**: This is a restaurant management platform built for Ethiopian restaurants. The kitchen workflow is **physical** — waiters take orders on the system, walk to the kitchen and verbally communicate with cooks, then deliver when food is ready. There are no kitchen displays. There are no customer accounts or loyalty programs. There is no payment gateway integration (Telebirr/CBE/etc.) — payments are Cash/Card/Transfer processed manually by cashiers. The focus is on making the existing system **beautiful, smooth, fast, and genuinely useful** for the people who use it daily: **Owners, Managers, Waiters, and Cashiers**. Customers interact through a QR-code menu on their phones.

> **Goal**: Transform the current working MVP into a production-grade, visually stunning, highly performant restaurant management platform where every screen is a pleasure to use.

---

## Table of Contents

- [How the Restaurant Actually Works](#how-the-restaurant-actually-works)
- [Roles & Their Daily Flow](#roles--their-daily-flow)
- [Phase 1 — Foundation Fix & Stabilization](#phase-1--foundation-fix--stabilization)
- [Phase 2 — Design System & UI Foundation](#phase-2--design-system--ui-foundation)
- [Phase 3 — Manager Dashboard (Command Center)](#phase-3--manager-dashboard-command-center)
- [Phase 4 — Waiter Order Workflow (Speed & Flow)](#phase-4--waiter-order-workflow-speed--flow)
- [Phase 5 — Customer QR Menu (Beautiful & Fast)](#phase-5--customer-qr-menu-beautiful--fast)
- [Phase 6 — Table Management (Visual & Real-Time)](#phase-6--table-management-visual--real-time)
- [Phase 7 — Cashier POS (Smooth & Fast)](#phase-7--cashier-pos-smooth--fast)
- [Phase 8 — Order History, Search & Filters](#phase-8--order-history-search--filters)
- [Phase 9 — Real-Time SSE & Notifications](#phase-9--real-time-sse--notifications)
- [Phase 10 — Reports & Analytics (Insights)](#phase-10--reports--analytics-insights)
- [Phase 11 — Inventory & Stock Management](#phase-11--inventory--stock-management)
- [Phase 12 — Expenses & Purchase Tracking](#phase-12--expenses--purchase-tracking)
- [Phase 13 — Promotions & Discounts](#phase-13--promotions--discounts)
- [Phase 14 — Staff Management & Activity](#phase-14--staff-management--activity)
- [Phase 15 — Branch Settings & Branding](#phase-15--branch-settings--branding)
- [Phase 16 — Multi-Branch Operations](#phase-16--multi-branch-operations)
- [Phase 17 — Settlement, Cash & Shift Reports](#phase-17--settlement-cash--shift-reports)
- [Phase 18 — Data Export, Print & PDF](#phase-18--data-export-print--pdf)
- [Phase 19 — Accessibility, Mobile & i18n](#phase-19--accessibility-mobile--i18n)
- [Phase 20 — Polish, Performance & Launch](#phase-20--polish-performance--launch)
- [Cross-Phase Integration Map](#cross-phase-integration-map)

---

## How the Restaurant Actually Works

```
CUSTOMER scans QR code on table
        │
        ▼
Opens beautiful menu on phone → browses → adds items to cart → places order
        │
        ▼
ORDER appears in system as DRAFT
        │
        ▼
WAITER sees new order on their tablet → confirms it → walks to kitchen
        │
        ▼
WAITER tells the cook(s) what to prepare (verbal, physical)
        │
        ▼
COOKS prepare the food → call the waiter when done
        │
        ▼
WAITER marks order as SERVED → delivers food to table
        │
        ▼
Customer enjoys meal → wants to pay → taps "Request Bill" on phone
        │
        ▼
WAITER sees bill request → brings bill → customer pays
        │
        ▼
CASHIER processes payment (Cash/Card/Transfer) → receipt printed
        │
        ▼
If WAITER collected cash → remits to CASHIER later (settlement)
```

**The system's job**: Make every step above as fast, smooth, and data-rich as possible. Track everything for the Manager/Owner to see.

---

## Roles & Their Daily Flow

### OWNER
Logs in → sees org-wide overview across all branches → checks revenue, compares branches → manages settings/branding → handles staff across branches. Mostly a **weekly/monthly** user.

### MANAGER
Logs in at start of day → opens dashboard → checks today's targets → manages menu (add/remove/update items) → oversees staff → monitors orders in real-time → handles reports → manages promotions → reviews expenses. An **all-day** user.

### WAITER
Logs in → sees assigned tables → customer orders come in (via QR or verbally entered) → confirms orders → tells kitchen → marks served → delivers → handles bill requests → collects cash → remits to cashier. A **constant, high-speed** user — every second counts.

### CASHIER
Logs in → opens shift (counts starting float) → processes walk-in orders on POS → handles payments → manages settlements with waiters → closes shift at end of day (counts cash, sees overage/shortage). A **constant** user during business hours.

### CUSTOMER (no account)
Scans QR → opens menu → browses beautiful food photos → adds to cart → places order → tracks status → calls waiter → requests bill → pays → rates experience. A **one-time per visit** user.

---

## Phase 1 — Foundation Fix & Stabilization

**Goal**: Fix every known bug, remove dead code, stabilize the existing system before building on top of it.

**Duration**: 1–2 days

### What gets done

**Bug fixes:**
1. Fix broken `/admin/purchases` nav link in `AdminShell.tsx` — either create the purchases page or remove the nav entry.
2. Rewrite `app/admin/order-history/page.tsx` — remove all mock data, wire to `adminApi.getWaiterOrders()`.
3. Rewrite `app/admin/performance/page.tsx` — remove all mock data, wire to `adminApi.getWaiterPerformance()`.
4. Remove dead component `components/admin/ReceiptPrinter.tsx` (never imported anywhere).
5. Remove dead component `components/customer/TableDetector.tsx` (never imported — table detection lives in `CartContext`).
6. Consolidate dual draft-order tracking — merge `CustomerMenu.activeOrderId` into `CartContext.draftOrderId` as the single source of truth.
7. Remove duplicate `AuthResponse` declaration in `types/index.ts` (lines 73 & 275).
8. Fix `CartContext` Food type duplication — import from `types/index.ts` instead of redeclaring.

**Security fixes:**
9. Move SSE auth from URL query param to `Authorization` header — replace `EventSource` with `fetch` + ReadableStream for SSE in `hooks/useAdminSSE.ts`.
10. Add rate limiting on `POST /api/auth/login` (5 attempts/min) and `POST /api/orders` (30/min).
11. Fix `.env.example` — it contains an actual MongoDB URI; replace with a placeholder.
12. Add security headers middleware (`X-Content-Type-Options`, `X-Frame-Options`, `X-XSS-Protection`).

**Cleanup:**
13. Delete `fix_orderController.js` (throwaway debug script).
14. Delete `patch-fork.js` and `patch-exit.js` (debug remnants).
15. Fix `pnpm-workspace.yaml` — replace placeholder `allowBuilds` values with `true`.
16. Choose a single package manager (npm or pnpm), remove the other lockfile.
17. Add a centralized env config (`backend/src/config/env.ts`) that validates all env vars with Zod on startup.

**Files modified:** `AdminShell.tsx`, `order-history/page.tsx`, `performance/page.tsx`, `CartContext.tsx`, `CustomerMenu.tsx`, `types/index.ts`, `useAdminSSE.ts`, `sseController.ts`, `app.ts`, `authController.ts`, `.env.example`, `pnpm-workspace.yaml`

**Files created:** `backend/src/config/env.ts`, `backend/src/middlewares/rateLimiter.ts`, `backend/src/middlewares/securityHeaders.ts`

**Files deleted:** `fix_orderController.js`, `patch-fork.js`, `patch-exit.js`, `components/admin/ReceiptPrinter.tsx`, `components/customer/TableDetector.tsx`

---

## Phase 2 — Design System & UI Foundation

**Goal**: Create a beautiful, consistent design system that every screen in the app uses. Establish the visual identity — colors, typography, spacing, components.

**Duration**: 2–3 days

### What gets done

**Design tokens & theme:**
- Define a design system in `tailwind.config.ts` (or CSS variables in `globals.css`):
  - **Primary color**: from branch settings (default deep blue `#1E3A8A`)
  - **Accent color**: warm gold/amber for CTAs (`#F59E0B` or `#D97706`)
  - **Success green**, **Warning amber**, **Danger red**, **Info blue**
  - **Typography scale**: Inter or Plus Jakarta Sans (already configured) with consistent heading/body sizes
  - **Spacing scale**: 4px base unit
  - **Border radius**: rounded-lg for cards, rounded-full for badges
  - **Shadows**: subtle layered shadows for depth
  - **Dark mode预备**: define dark palette (even if not implementing dark mode yet)

**Shared components (`components/shared/`):**
1. `Button` — variants: primary, secondary, danger, ghost; sizes: sm, md, lg; loading state; icon support
2. `Card` — elevated card with optional header, footer, actions
3. `Badge` — status badges with color coding (available/occupied/completed/etc.)
4. `Modal` — backdrop blur, smooth open/close animation, keyboard dismissible
5. `Toast` — success/error/info toasts with auto-dismiss
6. `DataTable` — sortable, filterable, paginated table component
7. `StatCard` — dashboard stat card with icon, value, trend indicator
8. `EmptyState` — beautiful empty state illustrations
9. `LoadingSpinner` — consistent loading indicator
10. `Avatar` — user avatar with initials fallback
11. `Dropdown` — animated dropdown menu
12. `SearchInput` — search with icon, clear button, debounce
13. `ConfirmDialog` — are-you-sure dialog for destructive actions
14. `Tabs` — animated tab bar
15. `Chip` — small dismissible tag (for filters, dietary badges)

**Global styles (`globals.css`):**
- Smooth page transitions (fade-in on route change)
- Consistent focus rings (accessibility)
- Scrollbar styling (thin, themed)
- Print styles (hidden sidebar, full-width content)

**Login page redesign (`app/admin/login/page.tsx`):**
- Clean, centered card layout
- Restaurant logo/branding at top
- Email + password fields with icons
- "Remember me" option
- Animated background or gradient
- Error shake animation on failed login
- Loading state on submit

**Files created:** `components/shared/Button.tsx`, `Card.tsx`, `Badge.tsx`, `Modal.tsx`, `Toast.tsx`, `DataTable.tsx`, `StatCard.tsx`, `EmptyState.tsx`, `LoadingSpinner.tsx`, `Avatar.tsx`, `Dropdown.tsx`, `SearchInput.tsx`, `ConfirmDialog.tsx`, `Tabs.tsx`, `Chip.tsx`

**Files modified:** `globals.css`, `app/admin/login/page.tsx`, `tailwind.config.ts`

---

## Phase 3 — Manager Dashboard (Command Center)

**Goal**: Build a stunning, information-rich dashboard that a manager opens first thing in the morning and glances at throughout the day. Every number should tell a story.

**Duration**: 3–4 days

### What gets done

**Dashboard layout (`app/admin/page.tsx` — full rewrite):**

```
┌──────────────────────────────────────────────────────────┐
│  Good morning, Ahmed  │  Bole Branch  │  Wed, Sep 10    │
├───────────────┬───────────────┬──────────────────────────┤
│  Today's      │  Open Orders  │  Tables Occupied         │
│  Revenue      │               │                          │
│  ฿ 45,230     │      12       │  8 / 14   ████████░░░░  │
│  ↑ 12% vs     │  ↑ 3 vs       │                          │
│  yesterday    │  yesterday    │                          │
├───────────────┼───────────────┼──────────────────────────┤
│  This Week    │  Avg Ticket   │  Pending Service         │
│  ฿ 287,400    │  ฿ 623        │  Requests                │
│  ↑ 8% vs      │  ↓ 2% vs      │       3                  │
│  last week    │  last week    │  2x Call Waiter          │
│               │               │  1x Request Bill         │
├───────────────┴───────────────┴──────────────────────────┤
│                                                          │
│  Revenue Today (hourly bar chart)                        │
│  ▓▓▓▓▓▓░░░░░░▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓▓░░░░░░░░░░               │
│  6am  8am  10am  12pm  2pm  4pm  6pm  8pm               │
│                                                          │
├────────────────────────────┬─────────────────────────────┤
│  Top Selling Items         │  Recent Orders (live)       │
│  1. Doro Wot       ฿8,400 │  #W-1234  Table 3  SUBMITTED│
│  2. Kitfo          ฿6,200 │  #W-1233  Table 7  SERVED   │
│  3. Injera Combo   ฿5,100 │  #W-1232  Walk-in COMPLETED │
│  4. Tibs           ฿4,800 │  #W-1231  Table 1  COMPLETED│
│  5. Shiro          ฿3,200 │  #W-1230  Table 5  COMPLETED│
├────────────────────────────┼─────────────────────────────┤
│  Waiters On Duty           │  Low Stock Alerts           │
│  ● Haile   — 6 tables     │  ⚠ Injera Flour   2 kg left│
│  ● Sara    — 4 tables     │  ⚠ Berbere        1 kg left│
│  ● Daniel  — 3 tables     │  ⚠ Chicken        5 pieces  │
├────────────────────────────┴─────────────────────────────┤
│  Staff Performance Today                                 │
│  ┌──────┬────────┬──────────┬────────┬──────────┐       │
│  │ Name │ Orders │ Revenue  │ Tips   │ Avg Time │       │
│  ├──────┼────────┼──────────┼────────┼──────────┤       │
│  │Haile │   18   │ ฿ 12,400 │ ฿ 340  │  22 min  │       │
│  │Sara  │   14   │ ฿  9,800 │ ฿ 280  │  25 min  │       │
│  └──────┴────────┴──────────┴────────┴──────────┘       │
└──────────────────────────────────────────────────────────┘
```

**Backend changes:**
- New endpoint: `GET /api/admin/dashboard` — returns all dashboard data in a single call (reduces waterfall requests):
  ```json
  {
    "today": { "revenue": 45230, "orderCount": 72, "avgTicket": 623, "yesterdayRevenue": 40384, ... },
    "tables": { "total": 14, "occupied": 8 },
    "openOrders": 12,
    "pendingRequests": 3,
    "recentOrders": [...],
    "topItems": [...],
    "staffOnDuty": [...],
    "lowStock": [...],
    "waiterPerformance": [...],
    "hourlyRevenue": [...]
  }
  ```
- All queries run in parallel (`Promise.all`) for speed.

**Frontend changes:**
- Build with `framer-motion` animations (staggered card entrance, number counting animation)
- Revenue chart using a lightweight chart library (recharts or a simple SVG bar chart)
- Live order feed that updates via SSE (new orders appear at top with slide-in animation)
- Low stock alerts with severity colors
- Staff performance table with sortable columns
- `StatCard` components with trend arrows (↑ green / ↓ red) and percentage change
- Responsive: stacks vertically on tablet, 2-column on desktop

**Files created:** `backend/src/controllers/dashboardController.ts`, `backend/src/routes/adminDashboardRoutes.ts`, `frontend/components/admin/DashboardStats.tsx`, `RevenueChart.tsx`, `LiveOrderFeed.tsx`, `StaffPerformanceTable.tsx`, `LowStockAlerts.tsx`, `TopItemsList.tsx`

**Files modified:** `app/admin/page.tsx` (full rewrite), `app.ts` (add dashboard route), `lib/api/admin.ts` (add `getDashboard`)

---

## Phase 4 — Waiter Order Workflow (Speed & Flow)

**Goal**: Make the waiter's order-taking experience so fast and smooth that it feels like second nature. Every tap should be intentional. Every transition should be fluid.

**Duration**: 4–5 days

### What gets done

**Current pain points to fix:**
- `OrderBuilderModal` (558 lines) is complex and needs simplification
- Adding items one-by-one is slow for busy waiters
- No quick way to see "what's on each table right now"
- No visual feedback when order is submitted to kitchen

**New waiter quick-order flow:**

The `OrderBuilderModal` gets a major redesign with two modes:

**Mode 1: Quick Add (default)**
- Large food cards in a scrollable grid (image + name + price)
- Tap a card → item instantly added with quantity 1 (with + / - stepper)
- Each added item shows in a compact list at the bottom with running total
- "Add Note" per item (opens a small text input)
- Big "Submit Order" button at the bottom

**Mode 2: Category Browse**
- Category tabs at the top
- Foods filtered by selected category
- Same tap-to-add behavior

**Order status tracking for the waiter — "My Active Orders" panel:**
- After submitting OR being assigned by cashier, the order appears here
- Two sources of orders:
  1. **Self-created**: waiter creates order from table → standard flow
  2. **Cashier-assigned**: cashier assigns walk-in order → waiter picks up delivery
- Each order card shows: table number (or "Walk-in"), items count, status, time elapsed, source badge ("Created" vs "Assigned by Cashier")
- Status transitions are one-tap:
  - `OPEN` → tap "Send to Kitchen" → `SUBMITTED`
  - `SUBMITTED` → tap "Cooking" (informs cook) → `IN_PROGRESS`
  - `IN_PROGRESS` → tap "Mark Delivered" → `SERVED`
  - `SERVED` → tap "Request Bill" → bill requested
  - Any status → tap "Complete" (after payment) → `COMPLETED`
- Color-coded: blue (open), orange (submitted/kitchen), yellow (cooking), green (delivered), gray (completed)
- **Cashier-assigned orders**: auto-start at `SUBMITTED` (cashier already sent to kitchen), waiter sees notification + toast

**Waiter's "My Tables" view redesign (`app/admin/tables/page.tsx`):**
- Visual table grid with large cards
- Each card shows: table number, status color, assigned waiter (avatar), current order items (abbreviated), time since order
- Filter: "My Tables" / "All Tables"
- Status filter pills: All | Available | Occupied | Needs Attention
- Tap a table → opens the OrderBuilderModal for that table

**Per-item notes flow:**
- When adding an item, a small "Note" icon appears
- Tap → opens a modal with common quick-notes as chips:
  - "Extra spicy" / "No onions" / "Well done" / "Rare" / "Extra injera" / "No salt"
  - Plus a free-text field for custom notes
- Notes appear on the order when marking as served (reminder for the waiter)

**Backend changes:**
- New endpoint: `GET /api/admin/orders/my-active?waiterId=...` — returns only this waiter's active orders (both self-created and cashier-assigned) with populated items, sorted by table number
- Add `quickNotes` field to `OrderItem`: `string[]` (for the pre-defined quick notes)
- `POST /api/orders` now accepts optional `waiterId` field — when provided, creates order with `status: "submitted"` and sends SSE notification to the assigned waiter
- SSE event `order:assigned` — fires when cashier assigns a walk-in order to a waiter

**Files modified:** `components/admin/OrderBuilderModal.tsx` (major rewrite), `app/admin/tables/page.tsx` (redesign), `components/admin/TableCard.tsx` (redesign), `models/OrderItem.ts` (add quickNotes), `controllers/orderController.ts` (add my-active endpoint)

**Files created:** `components/admin/QuickNoteChips.tsx`, `components/admin/WaiterOrderPanel.tsx`, `components/admin/FoodQuickGrid.tsx`

---

## Phase 5 — Customer QR Menu (Beautiful & Fast)

**Goal**: The customer menu is the restaurant's public face. It must be gorgeous, fast, and a pleasure to browse. Think high-end food delivery app quality.

**Duration**: 4–5 days

### What gets done

**Customer menu redesign (`components/customer/CustomerMenu.tsx` — full rewrite):**

Layout:
```
┌──────────────────────────────────────┐
│  🏠 Bella Italia Bole               │
│  Bole Road, Addis Ababa              │
│  ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━  │
│                                      │
│  🔍 Search menu...                   │
│                                      │
│  [All] [Pizza] [Pasta] [Burgers]    │
│  ─────────────────────────────────── │
│                                      │
│  ┌─────────────────────────────────┐ │
│  │  ┌──────────┐  Margherita      │ │
│  │  │          │  Pizza            │ │
│  │  │  📷      │  Classic with    │ │
│  │  │  image   │  tomato, basil   │ │
│  │  │          │  ⭐ Popular       │ │
│  │  └──────────┘  ฿ 12.99         │ │
│  │                 [+ Add to Cart] │ │
│  └─────────────────────────────────┘ │
│                                      │
│  ┌─────────────────────────────────┐ │
│  │  ┌──────────┐  Pepperoni       │ │
│  │  │          │  Pizza            │ │
│  │  │  📷      │  Crispy pepperoni│ │
│  │  │  image   │  🌶️ Spicy        │ │
│  │  │          │  🥬 Vegetarian   │ │
│  │  └──────────┘  ฿ 14.99         │ │
│  │                 [+ Add to Cart] │ │
│  └─────────────────────────────────┘ │
│                                      │
│  ┌─── Floating Cart Bar ──────────┐ │
│  │  🛒 3 items  │  ฿ 41.97  │ →  │ │
│  └────────────────────────────────┘ │
└──────────────────────────────────────┘
```

**Visual improvements:**
- Full-width food images with lazy loading (blur-up placeholder)
- Smooth scroll between categories
- Parallax header with restaurant banner
- Category pills that highlight as you scroll (scroll-spy)
- Food cards with hover/tap elevation animation
- Dietary badges as colored chips: 🌶️ Spicy (red), 🥬 Vegetarian (green), ⭐ Popular (gold), 🆕 New (blue), 🌱 Vegan (green)
- Floating cart bar at bottom with item count + total
- Empty cart state with illustration
- Smooth cart add animation (item flies to cart icon)

**Promotions carousel:**
- Auto-rotating banner at the top (every 4.5s)
- Each promo card shows: title, discount badge, description
- Tap → scrolls to the promoted food item
- Smooth fade transitions between promos

**Food detail page redesign (`app/food/[foodId]/page.tsx`):**
- Large hero image (full-width, aspect-ratio 4:3)
- Image carousel with dots indicator
- Food name (large), description, price
- Dietary badges row
- Quantity selector (+ / - with large buttons)
- "Add to Cart" button (full-width, animated)
- "Back to Menu" button
- Related foods section at bottom

**Cart experience (`checkout/page.tsx` — enhanced):**
- Clean list of cart items with image thumbnails
- Quantity adjuster per item
- Remove item (swipe or X button)
- Promo code input field
- Order summary: subtotal, tax, total
- Table number display
- "Place Order" button with loading spinner
- Success screen with tracking code and link

**Backend changes:**
- Public menu endpoint already returns nested data — add `imageUrls[0]` (first image) as `thumbnailUrl` for faster card loading
- Add `dietarySummary` computed field: `["Vegetarian", "Spicy"]` for display

**Files modified:** `components/customer/CustomerMenu.tsx` (full rewrite), `components/customer/FoodCard.tsx` (redesign), `components/customer/FoodDetail.tsx` (redesign), `components/customer/Header.tsx` (redesign), `app/checkout/page.tsx` (redesign), `app/food/[foodId]/page.tsx` (redesign)

**Files created:** `components/customer/CartBar.tsx`, `components/customer/PromoCarousel.tsx`, `components/customer/DietaryBadge.tsx`, `components/customer/CategoryPills.tsx`

---

## Phase 6 — Table Management (Visual & Real-Time)

**Goal**: A manager should be able to look at the tables screen and instantly understand the state of the restaurant. Visual, intuitive, real-time.

**Duration**: 2–3 days

### What gets done

**Table grid redesign:**
- Large visual cards in a responsive grid (2-4 columns depending on screen size)
- Each card is color-coded by status:
  - **Available**: green border, subtle green background
  - **Occupied**: amber border, shows assigned waiter name, time occupied, item count
  - **Reserved**: blue border, shows reservation time and guest name
  - **Cleaning**: gray border, pulsing animation
- Card shows: table number (large), capacity (seats icon), assigned waiter (avatar), occupied time (elapsed)
- Tapping an occupied table shows the current order summary

**Table detail modal redesign:**
- Opens on card tap
- Shows full order details (items, notes, total)
- Action buttons:
  - "View Full Order" → opens OrderBuilderModal
  - "Change Status" → dropdown
  - "Assign Waiter" → staff selector
  - "Request Bill" → if order is active
- Service requests panel (pending requests for this table)

**Table creation/edit:**
- Visual table number picker (not just a number input)
- Capacity selector with seat icon
- Quick batch create: "Create 10 tables, capacity 4 each"

**Real-time updates:**
- Table status changes appear instantly via SSE
- Card animation when status changes (subtle pulse or glow)
- Toast notification when a new order is placed on a table

**Files modified:** `app/admin/tables/page.tsx` (redesign), `components/admin/TableCard.tsx` (redesign), `components/admin/TableDetailModal.tsx` (redesign), `components/admin/CreateTableModal.tsx` (enhance)

**Files created:** `components/admin/TableStatusLegend.tsx`

---

## Phase 7 — Cashier POS (Smooth & Fast)

**Goal**: The cashier's workspace should be a speed-optimized POS. Every second matters during rush hour. Large touch targets, minimal clicks, instant feedback.

**Duration**: 3–4 days

### What gets done

**CashierWorkspace redesign (`components/admin/CashierWorkspace.tsx` — major refactor):**

**Orders tab:**
- Grid of order cards (large, touch-friendly)
- Each card shows: order number, table/walk-in badge, item count, total, payment status
- Color-coded borders: orange (needs payment), green (paid), red (bill requested)
- Tap → opens payment view

**Payment view (when an order is selected):**
```
┌─────────────────────────────────────────────┐
│  Order #W-1234 — Table 5                    │
│  ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━  │
│  2x Doro Wot        ฿ 480                   │
│  1x Injera Combo    ฿ 240                   │
│  1x Coca Cola       ฿  40                   │
│  ────────────────────────────────────────── │
│  Subtotal              ฿ 760                │
│  Tax (15%)             ฿ 114                │
│  Total                 ฿ 874                │
│                                             │
│  Payment Method:                             │
│  [💵 Cash]  [💳 Card]  [📱 Transfer]        │
│                                             │
│  Quick Cash:                                 │
│  [500] [1000] [2000] [5000] [Custom]        │
│                                             │
│  If Cash:                                    │
│  Received: ฿ 1000                           │
│  Change:   ฿ 126                            │
│                                             │
│  [  ✓ Complete Payment  ]                   │
└─────────────────────────────────────────────┘
```

**Key POS improvements:**
- Large payment method buttons (touch-friendly 60px+ height)
- Quick cash denomination buttons (500, 1000, 2000, 5000 ETB)
- Auto-calculate change when cash amount is entered
- "Split Payment" button → opens split view (cash + card on same order)
- Discount modal with quick presets (5%, 10%, 15%) + custom amount
- "Add Tip" toggle with quick amounts (50, 100, 200 ETB)
- Receipt preview before printing
- Print receipt button (triggers `window.print()` or Thermal print API)
- "Void" button (with manager confirmation dialog)

**Walk-in POS with Waiter Assignment (`WalkInPOS.tsx` — major enhance):**

Walk-in customers sit down → cashier creates order → assigns a waiter → waiter handles delivery.

**Flow:**
1. Customer walks in, sits at a table (or no table — takeaway)
2. Cashier opens Walk-in POS
3. Cashier searches/taps food items → builds order
4. Cashier optionally assigns a table (table picker grid)
5. Cashier assigns a waiter (dropdown of staff on duty with role WAITER)
6. Cashier submits order → order goes to kitchen + assigned waiter
7. Waiter sees the assignment in "My Active Orders" (Phase 4)
8. Waiter verbally tells cook, cook prepares, waiter delivers
9. When ready, waiter marks order as delivered
10. Cashier sees delivered orders in POS → can process payment

**Walk-in POS UI redesign:**
```
┌─────────────────────────────────────────────────┐
│  Walk-In Order                    [Table: 5]    │
│  ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━  │
│  Customer: [Walk-in]              (optional)    │
│                                                  │
│  🔍 Search menu...                               │
│  [All] [Popular] [Quick] [Drinks]               │
│  ────────────────────────────────────────────── │
│                                                  │
│  ┌──────┐ ┌──────┐ ┌──────┐ ┌──────┐          │
│  │ Doro │ │ Inje │ │ Tibs │ │ Cola │  ← items  │
│  │ Wot  │ │ ra   │ │      │ │      │    here   │
│  │ ฿480 │ │ ฿240 │ │ ฿320 │ │ ฿40  │          │
│  │  +1  │ │  +1  │ │  -   │ │  +1  │          │
│  └──────┘ └──────┘ └──────┘ └──────┘          │
│                                                  │
│  Assigned Waiter:                                │
│  ┌─────────────────────────────────────────┐    │
│  │  👤 Haile (6 tables)  ▼  ← dropdown    │    │
│  └─────────────────────────────────────────┘    │
│                                                  │
│  ┌─── Order Summary ───────────────────────┐    │
│  │  2x Doro Wot        ฿ 960              │    │
│  │  1x Injera          ฿ 240              │    │
│  │  1x Coca Cola       ฿  40              │    │
│  │  ────────────────────────────────────── │    │
│  │  Subtotal            ฿ 1,240           │    │
│  │  Tax (15%)           ฿  186            │    │
│  │  Total               ฿ 1,426           │    │
│  └──────────────────────────────────────────┘    │
│                                                  │
│  [  ✓ Send to Kitchen & Assign Waiter  ]        │
└─────────────────────────────────────────────────┘
```

**Waiter selector:**
- Dropdown showing all staff with role WAITER + isActive + currentBranch
- Each entry shows: name, current active orders count, tables served today
- Default: auto-assign to least-busy waiter
- "No waiter" option for takeaway orders (cashier handles delivery)

**Table picker (optional):**
- Small grid of table cards (color-coded: green=available, red=occupied)
- Tap to assign table to this walk-in order
- "No table" option for takeaway

**Backend changes:**
- `POST /api/orders` now accepts optional `waiterId` field
- When `waiterId` is provided: order is created with `status: "confirmed"`, waiter gets SSE notification
- When no `waiterId`: order stays as `"pending"` until a waiter or manager picks it up
- `GET /api/orders?assignedToMe=true` — returns orders assigned to the logged-in waiter

**Files modified:** `components/admin/WalkInPOS.tsx` (major rewrite), `components/admin/CashierWorkspace.tsx` (integrate walk-in flow)

**Files created:** `components/admin/WaiterSelector.tsx`, `components/admin/TablePicker.tsx`

**Settlement tab enhancement:**
- Clear visual list of waiters with cash owed
- Each waiter card: name, number of orders, total amount owed
- Tap → shows individual orders
- "Settle All" button with confirmation
- Settlement receipt for the waiter's records

**Shift management (CashShiftModal — enhance):**
- Opening: large starting float input with quick amounts (1000, 2000, 5000, 10000)
- Closing: cash counting wizard (breakdown by denomination):
  - 100s: [ ] x 100 = 10,000
  - 50s: [ ] x 50 = 5,000
  - etc.
- Visual overage/shortage indicator (green = exact, red = shortage, yellow = overage)
- Z-report preview before closing

**Files modified:** `components/admin/CashierWorkspace.tsx` (major refactor), `components/admin/WalkInPOS.tsx` (enhance), `components/admin/CashShiftModal.tsx` (redesign), `components/admin/CashierReceipt.tsx` (redesign)

**Files created:** `components/admin/PaymentView.tsx`, `components/admin/QuickCashButtons.tsx`, `components/admin/SplitPaymentModal.tsx`, `components/admin/DenominationCounter.tsx`, `components/admin/ZReport.tsx`

---

## Phase 8 — Order History, Search & Filters

**Goal**: Find any order, any time, in seconds. Powerful search and filtering for managers and cashiers reviewing past transactions.

**Duration**: 2–3 days

### What gets done

**Order history page redesign (`app/admin/orders/page.tsx`):**

**Filter bar:**
- Date range picker (Today | Yesterday | This Week | This Month | Custom)
- Status filter: All | Open | Submitted | Served | Completed | Cancelled
- Order type: All | Dine-In | Walk-In
- Waiter selector dropdown
- Table number search
- Text search (order number, food item names)
- Sort: Newest first | Oldest first | Highest total | Lowest total

**Results:**
- DataTable component with columns: Order #, Table, Items, Total, Status, Waiter, Time, Actions
- Status as colored badge (consistent with Phase 4 colors)
- Click row → opens `OrderDetailsModal` with full order details
- Pagination (20 per page)
- Result count: "Showing 1-20 of 156 orders"

**Order details modal redesign:**
- Order number, status badge, date/time
- Customer name (if walk-in)
- Items list with quantities, unit prices, subtotals
- Per-item notes displayed
- Totals: subtotal, tax, discount, tip, total
- Payment method(s) used
- Waiter name
- Void reason (if cancelled)
- Timeline of status changes (OPEN → SUBMITTED → SERVED → COMPLETED) with timestamps
- Actions: Void, Print Receipt, Request Refund (if applicable)

**Quick actions:**
- Bulk status update (select multiple → mark as completed)
- Export filtered results as CSV

**Backend changes:**
- `getOrders` endpoint: add full query parameter support (date range, status, orderType, waiterId, tableNumber, search, sort, page, limit)
- Return `totalCount` in the response for pagination

**Files modified:** `app/admin/orders/page.tsx` (redesign), `components/admin/OrderDetailsModal.tsx` (redesign), `controllers/orderController.ts` (enhance getOrders), `routes/adminOrderRoutes.ts` (update query params)

**Files created:** `components/admin/OrderFilterBar.tsx`, `components/admin/OrderTimeline.tsx`

---

## Phase 9 — Real-Time SSE & Notifications

**Goal**: Every important event should reach the right person instantly. SSE should be rock-solid with auto-reconnect.

**Duration**: 2–3 days

### What gets done

**SSE reliability:**
- Fix auto-reconnect: when connection drops, retry with exponential backoff (1s, 2s, 4s, 8s, max 30s)
- Add connection status indicator in the admin header (green dot = connected, red = disconnected)
- Add reconnection toast notification

**Notification center (`app/admin/notifications/page.tsx`):**

**New model: `Notification.ts`**
```typescript
interface INotification {
  userId: ObjectId;
  branchId: ObjectId;
  type: string;        // 'ORDER_NEW', 'ORDER_READY', 'REQUEST_WAITER', 'REQUEST_BILL', 'LOW_STOCK', 'SHIFT_REMINDER'
  title: string;
  message: string;
  data?: { orderId?: string; tableId?: string; ... };
  isRead: boolean;
  createdAt: Date;
}
```

**New route:** `GET /api/admin/notifications`, `PATCH /api/admin/notifications/:id/read`, `PATCH /api/admin/notifications/read-all`

**Bell icon in header:**
- Shows unread count badge (red circle with number)
- Click → dropdown showing latest 10 notifications
- Each notification: icon, title, message, time ago
- Click → navigates to relevant page (order, table, etc.)
- "Mark all as read" button
- "View all" link → full notifications page

**Notification triggers (backend):**
| Event | Trigger | Recipient |
|---|---|---|
| New draft order from customer | `submitDraftOrder` | Assigned waiter |
| Bill requested by customer | `requestBill` | Cashier + assigned waiter |
| Call waiter from customer | `createServiceRequest` | Assigned waiter |
| Void requested | `requestVoid` | Manager |
| Low inventory | after purchase/waste | Manager |
| Shift starts in 15 min | scheduled check | Cashier |
| Order completed | `completeOrder` | Manager (summary) |

**SSE event expansion:**
- Add `notification` event type: `{ type: 'notification', data: { id, title, message, type, createdAt } }`
- All existing controllers that broadcast SSE also create a Notification record

**Files modified:** `hooks/useAdminSSE.ts` (add auto-reconnect, connection status), `components/admin/AdminShell.tsx` (add bell icon), `controllers/orderController.ts` (add notification creation), `controllers/serviceRequestController.ts` (add notification creation), `controllers/cashierController.ts` (add notification creation)

**Files created:** `models/Notification.ts`, `controllers/notificationController.ts`, `routes/adminNotificationRoutes.ts`, `components/admin/NotificationBell.tsx`, `components/admin/NotificationDropdown.tsx`, `app/admin/notifications/page.tsx`, `components/admin/NotificationList.tsx`

---

## Phase 10 — Reports & Analytics (Insights)

**Goal**: Transform raw data into actionable insights. A manager should be able to open reports and immediately understand what's working and what needs attention.

**Duration**: 3–4 days

### What gets done

**Reports hub redesign (`app/admin/reports/page.tsx`):**
- Visual cards for each report type (icon + title + description)
- Quick-access to most-used reports (Today's Summary, This Week, Top Items)

**Report types with enhanced UI:**

1. **Today's Summary** — single page with:
   - Revenue, order count, avg ticket, compared to same day last week
   - Revenue by hour (bar chart)
   - Top 5 items sold
   - Payment method breakdown (cash vs card vs transfer pie chart)
   - Staff performance (who served what)
   - Walk-in vs dine-in split

2. **Sales Report** (period-based):
   - Date range selector (Today/Week/Month/Custom)
   - Revenue trend line chart
   - Daily revenue bars
   - Revenue by category (pie chart)
   - Revenue by payment method
   - Compare to previous period button

3. **Menu Performance:**
   - Top 20 items by revenue
   - Items sorted by: revenue, quantity sold, margin
   - Items with zero sales this period (candidates for removal)
   - Category performance comparison

4. **Waiter Performance:**
   - Table: Name, Orders, Revenue, Tips, Avg Time, Avg Items/Order
   - Sortable by any column
   - Period selector
   - Comparison to previous period

5. **Cashier Report:**
   - Daily shift summaries
   - Overage/shortage history
   - Payment method totals
   - Settlement history

6. **Expense Report:**
   - Expenses by category (pie chart)
   - Expense trend over time
   - Top expense categories

**Backend changes:**
- New endpoint: `GET /api/admin/reports/today` — optimized single-call endpoint for today's summary
- Enhance existing `getReports` with more granular data
- Add chart data format: return data pre-formatted for chart rendering (labels + values arrays)

**Files modified:** `app/admin/reports/page.tsx` (redesign), `controllers/reportsController.ts` (add today endpoint, enhance data), `routes/adminReportRoutes.ts` (add today route)

**Files created:** `components/admin/reports/TodaySummary.tsx`, `SalesChart.tsx`, `CategoryPieChart.tsx`, `PaymentMethodBreakdown.tsx`, `WaiterPerformanceTable.tsx`, `CashierReport.tsx`, `ExpenseChart.tsx`

---

## Phase 11 — Inventory & Stock Management

**Goal**: Give managers clear visibility into what they have, what they need, and what's costing them money.

**Duration**: 2–3 days

### What gets done

**Inventory dashboard redesign (`app/admin/inventory/page.tsx`):**

**Overview section:**
- Total items count
- Total inventory value (quantity × estimated cost)
- Low stock items count (highlighted in red)
- Items at reorder point (highlighted in amber)

**Items list:**
- DataTable with columns: Name, Current Qty, Min Qty, Unit, Status, Last Updated
- Status column: green (OK), amber (low), red (critical)
- Search by name
- Filter: All | Low Stock | OK

**Inline editing:**
- Click on quantity → edit in-place (no modal needed for quick adjustments)
- "+ Add Stock" quick button → opens a small form to add quantity with reason

**Stock alerts:**
- Configurable low-stock threshold per item (already exists as `minQuantity`)
- Visual indicators on the dashboard and inventory page
- Notification to manager when stock drops below threshold (via Phase 9)

**Purchase history (linked from inventory):**
- Each inventory item shows a "Purchase History" link
- Shows past purchases for that item with dates, quantities, costs, suppliers

**Recipe panel:**
- Each food item shows its recipe (ingredients + quantities)
- Recipe cost calculated automatically (ingredient qty × unit cost)
- Food margin displayed: "Price: ฿250 | Cost: ฿80 | Margin: 68%"

**Files modified:** `app/admin/inventory/page.tsx` (redesign), `components/admin/InventoryItemCard.tsx` (new), `controllers/inventoryController.ts` (enhance)

**Files created:** `components/admin/InventoryDashboard.tsx`, `components/admin/StockAlertCard.tsx`, `components/admin/RecipePanel.tsx`

---

## Phase 12 — Expenses & Purchase Tracking

**Goal**: Track every birr spent. Simple, fast expense entry. Clear purchase history.

**Duration**: 2 days

### What gets done

**Expenses page redesign (`app/admin/expenses/page.tsx`):**
- Quick expense entry form at the top (always visible):
  - Category dropdown (Rent, Utilities, Ingredients, Salaries, Maintenance, Transport, Other)
  - Amount input (large, with ETB symbol)
  - Description (optional)
  - Date (defaults to today)
  - "Record Expense" button
- Expense list below (DataTable):
  - Date, Category, Amount, Recorded By, Description
  - Filter by category, date range
  - Total at bottom

**Expense categories:**
- Predefined list: `Rent`, `Utilities`, `Ingredients`, `Salaries`, `Maintenance`, `Transport`, `Marketing`, `Supplies`, `Other`
- Each category has an icon and color for visual identification

**Purchase tracking:**
- Purchase entry form:
  - Inventory item selector (searchable dropdown)
  - Quantity + Cost
  - Supplier name (text input, optional)
  - Date
  - Auto-increments inventory stock (already works)
- Purchase history list with filters

**Expense summary widget:**
- Total expenses this month
- Breakdown by category (horizontal bar chart)
- Comparison to last month

**Files modified:** `app/admin/expenses/page.tsx` (redesign), `components/admin/ExpenseForm.tsx` (new)

**Files created:** `components/admin/ExpenseSummary.tsx`, `components/admin/ExpenseCategoryChart.tsx`

---

## Phase 13 — Promotions & Discounts

**Goal**: Make it easy for managers to create and manage promotions that actually drive sales.

**Duration**: 1–2 days

### What gets done

**Promotions page redesign (`app/admin/promotions/page.tsx`):**
- Grid of promotion cards (visual, with status badges)
- Each card: title, discount badge (% or fixed), applicable food item, date range, active/inactive toggle
- Quick toggle to activate/deactivate without opening the edit form
- "Create Promotion" button → clean modal form

**Promotion creation form:**
- Title (EN + AM)
- Description (EN + AM)
- Discount type: Percentage | Fixed Amount | None (display only)
- Discount value
- Link to specific food item (optional — searchable dropdown)
- Date range (optional — start/end dates)
- Active toggle
- Preview: "Customer will see: 20% off Margherita Pizza"

**Promotion effects:**
- Active promotions appear on the customer menu as badges on food cards
- Promotion discount is applied during order completion (if code-based) or automatically
- Analytics track which promotions drive the most orders

**Files modified:** `app/admin/promotions/page.tsx` (redesign), `components/admin/PromotionCard.tsx` (redesign)

**Files created:** `components/admin/PromotionForm.tsx`, `components/admin/PromotionPreview.tsx`

---

## Phase 14 — Staff Management & Activity

**Goal**: Full staff management with visibility into who's doing what.

**Duration**: 2–3 days

### What gets done

**Staff page redesign (`app/admin/staff/page.tsx`):**
- Staff cards (avatar, name, role badge, branch, status)
- Role filter: All | Owners | Managers | Cashiers | Waiters
- Search by name
- Click card → staff profile page

**Staff profile page (`app/admin/staff/[staffId]/page.tsx`):**
- Profile header: avatar, name, email, role, branch, status
- Statistics:
  - Total orders served (waiter)
  - Total revenue generated
  - Average tips (waiter)
  - Total shifts worked (cashier)
  - Overage/shortage history (cashier)
- Recent activity log (last 20 actions)
- Edit button → edit form (name, email, role, branch, password)

**Activity logging (backend):**
- New model: `ActivityLog.ts` with `userId`, `action`, `entityType`, `entityId`, `changes`, `timestamp`
- Add `logActivity()` calls to all mutating controllers (order, food, inventory, etc.)
- New endpoint: `GET /api/admin/staff/:id/activity` — returns paginated activity log

**Staff creation form:**
- Name, email, role (dropdown), branch assignment
- For waiters: which tables they typically serve
- For cashiers: which shift they're assigned to
- Optional: set hourly rate (for future labor cost tracking)

**Files modified:** `app/admin/staff/page.tsx` (redesign), `controllers/staffController.ts` (enhance)

**Files created:** `models/ActivityLog.ts`, `controllers/activityLogController.ts`, `components/admin/StaffCard.tsx`, `components/admin/StaffProfile.tsx`, `components/admin/ActivityLog.tsx`

---

## Phase 15 — Branch Settings & Branding

**Goal**: Every branch should be able to express its own identity. Beautiful, comprehensive settings page.

**Duration**: 2–3 days

### What gets done

**Settings page redesign (`app/admin/settings/page.tsx`):**

**Tabbed layout:**
1. **General** — branch name, nameAm, description, phone, email, address, website
2. **Branding** — logo upload (with preview), banner upload (with preview), primary/secondary color pickers (with live preview)
3. **Operating Hours** — day-by-day toggle (open/closed) with open/close time pickers
4. **Social Links** — Facebook, Instagram, website URLs with toggle
5. **Tax & Payments** — tax rate (replaces hardcoded 15%), tax label (VAT/Service Charge), service charge %, currency settings
6. **QR Codes** — generate, list, preview QR codes for tables
7. **Menu URL** — the public menu URL to display/share

**Color picker:**
- Visual color picker (not just hex input)
- Color preview showing how the menu will look
- Preset color palettes (Ethiopian-inspired: green/yellow/red, coffee brown, etc.)

**Logo/banner preview:**
- Shows how the menu header will look with the uploaded logo/banner
- Cropping tool for optimal display

**Operating hours:**
- Visual day cards with toggle switches
- Time pickers for open/close
- "Copy to all days" button
- Display format: "Mon-Sun 10:00 AM - 10:00 PM" (auto-generated from hours)

**Files modified:** `app/admin/settings/page.tsx` (redesign)

**Files created:** `components/admin/settings/GeneralSettings.tsx`, `BrandingSettings.tsx`, `OperatingHoursSettings.tsx`, `TaxPaymentSettings.tsx`, `QRCodeSettings.tsx`, `ColorPicker.tsx`

---

## Phase 16 — Multi-Branch Operations

**Goal**: Enable owners with multiple branches to compare, manage, and consolidate across locations.

**Duration**: 2–3 days

### What gets done

**Branch switcher enhancement (`AdminShell.tsx`):**
- Beautiful dropdown with branch cards (name, status, today's revenue)
- "All Branches" option (owner only) → consolidated view

**Consolidated dashboard (owner view when "All Branches" selected):**
- Total revenue across all branches
- Branch comparison cards (each branch's revenue, orders, staff count)
- Best/worst performing branch today
- Cross-branch low stock alerts

**Branch management page (`app/admin/branches/page.tsx`):**
- Branch cards with status indicators
- Create new branch → simple form (name, address, phone)
- Edit branch → inline or modal
- Branch health indicators (revenue vs last week, active orders)

**Cross-branch order view:**
- When "All Branches" is selected, orders show branch name as a column
- Filter by branch

**Files modified:** `components/admin/AdminShell.tsx` (enhance branch switcher), `app/admin/branches/page.tsx` (redesign), `app/admin/page.tsx` (add consolidated view)

**Files created:** `components/admin/BranchComparisonCard.tsx`, `components/admin/ConsolidatedStats.tsx`

---

## Phase 17 — Settlement, Cash & Shift Reports

**Goal**: Crystal-clear cash management. Every birr tracked. Settlement between waiters and cashiers should be transparent and auditable.

**Duration**: 2–3 days

### What gets done

**Settlement page redesign:**
- Visual "Cash Flow" view:
  ```
  Cashier: Meron (Shift #12)
  ─────────────────────────────
  Starting Float:      ฿ 5,000
  Cash Sales:         +฿ 12,400
  Settlements In:     +฿  3,200  (from waiters)
  Cash Refunds:       -฿    400
  ─────────────────────────────
  Expected Cash:       ฿ 20,200
  Actual Cash (counted): ฿ 20,150
  Difference:          -฿    50  (shortage)
  ```

**Waiter debts panel:**
- Visual cards per waiter: name, # pending orders, total cash owed
- One-tap "Settle All" per waiter
- Settlement receipt generated

**Handover logs:**
- Timeline view of all handovers for the current shift
- Each entry: waiter name, amount, timestamp
- Filter by date range

**Z-Report (end of shift):**
- Full print-friendly report with:
  - Opening float
  - Sales by payment method
  - Refunds
  - Net sales
  - Tips
  - Settlements received
  - Cash count (expected vs actual)
  - Overage/shortage
  - Total orders processed
- "Print Z-Report" button

**Shift history:**
- List of past shifts with: cashier name, date, open/close times, starting float, ending cash, overage/shortage
- Click → view full shift details

**Files modified:** `app/admin/settlement/page.tsx` or wherever settlement lives, `components/admin/CashShiftModal.tsx` (enhance), `components/admin/CashierWorkspace.tsx` (settlement tab)

**Files created:** `components/admin/CashFlowView.tsx`, `components/admin/ZReport.tsx`, `components/admin/WaiterDebtCard.tsx`, `components/admin/HandoverTimeline.tsx`

---

## Phase 18 — Data Export, Print & PDF

**Goal**: Everything should be exportable. Reports, receipts, menus, staff schedules — printable and shareable.

**Duration**: 2–3 days

### What gets done

**PDF generation:**
- Reports exportable as branded PDF (with restaurant logo, date, branch name)
- Receipt export (customer receipt as downloadable PDF)
- Menu export (entire menu as a printable PDF — useful for physical menus)
- Order export (individual order details as PDF)

**CSV export:**
- All list views get an "Export CSV" button
- Orders, expenses, purchases, staff activity, inventory — all exportable
- Filtered results are exported (respects current filters)

**Print support:**
- CSS `@media print` styles for:
  - Reports (hide sidebar, full-width content)
  - Receipts (thermal paper format, 80mm width)
  - Z-Report
  - Staff schedule

**Bulk operations:**
- Select multiple orders → export as CSV
- Select multiple expenses → export as CSV
- Print multiple receipts at once

**Backend changes:**
- New utility: `utils/pdfGenerator.ts` — generates PDF using jsPDF with branded template
- New utility: `utils/csvGenerator.ts` — converts any data array to CSV string
- New endpoints: `GET /api/admin/reports/:type/export?format=csv|pdf`

**Files created:** `utils/pdfGenerator.ts`, `utils/csvGenerator.ts`, `components/admin/ExportButton.tsx`, `components/admin/PrintButton.tsx`

**Files modified:** `app/admin/reports/page.tsx` (add export buttons), `app/admin/orders/page.tsx` (add export), `components/admin/CashierReceipt.tsx` (add print styles)

---

## Phase 19 — Accessibility, Mobile & i18n

**Goal**: The app should work beautifully on any device and be accessible to all users. Amharic should feel native, not bolted on.

**Duration**: 3–4 days

### What gets done

**Mobile optimization:**
- AdminShell: responsive sidebar → bottom tab bar on mobile (< 768px)
- All tables → card layout on mobile (no horizontal scroll)
- All modals → full-screen on mobile
- Touch targets minimum 44px (accessibility standard)
- Swipe gestures on mobile:
  - Swipe left on order → quick action (serve/complete)
  - Swipe left on table card → change status

**Tablet optimization (primary waiter/cashier device):**
- Optimized for 10-inch tablets (iPad, Samsung Tab)
- Larger fonts and buttons
- Split-view: order list on left, order detail on right

**Amharic (i18n) improvements:**
- `LanguageContext` enhancements:
  - Full Amharic dictionary for all UI labels, button text, status labels
  - Amharic number formatting (though Amharic uses Western numerals)
  - RTL check (Amharic is LTR, but future-proof)
- Every screen fully translated (not just food names)
- Language toggle in the header (prominent, not hidden)
- Persist language choice to localStorage
- Public menu: auto-detect from browser `Accept-Language` header

**Accessibility:**
- Semantic HTML throughout (proper headings, landmarks, labels)
- ARIA labels on all interactive elements
- Keyboard navigation: tab through all interactive elements
- Focus indicators visible on all focusable elements
- Color contrast: all text meets WCAG AA (4.5:1 ratio)
- Screen reader announcements for dynamic content (SSE notifications)
- Skip-to-content link
- Alt text on all images

**Offline indicator:**
- When network is lost, show a banner: "You're offline. Changes will sync when connected."
- Pending changes queued and submitted when back online

**Files modified:** `components/admin/AdminShell.tsx` (responsive mobile nav), `contexts/LanguageContext.tsx` (full translation dict), all component files (accessibility attributes)

**Files created:** `components/admin/MobileNav.tsx`, `components/admin/OfflineIndicator.tsx`, `public/locales/am.json` (Amharic translations), `public/locales/en.json` (English translations)

---

## Phase 20 — Polish, Performance & Launch

**Goal**: Final polish. Make everything feel premium. Optimize for speed. Prepare for production.

**Duration**: 3–5 days

### What gets done

**Animations & transitions:**
- Page transitions: smooth fade-in on route changes (framer-motion)
- Card entrance animations: staggered fade-in-up on dashboard load
- Number counting animation on stat cards (count up from 0)
- Smooth modal open/close (scale + fade)
- Toast slide-in from top-right
- Order status change animation (brief color pulse on the card)
- Cart add animation (item flies to cart icon)
- Pull-to-refresh on mobile lists

**Performance optimization:**
- **Backend:**
  - Add MongoDB indexes:
    ```
    Order: { branchId: 1, status: 1, createdAt: -1 }
    Order: { waiterId: 1, status: 1 }
    Food: { branchId: 1, isAvailable: 1, categoryId: 1 }
    InventoryItem: { branchId: 1, currentQuantity: 1 }
    ```
  - Add response compression (`compression` middleware)
  - Add `If-None-Match` / `ETag` for public menu endpoints
  - Use `.lean()` on all read queries
  - Pagination on all list endpoints

- **Frontend:**
  - `<Image>` component for all food images (Next.js optimization)
  - Lazy load below-fold content
  - React-query stale-while-revalidate for instant UI
  - Code split heavy components (charts, PDF generation)
  - Font optimization (`next/font`)
  - Preload critical resources

**Error handling polish:**
- Beautiful error pages (404, 500) with illustrations
- Inline error states on each section (not just global error boundary)
- Retry buttons on failed API calls
- Graceful degradation when SSE is disconnected

**Empty states:**
- Every list view has a beautiful empty state:
  - No orders yet → illustration + "Orders will appear here"
  - No inventory items → illustration + "Add your first inventory item"
  - No promotions → illustration + "Create your first promotion"

**Loading states:**
- Skeleton loaders on every page (shimmer animation)
- Loading spinners on buttons during operations
- Optimistic UI updates (show the change immediately, revert if API fails)

**Testing:**
- Backend: expand test suite to cover order lifecycle, shift management, inventory deduction
- Frontend: add Vitest for component tests
- Manual QA: test every flow end-to-end on tablet (waiter/cashier device)

**Production config:**
- `NODE_ENV=production` settings
- Security headers
- CORS origin allowlist
- Error responses hide stack traces
- `.env.example` with all variables documented

**Documentation:**
- Update README with setup instructions
- API endpoint documentation (can auto-generate from routes)
- Database schema diagram

**Launch checklist:**
- [ ] All 20 phases completed
- [ ] All known bugs fixed
- [ ] No dead code or unused imports
- [ ] All tests passing
- [ ] Mobile responsive on tablet (10") and phone
- [ ] Amharic translations complete
- [ ] All SSE connections stable with auto-reconnect
- [ ] All forms validate properly
- [ ] All error states handled gracefully
- [ ] All empty states have helpful content
- [ ] Performance: API < 200ms, page load < 2s
- [ ] Security: no vulnerabilities, no secrets in code
- [ ] CORS configured for production domain
- [ ] MongoDB indexes created
- [ ] Cloudinary configured for production

---

## Cross-Phase Integration Map

```
Phase 1 (Foundation Fix)
  │
  ├──► Phase 2 (Design System)
  │      │
  │      ├──► Phase 3 (Dashboard)
  │      │      └── uses Phase 9 (SSE for live data)
  │      │
  │      ├──► Phase 5 (Customer Menu)
  │      │
  │      └──► Phase 6 (Tables)
  │             └── uses Phase 9 (SSE for real-time)
  │
  ├──► Phase 4 (Waiter Workflow)
  │      ├──► Phase 6 (Tables)
  │      ├──► Phase 8 (Order History)
  │      └──► Phase 9 (Notifications)
  │
  ├──► Phase 7 (Cashier POS)
  │      ├──► Phase 17 (Settlement)
  │      └── uses Phase 9 (SSE for live orders)
  │
  ├──► Phase 10 (Reports)
  │      └── uses Phase 12 (Expenses) data
  │
  ├──► Phase 11 (Inventory)
  │      └──► Phase 12 (Purchases/Expenses)
  │
  ├──► Phase 13 (Promotions)
  │      └──► Phase 5 (Customer Menu shows promos)
  │
  ├──► Phase 14 (Staff)
  │
  ├──► Phase 15 (Settings)
  │      └──► Phase 2 (branding affects design system)
  │
  ├──► Phase 16 (Multi-Branch)
  │      └── uses Phase 3 (consolidated dashboard)
  │
  ├──► Phase 18 (Export/Print)
  │      └── uses Phase 10 (reports data)
  │
  └──► Phase 19 (Mobile/i18n)
         └──► Phase 20 (Final Polish)
```

**Parallel development tracks:**
1. **Track A (Core UX):** 1 → 2 → 3 → 6 → 9 → 20
2. **Track B (Orders):** 1 → 4 → 8 → 18
3. **Track C (Customer):** 1 → 2 → 5 → 13
4. **Track D (Finance):** 1 → 7 → 10 → 12 → 17
5. **Track E (Operations):** 1 → 11 → 14 → 15 → 16

---

*This plan is designed for an Ethiopian restaurant context where the waiter is the bridge between the digital system and the physical kitchen. Every phase focuses on making the existing features more beautiful, faster, and more useful — not adding features that don't fit the reality of how the restaurant operates.*
