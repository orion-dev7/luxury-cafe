"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";
import { useBranch, BranchProvider } from "@/contexts/BranchContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { useAdminSSE } from "@/hooks/useAdminSSE";
import { AdminNotificationToast } from "./AdminNotificationToast";
import { NotificationBell } from "./NotificationBell";
import { SoundToggle } from "./SoundToggle";
import { BranchSwitcher } from "./BranchSwitcher";
import AccessDenied from "./AccessDenied";
import dynamic from "next/dynamic";
import { ADMIN_NAV_ITEMS, type AdminNavItem } from "./adminNav";

const CommandPalette = dynamic(() => import("./CommandPalette"), {
  ssr: false,
});

import { LogOut, Menu, Search, X, Store, ShieldAlert } from "lucide-react";
import LanguageSwitcher from "@/components/shared/LanguageSwitcher";
import { USER_ROLE_LABELS, labelOf } from "@/lib/labels";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { adminApi } from "@/lib/api/admin";
import type { UserRole, AdminUser } from "@/types";

interface AdminShellProps {
  children: React.ReactNode;
}

function subscribe() {
  return () => {};
}

function getSnapshot() {
  return true;
}

function getServerSnapshot() {
  return false;
}

function AdminShellInner({
  children,
  userProfile,
}: {
  children: React.ReactNode;
  userProfile: AdminUser;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { t } = useLanguage();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  // Server 403s are scoped to the pathname they occurred on; navigating away
  // naturally invalidates the entry without a clearing effect.
  const [serverDenied, setServerDenied] = useState<{
    pathname: string;
    message: string;
  } | null>(null);

  const { selectedBranch } = useBranch();
  const { toast, setToast, connectionStatus } = useAdminSSE(
    selectedBranch?.id,
  );

  const { data: paymentSummary } = useQuery({
    queryKey: ["adminPayments", selectedBranch?.id ?? "all", "summary"],
    queryFn: () => adminApi.getPaymentsSummary(),
    staleTime: 15_000,
  });
  const reviewCount = paymentSummary?.needsReviewCount ?? 0;
  const reviewBadge = reviewCount > 99 ? "99+" : String(reviewCount);

  const role = (userProfile?.role ?? null) as UserRole | null;

  // A page-level data request came back 403 (role/branch drift) — surface an
  // actionable panel instead of a confusing generic error.
  useEffect(() => {
    const onForbidden = (event: Event) => {
      const detail = (event as CustomEvent<{ message?: string }>).detail;
      setServerDenied({
        pathname: window.location.pathname,
        message: detail?.message ?? "",
      });
    };
    window.addEventListener("admin:forbidden", onForbidden);
    return () => window.removeEventListener("admin:forbidden", onForbidden);
  }, []);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (
        (event.metaKey || event.ctrlKey) &&
        !event.altKey &&
        event.key.toLowerCase() === "k"
      ) {
        event.preventDefault();
        setPaletteOpen((open) => !open);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  const serverDeniedHere =
    serverDenied && serverDenied.pathname === pathname
      ? serverDenied.message
      : null;

  // Mobile bottom tab bar: the most-used routes.
  const PRIME_HREFS = [
    "/admin/orders",
    "/admin/payments",
    "/admin/tables",
    "/admin",
  ];
  const bottomNav: AdminNavItem[] = [];
  for (const href of PRIME_HREFS) {
    const item = ADMIN_NAV_ITEMS.find((i) => i.href === href);
    if (item) bottomNav.push(item);
  }

  // Close the mobile drawer with Escape.
  useEffect(() => {
    if (!mobileMenuOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileMenuOpen(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [mobileMenuOpen]);

  const currentNav = ADMIN_NAV_ITEMS.find(
    (item) =>
      pathname === item.href || pathname.startsWith(`${item.href}/`),
  );
  const pageTitle = currentNav
    ? t(...currentNav.label)
    : t("Dashboard", "ዳሽቦርድ", "Daashboordii");
  const currentSection = currentNav?.section;

  const connectionLabel =
    connectionStatus === "connected"
      ? t("Live", "ቀጥታ", "Kallattii")
      : connectionStatus === "connecting"
        ? t("Syncing", "በማመሳሰል ላይ", "Walsimsiisaa jira")
        : connectionStatus === "idle"
          ? t("Idle", "በመጠበቅ ላይ", "Duubatti")
          : t("Offline", "ከመስመር ውጭ", "Offline");

  const connectionTitle =
    connectionStatus === "connected"
      ? t("Connected to real-time updates", "ከቅጽበታዊ ዝማኔዎች ጋር ተገናኝቷል", "Haaromsa yeroo qabatamaa waliin wal qunnameera")
      : connectionStatus === "connecting"
        ? t("Connecting to real-time updates…", "ከቅጽበታዊ ዝማኔዎች ጋር በመገናኘት ላይ…", "Haaromsa yeroo qabatamaa waliin wal qunnamaa jira…")
        : connectionStatus === "idle"
          ? t("Select a branch to receive live updates", "ቀጥታ ዝማኔዎችን ለመቀበል ቅርንጫፍ ይምረጡ", "Haaromsa kallattii fudhachuuf damee filadhu")
          : t("Disconnected — reconnecting…", "ተቋርጧል — በድጋሚ በመገናኘት ላይ…", "Citemeera — irra deebi'amee wal qunnamaa jira…");

  const handleLogout = () => {
    localStorage.removeItem("admin_token");
    queryClient.clear();
    router.replace("/admin/login");
  };

  return (
    <div className="min-h-screen bg-surface flex flex-col md:flex-row font-sans antialiased">
      <a href="#main-content" className="skip-link">
        {t("Skip to content", "ወደ ይዘት ዝለል", "Gara Qabiyyee Darbi")}
      </a>

      {/* Mobile top bar */}
      <div className="no-print md:hidden bg-surface-container-lowest border-b border-outline-variant/60 px-4 py-2.5 flex items-center justify-between sticky top-0 z-30 shadow-xs">
        <div className="flex items-center space-x-2.5">
          <div className="w-8 h-8 rounded-lg bg-primary flex items-center justify-center text-on-primary font-bold text-sm shadow-sm">
            <Store className="w-4 h-4" />
          </div>
          <span className="hidden xs:inline font-semibold text-on-surface text-sm tracking-tight truncate">
            {t("Luxury Café", "ላክሸሪ ካፌ", "Luxury Café")}
          </span>
        </div>

        <div className="flex items-center gap-1">
          <span
            className="hidden xs:flex items-center gap-1.5 h-[26px] px-2 rounded-full text-[9px] font-bold uppercase tracking-wider border"
            title={connectionTitle}
          >
            <span
              className={`w-1.5 h-1.5 rounded-full ${
                connectionStatus === "connected"
                  ? "bg-success"
                  : connectionStatus === "connecting"
                    ? "bg-warning animate-pulse"
                    : connectionStatus === "idle"
                      ? "bg-outline"
                      : "bg-danger"
              }`}
            />
            <span
              className={
                connectionStatus === "connected"
                  ? "text-success"
                  : connectionStatus === "connecting"
                    ? "text-warning"
                    : connectionStatus === "idle"
                      ? "text-on-surface-faint"
                      : "text-danger"
              }
            >
              {connectionLabel}
            </span>
          </span>

          <button
            type="button"
            onClick={() => setPaletteOpen(true)}
            className="flex h-11 w-11 items-center justify-center rounded-full border border-outline-variant/60 bg-surface-container-lowest text-on-surface-muted shadow-xs transition-colors hover:bg-surface-container hover:text-on-surface"
            aria-label={t(
              "Open command palette",
              "የትዕዛዝ ፓሌት ክፈት",
              "Paaleettii ajajaa bani",
            )}
          >
            <Search className="h-4 w-4" aria-hidden="true" />
          </button>
          <SoundToggle className="h-11 w-11" />
          <LanguageSwitcher variant="admin" />

          <button
            type="button"
            onClick={() => setMobileMenuOpen((current) => !current)}
            className="touch-target p-1.5 rounded-lg text-on-surface-muted hover:bg-surface-container transition-colors"
            aria-label={t("Toggle navigation", "ዳሰሳ ቀያይር", "Daawwachuu Jijjiiri")}
            aria-expanded={mobileMenuOpen}
          >
            {mobileMenuOpen ? (
              <X className="w-5 h-5" />
            ) : (
              <Menu className="w-5 h-5" />
            )}
          </button>
        </div>
      </div>

      {/* Mobile backdrop */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 bg-black/50 backdrop-blur-xs z-40 md:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`
          no-print
          fixed md:sticky md:top-0 md:h-screen inset-y-0 left-0 z-50
          w-64 bg-surface-container-lowest border-r border-outline-variant/60 p-5
          flex flex-col justify-between
          transform transition-transform duration-200 ease-in-out
          ${
            mobileMenuOpen
              ? "translate-x-0"
              : "-translate-x-full md:translate-x-0"
          }
        `}
      >
        <div className="space-y-5">
          {/* Logo */}
          <div className="hidden md:flex items-center space-x-3 px-1">
            <div className="w-9 h-9 rounded-xl bg-primary flex items-center justify-center text-on-primary shadow-sm">
              <Store className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-on-surface tracking-tight">
                {t("Luxury Café", "ላክሸሪ ካፌ", "Luxury Café")}
              </h2>
              <p className="text-[11px] font-medium text-on-surface-faint">
                {t("Branch Management", "የቅርንጫፍ አስተዳደር", "Bulchiinsa Damee")}
              </p>
            </div>
          </div>

          {/* Branch selector */}
          <div className="md:block pt-1">
            <label className="block text-[10px] font-bold uppercase tracking-wider text-on-surface-faint mb-1.5 px-1">
              {t("Active Branch", "ንቁ ቅርንጫፍ", "Damee Socho'aa")}
            </label>
            <BranchSwitcher variant="sidebar" />
          </div>

          {/* Navigation */}
          <nav className="space-y-1 pt-1 overflow-y-auto max-h-[calc(100vh-220px)] pr-0.5">
            {ADMIN_NAV_ITEMS.map((item, index) => {
              const Icon = item.icon;
              const isActive =
                item.href === "/admin"
                  ? pathname === "/admin"
                  : pathname === item.href ||
                    pathname.startsWith(`${item.href}/`);
              const showHeader =
                item.section &&
                item.section !== ADMIN_NAV_ITEMS[index - 1]?.section;

              return (
                <div key={item.href}>
                  {showHeader && (
                    <p className="px-3 pb-1 pt-3 text-[10px] font-black uppercase tracking-widest text-on-surface-faint">
                      {t(...item.section!)}
                    </p>
                  )}
                  <Link
                    href={item.href}
                    onClick={() => setMobileMenuOpen(false)}
                    aria-current={isActive ? "page" : undefined}
                    className={`
                      group flex items-center space-x-3 px-3 py-2.5 rounded-xl text-xs font-semibold
                      transition-all duration-150 relative
                      ${
                        isActive
                          ? "bg-primary-container text-primary"
                          : "text-on-surface-muted hover:text-on-surface hover:bg-surface-container"
                      }
                    `}
                  >
                    {isActive && (
                      <span className="absolute left-[-2px] top-1/2 -translate-y-1/2 h-5 w-[3px] rounded-r-full bg-primary" />
                    )}
                    <Icon
                      className={`w-4 h-4 transition-transform duration-150 ${
                        isActive
                          ? "text-primary"
                          : "text-on-surface-faint group-hover:text-on-surface-muted group-hover:scale-110"
                      }`}
                    />
                    <span>{t(...item.label)}</span>
                    {item.href === "/admin/payments" && reviewCount > 0 && (
                      <span
                        className="ml-auto inline-flex min-w-5 items-center justify-center rounded-full bg-warning px-1.5 py-0.5 text-[10px] font-black leading-none text-on-warning"
                        aria-label={`${reviewCount} ${t("payments waiting for review", "ክፍያዎች በግምገማ በመጠበቅ ላይ", "kaffaltii gamaggama eegaa jiru")}`}
                      >
                        {reviewBadge}
                      </span>
                    )}
                  </Link>
                </div>
              );
            })}
          </nav>
        </div>

        {/* User / Logout */}
        <div className="pt-4 border-t border-outline-variant/40 space-y-3">
          <div className="flex items-center justify-between px-1">
            <div className="flex items-center space-x-2.5">
              <div className="w-8 h-8 rounded-full bg-primary-container border border-outline-variant flex items-center justify-center font-bold text-on-primary-container text-xs">
                {userProfile?.name?.charAt(0).toUpperCase()}
              </div>
              <div className="text-left">
                <p className="text-xs font-semibold text-on-surface leading-tight">
                  {userProfile?.name}
                </p>
                <p className="text-[10px] text-on-surface-faint font-medium">
                  {t(
                    ...labelOf(USER_ROLE_LABELS, userProfile?.role ?? ""),
                  )}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={handleLogout}
              className="flex h-11 w-11 items-center justify-center text-danger hover:bg-danger-container rounded-lg transition-colors"
              title={t("Log out", "ውጣ", "Ba'i")}
              aria-label={t("Log out", "ውጣ", "Ba'i")}
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main column: topbar + content */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Desktop topbar */}
        <header
          id="admin-topbar"
          className="no-print sticky top-0 z-30 hidden md:flex items-center justify-between gap-4 px-8 h-16 bg-surface/85 backdrop-blur-md border-b border-outline-variant/40"
        >
          <div className="min-w-0 flex items-baseline gap-3">
            <span className="text-[15px] font-bold text-on-surface tracking-tight truncate">
              {pageTitle}
            </span>
            {currentSection && (
              <span className="hidden lg:inline text-[10px] font-bold uppercase tracking-widest text-on-surface-faint">
                {t(...currentSection)}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setPaletteOpen(true)}
              className="flex h-11 items-center gap-2 rounded-full border border-outline-variant/60 bg-surface-container-lowest px-3 text-xs text-on-surface-muted shadow-xs transition-colors hover:bg-surface-container hover:text-on-surface"
              aria-label={t(
                "Open command palette",
                "የትዕዛዝ ፓሌት ክፈት",
                "Paaleettii ajajaa bani",
              )}
            >
              <Search className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="hidden xl:inline">
                {t("Search…", "ፈልግ…", "Barbaadi…")}
              </span>
              <kbd className="hidden rounded border border-outline-variant/70 bg-surface-container-low px-1.5 py-0.5 font-sans text-[10px] font-semibold text-on-surface-faint lg:inline">
                Ctrl K
              </kbd>
            </button>

            <div
              className="hidden xl:flex items-center gap-2 pl-1 pr-3 h-9 rounded-full bg-surface-container-lowest border border-outline-variant/60 shadow-xs"
              title={userProfile?.name}
            >
              <div className="w-6 h-6 rounded-full bg-primary-container flex items-center justify-center font-bold text-on-primary-container text-[11px]">
                {userProfile?.name?.charAt(0).toUpperCase()}
              </div>
              <div className="leading-tight text-left">
                <p className="text-[11px] font-bold text-on-surface truncate max-w-28">
                  {userProfile?.name}
                </p>
              </div>
            </div>

            <div
              className="flex items-center gap-1.5 h-9 px-3 rounded-full bg-surface-container-lowest border border-outline-variant/60 shadow-xs"
              title={connectionTitle}
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  connectionStatus === "connected"
                    ? "bg-success"
                    : connectionStatus === "connecting"
                      ? "bg-warning animate-pulse"
                      : connectionStatus === "idle"
                        ? "bg-outline"
                        : "bg-danger"
                }`}
              />
              <span
                className={`text-[10px] font-bold uppercase tracking-wider ${
                  connectionStatus === "connected"
                    ? "text-success"
                    : connectionStatus === "connecting"
                      ? "text-warning"
                      : connectionStatus === "idle"
                        ? "text-on-surface-faint"
                        : "text-danger"
                }`}
              >
                {connectionLabel}
              </span>
            </div>

            <SoundToggle />

            <LanguageSwitcher variant="admin" />

            <div className="bg-surface-container-lowest border border-outline-variant/60 rounded-full shadow-xs">
              <NotificationBell branchId={selectedBranch?.id} />
            </div>
          </div>
        </header>

        {/* Main content */}
        <main
          id="main-content"
          tabIndex={-1}
          className="flex-1 p-4 md:p-8 pb-24 md:pb-8 max-w-7xl mx-auto w-full outline-none"
        >
          {connectionStatus === "disconnected" && (
            <div
              role="status"
              className="mb-4 flex items-start gap-3 rounded-2xl border border-danger/30 bg-danger/10 px-4 py-3 text-xs"
            >
              <span className="mt-1.5 w-2 h-2 rounded-full bg-danger animate-pulse shrink-0" />
              <div className="min-w-0 flex-1">
                <p className="font-bold text-on-surface">
                  {t("Connection lost — reconnecting…", "ግንኙነት ተቋርጧል — በድጋሚ በመገናኘት ላይ…", "Wal qunnamtiin addaan citeera — irra deebi'amee wal qunnamaa jira…")}
                </p>
                <p className="text-on-surface-muted mt-0.5">
                  {t("Live updates are paused. Anything missed will be replayed automatically when the connection returns.", "ቀጥታ ዝማኔዎች �ቆመዋል። የቀረው ግንኙነቱ ሲመለስ በራስ-ሰር ይታደሳል።", "Haaromsi kallattii dhaabateera. Kan hafe wal qunnamtiin yeroo deebi'u ofumaan ni irra deebi'ama.")}
                </p>
              </div>
            </div>
          )}
          {serverDeniedHere !== null ? (
            <AccessDenied role={role} message={serverDeniedHere || undefined} />
          ) : (
            children
          )}
        </main>
      </div>

      {/* Mobile bottom tab bar */}
      <nav
        data-testid="admin-bottom-nav"
        className="no-print md:hidden fixed bottom-0 inset-x-0 z-40 bg-surface-container-lowest/95 backdrop-blur border-t border-outline-variant/60 shadow-[0_-4px_16px_rgba(0,0,0,0.06)]"
        aria-label={t("Primary", "ዋና", "Ijoo")}
      >
        <div className="flex items-stretch px-2 pt-1.5 pb-[calc(0.75rem+env(safe-area-inset-bottom))] gap-1">
          {[
            ...bottomNav,
            {
              id: "menu",
              label: ["Menu", "ምናሌ", "Menyuu"],
              href: "",
              icon: Menu,
            } as AdminNavItem,
          ].map((item) => {
            const isMenu = item.href === "";
            const Icon = isMenu ? Menu : item.icon;
            const isActive =
              !isMenu &&
              (item.href === "/admin"
                ? pathname === "/admin"
                : pathname === item.href ||
                  pathname.startsWith(`${item.href}/`));

            if (isMenu) {
              return (
                <button
                  key="nav-more"
                  type="button"
                  onClick={() => setMobileMenuOpen((current) => !current)}
                  aria-label={t("All", "ሁሉም", "Hunda")}
                  className="flex flex-1 flex-col items-center justify-center gap-1 rounded-2xl min-h-[58px] transition-colors"
                >
                  <span
                    className={`flex items-center justify-center w-full rounded-full px-6 transition-all ${
                      mobileMenuOpen
                        ? "text-primary bg-primary-container py-1"
                        : "text-on-surface-faint py-0.5"
                    }`}
                  >
                    <Icon className="w-[22px] h-[22px]" />
                  </span>
                  <span
                    className={`text-[10px] font-semibold leading-none ${
                      mobileMenuOpen
                        ? "text-primary"
                        : "text-on-surface-faint"
                    }`}
                  >
                    {t("All", "ሁሉም", "Hunda")}
                  </span>
                </button>
              );
            }

            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileMenuOpen(false)}
                aria-current={isActive ? "page" : undefined}
                className="flex flex-1 flex-col items-center justify-center gap-1 rounded-2xl min-h-[58px] transition-colors"
              >
                <span
                  className={`relative flex items-center justify-center w-full rounded-full px-6 transition-all ${
                    isActive
                      ? "text-primary bg-primary-container py-1"
                      : "text-on-surface-faint py-0.5 hover:text-on-surface-muted"
                  }`}
                >
                  <Icon className="w-[22px] h-[22px]" />
                  {item.href === "/admin/payments" && reviewCount > 0 && (
                    <span className="absolute right-3 top-0 inline-flex min-w-4 items-center justify-center rounded-full bg-warning px-1 text-[9px] font-black leading-4 text-on-warning">
                      {reviewBadge}
                    </span>
                  )}
                </span>
                <span
                  className={`text-[10px] font-semibold leading-none ${
                    isActive ? "text-primary" : "text-on-surface-faint"
                  }`}
                >
                  {t(...item.label)}
                </span>
              </Link>
            );
          })}
        </div>
      </nav>

      <AdminNotificationToast toast={toast} onDismiss={() => setToast(null)} />
      {paletteOpen && (
        <CommandPalette open onOpenChange={setPaletteOpen} />
      )}
    </div>
  );
}

export default function AdminShell({ children }: AdminShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { t } = useLanguage();

  const isMounted = useSyncExternalStore(
    subscribe,
    getSnapshot,
    getServerSnapshot,
  );

  const isLoginPage = pathname === "/admin/login";

  const token =
    isMounted && typeof window !== "undefined"
      ? localStorage.getItem("admin_token")
      : null;

  const isAuthorized = isLoginPage || Boolean(token);

  const {
    data: userProfile,
    isLoading: isUserLoading,
    isError: isUserError,
  } = useQuery({
    queryKey: ["adminUser"],
    queryFn: adminApi.getMe,
    enabled: Boolean(token) && !isLoginPage,
    retry: false,
  });

  const role = userProfile?.role ?? null;

  /* Authentication guard. */
  useEffect(() => {
    if (isMounted && !isLoginPage && !token) {
      router.replace("/admin/login");
    }
  }, [isMounted, isLoginPage, token, router]);

  /* Reject missing/invalid profiles. */
  useEffect(() => {
    if (!isMounted || isLoginPage || !token || isUserLoading) {
      return;
    }

    if (isUserError || !userProfile || !role) {
      localStorage.removeItem("admin_token");
      queryClient.clear();
      router.replace("/admin/login");
    }
  }, [
    isMounted,
    isLoginPage,
    token,
    isUserLoading,
    isUserError,
    userProfile,
    role,
    router,
    queryClient,
  ]);

  /* Login page does not use the admin shell. */
  if (isLoginPage) {
    return <>{children}</>;
  }

  /* Loading/authentication state. */
  if (!isMounted || !isAuthorized || isUserLoading) {
    return (
      <div className="min-h-screen bg-surface flex items-center justify-center">
        <div
          role="status"
          className="flex flex-col items-center gap-3"
        >
          <div
            className="w-8 h-8 border-4 border-primary border-t-transparent rounded-full animate-spin"
            aria-hidden="true"
          />
          <span className="text-xs font-medium text-on-surface-muted">
            {t("Loading…", "በመጫን ላይ…", "Fe'aa jira…")}
          </span>
        </div>
      </div>
    );
  }

  if (!role || !userProfile) {
    return (
      <div className="min-h-screen bg-surface flex items-center justify-center p-6">
        <div className="max-w-sm w-full bg-surface-container-lowest border border-outline-variant rounded-2xl p-6 text-center">
          <ShieldAlert className="w-8 h-8 text-danger mx-auto" />
          <h1 className="text-base font-bold text-on-surface mt-3">
            {t(
              "Access could not be verified",
              "መዳረሻን ማረጋገጥ አልተቻለም",
              "Argaa mirkaneessuu hin dandeenye",
            )}
          </h1>
          <p className="text-xs text-on-surface-muted mt-2">
            {t(
              "Your account role could not be determined. Please sign in again.",
              "የመለያዎ ሚና ሊታወቅ አልቻለም። እባክዎ እንደገና ይግቡ።",
              "Gaheen akaawuntii keessanii adda baafamuu hin dandeenye. Maaloo irra deebi'aa seenaa.",
            )}
          </p>
          <button
            type="button"
            onClick={() => {
              localStorage.removeItem("admin_token");
              queryClient.clear();
              router.replace("/admin/login");
            }}
            className="mt-5 px-4 py-2 bg-primary text-on-primary rounded-xl text-xs font-semibold hover:brightness-110 transition-all"
          >
            {t(
              "Return to Login",
              "ወደ መግቢያ ተመለስ",
              "Gara Seensaa Deebi'i",
            )}
          </button>
        </div>
      </div>
    );
  }

  return (
    <BranchProvider userProfile={userProfile}>
      <AdminShellInner userProfile={userProfile}>
        {children}
      </AdminShellInner>
    </BranchProvider>
  );
}
