# Deployment Guide — Digital Menu System (Free Tier)

End-to-end guide to deploy a **live demo / MVP instance** of the Digital Menu
System on free platforms, forever (no trial credits, no card required for the
primary path).

---

## 0. What this app needs to run (recap)

| Piece | Tech | Why it matters for hosting |
|---|---|---|
| Backend API | Express 5 + TypeScript, port `5001` | Needs a **persistent Node process** — SSE pushes + Mongo sessions |
| Admin real-time | fetch-streaming SSE (`/api/admin/events`) | **Cannot be serverless** (Vercel/Netlify functions would time out). Must be a long-running host |
| Frontend | Next.js 16 (App Router), React 19 | Standard Next deployment (server-rendered customer menu) |
| Database | MongoDB via Mongoose | Atlas free cluster |
| Images / QR PNGs | Cloudinary (multer storage) | Cloudinary free account; optional but recommended |

**Golden rule:** the backend must run on a *constant-process* host
(Render/Koyeb/container VPS/acorn), **never** a serverless platform. The
frontend can happily live on Vercel.

---

## 1. Recommended architecture (what we're building)

```
Customer (phone w/ QR)  ──►  Frontend  https://demo-menu-xxxx.vercel.app
 Admin (browser)        ──►    │  NEXT_PUBLIC_API_URL
                                ▼
                       Backend https://demo-menu-api.onrender.com   (Express, SSE)
                                │ MONGODB_URI
                                ▼
                       MongoDB Atlas M0  (free 512 MB)   +   Cloudinary (images/QR)
```

| Component | Free platform | URL shape | Warmth |
|---|---|---|---|
| Frontend | **Vercel** (Hobby) | `https://<app>.vercel.app` | Always on |
| Backend | **Render** (Free web service) | `https://<api>.onrender.com` | Sleeps after 15 min idle → cold start ~40–60 s |
| Database | **MongoDB Atlas** (M0) | `mongodb+srv://` | Always on |
| Images/QR | **Cloudinary** (Free 25 credits/mo) | `res.cloudinary.com` | Always on |
| Keep-warm | **GitHub Actions cron** | pings `/api/health` | keeps backend awake |

> The only real weak point of the free stack is Render's 15-minute idle spin-down.
> The GitHub Actions keep-alive below fixes it. Treat cold starts as a demo-only
> acceptable hiccup.

---

## 2. Prerequisites (each is free, none needs a card)

1. **GitHub** account (repo) — for CI + keep-warm cron.
2. **MongoDB Atlas** — M0 shared cluster (free, no card, **not** the 30-day
   Postgres trap on Render; Atlas M0 is permanent).
3. **Vercel** account — Hobby (free, personal use).
4. **Render** account — free workspace.
5. **Cloudinary** account — free plan.
6. Local machine with **Node >= 20** (repo pins Node 22 via `mise.toml`) and npm.

---

## 3. Step 1 — MongoDB Atlas

1. Sign up / log in at cloud.mongodb.com → **Create Cluster** → **M0 (free)**,
   provider AWS + a nearby region → create.
2. Under **Database Access**: add a DB user with read/write on this cluster.
   Save the username/password.
