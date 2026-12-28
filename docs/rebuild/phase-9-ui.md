# Phase 9 — UI/UX overhaul: warm editorial Ethiopian-luxury

> **Status**: planned, not started.
> **Depends on**: Phases 0–8 complete (`d7b4aad`).
> **Renumbers**: the old "Phase 9 — Launch" becomes **Phase 10 — Launch**.

This phase implements every item agreed in the menu/dashboard UI audit. No kitchen
display mode (explicitly out of scope). Favorites are persistent (localStorage,
guest-friendly). Everything is trilingual (`en` / `am` / `om`).

---

## 1. Locked decisions

1. **Direction** — warm editorial Ethiopian-luxury:
   - parchment/cream surfaces, espresso ink, brass primary action, one restrained
     brand accent (coffee-cherry burgundy) for identity and active states.
   - semantic green / amber / deep red / slate reserved for meaning only.
2. **Typography**
   - **Display (Latin)**: Fraunces (variable serif — dish names, section titles, prices, admin KPI/page titles, brand mark).
   - **UI/body**: Plus Jakarta Sans (kept).
   - **Ethiopic body**: Noto Sans Ethiopic (already local).
   - **Ethiopic display**: Noto Serif Ethiopic (new local woff2, 400/700) paired with Fraunces.
   - All four are merged into global font stacks via `unicode-range`; no per-element
     `font-amharic` conditionals. `<html lang>` follows the active locale.
3. **Favorites** — persistent in `localStorage` (no customer accounts), shown on cards,
   item sheet, and detail page, with a Favorites filter.
4. **Trilingual** — customer and admin are fully `en` / `am` / `om`; no single-argument
   `t("...")` calls remain in product UI; admin gets a language switch.
5. **No kitchen display (KDS)** — not built in this phase.
6. **Everything else follows the audit recommendation**: modifiers/options, allergens,
   prep-time hints, pairings, order again, item sheet with deep-linkable page fallback,
   SSE-invalidated admin, deep links from feed/Telegram, urgency timers, sound toggle,
   payments side-by-side review, command palette, report presets, etc.
7. **Guardrails (unchanged)**
   - Strictly pay-first: unpaid orders never reach the kitchen/order board.
   - Server owns all pricing; VAT-inclusive 15%, no service charge; ETB.
   - Roles only `OWNER` / `ADMIN`; branches top-level with `User.branchIds[]`.
   - `publicToken` tracking; no Chapa/SantimPay; no customer accounts.
   - All existing tests stay green; new tests cover new pure logic and backend changes.

---

## 2. Design system specification

### 2.1 Tokens (`frontend/app/globals.css`)

| Role | Target |
|---|---|
| Surfaces | parchment `#FBF7F1`, lowest `#FFFDF9`, low `#F6F0E6`, container `#EFE7DA`, high `#E6DBCB`, highest `#DCCFBC` |
| Ink | on-surface espresso `#241A15`, muted `#6E5E53`, faint `#9A8A7E` |
| Outline | `#8A776A`, variant `#DED2C4` |
| Primary | brass ramp (base, light, container, on-primary, on-primary-container) — primary CTA buttons and key icons |
| Brand accent | coffee-cherry burgundy ramp — logo mark, active nav/pill, editorial accents |
| Semantics | success (deep green), warning (burnt amber), danger (brick red), info (slate blue) — each with container/on tokens |
| Radii | xs 2, sm 4, md 8, lg 12, xl 14, 2xl 18 (down from 24) |
| Elevation | hairline borders + 1–2 soft shadows; no shadow-on-every-card |
| Focus / selection | brass focus ring on ink/cream, visible on all interactive surfaces |

Exact hex values for each ramp are tuned during 9A with WCAG AA contrast checks
(4.5:1 body, 3:1 large/UI) before acceptance. Both light-on-dark and dark-on-light
usages must pass.

### 2.2 Typography

