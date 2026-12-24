"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Image from "next/image";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import {
  Check,
  ChevronDown,
  MapPin,
  QrCode,
  Store,
  UtensilsCrossed,
} from "lucide-react";

import type { PublicBranch, RestaurantSettings } from "@/types";
import { useLanguage } from "@/contexts/LanguageContext";
import { useCart } from "@/contexts/CartContext";
import LanguageSwitcher from "@/components/shared/LanguageSwitcher";
import Modal from "@/components/shared/Modal";
import Button from "@/components/shared/Button";
import { optimizedImageUrl, shouldOptimizeImage } from "@/lib/cloudinary";

const MenuDrawer = dynamic(() => import("@/components/customer/MenuDrawer"), {
  ssr: false,
});

interface CustomerHeaderProps {
  settings: RestaurantSettings;
  branchId?: string;
  branches?: PublicBranch[];
}

export default function CustomerHeader({
  settings,
  branchId,
  branches = [],
}: CustomerHeaderProps) {
  const { t } = useLanguage();
  const router = useRouter();
  const {
    tableNumber,
    totalItems,
    clearCart,
    setBranchId,
    setTableNumber,
  } = useCart();

  const [menuOpen, setMenuOpen] = useState(false);
  const [pendingBranch, setPendingBranch] = useState<PublicBranch | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const menuTriggerRef = useRef<HTMLButtonElement | null>(null);
  const [drawerMounted, setDrawerMounted] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);

  const closeDrawer = useCallback(() => setDrawerOpen(false), []);
  const toggleDrawer = useCallback(() => {
    setMenuOpen(false);
    setDrawerMounted(true);
    setDrawerOpen((open) => !open);
  }, []);

  useEffect(() => {
    if (!drawerMounted || drawerOpen) return;
    const id = window.setTimeout(() => {
      menuTriggerRef.current?.focus({ preventScroll: true });
    }, 0);
    return () => window.clearTimeout(id);
  }, [drawerMounted, drawerOpen]);

  const currentBranchId = branchId || settings.id || "";
  const currentName = t(
    settings.name || "Luxury Café",
    settings.nameAm,
    settings.nameOm,
  );

  const logoUrl = settings.settings?.logoUrl || undefined;
  const logoSrc = optimizedImageUrl(logoUrl, 96);

  const closed = settings.isOpen === false;
  const notAccepting = !closed && settings.isAcceptingOrders === false;
  const openLabel = closed
    ? t("Closed", "ተዘግቷል", "Cufameera")
    : notAccepting
      ? t("Not accepting orders", "ትዕዛዝ አይቀበልም", "Ajaja Hin Fudhatu")
      : t("Open now", "አሁን ክፍት", "Amma Banameera");
  const tableLabel = t("Table", "ጠረጴዛ", "Minii");

  useEffect(() => {
    if (!menuOpen) return;
    const onPointerDown = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMenuOpen(false);
    };
    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [menuOpen]);

  const goToBranch = (branch: PublicBranch) => {
    setBranchId(branch.id);
    router.push(`/b/${branch.slug}`);
  };

  const handleSelectBranch = (branch: PublicBranch) => {
    if (branch.id === currentBranchId) {
      setMenuOpen(false);
      return;
    }
    setMenuOpen(false);
    if (totalItems > 0) {
      setPendingBranch(branch);
      return;
    }
    goToBranch(branch);
  };

  const confirmSwitch = () => {
    if (!pendingBranch) return;
    const next = pendingBranch;
    clearCart();
    setTableNumber("");
    setPendingBranch(null);
    goToBranch(next);
  };

  const hasBranches = branches.length > 1;

  return (
    <>
      <header
        className={`sticky top-0 transition-colors duration-200 ${
          drawerOpen
            ? "pointer-events-none z-[70] border-b border-transparent bg-transparent"
            : "z-30 border-b border-outline-variant/60 bg-surface/92 backdrop-blur-xl"
        }`}
      >
        <div className="mx-auto flex h-14 max-w-7xl items-center gap-1 px-2 xs:gap-1.5 xs:px-3 sm:gap-2 sm:px-4 md:px-8">
          <button
            ref={menuTriggerRef}
            type="button"
            onClick={toggleDrawer}
            aria-label={
              drawerOpen
                ? t("Close menu", "ምናሌ ዝጋ", "Menyuu Cufi")
                : t("Open menu", "ምናሌ ክፈት", "Menyuu Bani")
            }
            aria-expanded={drawerOpen}
            aria-controls="menu-drawer"
            className="pointer-events-auto inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-outline-variant/70 bg-surface-container-lowest text-on-surface shadow-md transition-all duration-200 hover:border-primary/40 hover:bg-surface-container-low active:scale-95"
          >
            <span
              className="relative flex h-[14px] w-[18px] flex-col justify-between"
              aria-hidden="true"
            >
              <span
                className={`block h-[2px] w-full rounded-full bg-current transition-all duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] ${
                  drawerOpen ? "translate-y-[6px] rotate-45" : ""
                }`}
              />
              <span
                className={`block h-[2px] w-full rounded-full bg-current transition-all duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] ${
                  drawerOpen ? "scale-x-0 opacity-0" : "opacity-100"
                }`}
              />
              <span
                className={`block h-[2px] w-full rounded-full bg-current transition-all duration-300 ease-[cubic-bezier(0.32,0.72,0,1)] ${
                  drawerOpen ? "-translate-y-[6px] -rotate-45" : ""
                }`}
              />
            </span>
          </button>

          {/* Brand mark + localized branch name */}
          <div
            className={`flex min-w-0 flex-1 items-center gap-2.5 transition-opacity duration-150 ${
              drawerOpen ? "pointer-events-none opacity-0" : "opacity-100"
            }`}
            aria-hidden={drawerOpen || undefined}
          >
            <div className="relative shrink-0">
              <div className="relative h-8 w-8 overflow-hidden rounded-lg bg-primary text-on-primary">
                {logoUrl ? (
                  <Image
                    src={logoSrc}
                    alt={currentName}
                    fill
                    sizes="32px"
                    unoptimized={!shouldOptimizeImage(logoSrc)}
                    className="object-cover"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center">
                    <UtensilsCrossed className="h-4 w-4" aria-hidden="true" />
                  </div>
                )}
              </div>
              <span
                className={`absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full ring-2 ring-surface sm:hidden ${
                  closed
                    ? "bg-danger"
                    : notAccepting
                      ? "bg-warning"
                      : "bg-success"
                }`}
                aria-hidden="true"
              />
            </div>
            <div className="hidden min-w-0 xs:block">
              <p className="hidden text-[9px] font-semibold uppercase leading-none tracking-[0.16em] text-on-surface-faint sm:block">
                {t("Luxury Café", "ላክሸሪ ካፌ", "Luxury Café")}
              </p>
              <p className="truncate font-display text-[15px] font-semibold leading-tight text-on-surface">
                {currentName}
              </p>
            </div>
            <span
              className={`hidden shrink-0 items-center gap-1.5 rounded-full px-2 py-0.5 text-[10px] font-semibold sm:inline-flex ${
                closed
                  ? "bg-danger-container text-on-danger-container"
                  : notAccepting
                    ? "bg-warning-container text-on-warning-container"
                    : "bg-success-container text-on-success-container"
              }`}
              title={openLabel}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  closed
                    ? "bg-danger"
                    : notAccepting
                      ? "bg-warning"
                      : "bg-success"
                }`}
                aria-hidden="true"
              />
              <span>{openLabel}</span>
            </span>
          </div>

          {/* Right-side controls */}
          <div className="flex shrink-0 items-center">
            <div
              className={`flex items-center gap-0.5 transition-opacity duration-150 xs:gap-1 sm:gap-2 ${
                drawerOpen ? "pointer-events-none opacity-0" : "opacity-100"
              }`}
              aria-hidden={drawerOpen || undefined}
            >
              {tableNumber && (
                <span
                  aria-label={`${tableLabel} ${tableNumber}`}
                  className="inline-flex h-7 shrink-0 items-center gap-0.5 rounded-full border border-outline-variant/70 bg-surface-container-lowest px-0.5 text-[10px] font-bold text-on-surface xs:px-1.5 sm:gap-1 sm:px-2.5 sm:text-[11px]"
                >
                  <QrCode className="h-3 w-3 text-primary sm:h-3.5 sm:w-3.5" aria-hidden="true" />
                  <span aria-hidden="true">
                    <span className="sm:hidden">#{tableNumber}</span>
                    <span className="hidden sm:inline">
                      {tableLabel} #{tableNumber}
                    </span>
                  </span>
                </span>
              )}

              <LanguageSwitcher variant="admin" />

              {hasBranches && (
                <div className="relative" ref={menuRef}>
                  <button
                    type="button"
                    onClick={() => setMenuOpen((open) => !open)}
                    aria-haspopup="menu"
                    aria-expanded={menuOpen}
                    aria-label={t("Switch branch", "ቅርንጫፍ ቀይር", "Damee Jijjiiri")}
                    className="inline-flex h-11 w-11 shrink-0 items-center justify-center gap-1 rounded-2xl border border-outline-variant/70 bg-surface-container-lowest px-0 text-xs font-semibold text-on-surface shadow-xs transition-colors hover:bg-surface-container-low sm:w-auto sm:justify-start sm:px-2.5"
                  >
                    <MapPin className="h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
                    <span className="hidden md:inline">
                      {t("Branches", "ቅርንጫፎች", "Damee")}
                    </span>
                    <ChevronDown
                      className={`hidden h-3.5 w-3.5 shrink-0 text-on-surface-muted transition-transform sm:block ${
                        menuOpen ? "rotate-180" : ""
                      }`}
                      aria-hidden="true"
                    />
                  </button>

                  {menuOpen && (
                    <div
                      role="menu"
                      aria-label={t("Choose a branch", "ቅርንጫፍ ይምረጡ", "Damee Filadhaa")}
                      className="absolute right-0 top-[calc(100%+10px)] z-50 w-[min(20rem,calc(100vw-2rem))] overflow-hidden rounded-2xl border border-outline-variant/70 bg-surface-container-lowest shadow-xl"
                    >
                      <div className="border-b border-outline-variant/60 px-4 py-3">
                        <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-accent">
                          {t("Choose a branch", "ቅርንጫፍ ይምረጡ", "Damee Filadhaa")}
                        </p>
                        <p className="mt-0.5 text-xs text-on-surface-muted">
                          {t(
                            "Each branch has its own menu and kitchen.",
                            "እያንዳንዱ ቅርንጫፍ የራሱ ምናሌ እና ኩሽና አለው።",
                            "Dameen tokkoon tokkoon isaa menyuu fi kushinaa mataa isaa qaba.",
                          )}
                        </p>
                      </div>
                      <div className="max-h-80 overflow-y-auto p-1.5">
                        {branches.map((branch) => {
                          const isCurrent = branch.id === currentBranchId;
                          const branchClosed = branch.isOpen === false;
                          const branchNotAccepting =
                            !branchClosed && branch.isAcceptingOrders === false;
                          return (
                            <button
                              key={branch.id}
                              type="button"
                              role="menuitemradio"
                              aria-checked={isCurrent}
                              onClick={() => handleSelectBranch(branch)}
                              className={`flex w-full items-start gap-2.5 rounded-xl px-3 py-2.5 text-left transition-colors ${
                                isCurrent
                                  ? "bg-primary-container/60"
                                  : "hover:bg-surface-container-low"
                              }`}
                            >
                              <span
                                className={`mt-1 h-2 w-2 shrink-0 rounded-full ${
                                  branchClosed
                                    ? "bg-danger"
                                    : branchNotAccepting
                                      ? "bg-warning"
                                      : "bg-success"
                                }`}
                                aria-hidden="true"
                              />
                              <span className="min-w-0 flex-1">
                                <span className="block truncate text-sm font-semibold text-on-surface">
                                  {t(branch.name, branch.nameAm, branch.nameOm)}
                                </span>
                                {branch.address && (
                                  <span className="mt-0.5 flex items-center gap-1 truncate text-[11px] text-on-surface-muted">
                                    <MapPin
                                      className="h-3 w-3 shrink-0"
                                      aria-hidden="true"
                                    />
                                    {branch.address}
                                  </span>
                                )}
                                <span className="mt-0.5 block text-[11px] text-on-surface-muted">
                                  {branchClosed
                                    ? t("Closed", "ተዘግቷል", "Cufameera")
                                    : branchNotAccepting
                                      ? t(
                                          "Not accepting orders",
                                          "ትዕዛዝ አይቀበልም",
                                          "Ajaja Hin Fudhatu",
                                        )
                                      : t("Open now", "አሁን ክፍት", "Amma Banameera")}
                                </span>
                              </span>
                              {isCurrent && (
                                <Check
                                  className="mt-0.5 h-4 w-4 shrink-0 text-primary"
                                  aria-hidden="true"
                                />
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </header>

      {drawerMounted && (
        <MenuDrawer
          isOpen={drawerOpen}
          onClose={closeDrawer}
          settings={settings}
          triggerRef={menuTriggerRef}
        />
      )}

      <Modal
        isOpen={Boolean(pendingBranch)}
        onClose={() => setPendingBranch(null)}
        title={t("Switch branch?", "ቅርንጫፍ ይቀይሩ?", "Damee Jijjiiruu?")}
        description={
          pendingBranch
            ? t(
                `Your cart has ${totalItems} item${totalItems === 1 ? "" : "s"} from ${currentName}. Switching to ${t(pendingBranch.name, pendingBranch.nameAm, pendingBranch.nameOm)} clears your cart.`,
                `ቅርጫትዎ ከ${currentName} ${totalItems} እቃ ይዟል። ወደ ${t(pendingBranch.name, pendingBranch.nameAm, pendingBranch.nameOm)} መቀየር ቅርጫትዎን ያጸዳል።`,
                `Gaariin kee ${currentName} irraa meeshaalee ${totalItems} qaba. Gara ${t(pendingBranch.name, pendingBranch.nameAm, pendingBranch.nameOm)} jijjiiruun gaarii kee ni haqa.`,
              )
            : undefined
        }
        size="sm"
        closeLabel={t("Close", "ዝጋ", "Cufi")}
      >
        <div className="flex flex-col-reverse gap-2 pt-4 sm:flex-row sm:justify-end">
          <Button
            variant="outline"
            onClick={() => setPendingBranch(null)}
            fullWidth
            className="sm:w-auto"
          >
            {t("Stay here", "እዚህ ይቆዩ", "Asitti Turi")}
          </Button>
          <Button
            variant="primary"
            onClick={confirmSwitch}
            icon={<Store className="h-4 w-4" />}
            fullWidth
            className="sm:w-auto"
          >
            {t("Clear cart & switch", "ቅርጫት አጽዳና ቀይር", "Gaarii Haquu & Jijjiiruu")}
          </Button>
        </div>
      </Modal>
    </>
  );
}
