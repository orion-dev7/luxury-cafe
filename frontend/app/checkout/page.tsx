"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  ChevronRight,
  Loader2,
  Minus,
  Plus,
  ReceiptText,
  ShoppingBag,
  Trash2,
  Utensils,
  Tag,
} from "lucide-react";

import { useCart } from "@/contexts/CartContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { publicApi } from "@/lib/api/public";
import { formatCurrency } from "@/lib/format";

// Demo promo codes — client-side display discount (backend promo support is out of scope here)
const PROMO_CODES: Record<string, number> = {
  SAVE10: 0.1,
  DORO15: 0.15,
};

export default function CheckoutPage() {
  const router = useRouter();
  const { t } = useLanguage();
  const {
    cart,
    totalAmount,
    totalItems,
    updateQuantity,
    removeFromCart,
    clearCart,
    tableNumber,
    setTableNumber,
    branchId,
    draftOrderId,
    setDraftOrder,
  } = useCart();

  const [customerName, setCustomerName] = useState("");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [editingTable, setEditingTable] = useState(false);
  const [tableInput, setTableInput] = useState(tableNumber);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [taxRate, setTaxRate] = useState(0);

  // Promo code state
  const [promoInput, setPromoInput] = useState("");
  const [activePromo, setActivePromo] = useState<number | null>(null);
  const [promoError, setPromoError] = useState<string | null>(null);

  // Load the branch tax rate for the order summary breakdown
  useEffect(() => {
    publicApi
      .getRestaurant(branchId)
      .then((settings) => setTaxRate(settings?.taxRate ?? 0))
      .catch(() => setTaxRate(0));
  }, [branchId]);

  const tableNumberValid = useMemo(() => {
    const parsed = Number(tableNumber.trim());
    return Number.isInteger(parsed) && parsed >= 1;
  }, [tableNumber]);

  const canSubmit =
    !submitting && cart.length > 0 && tableNumberValid;

  const subtotal = totalAmount;
  const discount = activePromo
    ? Math.round(subtotal * activePromo * 100) / 100
    : 0;
  const taxable = Math.max(0, subtotal - discount);
  const tax = Math.round(taxable * (taxRate / 100) * 100) / 100;
  const total = Math.max(0, taxable + tax);

  const handleSaveTable = () => {
    setTableNumber(tableInput.trim());
    setEditingTable(false);
  };

  const handleApplyPromo = () => {
    const code = promoInput.trim().toUpperCase();
    if (!code) return;
    if (PROMO_CODES[code]) {
      setActivePromo(PROMO_CODES[code]);
      setPromoError(null);
    } else {
      setActivePromo(null);
      setPromoError(
        t("Invalid promo code.", "የቅናሽ ኮዱ የተሳሳተ ነው።"),
      );
    }
  };

  const handlePlaceOrder = async () => {
    if (!canSubmit || !tableNumberValid) return;
    setSubmitting(true);
    setError(null);

    try {
      const order = await publicApi.submitDraftOrder({
        tableNumber: Number(tableNumber.trim()),
        branchId: branchId || undefined,
        customerName: customerName.trim() || undefined,
        phoneNumber: phoneNumber.trim() || undefined,
        items: cart.map((item) => ({
          foodId: item.food.id,
          quantity: item.quantity,
        })),
      });

      setDraftOrder(order.id, order.trackingCode ?? "");
      clearCart();
      router.push(`/order/${order.id}`);
    } catch (err) {
      console.error("Failed to place order:", err);
      setError(
        t(
          "Could not place your order. Please check the table number and try again.",
          "ትዕዛዝዎን ማስቀመጥ አልተቻለም። እባክዎ የጠረጴዛ ቁጥርዎን ያረጋግጡና እንደገና ይሞክሩ።",
        ),
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-surface text-on-surface pb-24">
      {/* Header */}
      <header className="sticky top-0 z-40 bg-surface/80 backdrop-blur-md border-b border-outline-variant">
        <div className="max-w-xl mx-auto px-4 py-3 flex items-center justify-between">
          <Link
            href="/"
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
                disabled={!Number.isInteger(Number(tableInput.trim())) || Number(tableInput.trim()) < 1}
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

        {!tableNumberValid && (
          <p className="text-[11px] font-semibold text-amber-600 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2 text-center">
            {t(
              "Please enter your table number to place an order.",
              "ትዕዛዝ ለማስቀመጥ እባክዎ የጠረጴዛዎን ቁጥር ያስገቡ።",
            )}
          </p>
        )}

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
              href="/"
              className="inline-flex items-center gap-2 px-5 py-3 bg-primary text-on-primary rounded-full text-xs font-bold shadow-sm"
            >
              {t("Browse Menu", "ምናሌ ይመልከቱ")}
              <ChevronRight className="w-4 h-4" />
            </Link>

            {draftOrderId && (
              <Link
                href={`/order/${draftOrderId}`}
                className="block pt-2 text-xs font-bold text-primary"
              >
                {t("Track my current order", "የአሁኑን ትዕዛዝ ተከታተል")}
                <ArrowRight className="w-3.5 h-3.5" />
              </Link>
            )}
          </div>
        ) : (
          <div className="space-y-3">
            {/* Line items */}
            <div className="bg-surface-container-low border border-outline-variant rounded-3xl divide-y divide-outline-variant">
              {cart.map((item) => (
                <div
                  key={item.food.id}
                  className="p-4 flex items-center gap-3"
                >
                  {item.food.imageUrl ? (
                    <Image
                      src={item.food.imageUrl}
                      alt={item.food.name}
                      width={56}
                      height={56}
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
              ))}
            </div>

            {/* Optional customer details */}
            <div className="bg-surface-container-low border border-outline-variant rounded-2xl p-4 space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] uppercase tracking-wider font-bold text-outline mb-1.5">
                    {t("Name (optional)", "ስም (አማራጭ)")}
                  </label>

                  <input
                    type="text"
                    value={customerName}
                    onChange={(event) => setCustomerName(event.target.value)}
                    placeholder={t("Your name", "ስምዎ")}
                    className="w-full px-3 py-2.5 bg-surface border border-outline-variant rounded-xl text-xs font-medium focus:outline-none focus:ring-2 focus:ring-primary"
                  />
                </div>

                <div>
                  <label className="block text-[10px] uppercase tracking-wider font-bold text-outline mb-1.5">
                    {t("Phone (optional)", "ስልክ (አማራጭ)")}
                  </label>

                  <input
                    type="tel"
                    value={phoneNumber}
                    onChange={(event) => setPhoneNumber(event.target.value)}
                    placeholder={t("09...", "09...")}
                    className="w-full px-3 py-2.5 bg-surface border border-outline-variant rounded-xl text-xs font-medium focus:outline-none focus:ring-2 focus:ring-primary"
                  />
                </div>
              </div>
            </div>

            {/* Promo code + Order summary */}
            <div className="bg-surface-container-low border border-outline-variant rounded-2xl p-4 space-y-3">
              {/* Promo code */}
              <div>
                <label className="block text-[10px] uppercase tracking-wider font-bold text-outline mb-1.5 flex items-center gap-1.5">
                  <Tag className="w-3.5 h-3.5" />
                  {t("Promo code", "የቅናሽ ኮድ")}
                </label>

                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    value={promoInput}
                    onChange={(event) => {
                      setPromoInput(event.target.value);
                      setPromoError(null);
                    }}
                    placeholder={t("e.g. SAVE10", "ለምሳሌ SAVE10")}
                    className="w-full px-3 py-2.5 bg-surface border border-outline-variant rounded-xl text-xs font-medium uppercase tracking-wide focus:outline-none focus:ring-2 focus:ring-primary"
                  />

                  <button
                    type="button"
                    onClick={handleApplyPromo}
                    className="shrink-0 px-4 py-2.5 bg-accent text-accent-container rounded-xl text-xs font-bold hover:opacity-90 transition-all"
                  >
                    {t("Apply", "ተግብር")}
                  </button>
                </div>

                {activePromo && (
                  <p className="text-[11px] font-bold text-success mt-1.5">
                    {t(
                      `Discount ${Math.round(activePromo * 100)}% applied!`,
                      `የ${Math.round(activePromo * 100)}% ቅናሽ ተተግብሯል!`,
                    )}
                  </p>
                )}
                {promoError && (
                  <p className="text-[11px] font-bold text-danger mt-1.5">
                    {promoError}
                  </p>
                )}
              </div>

              {/* Summary breakdown */}
              <div className="border-t border-outline-variant/40 pt-3 space-y-2 text-sm">
                <div className="flex items-center justify-between text-on-surface-muted">
                  <span>
                    {t("Subtotal", "ድምር")} ({totalItems}{" "}
                    {t("items", "እቃዎች")})
                  </span>
                  <span className="font-semibold text-on-surface">
                    {formatCurrency(subtotal)}
                  </span>
                </div>

                {discount > 0 && (
                  <div className="flex items-center justify-between text-success">
                    <span>{t("Discount", "ቅናሽ")}</span>
                    <span className="font-semibold">
                      −{formatCurrency(discount)}
                    </span>
                  </div>
                )}

                <div className="flex items-center justify-between text-on-surface-muted">
                  <span>
                    {t("Tax", "ቀረጥ")} ({taxRate}%)
                  </span>
                  <span className="font-semibold text-on-surface">
                    {formatCurrency(tax)}
                  </span>
                </div>

                <div className="flex items-center justify-between border-t border-outline-variant/40 pt-2">
                  <span className="font-black text-on-surface">
                    {t("Total", "ጠቅላላ")}
                  </span>
                  <span className="font-black text-xl text-primary">
                    {formatCurrency(total)}
                  </span>
                </div>
              </div>
            </div>

            {error && (
              <p className="text-xs font-semibold text-red-600 bg-red-50 border border-red-200 rounded-xl px-3 py-2.5 text-center">
                {error}
              </p>
            )}
          </div>
        )}
      </main>

      {/* Order summary bar */}
      {cart.length > 0 && (
        <div className="fixed bottom-0 left-0 right-0 z-40 bg-surface/95 backdrop-blur-md border-t border-outline-variant">
          <div className="max-w-xl mx-auto px-4 py-3 flex items-center gap-3">
            <div className="flex-1">
              <p className="text-[10px] uppercase tracking-wider font-bold text-outline">
                {t("Total", "ጠቅላላ")} · {totalItems} {t("items", "እቃዎች")}
              </p>

              <p className="text-lg font-extrabold text-primary">
                {formatCurrency(total)}
              </p>
            </div>

            <button
              type="button"
              disabled={!canSubmit}
              onClick={handlePlaceOrder}
              className="inline-flex items-center justify-center gap-2 px-5 py-3.5 bg-primary text-on-primary rounded-full text-sm font-bold shadow-lg disabled:opacity-50 disabled:cursor-not-allowed transition-all active:scale-98 hover:opacity-95"
            >
              {submitting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <ReceiptText className="w-4 h-4" />
              )}
              <span>
                {submitting
                  ? t("Placing...", "በመላክ ላይ...")
                  : t("Place Order", "ትዕዛዝ አስቀምጥ")}
              </span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}