- `--font-display`: Fraunces → Noto Serif Ethiopic → Georgia → serif.
- `--font-sans`: Plus Jakarta Sans → Noto Sans Ethiopic → system-ui → sans-serif.
- Fraunces loaded via `next/font/google` (variable, `latin` subset) with `display: swap`.
- Noto Sans Ethiopic woff2 files stay in `frontend/public/fonts/`.
- Add `noto-serif-ethiopic-400.woff2` and `noto-serif-ethiopic-700.woff2` under the
  Ethiopic `unicode-range`; remove `.font-amharic` special-casing.
- Role rules: display serif for brand, dish names, section headings, prices (tabular
  lining figures), admin page/section titles, KPI values; sans for body, labels,
  buttons, forms, tables.
- Labels move from 10px uppercase tracked to 12–13px sentence case; uppercase reserved
  for small eyebrow labels only.

### 2.3 Motion

- One signature interaction: add-to-cart confirmation (count pop + toast).
- Standard transitions 160–220ms `--ease-smooth`; remove `whileHover={{ y: -4 }}` on every card.
- All new animation respects `prefers-reduced-motion`.

### 2.4 Branch color theming

- Keep `Branch.settings.primaryColor` / `secondaryColor` as inputs, but derive the
  **full token ramp** (`primary`, `primary-light`, `primary-container`, `on-primary`,
  `on-primary-container`, plus derived focus/selection) in `frontend/lib/theme.ts`
  (hex → OKLCH/HSL mix against parchment/ink, contrast-aware `on-*`).
- Apply as inline CSS variables on the menu root; update `<meta name="theme-color">`.
- Invalid input falls back to the brand default; unit tests cover light/dark inputs
  and contrast.

### 2.5 Unified status tones (`frontend/lib/labels.ts`)

Single `StatusMeta` map `{ label: LocalizedLabel; tone: "neutral" | "info" | "warning" | "success" | "danger" }`
rendered by one `<StatusBadge tone=...>` primitive:

- **Order**: `PAID` info · `PREPARING` warning · `READY` success · `OUT_FOR_DELIVERY` info · `COMPLETED` neutral · `CANCELLED` danger.
- **Payment**: `UNPAID` neutral · `SUBMITTED` / `VERIFYING` info · `NEEDS_REVIEW` / `NEEDS_PROOF` warning · `PAID` success · `FAILED` danger · `REFUNDED` neutral.
- **Verify.ET**: `VERIFIED` success · `PENDING` info · `NOT_FOUND` / `MISMATCH` / `ERROR` danger.
- Urgency/stall is a separate amber→red ring/badge, never a new status color.
- Delete every page-local `STATUS_STYLES` / `PAYMENT_STYLES` map.

---

## 3. Work packages

Estimates assume one developer. Each package ends green (`lint`, `tsc`, `test`, `build`,
backend build + pure Jest suites). Backend 9F-1 lands alongside 9A so option-aware UI
can be built once in 9B/9C.

### 9A — Design foundations & shared primitives (2 days)

1. Rewrite design tokens in `frontend/app/globals.css` (§2.1–2.3); update `layout.tsx`
   `themeColor` and font wiring; add Noto Serif Ethiopic files.
2. Sync `<html lang>` from `LanguageContext` (effect on mount/change, `ltr`); remove
   all `language === "am" ? "font-amharic" : ""` conditionals.
3. Add `frontend/lib/theme.ts` branch-color derivation + tests; wire into `CustomerMenu`
   root style and dynamic `theme-color`.
4. Shared primitives in `frontend/components/shared/`:
   - `StatusBadge` (tone API) + `lib/labels.ts` status metadata.
   - `Sheet` (bottom sheet mobile / side drawer desktop, focus trap, ESC, scroll lock).
   - `Skeleton` variants; `SegmentedControl`; `IconButton`; `SectionTitle`; improved
     `EmptyState` with retry/clear slots; token-aligned `Button`, `Chip`, `Modal`.
