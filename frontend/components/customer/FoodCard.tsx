"use client";

import { useState } from "react";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { Heart, Minus, Plus, Sparkles, Star } from "lucide-react";

import type { Food } from "@/types";
import { useCart } from "@/contexts/CartContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { FoodBadges } from "@/components/customer/DietaryBadge";
import HighlightedText from "@/components/customer/HighlightedText";
import { cartLineKey } from "@/lib/cart";
import { formatCurrency } from "@/lib/format";
import { optimizedImageUrl, shouldOptimizeImage } from "@/lib/cloudinary";
import {
  foodHasOptions,
  getMinimumUnitPrice,
  hasVariablePrice,
  isFoodSoldOut,
} from "@/lib/menu";

interface FoodCardProps {
  food: Food;
  /** Quick-add for foods without options. */
  onAddToCart?: (food: Food) => void;
  /** Open the item sheet / detail view. */
  onOpenItem?: (food: Food) => void;
  priority?: boolean;
  favorite?: boolean;
  onToggleFavorite?: (food: Food) => void;
  highlightQuery?: string;
  closed?: boolean;
}

export default function FoodCard({
  food,
  onAddToCart,
  onOpenItem,
  priority = false,
  favorite = false,
  onToggleFavorite,
  highlightQuery = "",
  closed = false,
}: FoodCardProps) {
  const { t } = useLanguage();
  const { cart, updateQuantity } = useCart();
  const router = useRouter();
  const [imageLoaded, setImageLoaded] = useState(false);

  const rawImage = food.imageUrls?.[0] || food.thumbnailUrl || undefined;
  const image = optimizedImageUrl(rawImage, 480);
  const soldOut = isFoodSoldOut(food);
  const hasOptions = foodHasOptions(food);
  const disabled = soldOut || closed;
  const minPrice = getMinimumUnitPrice(food);
  const variablePrice = hasVariablePrice(food);
  const foodName = t(food.name, food.nameAm, food.nameOm);

  // Simple dishes merge into one no-options, no-notes cart line.
  const simpleLineKey = cartLineKey(food.id, [], undefined);
  const simpleLine = !hasOptions
    ? cart.find((item) => item.lineKey === simpleLineKey)
    : undefined;
  const quantity = simpleLine?.quantity ?? 0;
  const showStepper = Boolean(
    !hasOptions && !disabled && onAddToCart && simpleLine && quantity > 0,
  );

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

  const handleDecrease = (event: React.MouseEvent) => {
    event.preventDefault();
    event.stopPropagation();
    if (disabled || !simpleLine) return;
    updateQuantity(simpleLine.id, -1);
  };

  const handleIncrease = (event: React.MouseEvent) => {
    event.preventDefault();
    event.stopPropagation();
    if (disabled || !simpleLine || quantity >= 99) return;
    onAddToCart?.(food);
  };

  const handleFavorite = (event: React.MouseEvent) => {
    event.preventDefault();
    event.stopPropagation();
    onToggleFavorite?.(food);
  };

  const highlightLabel = food.isChefRecommended
    ? t("Chef's pick", "የሼፍ ምርጫ", "Filannoo Sheefii")
    : food.isPopular
      ? t("Popular", "ተወዳጅ", "Jaallatamaa")
      : food.isNewItem
        ? t("New", "አዲስ", "Haaraa")
        : null;

  const addLabel = soldOut
    ? t("Sold out", "አልቋል", "Gabaabaa")
    : closed
      ? t("Closed", "ተዘግቷል", "Cufameera")
      : t("Add", "ጨምር", "Dabali");

  return (
    <article
      className={`group relative flex h-full flex-row gap-3 rounded-2xl border border-outline-variant/70 bg-surface-container-lowest p-2.5 shadow-xs transition-all duration-200 hover:border-primary/35 hover:shadow-md sm:flex-col sm:gap-0 sm:overflow-hidden sm:p-0 ${
        soldOut ? "opacity-75" : ""
      }`}
    >
      {/* Stretched open-sheet target */}
      <button
        type="button"
        onClick={openItem}
        aria-label={`${t("View", "ይመልከቱ", "Ilaali")} ${t(food.name, food.nameAm, food.nameOm)}`}
        className="absolute inset-0 z-0 rounded-2xl"
      />

      <div className="pointer-events-none relative flex h-full w-full flex-row gap-3 sm:flex-col sm:gap-0">
        <div className="relative h-24 w-24 shrink-0 overflow-hidden rounded-xl bg-surface-container-low sm:h-auto sm:w-full sm:aspect-square sm:rounded-none">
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
                sizes="(max-width: 640px) 96px, (max-width: 1024px) 50vw, 33vw"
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

          {highlightLabel && (
            <span className="absolute left-1.5 top-1.5 inline-flex items-center gap-1 rounded-full bg-surface-container-lowest/92 px-2 py-0.5 text-[10px] font-semibold text-accent shadow-xs backdrop-blur-sm">
              {food.isChefRecommended ? (
                <Sparkles className="h-2.5 w-2.5" aria-hidden="true" />
              ) : (
                <Star className="h-2.5 w-2.5 fill-current" aria-hidden="true" />
              )}
              {highlightLabel}
            </span>
          )}

          {soldOut && (
            <span className="absolute bottom-1.5 left-1.5 rounded-full bg-danger px-2 py-0.5 text-[10px] font-semibold text-on-danger">
              {t("Sold out", "አልቋል", "Gabaabaa")}
            </span>
          )}
        </div>

        <div className="flex min-w-0 flex-1 flex-col justify-between gap-1.5 py-0.5 sm:p-3.5 sm:pt-3">
          <div className="min-w-0 space-y-1">
            <h3 className="line-clamp-2 font-display text-[15px] font-semibold leading-snug text-on-surface sm:text-base">
              <HighlightedText
                text={t(food.name, food.nameAm, food.nameOm)}
                query={highlightQuery}
              />
            </h3>
            {food.description && (
              <p className="line-clamp-1 text-xs leading-relaxed text-on-surface-muted">
                <HighlightedText
                  text={t(
                    food.description,
                    food.descriptionAm,
                    food.descriptionOm,
                  )}
                  query={highlightQuery}
                />
              </p>
            )}
            <FoodBadges food={food} size="sm" max={2} hideHighlights />
          </div>

          <div className="flex items-center justify-between gap-2 pt-0.5">
            <span className="text-sm font-semibold tabular-nums text-on-surface">
              {variablePrice && (
                <span className="mr-1 text-[10px] font-medium uppercase tracking-wide text-on-surface-muted">
                  {t("From", "ከ", "Irraa")}
                </span>
              )}
              {formatCurrency(minPrice)}
            </span>

            {showStepper ? (
              <div
                role="group"
                aria-label={`${t("Quantity", "ብዛት", "Baay'ina")} ${foodName}`}
                className="pointer-events-auto relative z-10 inline-flex shrink-0 items-center rounded-xl border border-outline-variant/70 bg-surface-container-lowest"
              >
                <button
                  type="button"
                  onClick={handleDecrease}
                  aria-label={
                    quantity <= 1
                      ? `${t("Remove", "አስወግድ", "Balleessi")} ${foodName}`
                      : `${t("Decrease quantity", "ቁጥር ቀንስ", "Baay'ina Hir'isi")} ${foodName}`
                  }
                  className="inline-flex h-11 w-11 items-center justify-center rounded-l-[10px] text-on-surface transition-colors hover:bg-surface-container active:bg-surface-container-high"
                >
                  <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
                <span
                  aria-live="polite"
                  className="min-w-6 text-center text-xs font-bold tabular-nums text-on-surface"
                >
                  {quantity}
                </span>
                <button
                  type="button"
                  data-add-cart
                  onClick={handleIncrease}
                  disabled={quantity >= 99}
                  aria-label={`${t("Increase quantity", "ቁጥር ጨምር", "Baay'ina Dabali")} ${foodName}`}
                  className="inline-flex h-11 w-11 items-center justify-center rounded-r-[10px] text-on-surface transition-colors hover:bg-surface-container active:bg-surface-container-high disabled:pointer-events-none disabled:opacity-40"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                data-add-cart
                data-has-options={hasOptions ? "true" : undefined}
                onClick={handleAdd}
                disabled={disabled}
                aria-label={`${addLabel} ${foodName}`}
                className="pointer-events-auto relative z-10 inline-flex h-11 shrink-0 items-center gap-1 rounded-lg bg-primary px-3 text-xs font-semibold text-on-primary transition-all hover:bg-primary-light active:scale-95 disabled:pointer-events-none disabled:bg-surface-container-high disabled:text-on-surface-muted"
              >
                {!disabled && <Plus className="h-3.5 w-3.5" aria-hidden="true" />}
                <span>{addLabel}</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {onToggleFavorite && (
        <button
          type="button"
          onClick={handleFavorite}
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
