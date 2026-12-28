import { resolveAcceptLanguage, resolveLocale, type Locale } from "./i18n";

export interface AdminNotFoundCopy {
  title: string;
  heading: string;
  body: string;
  action: string;
}

export const ADMIN_NOT_FOUND_COPY: Record<Locale, AdminNotFoundCopy> = {
  en: {
    title: "Page not found — Luxury Café",
    heading: "Page not found",
    body: "This admin page does not exist or has been removed. Head back to the dashboard to continue.",
    action: "Back to Dashboard",
  },
  am: {
    title: "ገጹ አልተገኘም — Luxury Café",
    heading: "ገጹ አልተገኘም",
    body: "ይህ የአስተዳደር ገጽ አልተገኘም ወይም ተሰርዟል። ለመቀጠል ወደ ዳሽቦርድ ይመለሱ።",
    action: "ወደ ዳሽቦርድ ተመለስ",
  },
  om: {
    title: "Fuulaan hin argamne — Luxury Café",
    heading: "Fuulaan hin argamne",
    body: "Fuulli bulchiinsa kanaa hin jiru yookaan haqameera. Itti fufuuf gara daashboordiitti deebi'aa.",
    action: "Gara Daashboordii Deebi'i",
  },
};

const LANGUAGE_LABELS: ReadonlyArray<readonly [Locale, string]> = [
  ["en", "English"],
  ["am", "አማርኛ"],
  ["om", "Afaan Oromoo"],
];

export function adminNotFoundLocale(
  acceptLanguage: string | null | undefined,
  explicit?: string | null,
): Locale {
  return resolveLocale(explicit) ?? resolveAcceptLanguage(acceptLanguage);
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * Render the hard-404 admin fallback (unknown `/admin/*` URLs) in the
 * negotiated language. Language links keep the current path so visitors can
 * switch between English, Amharic and Afaan Oromoo on the 404 itself.
 */
export function renderAdminNotFoundHtml(options: {
  locale: Locale;
  pathname?: string;
}): string {
  const { locale } = options;
  const copy = ADMIN_NOT_FOUND_COPY[locale];
  const pathname = options.pathname || "/admin";
  const languageLinks = LANGUAGE_LABELS.map(([code, label]) => {
    const active = code === locale;
    return `<a class="lang${active ? " active" : ""}" href="${escapeHtml(
      `${pathname}?lang=${code}`,
    )}" hreflang="${code}" lang="${code}"${
      active ? ' aria-current="true"' : ""
    }>${escapeHtml(label)}</a>`;
  }).join("");

  return `<!doctype html>
<html lang="${locale}" dir="ltr">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta name="robots" content="noindex" />
    <title>${escapeHtml(copy.title)}</title>
    <style>
      :root { color-scheme: light; }
      body {
        margin: 0;
        min-height: 100vh;
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 24px;
        background: #fbf7f1;
        color: #241a15;
        font-family: ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif;
        text-align: center;
      }
      .card {
        max-width: 420px;
        background: #fffdf9;
        border: 1px solid #ded2c4;
        border-radius: 20px;
        padding: 32px 28px;
        box-shadow: 0 8px 24px rgba(36, 26, 21, 0.06);
      }
      .badge {
        width: 56px;
        height: 56px;
        margin: 0 auto 16px;
        border-radius: 16px;
        background: #f1e2c8;
        color: #8c5e24;
        display: flex;
        align-items: center;
        justify-content: center;
        font-size: 26px;
        font-weight: 800;
      }
      h1 { margin: 0; font-size: 20px; letter-spacing: -0.02em; }
      p { margin: 10px 0 0; font-size: 13px; line-height: 1.6; color: #5a4c43; }
      .cta {
        display: inline-block;
        margin-top: 22px;
        padding: 10px 18px;
        border-radius: 12px;
        background: #241a15;
        color: #fffdf9;
        font-size: 13px;
        font-weight: 600;
        text-decoration: none;
      }
      .cta:hover { opacity: 0.9; }
      .langs {
        display: flex;
        justify-content: center;
        gap: 6px;
        margin-top: 18px;
        flex-wrap: wrap;
      }
      .lang {
        display: inline-flex;
        align-items: center;
        min-height: 32px;
        padding: 4px 10px;
        border-radius: 999px;
        color: #5a4c43;
        font-size: 11px;
        font-weight: 600;
        text-decoration: none;
      }
      .lang:hover { background: #f6f0e6; color: #241a15; }
      .lang.active { background: #8c5e24; color: #fffdf9; }
    </style>
  </head>
  <body>
    <main class="card">
      <div class="badge" aria-hidden="true">404</div>
      <h1>${escapeHtml(copy.heading)}</h1>
      <p>${escapeHtml(copy.body)}</p>
      <a class="cta" href="/admin">${escapeHtml(copy.action)}</a>
      <nav class="langs" aria-label="Language">${languageLinks}</nav>
    </main>
  </body>
</html>`;
}
