"use client";

import { Fragment, use, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  BellRing,
  CheckCircle2,
  ChefHat,
  Clock,
  MapPin,
  Phone,
  Printer,
  RefreshCw,
  Store,
  Truck,
  XCircle,
} from "lucide-react";

import { useLanguage } from "@/contexts/LanguageContext";
import { publicApi } from "@/lib/api/public";
import { ApiError } from "@/lib/api/client";
import type {
  OrderStatus,
  PublicOrder,
} from "@/types";
import { formatCurrency, formatDateTime } from "@/lib/format";
import { LoadingSpinner } from "@/components/shared/LoadingSpinner";
import PaymentInstructions from "@/components/customer/PaymentInstructions";
import VerificationForm from "@/components/customer/VerificationForm";
import PrintableReceipt from "@/components/customer/PrintableReceipt";
import { PAYMENT_STATUS_LABELS } from "@/lib/labels";

const PAYMENT_STYLES: Record<string, string> = {
  UNPAID: "bg-surface-container text-on-surface-muted border-outline-variant/60",
  SUBMITTED: "bg-sky-50 text-sky-700 border-sky-200",
  VERIFYING: "bg-sky-50 text-sky-700 border-sky-200",
  NEEDS_REVIEW: "bg-amber-50 text-amber-700 border-amber-200",
  PAID: "bg-emerald-50 text-emerald-700 border-emerald-200",
  FAILED: "bg-rose-50 text-rose-700 border-rose-200",
  REFUNDED: "bg-slate-50 text-slate-700 border-slate-200",
};

const STANDARD_STEPS: OrderStatus[] = [
  "PAID",
  "PREPARING",
  "READY",
  "COMPLETED",
];

const DELIVERY_STEPS: OrderStatus[] = [
  "PAID",
  "PREPARING",
  "READY",
  "OUT_FOR_DELIVERY",
  "COMPLETED",
];

const STEP_LABELS: Record<string, readonly [string, string, string]> = {
  PAID: ["Paid", "ተከፍሏል", "Kaffalameera"],
  PREPARING: ["Preparing", "በዝግጅት ላይ", "Qophaa'aa Jira"],
  READY: ["Ready", "ዝግጁ", "Qophaa'eera"],
  OUT_FOR_DELIVERY: ["Out for Delivery", "በማድረስ ላይ", "Gara Keessanii Deemaa Jira"],
  COMPLETED: ["Completed", "ተጠናቅቋል", "Xumurameera"],
};

function labelOf(
  map: Record<string, readonly [string, string, string]>,
  key: string,
): readonly [string, string, string] {
  return map[key] ?? [key, key, key];
}

function StepIcon({ status }: { status: OrderStatus }) {
  switch (status) {
    case "PAID":
      return <CheckCircle2 className="w-4 h-4" />;
    case "PREPARING":
      return <ChefHat className="w-4 h-4" />;
    case "READY":
      return <BellRing className="w-4 h-4" />;
    case "OUT_FOR_DELIVERY":
      return <Truck className="w-4 h-4" />;
    case "COMPLETED":
      return <CheckCircle2 className="w-4 h-4" />;
    default:
      return <Clock className="w-4 h-4" />;
  }
}

