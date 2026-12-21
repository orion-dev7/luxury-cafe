"use client";

import { useState, useSyncExternalStore } from "react";
import { Bell, Loader2, Check } from "lucide-react";
import { useCart } from "@/contexts/CartContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { publicApi } from "@/lib/api/public";

const emptySubscribe = () => () => {};

export default function CallWaiterButton() {
  const { tableNumber } = useCart();
  const { t } = useLanguage();
  const [loading, setLoading] = useState(false);
  const [called, setCalled] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const isMounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  );

  const handleCallWaiter = async () => {
    if (!tableNumber) {
      setError(t("Please scan a table QR code to call a waiter."));
      return;
    }

    setLoading(true);
    setError(null);

    try {
      await publicApi.callWaiter(tableNumber);
      setCalled(true);
      setTimeout(() => setCalled(false), 5000); // Reset status after 5s
    } catch (err: unknown) {
      const errorMessage =
        err instanceof Error
          ? err.message
          : t("Failed to notify waiter. Please try again.");
      setError(errorMessage);
    } finally {
      setLoading(false);
    }
  };

  const label = !isMounted
    ? t("Call Waiter")
    : called
      ? t("Waiter Notified!")
      : tableNumber
        ? t(`Call Waiter (Table ${tableNumber})`)
        : t("Call Waiter");

  return (
    <div className="fixed bottom-20 right-4 z-30 flex flex-col items-end gap-2">
      {error && (
        <div
          role="alert"
          className="bg-danger text-white text-xs px-3 py-1.5 rounded-lg shadow-md animate-fade-in"
        >
          {error}
        </div>
      )}

      <button
        onClick={handleCallWaiter}
        disabled={loading || called}
        className={`flex items-center gap-2 px-4 py-3 rounded-full text-xs font-bold shadow-xl transition-all active:scale-95 min-h-[44px] ${
          called
            ? "bg-success text-white"
            : "bg-surface-container-highest text-on-surface hover:bg-surface-container-high"
        }`}
      >
        {loading ? (
          <Loader2 className="w-4 h-4 animate-spin text-primary" />
        ) : called ? (
          <Check className="w-4 h-4" />
        ) : (
          <Bell className="w-4 h-4 text-primary" />
        )}

        <span>{label}</span>
      </button>
    </div>
  );
}