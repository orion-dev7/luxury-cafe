"use client";

import { AnimatePresence, motion } from "framer-motion";
import { ShoppingBag } from "lucide-react";
import { useCart } from "@/contexts/CartContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { formatCurrency } from "@/lib/format";

interface CartBarProps {
  onOpenCart?: () => void;
  closed?: boolean;
  className?: string;
  children?: React.ReactNode;
}

export default function CartBar({
  onOpenCart,
  closed = false,
  className = "",
  children,
}: CartBarProps) {
  const { totalItems, totalAmount } = useCart();
  const { t } = useLanguage();

  return (
    <>
      <span className="sr-only" role="status" aria-live="polite">
        {totalItems > 0
          ? t(
              `${totalItems} item${totalItems === 1 ? "" : "s"} in cart, total ${formatCurrency(totalAmount)}`,
              `${totalItems} እቃዎች በቅርጫት ውስጥ፣ ጠቅላላ ${formatCurrency(totalAmount)}`,
              `Meeshaalee ${totalItems} gaarii keessa jiru, waliigala ${formatCurrency(totalAmount)}`,
            )
          : ""}
      </span>
      {totalItems > 0 && (
    <div
      className={`fixed bottom-4 left-4 right-4 z-40 mx-auto max-w-xl ${className}`}
    >
      <button
        type="button"
        data-cart-bar
        onClick={onOpenCart}
        aria-label={t(
          `View cart, ${totalItems} items, total ${formatCurrency(totalAmount)}`,
          `ቅርጫት ይመልከቱ፣ ${totalItems} እቃዎች፣ ጠቅላላ ${formatCurrency(totalAmount)}`,
          `Gaarii ilaali, meeshaalee ${totalItems}, waliigala ${formatCurrency(totalAmount)}`,
        )}
        className={`flex w-full items-center justify-between rounded-full px-5 py-3.5 shadow-xl transition-transform active:scale-[0.98] ${
          closed
            ? "border border-warning/40 bg-surface-container-highest text-on-surface"
            : "bg-primary text-on-primary hover:bg-primary-light"
        }`}
      >
        <span className="flex items-center gap-3">
          <span className="relative">
            <ShoppingBag className="h-5 w-5" aria-hidden="true" />
            <AnimatePresence mode="popLayout">
              <motion.span
                key={totalItems}
                initial={{ scale: 0, rotate: -120 }}
                animate={{ scale: 1, rotate: 0 }}
                exit={{ scale: 0 }}
                transition={{ type: "spring", stiffness: 500, damping: 18 }}
                className="absolute -right-2.5 -top-2.5 flex h-5 min-w-5 items-center justify-center rounded-full border-2 border-primary bg-accent px-1 text-[10px] font-bold tabular-nums text-on-accent"
              >
                {totalItems}
              </motion.span>
            </AnimatePresence>
          </span>
          <span className="text-left">
            <span className="block text-sm font-semibold leading-tight">
              {closed
                ? t("View cart", "ቅርጫት ይመልከቱ", "Gaarii ilaali")
                : t("View cart", "ትዕዛዝ ተመልከት", "Gaarii ilaali")}
            </span>
            {closed && (
              <span className="block text-[10px] font-medium text-warning">
                {t(
                  "Ordering is closed right now",
                  "አሁን ማዘዝ ተዘግቷል",
                  "Yeroo ammaa ajajni cufameera",
                )}
              </span>
            )}
          </span>
        </span>
        <span className="text-base font-bold tabular-nums">
          {formatCurrency(totalAmount)}
        </span>
      </button>

      {children}
    </div>
      )}
    </>
  );
}
