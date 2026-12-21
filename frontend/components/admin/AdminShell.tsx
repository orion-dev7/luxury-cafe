"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";
import { useBranch, BranchProvider } from "@/contexts/BranchContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { useAdminSSE } from "@/hooks/useAdminSSE";
import { AdminNotificationToast } from "./AdminNotificationToast";
import { WaitersPingButton } from "./WaitersPingButton";
import { NotificationBell } from "./NotificationBell";
import { BranchSwitcher } from "./BranchSwitcher";
import AccessDenied from "./AccessDenied";
import OnboardingHint from "./OnboardingHint";

import {
  LayoutDashboard,
  FolderTree,
  UtensilsCrossed,
  Tag,
  QrCode,
  Settings,
  LogOut,
  Menu,
  X,
  Store,
  BarChart3,
  ClipboardList,
  Building2,
  LayoutGrid,
  Receipt,
  Users,
  Box,
  FileText,
  BadgeDollarSign,
  ShieldAlert,
  TrendingUp,
  LineChart,
  BellRing,
  HandCoins,
  Globe,
  Activity,
  ShoppingCart,
  Gauge,
  type LucideIcon,
} from "lucide-react";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { adminApi } from "@/lib/api/admin";
import type { UserRole, AdminUser } from "@/types";

interface AdminShellProps {
  children: React.ReactNode;
}

interface NavItem {
  label: string;
  href: string;
  icon: LucideIcon;
  roles: UserRole[];
  section?: string;
}

const ALL_NAV_ITEMS: NavItem[] = [
  {
    label: "Dashboard",
    href: "/admin",
    icon: LayoutDashboard,
    roles: ["OWNER", "MANAGER"],
    section: "Overview",
  },
  {
    label: "Cashier",
    href: "/admin/cashier",
    icon: Receipt,
    roles: ["OWNER", "MANAGER", "CASHIER"],
    section: "Service",
  },
  {
    label: "Cashier Performance",
    href: "/admin/cashier-performance",
    icon: Gauge,
    roles: ["OWNER", "MANAGER", "CASHIER"],
    section: "Service",
  },
  {
    label: "Settlement",
    href: "/admin/settlement",
    icon: HandCoins,
    roles: ["OWNER", "MANAGER", "CASHIER"],
    section: "Service",
  },
  {
    label: "Tables",
    href: "/admin/tables",
    icon: LayoutGrid,
    roles: ["OWNER", "MANAGER", "WAITER"],
    section: "Service",
  },
  {
    label: "Orders",
    href: "/admin/orders",
    icon: ClipboardList,
    roles: ["OWNER", "MANAGER", "WAITER"],
    section: "Service",
  },
  {
    label: "Waiter Performance",
    href: "/admin/performance",
    icon: TrendingUp,
    roles: ["OWNER", "MANAGER", "WAITER"],
    section: "Service",
  },
  {
    label: "My Sales",
    href: "/admin/order-history",
    icon: LineChart,
    roles: ["WAITER"],
    section: "Service",
  },
  {
    label: "Notifications",
    href: "/admin/notifications",
    icon: BellRing,
    roles: ["OWNER", "MANAGER", "CASHIER", "WAITER"],
    section: "Service",
  },
  {
    label: "Categories",
    href: "/admin/categories",
    icon: FolderTree,
    roles: ["OWNER", "MANAGER"],
    section: "Menu",
  },
  {
    label: "Foods",
    href: "/admin/foods",
    icon: UtensilsCrossed,
    roles: ["OWNER", "MANAGER"],
    section: "Menu",
  },
  {
    label: "Promotions",
    href: "/admin/promotions",
    icon: Tag,
    roles: ["OWNER", "MANAGER"],
    section: "Menu",
  },
  {
    label: "Staff",
    href: "/admin/staff",
    icon: Users,
    roles: ["OWNER", "MANAGER"],
    section: "Team",
  },
  {
    label: "Branches",
    href: "/admin/branches",
    icon: Building2,
    roles: ["OWNER"],
    section: "Team",
  },
  {
    label: "Inventory",
    href: "/admin/inventory",
    icon: Box,
    roles: ["OWNER", "MANAGER"],
    section: "Back Office",
  },
  {
    label: "Expenses",
    href: "/admin/expenses",
    icon: BadgeDollarSign,
    roles: ["OWNER", "MANAGER"],
    section: "Back Office",
  },
  {
    label: "Purchases",
    href: "/admin/purchases",
    icon: ShoppingCart,
    roles: ["OWNER", "MANAGER"],
    section: "Back Office",
  },
  {
    label: "Activity",
    href: "/admin/activity",
    icon: Activity,
    roles: ["OWNER", "MANAGER"],
    section: "Insights",
  },
  {
    label: "Reports",
    href: "/admin/reports",
    icon: FileText,
    roles: ["OWNER", "MANAGER"],
    section: "Insights",
  },
  {
    label: "Analytics",
    href: "/admin/analytics",
    icon: BarChart3,
    roles: ["OWNER"],
    section: "Insights",
  },
  {
    label: "QR Code",
    href: "/admin/qr",
    icon: QrCode,
    roles: ["OWNER", "MANAGER"],
    section: "Brand",
  },
  {
    label: "Settings",
    href: "/admin/settings",
    icon: Settings,
    roles: ["OWNER"],
    section: "Brand",
  },
];

