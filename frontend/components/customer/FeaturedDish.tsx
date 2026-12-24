"use client";

import { useState } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { Heart, Plus, Sparkles } from "lucide-react";

import type { Food } from "@/types";
import { useLanguage } from "@/contexts/LanguageContext";
import { formatCurrency } from "@/lib/format";
import { optimizedImageUrl, shouldOptimizeImage } from "@/lib/cloudinary";
import {
  foodHasOptions,
  getMinimumUnitPrice,
  hasVariablePrice,
  isFoodSoldOut,
} from "@/lib/menu";

interface FeaturedDishProps {
  food: Food;
  onAddToCart?: (food: Food) => void;
  onOpenItem?: (food: Food) => void;
  favorite?: boolean;
  onToggleFavorite?: (food: Food) => void;
  closed?: boolean;
  priority?: boolean;
}

/** Editorial "Chef's picks" card with larger photography. */
export default function FeaturedDish({
  food,
  onAddToCart,
  onOpenItem,
  favorite = false,
  onToggleFavorite,
  closed = false,
  priority = false,
}: FeaturedDishProps) {
  const { t } = useLanguage();
  const router = useRouter();
  const [imageLoaded, setImageLoaded] = useState(false);

  const rawImage = food.imageUrls?.[0] || food.thumbnailUrl || undefined;
  const image = optimizedImageUrl(rawImage, 720);
  const soldOut = isFoodSoldOut(food);
  const disabled = soldOut || closed;
  const hasOptions = foodHasOptions(food);
  const variablePrice = hasVariablePrice(food);
  const minPrice = getMinimumUnitPrice(food);

  const openItem = () => {
    if (onOpenItem) onOpenItem(food);
    else router.push(`/food/${food.id}?branchId=${food.branchId}`);
  };

  const handleAdd = (event: React.MouseEvent) => {
    event.preventDefault();
    event.stopPropagation();
    if (disabled) return;
    if (hasOptions || !onAddToCart) {
      openItem();
      return;
    }
    onAddToCart(food);
  };

  const addLabel = soldOut
    ? t("Sold out", "አልቋል", "Gabaabaa")
    : closed
      ? t("Closed", "ተዘግቷል", "Cufameera")
      : t("Add", "ጨምር", "Dabali");

  const highlightLabel = food.isChefRecommended
    ? t("Chef's pick", "የሼፍ ምርጫ", "Filannoo Sheefii")
    : food.isPopular
      ? t("Popular", "ተወዳጅ", "Jaallatamaa")
      : t("Featured", "ተመራጭ", "Filatamaa");

  return (
    <article
      className={`group relative flex h-full flex-col overflow-hidden rounded-2xl border border-outline-variant/70 bg-surface-container-lowest shadow-xs transition-all duration-200 hover:border-primary/35 hover:shadow-md ${
        soldOut ? "opacity-75" : ""
      }`}
    >
      <button
        type="button"
        onClick={openItem}
        aria-label={`${t("View", "ይመልከቱ", "Ilaali")} ${t(food.name, food.nameAm, food.nameOm)}`}
        className="absolute inset-0 z-0 rounded-2xl"
      />

      <div className="pointer-events-none relative flex h-full flex-col">
        <div className="relative aspect-[4/3] w-full overflow-hidden bg-surface-container-low sm:aspect-[16/10]">
          {image ? (
            <>
              <div
                className={`absolute inset-0 bg-surface-container-high transition-opacity duration-500 ${
                  imageLoaded ? "opacity-0" : "opacity-100"
                }`}
              />
              <Image
                src={image}
                alt={t(food.name, food.nameAm, food.nameOm)}
                data-src={image}
                fill
                sizes="(max-width: 640px) 50vw, (max-width: 1024px) 50vw, 33vw"
                unoptimized={!shouldOptimizeImage(image)}
                priority={priority}
                onLoad={() => setImageLoaded(true)}
                className={`object-cover transition-transform duration-500 group-hover:scale-105 ${
                  imageLoaded ? "opacity-100" : "opacity-0"
                }`}
              />
            </>
          ) : (
            <div className="flex h-full w-full items-center justify-center text-[10px] font-semibold text-on-surface-faint">
              {t("No image", "ምስል የለም", "Suuraan hin jiru")}
            </div>
          )}

          <span className="absolute left-2 top-2 inline-flex items-center gap-1 rounded-full bg-surface-container-lowest/92 px-2 py-0.5 text-[10px] font-semibold text-accent shadow-xs backdrop-blur-sm">
            <Sparkles className="h-2.5 w-2.5" aria-hidden="true" />
            {highlightLabel}
          </span>

          {soldOut && (
            <span className="absolute bottom-2 left-2 rounded-full bg-danger px-2 py-0.5 text-[10px] font-semibold text-on-danger">
              {t("Sold out", "አልቋል", "Gabaabaa")}
            </span>
          )}
        </div>

        <div className="flex flex-1 flex-col justify-between gap-1.5 p-3">
          <div className="min-w-0">
            <h3 className="line-clamp-1 font-display text-[15px] font-semibold leading-snug text-on-surface sm:text-base">
              {t(food.name, food.nameAm, food.nameOm)}
            </h3>
            {food.description && (
              <p className="mt-0.5 line-clamp-1 text-[11px] leading-relaxed text-on-surface-muted">
                {t(food.description, food.descriptionAm, food.descriptionOm)}
              </p>
            )}
          </div>

          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-semibold tabular-nums text-on-surface">
              {variablePrice && (
                <span className="mr-1 text-[10px] font-medium uppercase tracking-wide text-on-surface-muted">
                  {t("From", "ከ", "Irraa")}
                </span>
              )}
              {formatCurrency(minPrice)}
            </span>
            <button
              type="button"
              data-add-cart
              data-has-options={hasOptions ? "true" : undefined}
              onClick={handleAdd}
              disabled={disabled}
              aria-label={`${addLabel} ${t(food.name, food.nameAm, food.nameOm)}`}
              className="pointer-events-auto relative z-10 inline-flex h-11 shrink-0 items-center gap-1 rounded-lg bg-primary px-3 text-xs font-semibold text-on-primary transition-all hover:bg-primary-light active:scale-95 disabled:pointer-events-none disabled:bg-surface-container-high disabled:text-on-surface-muted"
            >
              {!disabled && <Plus className="h-3.5 w-3.5" aria-hidden="true" />}
              <span>{addLabel}</span>
            </button>
          </div>
        </div>
      </div>

      {onToggleFavorite && (
        <button
          type="button"
          onClick={(event) => {
            event.preventDefault();
            event.stopPropagation();
            onToggleFavorite(food);
          }}
          aria-pressed={favorite}
          aria-label={
            favorite
              ? t("Remove from favorites", "ከተወዳጆች አስወግድ", "Jaallatamoota irraa haqi")
              : t("Save to favorites", "ወደ ተወዳጆች አስቀምጥ", "Jaallatamoota keessa kaa'i")
          }
          className="pointer-events-auto absolute right-2 top-2 z-10 flex h-11 w-11 items-center justify-center rounded-full border border-outline-variant/50 bg-surface-container-lowest/92 text-on-surface-muted shadow-xs backdrop-blur-sm transition-colors hover:text-accent"
        >
          <Heart
            className={`h-4 w-4 ${favorite ? "fill-accent text-accent" : ""}`}
            aria-hidden="true"
          />
        </button>
      )}
    </article>
  );
}
