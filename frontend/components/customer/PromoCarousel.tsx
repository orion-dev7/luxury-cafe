"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import { motion, AnimatePresence } from "framer-motion";
import { Percent, ChevronRight } from "lucide-react";
import { useLanguage } from "@/contexts/LanguageContext";
import { useRouter } from "next/navigation";
import { Promotion } from "@/types";

interface PromoCarouselProps {
  promotions: Promotion[];
  onSelectFood?: (foodId: string) => void;
}

const ROTATE_MS = 4500;

export default function PromoCarousel({
  promotions,
  onSelectFood,
}: PromoCarouselProps) {
  const { t, language } = useLanguage();
  const router = useRouter();
  const [index, setIndex] = useState(0);

  useEffect(() => {
    if (promotions.length <= 1) return;
    const timer = setInterval(
      () => setIndex((prev) => (prev + 1) % promotions.length),
      ROTATE_MS,
    );
    return () => clearInterval(timer);
  }, [promotions.length]);

  if (promotions.length === 0) return null;

  const promo = promotions[index] || promotions[0];

  const foodRef = promo.foodId as
    | string
    | { _id?: string; id?: string }
    | null
    | undefined;
  const promoFoodId =
    typeof foodRef === "string"
      ? foodRef
      : foodRef?._id || foodRef?.id || undefined;

  const handleTap = () => {
    if (promoFoodId) {
      if (onSelectFood) {
        onSelectFood(promoFoodId);
      } else {
        router.push(`/food/${promoFoodId}`);
      }
    }
  };

  return (
    <div className="pt-6 px-4 md:px-8 max-w-7xl mx-auto">
      <div className="relative overflow-hidden rounded-2xl">
        <AnimatePresence mode="wait">
          <motion.div
            key={promo.id}
            initial={{ opacity: 0, x: 40 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -40 }}
            transition={{ duration: 0.45, ease: "easeInOut" }}
            onClick={handleTap}
            className={`w-full min-h-[140px] md:min-h-[180px] rounded-2xl p-5 md:p-8 text-on-primary relative overflow-hidden shadow-md flex flex-col justify-end bg-primary ${
              promoFoodId ? "cursor-pointer" : ""
            }`}
          >
            {promo.imageUrl ? (
              <Image
                src={promo.imageUrl}
                alt={promo.title}
                fill
                sizes="(max-width: 768px) 100vw, (max-width: 1200px) 100vw, 100vw"
                unoptimized={true}
                className="object-cover"
              />
            ) : (
              <Image
                src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='80' height='80'%3E%3Ccircle cx='40' cy='40' r='30' fill='rgba(255,255,255,0.15)'/%3E%3C/svg%3E"
                alt=""
                fill
                sizes="(max-width: 768px) 100vw, 100vw"
                className="object-cover"
              />
            )}

            <div className="absolute inset-0 bg-gradient-to-r from-black/70 via-black/30 to-transparent" />

            {promo.discountPercentage && (
              <div className="absolute top-4 right-4 z-10 flex items-center gap-1 bg-accent text-accent-container px-2.5 py-1 rounded-full text-xs font-black shadow-lg">
                <Percent className="w-3.5 h-3.5" />
                {promo.discountPercentage}%
              </div>
            )}

            <div className="relative z-10">
              <span className="inline-block px-2.5 py-0.5 mb-2 rounded-full text-[10px] font-bold tracking-wider uppercase bg-white/20 backdrop-blur-md">
                {t("Promo", "ማስተዋወቂያ")}
              </span>
              <h3
                className={`font-bold text-lg md:text-2xl leading-tight ${
                  language === "am" ? "font-amharic" : ""
                }`}
              >
                {t(promo.title, promo.titleAm)}
              </h3>
              <p
                className={`text-xs md:text-sm mt-1 opacity-90 line-clamp-2 leading-relaxed max-w-2xl ${
                  language === "am" ? "font-amharic" : ""
                }`}
              >
                {t(promo.description, promo.descriptionAm)}
              </p>
              {promoFoodId && (
                <span className="mt-2.5 inline-flex items-center gap-1 text-xs font-bold text-white bg-white/15 px-3 py-1.5 rounded-full backdrop-blur-md">
                  {t("See the dish", "ምግቡን ይዩ")}
                  <ChevronRight className="w-3.5 h-3.5" />
                </span>
              )}
            </div>
          </motion.div>
        </AnimatePresence>

        {promotions.length > 1 && (
          <div className="flex justify-center items-center gap-1.5 mt-3">
            {promotions.map((p, idx) => (
              <button
                key={p.id}
                onClick={() => setIndex(idx)}
                className={`h-2 rounded-full transition-all duration-300 ${
                  idx === index
                    ? "w-6 bg-primary"
                    : "w-2 bg-outline/30 hover:bg-outline/50"
                }`}
                aria-label={`Go to promotion ${idx + 1}`}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}