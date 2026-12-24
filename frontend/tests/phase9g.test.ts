import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const ROOT = process.cwd();
const SOURCE_EXT = /\.(ts|tsx)$/;

function read(rel: string): string {
  return fs.readFileSync(path.join(ROOT, rel), "utf8");
}

function walk(dir: string): string[] {
  const full = path.join(ROOT, dir);
  if (!fs.existsSync(full)) return [];
  const out: string[] = [];
  for (const entry of fs.readdirSync(full, { withFileTypes: true })) {
    if (entry.name === "node_modules" || entry.name.startsWith(".")) continue;
    const rel = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(rel));
    else if (SOURCE_EXT.test(entry.name)) out.push(rel);
  }
  return out;
}

const uiFiles = ["app", "components"].flatMap(walk);

describe("Phase 9G accessibility audit", () => {
  it("honours reduced motion globally and across Framer Motion", () => {
    const css = read("app/globals.css");
    const providers = read("components/Providers.tsx");
    expect(css).toContain("@media (prefers-reduced-motion: reduce)");
    expect(css).toContain("*:focus-visible");
    expect(css).toContain(".skip-link");
    expect(providers).toContain('MotionConfig reducedMotion="user"');
  });

  it("renders one h1 per page shell and keeps landmarks reachable", () => {
    const adminShell = read("components/admin/AdminShell.tsx");
    const topbar = adminShell.slice(
      adminShell.indexOf('id="admin-topbar"'),
      adminShell.indexOf("</header>", adminShell.indexOf('id="admin-topbar"')),
    );
    expect(topbar).not.toContain("<h1");
    expect(adminShell).toContain('href="#main-content"');
    expect(adminShell).toContain('id="main-content"');

    const customerMenu = read("components/customer/CustomerMenu.tsx");
    expect(customerMenu).toContain('href="#main-content"');
    expect(customerMenu).toContain('id="main-content"');
    expect(customerMenu).toContain("<h1 className=\"sr-only\">");

    const dashboard = read("app/admin/page.tsx");
    expect(dashboard).toContain('as="h1"');

    const tables = read("app/admin/tables/page.tsx");
    expect(tables.match(/<h1/g) ?? []).toHaveLength(1);
  });

  it("labels and restores focus on overlays", () => {
    const sheet = read("components/shared/Sheet.tsx");
    const modal = read("components/shared/Modal.tsx");
    const palette = read("components/admin/CommandPalette.tsx");
    expect(sheet).toContain("restoreFocusRef.current?.focus?.()");
    expect(sheet).toContain('t("Close", "ዝጋ", "Cufi")');
    expect(modal).toContain("restoreFocusRef.current?.focus?.()");
    expect(palette).toContain("restoreTarget?.focus?.()");
    expect(palette).toContain('role="combobox"');
    expect(palette).toContain('role="listbox"');
  });

  it("builds an accessible slide-in customer menu drawer", () => {
    const drawer = read("components/customer/MenuDrawer.tsx");
    const header = read("components/customer/Header.tsx");

    expect(drawer).toContain('role="dialog"');
    expect(drawer).toContain('aria-modal="true"');
    expect(drawer).toContain('aria-labelledby={titleId}');
    expect(drawer).toContain("FOCUSABLE_SELECTOR");
    expect(drawer).toContain('event.key === "Escape"');
    expect(drawer).toContain('document.body.style.overflow = "hidden"');
    expect(drawer).toContain("trigger ?? restoreFocusRef.current");
    expect(drawer).toContain("deltaX <= -60");
    expect(drawer).toContain("w-[82vw] max-w-[340px]");
    expect(drawer).toContain("pb-[max(1rem,env(safe-area-inset-bottom))]");
    expect(drawer).toContain('t("Powered by waliastudio"');
    expect(drawer).toContain("isWithinOpeningHours(settings.openingHours)");
    expect(drawer).toContain("<svg");

    expect(header).toContain(
      'dynamic(() => import("@/components/customer/MenuDrawer")',
    );
    expect(header).toContain('<LanguageSwitcher variant="admin" />');
    expect(header).toContain('aria-controls="menu-drawer"');
    expect(header).toContain("aria-expanded={drawerOpen}");
    expect(header).toContain("{drawerMounted && (");
    expect(drawer).not.toContain("LanguageSwitcher");
    expect(drawer).not.toContain("setLanguage");
    expect(drawer).toContain("socials.map");
    expect(drawer).toContain("DEFAULT_SOCIAL_URLS");
    expect(drawer).toContain("bg-primary-container text-primary");
  });

  it("announces cart and toast updates", () => {
    const toast = read("components/shared/Toast.tsx");
    const cartBar = read("components/customer/CartBar.tsx");
    const cartToast = read("components/customer/CartToast.tsx");
    expect(toast).toContain('role={item.type === "error" ? "alert" : "status"}');
    expect(toast).not.toContain('aria-label="Dismiss"');
    expect(toast).toContain('t("Dismiss", "ዝጋ", "Cufi")');
    expect(cartBar).toContain('role="status"');
    expect(cartBar).toContain('aria-live="polite"');
    expect(cartToast).toContain('role="status"');
    const providers = read("components/Providers.tsx");
    expect(providers.indexOf("<Toaster />")).toBeGreaterThan(
      providers.indexOf("<LanguageProvider>"),
    );
  });

  it("keeps touch targets at 44px on key customer and admin controls", () => {
    const files = {
      categoryPills: read("components/customer/CategoryPills.tsx"),
      header: read("components/customer/Header.tsx"),
      foodCard: read("components/customer/FoodCard.tsx"),
      featured: read("components/customer/FeaturedDish.tsx"),
      cartSheet: read("components/customer/CartSheet.tsx"),
      sheet: read("components/shared/Sheet.tsx"),
      modal: read("components/shared/Modal.tsx"),
      toast: read("components/shared/Toast.tsx"),
      language: read("components/shared/LanguageSwitcher.tsx"),
      palette: read("components/admin/CommandPalette.tsx"),
      drawer: read("components/customer/MenuDrawer.tsx"),
    };
    expect(files.categoryPills).toContain("inline-flex h-11");
    expect(files.header).toContain("inline-flex h-11");
    expect(files.foodCard).toContain("inline-flex h-11");
    expect(files.featured).toContain("inline-flex h-11");
    expect(files.cartSheet).toContain("h-11 w-11");
    expect(files.sheet).toContain("h-11 w-11");
    expect(files.modal).toContain("h-11 w-11");
    expect(files.toast).toContain("h-11 w-11");
    expect(files.language).toContain("h-11 min-w-11");
    expect(files.palette).toContain("h-11 w-11");
    expect(files.drawer).toContain("h-11 w-11");
  });

  it("wires checkout field errors to inputs", () => {
    const checkout = read("app/checkout/page.tsx");
    expect(checkout).toContain("aria-invalid=");
    expect(checkout).toContain("aria-describedby=");
    expect(checkout).toContain('role="alert"');
  });
});

