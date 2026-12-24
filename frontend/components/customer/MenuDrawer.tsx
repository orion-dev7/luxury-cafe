"use client";

import {
  useEffect,
  useId,
  useRef,
  type ComponentType,
  type MouseEvent,
  type RefObject,
  type TouchEvent,
} from "react";
import { createPortal } from "react-dom";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";

import type { RestaurantSettings } from "@/types";
import { useLanguage } from "@/contexts/LanguageContext";
import { optimizedImageUrl, shouldOptimizeImage } from "@/lib/cloudinary";
import { LOCALE_LABELS, LOCALES, type Locale } from "@/lib/i18n";
import type { LocalizedLabel } from "@/lib/labels";
import { isWithinOpeningHours } from "@/lib/menu";

interface MenuDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  settings: RestaurantSettings;
  /** The hamburger trigger that should receive focus when the drawer closes. */
  triggerRef?: RefObject<HTMLButtonElement | null>;
}

type IconProps = { className?: string };

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

const LOCALE_SHORT_LABELS: Record<Locale, string> = {
  en: "EN",
  am: "አማ",
  om: "OM",
};

/* ─── Inline brand icons ─────────────────────────────────────────────── */

function MenuGlyph({ className = "h-[18px] w-[18px]" }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <rect x="5" y="3.5" width="14" height="17" rx="2.5" />
      <path d="M8.5 8.5h7M8.5 12h7M8.5 15.5h4.5" />
    </svg>
  );
}

function FeedbackGlyph({ className = "h-[18px] w-[18px]" }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M20.5 11.5a8.3 8.3 0 0 1-8.5 8.2 8.9 8.9 0 0 1-4-.95L3.5 20l1.25-4.05A8.1 8.1 0 0 1 3.5 11.5 8.3 8.3 0 0 1 12 3.3a8.3 8.3 0 0 1 8.5 8.2Z" />
      <path d="M8.6 11.5h.01M12 11.5h.01M15.4 11.5h.01" strokeWidth="2.4" />
    </svg>
  );
}

function ContactGlyph({ className = "h-[18px] w-[18px]" }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M6.6 3.8h2.9l1.4 3.5-1.9 1.4a13.4 13.4 0 0 0 5.3 5.3l1.4-1.9 3.5 1.4v2.9a2 2 0 0 1-2.2 2A16 16 0 0 1 4.6 6a2 2 0 0 1 2-2.2Z" />
    </svg>
  );
}

function ReviewGlyph({ className = "h-[18px] w-[18px]" }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="m12 3.6 2.55 5.17 5.7.83-4.13 4.02.98 5.68L12 16.62 6.9 19.3l.98-5.68L3.75 9.6l5.7-.83L12 3.6Z" />
    </svg>
  );
}

function LocationGlyph({ className = "h-[18px] w-[18px]" }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M12 21s6.5-5.5 6.5-11a6.5 6.5 0 1 0-13 0c0 5.5 6.5 11 6.5 11Z" />
      <circle cx="12" cy="10" r="2.2" />
    </svg>
  );
}

function CloseGlyph({ className = "h-[18px] w-[18px]" }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M6 6l12 12M18 6 6 18" />
    </svg>
  );
}

function GlobeGlyph({ className = "h-4 w-4" }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="9" />
      <path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18" />
    </svg>
  );
}

function CupGlyph({ className = "h-6 w-6" }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M5 8.5h11V14a4.5 4.5 0 0 1-4.5 4.5h-2A4.5 4.5 0 0 1 5 14V8.5Z" />
      <path d="M16 10h1.5a2.5 2.5 0 0 1 0 5H16" />
      <path d="M8.5 3.5c0 1-.8 1.2-.8 2.2M12 3.5c0 1-.8 1.2-.8 2.2" />
    </svg>
  );
}

function ArrowGlyph({ className = "h-3.5 w-3.5" }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M5 12h13M13 7l5 5-5 5" />
    </svg>
  );
}

