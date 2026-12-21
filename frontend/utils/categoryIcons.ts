import {
  Utensils,
  Coffee,
  Pizza,
  Flame,
  Wine,
  Cake,
  Sandwich,
  Soup,
  IceCream,
  Sparkles,
} from "lucide-react";
import React from "react";

const ICON_MAP: Record<string, React.ElementType> = {
  burger: Sandwich,
  burgers: Sandwich,
  pizza: Pizza,
  drink: Wine,
  drinks: Wine,
  beverage: Wine,
  coffee: Coffee,
  hot: Flame,
  spicy: Flame,
  dessert: Cake,
  desserts: IceCream,
  soup: Soup,
  main: Utensils,
  mains: Utensils,
};

export function getCategoryIcon(name: string): React.ElementType {
  const normalized = name.toLowerCase().trim();
  for (const key in ICON_MAP) {
    if (normalized.includes(key)) return ICON_MAP[key];
  }
  return Sparkles; 
}