const ROUTE_RULES: Array<{
  prefix: string;
  roles: UserRole[];
}> = [
  {
    prefix: "/admin/cashier-performance",
    roles: ["OWNER", "MANAGER", "CASHIER"],
  },
  {
    prefix: "/admin/cashier",
    roles: ["OWNER", "MANAGER", "CASHIER"],
  },
  {
    prefix: "/admin/settlement",
    roles: ["OWNER", "MANAGER", "CASHIER"],
  },
  {
    prefix: "/admin/tables",
    roles: ["OWNER", "MANAGER", "WAITER"],
  },
  {
    prefix: "/admin/orders",
    roles: ["OWNER", "MANAGER", "WAITER"],
  },
  {
    prefix: "/admin/performance",
    roles: ["OWNER", "MANAGER", "WAITER"],
  },
  {
    prefix: "/admin/notifications",
    roles: ["OWNER", "MANAGER", "CASHIER", "WAITER"],
  },
  {
    prefix: "/admin/order-history",
    roles: ["WAITER"],
  },
  {
    prefix: "/admin/categories",
    roles: ["OWNER", "MANAGER"],
  },
  {
    prefix: "/admin/foods",
    roles: ["OWNER", "MANAGER"],
  },
  {
    prefix: "/admin/promotions",
    roles: ["OWNER", "MANAGER"],
  },
  {
    prefix: "/admin/staff",
    roles: ["OWNER", "MANAGER"],
  },
  {
    prefix: "/admin/branches",
    roles: ["OWNER"],
  },
  {
    prefix: "/admin/inventory",
    roles: ["OWNER", "MANAGER"],
  },
  {
    prefix: "/admin/expenses",
    roles: ["OWNER", "MANAGER"],
  },
  {
    prefix: "/admin/purchases",
    roles: ["OWNER", "MANAGER"],
  },
  {
    prefix: "/admin/activity",
    roles: ["OWNER", "MANAGER"],
  },
  {
    prefix: "/admin/reports",
    roles: ["OWNER", "MANAGER"],
  },
  {
    prefix: "/admin/analytics",
    roles: ["OWNER"],
  },
  {
    prefix: "/admin/qr",
    roles: ["OWNER", "MANAGER"],
  },
  {
    prefix: "/admin/settings",
    roles: ["OWNER"],
  },
];

function subscribe() {
  return () => {};
}

function getSnapshot() {
  return true;
}

function getServerSnapshot() {
  return false;
}

