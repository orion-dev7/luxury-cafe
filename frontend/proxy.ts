import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

import {
  adminNotFoundLocale,
  renderAdminNotFoundHtml,
} from "@/lib/adminNotFound";

/**
 * Known admin pages. Anything else under /admin/* is an old or invalid URL and
 * must return a real HTTP 404 status (not a client-side redirect or a streamed
 * soft-404 from the catch-all route). The 404 page is localized from the
 * request's Accept-Language header (or an explicit ?lang= override).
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

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const normalized =
    pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;

  if (KNOWN_ADMIN_ROUTES.has(normalized)) {
    return NextResponse.next();
  }

  const locale = adminNotFoundLocale(
    request.headers.get("accept-language"),
    request.nextUrl.searchParams.get("lang"),
  );

  return new NextResponse(
    renderAdminNotFoundHtml({ locale, pathname: normalized }),
    {
      status: 404,
      headers: {
        "content-type": "text/html; charset=utf-8",
        "x-robots-tag": "noindex",
        "cache-control": "no-store",
      },
    },
  );
}

export const config = {
  matcher: ["/admin", "/admin/:path*"],
};
