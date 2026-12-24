"use client";

import {
  Flame,
  Leaf,
  Star,
  ShieldAlert,
  Sparkles,
  Sprout,
} from "lucide-react";
import { Food } from "@/types";
import { useLanguage } from "@/contexts/LanguageContext";

const BADGE_STYLES: Record<
  string,
  { label: string; labelAm: string; labelOm: string; icon?: typeof Flame; classes: string }
> = {
  SPICY: {
    label: "Spicy",
    labelOm: "Qaraa'a",
    labelAm: "ቃሪ",
    icon: Flame,
    classes: "bg-danger/10 text-danger border-danger/25",
  },
  VEGETARIAN: {
    label: "Vegetarian",
    labelOm: "Muduraa",
    labelAm: "አትክልት",
    icon: Sprout,
    classes: "bg-success/10 text-success border-success/25",
  },
  VEGAN: {
    label: "Vegan",
    labelOm: "Vegaanii",
    labelAm: "ቪጋን",
    icon: Leaf,
    classes: "bg-success/10 text-success border-success/25",
  },
  GLUTEN_FREE: {
    label: "Gluten-Free",
    labelOm: "Gluten Hin Qabne",
    labelAm: "ግሉተን የሌለው",
    icon: ShieldAlert,
    classes: "bg-warning/10 text-warning border-warning/30",
  },
  POPULAR: {
    label: "Popular",
    labelOm: "Jaallatamaa",
    labelAm: "ተወዳጅ",
    icon: Star,
    classes: "bg-accent/15 text-accent border-accent/35",
  },
  NEW: {
    label: "New",
    labelOm: "Haaraa",
    labelAm: "አዲስ",
    icon: Sparkles,
    classes: "bg-primary/10 text-primary border-primary/25",
  },
};

interface DietaryBadgeProps {
  type: keyof typeof BADGE_STYLES;
  size?: "sm" | "md";
}

export function DietaryBadge({ type, size = "sm" }: DietaryBadgeProps) {
  const { t } = useLanguage();
  const config = BADGE_STYLES[type];
  if (!config) return null;

  const Icon = config.icon;

  return (
    <span
      className={`inline-flex items-center gap-1 font-bold border ${
        size === "sm" ? "px-2.5 py-0.5 text-[10px]" : "px-3 py-1 text-xs"
      } rounded-full ${config.classes}`}
    >
      {Icon && <Icon className={size === "sm" ? "w-3 h-3" : "w-3.5 h-3.5"} />}
      {t(config.label, config.labelAm, config.labelOm)}
    </span>
  );
}

// Render the appropriate badges for a food (prefers server-computed dietarySummary)
export function FoodBadges({
  food,
  size = "sm",
  max,
  hideHighlights = false,
}: {
  food: Food;
  size?: "sm" | "md";
  /** Limit the number of rendered badges (compact cards). */
  max?: number;
  /** Skip Popular/New highlights when the card shows its own overlay. */
  hideHighlights?: boolean;
}) {
  const { dietarySummary } = food;
  const badges: Array<{ key: string; type: keyof typeof BADGE_STYLES }> = [];

  if (!hideHighlights) {
    if (food.isPopular) badges.push({ key: "popular", type: "POPULAR" });
    if (food.isNewItem) badges.push({ key: "new", type: "NEW" });
  }

  if (Array.isArray(dietarySummary)) {
    for (const label of dietarySummary) {
      const type = label
        .toUpperCase()
        .replace(/[-\s]/g, "_") as keyof typeof BADGE_STYLES;
      if (!BADGE_STYLES[type]) continue;
      if (hideHighlights && (type === "POPULAR" || type === "NEW")) continue;
      if (badges.some((badge) => badge.type === type)) continue;
      badges.push({ key: `${type}-${label}`, type });
    }
  } else {
    if (food.isSpicy) badges.push({ key: "spicy", type: "SPICY" });
    if (food.isVegetarian)
      badges.push({ key: "vegetarian", type: "VEGETARIAN" });
    if (food.isVegan) badges.push({ key: "vegan", type: "VEGAN" });
    if (food.isGlutenFree)
      badges.push({ key: "gluten-free", type: "GLUTEN_FREE" });
  }

  const visible = typeof max === "number" ? badges.slice(0, max) : badges;
  if (visible.length === 0) return null;

  return (
    <div className="flex flex-wrap gap-1.5">
      {visible.map((badge) => (
        <DietaryBadge key={badge.key} type={badge.type} size={size} />
      ))}
    </div>
  );
}