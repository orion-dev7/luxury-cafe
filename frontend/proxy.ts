import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

/**
 * Known admin pages. Anything else under /admin/* is an old or invalid URL and
 * must return a real HTTP 404 status (not a client-side redirect or a streamed
 * soft-404 from the catch-all route).
 */
const KNOWN_ADMIN_ROUTES = new Set([
  "/admin",
  "/admin/login",
  "/admin/orders",
  "/admin/payments",
  "/admin/tables",
  "/admin/notifications",
  "/admin/categories",
  "/admin/foods",
  "/admin/reports",
  "/admin/branches",
  "/admin/staff",
  "/admin/settings",
]);

const NOT_FOUND_HTML = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta name="robots" content="noindex" />
    <title>Page not found — Luxury Café</title>
    <style>
      :root { color-scheme: light; }
      body {
        margin: 0;
        min-height: 100vh;
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 24px;
        background: #faf8f4;
        color: #231f1a;
        font-family: ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif;
        text-align: center;
      }
      .card {
        max-width: 420px;
        background: #ffffff;
        border: 1px solid #e7e1d8;
        border-radius: 20px;
        padding: 32px 28px;
        box-shadow: 0 8px 24px rgba(35, 31, 26, 0.06);
      }
      .badge {
        width: 56px;
        height: 56px;
        margin: 0 auto 16px;
        border-radius: 16px;
        background: #fdf3dc;
        color: #b7791f;
        display: flex;
        align-items: center;
        justify-content: center;
        font-size: 26px;
        font-weight: 800;
      }
      h1 { margin: 0; font-size: 20px; letter-spacing: -0.02em; }
      p { margin: 10px 0 0; font-size: 13px; line-height: 1.6; color: #6f675c; }
      a {
        display: inline-block;
        margin-top: 22px;
        padding: 10px 18px;
        border-radius: 12px;
        background: #231f1a;
        color: #ffffff;
        font-size: 13px;
        font-weight: 600;
        text-decoration: none;
      }
      a:hover { opacity: 0.9; }
    </style>
  </head>
  <body>
    <main class="card">
      <div class="badge" aria-hidden="true">404</div>
      <h1>Page not found</h1>
      <p>
        This admin page does not exist or has been removed. Head back to the
        dashboard to continue.
      </p>
      <a href="/admin">Back to Dashboard</a>
    </main>
  </body>
</html>`;

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const normalized =
    pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;

  if (KNOWN_ADMIN_ROUTES.has(normalized)) {
    return NextResponse.next();
  }

  return new NextResponse(NOT_FOUND_HTML, {
    status: 404,
    headers: {
      "content-type": "text/html; charset=utf-8",
      "x-robots-tag": "noindex",
    },
  });
}

export const config = {
  matcher: ["/admin", "/admin/:path*"],
};
