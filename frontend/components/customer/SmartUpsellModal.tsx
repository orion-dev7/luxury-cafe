"use client";

import { useEffect } from "react";
import { Plus, X, Sparkles } from "lucide-react";
import { Food } from "@/types";
import Image from "next/image";
import { useCart } from "@/contexts/CartContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { formatCurrency } from "@/lib/format";

export interface SmartUpsellModalProps {
  isOpen: boolean;
  onClose: () => void;
  addedItem?: Food | null;
  items?: Food[];
  suggestedFoods?: Food[];
  onAddUpsell?: (food: Food) => void;
}

export default function SmartUpsellModal({
  isOpen,
  onClose,
  addedItem,
  items = [],
  suggestedFoods = [],
  onAddUpsell,
}: SmartUpsellModalProps) {
  const { addToCart } = useCart();
  const { t } = useLanguage();

  // Combine items or suggestedFoods depending on what parent passes
  const foodsToList = items.length > 0 ? items : suggestedFoods;

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [isOpen, onClose]);

  if (!isOpen || foodsToList.length === 0) return null;

  const handleAdd = (food: Food) => {
    if (onAddUpsell) {
      onAddUpsell(food);
    } else {
      addToCart(food, 1);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t("Perfect Pairs")}
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-sm p-0 sm:p-4 animate-fade-in"
    >
      <div className="bg-surface-container-lowest w-full max-w-lg rounded-t-3xl sm:rounded-3xl p-6 space-y-5 shadow-2xl max-h-[85vh] overflow-y-auto">
        <div className="flex items-center justify-between border-b pb-3">
          <div className="flex items-center gap-2 text-primary">
            <Sparkles className="w-5 h-5" />
            <h3 className="font-bold text-base">{t("Perfect Pairs")}</h3>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-full hover:bg-surface-container-high transition-colors"
            aria-label={t("Close modal")}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div>
          {addedItem && (
            <p className="text-xs text-outline">
              {t(
                `You added ${addedItem.name}`,
                `${addedItem.name} ጨምረዋል`,
              )}
            </p>
          )}
          <p className="text-sm font-bold mt-0.5">
            {t(
              "Would you like to add these to your meal?",
              "እነዚህን ወደ ምግብዎ መጨመር ይፈልጋሉ?",
            )}
          </p>
        </div>

        <div className="space-y-3">
          {foodsToList.map((item) => (
            <div
              key={item.id}
              className="flex items-center justify-between p-3 border rounded-2xl bg-surface-container-low hover:border-primary/50 transition-all"
            >
              <div className="flex items-center gap-3">
                {item.imageUrl && (
                  <div className="relative w-14 h-14 rounded-xl overflow-hidden flex-shrink-0">
                    <Image
                      src={item.imageUrl}
                      alt={item.name}
                      fill
                      sizes="15vw"
                      unoptimized={true}
                      className="object-cover"
                    />
                  </div>
                )}
                <div>
                  <h4 className="font-semibold text-sm">{item.name}</h4>
                  <p className="text-xs font-bold text-primary">
                    {formatCurrency(item.price)}
                  </p>
                </div>
              </div>

              <button
                onClick={() => handleAdd(item)}
                className="flex items-center gap-1.5 px-3 py-2 bg-primary text-on-primary text-xs font-bold rounded-full hover:opacity-90 active:scale-95 transition-all min-h-[44px]"
              >
                <Plus className="w-3.5 h-3.5" /> {t("Add")}
              </button>
            </div>
          ))}
        </div>

        <button
          onClick={onClose}
          className="w-full py-3 bg-surface-container-high text-on-surface font-semibold text-xs rounded-xl hover:bg-surface-container-highest transition-colors"
        >
          {t("No thanks, continue to menu", "አይ አመሰግናለሁ፣ ወደ ማውጫ ተመለስ")}
        </button>
      </div>
    </div>
  );
}