function getRouteRule(
  pathname: string,
): { prefix: string; roles: UserRole[] } | undefined {
  // Dashboard is handled separately because /admin is the
  // parent prefix for every protected admin route.
  if (pathname === "/admin") {
    return { prefix: "/admin", roles: ["OWNER", "MANAGER"] };
  }

  return ROUTE_RULES.find(
    (item) =>
      pathname === item.prefix || pathname.startsWith(`${item.prefix}/`),
  );
}

/** Route is known but the current role is not allowed to use it.
 *  (Unknown routes and the bare /admin dashboard fall through to the
 *  redirect logic instead of rendering the denied panel.) */
function isExplicitlyForbidden(pathname: string, role: UserRole): boolean {
  if (pathname === "/admin") {
    return false;
  }
  const rule = getRouteRule(pathname);
  return rule ? !rule.roles.includes(role) : false;
}

const DEFAULT_ROUTE_BY_ROLE: Record<UserRole, string> = {
  OWNER: "/admin",
  MANAGER: "/admin",
  CASHIER: "/admin/cashier",
  WAITER: "/admin/tables",
};

function AdminShellInner({ children, userProfile }: { children: React.ReactNode; userProfile: AdminUser }) {
  const pathname = usePathname();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { language, toggleLanguage, t } = useLanguage();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  // Server 403s are scoped to the pathname they occurred on; navigating away
  // naturally invalidates the entry without a clearing effect.
  const [serverDenied, setServerDenied] = useState<{ pathname: string; message: string } | null>(null);

  const { selectedBranch, canSwitchBranch } = useBranch();
  const { toast, setToast, connectionStatus } = useAdminSSE(selectedBranch?.id);

  const role = (userProfile?.role ?? null) as UserRole | null;
  const navItems = role
    ? ALL_NAV_ITEMS.filter((item) => item.roles.includes(role))
    : [];

  // A page-level data request came back 403 (role drift) — surface an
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

  const explicitlyForbidden = role ? isExplicitlyForbidden(pathname, role) : false;
  const serverDeniedHere =
    serverDenied && serverDenied.pathname === pathname ? serverDenied.message : null;
  const denied = explicitlyForbidden
    ? {
        roles: getRouteRule(pathname)?.roles ?? [],
        message: undefined as string | undefined,
      }
    : serverDeniedHere != null
      ? { roles: [], message: serverDeniedHere || undefined }
      : null;

  // Mobile bottom tab bar: prefer the most-used routes, fill the rest.
  const PRIME_HREFS = [
    "/admin/cashier",
    "/admin/tables",
    "/admin/orders",
    "/admin",
    "/admin/settlement",
    "/admin/reports",
    "/admin/inventory",
  ];
  const bottomNav: NavItem[] = [];
  for (const href of PRIME_HREFS) {
    const item = navItems.find((i) => i.href === href);
    if (item) bottomNav.push(item);
    if (bottomNav.length === 4) break;
  }
  if (bottomNav.length < 4) {
    for (const item of navItems) {
      if (bottomNav.length === 4) break;
      if (!bottomNav.some((b) => b.href === item.href)) bottomNav.push(item);
    }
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

  const langLabel = language === "am" ? "English" : "አማርኛ";

  const currentNav = navItems.find(
    (item) => pathname === item.href || pathname.startsWith(`${item.href}/`),
  );
  const pageTitle = currentNav ? t(currentNav.label) : t("Digital Menu");
  const currentSection = currentNav?.section;

  const handleLogout = () => {
    localStorage.removeItem("admin_token");
    queryClient.clear();
    router.replace("/admin/login");
  };

  return (
    <div className="min-h-screen bg-surface flex flex-col md:flex-row font-sans antialiased">
      <a href="#main-content" className="skip-link">
        {t("Skip to content")}
      </a>

      {/* Mobile top bar */}
      <div className="no-print md:hidden bg-surface-container-lowest border-b border-outline-variant/60 px-4 py-2.5 flex items-center justify-between sticky top-0 z-30 shadow-xs">
        <div className="flex items-center space-x-2.5">
          <div className="w-8 h-8 rounded-lg bg-primary flex items-center justify-center text-on-primary font-bold text-sm shadow-sm">
            <Store className="w-4 h-4" />
          </div>

          <span className="font-semibold text-on-surface text-sm tracking-tight truncate max-w-25 sm:max-w-none">
            {t("Digital Menu")}
          </span>
        </div>

        <div className="flex items-center gap-1">
          <span
            className="hidden xs:flex items-center gap-1.5 h-[26px] px-2 rounded-full text-[9px] font-bold uppercase tracking-wider border"
            title={
              connectionStatus === "connected"
                ? t("Connected to real-time updates")
                : connectionStatus === "connecting"
                  ? t("Connecting to real-time updates…")
                  : t("Disconnected — reconnecting…")
            }
          >
            <span
              className={`w-1.5 h-1.5 rounded-full ${
                connectionStatus === "connected"
                  ? "bg-success"
                  : connectionStatus === "connecting"
                    ? "bg-warning animate-pulse"
                    : "bg-danger"
              }`}
            />
            <span
              className={
                connectionStatus === "connected"
                  ? "text-success"
                  : connectionStatus === "connecting"
                    ? "text-warning"
                    : "text-danger"
              }
            >
              {connectionStatus === "connected"
                ? t("Live")
                : connectionStatus === "connecting"
                  ? t("Syncing")
                  : t("Offline")}
            </span>
          </span>

          <button
            type="button"
            onClick={toggleLanguage}
            className="touch-target p-1.5 rounded-lg text-on-surface-muted hover:bg-surface-container transition-colors text-[11px] font-semibold"
            aria-label={langLabel}
            title={langLabel}
          >
            <Globe className="w-4.5 h-4.5 inline-block mr-1 text-on-surface-faint" />
            {langLabel}
          </button>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((current) => !current)}
            className="touch-target p-1.5 rounded-lg text-on-surface-muted hover:bg-surface-container transition-colors"
            aria-label={t("Toggle navigation")}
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
                {t("Digital Menu")}
              </h2>

              <p className="text-[11px] font-medium text-on-surface-faint">
                {t("Restaurant Management")}
              </p>
            </div>
          </div>

          {/* Branch selector */}
          {canSwitchBranch ? (
            <div className="md:block pt-1">
              <label className="block text-[10px] font-bold uppercase tracking-wider text-on-surface-faint mb-1.5 px-1">
                {t("Active Branch")}
              </label>

              <BranchSwitcher variant="sidebar" />
            </div>
          ) : (
            <div className="md:block pt-1">
              <label className="block text-[10px] font-bold uppercase tracking-wider text-on-surface-faint mb-1.5 px-1">
                {t("Current Branch")}
              </label>
              <div className="flex items-center gap-2 px-3 py-2 bg-surface-container border border-outline-variant rounded-xl text-xs font-semibold text-on-surface">
                <Building2 className="w-4 h-4 text-on-surface-faint" />
                <span className="truncate">{selectedBranch?.name || t("Branch")}</span>
              </div>
            </div>
          )}

          {/* Navigation */}
          <nav className="space-y-4 pt-1 overflow-y-auto max-h-[calc(100vh-220px)] pr-0.5">
            {(() => {
              return navItems.map((item, index) => {
                const Icon = item.icon;
                const isActive =
                  pathname === item.href || pathname.startsWith(`${item.href}/`);
                const showHeader =
                  item.section && item.section !== navItems[index - 1]?.section;

                return (
                  <div key={item.href}>
                    {showHeader && (
                      <p className="px-3 pb-1 pt-3 text-[10px] font-black uppercase tracking-widest text-on-surface-faint">
                        {t(item.section!)}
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

                      <span>{t(item.label)}</span>

                      {isActive && (
                        <span className="absolute right-2.5 w-1.5 h-1.5 rounded-full bg-success" />
                      )}
                    </Link>
                  </div>
                );
              });
            })()}
          </nav>
        </div>

        {/* User / Logout */}
        <div className="pt-4 border-t border-outline-variant/40 space-y-3">
          <div className="flex items-center justify-between px-1">
            <div className="flex items-center space-x-2.5">
              <div className="w-8 h-8 rounded-full bg-primary-container border border-outline-variant flex items-center justify-center font-bold text-on-primary-container text-xs">
                {userProfile?.name.charAt(0).toUpperCase()}
              </div>

              <div className="text-left">
                <p className="text-xs font-semibold text-on-surface leading-tight">
                  {userProfile?.name}
                </p>

                <p className="text-[10px] text-on-surface-faint font-medium">
                  {userProfile?.role}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={handleLogout}
              className="p-2 text-danger hover:bg-danger-container rounded-lg transition-colors"
              title={t("Log out")}
              aria-label={t("Log out")}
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
            <h1 className="text-[15px] font-bold text-on-surface tracking-tight truncate">
              {pageTitle}
            </h1>
            {currentSection && (
              <span className="hidden lg:inline text-[10px] font-bold uppercase tracking-widest text-on-surface-faint">
                {t(currentSection)}
              </span>
            )}
          </div>

          <div className="flex items-center gap-2">
            <div className="hidden xl:flex items-center gap-2 pl-1 pr-3 h-9 rounded-full bg-surface-container-lowest border border-outline-variant/60 shadow-xs" title={userProfile?.name}>
              <div className="w-6 h-6 rounded-full bg-primary-container flex items-center justify-center font-bold text-on-primary-container text-[11px]">
                {userProfile?.name.charAt(0).toUpperCase()}
              </div>
              <div className="leading-tight text-left">
                <p className="text-[11px] font-bold text-on-surface truncate max-w-28">
                  {userProfile?.name}
                </p>
              </div>
            </div>
            <div
              className="flex items-center gap-1.5 h-9 px-3 rounded-full bg-surface-container-lowest border border-outline-variant/60 shadow-xs"
              title={
                connectionStatus === "connected"
                  ? t("Connected to real-time updates")
                  : connectionStatus === "connecting"
                    ? t("Connecting to real-time updates…")
                    : t("Disconnected — reconnecting…")
              }
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  connectionStatus === "connected"
                    ? "bg-success"
                    : connectionStatus === "connecting"
                      ? "bg-warning animate-pulse"
                      : "bg-danger"
                }`}
              />
              <span
                className={`text-[10px] font-bold uppercase tracking-wider ${
                  connectionStatus === "connected"
                    ? "text-success"
                    : connectionStatus === "connecting"
                      ? "text-warning"
                      : "text-danger"
                }`}
              >
                {connectionStatus === "connected"
                  ? t("Live")
                  : connectionStatus === "connecting"
                    ? t("Syncing")
                    : t("Offline")}
              </span>
            </div>

            <button
              type="button"
              onClick={toggleLanguage}
              className="flex h-9 items-center gap-1.5 px-3 rounded-full bg-surface-container-lowest border border-outline-variant/60 shadow-xs hover:bg-surface-container transition-colors"
              aria-label={langLabel}
              title={langLabel}
            >
              <Globe className="w-4 h-4 text-on-surface-faint" />
              <span className="text-[10px] font-bold uppercase tracking-wider text-on-surface-muted">
                {langLabel}
              </span>
            </button>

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
          {denied ? (
            <AccessDenied role={role} roles={denied.roles} message={denied.message} />
          ) : (
            <>
              {role && pathname === DEFAULT_ROUTE_BY_ROLE[role] && (
                <OnboardingHint role={role} />
              )}
              {children}
            </>
          )}
        </main>
      </div>

      {/* Mobile bottom tab bar */}
      <nav
        data-testid="admin-bottom-nav"
        className="no-print md:hidden fixed bottom-0 inset-x-0 z-40 bg-surface-container-lowest/95 backdrop-blur border-t border-outline-variant/60 shadow-[0_-4px_16px_rgba(0,0,0,0.06)]"
        aria-label={t("Primary")}
      >
        <div className="flex items-stretch px-2 pt-1.5 pb-[calc(0.75rem+env(safe-area-inset-bottom))] gap-1">
          {[...bottomNav, { label: "Menu", href: "", icon: Menu, roles: [] } as NavItem].map(
            (item, index) => {
              const isMenu = index === bottomNav.length;
              const Icon = isMenu ? Menu : item.icon;
              const isActive =
                !isMenu &&
                (pathname === item.href || pathname.startsWith(`${item.href}/`));

              if (isMenu && item.href === "") {
                return (
                  <button
                    key="nav-more"
                    type="button"
                    onClick={() => setMobileMenuOpen((current) => !current)}
                    aria-label={t("All")}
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
                        mobileMenuOpen ? "text-primary" : "text-on-surface-faint"
                      }`}
                    >
                      {t("All")}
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
                    className={`flex items-center justify-center w-full rounded-full px-6 transition-all ${
                      isActive
                        ? "text-primary bg-primary-container py-1"
                        : "text-on-surface-faint py-0.5 hover:text-on-surface-muted"
                    }`}
                  >
                    <Icon className="w-[22px] h-[22px]" />
                  </span>
                  <span
                    className={`text-[10px] font-semibold leading-none ${
                      isActive ? "text-primary" : "text-on-surface-faint"
                    }`}
                  >
                    {t(item.label)}
                  </span>
                </Link>
              );
            },
          )}
        </div>
      </nav>

      <AdminNotificationToast toast={toast} onDismiss={() => setToast(null)} />
    </div>
  );
}

