# Digital Menu System — Phase 21–30: Polish & Hardening Roadmap

> **Context**: Phases 1–20 delivered a working MVP with verified features. The audit (see git history notes) found **backend/UI authorization drift** (the UI restricts roles, the backend over-exposes), a **cross-tenant analytics read**, a **public waiter-call that auto-created tables**, **no rate limiting / security headers**, **uncentered env config**, **`any`-heavy frontend lint debt**, and a few rough edges (QR generation for upscoped roles, settlement needing the caller's own shift, missing Purchases UI, stale pnpm artifacts, dual lockfiles).

> **Goal**: Make the platform *polished, secure, organized, and genuinely delightful* — for Owners, Managers, Cashiers, Waiters, and customers — ending with a release-ready, CI-verified build.

---

## Phase 21 — Security Hardening (backend)
- [x] Central role-permission matrix (`backend/src/config/permissions.ts`, single source of truth).
- [x] `authorize()` role gates on menu CRUD (foods/categories/promotions/settings) — reads stay open to all staff, **mutations are OWNER/MANAGER**.
- [x] QR routes fully OWNER/MANAGER + org/branch scoped reads.
- [x] Analytics: per-endpoint `authorize()` + `scopeToOrgAndBranch`, org-filtered reads. **Closes the cross-tenant leak.**
- [x] Order admin actions (bulk-cancel, split, void-approve, re-assign) locked to OWNER/MANAGER/CASHIER.
- [x] Public waiter-call **no longer auto-creates tables** (404 instead).
- [x] Public order GET strips customer PII.
- [x] `helmet` security headers + layered rate limiting (`authLimiter`, `publicPostLimiter`, `apiLimiter`).
- [x] Richer `/api/health` (uptime + DB state).
- [x] SSE auth: header/cookie-based client — fetch+ReadableStream uses `Authorization` header; `protect()` no longer accepts `?token=`; per-branch client cap + dead-socket pruning (commit `f126814`). No longer deferred.

## Phase 22 — Role & Tenancy Integrity
- [x] QR generation/delete work for scoped OWNER (branch passed from UI; org-verified delete; org-scoped list).
- [x] `settleWaiterCash` fallback — OWNER/MANAGER may settle into the branch's latest open shift.
- [x] AuthZ regression suite (`backend/src/tests/roleAuthz.test.ts`, 17 tests) covering every gate.
- [x] Frontend: render actionable "permission denied" surfaces instead of silent redirects — `AccessDenied` panel for known-but-forbidden routes + `admin:forbidden` event on 403 GETs (commit `8297181`).
- [x] Branch switcher: surface `x-branch-id` scoping visibly — `BranchSwitcher` for OWNER/MANAGER + static "Current Branch" pill for CASHIER/WAITER in the sidebar; `x-branch-id` header from `selectedBranchId` in the API client.

## Phase 23 — Config & Ops
- [x] Central validated env config (`backend/src/config/env.ts`, zod, fast-fail in prod).
- [x] Remove stale pnpm artifacts (dual lockfiles → clean npm-only story).
- [x] CI workflow (`.github/workflows/ci.yml`) — backend typecheck+tests on a real replica set, frontend lint/tests/build.
- [x] `engines` (`>=20`) + `packageManager` pins in both packages (commit `a9ebd52`).
- [x] Structured request logging + request-id header — `requestLogger` emits one JSON line per request (level, requestId, method, url, status, durationMs, ip); replies echo `x-request-id`; silenced in `NODE_ENV=test` (commit `a9ebd52`).

## Phase 24 — Frontend Architecture & Quality
- [x] `app/not-found.tsx` (done, `313d5b2`) + global `app/error.tsx` (done, `313d5b2`); per-route `error.tsx` for every admin section added — shared `ErrorState` component (`components/shared/ErrorState.tsx`) used in all 19 admin section `error.tsx` files + existing `admin/error.tsx`, `foods/error.tsx`, `categories/error.tsx`.
- [x] Adopt shared design system (`components/shared/*`) in admin screens; kill bespoke drift — `LoadingSpinner`, `EmptyState`, `ErrorState`, `Button` adopted across all admin page-level loading/empty/error states and key components (CashierWorkspace, WalkInPOS, admin dashboard). Shared `Card` + `Badge` used in report primitives. Shared `Tabs` used in reports page.
- [x] Eliminate lint debt, including `no-explicit-any` — non-`no-explicit-any` debt cleared in `eaecfa6`; all 174 `no-explicit-any` eliminated in `0f1ce8b` (`lib/api/admin.ts` fully typed with local response contracts), leaving 0 errors / 0 warnings. Track counts in CI/policy to prevent regressions.
- [x] Route-level code-splitting (`next/dynamic`) for heavy admin pages — `WalkInPOS` lazy-loaded with `ssr:false` + loading fallback (own webpack chunk, `eaecfa6`); `jspdf`/`html-to-image` already loaded via in-line dynamic `import()`. `CashShiftModal` in `CashierWorkspace` now `next/dynamic` with `ssr:false`. Reports page uses `next/dynamic` for all 6 report components with `PageLoader` fallback.
- [x] `Loading`/`Error`/`Empty` state primitives used consistently across admin + customer — `LoadingSpinner` for all page-level loading states, `EmptyState` for empty states, `ErrorState` in all per-route error boundaries and inline error UI. Customer order tracking uses `LoadingSpinner`. Checkout uses design tokens.

## Phase 25 — Admin UX Polish
- [x] Optimistic order-status transitions (react-query optimistic updates + rollback) — shared `lib/optimisticOrders.ts` snaps/cancels/restores order queries (`adminOrders`, `myActiveOrders`, `adminActiveOrder`) and patches status/billRequested by id across paginated `{data,totalCount}`, raw-array, and single-order cache shapes. Wired into orders page (confirm/served/cooking/complete/cancel/bulk-cancel), waiter panel (submit/cooking/serve/bill/complete), order builder (submit/confirm/served/cooking/complete/cancel/requestBill), cashier (complete/cancel) with rollback on error + invalidate on settle.
- [x] Pull-to-refresh on mobile orders/tables — hand-rolled `PullToRefresh` (pointer:coarse gated, window touch handlers, ≥72px threshold, rotating/refreshing spinner, `overscroll` guard) wrapped around orders + tables pages, invalidating their query keys on release.
- [x] Keyboard shortcuts for cashier POS (numpad, quick actions) — `1/2/3` tab switch, `/` focuses order search, `Esc` closes topmost modal/deselects order; while a cash order is being checked out, numpad digits/`.`/Backspace edit cash-tendered and `Enter` completes payment (guarded by amount ≥ total).
- [x] Undo toast for destructive quick actions (remove item, void) — `Toast.tsx` gained an `action` button (longer 8s default duration, auto-dismiss); undo wired for item removal (re-add via `addItemToOrder` with qty/notes), quantity→0 removal, and WalkInPOS cart removal (cart re-add). Backend has no un-void endpoint, so void undo is limited to item re-add paths.
- [x] Empty-state illustrations & first-run onboarding hints per role — `EmptyState` gained an `illustration` tier (layered gradient/glyph) applied to tables/orders/cashier/WalkInPOS empties; new `OnboardingHint` (role-keyed steps, SSR-safe `useSyncExternalStore` + localStorage dismiss) rendered on each role's default landing route.

## Phase 26 — Customer UX Polish
- [x] Cart persistence (localStorage) so a refresh doesn't lose the order — already present: `CartContext` persists cart (`digital_menu_cart`), table, branch, and draft order + tracking code to localStorage and rehydrates on mount.
- [x] Menu category filter + search — already present: `CustomerMenu` supports full-text search (name/Amharic/description) + `CategoryPills` filter mode with availability-aware categories.
- [x] Image preloading for the first screen; skeleton shimmer on food cards — `FoodCard` had blur-up shimmer; now the first 4 food cards take `priority` (eager, high fetch priority) so the above-the-fold menu images load immediately; banner already `priority`.
- [x] Offline resilience: cached last-good menu + explicit connectivity banner — new `lib/menuCache.ts` persists the last good `{settings, categories, foods, promotions}` to localStorage; `CustomerMenu` falls back to the cache when offline (with a "showing saved menu" notice) and still renders content/banner/footer from cached settings. Global `OfflineIndicator` banner (via `useOnline`) already covers the explicit connectivity notice.

## Phase 27 — i18n & Localization
- [x] Amharic dictionary moved out of `LanguageContext.tsx` into `public/locales/{en,am}.json` (219 keys) — the static in-file dict is gone; the provider is now a thin wrapper over `lib/i18n.ts`.
- [x] Locale loader + fallback chain + `lang` attribute handling — `lib/i18n.ts` lazily fetches `/locales/{locale}.json` into an external store (same useSyncExternalStore pattern as before); fallback chain `am → en → untranslated key`, `en.json` serves as the English catalogue for the fallback; `<html lang>` stays in sync; hydration-safe (server snapshot renders `en`, client reconciles).
- [x] Date/currency/number formatting localized + admin string coverage for the Phase-28 surfaces — new `lib/format.ts` (`formatCurrency`/`formatNumber`/`formatDate`/`formatDateTime`) bound to the active locale and wired into all customer price/date displays (FoodCard, FoodDetail, CartBar, CartToast, SmartUpsellModal, checkout, order tracking, DigitalReceipt) and the new admin pages (purchases, activity, notifications) + settings (org/account/print profiles) + settings tabs. Legacy admin pages keep English-only strings; backfill those `t()` keys incrementally.

## Phase 28 — Missing Features UI
- [x] Purchases page (`/admin/purchases`) wired to existing OWNER/MANAGER API + inventory integration — pages + stats cards + create form + print/CSV export; purchase creation now also logs an activity entry.
- [x] Activity Log page (`/admin/activity`) reading `activityLogController` — new filtered/paginated org-wide endpoint + `adminActivityRoutes`.
- [x] Settings completeness: change-password UX, org profile, branch branding, print profiles — Account tab (change password already shipped), Organization tab (name/email/phone/website/currency), branch branding already covered by General/Branding tabs, and a new Print Profiles tab (paper width 58/80mm, header/footer, logo toggle, item-name language, kitchen copies, auto kitchen print) stored on `branch.settings.printProfile`.
- [x] Notification center: unread counts, mark-read-all, per-type filters.

## Phase 29 — Performance & Monitoring
- [x] Index audit (`createIndexes.ts`) for analytics/notifications/order-list hot paths — AnalyticsEvent got `{branchId,eventType,createdAt:-1}` + `{eventType,branchId,foodId}`; Order got `{trackingCode}` + `{waiterId,createdAt:-1}`; Notification got type-filter variants (`{role,branchId,type,isRead,createdAt:-1}`, `{userId,type,isRead,createdAt:-1}`); `createIndexes.ts` now registers all six indexed models (Order, Food, InventoryItem, ActivityLog, Notification, AnalyticsEvent).
- [x] N+1 pass on order list/history (lean projects, field-selected populates) — `getMyActiveOrders` and `getWaiterOrders` now `.lean()`; `bulkCancelOrders` frees tables with a single batched `Table.updateMany` instead of a per-order `findByIdAndUpdate` (list/export handlers already used lean + field-selected populates).
- [x] Public menu caching + cache headers; SSE auth hardening (token via short-lived cookie/header) — `getCompleteMenu` now serves a TTL in-memory cache (`MENU_CACHE_TTL_MS`, default 30s) with `Cache-Control: public, max-age`; SSE hard-hardening (header `Authorization`, no `?token=`, per-branch caps, dead-socket pruning) shipped earlier with `f126814` and the client connects via `fetch` + `ReadableStream` with the `Authorization` header.
- [x] Structured log middleware; optional error tracking hook — `requestLogger` (structured JSON + `x-request-id`) shipped in Phase 23 `a9ebd52`; new `utils/errorReporter.ts` emits one JSON line per unhandled error and fire-and-forgets a webhook POST when `ERROR_WEBHOOK_URL` is set (wired through `errorHandler`).

## Phase 30 — Testing, Docs & Release
- [x] Authorization matrix tests (shipped with P21/22).
- [x] Public API hardening tests: rate-limit (brute-force 429 via `authLimiter`), PII strip (public order GET returns no customer fields), no-auto-table (waiter-call 404) — all asserted in `roleAuthz.test.ts` (Public endpoint hardening + Rate limiting suites).
- [x] End-to-end smoke: full customer→kitchen→waiter→cashier journey — `mvp-flow.test.ts` (38 end-to-end assertions across 4 suites) walks login → branch+category+food+promo seeding → settings patch → complete public menu fetch → analytics event + dashboard aggregation.
- [x] README rewrite: stale duplicate `# Project Status` footer removed (single accurate block remains), stale from-plan "Current Stage: Phase 20" prose dropped; `docs/launch-checklist.md` refreshed to Phase 30 markers + Phase 29 perf notes.
- [x] Final gate: backend `tsc --noEmit` + `npm run build` clean; jest **38/38 green** (deterministic serial against CI Mongo, `--runInBand` + drop-on-connect); frontend `tsc --noEmit`, `npm run lint`, `vitest run`, `next build` all green. CI workflow added (`.github/workflows/ci.yml`): backend tsc/build/jest on a Mongo 7 service container, frontend tsc/lint/vitest/next-build.

---

## How to track
Each phase ships as one or more commits prefixed `phaseNN(...)`. A phase is "done" only when its verification bullets pass (tests/typecheck/build). Cross-cutting CI enforces build + tests on every push.