3. Under **Network Access**: `Allow access from anywhere` (`0.0.0.0/0`) — fine
   for a demo (Render's egress IPs vary).
4. Click **Connect → Drivers** and copy the connection string:
   `mongodb+srv://<user>:<pass>@<cluster>.mongodb.net/`
5. **Important:** your deployed backend DB must match the app's demo DB name —
   the seed script targets the database `digital_menu_demo`. We therefore append
   the db name to the URI: `...mongodb.net/digital_menu_demo` (see Step 3.2).

> M0 has **no automated backups**. For a demo that's fine; export with
> `mongodump` before any big change.

---

## 4. Step 2 — Cloudinary (optional but recommended)

1. Sign up at cloudinary.com (free plan, no card).
2. Dashboard shows `Cloud name`, `API Key`, and `API Secret`.
3. Without these, admin **image uploads and QR-code generation fail silently**
   (everything else — menus, orders, cashier — works fine). For a full-feature
   demo, configure them.

---

## 5. Step 3 — Prepare & seed the backend locally

The repo seeds demo data (org "Bella Italia Group" + branches +
users + foods) into `digital_menu_demo`.

```bash
cd backend
npm ci
cp .env.example .env
```

Edit `backend/.env`:

```env
PORT=5001
MONGODB_URI=mongodb+srv://<user>:<pass>@<cluster>.mongodb.net/digital_menu_demo
JWT_SECRET=<generate a long random string, e.g. openssl rand -hex 32>
CORS_ORIGINS=            # set to the real FE origin later (or blank for demo)
CLOUDINARY_CLOUD_NAME=...
CLOUDINARY_API_KEY=...
CLOUDINARY_API_SECRET=...
```

Seed the demo database and create the Phase-20 compound indexes **once**,
pointing at the Atlas cluster:

```bash
npm run seed:demo        # creates org / branches / users / menus / orders
npm run db:indexes       # idempotent createIndexes on production cluster
```

Verify the build/tests are green before deploying:

```bash
npm run build && npm test
```

**Demo account** (created by the seed, used to log into the admin dashboard):

| Email | Password | Role |
|---|---|---|
| `owner@demo.com` | `password123` | OWNER |
| `manager@demo.com` | `password123` | MANAGER |
| `cashier@demo.com` | `password123` | CASHIER |
| `waiter@demo.com` | `password123` | WAITER |

> One instance = one restaurant's data. Since this codebase is multi-branch,
> the same deploy can demo several branches of one org. Change passwords the
> first time you log in.

---

## 6. Step 4 — Deploy the backend to Render (Free)

1. render.com → **New → Web Service** → connect GitHub → pick repo.
2. **Root Directory:** `backend`
3. **Environment:** Node
4. **Build Command:** `npm ci && npm run build`
5. **Start Command:** `npm start`  (runs `node dist/server.js`)
6. **Plan:** Free
7. Add the **Environment Variables** (same values as `.env`; Render sets
   `PORT` and `NODE_ENV=production` for you automatically):

   | Key | Value |
   |---|---|
   | `MONGODB_URI` | `mongodb+srv://...mongodb.net/digital_menu_demo` |
   | `JWT_SECRET` | long random string |
   | `CORS_ORIGINS` | your Vercel origin once frontend exists, or leave blank |
   | `CLOUDINARY_CLOUD_NAME` / `_API_KEY` / `_API_SECRET` | your Cloudinary values |
   | `NODE_ENV` | (set by Render) |

8. Deploy. When live you get `https://digital-menu-api.onrender.com`.
9. Smoke test:

```bash
curl https://digital-menu-api.onrender.com/api/health     # -> 200
curl "https://digital-menu-api.onrender.com/api/menu/categories?branchId=<a-seed-branch-id>"
```

> **Cold starts:** Render free sleeps after 15 min idle and takes ~40–60 s to
> wake. The keep-alive in Step 6 fixes this. Also note: a fully-woken instance
> uses ~720 h/mo, just under the free 750 instance-hours — **do not** run the
> frontend on Render too, or you'll blow the monthly hour budget (frontend goes
> on Vercel for this exact reason).

---

## 7. Step 5 — Keep the backend awake (free)

Two options, pick one:

