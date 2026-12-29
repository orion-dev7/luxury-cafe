import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

import { LOCALES, resolveAcceptLanguage } from "@/lib/i18n";
import {
  ADMIN_NOT_FOUND_COPY,
  adminNotFoundLocale,
  renderAdminNotFoundHtml,
} from "@/lib/adminNotFound";
import { PWA_MANIFEST_COPY, buildWebManifest } from "@/lib/pwaManifest";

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

    const branches = read("app/admin/branches/page.tsx");
    expect(branches.match(/<h1/g) ?? []).toHaveLength(1);

    for (const file of [
      "app/checkout/page.tsx",
      "app/order/[orderId]/page.tsx",
      "components/customer/FoodDetail.tsx",
    ]) {
      const source = read(file);
      expect(source).toContain('href="#main-content"');
      expect(source).toContain('className="skip-link"');
      expect(source).toContain('id="main-content"');
    }
  });

  it("serves one printable branch QR code and keeps the Tables admin removed", () => {
    const branches = read("app/admin/branches/page.tsx");
    expect(branches).toContain("adminApi.getBranchQr(branchId)");
    expect(branches).toContain("window.print()");
    expect(branches).toContain("downloadQr");
    expect(branches).toContain("qr-sheet-print print-isolated");
    expect(branches).toContain('t("Branch QR"');

    const adminApi = read("lib/api/admin.ts");
    expect(adminApi).toContain("/api/admin/branches/${branchId}/qr");
    expect(adminApi).not.toContain("/api/admin/tables");

    const nav = read("components/admin/adminNav.ts");
    expect(nav).not.toContain("/admin/tables");
    expect(fs.existsSync(path.join(ROOT, "app/admin/tables"))).toBe(false);

    const checkout = read("app/checkout/page.tsx");
    expect(checkout).not.toContain("tableToken");
    expect(checkout).toContain("Table number (optional)");
  });

  it("prompts online visitors to choose a branch after a delay and confirms it at checkout", () => {
    const page = read("app/page.tsx");
    expect(page).not.toContain("BranchPicker");
    expect(page).toContain("promptForBranch={promptForBranch}");
    expect(
      fs.existsSync(path.join(ROOT, "components/customer/BranchPicker.tsx")),
    ).toBe(false);

    const menu = read("components/customer/CustomerMenu.tsx");
    expect(menu).toContain("BRANCH_PROMPT_DELAY_MS = 3000");
    expect(menu).toContain("setBranchPromptOpen(true)");
    expect(menu).toContain("<BranchChooserModal");
    expect(menu).toContain("router.push(`/b/${branch.slug}`)");

    const chooser = read("components/customer/BranchChooserModal.tsx");
    expect(chooser).toContain('size="sm"');
    expect(chooser).toContain("onSelect(branch)");
    expect(chooser).toContain('t("Close", "ዝጋ", "Cufi")');

    const checkout = read("app/checkout/page.tsx");
    expect(checkout).toContain("setBranchConfirmOpen(true)");
    expect(checkout).toContain("Is this branch correct?");
    expect(checkout).toContain("confirmBranchAndSubmit");
    expect(checkout).toContain("handleChooseAnotherBranch");
    expect(checkout).toContain('t("Change branch"');
    expect(checkout).toContain('aria-labelledby="checkout-branch-heading"');
    expect(checkout).toContain('"Ordering from"');
    expect(checkout).toContain("saveCheckoutMemory({");
    expect(checkout).toContain('deliveryZoneName: ""');
    expect(checkout).toContain('setDeliveryZoneName("")');
    expect(checkout).toContain("clearCart();");
    expect(checkout).toContain('setTableNumber("")');
    expect(checkout).toContain("router.push(`/b/${next.slug}`)");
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

  it("wires the change-password dialog with inline errors and trilingual controls", () => {
    const dialog = read("components/admin/ChangePasswordDialog.tsx");
    expect(dialog).toContain("aria-invalid=");
    expect(dialog).toContain("aria-describedby=");
    expect(dialog).toContain('role="alert"');
    expect(dialog).toContain('error.code === "INVALID_CURRENT_PASSWORD"');
    expect(dialog).toContain('router.replace("/admin/login")');
    expect(dialog).toContain('t("Change password"');
    expect(dialog).toContain('t("Current password"');

    const client = read("lib/api/client.ts");
    expect(client).toContain("skipAuthRedirect?: boolean");
    expect(client).toContain("!config?.skipAuthRedirect");
    const adminApi = read("lib/api/admin.ts");
    expect(adminApi).toContain("skipAuthRedirect: true");

    const adminShell = read("components/admin/AdminShell.tsx");
    expect(adminShell).toContain(
      'dynamic(() => import("./ChangePasswordDialog")',
    );
    expect(adminShell).not.toMatch(/^import ChangePasswordDialog/m);
    expect(adminShell).toContain("{passwordOpen && (");
    expect(adminShell).toContain("h-11 w-11");
    expect(adminShell).toContain('t(\n                  "Change password"');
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

describe("PWA manifest and localized admin 404", () => {
  it("serves a warm-palette manifest with trilingual metadata", () => {
    for (const locale of LOCALES) {
      const copy = PWA_MANIFEST_COPY[locale];
      expect(copy.name.trim().length).toBeGreaterThan(0);
      expect(copy.description.trim().length).toBeGreaterThan(0);
      expect(copy.lang).toBe(locale);
    }

    const en = buildWebManifest("en");
    expect(en.theme_color).toBe("#8c5e24");
    expect(en.background_color).toBe("#fbf7f1");
    expect(en.id).toBe("/");
    expect(en.icons.map((icon) => icon.sizes)).toEqual(
      expect.arrayContaining(["192x192", "512x512"]),
    );

    const am = buildWebManifest("am");
    const om = buildWebManifest("om");
    expect(am.lang).toBe("am");
    expect(om.lang).toBe("om");
    expect(am.description).not.toBe(en.description);
    expect(om.description).not.toBe(en.description);

    expect(resolveAcceptLanguage("am-ET,am;q=0.9,en;q=0.8")).toBe("am");
    expect(resolveAcceptLanguage("fr-FR, om;q=0.7, en;q=0.5")).toBe("om");
    expect(resolveAcceptLanguage("en;q=0.4, am;q=0.9")).toBe("am");
    expect(resolveAcceptLanguage("fr-FR, de;q=0.8")).toBe("en");
    expect(resolveAcceptLanguage(null)).toBe("en");

    const route = read("app/manifest.webmanifest/route.ts");
    expect(route).toContain("buildWebManifest");
    expect(route).toContain("Accept-Language");
    expect(fs.existsSync(path.join(ROOT, "public/manifest.webmanifest"))).toBe(
      false,
    );

    const icon = read("public/icon.svg");
    expect(icon).toContain("#8c5e24");
    expect(icon).not.toContain("#1E3A8A");
    expect(read("public/sw.js")).toContain('CACHE_VERSION = "v4"');
  });

  it("renders the hard-404 admin page in en, am and om", () => {
    for (const locale of LOCALES) {
      const copy = ADMIN_NOT_FOUND_COPY[locale];
      for (const value of [
        copy.title,
        copy.heading,
        copy.body,
        copy.action,
      ]) {
        expect(value.trim().length).toBeGreaterThan(0);
      }
    }

    const en = renderAdminNotFoundHtml({
      locale: "en",
      pathname: "/admin/old-page",
    });
    expect(en).toContain('<html lang="en" dir="ltr">');
    expect(en).toContain(ADMIN_NOT_FOUND_COPY.en.heading);
    expect(en).toContain('href="/admin/old-page?lang=am"');
    expect(en).toContain('href="/admin/old-page?lang=om"');

    const amLocale = adminNotFoundLocale("am-ET,en;q=0.8", null);
    expect(amLocale).toBe("am");
    const am = renderAdminNotFoundHtml({
      locale: amLocale,
      pathname: "/admin/old-page",
    });
    expect(am).toContain('<html lang="am" dir="ltr">');
    expect(am).toContain(ADMIN_NOT_FOUND_COPY.am.heading);
    expect(am).toContain('aria-current="true"');
    expect(am).not.toContain(ADMIN_NOT_FOUND_COPY.en.body);

    const om = renderAdminNotFoundHtml({
      locale: adminNotFoundLocale("am-ET", "om"),
      pathname: "/admin/old-page",
    });
    expect(om).toContain('<html lang="om" dir="ltr">');
    expect(om).toContain(ADMIN_NOT_FOUND_COPY.om.heading);

    const escaped = renderAdminNotFoundHtml({
      locale: "en",
      pathname: '/admin/"<x>',
    });
    expect(escaped).toContain("/admin/&quot;&lt;x&gt;?lang=am");
    expect(escaped).not.toContain('"/admin/"<x>');

    const proxy = read("proxy.ts");
    expect(proxy).toContain("renderAdminNotFoundHtml");
    expect(proxy).toContain("adminNotFoundLocale");
    expect(proxy).not.toContain("Page not found");
  });
});

describe("payment journey clarity", () => {
  it("keeps a copyable order reference beside the exact amount", () => {
    const instructions = read("components/customer/PaymentInstructions.tsx");
    expect(instructions).toContain("orderNumber: string;");
    expect(instructions).toContain('t("Order reference"');
    expect(instructions).toContain('handleCopy("order", orderNumber)');
    expect(instructions).toContain('"Copy order reference"');
    expect(instructions).toContain("Use as the transfer remark");
    expect(instructions).toContain("h-11");

    const paymentSection = read(
      "components/customer/tracking/PaymentSection.tsx",
    );
    expect(paymentSection).toMatch(
      /<PaymentInstructions\s+orderNumber=\{order\.orderNumber\}/,
    );
  });
});

describe("payment rejection flow", () => {
  it("rejects in one click without asking for a reason", () => {
    const drawer = read("components/admin/PaymentReviewDrawer.tsx");
    expect(drawer).not.toContain("drawer-reject-note");
    expect(drawer).not.toContain("A rejection reason is required");
    expect(drawer).not.toContain('t("Reason (required)"');
    expect(drawer).toContain(
      "mutationFn: () => adminApi.rejectPayment(order.id)",
    );
    expect(drawer).toContain("onClick={() => rejectMutation.mutate()}");
    expect(drawer).toContain("loading={rejectMutation.isPending}");
    expect(drawer).toContain("const alreadyRejected = isPaymentRejected(order)");
    expect(drawer).toContain("!alreadyRejected");
    expect(drawer).toContain("It remains in Awaiting payment");

    const paymentsPage = read("app/admin/payments/page.tsx");
    expect(paymentsPage).toContain("isPaymentRejected(order)");
    expect(paymentsPage).toContain("Payment rejected");

    const api = read("lib/api/admin.ts");
    expect(api).toContain("rejectPayment: (orderId: string, note?: string)");
    expect(api).toContain(
      "JSON.stringify(note?.trim() ? { note: note.trim() } : {})",
    );
  });
});

describe("checkout section decomposition", () => {
  it("keeps progress and order summary as isolated components", () => {
    const page = read("app/checkout/page.tsx");
    expect(page).toContain(
      'import CheckoutProgress from "@/components/customer/checkout/CheckoutProgress";',
    );
    expect(page).toContain(
      'import OrderSummaryContent from "@/components/customer/checkout/OrderSummaryContent";',
    );
    expect(page.match(/<CheckoutProgress\b/g)).toHaveLength(1);
    expect(page.match(/<OrderSummaryContent\b/g)).toHaveLength(2);
    expect(page).not.toContain("function CheckoutProgress");
    expect(page).not.toContain("function SummaryContent");
    expect(page).not.toContain("interface SummaryContentProps");

    const progress = read(
      "components/customer/checkout/CheckoutProgress.tsx",
    );
    expect(progress).toContain(
      "export default function CheckoutProgress(",
    );
    expect(progress).toContain('aria-current={isCurrent ? "step" : undefined}');
    expect(progress).toContain("Checkout progress");

    const summary = read(
      "components/customer/checkout/OrderSummaryContent.tsx",
    );
    expect(summary).toContain(
      "export default function OrderSummaryContent(",
    );
    expect(summary).toContain("export interface SummaryContentProps");
    expect(summary).toContain("All prices include");
    expect(summary).toContain("onRetry");
  });
});

describe("admin settings section decomposition", () => {
  it("keeps device preferences and telegram pairing as isolated sections", () => {
    const page = read("app/admin/settings/page.tsx");
    expect(page).toContain(
      'import DevicePreferencesSection from "@/components/admin/settings/DevicePreferencesSection";',
    );
    expect(page).toContain(
      'import TelegramPairingSection from "@/components/admin/settings/TelegramPairingSection";',
    );
    expect(page.match(/<DevicePreferencesSection \/>/g)).toHaveLength(2);
    expect(page.match(/<TelegramPairingSection \/>/g)).toHaveLength(1);
    expect(page).not.toContain("function DevicePreferencesSection");
    expect(page).not.toContain("function TelegramPairingSection");
    expect(page).not.toContain("function PreferenceSwitch");

    expect(page).toContain("error instanceof ApiError && error.fieldErrors");
    expect(page).toContain("setFieldErrors(serverFieldErrors)");
    const client = read("lib/api/client.ts");
    expect(client).toContain("fieldErrors?: Record<string, string>");
    expect(client).toContain("fieldErrors,");

    const device = read(
      "components/admin/settings/DevicePreferencesSection.tsx",
    );
    expect(device).toContain(
      "export default function DevicePreferencesSection()",
    );
    expect(device).toContain('id="device-preferences"');
    expect(device).toContain("PreferenceSwitch");
    expect(device).toContain("playAdminChime");
    expect(device).toContain("setAdminAutoPrintEnabled");

    const telegram = read(
      "components/admin/settings/TelegramPairingSection.tsx",
    );
    expect(telegram).toContain(
      "export default function TelegramPairingSection()",
    );
    expect(telegram).toContain('id="telegram-pairing"');
    expect(telegram).toContain("createTelegramPairing");
  });
});

describe("admin foods editor decomposition", () => {
  it("keeps option groups, pairings and photos as isolated sections", () => {
    const page = read("app/admin/foods/page.tsx");
    expect(page).toContain(
      'import FoodOptionsEditor from "@/components/admin/foods/FoodOptionsEditor";',
    );
    expect(page).toContain(
      'import FoodRelatedDishesSection from "@/components/admin/foods/FoodRelatedDishesSection";',
    );
    expect(page).toMatch(
      /import FoodImagesSection, \{\s+type GalleryItem,\s+\} from "@\/components\/admin\/foods\/FoodImagesSection";/,
    );
    expect(page.match(/<FoodOptionsEditor\b/g)).toHaveLength(1);
    expect(page.match(/<FoodRelatedDishesSection\b/g)).toHaveLength(1);
    expect(page.match(/<FoodImagesSection\b/g)).toHaveLength(1);
    expect(page).not.toContain("function FoodOptionsEditor");
    expect(page).not.toContain("function FoodRelatedDishesSection");
    expect(page).not.toContain("function FoodImagesSection");
    expect(page).not.toContain("const describeOptionIssue");
    expect(page).not.toContain("const handleImageDragStart");
    expect(page).not.toContain("interface GalleryItem");

    const options = read(
      "components/admin/foods/FoodOptionsEditor.tsx",
    );
    expect(options).toContain(
      "export default function FoodOptionsEditor(",
    );
    expect(options).toContain("Options & modifiers");
    expect(options).toContain("describeOptionIssue");
    expect(options).toContain("option-group-");
    expect(options).toContain("onSetOptionDefault");

    const related = read(
      "components/admin/foods/FoodRelatedDishesSection.tsx",
    );
    expect(related).toContain(
      "export default function FoodRelatedDishesSection(",
    );
    expect(related).toContain("Goes well with");
    expect(related).toContain('id="food-related-picker"');

    const images = read(
      "components/admin/foods/FoodImagesSection.tsx",
    );
    expect(images).toContain(
      "export default function FoodImagesSection(",
    );
    expect(images).toContain("export interface GalleryItem");
    expect(images).toContain("handleImageDragStart");
    expect(images).toContain("Move photo left");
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
