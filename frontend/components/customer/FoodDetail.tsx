"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, ShoppingBag } from "lucide-react";

import type { Food } from "@/types";
import { useLanguage } from "@/contexts/LanguageContext";
import { useCart } from "@/contexts/CartContext";
import FoodItemContent from "@/components/customer/FoodItemContent";
import { formatCurrency } from "@/lib/format";

interface FoodDetailProps {
  food: Food;
  relatedFoods?: Food[];
  /** True when the branch is closed or not accepting orders. */
  branchClosed?: boolean;
}

export default function FoodDetail({
  food,
  relatedFoods = [],
  branchClosed = false,
}: FoodDetailProps) {
  const { t } = useLanguage();
  const { totalItems, totalAmount } = useCart();
  const router = useRouter();
  const backHref = food.branchId ? `/?branchId=${food.branchId}` : "/";

  const handleOpenRelated = (item: Food) => {
    router.push(`/food/${item.id}?branchId=${item.branchId || food.branchId}`);
  };

  return (
    <div className="min-h-screen bg-surface pb-28 font-sans">
      <a href="#main-content" className="skip-link">
        {t("Skip to content", "ወደ ይዘት ዝለል", "Gara Qabiyyee Darbi")}
      </a>
      <header className="sticky top-0 z-30 border-b border-outline-variant/60 bg-surface/92 backdrop-blur-xl">
        <div className="mx-auto flex h-14 max-w-3xl items-center justify-between gap-3 px-4 sm:px-6">
          <Link
            href={backHref}
            className="inline-flex h-11 items-center gap-1.5 rounded-xl px-3 text-sm font-semibold text-on-surface-muted transition-colors hover:bg-surface-container-low hover:text-on-surface"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            {t("Menu", "ምናሌ", "Menyuu")}
          </Link>

          {totalItems > 0 && (
            <Link
              href="/checkout"
              className="inline-flex h-11 items-center gap-2 rounded-full bg-primary px-4 text-xs font-semibold text-on-primary shadow-xs transition-opacity hover:opacity-95"
            >
              <ShoppingBag className="h-4 w-4" aria-hidden="true" />
              <span>
                {totalItems} · {formatCurrency(totalAmount)}
              </span>
              <span className="sr-only">
                {t("View cart", "ትዕዛዝ ተመልከት", "Gaarii ilaali")}
              </span>
            </Link>
          )}
        </div>
      </header>

      <main id="main-content" className="mx-auto max-w-3xl">
        <FoodItemContent
          key={food.id}
          food={food}
          relatedFoods={relatedFoods}
          variant="page"
          closed={branchClosed}
          onOpenRelated={handleOpenRelated}
        />
      </main>
    </div>
  );
}
