# 10-Phase UI/UX Redesign Plan — Digital Menu

A visual-first plan: **no new features**. Every phase redesigns screens that already exist —
cleaner, more modern, more beautiful. Phase 1 keeps the demo-readiness list; Phases 2–10 are
pure look-and-feel + experience polish across customer UI and every admin role.

Design direction (the "vibe" we're enforcing everywhere):
- **Quiet, modern depth** — cards sit on elevation (soft shadows) instead of heavy borders; hairline dividers only.
- **Air & type** — generous spacing, one confident type scale, real hierarchy; tabular numbers for money.
- **Motion that means something** — short, consistent micro-interactions; nothing fidgety.
- **Color as meaning** — status/accent used sparingly; surfaces stay near-neutral so primary & accent pop.
- **Mobile-aware** — the kiosk is a tablet, admin is desktop + phone; every screen works at both.

---

## Phase 1 — Demo Readiness & Hygiene
*(existing `CLIENT_DEMO_PLAN.md` — keep as-is; includes the two role-lockout blockers)*

Fix blockers, reseed demo DB, verify tsc/lint/build, and one full browser run-through per role.

---

## Phase 2 — Design Language (fonts, color, spacing, shape, motion)

**Goal:** a shared visual grammar both halves of the app already use.

- **Typography rework:**
  - Choose and self-host one modern Latin family (e.g. Inter/Onest) + the existing Noto Sans Ethiopic for Amharic; define weights (500/600/700), tracking on labels/uppercase, and a single size scale (titles `text-2xl/3xl`, sections `text-lg/xl`, body `text-sm`, captions `text-xs`).
  - Money everywhere = **tabular numbers** (equal-width digits) so ETB columns align.
  - Kill inconsistent inline font sizing; no more mixing `text-[10px]`…`text-[18px]` randomly in the same screen.
- **Color system refine (globals.css `@theme`):**
  - Keep the warm surface neutrals + deep-blue primary + amber accent (brand colors already propagate via `BrandTheme`).
  - Tighten to a handful of *meaningful* colors: surface (subtle tier), primary/on-primary, accent, success/warning/danger, outline. Remove ad-hoc `rose-500`, `emerald-600`, `blue-50`, `indigo-50` status boxes scattered in admin → route them through status tokens.
  - Elevation = shadow, not borders: `shadow-sm/md/lg` tokens + `--surface-container(-lowest/low/high)` usage stays.
- **Shape & spacing:** standardize radii (cards `rounded-2xl`, buttons `rounded-xl`, chips `rounded-full`), spacing on the 4pt grid (no `px-3.5 py-2.5` orphans next to `p-5`), consistent max-width zoned layouts.
- **Motion spec:** one easing `cubic-bezier(.4,0,.2,1)`, durations `100/200/300ms`, hover/active/press micro-states; `prefers-reduced-motion` turns them off.

**Acceptance:** a consistent type size appears per element type; status colors are tokenized; money columns align; no visual double-borders.

---

## Phase 3 — Core Components, Redesigned (visual consistency)

**Goal:** every repeating element looks identical and, on its own, beautiful.

- **Button:** single hierarchy (primary = filled primary, secondary = surface with hairline border, ghost), consistent height (40/44px), radius, icon-left convention, press scale (`active:scale-[.98]`), focus ring token (never default browser outline).
- **Card:** no border — white/tinted surface + soft shadow + optional hover lift; consistent inner padding; image areas `aspect-[4/3]` rounded-top with zero corners showing.
- **Table:** redesign as clean row lists — no boxed grids; hairline `divide-y`, generous row height, right-aligned ETB columns, hover row tint, sticky header with backdrop blur.
- **Form controls:** one Input/Select style (surface bg, hairline border, focus ring, error state), toggle as elegant pill, chips/pills consistent with price/status badges.
- **Modal/Drawer:** rounded-3xl cards on a dimmed blur backdrop, spring enter, consistent header + footer pattern; mobile = bottom sheet.
- **Toast & notifications:** single toast component (glass surface, icon, undo where useful), slide-in, auto-dismiss, stacked.
- **Skeleton:** matches the final layout pixel-for-pixel (image blocks, text bars, shimmer), so loading never jumps.
- **Empty & error states:** friendly icon + one-liner + action; no raw red panels everywhere.

**Acceptance:** open any 5 admin pages — buttons, inputs, modals, tables all match; nothing uses a browser-default control.

---

## Phase 4 — Guest Menu Redesign (the wow screen)

- **Hero:** full-bleed banner with soft gradient overlay so text reads; restaurant name + tagline in clean type (not cramped); brand color accent line; sticky search + category pills that slide smoothly under scroll-spy.
- **Food cards:** bigger rounded images (hover zoom), price chip in brand color, badges reduced to 1–2 (popular/promo only) as tiny pills, availability dimmed not noisy; two-column grid on tablet.
- **Cart bar:** floating pill "View order · ETB 640" with count badge; cart slide-over with line items, steppers, clean totals (subtotal / VAT from real taxRate / total) — right-aligned tabular numbers.
- **Cart toast:** the framer-motion toast already exists — unify to the Phase 3 toast, same motion language.
- **Typography/Amharic:** mixed-script strings align naturally; font pairing handles Ethiopic; longer Amharic text wraps without overflow.

**Acceptance:** first 3 seconds of the kiosk = one beautiful screen (banner + pills + cards), not a wall of boxes.

---

## Phase 5 — Guest Flow Redesign (food → checkout → tracking → receipt)

- **Food detail:** clean hero image (rounded-3xl), key stats as a quiet meta row (prep time, dietary), description + Amharic, quantity stepper, big sticky "Add · ETB x" bar; remove lone/odd tiles.
- **Checkout:** collapse repeated cards — one order summary, one contact/table line, one payment method picker, one totals block; primary CTA persistent at bottom.
- **Order tracking:** keep the new stepper; lighten the chrome (fewer borders), larger step icons, add a subtle progress fill and per-step time; keep feedback/rating (stars) and the receipt download.
- **Receipt (PDF + QR):** clean printed typography, one accent band, aligned columns, brand name + QR already live — refine spacing so it prints like a real receipt.

**Acceptance:** the guest path reads as one continuous designed flow; no two cards look like different apps.

---

## Phase 6 — Admin Shell & Navigation Redesign

**Status:** largely done — soft-pill active nav + section headers, glass topbar with page context + live/offline pill + bell + language, restyled mobile bottom tab bar (icon-pill tint, safe-area), notification tokens, `--breakpoint-xs`. Pending polish: avatar chip in topbar, loading-skeleton sweep across pages.

- **Sidebar:** restyle as minimal modern navigation — grouped sections with tiny uppercase headers, icons at a consistent stroke weight, active item = soft primary pill (not jarring full-color), rounded-full hover states; branch switcher as one slim control.
- **Topbar:** hairline bottom border (or blur), left = page context, right = connection status dot, notifications bell, language toggle, avatar chip — consistent across all roles.
- **Mobile:** bottom tab bar restyled (same icons/label system, safe-area padding, active tint).
- **Content headers:** uniform pattern everywhere — title (h1, tight), subtitle caption, primary action on the right; kill duplicated headers/subtext guessing.
- **Status & queues:** connection banner, loading skeleton, empty states all use the same language as Phase 3.

**Acceptance:** navigating feels like one cohesive product; sidebar/bottom-nav count roles correctly (no 403 surprise screens).

---

## Phase 7 — Management Screens Redesign (dashboard, analytics, menu, settings, reports)

**Status:** in progress — Dashboard KPI strip polished (tabular ETB, tidy deltas), RevenueChart redesigned (no gridlines, gradient bars, peak highlight, dark ETB tooltip), order status pills + payment badges tokenized across orders/order-history/waiter panel, QR hub card restyled, foods/categories/promotions raw-color wipe (success/danger/accent tokens). Pending: settings suite layout, reports table chrome, remaining `-50/-600` color sweep on analytics/inventory/performance pages.

- **Dashboard (OWNER/MANAGER):** hero KPI strip (big numbers, tabular ETB, tidy deltas) → revenue chart → right column of simple cards (top items, low stock, live orders). Redesign RevenueChart: thin gridlines or none, gradient area fill, rounded bars, clean ETB tooltips.
- **Orders / order-history:** clean row lists (Phase 3 table), status as small colored dots + pills (tokenized, not `bg-amber-50`), filters as one inline toolbar, totals aligned.
- **Foods / categories / promotions / QR / staff / tables / inventory / expenses / purchases:** every list/grid/Card gets the Phase 3 pass (uniform paddings, chips, toggles, modals, empty states). QR hub cards restyled with brand-color QR preview on white cards.
- **Settings suite:** group into two-column form layouts with sticky save; consistent section cards; live preview (branding colors/logo) so edits feel immediate.
- **Reports:** unify table chrome + export buttons as one component; totals rows emphasized; print output clean (this is what clients usually screenshot).

**Acceptance:** screenshot any management page → it looks like a modern SaaS, not a dashboard kit.

---

## Phase 8 — Cashier & Waiter Screens Redesign

**Cashier (`/admin/cashier`):**
- Order queue as clean cards (status color edge, order#, table, items, total) — tap opens a pay sheet drawer.
- Pay sheet: itemized list, tender input with quick-cash chips, change-due standout (tab numbers), split/tip/void as quiet secondary controls; receipt preview styled like the Phase 5 receipt.
- Shift & settlement: two-column (open/close) card layout, expected-vs-counted variance row, handover timeline.
**Waiter (`/admin/tables`):**
- Floor as a beautiful status grid: colored soft tiles with table number + seat count + subtle occupancy bar; tap → order sheet (status stepper, items, totals).
- Service requests and ping toast reuse the same visual language; cash-held/remitted as small summary chips.

**Acceptance:** a cashier can run a full shift with only glanceable visuals; a waiter reads the floor instantly from color + shape, not text.

---

## Phase 9 — Motion, Feel & Polish Pass

- Micro-interactions on every interactive element (press states, hover lift, icon nudges) using the Phase 2 motion spec; nothing over-animated.
- Page transitions (light fade/slide) for customer pages; tab transitions for admin.
- Number transitions (count-up) on KPIs; animated connectors on the order stepper.
- Consistent focus order + visible focus rings; reduced-motion fully respected.
- Kill leftover rough edges: parallax top-band gap, odd lone tiles, toast/alert stragglers, hardcoded colors in customer components.

**Acceptance:** every click/tap responds with intent; browsing feels smooth (no jank, no layout shift).

---

## Phase 10 — Consistency Audit & Demo Showcase

- Screen-by-screen audit against a short checklist (type scale, token colors, radii, padding rhythm, no double borders, aligned money, empty/loading states).
- Contrast + a11y quick pass on the new palette; real-device checks (tablet kiosk, phone admin).
- Prepare 3 "before/after" hero screens for the client demo (menu kiosk → dashboard → cashier) as talking points.
- Keep `CLIENT_DEMO_PLAN.md` in sync (mark completed UI work so tomorrow's run-through uses the polished UI).

**Acceptance:** every screen in the app passes the checklist; demo flow showcases the redesign in the first 5 minutes.

---

## Notes
- Phase 2 tokens unlock everything else — start there after Phase 1 blockers.
- This plan **adds no features**; if a screen needs a feature to look right, it's called out separately, not assumed.
- One commit per phase → each phase is visually reviewable and revertable on its own.