**A. GitHub Actions cron (recommended, uses repo's free Actions minutes)**
Create `.github/workflows/keep-wake.yml`:

```yaml
name: keep-api-awake
on:
  schedule:
    - cron: '*/12 * * * *'   # every 12 minutes -> inside Render's 15-min window
  workflow_dispatch:
jobs:
  ping:
    runs-on: ubuntu-latest
    steps:
      - name: Ping Render API
        run: curl -fsS https://digital-menu-api.onrender.com/api/health >/dev/null
```

**B. UptimeRobot (no Actions minutes used)**
Free monitor on `https://digital-menu-api.onrender.com/api/health`, interval
`5 min`, method GET, keyword `"ok"`. UptimeRobot already runs 24/7.

---

## 8. Step 6 — Deploy the frontend to Vercel (Free)

1. vercel.com → **New Project** → import the GitHub repo.
2. **Root Directory:** `frontend`   (repo also contains `backend/`)
3. Framework preset: **Next.js** (auto-detected). Build `npm run build`.
4. Add environment variable for the **build/runtime**:

   | Key | Value |
   |---|---|
   | `NEXT_PUBLIC_API_URL` | `https://digital-menu-api.onrender.com` |

   > ⚠️ This is the #1 footgun: if left unset, the app defaults to
   > `http://localhost:5001` and — because `lib/api/client.ts` rewrites
   > "localhost" to the current hostname — browser calls would hit
   > `https://<your>.vercel.app:443` and 404/506. Always set it to the Render URL.

5. Deploy → you get `https://digital-menu-frontend.vercel.app`.

**Optional hardening on Vercel:**
- Add the Vercel origin to `CORS_ORIGINS` on Render (e.g.
  `https://digital-menu-frontend.vercel.app`).
- Image host rules already include `res.cloudinary.com` and
  `images.unsplash.com` in `frontend/next.config.ts`. If admin uploads ever
  come from another host, add it to `images.remotePatterns` and redeploy.
- Watch **Fluid Compute CPU-hours** (Hobby: 4 CPU-h/mo). Fine for a demo; if
  the customer menu's SSR `no-store` fetches get heavy, the keep-alive +
  an `export const revalidate` on the menu page would slash usage.

---

## 9. Step 7 — Enable admin features

### CORS
In Render → backend → Environment → set `CORS_ORIGINS` to
`https://digital-menu-frontend.vercel.app` (comma-separate extra origins).
Deploy to apply.

### QR code + Branch URL
1. Log in at `https://digital-menu-frontend.vercel.app/admin` with
   `owner@demo.com` / `password123`.
2. Admin → Branches → note each branch's `_id` (also visible in Mongo).
3. Customer menu URL pattern:
   `https://digital-menu-frontend.vercel.app/?branch=<branchId>&table=<n>`
4. Admin → QR → generate a QR for that URL → print it for tables.
5. The system records `QR_SCAN` / `FOOD_VIEW` analytics on the customer page.

### Real-time
With the admin dashboard open, place a customer order (or call the waiter) from
your phone; the seeded SSE stream (`/api/admin/events`) should toast and refresh
the dashboard instantly.

---

## 10. Verification checklist (free-tier variant of `docs/launch-checklist.md`)

- [ ] `curl https://<api>.onrender.com/api/health` → 200
- [ ] `curl https://<api>.onrender.com/api/menu/restaurant?branchId=<seed-id>` → 200 + JSON
- [ ] Malformed branchId (not 24-hex) → 200 graceful (no 500)
- [ ] `https://<frontend>.vercel.app/?branch=<id>&table=1` renders menu
- [ ] Walk through: add item → cart → checkout → tracking code → PDF receipt
- [ ] `owner@demo.com` logs into `/admin`; tables/orders/cashier load
- [ ] Admin image upload and QR generation succeed (Cloudinary wired)
- [ ] Phone on the same Wi-Fi (or cellular) opens the same URLs — no `localhost`
- [ ] Leave it idle 20+ min → the cron wakes it → page still loads (cold start ok)

---

## 11. Known free-tier caveats (be honest with the customer)

1. **Render sleep/wake** — first request after idle waits ~40–60 s. Demo to a
   restaurant with the dashboard already open, or rely on the keep-alive.
2. **Vercel Hobby** is personal/non-commercial; **Render free** and **Atlas M0**
   are "free forever" but shared compute. This stack is for *demos and previews*,
   not production restaurants.
3. **No Atlas backups**, **no Render disk persistence**, **no SLA**. Back up
   with `mongodump` before reseeding.
4. **Cloudinary 25 credits/month** — a handful of image transformations/QR
   uploads per month. Enough for a small demo; a busy menu with lots of photo
   edits will exhaust credits (then uploads start erroring).
5. **SSE token ride-along** — `admin_token` travels in a query string/header to
   the SSE stream (known issue, see `PROJECT_ANALYSIS.md` §8). Acceptable for a
   demo; move to short-lived tokens/cookies for any paying deployment.
6. **`password123` demo users** — change passwords immediately after first login.

---

## 12. Alternative: all-in-one always-on (no cold starts)

If the Render spin-down is unacceptable:

- **Northflank (free Developer plan)** — 2 always-on services (one for backend,
  one for Next.js frontend) + a free database + free cron, **no card, no cold
  starts**. Best frictionless "always warm" option. Build = `npm ci && npm run
  build`, start = `npm start` (backend) / `next start` (frontend).
- **Koyeb (1 free service, 512 MB, always-on)** — perfect for the *backend*
  (never sleeps, SSE stays alive); needs a card on signup. Pair with Vercel FE.
- **Oracle Cloud Always Free ARM VM** — a real 4-core/24 GB Linux box. Free and
  permanent, but requires a card for identity and manual server administration
  (Nginx, PM2, Mongo, Node). Best "real server" feel, most setup work.

Any of these removes the keep-alive step entirely.

---

## 13. When the customer pays later

Move out of free tiers, in order of importance:

1. Atlas M0 → **M10/M20** (backups, dedicated, more IOPS) — or self-hosted Mongo.
2. Render free → a $7/mo non-sleeping service or a $5 VPS behind Nginx; Wire
   the SSE `X-Accel-Buffering: no` header (already emitted) for proxy safety.
3. Vercel → Pro or move the Next app onto the same VPS/Vercel as needed.
4. Hardening: rotate `JWT_SECRET`, enforce HTTPS (free certs), move auth token
   out of localStorage/SSE URL, enable Cloudinary paid tier if image-heavy.