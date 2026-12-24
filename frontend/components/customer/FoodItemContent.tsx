"use client";

import { useMemo, useRef, useState } from "react";
import Image from "next/image";
import {
  AlertTriangle,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  Heart,
  Minus,
  Plus,
  Share2,
  ShoppingBag,
  Utensils,
} from "lucide-react";

import type { Allergen, Food, FoodOptionGroup } from "@/types";
import { useLanguage } from "@/contexts/LanguageContext";
import { useCart } from "@/contexts/CartContext";
import { useFavorites } from "@/hooks/useFavorites";
import { useToast } from "@/components/shared/Toast";
import StatusBadge from "@/components/shared/StatusBadge";
import { FoodBadges } from "@/components/customer/DietaryBadge";
import HighlightedText from "@/components/customer/HighlightedText";
import { formatCurrency } from "@/lib/format";
import { optimizedImageUrl, shouldOptimizeImage } from "@/lib/cloudinary";
import { ALLERGEN_LABELS, labelOf } from "@/lib/labels";
import {
  buildSelectedOptions,
  computeUnitPrice,
} from "@/lib/cart";
import {
  defaultOptionSelection,
  foodHasOptions,
  getActiveOptionGroups,
  getMinimumUnitPrice,
  groupMaxSelections,
  groupMinSelections,
  hasVariablePrice,
  isFoodSoldOut,
  validateOptionSelection,
} from "@/lib/menu";

interface FoodItemContentProps {
  food: Food;
  relatedFoods?: Food[];
  variant: "sheet" | "page";
  closed?: boolean;
  highlightQuery?: string;
  onOpenRelated?: (food: Food) => void;
  onAdded?: () => void;
}

