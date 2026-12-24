"use client";

import { useMemo } from "react";
import type { Food } from "@/types";
import { useLanguage } from "@/contexts/LanguageContext";
import Sheet from "@/components/shared/Sheet";
import FoodItemContent from "@/components/customer/FoodItemContent";
import { getRelatedFoods } from "@/lib/menu";

interface FoodItemSheetProps {
  food: Food | null;
  /** Full branch menu used to compute "Goes well with" pairings. */
  allFoods?: Food[];
  closed?: boolean;
  highlightQuery?: string;
  onClose: () => void;
  onSelectFood: (food: Food) => void;
}

/** Item detail presented as a responsive bottom-sheet / side-drawer. */
export default function FoodItemSheet({
  food,
  allFoods = [],
  closed = false,
  highlightQuery = "",
  onClose,
  onSelectFood,
}: FoodItemSheetProps) {
  const { t } = useLanguage();

  const relatedFoods = useMemo(
    () => (food ? getRelatedFoods(food, allFoods.length > 0 ? allFoods : [food]) : []),
    [food, allFoods],
  );

  if (!food) return null;

  return (
    <Sheet
      isOpen
      onClose={onClose}
      title={t(food.name, food.nameAm, food.nameOm)}
      hideHeader
      bodyClassName="p-0"
      widthClass="sm:w-[460px] lg:w-[500px]"
      closeLabel={t("Close", "ዝጋ", "Cufi")}
    >
      <FoodItemContent
        key={food.id}
        food={food}
        relatedFoods={relatedFoods}
        variant="sheet"
        closed={closed}
        highlightQuery={highlightQuery}
        onOpenRelated={onSelectFood}
        onAdded={onClose}
      />
    </Sheet>
  );
}