function FacebookGlyph({ className = "h-[18px] w-[18px]" }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M13.5 21v-7.4h2.5l.4-2.9h-2.9V8.85c0-.84.23-1.41 1.44-1.41h1.54V4.85c-.27-.04-1.18-.11-2.24-.11-2.22 0-3.74 1.35-3.74 3.84v2.13H8v2.9h2.44V21h3.06Z" />
    </svg>
  );
}

function InstagramGlyph({ className = "h-[18px] w-[18px]" }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <rect x="3.5" y="3.5" width="17" height="17" rx="5" />
      <circle cx="12" cy="12" r="4" />
      <circle cx="17.2" cy="6.8" r="0.9" fill="currentColor" stroke="none" />
    </svg>
  );
}

function TikTokGlyph({ className = "h-[18px] w-[18px]" }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
      <path d="M16.6 3.5c.32 2.13 1.55 3.55 3.65 3.7v2.72c-1.28.06-2.5-.33-3.68-1.08v5.66c0 3.72-2.4 6.05-5.76 6-2.66-.04-4.85-1.8-5.34-4.3-.67-3.42 1.88-6.38 5.38-6.34.32 0 .64.03.95.09v2.82a3.1 3.1 0 0 0-1.03-.17 2.47 2.47 0 0 0-2.54 2.58 2.38 2.38 0 0 0 2.2 2.28c1.36.08 2.44-.86 2.44-2.44V3.5h3.73Z" />
    </svg>
  );
}

interface NavItem {
  id: string;
  label: LocalizedLabel;
  href: string;
  icon: ComponentType<IconProps>;
  active?: boolean;
  external?: boolean;
  onClick?: (event: MouseEvent<HTMLAnchorElement>) => void;
}

interface SocialItem {
  id: string;
  label: LocalizedLabel;
  href: string;
  icon: ComponentType<IconProps>;
}

