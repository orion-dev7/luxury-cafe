"use client";

import Image from "next/image";
import Link from "next/link";
import { Food, Promotion, RestaurantSettings } from "@/types";
import { useLanguage } from "@/contexts/LanguageContext";
import { useState } from "react";
import { Plus, Percent, Star } from "lucide-react";
import { motion } from "framer-motion";
import { FoodBadges } from "@/components/customer/DietaryBadge";
import { formatCurrency } from "@/lib/format";

interface FoodCardProps {
  food: Food;
  settings?: RestaurantSettings;
  promotion?: Promotion;
  onAddToCart?: (food: Food) => void;
  priority?: boolean;
}

export default function FoodCard({
  food,
  promotion,
  onAddToCart,
  priority = false,
}: FoodCardProps) {
  const { t, language } = useLanguage();
  const [imageLoaded, setImageLoaded] = useState(false);

  const image = food.thumbnailUrl || food.imageUrl || food.imageUrls?.[0];

  const handleAddToCart = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (food.isAvailable && onAddToCart) {
      onAddToCart(food);
    }
  };

  return (
    <motion.div whileHover={{ y: -4 }} whileTap={{ scale: 0.98 }}>
      <Link
        href={`/food/${food.id}`}
        className={`group relative h-full w-full bg-surface-container-lowest rounded-3xl border border-outline-variant/60 overflow-hidden flex flex-col justify-between transition-all duration-300 hover:shadow-xl hover:border-primary/40 ${
          !food.isAvailable ? "opacity-75 grayscale-[20%]" : ""
        }`}
      >
        <div className="flex flex-col flex-1">
          <div className="relative w-full h-52 bg-surface-container-low overflow-hidden shrink-0">
            {image ? (
              <>
                {/* Blur-up placeholder */}
                <div
                  className={`absolute inset-0 bg-surface-container-high animate-pulse transition-opacity duration-500 ${
                    imageLoaded ? "opacity-0" : "opacity-100"
                  }`}
                />
                <Image
                  src={image}
                  alt={food.name}
                  fill
                  sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw"
                  unoptimized={true}
                  priority={priority}
                  onLoad={() => setImageLoaded(true)}
                  className={`object-cover transition-transform duration-500 group-hover:scale-105 ${
                    imageLoaded ? "opacity-100" : "opacity-0"
                  }`}
                />
              </>
            ) : (
              <div className="w-full h-full flex items-center justify-center text-xs font-semibold text-outline bg-surface-container">
                {t("No Image", "ምስል የለም")}
              </div>
            )}

            <div className="absolute top-3 left-3 right-3 flex items-center justify-between pointer-events-none">
              {food.isPopular && (
                <span className="flex items-center gap-1 bg-accent text-accent-container backdrop-blur-md px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider shadow-md">
                  <Star className="w-2.5 h-2.5 fill-current" /> {t("Popular", "ተወዳጅ")}
                </span>
              )}
              <div className="flex items-center gap-1.5 ml-auto">
                {promotion?.discountPercentage && (
                  <span className="inline-flex items-center gap-1 bg-danger text-white backdrop-blur-md px-2.5 py-1 rounded-full text-[10px] font-black uppercase tracking-wider shadow-md">
                    <Percent className="w-2.5 h-2.5" />
                    {t(
                      `${promotion.discountPercentage}% OFF`,
                      `${promotion.discountPercentage}% ቅናሽ`,
                    )}
                  </span>
                )}
                {!food.isAvailable && (
                  <span className="bg-danger/90 text-on-danger px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider backdrop-blur-md">
                    {t("Sold Out", "አልቋል")}
                  </span>
                )}
              </div>
            </div>
          </div>

          <div className="p-5 space-y-2.5 flex-1 flex flex-col">
            <div className="flex items-start justify-between gap-2">
              <h3
                className={`font-bold text-on-surface text-lg leading-snug group-hover:text-primary transition-colors line-clamp-2 ${
                  language === "am" ? "font-amharic" : ""
                }`}
              >
                {t(food.name, food.nameAm)}
              </h3>
            </div>

            <p
              className={`text-xs text-outline line-clamp-2 leading-relaxed min-h-[2.5rem] ${
                language === "am" ? "font-amharic" : ""
              }`}
            >
              {t(food.description || "", food.descriptionAm)}
            </p>

            <FoodBadges food={food} />
          </div>
        </div>

        <div className="px-5 pb-5 pt-2 flex items-center justify-between border-t border-outline-variant/40 mt-auto">
          {promotion?.discountPercentage ? (
            <span className="flex flex-col">
              <span className="text-xs text-outline line-through font-semibold">
                {formatCurrency(food.price)}
              </span>
              <span className="font-black text-xl text-on-surface">
                {formatCurrency(
                  food.price * (1 - promotion.discountPercentage / 100),
                )}
              </span>
            </span>
          ) : (
            <span className="font-black text-xl text-on-surface">
              {formatCurrency(food.price)}
            </span>
          )}

          {food.isAvailable ? (
            <button
              data-add-cart
              onClick={handleAddToCart}
              className="flex items-center gap-1.5 text-xs font-bold text-on-primary bg-primary hover:bg-primary/90 px-4 py-2.5 rounded-xl transition-all shadow-xs active:scale-95 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>{t("Add", "ጨምር")}</span>
            </button>
          ) : (
            <span className="text-xs font-bold text-outline bg-surface-container px-3 py-2 rounded-xl">
              {t("Unavailable", "አይገኝም")}
            </span>
          )}
        </div>
      </Link>
    </motion.div>
  );
}