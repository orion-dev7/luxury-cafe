"use client";

import { useEffect, useId, useRef } from "react";
import { createPortal } from "react-dom";
import { motion, AnimatePresence } from "framer-motion";
import { X } from "lucide-react";
import { useLanguage } from "@/contexts/LanguageContext";

interface SheetProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  description?: string;
  children: React.ReactNode;
  /** Desktop presentation. Mobile always becomes a bottom sheet. */
  side?: "right" | "left";
  widthClass?: string;
  footer?: React.ReactNode;
  closeLabel?: string;
  className?: string;
  /** Hide the title header (e.g. item sheets with a full-bleed hero). */
  hideHeader?: boolean;
  /** Override body padding/scroll classes. */
  bodyClassName?: string;
  /** On small screens, fill the whole viewport instead of a bottom sheet. */
  mobileFullScreen?: boolean;
}

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

/**
 * Responsive sheet: bottom sheet on small screens, side drawer on desktop.
 * Traps focus, closes on Escape / backdrop, and locks body scroll.
 */
export default function Sheet({
  isOpen,
  onClose,
  title,
  description,
  children,
  side = "right",
  widthClass = "sm:w-[420px] lg:w-[460px]",
  footer,
  closeLabel,
  className = "",
  hideHeader = false,
  bodyClassName = "",
  mobileFullScreen = false,
}: SheetProps) {
  const { t } = useLanguage();
  const resolvedCloseLabel = closeLabel ?? t("Close", "ዝጋ", "Cufi");
  const titleId = useId();
  const descriptionId = useId();
  const panelRef = useRef<HTMLDivElement>(null);
  const isDesktop =
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(min-width: 640px)").matches;
  const restoreFocusRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    restoreFocusRef.current =
      typeof document !== "undefined"
        ? (document.activeElement as HTMLElement | null)
        : null;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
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
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      restoreFocusRef.current?.focus?.();
    };
  }, [isOpen, onClose]);

  useEffect(() => {
    if (!isOpen) return;
    const original = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = original;
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || !panelRef.current) return;
    const target =
      panelRef.current.querySelector<HTMLElement>("[data-autofocus]") ??
      panelRef.current;
    target.focus({ preventScroll: true });
  }, [isOpen]);

  if (typeof window === "undefined") return null;

  const offscreen = isDesktop
    ? side === "right"
      ? { x: "100%", y: 0 }
      : { x: "-100%", y: 0 }
    : { x: 0, y: "100%" };

  return createPortal(
    <AnimatePresence>
      {isOpen && (
        <motion.div
          className="fixed inset-0 z-50 flex items-end justify-center sm:items-stretch sm:justify-end"
          style={side === "left" ? { justifyContent: "flex-start" } : undefined}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
        >
          <div
            className="absolute inset-0 bg-[#241a15]/45 backdrop-blur-[2px]"
            onClick={onClose}
            aria-hidden="true"
          />

          <motion.div
            ref={panelRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            aria-describedby={description ? descriptionId : undefined}
            tabIndex={-1}
            className={`relative flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-2xl border border-outline-variant/70 bg-surface-container-lowest shadow-xl outline-none sm:max-h-none sm:rounded-none ${
              side === "right"
                ? "sm:h-full sm:border-y-0 sm:border-r-0"
                : "sm:h-full sm:border-y-0 sm:border-l-0"
            } ${
              mobileFullScreen
                ? "max-sm:h-[100dvh] max-sm:max-h-[100dvh] max-sm:rounded-none max-sm:border-0"
                : ""
            } ${widthClass} ${className}`}
            initial={{ ...offscreen, opacity: 1 }}
            animate={{ x: 0, y: 0, opacity: 1 }}
            exit={{ ...offscreen, opacity: 1 }}
            transition={{ type: "tween", duration: 0.24, ease: [0.32, 0.72, 0, 1] }}
          >
            {!hideHeader && !mobileFullScreen && (
              <div className="mx-auto mt-2 h-1 w-10 shrink-0 rounded-full bg-outline-variant sm:hidden" />
            )}
            {hideHeader ? (
              <>
                <h2 id={titleId} className="sr-only">
                  {title}
                </h2>
                {description && (
                  <p id={descriptionId} className="sr-only">
                    {description}
                  </p>
                )}
                <button
                  type="button"
                  onClick={onClose}
                  aria-label={resolvedCloseLabel}
                  className="absolute right-2 top-2 z-20 flex h-11 w-11 items-center justify-center rounded-full border border-outline-variant/60 bg-surface-container-lowest/90 text-on-surface shadow-md backdrop-blur-md transition-colors hover:bg-surface-container-lowest"
                >
                  <X className="h-5 w-5" aria-hidden="true" />
                </button>
              </>
            ) : (
              <div className="flex items-start justify-between gap-4 border-b border-outline-variant/60 px-5 py-4 sm:px-6">
                <div className="min-w-0">
                  <h2
                    id={titleId}
                    className="font-display truncate text-xl font-semibold leading-tight text-on-surface"
                  >
                    {title}
                  </h2>
                  {description && (
                    <p
                      id={descriptionId}
                      className="mt-1 text-sm text-on-surface-muted"
                    >
                      {description}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label={resolvedCloseLabel}
                  className="-mr-1.5 -mt-1 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-on-surface-muted transition-colors hover:bg-surface-container hover:text-on-surface"
                >
                  <X className="h-5 w-5" aria-hidden="true" />
                </button>
              </div>
            )}

            <div
              className={`min-h-0 flex-1 overflow-y-auto overscroll-contain ${
                bodyClassName || "px-5 py-5 sm:px-6"
              }`}
            >
              {children}
            </div>

            {footer && (
              <div className="shrink-0 border-t border-outline-variant/60 bg-surface-container-lowest px-5 py-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-6">
                {footer}
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}

export type { SheetProps };