export default function FoodItemContent({
  food,
  relatedFoods = [],
  variant,
  closed = false,
  highlightQuery = "",
  onOpenRelated,
  onAdded,
}: FoodItemContentProps) {
  const { t } = useLanguage();
  const { addToCart } = useCart();
  const { isFavorite, toggleFavorite } = useFavorites(food.branchId);
  const { toast } = useToast();

  const optionGroups = useMemo(() => getActiveOptionGroups(food), [food]);
  const [selectedOptionIds, setSelectedOptionIds] = useState<string[]>(() =>
    defaultOptionSelection(food),
  );
  const [quantity, setQuantity] = useState(1);
  const [notes, setNotes] = useState("");
  const [attemptedAdd, setAttemptedAdd] = useState(false);
  const [imageIndex, setImageIndex] = useState(0);
  const groupRefs = useRef(new Map<string, HTMLFieldSetElement>());

  const images = useMemo(
    () =>
      food.imageUrls?.length
        ? food.imageUrls
        : food.thumbnailUrl
          ? [food.thumbnailUrl]
          : [],
    [food.imageUrls, food.thumbnailUrl],
  );
  const heroRaw = images[imageIndex] ?? images[0] ?? "";
  const heroSrc = heroRaw ? optimizedImageUrl(heroRaw, 960) : "";

  const soldOut = isFoodSoldOut(food);
  const disabled = soldOut || closed;
  const favorite = isFavorite(food.id);

  const selectedOptions = useMemo(
    () => buildSelectedOptions(food, selectedOptionIds),
    [food, selectedOptionIds],
  );
  const unitPrice = useMemo(
    () => computeUnitPrice(food.price, selectedOptions),
    [food.price, selectedOptions],
  );
  const total = unitPrice * quantity;
  const validation = useMemo(
    () => validateOptionSelection(food, selectedOptionIds),
    [food, selectedOptionIds],
  );

  const allergens = useMemo(() => {
    const list = new Set<Allergen>(food.allergens ?? []);
    if (food.containsNuts) list.add("NUTS");
    return Array.from(list);
  }, [food.allergens, food.containsNuts]);

  const Heading = (variant === "page" ? "h1" : "h2") as "h1" | "h2";

  const isSelected = (optionId: string) => selectedOptionIds.includes(optionId);
  const countInGroup = (groupId: string) =>
    selectedOptionIds.filter((id) => {
      const group = optionGroups.find((entry) => entry.id === groupId);
      return Boolean(group?.options.some((option) => option.id === id));
    }).length;

  const toggleOption = (group: FoodOptionGroup, optionId: string) => {
    const option = group.options.find((entry) => entry.id === optionId);
    if (!option || option.isAvailable === false) return;
    const groupIds = new Set(group.options.map((entry) => entry.id));
    const max = groupMaxSelections(group);
    const selectedInGroup = selectedOptionIds.filter((id) => groupIds.has(id));

    if (max === 1) {
      const withoutGroup = selectedOptionIds.filter((id) => !groupIds.has(id));
      setSelectedOptionIds([...withoutGroup, optionId]);
      return;
    }

    if (selectedInGroup.includes(optionId)) {
      setSelectedOptionIds(
        selectedOptionIds.filter((id) => id !== optionId),
      );
      return;
    }
    if (selectedInGroup.length >= max) return;
    setSelectedOptionIds([...selectedOptionIds, optionId]);
  };

  const scrollToFirstError = () => {
    const firstGroupId = optionGroups.find(
      (group) => validation.errorsByGroup[group.id],
    )?.id;
    if (!firstGroupId) return;
    const node = groupRefs.current.get(firstGroupId);
    if (!node) return;
    node.scrollIntoView({ behavior: "smooth", block: "center" });
    const input = node.querySelector<HTMLInputElement>(
      'input:not([disabled])',
    );
    input?.focus({ preventScroll: true });
  };

  const handleAdd = () => {
    if (disabled) return;
    if (!validation.valid) {
      setAttemptedAdd(true);
      scrollToFirstError();
      return;
    }
    addToCart(food, {
      quantity,
      selectedOptionIds,
      notes: notes.trim() || undefined,
    });
    setAttemptedAdd(false);
    if (onAdded) {
      onAdded();
    } else {
      setQuantity(1);
      setNotes("");
    }
  };

  const handleRelatedClick = (item: Food) => {
    if (closed) {
      onOpenRelated?.(item);
      return;
    }
    if (!isFoodSoldOut(item) && !foodHasOptions(item)) {
      addToCart(item, { quantity: 1 });
      toast({
        type: "success",
        title: t("Added to order", "ወደ ትዕዛዝ ተጨምሯል", "Gara ajajaatti dabalameera"),
        description: t(item.name, item.nameAm, item.nameOm),
      });
      return;
    }
    onOpenRelated?.(item);
  };

  const handleShare = async () => {
    const title = t(food.name, food.nameAm, food.nameOm);
    const text = t(
      food.description || "",
      food.descriptionAm,
      food.descriptionOm,
    );
    const url =
      typeof window !== "undefined" ? window.location.href : undefined;

    const copyLink = async () => {
      if (!url || typeof navigator === "undefined" || !navigator.clipboard) {
        throw new Error("clipboard unavailable");
      }
      await navigator.clipboard.writeText(url);
      toast({
        type: "success",
        title: t("Link copied", "አገናኙ ተቀድቷል", "Liinkiin koppii ta'eera"),
        description: t(
          "Share this dish with friends.",
          "ይህን ምግብ ለጓደኞችዎ ያጋሩ።",
          "Nyaata kana hiriyoota keessatti qoodi.",
        ),
      });
    };

    try {
      if (typeof navigator !== "undefined" && navigator.share) {
        await navigator.share({ title, text, url });
        return;
      }
      await copyLink();
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      try {
        await copyLink();
      } catch {
        toast({
          type: "error",
          title: t(
            "Could not share this dish",
            "ይህን ምግብ ማጋራት አልተቻለም",
            "Nyaata kana qooduu hin dandeenye",
          ),
        });
      }
    }
  };

  const prepLabel = food.prepMinutes
    ? t(
        `About ${food.prepMinutes} min`,
        `ወደ ${food.prepMinutes} ደቂቃ`,
        `Daqiiqaa ${food.prepMinutes} fudhata`,
      )
    : null;

  const minPrice = getMinimumUnitPrice(food);
  const variablePrice = hasVariablePrice(food);

  const imagesLength = images.length;

  return (
    <div
      className={
        variant === "sheet"
          ? "flex min-h-full flex-col"
          : "relative flex flex-col"
      }
    >
      {/* Hero gallery */}
      <div className="relative w-full overflow-hidden bg-surface-container-low">
        <div
          className={`relative w-full ${
            variant === "sheet"
              ? "aspect-[4/3] sm:aspect-video"
              : "aspect-[4/3] max-h-[42vh] sm:aspect-[16/9] sm:max-h-none"
          }`}
        >
          {heroSrc ? (
            <>
              <Image
                src={heroSrc}
                alt={t(food.name, food.nameAm, food.nameOm)}
                fill
                sizes="(max-width: 640px) 100vw, 560px"
                unoptimized={!shouldOptimizeImage(heroSrc)}
                className="object-cover"
                priority={variant === "page"}
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/25 via-transparent to-black/10" />
            </>
          ) : (
            <div className="flex h-full w-full flex-col items-center justify-center gap-2 bg-surface-container-low text-on-surface-faint">
              <Utensils className="h-8 w-8" aria-hidden="true" />
              <span className="text-xs font-medium">
                {t(
                  "No image available",
                  "ምስል አልተገኘም",
                  "Suuraan hin argamne",
                )}
              </span>
            </div>
          )}

          {imagesLength > 1 && (
            <>
              <button
                type="button"
                onClick={() =>
                  setImageIndex((index) =>
                    (index - 1 + imagesLength) % imagesLength,
                  )
                }
                aria-label={t("Previous photo", "ቀዳሚ ፎቶ", "Suuraa duraa")}
                className="absolute left-3 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-surface-container-lowest/90 text-on-surface shadow-md backdrop-blur-sm transition-transform active:scale-95"
              >
                <ChevronLeft className="h-5 w-5" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() =>
                  setImageIndex((index) => (index + 1) % imagesLength)
                }
                aria-label={t("Next photo", "ቀጣይ ፎቶ", "Suuraa itti aanu")}
                className="absolute right-3 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-surface-container-lowest/90 text-on-surface shadow-md backdrop-blur-sm transition-transform active:scale-95"
              >
                <ChevronRight className="h-5 w-5" aria-hidden="true" />
              </button>
              <div className="absolute bottom-3 left-1/2 flex -translate-x-1/2 items-center gap-1.5 rounded-full bg-black/30 px-2 py-1 backdrop-blur-sm">
                {images.map((_, index) => (
                  <button
                    key={index}
                    type="button"
                    onClick={() => setImageIndex(index)}
                    aria-label={t(
                      `Photo ${index + 1}`,
                      `ፎቶ ${index + 1}`,
                      `Suuraa ${index + 1}`,
                    )}
                    aria-current={index === imageIndex}
                    className={`h-1.5 rounded-full transition-all ${
                      index === imageIndex
                        ? "w-4 bg-white"
                        : "w-1.5 bg-white/60"
                    }`}
                  />
                ))}
              </div>
            </>
          )}
        </div>
      </div>

      {/* Body */}
      <div
        className={
          variant === "sheet"
            ? "flex-1 space-y-5 px-5 py-5 sm:px-6"
            : "mx-auto w-full max-w-3xl space-y-6 px-4 py-5 sm:px-6 sm:py-7"
        }
      >
        {/* Single status row */}
        <div className="flex flex-wrap items-center gap-1.5">
          {soldOut ? (
            <StatusBadge tone="danger" size="md">
              {t("Sold out", "አልቋል", "Gabaabaa")}
            </StatusBadge>
          ) : closed ? (
            <StatusBadge tone="warning" size="md">
              {t("Closed — ordering unavailable", "ተዘግቷል — ማዘዝ አይቻልም", "Cufameera — ajajni hin danda'amu")}
            </StatusBadge>
          ) : (
            <StatusBadge tone="success" size="md">
              {t("Available", "ይገኛል", "Jira")}
            </StatusBadge>
          )}
          {food.isChefRecommended && (
            <span className="inline-flex items-center rounded-full bg-accent-container px-2.5 py-1 text-[11px] font-semibold text-on-accent-container">
              {t("Chef's pick", "የሼፍ ምርጫ", "Filannoo Sheefii")}
            </span>
          )}
          <FoodBadges food={food} size="sm" hideHighlights />
          {prepLabel && (
            <span className="inline-flex items-center gap-1 rounded-full border border-outline-variant/70 bg-surface-container-low px-2.5 py-1 text-[11px] font-semibold text-on-surface-muted">
              <Clock className="h-3 w-3" aria-hidden="true" />
              {prepLabel}
            </span>
          )}
        </div>

        {/* Title, actions, price */}
        <div className="space-y-2">
          <div className="flex items-start justify-between gap-3">
            <Heading className="font-display text-2xl font-semibold leading-tight tracking-[-0.01em] text-on-surface sm:text-3xl">
              <HighlightedText
                text={t(food.name, food.nameAm, food.nameOm)}
                query={highlightQuery}
              />
            </Heading>
            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={() => toggleFavorite(food.id)}
                aria-pressed={favorite}
                aria-label={
                  favorite
                    ? t("Remove from favorites", "ከተወዳጆች አስወግድ", "Jaallatamoota irraa haqi")
                    : t("Save to favorites", "ወደ ተወዳጆች አስቀምጥ", "Jaallatamoota keessa kaa'i")
                }
                className="flex h-11 w-11 items-center justify-center rounded-full border border-outline-variant/70 bg-surface-container-lowest text-on-surface-muted transition-colors hover:text-accent"
              >
                <Heart
                  className={`h-4 w-4 ${favorite ? "fill-accent text-accent" : ""}`}
                  aria-hidden="true"
                />
              </button>
              <button
                type="button"
                onClick={handleShare}
                aria-label={t("Share dish", "ምግቡን አጋራ", "Nyaata qoodi")}
                className="flex h-11 w-11 items-center justify-center rounded-full border border-outline-variant/70 bg-surface-container-lowest text-on-surface-muted transition-colors hover:text-on-surface"
              >
                <Share2 className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          <div className="flex items-baseline gap-2">
            <span className="text-xl font-semibold tabular-nums text-primary">
              {variablePrice && (
                <span className="mr-1.5 text-[11px] font-medium uppercase tracking-wide text-on-surface-muted">
                  {t("From", "ከ", "Irraa")}
                </span>
              )}
              {formatCurrency(minPrice)}
            </span>
            {food.description && (
              <span className="text-xs text-on-surface-faint">
                {t("VAT included", "ተ.እ.ታ ተካቷል", "VATn keessatti dabalameera")}
              </span>
            )}
          </div>

          {food.description && (
            <p className="text-sm leading-relaxed text-on-surface-muted">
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
        </div>

        {/* Option groups */}
        {optionGroups.length > 0 && (
          <div className="space-y-4">
            {optionGroups.map((group) => {
              const min = groupMinSelections(group);
              const max = groupMaxSelections(group);
              const single = max === 1;
              const selectedInGroup = countInGroup(group.id);
              const error = attemptedAdd
                ? validation.errorsByGroup[group.id]
                : undefined;
              const errorId = `option-error-${food.id}-${group.id}`;
              const required = Boolean(group.required) || min > 0;
              const hint =
                min > 1 && max > min
                  ? t(
                      `Choose ${min}–${max}`,
                      `ከ${min} እስከ ${max} ይምረጡ`,
                      `${min}–${max} filadhu`,
                    )
                  : required
                    ? t("Required", "ያስፈልጋል", "Barbaachisa")
                    : max > 1
                      ? t(
                          `Choose up to ${max}`,
                          `እስከ ${max} ይምረጡ`,
                          `Hanga ${max} filadhu`,
                        )
                      : t("Optional", "አማራጭ", "Filannoo");

              const errorMessage =
                error === "required"
                  ? t(
                      "Please choose an option.",
                      "እባክዎ አንድ አማራጭ ይምረጡ።",
                      "Mee filannoo tokko filadhu.",
                    )
                  : error === "min"
                    ? t(
                        `Choose at least ${min}.`,
                        `ቢያንስ ${min} ይምረጡ።`,
                        `Yoo xiqqaate ${min} filadhu.`,
                      )
                    : error === "max"
                      ? t(
                          `Choose at most ${max}.`,
                          `ቢበዛ ${max} ይምረጡ።`,
                          `Yoo baay'ate ${max} filadhu.`,
                        )
                      : null;

              return (
                <fieldset
                  key={group.id}
                  ref={(node) => {
                    if (node) groupRefs.current.set(group.id, node);
                    else groupRefs.current.delete(group.id);
                  }}
                  id={`option-group-${food.id}-${group.id}`}
                  className="space-y-2"
                  aria-describedby={errorMessage ? errorId : undefined}
                >
                  <legend className="sr-only">
                    {t(group.name, group.nameAm, group.nameOm)}
                  </legend>
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-on-surface">
                        {t(group.name, group.nameAm, group.nameOm)}
                        {required && (
                          <span className="ml-1 text-accent" aria-hidden="true">
                            *
                          </span>
                        )}
                      </p>
                      {group.description && (
                        <p className="mt-0.5 text-xs leading-relaxed text-on-surface-muted">
                          {t(
                            group.description,
                            group.descriptionAm,
                            group.descriptionOm,
                          )}
                        </p>
                      )}
                    </div>
                    <span
                      className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                        required
                          ? "bg-accent-container text-on-accent-container"
                          : "bg-surface-container text-on-surface-muted"
                      }`}
                    >
                      {hint}
                    </span>
                  </div>

                  <div className="space-y-1.5">
                    {group.options.map((option) => {
                      const checked = isSelected(option.id);
                      const unavailable = option.isAvailable === false;
                      const atMax = !single && !checked && selectedInGroup >= max;
                      const delta = Math.max(0, Number(option.priceDelta) || 0);
                      const inputName = `option-${food.id}-${group.id}`;
                      return (
                        <label
                          key={option.id}
                          className={`flex items-center gap-3 rounded-xl border px-3 py-2.5 transition-colors ${
                            checked
                              ? "border-primary bg-primary-container/35"
                              : "border-outline-variant/70 bg-surface-container-lowest"
                          } ${
                            unavailable || atMax
                              ? "cursor-not-allowed opacity-55"
                              : "cursor-pointer hover:border-outline"
                          }`}
                        >
                          <input
                            type={single ? "radio" : "checkbox"}
                            name={inputName}
                            value={option.id}
                            checked={checked}
                            disabled={unavailable || atMax}
                            onChange={() => toggleOption(group, option.id)}
                            aria-invalid={Boolean(error)}
                            className="peer sr-only"
                          />
                          <span
                            aria-hidden="true"
                            className={`flex h-4 w-4 shrink-0 items-center justify-center border transition-all peer-focus-visible:ring-2 peer-focus-visible:ring-primary peer-focus-visible:ring-offset-1 ${
                              single
                                ? "rounded-full border-outline"
                                : "rounded-sm border-outline"
                            } ${
                              checked
                                ? "border-primary bg-primary text-on-primary"
                                : "bg-surface-container-lowest"
                            }`}
                          >
                            {checked &&
                              (single ? (
                                <span className="h-1.5 w-1.5 rounded-full bg-on-primary" />
                              ) : (
                                <Check className="h-3 w-3" strokeWidth={3} />
                              ))}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block text-sm font-medium text-on-surface">
                              {t(option.name, option.nameAm, option.nameOm)}
                            </span>
                            {unavailable && (
                              <span className="block text-[11px] text-on-surface-faint">
                                {t(
                                  "Currently unavailable",
                                  "ለጊዜው አይገኝም",
                                  "Yeroo ammaa hin argamu",
                                )}
                              </span>
                            )}
                          </span>
                          <span
                            className={`shrink-0 text-xs font-semibold tabular-nums ${
                              delta > 0 ? "text-on-surface" : "text-on-surface-faint"
                            }`}
                          >
                            {delta > 0
                              ? `+ ${formatCurrency(delta)}`
                              : t("Included", "ተካቷል", "Dabalameera")}
                          </span>
                        </label>
                      );
                    })}
                  </div>

                  {errorMessage && (
                    <p
                      id={errorId}
                      role="alert"
                      className="text-xs font-semibold text-danger"
                    >
                      {errorMessage}
                    </p>
                  )}
                </fieldset>
              );
            })}
          </div>
        )}

        {/* Quantity + notes */}
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-3">
            <span className="text-sm font-semibold text-on-surface">
              {t("Quantity", "ብዛት", "Baay'ina")}
            </span>
            <div className="inline-flex items-center gap-1 rounded-xl border border-outline-variant/70 bg-surface-container-low p-1">
              <button
                type="button"
                onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                aria-label={t("Decrease quantity", "ቁጥር ቀንስ", "Baay'ina Hir'isi")}
                className="flex h-11 w-11 items-center justify-center rounded-lg bg-surface-container-lowest text-on-surface transition-colors hover:bg-surface-container disabled:opacity-40"
                disabled={quantity <= 1}
              >
                <Minus className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              <span
                className="w-8 text-center text-sm font-bold tabular-nums text-on-surface"
                aria-live="polite"
              >
                {quantity}
              </span>
              <button
                type="button"
                onClick={() => setQuantity((q) => Math.min(99, q + 1))}
                aria-label={t("Increase quantity", "ቁጥር ጨምር", "Baay'ina Dabali")}
                className="flex h-11 w-11 items-center justify-center rounded-lg bg-surface-container-lowest text-on-surface transition-colors hover:bg-surface-container"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>

          <div>
            <label
              htmlFor={`item-notes-${food.id}`}
              className="mb-1 block text-xs font-semibold text-on-surface"
            >
              {t(
                "Special instructions (optional)",
                "ልዩ መመሪያ (አማራጭ)",
                "Qajeelfama addaa (filannoo)",
              )}
            </label>
            <textarea
              id={`item-notes-${food.id}`}
              rows={2}
              maxLength={300}
              value={notes}
              onChange={(event) => setNotes(event.target.value)}
              placeholder={t(
                "e.g. no onions, less spicy…",
                "ለምሳሌ ሽንኩርት አይጨመር፣ ቅመም ቀላል…",
                "fakkeenyaaf qullubbii hin qabu, qaraa'aa muraasa…",
              )}
              className="w-full resize-none rounded-xl border border-outline-variant/70 bg-surface-container-lowest px-3 py-2 text-sm text-on-surface placeholder:text-on-surface-faint focus:border-primary focus:outline-none"
            />
          </div>
        </div>

        {/* Allergen panel */}
        {allergens.length > 0 && (
          <div className="space-y-2 rounded-xl border border-warning/30 bg-warning-container/40 p-3.5">
            <p className="flex items-center gap-1.5 text-xs font-semibold text-on-surface">
              <AlertTriangle
                className="h-3.5 w-3.5 text-warning"
                aria-hidden="true"
              />
              {t("Contains allergens", "አለርጂዎችን ይዟል", "Allerjii qaba")}
            </p>
            <div className="flex flex-wrap gap-1.5">
              {allergens.map((allergen) => (
                <span
                  key={allergen}
                  className="rounded-full border border-warning/30 bg-surface-container-lowest px-2 py-0.5 text-[11px] font-semibold text-on-warning-container"
                >
                  {t(...labelOf(ALLERGEN_LABELS, allergen))}
                </span>
              ))}
            </div>
            <p className="text-[11px] leading-relaxed text-on-surface-muted">
              {t(
                "Prepared in a kitchen that handles nuts, gluten, dairy, eggs and sesame. Tell our team about any allergies before ordering.",
                "በዕፅዋት ፍሬዎች፣ ግሉተን፣ ወተት፣ እንቁላል እና ሰሊጥ የሚሠራ ኩሽና ውስጥ ይዘጋጃል። ከማዘዝዎ በፊት ስለ አለርጂዎ ለቡድናችን ይንገሩ።",
                "Kushinaa midhaan, glutan, aannan, hanqaaquu fi salixa wajjin hojjetu keessatti qophaa'a. Osoo hin ajajin dura waa'ee allerjii keetii gareenaaf himi.",
              )}
            </p>
          </div>
        )}

        {/* Goes well with */}
        {relatedFoods.length > 0 && (
          <section className="space-y-3 border-t border-outline-variant/50 pt-5">
            <h3 className="font-display text-lg font-semibold text-on-surface">
              {t("Goes well with", "ከዚህ ጋር ይስማማል", "Wajjin ni walsima")}
            </h3>
            <div className="no-scrollbar -mx-1 flex gap-2.5 overflow-x-auto px-1 pb-1">
              {relatedFoods.map((item) => {
                const rawImage =
                  item.imageUrls?.[0] || item.thumbnailUrl || undefined;
                const image = optimizedImageUrl(rawImage, 160);
                const itemVariable = hasVariablePrice(item);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleRelatedClick(item)}
                    aria-label={
                      closed || isFoodSoldOut(item) || foodHasOptions(item)
                        ? `${t("View", "ይመልከቱ", "Ilaali")} ${t(item.name, item.nameAm, item.nameOm)}`
                        : `${t("Add to order", "ወደ ትዕዛዝ ጨምር", "Gara ajajaatti dabali")} ${t(item.name, item.nameAm, item.nameOm)}`
                    }
                    className="flex min-h-11 w-40 shrink-0 items-center gap-2.5 rounded-xl border border-outline-variant/70 bg-surface-container-lowest p-2 text-left transition-colors hover:border-primary/40 hover:bg-surface-container-low"
                  >
                    <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-lg bg-surface-container">
                      {image ? (
                        <Image
                          src={image}
                          alt={t(item.name, item.nameAm, item.nameOm)}
                          fill
                          sizes="48px"
                          unoptimized={!shouldOptimizeImage(image)}
                          className="object-cover"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center">
                          <Utensils
                            className="h-4 w-4 text-on-surface-faint"
                            aria-hidden="true"
                          />
                        </div>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="line-clamp-2 text-xs font-semibold leading-snug text-on-surface">
                        {t(item.name, item.nameAm, item.nameOm)}
                      </p>
                      <p className="mt-0.5 text-[11px] font-semibold tabular-nums text-primary">
                        {itemVariable && (
                          <span className="mr-1 font-normal uppercase text-on-surface-muted">
                            {t("From", "ከ", "Irraa")}
                          </span>
                        )}
                        {formatCurrency(getMinimumUnitPrice(item))}
                      </p>
                    </div>
                    <Plus
                      className="h-4 w-4 shrink-0 text-primary"
                      aria-hidden="true"
                    />
                  </button>
                );
              })}
            </div>
          </section>
        )}
      </div>

      {/* Single sticky add bar */}
      <div
        className={
          variant === "sheet"
            ? "sticky bottom-0 z-10 mt-auto border-t border-outline-variant/60 bg-surface-container-lowest/95 px-5 py-3.5 pb-[max(1rem,env(safe-area-inset-bottom))] backdrop-blur-md sm:px-6"
            : "fixed inset-x-0 bottom-0 z-40 border-t border-outline-variant/60 bg-surface/95 px-4 py-3 pb-[max(0.85rem,env(safe-area-inset-bottom))] backdrop-blur-xl"
        }
      >
        <div
          className={
            variant === "sheet"
              ? "flex items-center gap-3"
              : "mx-auto flex max-w-3xl items-center gap-3"
          }
        >
          <div className="inline-flex h-11 shrink-0 items-center gap-1 rounded-xl border border-outline-variant/70 bg-surface-container-low p-1">
            <button
              type="button"
              onClick={() => setQuantity((q) => Math.max(1, q - 1))}
              disabled={quantity <= 1}
              aria-label={t("Decrease quantity", "ቁጥር ቀንስ", "Baay'ina Hir'isi")}
              className="flex h-11 w-11 items-center justify-center rounded-lg bg-surface-container-lowest text-on-surface transition-colors hover:bg-surface-container disabled:opacity-40"
            >
              <Minus className="h-4 w-4" aria-hidden="true" />
            </button>
            <span className="w-7 text-center text-sm font-bold tabular-nums text-on-surface">
              {quantity}
            </span>
            <button
              type="button"
              onClick={() => setQuantity((q) => Math.min(99, q + 1))}
              aria-label={t("Increase quantity", "ቁጥር ጨምር", "Baay'ina Dabali")}
              className="flex h-11 w-11 items-center justify-center rounded-lg bg-surface-container-lowest text-on-surface transition-colors hover:bg-surface-container"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <button
            type="button"
            onClick={handleAdd}
            disabled={disabled}
            className="flex h-11 min-w-0 flex-1 items-center justify-between gap-3 rounded-xl bg-primary px-4 text-sm font-semibold text-on-primary shadow-xs transition-all hover:bg-primary-light active:scale-[0.99] disabled:pointer-events-none disabled:bg-surface-container-high disabled:text-on-surface-muted"
          >
            <span className="inline-flex min-w-0 items-center gap-2">
              <ShoppingBag className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="truncate">
                {soldOut
                  ? t("Sold out", "አልቋል", "Gabaabaa")
                  : closed
                    ? t(
                        "Closed — ordering unavailable",
                        "ተዘግቷል — ማዘዝ አይቻልም",
                        "Cufameera — ajajni hin danda'amu",
                      )
                    : t("Add to order", "ወደ ትዕዛዝ ጨምር", "Gara ajajaatti dabali")}
              </span>
            </span>
            {!disabled && (
              <span className="shrink-0 text-sm font-bold tabular-nums">
                {formatCurrency(total)}
              </span>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