function isHttpUrl(value: string | undefined | null): value is string {
  return Boolean(value && /^https?:\/\//i.test(value.trim()));
}

/**
 * Premium slide-in customer navigation drawer.
 * Portaled above the page, with focus trapping, scroll locking, swipe-to-close
 * and trilingual content derived from the active branch settings.
 */
export default function MenuDrawer({
  isOpen,
  onClose,
  settings,
  triggerRef,
}: MenuDrawerProps) {
  const { language, setLanguage, t } = useLanguage();
  const pathname = usePathname();
  const titleId = useId();
  const taglineId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const restoreFocusRef = useRef<HTMLElement | null>(null);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

  const currentName = t(
    settings.name || "Luxury Café",
    settings.nameAm,
    settings.nameOm,
  );
  const logoUrl = settings.settings?.logoUrl || undefined;
  const logoSrc = logoUrl ? optimizedImageUrl(logoUrl, 112) : "";

  const tagline =
    settings.description?.trim() ||
    t(
      "Ethiopian kitchen & coffee, served with warmth.",
      "የኢትዮጵያ ኩሽና እና ቡና፣ በሞቀ አስተናጋጅነት።",
      "Nyaata fi buna Itoophiyaa, keessummeessaa ho'aatiin.",
    );

  const scheduleOpen = isWithinOpeningHours(settings.openingHours);
  const openNow =
    settings.isOpen !== false &&
    scheduleOpen !== false &&
    settings.isAcceptingOrders !== false;
  const statusLabel = openNow
    ? t("Open now", "አሁን ክፍት", "Amma Banameera")
    : t("Closed", "ተዘግቷል", "Cufameera");

  const activeSocialUrl = (platforms: string[]) => {
    const links = settings.socialLinks ?? [];
    const match = links.find(
      (link) =>
        link &&
        link.isActive !== false &&
        isHttpUrl(link.url) &&
        platforms.includes(String(link.platform || "").toLowerCase()),
    );
    return match?.url.trim();
  };

  const website =
    settings.websiteUrl?.trim() || activeSocialUrl(["website"]) || "";
  const email = settings.email?.trim() || "";
  const phone = settings.phone?.trim() || "";
  const address = settings.address?.trim() || "";

  const mapsQuery = address || currentName;
  const reviewUrl =
    activeSocialUrl(["review", "google_review", "google-review", "google"]) ||
    `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
      `${currentName} ${address}`.trim(),
    )}`;
  const locationUrl = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(mapsQuery)}`;

  const feedbackSubject = t(
    `Feedback for ${currentName}`,
    `ስለ ${currentName} አስተያየት`,
    `Yaada ${currentName}`,
  );
  const feedbackHref = email
    ? `mailto:${email}?subject=${encodeURIComponent(feedbackSubject)}`
    : website || "#";
  const contactHref = phone
    ? `tel:${phone.replace(/[^\d+]/g, "")}`
    : email
      ? `mailto:${email}`
      : website || "#";

  const menuIsCurrent = pathname === "/" || pathname.startsWith("/b/");
  const menuHref =
    typeof window !== "undefined" && menuIsCurrent
      ? `${window.location.pathname}${window.location.search}`
      : "/";

  const closeThenGo = (
    event: MouseEvent<HTMLAnchorElement>,
    href: string,
  ) => {
    if (href === "#") event.preventDefault();
    onClose();
  };

  const handleMenuClick = (event: MouseEvent<HTMLAnchorElement>) => {
    if (!menuIsCurrent) {
      onClose();
      return;
    }
    event.preventDefault();
    onClose();
    const reduceMotion =
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.requestAnimationFrame(() => {
      window.scrollTo({ top: 0, behavior: reduceMotion ? "auto" : "smooth" });
    });
  };

  const navItems: NavItem[] = [
    {
      id: "menu",
      label: ["Menu", "ምናሌ", "Menyuu"],
      href: menuHref,
      icon: MenuGlyph,
      active: menuIsCurrent,
      onClick: handleMenuClick,
    },
    {
      id: "feedback",
      label: ["Feedback", "አስተያየት", "Yaada"],
      href: feedbackHref,
      icon: FeedbackGlyph,
      onClick: (event) => closeThenGo(event, feedbackHref),
    },
    {
      id: "contact",
      label: ["Contact Us", "ያግኙን", "Nu Qunnamaa"],
      href: contactHref,
      icon: ContactGlyph,
      onClick: (event) => closeThenGo(event, contactHref),
    },
    {
      id: "review",
      label: ["Review", "ግምገማ", "Gamaggama"],
      href: reviewUrl,
      icon: ReviewGlyph,
      external: isHttpUrl(reviewUrl),
      onClick: onClose,
    },
    {
      id: "location",
      label: ["Location", "አድራሻ", "Bakka"],
      href: locationUrl,
      icon: LocationGlyph,
      external: isHttpUrl(locationUrl),
      onClick: onClose,
    },
  ];

  const socials: SocialItem[] = (
    [
      {
        id: "facebook",
        label: ["Facebook", "Facebook", "Facebook"],
        href: activeSocialUrl(["facebook"]) || settings.facebookUrl,
        icon: FacebookGlyph,
      },
      {
        id: "instagram",
        label: ["Instagram", "Instagram", "Instagram"],
        href: activeSocialUrl(["instagram"]) || settings.instagramUrl,
        icon: InstagramGlyph,
      },
      {
        id: "tiktok",
        label: ["TikTok", "TikTok", "TikTok"],
        href: activeSocialUrl(["tiktok"]) || settings.tiktokUrl,
        icon: TikTokGlyph,
      },
    ] as Array<Omit<SocialItem, "href"> & { href?: string }>
  ).filter((item): item is SocialItem => isHttpUrl(item.href));

  /* ─── Focus trap, Escape and focus restore ─────────────────────────── */
  useEffect(() => {
    if (!isOpen) return;
    const trigger = triggerRef?.current ?? null;
    restoreFocusRef.current =
      typeof document !== "undefined"
        ? (document.activeElement as HTMLElement | null)
        : null;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        onClose();
        return;
      }
      if (event.key !== "Tab" || !panelRef.current) return;
      const focusable = Array.from(
        panelRef.current.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR),
      ).filter((el) => el.offsetParent !== null || el === document.activeElement);
      if (focusable.length === 0) {
        event.preventDefault();
        panelRef.current.focus();
        return;
      }
      const active = document.activeElement as HTMLElement | null;
      const index = active ? focusable.indexOf(active) : -1;
      if (event.shiftKey) {
        if (index <= 0) {
          event.preventDefault();
          focusable[focusable.length - 1].focus();
        }
      } else if (index === -1 || index === focusable.length - 1) {
        event.preventDefault();
        focusable[0].focus();
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      const target = trigger ?? restoreFocusRef.current;
      if (target && typeof target.focus === "function") {
        window.requestAnimationFrame(() => target.focus({ preventScroll: true }));
      }
    };
  }, [isOpen, onClose, triggerRef]);

  /* ─── Body scroll lock ─────────────────────────────────────────────── */
  useEffect(() => {
    if (!isOpen) return;
    const previousOverflow = document.body.style.overflow;
    const previousPaddingRight = document.body.style.paddingRight;
    const scrollbarWidth =
      typeof window !== "undefined"
        ? window.innerWidth - document.documentElement.clientWidth
        : 0;
    document.body.style.overflow = "hidden";
    if (scrollbarWidth > 0) {
      document.body.style.paddingRight = `${scrollbarWidth}px`;
    }
    return () => {
      document.body.style.overflow = previousOverflow;
      document.body.style.paddingRight = previousPaddingRight;
    };
  }, [isOpen]);

  /* ─── Initial focus inside the dialog ──────────────────────────────── */
  useEffect(() => {
    if (!isOpen) return;
    const id = window.requestAnimationFrame(() => {
      panelRef.current?.focus({ preventScroll: true });
    });
    return () => window.cancelAnimationFrame(id);
  }, [isOpen]);

  const handleTouchStart = (event: TouchEvent<HTMLDivElement>) => {
    const touch = event.touches[0];
    if (touch) touchStartRef.current = { x: touch.clientX, y: touch.clientY };
  };

  const handleTouchEnd = (event: TouchEvent<HTMLDivElement>) => {
    const start = touchStartRef.current;
    touchStartRef.current = null;
    const touch = event.changedTouches[0];
    if (!start || !touch) return;
    const deltaX = touch.clientX - start.x;
    const deltaY = touch.clientY - start.y;
    if (deltaX <= -60 && Math.abs(deltaX) > Math.abs(deltaY) * 1.5) {
      onClose();
    }
  };

  if (typeof window === "undefined" || typeof document === "undefined") {
    return null;
  }

  return createPortal(
    <AnimatePresence>
      {isOpen && (
        <motion.div
          className="fixed inset-0 z-[60] flex justify-start"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
        >
          <div
            className="absolute inset-0 bg-[#1b120e]/55 backdrop-blur-[2px]"
            onClick={onClose}
            aria-hidden="true"
          />

          <motion.div
            ref={panelRef}
            id="menu-drawer"
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            aria-describedby={taglineId}
            tabIndex={-1}
            onTouchStart={handleTouchStart}
            onTouchEnd={handleTouchEnd}
            onTouchCancel={() => {
              touchStartRef.current = null;
            }}
            initial={{ x: "-100%" }}
            animate={{ x: 0 }}
            exit={{ x: "-100%" }}
            transition={{ type: "tween", duration: 0.32, ease: [0.32, 0.72, 0, 1] }}
            className="relative z-10 flex h-[100dvh] max-h-[100dvh] w-[82vw] max-w-[340px] flex-col overflow-hidden border-r border-outline/20 bg-surface-container-lowest shadow-[24px_0_60px_-20px_rgba(36,26,21,0.35)] outline-none"
          >
            {/* Header */}
            <div className="relative shrink-0 overflow-hidden border-b border-outline-variant/60 bg-gradient-to-br from-primary-container/70 via-surface-container-low to-surface-container-lowest pl-[max(1.25rem,env(safe-area-inset-left))] pr-5 pb-5 pt-[max(1.25rem,env(safe-area-inset-top))]">
              <span
                className="pointer-events-none absolute -right-10 -top-12 h-36 w-36 rounded-full bg-primary/10 blur-2xl"
                aria-hidden="true"
              />
              <span
                className="pointer-events-none absolute -left-8 bottom-0 h-24 w-24 rounded-full bg-accent/5 blur-xl"
                aria-hidden="true"
              />

              <div className="relative flex items-start justify-between gap-3">
                <div className="relative shrink-0">
                  <span
                    className="absolute -inset-1 rounded-full border border-primary/25"
                    aria-hidden="true"
                  />
                  <span className="relative flex h-14 w-14 items-center justify-center overflow-hidden rounded-full border-2 border-primary/70 bg-primary text-on-primary shadow-md ring-2 ring-surface-container-lowest ring-offset-2 ring-offset-primary/20">
                    {logoUrl && logoSrc ? (
                      <Image
                        src={logoSrc}
                        alt={currentName}
                        fill
                        sizes="56px"
                        unoptimized={!shouldOptimizeImage(logoSrc)}
                        className="object-cover"
                      />
                    ) : (
                      <CupGlyph className="h-6 w-6" />
                    )}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={onClose}
                  aria-label={t("Close menu", "ምናሌ ዝጋ", "Menyuu Cufi")}
                  className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl border border-outline-variant/70 bg-surface-container-lowest/85 text-on-surface-muted shadow-xs backdrop-blur transition-all hover:bg-surface-container hover:text-on-surface active:scale-95"
                >
                  <CloseGlyph />
                </button>
              </div>

              <div className="relative mt-4">
                <p className="text-[9px] font-semibold uppercase tracking-[0.2em] text-primary/80">
                  {t("View menu", "ምናሌ ይመልከቱ", "Menyuu Ilaalaa")}
                </p>
                <h2
                  id={titleId}
                  className="mt-1 break-words font-display text-[22px] font-semibold leading-[1.15] tracking-[-0.015em] text-on-surface"
                >
                  {currentName}
                </h2>
                <p
                  id={taglineId}
                  className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-on-surface-muted"
                >
                  {tagline}
                </p>
                <span
                  role="status"
                  className={`mt-3 inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[10px] font-bold tracking-[0.02em] ${
                    openNow
                      ? "bg-success-container text-on-success-container"
                      : "bg-danger-container text-on-danger-container"
                  }`}
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full motion-safe:animate-pulse ${
                      openNow ? "bg-success" : "bg-danger"
                    }`}
                    aria-hidden="true"
                  />
                  {statusLabel}
                </span>
              </div>
            </div>

            {/* Scrollable middle: links, language, socials */}
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain pl-[max(1rem,env(safe-area-inset-left))] pr-4 py-4">
              <nav
                aria-label={t("Menu navigation", "የምናሌ አሰሳ", "Naavigationii Menyuu")}
                className="flex flex-col gap-1"
              >
                {navItems.map((item) => {
                  const Icon = item.icon;
                  const active = Boolean(item.active);
                  return (
                    <a
                      key={item.id}
                      href={item.href}
                      onClick={item.onClick}
                      target={item.external ? "_blank" : undefined}
                      rel={item.external ? "noopener noreferrer" : undefined}
                      aria-current={active ? "page" : undefined}
                      className={`group flex min-h-[56px] items-center gap-3 rounded-2xl border px-2.5 py-2 transition-all duration-200 ${
                        active
                          ? "border-primary/30 bg-primary-container/70 shadow-[0_10px_24px_-16px_rgba(140,94,36,0.65)]"
                          : "border-transparent hover:border-outline-variant/70 hover:bg-surface-container-low"
                      }`}
                    >
                      <span
                        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl transition-colors ${
                          active
                            ? "bg-primary text-on-primary shadow-sm"
                            : "bg-primary-container/60 text-primary group-hover:bg-primary-container"
                        }`}
                        aria-hidden="true"
                      >
                        <Icon className="h-[18px] w-[18px]" />
                      </span>
                      <span
                        className={`min-w-0 flex-1 truncate text-[13.5px] font-semibold tracking-[0.005em] ${
                          active ? "text-on-primary-container" : "text-on-surface"
                        }`}
                      >
                        {t(...item.label)}
                      </span>
                      <span
                        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full transition-all duration-200 group-hover:translate-x-0.5 ${
                          active
                            ? "bg-primary/15 text-primary"
                            : "bg-surface-container/80 text-on-surface-faint group-hover:text-primary"
                        }`}
                        aria-hidden="true"
                      >
                        <ArrowGlyph />
                      </span>
                    </a>
                  );
                })}
              </nav>

              <div className="my-4 flex items-center gap-2" aria-hidden="true">
                <span className="h-px flex-1 bg-outline-variant/60" />
                <span className="h-1 w-1 rotate-45 bg-primary/40" />
                <span className="h-px flex-1 bg-outline-variant/60" />
              </div>

              {/* Language switch */}
              <div
                role="group"
                aria-label={t("Language", "ቋንቋ", "Afaan")}
                className="rounded-2xl border border-outline-variant/60 bg-surface-container-low p-1"
              >
                <div className="flex items-center justify-between px-2 pb-1 pt-0.5">
                  <span className="inline-flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-on-surface-faint">
                    <GlobeGlyph className="h-3.5 w-3.5 text-primary/80" />
                    {t("Language", "ቋንቋ", "Afaan")}
                  </span>
                  <span className="text-[10px] font-medium text-on-surface-faint">
                    {LOCALE_LABELS[language]}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-1">
                  {LOCALES.map((locale) => {
                    const active = language === locale;
                    return (
                      <button
                        key={locale}
                        type="button"
                        onClick={() => setLanguage(locale)}
                        aria-pressed={active}
                        aria-label={LOCALE_LABELS[locale]}
                        title={LOCALE_LABELS[locale]}
                        className={`inline-flex h-11 items-center justify-center rounded-xl text-[11px] font-bold uppercase tracking-[0.12em] transition-all cursor-pointer ${
                          active
                            ? "bg-primary text-on-primary shadow-sm"
                            : "text-on-surface-muted hover:bg-surface-container/80 hover:text-on-surface"
                        }`}
                      >
                        {LOCALE_SHORT_LABELS[locale]}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Social links */}
              {socials.length > 0 && (
                <div className="mt-5">
                  <p className="mb-2 px-1 text-[10px] font-semibold uppercase tracking-[0.16em] text-on-surface-faint">
                    {t("Follow us", "ይከተሉን", "Nu Hordofaa")}
                  </p>
                  <div
                    role="group"
                    aria-label={t("Social media", "ማህበራዊ ሚዲያ", "Miidiyaa Hawaasaa")}
                    className="flex items-center gap-2"
                  >
                    {socials.map((social) => {
                      const Icon = social.icon;
                      return (
                        <a
                          key={social.id}
                          href={social.href}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={onClose}
                          aria-label={t(...social.label)}
                          title={t(...social.label)}
                          className="inline-flex h-11 w-11 items-center justify-center rounded-2xl border border-outline-variant/70 bg-surface-container-lowest text-on-surface-muted shadow-xs transition-all hover:-translate-y-0.5 hover:border-primary/40 hover:bg-primary-container/50 hover:text-primary active:scale-95"
                        >
                          <Icon className="h-[18px] w-[18px]" />
                        </a>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            {/* Pinned footer */}
            <div className="shrink-0 border-t border-outline-variant/50 bg-surface-container-lowest/95 pl-[max(1.25rem,env(safe-area-inset-left))] pr-5 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))]">
              <p className="flex items-center gap-2 text-[9px] font-semibold uppercase tracking-[0.14em] text-on-surface-faint">
                <span className="h-px flex-1 bg-outline-variant/60" aria-hidden="true" />
                <span>{t("Powered by waliastudio", "በwaliastudio የተሰራ", "waliastudio kan hojjetame")}</span>
                <span className="h-px flex-1 bg-outline-variant/60" aria-hidden="true" />
              </p>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}

export type { MenuDrawerProps };