export default function AdminShell({ children }: AdminShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const queryClient = useQueryClient();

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

  /*
   * Authentication guard.
   */
  useEffect(() => {
    if (isMounted && !isLoginPage && !token) {
      router.replace("/admin/login");
    }
  }, [isMounted, isLoginPage, token, router]);

  /*
   * Never treat a missing/invalid role as OWNER.
   */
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

  /*
   * Protect direct URL navigation. Known-but-forbidden routes are rendered as
   * an AccessDenied panel (actionable); genuinely unknown /admin paths fall
   * back to the role's home route.
   */
  useEffect(() => {
    if (!isMounted || isLoginPage || !token || isUserLoading || !role) {
      return;
    }

    if (pathname.startsWith("/admin") && pathname !== "/admin" && !getRouteRule(pathname)) {
      router.replace(DEFAULT_ROUTE_BY_ROLE[role]);
    }
  }, [isMounted, isLoginPage, token, isUserLoading, role, pathname, router]);

  /*
   * Focused-role redirects.
   */
  useEffect(() => {
    if (!isMounted || isLoginPage || pathname !== "/admin" || !role) {
      return;
    }

    if (role === "CASHIER") {
      router.replace("/admin/cashier");
      return;
    }

    if (role === "WAITER") {
      router.replace("/admin/tables");
    }
  }, [isMounted, isLoginPage, pathname, role, router]);

  /*
   * Login page does not use the admin shell.
   */
  if (isLoginPage) {
    return <>{children}</>;
  }

  /*
   * Loading/authentication state.
   */
  if (!isMounted || !isAuthorized || isUserLoading) {
    return (
      <div className="min-h-screen bg-surface flex items-center justify-center">
        <div
          className="w-8 h-8 border-4 border-primary border-t-transparent rounded-full animate-spin"
          aria-label="Loading"
        />
      </div>
    );
  }

  if (!role || !userProfile) {
    return (
      <div className="min-h-screen bg-surface flex items-center justify-center p-6">
        <div className="max-w-sm w-full bg-surface-container-lowest border border-outline-variant rounded-2xl p-6 text-center">
          <ShieldAlert className="w-8 h-8 text-danger mx-auto" />

          <h1 className="text-base font-bold text-on-surface mt-3">
            Access could not be verified
          </h1>

          <p className="text-xs text-on-surface-muted mt-2">
            Your account role could not be determined. Please sign in again.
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
            Return to Login
          </button>
        </div>
      </div>
    );
  }

  return (
    <BranchProvider userProfile={userProfile}>
      <AdminShellInner userProfile={userProfile}>
        {children}
        {role === "WAITER" && <WaitersPingButton />}
      </AdminShellInner>
    </BranchProvider>
  );
}