describe("Phase 9G trilingual audit", () => {
  it("renders a trilingual editorial 404 page", () => {
    const notFound = read("app/not-found.tsx");
    expect(notFound).toContain('t("Page not found"');
    expect(notFound).toContain("bg-surface");
    expect(notFound).not.toContain("bg-slate-50");
    expect(notFound).not.toContain("text-slate-");
  });

  it("uses translated labels for loading and search states", () => {
    const skeleton = read("components/shared/Skeleton.tsx");
    const search = read("components/shared/SearchInput.tsx");
    const spinner = read("components/shared/LoadingSpinner.tsx");
    const table = read("components/shared/DataTable.tsx");
    expect(skeleton).not.toContain('aria-label="Loading');
    expect(skeleton).toContain('t("Loading menu"');
    expect(search).not.toContain('aria-label="Clear search"');
    expect(search).toContain('t("Clear search"');
    expect(spinner).not.toContain('?? "Loading"');
    expect(spinner).not.toContain('label = "Loading…"');
    expect(spinner).toContain('t("Loading", "በመጫን ላይ", "Fe\'aa jira")');
    expect(table).not.toContain('searchPlaceholder = "Search..."');
    expect(table).not.toContain('emptyMessage = "No data found"');
    expect(table).toContain('t("No data found"');
  });

  it("has no hardcoded English literal accessibility text", () => {
    const allowValues = new Set([
      "",
      "0911 234 567",
      "owner@luxurycafe.et",
    ]);
    const attr = /\b(?:aria-label|title|placeholder|alt)="([^"]*)"/g;
    const offenders: string[] = [];
    for (const file of uiFiles) {
      const source = read(file);
      for (const match of source.matchAll(attr)) {
        const value = match[1];
        if (allowValues.has(value)) continue;
        if (!/[A-Za-z]{2,}/.test(value)) continue;
        offenders.push(`${file}: ${match[0]}`);
      }
    }
    expect(offenders).toEqual([]);
  });
});

describe("Phase 9G performance audit", () => {
  it("code-splits item sheets, cart, palette and admin drawers", () => {
    const customerMenu = read("components/customer/CustomerMenu.tsx");
    const header = read("components/customer/Header.tsx");
    expect(header).toContain(
      'dynamic(() => import("@/components/customer/MenuDrawer")',
    );
    expect(header).not.toMatch(/^import MenuDrawer/m);
    expect(customerMenu).toContain(
      'dynamic(() => import("@/components/customer/CartSheet")',
    );
    expect(customerMenu).toContain(
      'dynamic(\n  () => import("@/components/customer/FoodItemSheet")',
    );
    expect(customerMenu).not.toMatch(/^import .*CartSheet/m);
    expect(customerMenu).not.toMatch(/^import .*FoodItemSheet/m);
    expect(customerMenu).toContain("{cartOpen && (");
    expect(customerMenu).toContain("{activeFood && (");

    const adminShell = read("components/admin/AdminShell.tsx");
    expect(adminShell).toContain('dynamic(() => import("./CommandPalette")');
    expect(adminShell).not.toMatch(/^import CommandPalette/m);

    const orders = read("app/admin/orders/page.tsx");
    expect(orders).toContain(
      'dynamic(() => import("@/components/admin/OrderDrawer")',
    );
    expect(orders).not.toMatch(/^import OrderDrawer/m);

    const payments = read("app/admin/payments/page.tsx");
    expect(payments).toContain(
      'dynamic(\n  () => import("@/components/admin/PaymentReviewDrawer")',
    );
    expect(payments).not.toMatch(/^import PaymentReviewDrawer/m);
  });

  it("prioritises and sizes featured menu imagery", () => {
    const customerMenu = read("components/customer/CustomerMenu.tsx");
    const featured = read("components/customer/FeaturedDish.tsx");
    const layout = read("app/layout.tsx");
    expect(customerMenu).toContain("priority={index < 2}");
    expect(featured).toContain("priority={priority}");
    expect(featured).toContain("sizes=");
    expect(layout).toContain('display: "swap"');
  });
});
