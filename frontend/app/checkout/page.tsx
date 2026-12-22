"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import {
  ArrowLeft,
  ChevronRight,
  Clock,
  Info,
  Minus,
  Plus,
  ShieldCheck,
  ShoppingBag,
  Trash2,
  Utensils,
} from "lucide-react";

import { useCart } from "@/contexts/CartContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { formatCurrency } from "@/lib/format";

export default function CheckoutPage() {
  const { t } = useLanguage();
  const {
    cart,
    totalAmount,
    totalItems,
    updateQuantity,
    removeFromCart,
    tableNumber,
    setTableNumber,
    branchId,
  } = useCart();

  const [editingTable, setEditingTable] = useState(false);
  const [tableInput, setTableInput] = useState(tableNumber);

  const menuHref = branchId ? `/?branchId=${branchId}` : "/";

  const tableNumberValid = useMemo(() => {
    const parsed = Number(tableNumber.trim());
    return Number.isInteger(parsed) && parsed >= 1;
  }, [tableNumber]);

  const handleSaveTable = () => {
    setTableNumber(tableInput.trim());
    setEditingTable(false);
  };

  return (
    <div className="min-h-screen bg-surface text-on-surface pb-24">
      {/* Header */}
      <header className="sticky top-0 z-40 bg-surface/80 backdrop-blur-md border-b border-outline-variant">
        <div className="max-w-xl mx-auto px-4 py-3 flex items-center justify-between">
          <Link
            href={menuHref}
            className="inline-flex items-center gap-2 text-xs font-semibold text-outline hover:text-on-surface"
          >
            <ArrowLeft className="w-4 h-4" />
            {t("Back to Menu", "ወደ ምናሌ ተመለስ")}
          </Link>

          <div className="flex items-center gap-2">
            <ShoppingBag className="w-4 h-4 text-primary" />
            <span className="text-xs font-bold text-on-surface">
              {t("Your Order", "የእርስዎ ትዕዛዝ")}
            </span>
          </div>
        </div>
      </header>

      <main className="max-w-xl mx-auto px-4 py-6 space-y-5">
        {/* Table number */}
        {editingTable ? (
          <div className="bg-surface-container-low border border-outline-variant rounded-2xl p-4 space-y-3">
            <p className="text-xs font-bold">
              {t("Your Table Number", "የጠረጴዛዎ ቁጥር")}
            </p>

            <div className="flex items-center gap-2">
              <input
                autoFocus
                type="number"
                min="1"
                value={tableInput}
                onChange={(event) => setTableInput(event.target.value)}
                placeholder={t("e.g. 7", "ለምሳሌ 7")}
                className="w-full px-3 py-2.5 bg-surface border border-outline-variant rounded-xl text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-primary"
              />

              <button
                type="button"
                onClick={handleSaveTable}
                disabled={
                  !Number.isInteger(Number(tableInput.trim())) ||
                  Number(tableInput.trim()) < 1
                }
                className="shrink-0 px-4 py-2.5 bg-primary text-on-primary rounded-xl text-xs font-bold disabled:opacity-50 transition-all"
              >
                {t("Save", "አስቀምጥ")}
              </button>
            </div>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => {
              setTableInput(tableNumber);
              setEditingTable(true);
            }}
            className="w-full bg-surface-container-low border border-outline-variant rounded-2xl px-4 py-3 flex items-center justify-between text-left"
          >
            <div>
              <p className="text-[10px] uppercase tracking-wider font-bold text-outline">
                {t("Table", "ጠረጴዛ")}
              </p>

              <p className="text-lg font-extrabold text-primary mt-0.5">
                {tableNumberValid ? `#${tableNumber.trim()}` : "—"}
              </p>
            </div>

            <span className="inline-flex items-center gap-1 text-xs font-bold text-primary">
              {t("Change", "ቀይር")}
              <ChevronRight className="w-3.5 h-3.5" />
            </span>
          </button>
        )}

        {/* Coming next phase notice */}
        <div className="rounded-2xl border border-primary/20 bg-primary-container/40 p-4 flex gap-3">
          <ShieldCheck className="w-5 h-5 text-primary shrink-0 mt-0.5" />
          <div className="space-y-1">
            <p className="text-xs font-bold text-on-surface">
              {t(
                "Online ordering & payment verification are coming next.",
                "የመስመር ላይ ማዘዝና የክፍያ ማረጋገጫ በሚቀጥለው ደረጃ ይጨመራሉ።",
              )}
            </p>
            <p className="text-[11px] text-on-surface-muted leading-relaxed">
              {t(
                "You will place your order, transfer payment directly to the branch's Telebirr or CBE account, and submit the transaction reference. The kitchen only starts once payment is verified.",
                "ትዕዛዝዎን ያስቀምጣሉ፣ ክፍያውን በቀጥታ ወደ ቅርንጫፉ ቴሌብር ወይም ሲቢኢ አካውንት ያስተላልፋሉ፣ የግብይት ማጣቀሻውንም ያስገባሉ። ክፍያው ከተረጋገጠ በኋላ ብቻ ወደ ኩሽና ይሄዳል።",
              )}
            </p>
          </div>
        </div>

        {/* Cart items */}
        {cart.length === 0 ? (
          <div className="bg-surface-container-low border border-outline-variant rounded-3xl p-10 text-center space-y-4">
            <div className="w-16 h-16 mx-auto rounded-full bg-surface-container-high flex items-center justify-center">
              <Utensils className="w-7 h-7 text-outline" />
            </div>

            <div>
              <h1 className="text-base font-bold">
                {t("Your cart is empty", "ቅርጫትዎ ባዶ ነው")}
              </h1>

              <p className="text-xs text-outline mt-1 max-w-xs mx-auto leading-relaxed">
                {t(
                  "Browse the menu and add a few dishes to get started.",
                  "እባክዎ ምናሌውን ይዩና አንዳንድ ምግቦችን በመጨመር ይጀምሩ።",
                )}
              </p>
            </div>

            <Link
              href={menuHref}
              className="inline-flex items-center gap-2 px-5 py-3 bg-primary text-on-primary rounded-full text-xs font-bold shadow-sm"
            >
              {t("Browse Menu", "ምናሌ ይመልከቱ")}
              <ChevronRight className="w-4 h-4" />
            </Link>
          </div>
        ) : (
          <>
            {/* Line items */}
            <div className="bg-surface-container-low border border-outline-variant rounded-3xl divide-y divide-outline-variant">
              {cart.map((item) => {
                const image =
                  item.food.imageUrls?.[0] ||
                  item.food.thumbnailUrl ||
                  undefined;
                return (
                  <div key={item.food.id} className="p-4 flex items-center gap-3">
                    {image ? (
                      <Image
                        src={image}
                        alt={item.food.name}
                        width={56}
                        height={56}
                        unoptimized
                        className="w-14 h-14 rounded-2xl object-cover shrink-0"
                      />
                    ) : (
                      <div className="w-14 h-14 rounded-2xl bg-surface-container-high flex items-center justify-center shrink-0">
                        <Utensils className="w-5 h-5 text-outline" />
                      </div>
                    )}

                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-bold truncate">
                        {item.food.name}
                      </p>

                      <p className="text-[11px] text-outline mt-0.5">
                        {formatCurrency(item.food.price)} × {item.quantity}
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        aria-label="Decrease quantity"
                        onClick={() => updateQuantity(item.food.id, -1)}
                        className="w-7 h-7 rounded-full bg-surface-container-high flex items-center justify-center text-outline hover:text-on-surface transition-colors"
                      >
                        <Minus className="w-3.5 h-3.5" />
                      </button>

                      <span className="w-7 text-center text-sm font-bold">
                        {item.quantity}
                      </span>

                      <button
                        type="button"
                        aria-label="Increase quantity"
                        onClick={() => updateQuantity(item.food.id, 1)}
                        className="w-7 h-7 rounded-full bg-primary/10 text-primary flex items-center justify-center hover:bg-primary/20 transition-colors"
                      >
                        <Plus className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    <div className="flex flex-col items-end gap-1.5">
                      <span className="text-sm font-extrabold text-primary">
                        {formatCurrency(item.food.price * item.quantity)}
                      </span>

                      <button
                        type="button"
                        aria-label="Remove item"
                        onClick={() => removeFromCart(item.food.id)}
                        className="text-outline hover:text-red-500 transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Summary */}
            <div className="bg-surface-container-low border border-outline-variant rounded-2xl p-4 space-y-2 text-sm">
              <div className="flex items-center justify-between text-on-surface-muted">
                <span>
                  {t("Subtotal", "ድምር")} · {totalItems}{" "}
                  {t(totalItems === 1 ? "item" : "items", "እቃዎች")}
                </span>
                <span className="font-semibold text-on-surface">
                  {formatCurrency(totalAmount)}
                </span>
              </div>
              <div className="flex items-start gap-2 border-t border-outline-variant/40 pt-2 text-[11px] text-on-surface-faint leading-relaxed">
                <Info className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                <span>
                  {t(
                    "Prices include 15% VAT. Delivery fee, if any, is shown at the payment step.",
                    "ዋጋዎች 15% ተጨማሪ እሴት ታክስን ያካትታሉ። የማድረሻ ክፍያ ካለ በክፍያ ደረጃ ይታያል።",
                  )}
                </span>
              </div>
              <div className="flex items-center justify-between border-t border-outline-variant/40 pt-2">
                <span className="font-black text-on-surface">
                  {t("Total", "ጠቅላላ")}
                </span>
                <span className="font-black text-xl text-primary">
                  {formatCurrency(totalAmount)}
                </span>
              </div>
            </div>

            {/* Disabled checkout CTA */}
            <div className="space-y-2">
              <button
                type="button"
                disabled
                className="w-full inline-flex items-center justify-center gap-2 px-5 py-3.5 bg-primary text-on-primary rounded-full text-sm font-bold opacity-50 cursor-not-allowed"
              >
                <Clock className="w-4 h-4" />
                {t("Checkout opens in the next phase", "ክፍያ በሚቀጥለው ደረጃ ይከፈታል")}
              </button>
              <p className="text-[11px] text-center text-on-surface-faint">
                {t(
                  "Your cart is saved on this device.",
                  "ቅርጫትዎ በዚህ መሣሪያ ላይ ተቀምጧል።",
                )}
              </p>
            </div>
          </>
        )}
      </main>
    </div>
  );
}
