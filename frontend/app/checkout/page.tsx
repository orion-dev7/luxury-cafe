"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { useMutation, useQuery } from "@tanstack/react-query";
import {
  AlertCircle,
  ArrowLeft,
  ChevronRight,
  Clock,
  Info,
  Minus,
  Phone,
  Plus,
  ShieldCheck,
  ShoppingBag,
  Trash2,
  Truck,
  User,
  Utensils,
} from "lucide-react";

import { useCart } from "@/contexts/CartContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { publicApi, type CreateOrderInput } from "@/lib/api/public";
import type { OrderType } from "@/types";
import { formatCurrency } from "@/lib/format";
import { optimizedImageUrl, shouldOptimizeImage } from "@/lib/cloudinary";
import { LoadingSpinner } from "@/components/shared/LoadingSpinner";

function generateRequestId(): string {
  if (
    typeof crypto !== "undefined" &&
    typeof crypto.randomUUID === "function"
  ) {
    return crypto.randomUUID();
  }
  return `req-${Date.now().toString(36)}-${Math.random()
    .toString(36)
    .slice(2, 12)}`;
}

function phoneDigits(value: string): string {
  return value.replace(/\D/g, "");
}

export default function CheckoutPage() {
  const router = useRouter();
  const { t } = useLanguage();
  const {
    cart,
    totalItems,
    updateQuantity,
    removeFromCart,
    updateItemNotes,
    clearCart,
    tableNumber,
    setTableNumber,
    tableToken,
    setTableToken,
    branchId,
  } = useCart();

  const [customerName, setCustomerName] = useState("");
  const [customerPhone, setCustomerPhone] = useState("");
  const [orderType, setOrderType] = useState<OrderType>("PICKUP");
  const [orderTypeTouched, setOrderTypeTouched] = useState(false);
  const [deliveryZoneName, setDeliveryZoneName] = useState("");
  const [deliveryLine1, setDeliveryLine1] = useState("");
  const [deliveryLandmark, setDeliveryLandmark] = useState("");
  const [orderNote, setOrderNote] = useState("");
  const [formError, setFormError] = useState<string | null>(null);

  const requestIdRef = useRef<string | null>(null);
  const submittingRef = useRef(false);

  const branchQuery = useQuery({
    queryKey: ["checkoutBranch", branchId],
    queryFn: () => publicApi.getRestaurant(branchId),
    enabled: Boolean(branchId),
    staleTime: 60_000,
  });
  const branch = branchQuery.data;
  const menuHref = branch?.slug
    ? `/b/${branch.slug}`
    : branchId
      ? `/?branchId=${branchId}`
      : "/";

  // Default to dine-in when the customer arrived from a table QR.
  useEffect(() => {
    if (!orderTypeTouched && tableNumber) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setOrderType("DINE_IN");
    }
  }, [tableNumber, orderTypeTouched]);

  const activeZones = useMemo(
    () =>
      (branch?.deliveryZones ?? []).filter((zone) => zone.isActive !== false),
    [branch?.deliveryZones],
  );
  const selectedZone = activeZones.find(
    (zone) => zone.name === deliveryZoneName,
  );

  const tableNumberValid = useMemo(() => {
    const parsed = Number(tableNumber.trim());
    return Number.isInteger(parsed) && parsed >= 1;
  }, [tableNumber]);

  const phoneValid =
    phoneDigits(customerPhone).length >= 9 &&
    phoneDigits(customerPhone).length <= 13;
  const nameValid = customerName.trim().length >= 2;
  const branchClosed =
    Boolean(branch) &&
    (branch?.isOpen === false || branch?.isAcceptingOrders === false);

  const quoteItems = useMemo(
    () =>
      cart.map((item) => ({
        foodId: item.food.id,
        quantity: item.quantity,
        notes: item.notes?.trim() ? item.notes.trim() : undefined,
        selectedOptionIds: item.selectedOptions.map((option) => option.optionId),
      })),
    [cart],
  );
  const quoteKey = quoteItems
    .map(
      (item) =>
        `${item.foodId}:${item.quantity}:${(item.selectedOptionIds ?? []).join(",")}`,
    )
    .join("|");

  const quoteEnabled =
    Boolean(branchId) &&
    cart.length > 0 &&
    (orderType !== "DELIVERY" || Boolean(deliveryZoneName));

  const quoteQuery = useQuery({
    queryKey: [
      "orderQuote",
      branchId,
      orderType,
      orderType === "DELIVERY" ? deliveryZoneName : "",
      quoteKey,
    ],
    queryFn: () =>
      publicApi.quoteOrder({
        branchId,
        orderType,
        deliveryZoneName:
          orderType === "DELIVERY" ? deliveryZoneName : undefined,
        items: quoteItems,
      }),
    enabled: quoteEnabled,
    retry: false,
    staleTime: 10_000,
  });

  const quote = quoteQuery.data;
  const quoteError =
    quoteQuery.error instanceof Error
      ? quoteQuery.error.message
      : quoteQuery.isError
        ? t("Could not calculate the total. Please try again.", "ድምሩን ማስላት አልተቻለም። እባክዎ እንደገና ይሞክሩ።", "Waliigala shallaguu hin dandeenye. Maaloo irra deebi'ii yaali.")
        : null;

  // Any change to the order payload starts a fresh idempotency key, while a
  // retry of the exact same checkout reuses the key (double-click safe).
  const payloadSignature = useMemo(
    () =>
      JSON.stringify({
        branchId,
        orderType,
        tableToken: orderType === "DINE_IN" ? tableToken : "",
        tableNumber: orderType === "DINE_IN" ? tableNumber.trim() : "",
        deliveryZoneName:
          orderType === "DELIVERY" ? deliveryZoneName : "",
        deliveryLine1: orderType === "DELIVERY" ? deliveryLine1.trim() : "",
        deliveryLandmark:
          orderType === "DELIVERY" ? deliveryLandmark.trim() : "",
        customerName: customerName.trim(),
        customerPhone: customerPhone.trim(),
        orderNote: orderNote.trim(),
        items: cart.map((item) => [
          item.lineKey,
          item.food.id,
          item.quantity,
          (item.notes ?? "").trim(),
          item.selectedOptions.map((option) => option.optionId),
        ]),
      }),
    [
      branchId,
      orderType,
      tableToken,
      tableNumber,
      deliveryZoneName,
      deliveryLine1,
      deliveryLandmark,
      customerName,
      customerPhone,
      orderNote,
      cart,
    ],
  );

  useEffect(() => {
    requestIdRef.current = null;
  }, [payloadSignature]);

  const createOrderMutation = useMutation({
    mutationFn: (input: CreateOrderInput) => publicApi.createOrder(input),
    onSuccess: (order) => {
      clearCart();
      requestIdRef.current = null;
      router.push(`/order/${order.publicToken}`);
    },
    onError: (error: Error) => {
      setFormError(
        error.message || t("Could not place the order. Please try again.", "ትዕዛዙን ማድረግ አልተቻለም። እባክዎ እንደገና ይሞክሩ።", "Ajaja kennuu hin dandeenye. Maaloo irra deebi'ii yaali."),
      );
    },
  });

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (submittingRef.current || createOrderMutation.isPending) return;
    setFormError(null);

    if (!branchId) {
      setFormError(
        t("Choose a branch from the menu before checking out.", "እባክዎ ከመክፈልዎ በፊት ከምናሌው ቅርንጫፍ ይምረጡ።", "Osoo hin kaffalin dura menyuu irraa damee filadhu."),
      );
      return;
    }
    if (!nameValid) {
      setFormError(t("Please enter your name.", "እባክዎ ስምዎን ያስገቡ።", "Maaloo maqaa kee galchi."));
      return;
    }
    if (!phoneValid) {
      setFormError(
        t("Please enter a valid phone number (e.g. +251 911 234 567).", "እባክዎ ትክክለኛ የስልክ ቁጥር ያስገቡ (ለምሳሌ +251 911 234 567)።", "Maaloo lakkoofsa bilbilaa sirrii galchi (fakkeenyaaf +251 911 234 567)."),
      );
      return;
    }
    if (orderType === "DINE_IN" && !tableToken && !tableNumberValid) {
      setFormError(
        t("Enter your table number or scan the table QR code.", "የጠረጴዛ ቁጥርዎን ያስገቡ ወይም የጠረጴዛ QR ኮድ ይቃኙ።", "Lakkoofsa minjaa kee galchi ykn QR koodii minjaa scan godhi."),
      );
      return;
    }
    if (orderType === "DELIVERY") {
      if (!branch?.deliveryEnabled) {
        setFormError(
          t("Delivery is not available at this branch.", "በዚህ ቅርንጫፍ ማድረስ አይገኝም።", "Damee kana irratti geessuun hin argamu."),
        );
        return;
      }
      if (!deliveryZoneName) {
        setFormError(
          t("Choose a delivery zone.", "የማድረሻ ዞን ይምረጡ።", "Zoonii geessuu filadhu."),
        );
        return;
      }
      if (deliveryLine1.trim().length < 5) {
        setFormError(
          t("Enter your delivery address.", "የማድረሻ አድራሻዎን ያስገቡ።", "Teessoo geessuu kee galchi."),
        );
        return;
      }
    }
    if (!quote || quoteQuery.isError || quoteQuery.isFetching) {
      setFormError(
        quoteError ||
          t("Wait for the total to be calculated before continuing.", "ከመቀጠልዎ በፊት ጠቅላላው እስኪሰላ ይጠብቁ።", "Osoo hin itti fufin dura waliigalli akka shallagamu eegi."),
      );
      return;
    }

    if (!requestIdRef.current) {
      requestIdRef.current = generateRequestId();
    }

    const payload: CreateOrderInput = {
      branchId,
      orderType,
      customerName: customerName.trim(),
      customerPhone: customerPhone.trim(),
      items: quoteItems,
      notes: orderNote.trim() || undefined,
      clientRequestId: requestIdRef.current,
    };

    if (orderType === "DINE_IN") {
      if (tableToken) payload.tableToken = tableToken;
      if (tableNumberValid) payload.tableNumber = Number(tableNumber.trim());
    }

    if (orderType === "DELIVERY") {
      payload.deliveryZoneName = deliveryZoneName;
      payload.deliveryAddress = {
        line1: deliveryLine1.trim(),
        landmark: deliveryLandmark.trim() || undefined,
        phone: customerPhone.trim(),
      };
    }

    submittingRef.current = true;
    createOrderMutation.mutate(payload, {
      onSettled: () => {
        submittingRef.current = false;
      },
    });
  };

  const selectOrderType = (value: OrderType) => {
    setOrderTypeTouched(true);
    setOrderType(value);
    setFormError(null);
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
            {t("Back to Menu", "ወደ ምናሌ ተመለስ", "Gara Menyuu Deebi'i")}
          </Link>

          <div className="flex items-center gap-2">
            <ShoppingBag className="w-4 h-4 text-primary" />
            <span className="text-xs font-bold text-on-surface">
              {t("Your Order", "የእርስዎ ትዕዛዝ", "Ajaja Kee")}
            </span>
          </div>
        </div>
      </header>

      <main className="max-w-xl mx-auto px-4 py-6 space-y-5">
        {cart.length === 0 ? (
          <div className="bg-surface-container-low border border-outline-variant rounded-3xl p-10 text-center space-y-4">
            <div className="w-16 h-16 mx-auto rounded-full bg-surface-container-high flex items-center justify-center">
              <Utensils className="w-7 h-7 text-outline" />
            </div>

            <div>
              <h1 className="text-base font-bold">
                {t("Your cart is empty", "ቅርጫትዎ ባዶ ነው", "Gaariin kee duwwaa jira")}
              </h1>

              <p className="text-xs text-outline mt-1 max-w-xs mx-auto leading-relaxed">
                {t("Browse the menu and add a few dishes to get started.", "እባክዎ ምናሌውን ይዩና አንዳንድ ምግቦችን በመጨመር ይጀምሩ።", "Menyuu ilaaliitii jalqabuuf nyaatota muraasa dabali.")}
              </p>
            </div>

            <Link
              href={menuHref}
              className="inline-flex items-center gap-2 px-5 py-3 bg-primary text-on-primary rounded-full text-xs font-bold shadow-sm"
            >
              {t("Browse Menu", "ምናሌ ይመልከቱ", "Menyuu Ilaali")}
              <ChevronRight className="w-4 h-4" />
            </Link>
          </div>
        ) : !branchId ? (
          <div className="bg-surface-container-low border border-outline-variant rounded-3xl p-8 text-center space-y-3">
            <h1 className="text-base font-bold">
              {t("Choose a branch first", "መጀመሪያ ቅርንጫፍ ይምረጡ", "Duraan damee filadhu")}
            </h1>
            <p className="text-xs text-outline leading-relaxed">
              {t("Open a branch menu so we know which kitchen prepares your order.", "ትዕዛዝዎን የሚያዘጋጀውን ኩሽና እንድናውቅ የቅርንጫፍ ምናሌ ይክፈቱ።", "Ajajni kee kushina kam akka qopheessu beekuuf menyuu damee bani.")}
            </p>
            <Link
              href="/"
              className="inline-flex items-center gap-2 rounded-full bg-primary px-5 py-2.5 text-xs font-bold text-on-primary"
            >
              {t("Choose a Branch", "ቅርንጫፍ ይምረጡ", "Damee Filadhu")}
              <ChevronRight className="w-4 h-4" />
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-5" noValidate>
            {branchClosed && (
              <div className="rounded-2xl border border-warning/30 bg-warning/10 p-4 flex gap-3">
                <Clock className="w-5 h-5 text-warning shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <p className="text-xs font-bold text-on-surface">
                    {t("This branch is not accepting orders right now.", "ይህ ቅርንጫፍ አሁን ትዕዛዝ አይቀበልም።", "Dameen kun yeroo ammaa ajajawwan hin fudhatu.")}
                  </p>
                  <p className="text-[11px] text-on-surface-muted leading-relaxed">
                    {t("You can still build your cart, but orders can only be placed once the branch reopens.", "ቅርጫትዎን መሙላት ይችላሉ፣ ነገር ግን ቅርንጫፉ እስኪከፈት ድረስ ትዕዛዝ ማስቀመጥ አይቻልም።", "Ammallee gaarii kee guutuu dandeessa, garuu dameen yeroo irra deebi'ee banamu qofa ajaja kennuu dandeessa.")}
                  </p>
                </div>
              </div>
            )}

            {/* Order type */}
            <section className="bg-surface-container-low border border-outline-variant rounded-3xl p-4 space-y-3">
              <p className="text-[10px] uppercase tracking-wider font-bold text-outline">
                {t("How would you like your order?", "ትዕዛዝዎን እንዴት ይፈልጋሉ?", "Ajaja kee akkamitti barbaadda?")}
              </p>
              <div className="grid grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => selectOrderType("DINE_IN")}
                  className={`flex flex-col items-center gap-1.5 rounded-2xl border px-2 py-3 text-[11px] font-bold transition-all ${
                    orderType === "DINE_IN"
                      ? "border-primary bg-primary-container/50 text-primary"
                      : "border-outline-variant text-on-surface-muted hover:border-primary/40"
                  }`}
                >
                  <Utensils className="w-4 h-4" />
                  {t("Dine-in", "በቦታው", "Asitti Nyaachuu")}
                </button>
                <button
                  type="button"
                  onClick={() => selectOrderType("PICKUP")}
                  className={`flex flex-col items-center gap-1.5 rounded-2xl border px-2 py-3 text-[11px] font-bold transition-all ${
                    orderType === "PICKUP"
                      ? "border-primary bg-primary-container/50 text-primary"
                      : "border-outline-variant text-on-surface-muted hover:border-primary/40"
                  }`}
                >
                  <ShoppingBag className="w-4 h-4" />
                  {t("Pickup", "መውሰድ", "Fudhachuu")}
                </button>
                <button
                  type="button"
                  disabled={!branch?.deliveryEnabled}
                  onClick={() => selectOrderType("DELIVERY")}
                  className={`flex flex-col items-center gap-1.5 rounded-2xl border px-2 py-3 text-[11px] font-bold transition-all disabled:opacity-40 disabled:cursor-not-allowed ${
                    orderType === "DELIVERY"
                      ? "border-primary bg-primary-container/50 text-primary"
                      : "border-outline-variant text-on-surface-muted hover:border-primary/40"
                  }`}
                >
                  <Truck className="w-4 h-4" />
                  {t("Delivery", "ማድረስ", "Geessuu")}
                </button>
              </div>

              {orderType === "DINE_IN" && (
                <div className="space-y-2 pt-1">
                  <label
                    htmlFor="checkout-table"
                    className="block text-xs font-semibold text-on-surface"
                  >
                    {t("Table number", "የጠረጴዛ ቁጥር", "Lakkoofsa Minjaa")}
                  </label>
                  <input
                    id="checkout-table"
                    type="number"
                    min="1"
                    inputMode="numeric"
                    value={tableNumber}
                    onChange={(event) => {
                      setTableNumber(event.target.value);
                      if (tableToken) setTableToken("");
                    }}
                    placeholder={t("e.g. 7", "ለምሳሌ 7", "fkn 7")}
                    className="w-full px-3 py-2.5 bg-surface border border-outline-variant rounded-xl text-sm font-semibold focus:outline-none focus:ring-2 focus:ring-primary"
                  />
                  {tableToken && tableNumberValid ? (
                    <p className="text-[11px] text-success font-semibold">
                      {t("Table confirmed from the QR code you scanned.", "ጠረጴዛው ከቃኙት QR ኮድ ተረጋግጧል።", "Minjaan QR koodii scan goote irraa mirkanaa'eera.")}
                    </p>
                  ) : (
                    <p className="text-[11px] text-on-surface-faint">
                      {t("Scan your table's QR code to fill this automatically, or enter the number printed on your table.", "ይህን በራስ-ሰር ለመሙላት የጠረጴዛዎን QR ኮድ ይቃኙ፣ ወይም በጠረጴዛዎ ላይ የተጻፈውን ቁጥር ያስገቡ።", "Kana ofumaan guutuuf QR koodii minjaa kee scan godhi, ykn lakkoofsa minjaa kee irratti maxxanfame galchi.")}
                    </p>
                  )}
                </div>
              )}

              {orderType === "DELIVERY" && (
                <div className="space-y-3 pt-1">
                  {branch && !branch.deliveryEnabled ? (
                    <div className="rounded-xl border border-warning/30 bg-warning/10 px-3 py-2.5 text-[11px] text-on-surface-muted">
                      {t("This branch does not offer delivery. Choose pickup or dine-in instead.", "ይህ ቅርንጫፍ ማድረስ አይሰጥም። በምትኩ መውሰድ ወይም በቦታው ይምረጡ።", "Dameen kun geessuu hin kennu. Bakka sanaa fudhachuu ykn asitti nyaachuu filadhu.")}
                    </div>
                  ) : activeZones.length === 0 ? (
                    <div className="rounded-xl border border-warning/30 bg-warning/10 px-3 py-2.5 text-[11px] text-on-surface-muted">
                      {t("Delivery zones are not configured for this branch yet. Choose pickup or dine-in instead.", "ለዚህ ቅርንጫፍ የማድረሻ ዞኖች ገና አልተዋቀሩም። በምትኩ መውሰድ ወይም በቦታው ይምረጡ።", "Damee kanaaf zoonota geessuu amma hin qindaa'in. Bakka sanaa fudhachuu ykn asitti nyaachuu filadhu.")}
                    </div>
                  ) : (
                    <>
                      <div>
                        <label
                          htmlFor="delivery-zone"
                          className="block text-xs font-semibold text-on-surface mb-1"
                        >
                          {t("Delivery zone", "የማድረሻ ዞን", "Zoonii geessuu")}
                        </label>
                        <select
                          id="delivery-zone"
                          value={deliveryZoneName}
                          onChange={(event) => {
                            setDeliveryZoneName(event.target.value);
                            setFormError(null);
                          }}
                          className="w-full rounded-xl border border-outline-variant bg-surface px-3 py-2.5 text-sm font-semibold text-on-surface focus:border-primary focus:outline-none"
                        >
                          <option value="">
                            {t("Choose your zone", "ዞንዎን ይምረጡ", "Zoonii kee filadhu")}
                          </option>
                          {activeZones.map((zone) => (
                            <option key={zone.name} value={zone.name}>
                              {zone.name} — {formatCurrency(zone.fee)}
                              {zone.minOrder > 0
                                ? ` · ${t("min", "ዝቅተኛ", "daq")} ${formatCurrency(zone.minOrder)}`
                                : ""}
                            </option>
                          ))}
                        </select>
                      </div>

                      {selectedZone && (
                        <p className="text-[11px] text-on-surface-muted flex items-start gap-1.5">
                          <Info className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                          {t(
                            "Delivery fee",
                            "የማድረሻ ክፍያ",
                            "Kaffaltii Geessuu",
                          )}{" "}
                          <span className="font-semibold tabular-nums">
                            {formatCurrency(selectedZone.fee)}
                          </span>{" "}
                          · {t(
                            "Minimum items subtotal",
                            "ዝቅተኛ የእቃ ድምር",
                            "Ida'ama meeshaalee gadi aanaa",
                          )}{" "}
                          <span className="font-semibold tabular-nums">
                            {formatCurrency(selectedZone.minOrder || 0)}
                          </span>
                        </p>
                      )}

                      {branch?.deliveryHours && (
                        <p className="text-[11px] text-on-surface-muted flex items-center gap-1.5">
                          <Clock className="w-3.5 h-3.5" />
                          {t("Delivery hours", "የማድረሻ ሰዓታት", "Sa'aatii geessuu")}:{" "}
                          {branch.deliveryHours}
                        </p>
                      )}

                      <div>
                        <label
                          htmlFor="delivery-line1"
                          className="block text-xs font-semibold text-on-surface mb-1"
                        >
                          {t("Delivery address", "የማድረሻ አድራሻ", "Teessoo geessuu")}
                        </label>
                        <textarea
                          id="delivery-line1"
                          rows={2}
                          maxLength={300}
                          value={deliveryLine1}
                          onChange={(event) => {
                            setDeliveryLine1(event.target.value);
                            setFormError(null);
                          }}
                          placeholder={t("House number, street, area…", "የቤት ቁጥር፣ መንገድ፣ አካባቢ…", "Lakkoofsa Manaa, daandii, naannoo…")}
                          className="w-full rounded-xl border border-outline-variant bg-surface px-3 py-2.5 text-sm text-on-surface focus:border-primary focus:outline-none"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="delivery-landmark"
                          className="block text-xs font-semibold text-on-surface mb-1"
                        >
                          {t("Landmark (optional)", "መለያ ምልክት (አማራጭ)", "Mallattoo iddoo (filannoo)")}
                        </label>
                        <input
                          id="delivery-landmark"
                          maxLength={200}
                          value={deliveryLandmark}
                          onChange={(event) =>
                            setDeliveryLandmark(event.target.value)
                          }
                          placeholder={t("Near a known place or building", "በሚታወቅ ቦታ ወይም ህንፃ አጠገብ", "Bakka beekamaa ykn ijaarsa dhihoo")}
                          className="w-full rounded-xl border border-outline-variant bg-surface px-3 py-2.5 text-sm text-on-surface focus:border-primary focus:outline-none"
                        />
                      </div>
                    </>
                  )}
                </div>
              )}
            </section>

            {/* Contact */}
            <section className="bg-surface-container-low border border-outline-variant rounded-3xl p-4 space-y-3">
              <p className="text-[10px] uppercase tracking-wider font-bold text-outline">
                {t("Your details", "የእርስዎ መረጃ", "Bal'ina Kee")}
              </p>

              <div>
                <label
                  htmlFor="customer-name"
                  className="block text-xs font-semibold text-on-surface mb-1"
                >
                  {t("Full name", "ሙሉ ስም", "Maqaa Guutuu")}
                </label>
                <div className="relative">
                  <User className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-on-surface-faint" />
                  <input
                    id="customer-name"
                    type="text"
                    autoComplete="name"
                    maxLength={120}
                    value={customerName}
                    onChange={(event) => {
                      setCustomerName(event.target.value);
                      setFormError(null);
                    }}
                    placeholder={t("Your name", "ስምዎ", "Maqaa Kee")}
                    className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-outline-variant bg-surface text-sm text-on-surface focus:border-primary focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="customer-phone"
                  className="block text-xs font-semibold text-on-surface mb-1"
                >
                  {t("Phone number", "የስልክ ቁጥር", "Lakkoofsa Bilbilaa")}
                </label>
                <div className="relative">
                  <Phone className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-on-surface-faint" />
                  <input
                    id="customer-phone"
                    type="tel"
                    inputMode="tel"
                    autoComplete="tel"
                    maxLength={20}
                    value={customerPhone}
                    onChange={(event) => {
                      setCustomerPhone(
                        event.target.value
                          .replace(/[^\d+\s-]/g, "")
                          .slice(0, 20),
                      );
                      setFormError(null);
                    }}
                    placeholder="+251 9XX XXX XXX"
                    className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-outline-variant bg-surface text-sm text-on-surface focus:border-primary focus:outline-none"
                  />
                </div>
                <p className="text-[11px] text-on-surface-faint mt-1">
                  {t("We only use this to contact you about this order.", "ይህን ቁጥር ስለዚህ ትዕዛዝ ብቻ ለማግኘት እንጠቀማለን።", "Kana fayyadamnuu qofa waa'ee ajaja kanaa si qunnamuuf.")}
                </p>
              </div>
            </section>

            {/* Cart items */}
            <section className="bg-surface-container-low border border-outline-variant rounded-3xl divide-y divide-outline-variant">
              {cart.map((item) => {
                const rawImage =
                  item.food.imageUrls?.[0] ||
                  item.food.thumbnailUrl ||
                  undefined;
                const image = optimizedImageUrl(rawImage, 128);
                return (
                  <div key={item.id} className="p-4 space-y-2.5">
                    <div className="flex items-center gap-3">
                      {image ? (
                        <Image
                          src={image}
                          alt={t(item.food.name, item.food.nameAm, item.food.nameOm)}
                          width={56}
                          height={56}
                          unoptimized={!shouldOptimizeImage(image)}
                          className="w-14 h-14 rounded-2xl object-cover shrink-0"
                        />
                      ) : (
                        <div className="w-14 h-14 rounded-2xl bg-surface-container-high flex items-center justify-center shrink-0">
                          <Utensils className="w-5 h-5 text-outline" />
                        </div>
                      )}

                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-bold truncate">
                          {t(item.food.name, item.food.nameAm, item.food.nameOm)}
                        </p>
                        <p className="text-[11px] text-outline mt-0.5">
                          <span className="tabular-nums">
                            {formatCurrency(item.unitPrice)} × {item.quantity}
                          </span>
                        </p>
                        {item.selectedOptions.length > 0 && (
                          <p className="mt-0.5 text-[11px] leading-snug text-on-surface-muted">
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
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          aria-label={t("Decrease quantity", "ቁጥር ቀንስ", "Baay'ina Hir'isi")}
                          onClick={() => updateQuantity(item.id, -1)}
                          className="w-7 h-7 rounded-full bg-surface-container-high flex items-center justify-center text-outline hover:text-on-surface transition-colors"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>

                        <span className="w-7 text-center text-sm font-bold">
                          {item.quantity}
                        </span>

                        <button
                          type="button"
                          aria-label={t("Increase quantity", "ቁጥር ጨምር", "Baay'ina Dabali")}
                          onClick={() => updateQuantity(item.id, 1)}
                          className="w-7 h-7 rounded-full bg-primary/10 text-primary flex items-center justify-center hover:bg-primary/20 transition-colors"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <div className="flex flex-col items-end gap-1.5">
                        <span className="text-sm font-extrabold tabular-nums text-primary">
                          {formatCurrency(item.unitPrice * item.quantity)}
                        </span>

                        <button
                          type="button"
                          aria-label={t("Remove item", "እቃውን አስወግድ", "Meeshaa Balleessi")}
                          onClick={() => removeFromCart(item.id)}
                          className="text-outline hover:text-red-500 transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <input
                      type="text"
                      maxLength={300}
                      value={item.notes ?? ""}
                      onChange={(event) =>
                        updateItemNotes(item.id, event.target.value)
                      }
                      placeholder={t("Add a note for this item (optional) — e.g. no onions", "ለዚህ እቃ ማስታወሻ ያክሉ (አማራጭ) — ለምሳሌ ሽንኩርት አይጨመር", "Meeshaa kanaaf yaadannoo dabali (filannoo) — fakkeenyaaf qullubbii hin qabu")}
                      className="w-full rounded-xl border border-outline-variant/70 bg-surface px-3 py-2 text-xs text-on-surface placeholder:text-on-surface-faint focus:border-primary focus:outline-none"
                    />
                  </div>
                );
              })}
            </section>

            {/* Order note */}
            <section className="bg-surface-container-low border border-outline-variant rounded-3xl p-4">
              <label
                htmlFor="order-note"
                className="block text-[10px] uppercase tracking-wider font-bold text-outline mb-1.5"
              >
                {t("Order note (optional)", "የትዕዛዝ ማስታወሻ (አማራጭ)", "Yaadannoo ajajaa (filannoo)")}
              </label>
              <textarea
                id="order-note"
                rows={2}
                maxLength={500}
                value={orderNote}
                onChange={(event) => setOrderNote(event.target.value)}
                placeholder={t("Anything else the branch should know?", "ቅርንጫፉ ማወቅ ያለበት ሌላ ነገር አለ?", "Dameen wanti biraa beekuu qabu jiraa?")}
                className="w-full rounded-xl border border-outline-variant bg-surface px-3 py-2.5 text-sm text-on-surface focus:border-primary focus:outline-none"
              />
            </section>

            {/* Summary */}
            <section className="bg-surface-container-low border border-outline-variant rounded-2xl p-4 space-y-2 text-sm">
              {quote ? (
                <>
                  <div className="flex items-center justify-between text-on-surface-muted">
                    <span>
                      {t("Subtotal", "ድምር", "Ida'ama")} · {totalItems}{" "}
                      {t(
                        totalItems === 1 ? "item" : "items",
                        totalItems === 1 ? "እቃ" : "እቃዎች",
                        totalItems === 1 ? "meeshaa" : "meeshaalee",
                      )}
                    </span>
                    <span className="font-semibold text-on-surface">
                      {formatCurrency(quote.subtotal)}
                    </span>
                  </div>
                  {quote.deliveryFee > 0 && (
                    <div className="flex items-center justify-between text-on-surface-muted">
                      <span>
                        {t("Delivery fee", "የማድረሻ ክፍያ", "Kaffaltii Geessuu")}
                        {quote.zoneName ? ` · ${quote.zoneName}` : ""}
                      </span>
                      <span className="font-semibold text-on-surface">
                        {formatCurrency(quote.deliveryFee)}
                      </span>
                    </div>
                  )}
                  <div className="flex items-center justify-between text-on-surface-muted">
                    <span>
                      {t("VAT (included)", "ተጨማሪ እሴት ታክስ (ተካቷል)", "VAT (dabalameera)")}
                    </span>
                    <span className="font-semibold text-on-surface">
                      {formatCurrency(quote.vat)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between border-t border-outline-variant/40 pt-2">
                    <span className="font-black text-on-surface">
                      {t("Total", "ጠቅላላ", "Waliigala")}
                    </span>
                    <span className="font-black text-xl text-primary">
                      {formatCurrency(quote.total)}
                    </span>
                  </div>
                </>
              ) : quoteError ? null : (
                <div className="flex items-center justify-center gap-2 py-2 text-xs text-on-surface-muted">
                  <LoadingSpinner
                    size="sm"
                    label={t("Calculating total…", "ጠቅላላውን በማስላት ላይ…", "Waliigala shallagaa jira…")}
                  />
                  {t("Calculating total…", "ጠቅላላውን በማስላት ላይ…", "Waliigala shallagaa jira…")}
                </div>
              )}

              {quoteError && (
                <div className="rounded-xl border border-danger/30 bg-danger/10 px-3 py-2.5 text-[11px] font-semibold text-danger flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{quoteError}</span>
                </div>
              )}

              <div className="flex items-start gap-2 border-t border-outline-variant/40 pt-2 text-[11px] text-on-surface-faint leading-relaxed">
                <Info className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                <span>
                  {t("Prices include VAT. Totals are calculated by the branch and confirmed when you place the order.", "ዋጋዎች ተጨማሪ እሴት ታክስን ያካትታሉ። ጠቅላላው በቅርንጫፉ ይሰላል እና ትዕዛዝ ሲያስቀምጡ ይረጋገጣል።", "Gatiiwwan VAT dabalatee. Waliigala dameedhaan shallagamee yeroo ajaja kennitu mirkaneeffama.")}
                </span>
              </div>
            </section>

            <div className="rounded-2xl border border-primary/20 bg-primary-container/40 p-4 flex gap-3">
              <ShieldCheck className="w-5 h-5 text-primary shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="text-xs font-bold text-on-surface">
                  {t("Pay first — the kitchen starts only after payment is verified.", "መጀመሪያ ይክፈሉ — ክፍያው ከተረጋገጠ በኋላ ብቻ ኩሽና ይጀምራል።", "Duraan kaffali — kushinaan mirkaneessa kaffaltii booda qofa jalqaba.")}
                </p>
                <p className="text-[11px] text-on-surface-muted leading-relaxed">
                  {t("Placing this order reserves it for 30 minutes while you complete payment. The branch confirms your payment before the kitchen starts.", "ይህን ትዕዛዝ ማስቀመጥ ክፍያውን እስኪፈጽሙ ለ30 ደቂቃ ይይዘዋል። ቅርንጫፉ ክፍያውን ካረጋገጠ በኋላ ብቻ ኩሽና ይጀምራል።", "Ajaja kana kennuun hanga kaffaltii kee xumurtutti daqiiqaa 30f siif qabata. Dameen kushinaan osoo hin jalqabin dura kaffaltii kee mirkaneessa.")}
                </p>
              </div>
            </div>

            {formError && (
              <div
                role="alert"
                className="rounded-2xl border border-danger/30 bg-danger/10 px-4 py-3 text-xs font-semibold text-danger flex items-start gap-2"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{formError}</span>
              </div>
            )}

            <div className="space-y-2">
              <button
                type="submit"
                disabled={
                  createOrderMutation.isPending ||
                  !quote ||
                  quoteQuery.isFetching ||
                  quoteQuery.isError ||
                  branchClosed
                }
                className="w-full inline-flex items-center justify-center gap-2 px-5 py-3.5 bg-primary text-on-primary rounded-full text-sm font-bold shadow-sm disabled:opacity-50 disabled:cursor-not-allowed transition-all"
              >
                {createOrderMutation.isPending ? (
                  <LoadingSpinner
                    size="sm"
                    label={t("Placing order…", "ትዕዛዝ በማስቀመጥ ላይ…", "Ajaja kennamaa jira…")}
                  />
                ) : (
                  <ShieldCheck className="w-4 h-4" />
                )}
                {createOrderMutation.isPending
                  ? t("Placing order…", "ትዕዛዝ በማስቀመጥ ላይ…", "Ajaja kennamaa jira…")
                  : t("Continue to Payment", "ወደ ክፍያ ቀጥል", "Gara Kaffaltiitti Itti Fufi")}
              </button>
              <p className="text-[11px] text-center text-on-surface-faint">
                {t("No payment is taken yet. Your order stays unpaid until you complete payment.", "እስካሁን ምንም ክፍያ አልተወሰደም። ክፍያውን እስኪፈጽሙ ድረስ ትዕዛዝዎ ያልተከፈለ ሆኖ ይቆያል።", "Ammaaf kaffaltiin hin fudhatamne. Ajajni kee kaffaltii kee yeroo xumurtuutti hin kaffalamne ta'ee tura.")}
              </p>
            </div>
          </form>
        )}
      </main>
    </div>
  );
}