5. I18n repair: fix missing `t()` arguments (e.g. `"No Image Available"`), add a
   frontend test that fails on single-argument `t("...")` in product components, and
   add any missing `am`/`om` strings.
6. Test: token/theme tests, labels tests; visual pass across all existing screens.

**Acceptance**: every existing screen renders with the new system; AA contrast verified
for token pairs; `html lang` changes with locale; no local status style maps remain;
frontend tests include trilingual argument check.

### 9B — Customer menu experience (5 days)

1. **Compact sticky header** replacing the tall parallax hero: brand strip, branch name,
   open/closed pill, table number pill, language switcher, branch switcher. Food visible
   in the first mobile viewport.
2. **Branch switcher** in header: localized branch name (current language primary,
   no tri-lingual clutter), area, open status, distance-free list; switching with items
   in cart asks to clear/keep decision (single-branch cart).
3. **Branch picker (home)** cleaned: current-language name primary, address/open status
   secondary, one card per branch, compact editorial layout.
4. **Category rail**: single-row horizontal scroll, sticky under header, scroll-spy
   sections with serif headings (and optional category description); tapping scrolls,
   scrolling updates active pill, active pill auto-centers, "All" resets; no wrapped rows.
5. **Menu layout & density**: featured "Chef's picks / Popular" editorial row (large
   photography, 2–3 dishes); regular grid = compact horizontal cards on mobile
   (square image left, text + add right) and 2–3 column cards from tablet/desktop
   with square images; name, one-line description, price, limited badges, quick add.
6. **Quick-add & sold-out**: add 1 with aria-live confirmation; foods with options open
   the item sheet instead; sold-out/not-available cards dimmed with explicit label;
   base price shows "From" when option deltas can raise it; respects closed state.
7. **Search**: matches name/description/category across all three language fields
   (case-insensitive, diacritic-safe), shows query echo + clear button + result count,
   highlights matches; empty-query state offers popular dishes/categories; no-results
   state with clear; `?q=` synced.
8. **Closed / not-accepting state**: browsing allowed; add/quick-add disabled; banner
   shows opening hours and next opening time; existing cart shows a warning if branch
   closes; no doomed checkout.
9. **Item sheet + deep-linkable detail**:
   - `FoodItemSheet` opened from cards; URL synced (`?item=<foodId>` or route) and
     `/food/[foodId]` remains the shareable SSR fallback page with the same content.
   - Responsive hero capped (~40vh mobile / 16:9 desktop), one status row, quantity
     stepper, localized image placeholder, share (`navigator.share` → clipboard
     fallback + toast), single sticky add bar (no stacked bars).
   - Options UI (9F), dietary/allergen panel, prep-time chip, "Goes well with".
   - Remove duplicate availability tiles/badges and the local-only heart.
10. **Persistent favorites**: `useFavorites` hook backed by `localStorage`
    (`{branchId, foodId}` map, versioned, stale-safe), heart toggle on card + sheet +
    detail, Favorites filter pill/rail, trilingual labels; persists reload.
11. **Cart sheet**: opened from the single bottom cart bar; line items with selected
    options, qty steppers, remove, item notes, subtotal + VAT-inclusive note, upsell
    chips ("Add a drink/dessert" from popular/chef picks not in cart — items with
    options open sheet), checkout CTA; empty state; accessible focus trap.
12. **States & polish**: menu skeleton cards; retry on load error; offline banner
    preserved; install prompt timing never overlaps cart bar; minimal footer
    (branch contact, hours, socials only); menu cache works with the extended payload.

**Acceptance**: mobile first viewport shows at least 2 dishes after the header; category
rail is one row with working scroll-spy; quick-add works; closed branch cannot add;
item sheet + direct `/food/[id]` both work and deep-link; favorites persist; cart sheet
edits quantities/notes; all states localized.

### 9C — Cart, checkout, payment & order tracking (4 days)

