"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  Check,
  MessageSquarePlus,
  Minus,
  PencilLine,
  Plus,
  ShoppingBag,
  Trash2,
  Utensils,
  X,
} from "lucide-react";

import type { Food } from "@/types";
import { useCart } from "@/contexts/CartContext";
import { useLanguage } from "@/contexts/LanguageContext";
import Sheet from "@/components/shared/Sheet";
import ConfirmDialog from "@/components/shared/ConfirmDialog";
import { formatCurrency } from "@/lib/format";
import { optimizedImageUrl, shouldOptimizeImage } from "@/lib/cloudinary";
import {
  foodHasOptions,
  getMinimumUnitPrice,
  hasVariablePrice,
} from "@/lib/menu";

interface CartSheetProps {
  isOpen: boolean;
  onClose: () => void;
  /** Suggested extras (popular / chef picks not already in the cart). */
  upsellFoods?: Food[];
  closed?: boolean;
  /** Branch VAT percentage, shown as "included" pricing copy. */
  taxRate?: number;
  /** Open an item sheet for an upsell that has options. */
  onOpenFood: (food: Food) => void;
  /** Opened from checkout for review/edit: show Done instead of checkout CTA. */
  checkoutMode?: boolean;
}

export default function CartSheet({
  isOpen,
  onClose,
  upsellFoods = [],
  closed = false,
  taxRate,
  onOpenFood,
  checkoutMode = false,
}: CartSheetProps) {
  const { t } = useLanguage();
  const {
    cart,
    totalItems,
    totalAmount,
    addToCart,
    removeFromCart,
    updateQuantity,
    updateItemNotes,
    clearCart,
  } = useCart();

  const [openNotes, setOpenNotes] = useState<Record<string, boolean>>({});
  const [clearConfirmOpen, setClearConfirmOpen] = useState(false);

  const isEmpty = cart.length === 0;
  const vatRate =
    typeof taxRate === "number" && Number.isFinite(taxRate) ? taxRate : null;
  const vatLabel =
    vatRate === null
      ? null
      : Number.isInteger(vatRate)
        ? String(vatRate)
        : vatRate.toFixed(1);
  const vatNote = vatLabel
    ? t(
        `Prices include ${vatLabel}% VAT. Delivery fees, if any, are calculated at checkout.`,
        `ዋጋዎች ${vatLabel}% ተ.እ.ታ ያካትታሉ። የማድረሻ ክፍያ ካለ በመክፈል ላይ ይሰላል።`,
        `Gatiin VAT ${vatLabel}% dabalatee dha. Kaffaltiin geessuu yoo jiraate kaffaltii irratti shallagama.`,
      )
    : t(
        "Prices include VAT. Delivery fees, if any, are calculated at checkout.",
        "ዋጋዎች ተ.እ.ታ ያካትታሉ። የማድረሻ ክፍያ ካለ በመክፈል ላይ ይሰላል።",
        "Gatiin VAT dabalatee dha. Kaffaltiin geessuu yoo jiraate kaffaltii irratti shallagama.",
      );

  const handleUpsell = (food: Food) => {
    if (foodHasOptions(food)) {
      onClose();
      onOpenFood(food);
      return;
    }
    addToCart(food, { quantity: 1 });
  };

  return (
    <>
    <Sheet
      isOpen={isOpen}
      onClose={onClose}
      title={t("Your cart", "የእርስዎ ቅርጫት", "Gaarii Kee")}
      description={
        isEmpty
          ? undefined
          : t(
              `${totalItems} item${totalItems === 1 ? "" : "s"}`,
              `${totalItems} እቃ${totalItems === 1 ? "" : "ዎች"}`,
              `Meeshaalee ${totalItems}`,
            )
      }
      widthClass="sm:w-[440px] lg:w-[480px]"
      closeLabel={t("Close", "ዝጋ", "Cufi")}
      footer={
        isEmpty ? undefined : (
          <div className="space-y-3">
            {closed && (
              <div className="flex items-start gap-2 rounded-xl border border-warning/30 bg-warning-container/50 px-3 py-2.5">
                <AlertTriangle
                  className="mt-0.5 h-4 w-4 shrink-0 text-warning"
                  aria-hidden="true"
                />
                <p className="text-[11px] leading-relaxed text-on-warning-container">
                  {t(
                    "This branch is closed right now. You can keep your cart, but checkout is unavailable until it reopens.",
                    "ይህ ቅርንጫፍ አሁን ተዘግቷል። ቅርጫትዎን መያዝ ይችላሉ፣ ነገር ግን እስኪከፈት ድረስ መክፈል አይቻልም።",
                    "Dameen kun yeroo ammaa cufameera. Gaarii kee qabachuu dandeessa, garuu hanga banamutti kaffaluun hin danda'amu.",
                  )}
                </p>
              </div>
            )}
            {closed ? (
              <button
                type="button"
                disabled
                className="flex h-12 w-full items-center justify-between rounded-xl bg-surface-container-high px-4 text-sm font-semibold text-on-surface-muted"
              >
                <span>
                  {t(
                    "Closed — ordering unavailable",
                    "ተዘግቷል — ማዘዝ አይቻልም",
                    "Cufameera — ajajni hin danda'amu",
                  )}
                </span>
                <span className="tabular-nums">
                  {formatCurrency(totalAmount)}
                </span>
              </button>
            ) : checkoutMode ? (
              <button
                type="button"
                onClick={onClose}
                className="flex h-12 w-full items-center justify-between rounded-xl bg-primary px-4 text-sm font-semibold text-on-primary shadow-xs transition-all hover:bg-primary-light active:scale-[0.99]"
              >
                <span className="inline-flex items-center gap-2">
                  <Check className="h-4 w-4" aria-hidden="true" />
                  {t("Done", "ተከናውኗል", "Xumurame")}
                </span>
                <span className="font-bold tabular-nums">
                  {formatCurrency(totalAmount)}
                </span>
              </button>
            ) : (
              <Link
                href="/checkout"
                onClick={onClose}
                className="flex h-12 w-full items-center justify-between rounded-xl bg-primary px-4 text-sm font-semibold text-on-primary shadow-xs transition-all hover:bg-primary-light active:scale-[0.99]"
              >
                <span className="inline-flex items-center gap-2">
                  <ShoppingBag className="h-4 w-4" aria-hidden="true" />
                  {t("Go to checkout", "ወደ መክፈል ይሂዱ", "Gara kaffaltiitti deemaa")}
                </span>
                <span className="inline-flex items-center gap-1.5 font-bold tabular-nums">
                  {formatCurrency(totalAmount)}
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </span>
              </Link>
            )}
          </div>
        )
      }
    >
      {isEmpty ? (
        <div className="flex flex-col items-center justify-center gap-3 py-12 text-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-full bg-surface-container text-on-surface-muted">
            <Utensils className="h-6 w-6" aria-hidden="true" />
          </div>
          <div className="space-y-1">
            <p className="font-display text-lg font-semibold text-on-surface">
              {t("Your cart is empty", "ቅርጫትዎ ባዶ ነው", "Gaariin kee duwwaa jira")}
            </p>
            <p className="mx-auto max-w-xs text-xs leading-relaxed text-on-surface-muted">
              {t(
                "Browse the menu and add a few dishes to get started.",
                "ምናሌውን ይመልከቱና ለመጀመር ጥቂት ምግቦችን ያክሉ።",
                "Menyuu ilaaliitii jalqabuuf nyaatota muraasa dabali.",
              )}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="mt-1 inline-flex h-11 items-center gap-1.5 rounded-lg bg-primary px-4 text-xs font-semibold text-on-primary"
          >
            {t("Browse menu", "ምናሌ ይመልከቱ", "Menyuu ilaali")}
          </button>
        </div>
      ) : (
        <div className="space-y-5">
          <ul className="divide-y divide-outline-variant/50">
            {cart.map((item) => {
              const rawImage =
                item.food.imageUrls?.[0] || item.food.thumbnailUrl || undefined;
              const image = optimizedImageUrl(rawImage, 160);
              return (
                <li key={item.id} className="space-y-2 py-3.5 first:pt-0">
                  <div className="flex items-start gap-3">
                    <div className="relative h-16 w-16 shrink-0 overflow-hidden rounded-xl bg-surface-container-low">
                      {image ? (
                        <Image
                          src={image}
                          alt={t(
                            item.food.name,
                            item.food.nameAm,
                            item.food.nameOm,
                          )}
                          fill
                          sizes="64px"
                          unoptimized={!shouldOptimizeImage(image)}
                          className="object-cover"
                        />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center">
                          <Utensils
                            className="h-5 w-5 text-on-surface-faint"
                            aria-hidden="true"
                          />
                        </div>
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-sm font-semibold leading-snug text-on-surface">
                          {t(
                            item.food.name,
                            item.food.nameAm,
                            item.food.nameOm,
                          )}
                        </p>
                        <button
                          type="button"
                          onClick={() => removeFromCart(item.id)}
                          aria-label={t(
                            "Remove item",
                            "እቃውን አስወግድ",
                            "Meeshaa balleessi",
                          )}
                          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-on-surface-faint transition-colors hover:bg-danger-container hover:text-danger"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>

                      {item.selectedOptions.length > 0 && (
                        <p className="mt-0.5 text-[11px] leading-relaxed text-on-surface-muted">
                          {item.selectedOptions
                            .map((option) =>
                              t(
                                option.optionName,
                                option.optionNameAm,
                                option.optionNameOm,
                              ),
                            )
                            .join(" · ")}
                        </p>
                      )}

                      <div className="mt-1.5 flex items-center justify-between gap-2">
                        <div className="inline-flex items-center rounded-full">
                          <button
                            type="button"
                            onClick={() => updateQuantity(item.id, -1)}
                            aria-label={t(
                              "Decrease quantity",
                              "ቁጥር ቀንስ",
                              "Baay'ina hir'isi",
                            )}
                            className="flex h-11 w-11 items-center justify-center rounded-full text-on-surface-muted transition-colors hover:bg-surface-container hover:text-on-surface active:bg-surface-container-high"
                          >
                            <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                          <span className="min-w-6 text-center text-sm font-bold tabular-nums text-on-surface">
                            {item.quantity}
                          </span>
                          <button
                            type="button"
                            onClick={() => updateQuantity(item.id, 1)}
                            aria-label={t(
                              "Increase quantity",
                              "ቁጥር ጨምር",
                              "Baay'ina dabali",
                            )}
                            className="flex h-11 w-11 items-center justify-center rounded-full text-on-surface-muted transition-colors hover:bg-surface-container hover:text-on-surface active:bg-surface-container-high"
                          >
                            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </div>
                        <span className="text-sm font-bold tabular-nums text-on-surface">
                          {formatCurrency(item.unitPrice * item.quantity)}
                        </span>
                      </div>
                    </div>
                  </div>

                  {(() => {
                    const hasNote = Boolean(item.notes?.trim());
                    const expanded =
                      openNotes[item.id] !== undefined
                        ? openNotes[item.id]
                        : hasNote;
                    if (!expanded) {
                      return hasNote ? (
                        <button
                          type="button"
                          onClick={() =>
                            setOpenNotes((prev) => ({
                              ...prev,
                              [item.id]: true,
                            }))
                          }
                          className="flex min-h-11 w-full items-center gap-1.5 rounded-lg px-1 text-left text-[11px] text-on-surface-muted transition-colors hover:bg-surface-container-low hover:text-on-surface"
                        >
                          <PencilLine className="h-3.5 w-3.5 shrink-0 text-primary" aria-hidden="true" />
                          <span className="truncate">{item.notes}</span>
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() =>
                            setOpenNotes((prev) => ({
                              ...prev,
                              [item.id]: true,
                            }))
                          }
                          className="inline-flex h-11 items-center gap-1.5 rounded-lg px-1 text-[11px] font-semibold text-primary transition-colors hover:text-primary-light"
                        >
                          <MessageSquarePlus className="h-3.5 w-3.5" aria-hidden="true" />
                          {t("Add note", "ማስታወሻ ያክሉ", "Yaadannoo dabali")}
                        </button>
                      );
                    }
                    return (
                      <div className="flex items-center gap-2">
                        <div className="relative min-w-0 flex-1">
                          <label className="block">
                            <span className="sr-only">
                              {t(
                                "Note for this item",
                                "ለዚህ እቃ ማስታወሻ",
                                "Yaadannoo meeshaa kanaaf",
                              )}
                            </span>
                            <input
                              type="text"
                              maxLength={300}
                              value={item.notes ?? ""}
                              onChange={(event) =>
                                updateItemNotes(item.id, event.target.value)
                              }
                              placeholder={t(
                                "Add a note — e.g. no onions",
                                "ማስታወሻ ያክሉ — ለምሳሌ ሽንኩርት አይጨመር",
                                "Yaadannoo dabali — fkn qullubbii hin qabu",
                              )}
                              className="h-11 w-full rounded-lg border border-outline-variant/60 bg-surface-container-lowest px-3 pr-10 text-xs text-on-surface placeholder:text-on-surface-faint focus:border-primary focus:outline-none"
                            />
                          </label>
                          {hasNote && (
                            <button
                              type="button"
                              onClick={() => updateItemNotes(item.id, "")}
                              aria-label={t("Remove note", "ማስታወሻ አስወግድ", "Yaadannoo balleessi")}
                              className="absolute right-0 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full text-on-surface-faint transition-colors hover:text-on-surface"
                            >
                              <X className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setOpenNotes((prev) => ({
                              ...prev,
                              [item.id]: false,
                            }))
                          }
                          className="inline-flex h-11 shrink-0 items-center rounded-lg px-2 text-[11px] font-semibold text-on-surface-muted transition-colors hover:bg-surface-container hover:text-on-surface"
                        >
                          {t("Done", "ተከናውኗል", "Xumurame")}
                        </button>
                      </div>
                    );
                  })()}
                </li>
              );
            })}
          </ul>

          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => setClearConfirmOpen(true)}
              className="inline-flex h-11 items-center gap-1.5 rounded-lg px-2 text-xs font-semibold text-accent transition-colors hover:bg-accent-container/60"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
              {t("Clear cart", "ቅርጫት አጽዳ", "Gaarii haqi")}
            </button>
          </div>

          {/* Totals */}
          <div className="space-y-1.5 border-t border-outline-variant/60 pt-3">
            <div className="flex items-center justify-between text-sm">
              <span className="font-semibold text-on-surface">
                {t("Total", "ጠቅላላ", "Waliigala")}
              </span>
              <span className="font-bold tabular-nums text-on-surface">
                {formatCurrency(totalAmount)}
              </span>
            </div>
            <p className="text-[11px] leading-relaxed text-on-surface-muted">
              {vatNote}
            </p>
          </div>

          {/* Upsell */}
          {upsellFoods.length > 0 && (
            <div className="space-y-2 border-t border-outline-variant/60 pt-4">
              <p className="text-xs font-semibold text-on-surface">
                {t(
                  "Add something extra",
                  "ተጨማሪ ያክሉ",
                  "Dabalata dabali",
                )}
              </p>
              <div className="no-scrollbar -mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
                {upsellFoods.slice(0, 6).map((food) => {
                  const rawImage =
                    food.imageUrls?.[0] || food.thumbnailUrl || undefined;
                  const image = optimizedImageUrl(rawImage, 96);
                  const variable = hasVariablePrice(food);
                  const minimumPrice = getMinimumUnitPrice(food);
                  return (
                    <button
                      key={food.id}
                      type="button"
                      onClick={() => handleUpsell(food)}
                      className="flex w-36 shrink-0 items-center gap-2 rounded-xl border border-outline-variant/70 bg-surface-container-lowest p-1.5 text-left transition-colors hover:border-primary/40 hover:bg-surface-container-low"
                    >
                      <div className="relative h-9 w-9 shrink-0 overflow-hidden rounded-lg bg-surface-container">
                        {image ? (
                          <Image
                            src={image}
                            alt=""
                            fill
                            sizes="36px"
                            unoptimized={!shouldOptimizeImage(image)}
                            className="object-cover"
                          />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center">
                            <Utensils
                              className="h-3.5 w-3.5 text-on-surface-faint"
                              aria-hidden="true"
                            />
                          </div>
                        )}
                      </div>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[11px] font-semibold text-on-surface">
                          {t(food.name, food.nameAm, food.nameOm)}
                        </span>
                        <span className="block text-[10px] font-semibold tabular-nums text-primary">
                          + {variable ? `${t("From", "ከ", "Irraa")} ` : ""}
                          {formatCurrency(minimumPrice)}
                        </span>
                      </span>
                      <Plus
                        className="h-3.5 w-3.5 shrink-0 text-primary"
                        aria-hidden="true"
                      />
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}
    </Sheet>
    <ConfirmDialog
      isOpen={clearConfirmOpen}
      onClose={() => setClearConfirmOpen(false)}
      onConfirm={() => {
        clearCart();
        setOpenNotes({});
        setClearConfirmOpen(false);
      }}
      title={t("Clear cart?", "ቅርጫቱን ያጽዱ?", "Gaarii haquu?")}
      description={t(
        "This removes every item from your cart.",
        "ይህ ሁሉንም እቃዎች ከቅርጫትዎ ያስወግዳል።",
        "Kun meeshaalee hunda gaarii kee keessaa ni haqa.",
      )}
      confirmLabel={t("Clear cart", "ቅርጫት አጽዳ", "Gaarii haqi")}
      cancelLabel={t("Cancel", "ሰርዝ", "Haqi")}
      variant="danger"
    />
    </>
  );
}
