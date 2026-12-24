"use client";

import React from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Check } from "lucide-react";
import { useCart } from "@/contexts/CartContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { formatCurrency } from "@/lib/format";

export function CartToast() {
  const { lastAddedItem } = useCart();
  const { t } = useLanguage();

  const itemTotal = lastAddedItem
    ? lastAddedItem.price * lastAddedItem.quantity
    : 0;

  return (
    <AnimatePresence>
      {lastAddedItem && (
        <motion.div
          key={lastAddedItem.id}
          role="status"
          aria-live="polite"
          initial={{ opacity: 0, y: 16, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 8, scale: 0.96 }}
          transition={{ type: "spring", stiffness: 380, damping: 30 }}
          className="pointer-events-none fixed bottom-24 left-1/2 z-50 w-11/12 max-w-md -translate-x-1/2"
        >
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-outline-variant/60 bg-surface-container-lowest px-4 py-3 text-on-surface shadow-xl">
            <div className="flex min-w-0 items-center gap-3">
              <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-success text-on-success shadow-sm">
                <Check className="h-4 w-4" strokeWidth={3} aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold leading-tight">
                  {t(
                    lastAddedItem.foodName,
                    lastAddedItem.foodNameAm,
                    lastAddedItem.foodNameOm,
                  )}
                </p>
                <p className="mt-0.5 text-xs tabular-nums text-on-surface-muted">
                  {lastAddedItem.quantity}{" "}
                  {t(
                    "added to your selections",
                    "ወደ ምርጫዎችዎ ተጨምሯል",
                    "gara filannoo keessaniitti dabalame",
                  )}
                </p>
              </div>
            </div>
            <span className="shrink-0 text-sm font-bold tabular-nums text-success">
              +{formatCurrency(itemTotal)}
            </span>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
