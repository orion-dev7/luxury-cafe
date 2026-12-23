"use client";

import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import { ShoppingBag } from "lucide-react";
import { useCart } from "@/contexts/CartContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { formatCurrency } from "@/lib/format";

interface CartBarProps {
  className?: string;
  children?: React.ReactNode;
}

export default function CartBar({ className = "", children }: CartBarProps) {
  const { totalItems, totalAmount } = useCart();
  const { t } = useLanguage();

  if (totalItems === 0) return null;

  return (
    <div className={`fixed bottom-4 left-4 right-4 z-40 max-w-xl mx-auto ${className}`}>
      <Link
        href="/checkout"
        className="flex items-center justify-between px-6 py-3.5 bg-primary text-on-primary rounded-full shadow-2xl hover:opacity-95 transition-transform active:scale-98"
      >
        <div className="flex items-center gap-3">
          <div className="relative">
            <ShoppingBag className="w-6 h-6" />
            <AnimatePresence mode="popLayout">
              <motion.span
                key={totalItems}
                initial={{ scale: 0, rotate: -120 }}
                animate={{ scale: 1, rotate: 0 }}
                exit={{ scale: 0 }}
                transition={{ type: "spring", stiffness: 500, damping: 18 }}
                className="absolute -top-2 -right-2 bg-accent text-accent-container text-[10px] font-bold w-5 h-5 rounded-full flex items-center justify-center border-2 border-primary"
              >
                {totalItems}
              </motion.span>
            </AnimatePresence>
          </div>
          <span className="font-bold text-sm">
            {t("View Cart", "ትዕዛዝ ተመልከት", "Gaarii Ilaali")}
          </span>
        </div>
        <span className="font-extrabold text-base tabular-nums">
          {formatCurrency(totalAmount)}
        </span>
      </Link>

      {children}
    </div>
  );
}