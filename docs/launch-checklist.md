# Launch Checklist — digital-menu-system (MVP)

Run top-to-bottom once at go-live. **Never point any of this at data you
cannot afford to lose.** Every Mongo step below is a *real* environment
(modify capacity planner: apply indexes to the **production** cluster, not
just the dev/isolated one you verified against).

## 0. Preflight (15 min)

- [ ] Backend + frontend build green on your machine:
      `backend: npm run build` · `frontend: npm run build`
- [ ] Tests pass:
      `backend: npm run test` · `frontend: npm test`
- [ ] Root README `Project Status` reflects the actual stage (Phase 20 done)
- [ ] `git log --oneline` — the last 3 commits are the Phase 19/20 fixes
      (order normalize, receipt crash, index slice). No stray in-progress
      commits.

## 1. Atlas

> These touch the real production cluster — that is the intended target for
> launch, not the isolated local Mongo you used for verification.

- [ ] `.env` has a **production** `MONGODB_URI` (a cluster you own, not the
      verification container's)
- [ ] `MONGODB_URI` points at the cluster, and the cluster is up
- [ ] Apply the phase-20 compound indexes **to the production cluster**:
      `npm run db:indexes` (idempotent; safe to re-run)

## 2. Backend deploy

- [ ] `PORT` matches your host mapping (default 5001 in repo)
- [ ] `CORS_ORIGINS` is set to your real FE origin(s) as a CSV
      (e.g. `https://menu.example.com,https://admin.example.com`)
- [ ] `JWT_SECRET` is a fresh, long, random value — not the repo default
- [ ] `NODE_ENV=production` — error handler then hides stack traces
      (stack exposure is dev-only by design)
- [ ] Dev-only middlewares off (no debug logging to prod)

## 3. API smoke (curl, no Atlas writes)

- [ ] `GET /api/health` → 200
- [ ] `GET /api/menu/restaurant?branchId=<valid>` → 200 + menu data
- [ ] `GET /api/orders/<ValidOrderId>` → 200 (tracking page path)
- [ ] A deliberately **malformed** `branchId` (not 24-hex) → **200** with
      graceful empty result, NOT a 500 (this was the Phase 19/20 SSR 500)

## 4. Frontend

- [ ] `NEXT_PUBLIC_API_URL` points at the deployed backend (not localhost)
- [ ] Font var actually applied — check `<html>` has
      `class="…--font-plus-jakarta…"` and no `font-sans` fallback visible
- [ ] `next dev` (or `npm run dev`) starts without SSR errors on `/` and
      `/order/:id` (the getServerSnapshot crash is gone)
- [ ] FE unit tests green: `frontend npm test`

## 5. Customer order lifecycle (full browser flow)

- [ ] Scan QR → menu loads
- [ ] Add item + place order → success receipt renders (DigitalReceipt no
      crash)
- [ ] Tracking page shows order with live status updates (SSE)
- [ ] Bad URL (malformed order id) → graceful, not 500

## 6. Notifications infra misc

- [ ] Waiter-call / service-request flow works (feeds the admin notification
      SSE)
- [ ] Notification SSE reconnects after a network blip (auto-reconnect)

## 7. Freeze + tag

- [ ] Stop the feature branch — create a release tag (`v1.0.0`) on `main`
- [ ] Tag pushed: `git push origin --tags`

## Post-ga

- [ ] Every item above re-run on the VPS/container you ship (they are the
      same checks, but one more time against the deploy target — the
      single most common way "works on my machine" dies)
