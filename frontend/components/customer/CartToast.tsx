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

  const itemTotal = lastAddedItem ? lastAddedItem.price * lastAddedItem.quantity : 0;

  return (
    <AnimatePresence>
      {lastAddedItem && (
        <motion.div
          key={lastAddedItem.foodName + lastAddedItem.quantity}
          role="status"
          aria-live="polite"
          initial={{ opacity: 0, y: 16, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 8, scale: 0.96 }}
          transition={{ type: "spring", stiffness: 380, damping: 30 }}
          className="fixed bottom-24 left-1/2 -translate-x-1/2 z-50 w-11/12 max-w-md pointer-events-none"
        >
          <div className="bg-surface-container-lowest text-on-surface px-4 py-3 rounded-2xl shadow-xl border border-outline-variant/60 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="flex h-7 w-7 items-center justify-center rounded-full bg-success text-on-success shadow-sm">
                <Check className="w-4 h-4" strokeWidth={3} />
              </div>
              <div>
                <p className="font-semibold text-sm leading-tight">
                  {lastAddedItem.foodName}
                </p>
                <p className="text-xs text-on-surface-muted mt-0.5 tabular-nums">
                  {lastAddedItem.quantity}{" "}
                  {t(
                    "added to your selections",
                    "ወደ ምርጫዎችዎ ተጨምሯል",
                    "gara filannoo keessaniitti dabalame",
                  )}
                </p>
              </div>
            </div>
            <span className="text-sm font-bold text-success">
              +{formatCurrency(itemTotal)}
            </span>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}