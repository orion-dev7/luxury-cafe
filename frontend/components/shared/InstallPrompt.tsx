"use client";

import { useEffect, useState } from "react";
import { Download, X } from "lucide-react";
import { useLanguage } from "@/contexts/LanguageContext";
import { useCart } from "@/contexts/CartContext";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

const DISMISS_KEY = "dmg_install_dismissed";

/**
 * Shows a small "Install app" pill when the browser offers PWA installation.
 * Dismissal is remembered locally so it does not nag returning customers.
 */
export default function InstallPrompt() {
  const { t } = useLanguage();
  const { totalItems } = useCart();
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [dismissed, setDismissed] = useState(() => {
    if (typeof window === "undefined") return true;
    try {
      return window.localStorage.getItem(DISMISS_KEY) === "1";
    } catch {
      return false;
    }
  });

  useEffect(() => {
    const onBeforeInstall = (event: Event) => {
      event.preventDefault();
      setDeferredPrompt(event as BeforeInstallPromptEvent);
    };
    const onInstalled = () => {
      setDeferredPrompt(null);
      setDismissed(true);
    };
    window.addEventListener("beforeinstallprompt", onBeforeInstall);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onBeforeInstall);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  if (!deferredPrompt || dismissed) return null;

  const install = async () => {
    try {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome !== "accepted") return;
    } catch {
      // prompt can only be used once
    } finally {
      setDeferredPrompt(null);
    }
  };

  const dismiss = () => {
    setDismissed(true);
    try {
      window.localStorage.setItem(DISMISS_KEY, "1");
    } catch {
      // ignore storage failures
    }
  };

  return (
    <div
      className={`fixed left-1/2 z-40 w-[calc(100%-2rem)] max-w-sm -translate-x-1/2 transition-[bottom] duration-300 ${
        totalItems > 0 ? "bottom-40" : "bottom-6"
      }`}
    >
      <div className="flex items-center gap-3 rounded-full border border-outline-variant/60 bg-surface-container-lowest/95 px-4 py-2.5 shadow-xl backdrop-blur-xl">
        <Download className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
        <button
          type="button"
          onClick={install}
          className="min-h-11 flex-1 text-left text-xs font-bold text-on-surface hover:text-primary"
        >
          {t("Install the menu app", "የምናሌ መተግበሪያን ጫን", "Appii menyuu kana fe'i")}
        </button>
        <button
          type="button"
          onClick={dismiss}
          aria-label={t("Dismiss", "ዝጋ", "Cufi")}
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-on-surface-muted hover:bg-surface-container"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