1. **Cart model**: line keys include sorted option IDs + notes; totals come from server
   quote; cart survives reload (existing persistence) and handles branch switch,
   sold-out, and price-change notices.
2. **Checkout redesign**:
   - Desktop two-column (form + sticky order summary); mobile single column with
     sticky total/CTA and collapsible summary.
   - Stepper reflecting the real flow: Cart → Details → Pay → Confirmed.
   - Order type as segmented cards (dine-in/pickup/delivery); table number for dine-in;
     delivery zone + address + landmark; phone formatting/mask; notes.
   - Inline validation: error under each field, focus first invalid field on submit,
     map server errors to fields/toast, no alert-style dead ends.
   - Branch contact (phone/address); VAT-inclusive total explanation; "what happens
     after you pay" preview.
3. **Payment step (`/order/[token]`)**:
   - Render only provider cards/step lists for accounts actually configured on the
     branch (default account first), not both Telebirr and CBE blindly.
   - Clear expected amount + order reference; copy buttons retained; provider-specific
     instructions; "I've paid" → verification form with accessible errors.
4. **Tracking**:
   - Stepper with highlighted current stage, plain-language next step per status,
     timestamp per completed stage (from order timestamps/status history exposed by
     public payload), delivery address/zone or pickup/table instructions, branch call
     button, receipt view + print.
   - Payment block: submitted → verifying → needs review → paid, with expected manual
     review copy, Verify.ET reason in plain language, and a clear "what to do next"
     (e.g. `NEEDS_PROOF` resubmission form).
   - **Order again**: prefills cart from the order, skipping unavailable items and
     warning about changed prices/options.
   - Adaptive polling: 3s while payment is active/early stage, 8s mid-order, 20s after
     completion; pause when tab hidden; refetch on focus/online; keep manual refresh.
     (No customer SSE required.)
5. **Edge states**: expired order, not found, offline, network error, payment rejected
   / needs proof, refunded, cancelled — each with a useful action.
6. **Tests**: validation/phone helpers, cart line-key/pricing helpers, localized copy
   checks; tracking payload tests on backend serializer if fields were added.

**Acceptance**: checkout is usable one-handed on mobile; only relevant payment methods
show; every form field has inline error; tracking explains exactly what is happening
and what happens next; order again works; polling backs off and stops when hidden.

### 9D — Admin command center, orders & payments (5 days)

1. **Backend dashboard comparison**: extend `GET /api/admin/dashboard` with comparison
   metrics (yesterday and/or same weekday last week: revenue, paid orders, avg ticket,
   pending review count) using Addis day boundaries; pure helper + tests.
2. **SSE-driven admin**: map SSE event types → React Query invalidation in
   `useAdminSSE` / `AdminShell`; remove `30_000` polling from dashboard, shell, and
   notifications refresh (keep a low-frequency safety refetch only); connection status
   already exists; sound toggle persisted in localStorage (mute/unmute, test chime) and
   respected by the existing chime.
3. **Dashboard "Today" command center**:
   - Needs-attention queue first: paid orders stalled in a stage (PAID > 5m, PREPARING
     > 15m, READY > 8m — constants), payments `NEEDS_REVIEW` / `SUBMITTED` aging,
     Verify.ET failures, with deep links to act.
   - Live orders snapshot with age timers and one-tap next status.
   - KPI cards (revenue, paid orders, average ticket, review queue) with today vs
     comparison delta; top items.
   - **Branch open/closed & accepting-orders one-tap switch** made prominent and
     clearly labeled (two distinct states).
   - Remove quick-link grid (duplicates sidebar); remove "Auto-refreshes every 30s";
     skeleton cards instead of centered spinner.
   - Topbar **notification bell**: recent in-app alerts from SSE + unread badge
     (localStorage last-seen) linking to `/admin/notifications`.