export default function OrderTrackingPage({
  params,
}: {
  params: Promise<{ orderId: string }>;
}) {
  const { orderId: token } = use(params);
  const { t } = useLanguage();

  const [order, setOrder] = useState<PublicOrder | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [refreshTick, setRefreshTick] = useState(0);
  const [showVerification, setShowVerification] = useState(false);

  useEffect(() => {
    let cancelled = false;

    const fetchOrder = async () => {
      try {
        const data = await publicApi.getOrder(token);
        if (cancelled) return;
        setOrder(data);
        setLastUpdated(new Date());
        setNotFound(false);
        setError(null);
      } catch (err) {
        if (cancelled) return;
        if (err instanceof ApiError && err.status === 404) {
          setNotFound(true);
          setOrder(null);
        } else {
          setError(
            err instanceof Error ? err.message : "Could not load your order.",
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };

    fetchOrder();
    const interval = setInterval(fetchOrder, 4_000);
    return () => {
      cancelled = true;
      clearInterval(interval);
    };
  }, [token, refreshTick]);

  const handlePaymentSubmitted = (updated: PublicOrder) => {
    setOrder(updated);
    setLastUpdated(new Date());
    setShowVerification(false);
    setRefreshTick((v) => v + 1);
  };

  const menuHref = order?.branch?.slug
    ? `/b/${order.branch.slug}`
    : order?.branch?.id
      ? `/?branchId=${order.branch.id}`
      : "/";

  if (loading && !order) {
    return (
      <div className="min-h-screen bg-surface flex items-center justify-center">
        <LoadingSpinner
          size="md"
          label={t("Loading order details...", "የትዕዛዝ መረጃ በመጫን ላይ...", "Bal'ina ajajaa fe'aa jira...")}
        />
      </div>
    );
  }

  if (notFound) {
    return (
      <div className="min-h-screen bg-surface flex items-center justify-center p-6 font-sans">
        <div className="max-w-sm w-full rounded-3xl border border-outline-variant/50 bg-surface-container-lowest p-8 text-center space-y-3 shadow-sm">
          <div className="w-12 h-12 mx-auto rounded-2xl bg-surface-container text-on-surface-muted flex items-center justify-center">
            <XCircle className="w-6 h-6" />
          </div>
          <h1 className="text-base font-bold text-on-surface">
            {t("Order not found", "ትዕዛዝ አልተገኘም", "Ajajni hin argamne")}
          </h1>
          <p className="text-xs text-on-surface-muted leading-relaxed">
            {t("This tracking link is invalid or the order no longer exists. Check that you opened the full link.", "ይህ የመከታተያ አገናኝ ልክ አይደለም ወይም ትዕዛዙ አሁን የለም። ሙሉውን አገናኝ ከከፈቱ ያረጋግጡ።", "Liinkiin hordoffii kun sirrii miti ykn ajajni kun hin jiru. Liinkii guutuu akka bante mirkaneessi.")}
          </p>
          <Link
            href="/"
            className="inline-flex items-center gap-2 rounded-full bg-primary px-5 py-2.5 text-xs font-bold text-on-primary"
          >
            <ArrowLeft className="w-4 h-4" />
            {t("Back to Menu", "ወደ ምናሌ ተመለስ", "Gara Menyuu Deebi'i")}
          </Link>
        </div>
      </div>
    );
  }

  if (!order) {
    return (
      <div className="min-h-screen bg-surface flex items-center justify-center p-6 font-sans">
        <div className="max-w-sm w-full rounded-3xl border border-outline-variant/50 bg-surface-container-lowest p-8 text-center space-y-3 shadow-sm">
          <div className="w-12 h-12 mx-auto rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center">
            <XCircle className="w-6 h-6" />
          </div>
          <h1 className="text-base font-bold text-on-surface">
            {t("Could not load your order", "ትዕዛዝዎን መጫን አልተቻለም", "Ajaja kee fe'uu hin dandeenye")}
          </h1>
          <p className="text-xs text-on-surface-muted leading-relaxed">
            {error ||
              t("Please check your connection and try again.", "እባክዎ ግንኙነትዎን ያረጋግጡና እንደገና ይሞክሩ።", "Maaloo wal qunnamtii kee ilaaliitii irra deebi'ii yaali.")}
          </p>
          <div className="flex justify-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => {
                setLoading(true);
                setError(null);
                setRefreshTick((v) => v + 1);
              }}
              className="inline-flex items-center gap-2 rounded-full bg-primary px-5 py-2.5 text-xs font-bold text-on-primary"
            >
              <RefreshCw className="w-4 h-4" />
              {t("Try again", "እንደገና ሞክር", "Irra Deebi'i Yaali")}
            </button>
            <Link
              href="/"
              className="inline-flex items-center gap-2 rounded-full border border-outline-variant/60 px-5 py-2.5 text-xs font-bold text-on-surface"
            >
              {t("Menu", "ምናሌ", "Menyuu")}
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const isDelivery = order.orderType === "DELIVERY";
  const steps = isDelivery ? DELIVERY_STEPS : STANDARD_STEPS;
  const currentStep = steps.indexOf(order.status);
  const showStepper = currentStep >= 0;

  const isAwaitingPayment = order.status === "AWAITING_PAYMENT";
  const isCancelled = order.status === "CANCELLED";
  const isExpired = order.status === "EXPIRED";
  const canSubmitReference =
    order.paymentStatus === "UNPAID" || order.paymentStatus === "FAILED";
  const isReadyToPay = isAwaitingPayment && canSubmitReference;
  const isLatePaymentCandidate = isExpired && canSubmitReference;
  const isVerifying =
    order.paymentStatus === "SUBMITTED" || order.paymentStatus === "VERIFYING";
  const needsReview = order.paymentStatus === "NEEDS_REVIEW";
  const paymentFailed = order.paymentStatus === "FAILED";
  const isPaid = order.paymentStatus === "PAID";
  const defaultAccount = order.branch?.paymentAccounts?.find((a) => a.isDefault);
  const defaultBank =
    defaultAccount?.provider === "CBE"
      ? "cbe"
      : defaultAccount?.provider === "TELEBIRR" || !defaultAccount
        ? "telebirr"
        : "cbe";
  const latestAttempt = order.latestPaymentAttempt ?? null;

  return (
    <div className="min-h-screen bg-surface text-on-surface py-8 px-4 max-w-xl mx-auto font-sans space-y-5">
      <div className="flex items-center justify-between gap-3">
        <Link
          href={menuHref}
          className="inline-flex items-center gap-2 text-xs font-semibold text-outline hover:text-on-surface"
        >
          <ArrowLeft className="w-4 h-4" />
          {t("Back to Menu", "ወደ ምናሌ ተመለስ", "Gara Menyuu Deebi'i")}
        </Link>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-on-surface-muted hover:text-on-surface rounded-full border border-outline-variant/50 px-3 py-1.5"
          >
            <Printer className="w-3.5 h-3.5" />
            {t("Print receipt", "ደረሰኝ አትም", "Nagahee Maxxansi")}
          </button>
          <button
            type="button"
            onClick={() => setRefreshTick((v) => v + 1)}
            className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-on-surface-muted hover:text-on-surface rounded-full border border-outline-variant/50 px-3 py-1.5"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            {t("Refresh", "አድስ", "Haaromsi")}
          </button>
        </div>
      </div>

      {/* Order header */}
      <div className="bg-surface-container-low border border-outline-variant rounded-3xl p-5 sm:p-6 space-y-4 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-outline-variant/60 pb-4">
          <div>
            <span className="text-[10px] text-outline uppercase tracking-wider font-bold">
              {t("Order", "ትዕዛዝ", "Ajaja")}
            </span>
            <h1 className="text-2xl font-black text-primary">
              #{order.orderNumber}
            </h1>
            <p className="text-[11px] text-on-surface-faint mt-1">
              {formatDateTime(order.createdAt)}
            </p>
          </div>

          <div className="text-right space-y-1">
            <span className="block text-[10px] text-outline uppercase tracking-wider font-bold">
              {t("Payment", "ክፍያ", "Kaffaltii")}
            </span>
            <span
              className={`inline-block text-[11px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full border ${
                PAYMENT_STYLES[order.paymentStatus] ??
                "bg-surface-container text-on-surface-muted border-outline-variant/60"
              }`}
            >
              {t(
                ...labelOf(
                  PAYMENT_STATUS_LABELS,
                  order.paymentStatus,
                ),
              )}
            </span>
          </div>
        </div>

        {/* Branch + fulfilment */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div className="rounded-2xl border border-outline-variant/50 bg-surface-container/40 p-3.5 space-y-1.5">
            <p className="font-bold text-on-surface flex items-center gap-1.5">
              <Store className="w-3.5 h-3.5 text-primary" />
              {order.branch?.name
                ? t(
                    order.branch.name,
                    order.branch.nameAm,
                    order.branch.nameOm,
                  )
                : t("Branch", "ቅርንጫፍ", "Damee")}
            </p>
            {order.branch?.address && (
              <p className="text-on-surface-muted flex items-start gap-1.5">
                <MapPin className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                {order.branch.address}
              </p>
            )}
            {order.branch?.phone && (
              <p className="text-on-surface-muted flex items-center gap-1.5">
                <Phone className="w-3.5 h-3.5 shrink-0" />
                <a href={`tel:${order.branch.phone}`} className="hover:underline">
                  {order.branch.phone}
                </a>
              </p>
            )}
          </div>

          <div className="rounded-2xl border border-outline-variant/50 bg-surface-container/40 p-3.5 space-y-1.5">
            <p className="font-bold text-on-surface">
              {order.orderType === "DINE_IN"
                ? t("Dine-in", "በቦታው", "Asitti Nyaachuu")
                : order.orderType === "PICKUP"
                  ? t("Pickup", "መውሰድ", "Fudhachuu")
                  : t("Delivery", "ማድረስ", "Geessuu")}
            </p>
            {order.orderType === "DINE_IN" && order.tableNumber && (
              <p className="text-on-surface-muted">
                {t("Table", "ጠረጴዛ", "Minii")} #{order.tableNumber}
              </p>
            )}
            {order.orderType === "PICKUP" && (
              <p className="text-on-surface-muted">
                {t("Collect your order at the counter when it is ready.", "ትዕዛዝዎ ዝግጁ ሲሆን ከቆጣሪው ይውሰዱ።", "Ajajni kee yeroo qophaa'u kawaa irraa fudhadhu.")}
              </p>
            )}
            {order.orderType === "DELIVERY" && (
              <>
                {order.deliveryZoneName && (
                  <p className="text-on-surface-muted font-semibold">
                    {order.deliveryZoneName}
                  </p>
                )}
                {order.deliveryAddress?.line1 && (
                  <p className="text-on-surface-muted leading-relaxed">
                    {order.deliveryAddress.line1}
                    {order.deliveryAddress.landmark
                      ? ` — ${order.deliveryAddress.landmark}`
                      : ""}
                  </p>
                )}
              </>
            )}
          </div>
        </div>

        {/* Status banners */}
        {isAwaitingPayment && (
          <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4 space-y-1.5">
            <p className="text-sm font-bold text-amber-800 flex items-center gap-2">
              <Clock className="w-4 h-4" />
              {t("Awaiting payment", "ክፍያ በመጠበቅ ላይ", "Kaffaltii eegaa jira")}
            </p>
            <p className="text-xs text-amber-800/80 leading-relaxed">
              {t("Your order is reserved but has not been sent to the kitchen yet. Complete the payment and submit the transaction reference to confirm it — the kitchen only starts after payment is verified.", "ትዕዛዝዎ ተይዟል ግን ወደ ኩሽና አልተላከም። ክፍያውን ፈጽመው የግብይት ማጣቀሻውን ያስገቡ — ክፍያው ከተረጋገጠ በኋላ ብቻ ኩሽና ይጀምራል።", "Ajajni kee qabameera garuu amma hin kushinaatti ergamne. Kaffaltii xumuriitii wabii daldalaa galchuun mirkaneessi — kushinaan mirkaneessa kaffaltii booda qofa jalqaba.")}
            </p>
            {order.expiresAt && (
              <p className="text-[11px] font-semibold text-amber-700">
                {t("Expires", "የሚያበቃው", "Yeroon xumurama")}: {formatDateTime(order.expiresAt)}
              </p>
            )}
          </div>
        )}

        {isVerifying && (
          <div className="rounded-2xl border border-sky-200 bg-sky-50/70 p-4 space-y-1.5">
            <p className="text-sm font-bold text-sky-800 flex items-center gap-2">
              <RefreshCw className="w-4 h-4 animate-spin" />
              {t("Verifying your payment", "ክፍያዎን በማረጋገጥ ላይ", "Kaffaltii kee mirkaneessaa jira")}
            </p>
            <p className="text-xs text-sky-800/80 leading-relaxed">
              {t("We received your transaction reference and are checking it automatically. This page updates on its own — no need to resubmit.", "የግብይት ማጣቀሻዎን ተቀብለናል፣ በራስ-ሰር በመመርመር ላይ ነን። ይህ ገጽ በራሱ ይታደሳል — እንደገና ማስገባት አያስፈልግም።", "Wabii daldalaa kee fudhannee ofumaan mirkaneessaa jirra. Fuulli kun ofumaan haaroma — irra deebi'ii galchuu hin barbaachisu.")}
            </p>
            {latestAttempt?.reference && (
              <p className="text-[11px] font-semibold text-sky-700 font-mono">
                {latestAttempt.reference}
              </p>
            )}
          </div>
        )}

        {needsReview && (
          <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4 space-y-1.5">
            <p className="text-sm font-bold text-amber-800 flex items-center gap-2">
              <Clock className="w-4 h-4" />
              {t("Payment under review", "ክፍያ በመመርመር ላይ", "Kaffaltiin gamaggama keessa jira")}
            </p>
            <p className="text-xs text-amber-800/80 leading-relaxed">
              {t("The branch is checking your payment manually. You will see the update here as soon as it is reviewed — the kitchen starts after approval.", "ቅርንጫፉ ክፍያዎን በእጅ በመመርመር ላይ ነው። ሲጠናቀቅ ወዲያውኑ እዚህ ያያሉ — ከተፈቀደ በኋላ ብቻ ኩሽና ይጀምራል።", "Dameen kaffaltii kee harkaan mirkaneessaa jira. Yeroo gamaggame battaluma haaromsa asitti ni argita — kushinaan mirkaneessa booda jalqaba.")}
            </p>
            {latestAttempt?.reason && (
              <p className="text-[11px] text-amber-800/80">
                {latestAttempt.reason}
              </p>
            )}
            {latestAttempt?.reference && (
              <p className="text-[11px] font-semibold text-amber-700 font-mono">
                {latestAttempt.reference}
              </p>
            )}
          </div>
        )}

        {paymentFailed && !isCancelled && (
          <div className="rounded-2xl border border-rose-200 bg-rose-50/70 p-4 space-y-1.5">
            <p className="text-sm font-bold text-rose-800 flex items-center gap-2">
              <XCircle className="w-4 h-4" />
              {t("Payment could not be verified", "ክፍያው ሊረጋገጥ አልቻለም", "Kaffaltiin hin mirkaneeffamne")}
            </p>
            <p className="text-xs text-rose-800/80 leading-relaxed">
              {latestAttempt?.reason ||
                t("Check the transaction reference on your receipt and try again.", "በደረሰኝዎ ላይ ያለውን የግብይት ማጣቀሻ ያረጋግጡና እንደገና ይሞክሩ።", "Wabii daldalaa nagahee kee irra jiru ilaaliitii irra deebi'ii yaali.")}
            </p>
            {latestAttempt?.reference && (
              <p className="text-[11px] font-semibold text-rose-700 font-mono">
                {latestAttempt.reference}
              </p>
            )}
          </div>
        )}

        {isPaid && (
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 space-y-1">
            <p className="text-sm font-bold text-emerald-800 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4" />
              {t("Payment confirmed", "ክፍያ ተረጋግጧል", "Kaffaltiin mirkaneeffameera")}
            </p>
            <p className="text-xs text-emerald-800/80 leading-relaxed">
              {t("Your payment was verified and your order is with the kitchen.", "ክፍያዎ ተረጋግጧል እና ትዕዛዝዎ ወደ ኩሽና ተልኳል።", "Kaffaltiin kee mirkaneeffameera fi ajajni kee kushinaa waliin jira.")}
            </p>
            {latestAttempt?.reference && (
              <p className="text-[11px] font-semibold text-emerald-700 font-mono">
                {latestAttempt.reference}
              </p>
            )}
          </div>
        )}

        {isCancelled && (
          <div className="rounded-2xl border border-rose-200 bg-rose-50/70 p-4 space-y-1">
            <p className="text-sm font-bold text-rose-800 flex items-center gap-2">
              <XCircle className="w-4 h-4" />
              {t("This order was cancelled", "ይህ ትዕዛዝ ተሰርዟል", "Ajajni kun haqameera")}
            </p>
            <p className="text-xs text-rose-800/80 leading-relaxed">
              {order.paymentStatus === "REFUNDED"
                ? t("Your payment was marked as refunded. Contact the branch if you have questions.", "ክፍያዎ ተመላሽ ሆኖ ተመዝግቧል። ጥያቄ ካለዎት ቅርንጫፉን ያገናኙ።", "Kaffaltiin kee deebi'eera jedhamee mallattoo godhameera. Gaaffii yoo qabaatte damee qunnami.")
                : t("No payment was collected for this order.", "ለዚህ ትዕዛዝ ክፍያ አልተቀበልንም።", "Ajaja kanaaf kaffaltiin hin sassaabamne.")}
            </p>
          </div>
        )}

        {isExpired && !needsReview && (
          <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4 space-y-1">
            <p className="text-sm font-bold text-amber-800 flex items-center gap-2">
              <Clock className="w-4 h-4" />
              {t("This order expired", "ይህ ትዕዛዝ ጊዜው አልፏል", "Ajajni kun yeroon darbeera")}
            </p>
            <p className="text-xs text-amber-800/80 leading-relaxed">
              {t("The payment window closed before a transfer was confirmed. Please place a new order from the menu.", "ዝውውሩ ከመረጋገጡ በፊት የክፍያ ጊዜው አልፏል። እባክዎ ከምናሌው አዲስ ትዕዛዝ ያስቀምጡ።", "Dabarsi osoo hin mirkaneeffamin yeroon kaffaltii cufameera. Maaloo menyuu irraa ajaja haaraa kenni.")}
            </p>
          </div>
        )}

        {/* Progress stepper */}
        {showStepper && (
          <div className="pt-2">
            <div className="flex items-start">
              {steps.map((step, idx) => {
                const isPassed = idx <= currentStep;
                return (
                  <Fragment key={step}>
                    {idx > 0 && (
                      <div className="flex-1 mx-1.5 pt-[17px]">
                        <div
                          className={`h-[3px] rounded-full transition-colors duration-500 ${
                            idx <= currentStep
                              ? "bg-primary"
                              : "bg-surface-container-high"
                          }`}
                        />
                      </div>
                    )}
                    <div className="flex flex-col items-center relative z-10">
                      <div
                        className={`w-9 h-9 rounded-full flex items-center justify-center font-bold text-xs transition-all ${
                          isPassed
                            ? "bg-primary text-on-primary shadow-md"
                            : "bg-surface-container-high text-outline"
                        }`}
                      >
                        <StepIcon status={step} />
                      </div>
                      <span
                        className={`text-[10px] font-semibold mt-1.5 text-center max-w-16 leading-tight ${
                          isPassed ? "text-primary" : "text-outline"
                        }`}
                      >
                        {t(...labelOf(STEP_LABELS, step))}
                      </span>
                    </div>
                  </Fragment>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Payment instructions / verification */}
      {isReadyToPay &&
        (showVerification ? (
          <VerificationForm
            token={order.publicToken || token}
            orderNumber={order.orderNumber}
            defaultBank={defaultBank}
            onSubmitted={handlePaymentSubmitted}
            onCancel={() => setShowVerification(false)}
          />
        ) : (
          <PaymentInstructions
            orderNumber={order.orderNumber}
            amount={order.total}
            branchName={
              order.branch?.name
                ? t(
                    order.branch.name,
                    order.branch.nameAm,
                    order.branch.nameOm,
                  )
                : undefined
            }
            accounts={order.branch?.paymentAccounts ?? []}
            onPaid={() => setShowVerification(true)}
          />
        ))}

      {isLatePaymentCandidate &&
        (showVerification ? (
          <VerificationForm
            token={order.publicToken || token}
            orderNumber={order.orderNumber}
            defaultBank={defaultBank}
            onSubmitted={handlePaymentSubmitted}
            onCancel={() => setShowVerification(false)}
          />
        ) : (
          <section className="rounded-3xl border border-outline-variant bg-surface-container-low p-5 font-sans shadow-sm sm:p-6 space-y-2">
            <p className="text-xs font-bold text-on-surface">
              {t("Already sent a payment before the order expired?", "ትዕዛዙ ከማለፉ በፊት ክፍያ ልከዋል?", "Ajajni osoo hin xumuramin kaffaltii ergitaniittuu?")}
            </p>
            <p className="text-[11px] leading-relaxed text-on-surface-muted">
              {t("Submit the transaction reference and the branch will review it manually. Do not send a new payment for an expired order.", "የግብይት ማጣቀሻውን ያስገቡ፤ ቅርንጫፉ በእጅ ይመረምረዋል። ጊዜው ላለፈው ትዕዛዝ አዲስ ክፍያ አይላኩ።", "Wabii daldalaa galchiitii dameen harkaan ni gamaggama. Ajaja yeroon darbeef kaffaltii haaraa hin ergin.")}
            </p>
            <button
              type="button"
              onClick={() => setShowVerification(true)}
              className="mt-2 inline-flex items-center justify-center rounded-xl border border-outline-variant/60 px-4 py-2 text-xs font-bold text-on-surface hover:bg-surface-container"
            >
              {t("Submit transaction reference", "የግብይት ማጣቀሻ አስገባ", "Wabii Daldalaa Galchi")}
            </button>
          </section>
        ))}

      {/* Items & totals */}
      <div className="bg-surface-container-low border border-outline-variant rounded-3xl p-5 sm:p-6 space-y-3 text-xs">
        <div className="space-y-2">
          {order.items.map((item) => (
            <div key={item.id} className="flex justify-between gap-3">
              <span className="text-on-surface-muted">
                <span className="tabular-nums">{item.quantity}</span> ×{" "}
                {t(item.name, item.nameAm, item.nameOm)}
                {item.notes ? (
                  <span className="block text-[10px] text-on-surface-faint mt-0.5">
                    {item.notes}
                  </span>
                ) : null}
              </span>
              <span className="font-bold tabular-nums text-on-surface shrink-0">
                {formatCurrency(item.subtotal)}
              </span>
            </div>
          ))}
        </div>

        {order.notes && (
          <div className="rounded-xl border border-outline-variant/50 bg-surface-container/40 p-3 text-on-surface-muted">
            <p className="text-[10px] uppercase tracking-wider font-bold text-outline mb-1">
              {t("Order notes", "የትዕዛዝ ማስታወሻ", "Yaada Ajajaa")}
            </p>
            {order.notes}
          </div>
        )}

        <div className="pt-3 border-t border-outline-variant/60 space-y-1.5">
          <div className="flex justify-between text-outline">
            <span>{t("Subtotal", "ድምር", "Ida'ama")}</span>
            <span className="font-semibold tabular-nums">{formatCurrency(order.subtotal)}</span>
          </div>
          <div className="flex justify-between text-outline">
            <span>{t("VAT (included)", "ተጨማሪ እሴት ታክስ (ተካቷል)", "VAT (dabalameera)")}</span>
            <span className="font-semibold tabular-nums">{formatCurrency(order.vat)}</span>
          </div>
          {order.deliveryFee > 0 && (
            <div className="flex justify-between text-outline">
              <span>{t("Delivery fee", "የማድረሻ ክፍያ", "Kaffaltii Geessuu")}</span>
              <span className="font-semibold">
                <span className="tabular-nums">{formatCurrency(order.deliveryFee)}</span>
              </span>
            </div>
          )}
          <div className="flex justify-between text-sm font-black text-on-surface pt-2 border-t border-outline-variant/40">
            <span>{t("Total", "ጠቅላላ", "Waliigala")}</span>
            <span className="text-primary tabular-nums">{formatCurrency(order.total)}</span>
          </div>
        </div>
      </div>

      <p className="text-center text-[11px] text-on-surface-faint flex items-center justify-center gap-1.5">
        <RefreshCw className="w-3 h-3" />
        {lastUpdated
          ? `${t("Auto-updates every 4s", "በየ4 ሰከንዱ በራስ-ሰር ይታደሳል", "Sekondii 4 hunda ofumaan haaromsa")} · ${t("Last updated", "መጨረሻ የታደሰው", "Dhumarratti haaromfame")} ${lastUpdated.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`
          : t("Auto-updates every 4s", "በየ4 ሰከንዱ በራስ-ሰር ይታደሳል", "Sekondii 4 hunda ofumaan haaromsa")}
      </p>

      <PrintableReceipt order={order} />
    </div>
  );
}
