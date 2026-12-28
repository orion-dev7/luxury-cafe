import { resolveAcceptLanguage } from "@/lib/i18n";
import { buildWebManifest } from "@/lib/pwaManifest";

/**
 * Serve a locale-negotiated Web App Manifest so install metadata (name,
 * description, lang) matches the browser's language (en / am / om).
 */
export const dynamic = "force-dynamic";

export function GET(request: Request) {
  const locale = resolveAcceptLanguage(request.headers.get("accept-language"));
  const manifest = buildWebManifest(locale);

  return new Response(JSON.stringify(manifest, null, 2), {
    headers: {
      "content-type": "application/manifest+json; charset=utf-8",
      "cache-control": "public, max-age=0, must-revalidate",
      vary: "Accept-Language",
    },
  });
}