4. **Deep links**:
   - Live feed rows → `/admin/orders?order=<id>`; payments "view order" → same.
   - Orders page reads `?order=<id>` (plus existing filter params), opens the detail
     drawer, updates URL on open/close, browser back works.
   - Telegram "🧾 View" button points to `${ADMIN_BASE_URL}/admin/orders?order=<id>`
     (backend template/callback) with test.
5. **Order detail drawer** (desktop side drawer, mobile full-screen sheet) replacing
   modal-only: timeline, items + options, payment evidence, customer/delivery details,
   notes, inline next-status actions, cancel/refund/cash entry.
6. **Order urgency**: `OrderAge` component (tick each 30s), pure `orderUrgency(order, now)`
   helper with tests; escalating ring/badge; "No movement 10m" stall label; subtle
   new-order entrance animation; semantic tones only.
7. **Payments review redesign**:
   - Side-by-side comparison: expected default account name/number vs submitted bank,
     reference, amount, screenshot, sender/verified names.
   - Plain-language Verify.ET result: verified / amount mismatch / receiver mismatch /
     not found / provider error & timeout.
   - One primary action "Approve & send to kitchen"; secondary "Request new proof"
     and destructive one-click "Reject" (no reason prompt; decision audited).
   - Backend: additive `NEEDS_PROOF` payment status + `POST /api/admin/orders/:id/payment/request-proof`
     transition (attempt marked rejected with reason code; customer can resubmit from
     tracking; unpaid/not-kitchen invariant preserved; notifications/analytics treat as
     unpaid); tests for transitions.
   - Show decision audit (who/when) and whether cash was recorded; keep evidence card.
8. **Cash recording** one-click from payments row/detail and order detail (existing
   endpoint), confirm dialog, toast + invalidation.
9. **Skeletons** for all admin pages (`loading.tsx` + in-card), consistent error/empty
   states; admin typography/radius/shadow cleanup per design system.

**Acceptance**: admin updates live via SSE without polling; feed/Telegram/payment links
open the target order; stalled orders are visually obvious and sorted first; payment
review shows every decision input side by side and offers request-proof; cash recording
reachable from both payments and orders.

### 9E — Admin menu editor, settings, reports & operational polish (3 days)

1. **Menu editor fast ops**: inline available/sold-out toggle in the list (optimistic
   with rollback), drag reorder retained, duplicate item (`POST /api/admin/foods/:id/duplicate`
   with tests, inactive copy + "(copy)" suffix), "Preview menu" link to the branch menu,
   image reorder + set primary + delete; lightweight crop/aspect step before upload.
2. **Tri-lingual completeness**: per-item indicator for missing `am`/`om` name or
   description, incompleteness filter/count (non-blocking), cleaner language sections.
3. **Food editor extension** (from 9F): options/modifier builder, allergens, prep time,
   pairings picker, all trilingual and validated.
4. **Settings**:
   - Sound on/off + test chime; device-local "open receipt for printing on new paid
     order" toggle with browser-print note.
   - Print profile preview (sample receipt in selected language/paper width/header/
     footer/logo), plus branch TIN display.
5. **Reports**: presets Today / Yesterday / Last 7 days / This month / Custom; compare
   to previous period toggle (backend `compare` param returning previous-period totals);
   CSV export retained; charts restyled with new tokens; Addis day boundaries verified.
6. **Command palette** (Ctrl/Cmd+K): jump to admin pages, branches, foods, and search
   orders by number/phone; keyboard accessible; localized.
7. **Admin trilingual pass**: every admin string uses `t(en, am, om)`; language switch
   in `AdminShell`; dates/numbers via `getIntlLocale()`; shared status labels; no
   leftover English-only labels.
8. **Docs**: update `thingsyouhavetodo.md` for new settings and data fields.

**Acceptance**: manager can mark sold-out, duplicate, reorder, crop, and preview from
the menu list in seconds; all admin strings trilingual; reports presets/compare work;
command palette navigates; print preview matches printed receipt.

### 9F — Menu depth: modifiers, allergens, prep time, pairings (5 days)

**9F-1 Backend (lands with 9A, ~2 days)**

- `Food` additive fields:
  - `optionGroups[]`: `{ id, name, nameAm?, nameOm?, description?, descriptionAm?, descriptionOm?, required, minSelections, maxSelections, sortOrder, isActive, options[]: { id, name, nameAm?, nameOm?, priceDelta (>= 0), isDefault, isAvailable, sortOrder } }` with sane count/group/option limits.
  - `allergens[]`: enum (`NUTS`, `GLUTEN`, `DAIRY`, `EGGS`, `SOY`, `SESAME`, `FISH`, `SHELLFISH`), plus existing dietary flags kept.
  - `prepMinutes?`: integer 0–240.
  - `relatedFoodIds[]`: same-branch food refs (max 4), validated.
- `OrderItem` additive fields: `basePrice`, `optionsPrice`, `selectedOptions[]`
  snapshot `{ groupId, groupName/nameAm/nameOm, optionId, optionName/nameAm/nameOm, priceDelta }`.
  Legacy items without selections stay valid and serialize as before.
- `services/pricing.ts`: unit price = base + selected option deltas; validate required,
  min/max, availability, uniqueness, same food/branch; ignore any client-supplied
  prices; VAT-inclusive extraction on the final line total; reject tampered requests.
- Zod schemas for admin food writes and public order items; serializers expose options
  on public menu, public order, admin orders; receipts (`lib/receipt.ts`), print,
  Telegram, and admin detail include localized selected options.
- Admin endpoint `POST /api/admin/foods/:id/duplicate` (same branch, images retained,
  inactive copy).
- Public order payload exposes safe status timestamps / `statusHistory` for tracking.
- Tests: option validation, required/min/max, unavailable option, price tampering,
  VAT with options, legacy item compatibility, duplicate option, related-foods branch
  check, duplicate endpoint, serializer snapshots.

**9F-2 Admin editor (~1 day)** — option-group builder (add/remove/reorder groups and
options, tri-lingual names, required, min/max, delta, default, availability), allergen
checkboxes, prep minutes, related-food picker, live validation and completeness hints.

**9F-3 Customer (~2 days)**

- Item sheet/detail option controls: radio for single, checkbox groups with max count,
  required marker, disabled unavailable options, live price update, validation message.
- Cart line stores/display selected options; line key includes sorted option IDs;
  cart/checkout/order tracking/print/receipt show option names in active language.
- Allergen/dietary panel ("Contains: …" + cross-contact note) and prep-time chip.
- "Goes well with" carousel: curated `relatedFoodIds` first, fallback to popular/chef
  picks in same category; one-tap add only for option-free items, otherwise opens sheet.
- Order again restores selections when still valid, otherwise opens item for re-choice.

**Acceptance**: a customer can configure a dish end-to-end and the server rejects any
tampered/unknown option or price; options appear correctly in cart, tracking, admin
detail, Telegram, and printed receipt in all three languages; legacy orders render
unchanged; allergens/prep/pairings show on item sheet and admin can edit them.

### 9G — QA, accessibility, performance, trilingual & regression (2 days)

1. **Accessibility**: AA contrast for all token pairs + derived branch colors; keyboard
   path through header, category rail, item sheet, cart sheet, checkout, tracking,
   admin drawer, command palette; visible focus; aria-live for cart/toast/status;
   44px touch targets; labeled inputs + error associations; reduced-motion audit;
   single h1 per page; `lang` attribute correct.
2. **Performance**: font preload/subset, image sizes/priority on featured row, item
   sheet/cart/drawer code-split, no layout shift, mobile menu LCP under 2.5s simulated
   on throttled 3G; bundle size check.
3. **Trilingual audit**: automated `t()` argument test, manual pass over every customer
   and admin page in `en`/`am`/`om` including new item sheet/cart/checkout/admin/palette;
   Amharic + Oromo names render in the new serif/sans fonts; print/receipt language.
4. **Test suite**: run frontend lint/tsc/test/build; backend build + all pure Jest
   suites + new suites. Add frontend tests for theme derivation, status labels,
   favorites store, order urgency, cart line keys/option pricing, validation helpers,
   polling policy, i18n coverage.
5. **Regression checklist**: pay-first invariant; server pricing/VAT; publicToken
   scoping; role/branch scoping; SSE replay; webhook verification; Telegram HMAC
   callback + View deep link; outbox; PWA offline; 404 routes; print/receipt.
6. **Manual QA matrix**: mobile + desktop × `en`/`am`/`om` × dine-in/pickup/delivery ×
   open/closed × online/offline × payment verified/manual/needs-proof/rejected/cash/refund.
7. Update `README.md` / `thingsyouhavetodo.md` where UI settings/fields changed.

**Acceptance**: all checks green; no untranslated visible strings; pay-first and pricing
invariants covered by tests; a full day can be run from the redesigned admin and a
guest can complete an order on a phone in all three languages.

---

## 4. Backend / API change summary

| Area | Change | Additive? |
|---|---|---|
| `Food` model | `optionGroups`, `allergens`, `prepMinutes`, `relatedFoodIds` | yes, defaults empty |
| `OrderItem` model | `basePrice`, `optionsPrice`, `selectedOptions` snapshot | yes, optional |
| Pricing | option deltas + validation in `services/pricing.ts` | internal |
| Payment status | `NEEDS_PROOF` + `request-proof` admin transition + public payload/UI | additive enum + endpoint |
| Dashboard | comparison metrics (yesterday / same weekday) | additive response fields |
| Reports | `compare` param for previous-period totals | additive |
| Foods admin | `POST /api/admin/foods/:id/duplicate` | new endpoint |
| Public order | safe status timestamps/history + option snapshots | additive |
| Telegram | "View" button targets `/admin/orders?order=<id>` | template fix |
| Serializers/receipts | localized option lines, allergens display | additive |

No breaking API removals. Existing food/order documents remain valid; no backfill
required.

---

## 5. Sequencing & estimates

| Order | Package | Days |
|---|---|---|
| 1 | 9A foundations + 9F-1 backend in parallel | 2 (+2 backend) |
| 2 | 9B customer menu | 5 |
| 3 | 9C cart/checkout/payment/tracking | 4 |
| 4 | 9D admin command center/orders/payments | 5 |
| 5 | 9E admin editor/settings/reports/polish | 3 |
| 6 | 9F-2 + 9F-3 admin/customer menu depth | 3 |
| 7 | 9G QA/accessibility/perf/trilingual | 2 |
| **Total** | | **~26 working days** |

Each package is separately demoable and committed; no package may regress pay-first,
server pricing, trilingual coverage, or existing tests.

---

## 6. Done when

- The menu looks and feels like a warm, editorial Ethiopian-luxury café on every
  screen size and in all three languages — not a generic blue Tailwind app.
- A guest can find a dish, configure options, add to cart, edit the cart, check out
  with inline validation, pay only via configured methods, and follow a clear,
  timestamped tracking story.
- Favorites persist across reloads; the item sheet is fast and deep-linkable; closed
  branches cannot be added to; sold-out items are obvious; search works trilingually.
- Admin boots into a live "Today" command center driven by SSE: urgent orders and
  payments first, age timers and stall detection, deep links straight to the order
  from feed, payments, and Telegram, sound toggle, one-tap branch open/closed.
- Payments review compares expected vs submitted side by side with plain-language
  Verify.ET outcomes and approve / request-proof / reject actions; cash entry is one
  click away.
- Menu editing is fast (inline sold-out, duplicate, reorder, preview, crop), reports
  have presets/compare/export, command palette works, and admin is fully trilingual.
- Options/modifiers, allergens, prep time, and pairings work end-to-end with
  server-owned pricing and legacy-order compatibility.
- All tests, lint, typecheck, and production builds pass; no kitchen display exists.
