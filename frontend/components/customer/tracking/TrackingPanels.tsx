"use client";

import Link from "next/link";
import {
  ArrowLeft,
  BellRing,
  Check,
  CheckCircle2,
  ChefHat,
  Clock,
  MapPin,
  Phone,
  Printer,
  ReceiptText,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  ShoppingBag,
  Store,
  Truck,
  Utensils,
} from "lucide-react";

import { useLanguage } from "@/contexts/LanguageContext";
import type { OrderStatus, PublicOrder } from "@/types";
import { formatCurrency, formatDateTime } from "@/lib/format";
import {
  ORDER_STATUS_META,
  ORDER_TYPE_LABELS,
  PAYMENT_METHOD_LABELS,
  PAYMENT_STATUS_META,
  labelOf,
  statusMetaOf,
} from "@/lib/labels";
import { buildTrackingTimeline } from "@/lib/tracking";
import Button from "@/components/shared/Button";
import LanguageSwitcher from "@/components/shared/LanguageSwitcher";
import Sheet from "@/components/shared/Sheet";
import StatusBadge from "@/components/shared/StatusBadge";
import { timelineCodeFor, type Triple } from "./copy";

/* ─── Top bar ───────────────────────────────────────────────────────────── */

interface TrackingTopBarProps {
  menuHref: string;
  onRefresh?: () => void;
  refreshing?: boolean;
  onOpenReceipt?: () => void;
}

export function TrackingTopBar({
  menuHref,
  onRefresh,
  refreshing = false,
  onOpenReceipt,
}: TrackingTopBarProps) {
  const { t } = useLanguage();

  return (
    <header className="sticky top-0 z-40 border-b border-outline-variant/60 bg-surface/85 backdrop-blur-md">
      <div className="mx-auto flex max-w-3xl items-center justify-between gap-2 px-4 py-2.5 sm:px-6">
        <Link
          href={menuHref}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-on-surface-muted transition-colors hover:text-on-surface"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          {t("Back to Menu", "ወደ ምናሌ ተመለስ", "Gara Menyuu Deebi'i")}
        </Link>
        <div className="flex items-center gap-1.5">
          {onOpenReceipt && (
            <button
              type="button"
              onClick={onOpenReceipt}
              aria-label={t(
                "View receipt",
                "ደረሰኝ ይመልከቱ",
                "Nagahee ilaali",
              )}
              className="inline-flex h-11 items-center gap-1.5 rounded-lg border border-outline-variant/60 bg-surface-container-lowest px-2.5 text-[11px] font-semibold text-on-surface-muted transition-colors hover:border-primary/50 hover:text-primary"
            >
              <ReceiptText className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">
                {t("Receipt", "ደረሰኝ", "Nagahee")}
              </span>
            </button>
          )}
          {onRefresh && (
            <button
              type="button"
              onClick={onRefresh}
              disabled={refreshing}
              aria-label={t(
                "Refresh order status",
                "የትዕዛዝ ሁኔታ አድስ",
                "Haala ajajaa haaromsi",
              )}
              title={t(
                "Refresh order status",
                "የትዕዛዝ ሁኔታ አድስ",
                "Haala ajajaa haaromsi",
              )}
              className="inline-flex h-11 w-11 items-center justify-center rounded-lg border border-outline-variant/60 bg-surface-container-lowest text-on-surface-muted transition-colors hover:border-primary/50 hover:text-primary disabled:opacity-50"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${refreshing ? "animate-spin" : ""}`}
                aria-hidden="true"
              />
            </button>
          )}
          <LanguageSwitcher />
        </div>
      </div>
    </header>
  );
}

/* ─── Progress timeline ─────────────────────────────────────────────────── */

function TimelineStepIcon({ status }: { status: OrderStatus }) {
  switch (status) {
    case "PAID":
      return <ShieldCheck className="h-4 w-4" aria-hidden="true" />;
    case "PREPARING":
      return <ChefHat className="h-4 w-4" aria-hidden="true" />;
    case "READY":
      return <BellRing className="h-4 w-4" aria-hidden="true" />;
    case "OUT_FOR_DELIVERY":
      return <Truck className="h-4 w-4" aria-hidden="true" />;
    case "COMPLETED":
      return <CheckCircle2 className="h-4 w-4" aria-hidden="true" />;
    default:
      return <Clock className="h-4 w-4" aria-hidden="true" />;
  }
}

export function OrderProgress({ order }: { order: PublicOrder }) {
  const { t } = useLanguage();
  const tr = (value: Triple) => t(value[0], value[1], value[2]);

  if (order.status === "CANCELLED" || order.status === "EXPIRED") return null;

  const steps = buildTrackingTimeline(order);
  const isCompleted = order.status === "COMPLETED";
  const isPreview = order.status === "AWAITING_PAYMENT";

  return (
    <section className="rounded-2xl border border-outline-variant/70 bg-surface-container-lowest p-5 shadow-xs sm:p-6">
      <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-accent">
        {t("Order progress", "የትዕዛዝ ሂደት", "Adeemsa ajajaa")}
      </p>
      <h2 className="mt-1 font-display text-xl font-semibold text-on-surface">
        {isCompleted
          ? t("Order timeline", "የትዕዛዝ የጊዜ መስመር", "Sarara yeroo ajajaa")
          : t(
              "How your order is moving",
              "ትዕዛዝዎ እንዴት እየተካሄደ ነው",
              "Ajajni kee akkamitti deemaa jira",
            )}
      </h2>
      {isPreview && (
        <p className="mt-1 text-xs leading-relaxed text-on-surface-muted">
          {t(
            "These steps start once your payment is confirmed.",
            "እነዚህ ደረጃዎች ክፍያዎ ከተረጋገጠ በኋላ ይጀምራሉ።",
            "Tarkaanfiwwan kunniin kaffaltiin kee erga mirkanaa'e booda jalqabu.",
          )}
        </p>
      )}

      <ol className="mt-5">
        {steps.map((step, index) => {
          const meta = ORDER_STATUS_META[step.status];
          const isLast = index === steps.length - 1;
          const isTerminalDone = isCompleted && step.state === "current";
          const isComplete = step.state === "complete" || isTerminalDone;
          const isCurrent = step.state === "current" && !isCompleted;
          const stepCopy = timelineCodeFor(step.code);
          return (
            <li
              key={step.status}
              aria-current={isCurrent ? "step" : undefined}
              className={`relative flex gap-3.5 ${isLast ? "" : "pb-5"}`}
            >
              {!isLast && (
                <span
                  aria-hidden="true"
                  className={`absolute bottom-0 left-[15px] top-8 w-px ${
                    isComplete ? "bg-accent/60" : "bg-outline-variant"
                  }`}
                />
              )}
              <span
                className={`relative z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded-full ring-4 ring-surface-container-lowest ${
                  isComplete
                    ? "bg-accent text-on-accent"
                    : isCurrent
                      ? "bg-primary text-on-primary"
                      : "bg-surface-container-high text-on-surface-faint"
                }`}
              >
                {isComplete ? (
                  <Check className="h-4 w-4" aria-hidden="true" />
                ) : (
                  <TimelineStepIcon status={step.status} />
                )}
              </span>
              <div className="min-w-0 flex-1 pt-0.5">
                <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <p
                      className={`text-sm font-bold ${
                        isComplete || isCurrent
                          ? "text-on-surface"
                          : "text-on-surface-faint"
                      }`}
                    >
                      {tr(meta.label)}
                    </p>
                    {isCurrent && (
                      <span className="rounded-full bg-primary-container px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-on-primary-container">
                        {t("Now", "አሁን", "Amma")}
                      </span>
                    )}
                  </div>
                  {step.at && (
                    <span className="text-[11px] tabular-nums text-on-surface-faint">
                      {formatDateTime(step.at)}
                    </span>
                  )}
                </div>
                {stepCopy && (
                  <p className="mt-1 text-[11px] leading-relaxed text-on-surface-muted">
                    {tr(stepCopy)}
                  </p>
                )}
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

/* ─── Fulfilment details + branch contact ───────────────────────────────── */

function fulfilmentIcon(order: PublicOrder) {
  if (order.orderType === "DINE_IN") {
    return <Utensils className="h-5 w-5" aria-hidden="true" />;
  }
  if (order.orderType === "DELIVERY") {
    return <Truck className="h-5 w-5" aria-hidden="true" />;
  }
  return <ShoppingBag className="h-5 w-5" aria-hidden="true" />;
}

export function FulfilmentSection({ order }: { order: PublicOrder }) {
  const { t } = useLanguage();
  const branch = order.branch;
  const branchName = branch?.name
    ? t(
        branch.name,
        branch.nameAm ?? branch.name,
        branch.nameOm ?? branch.name,
      )
    : t("Branch", "ቅርንጫፍ", "Damee");
  const typeMeta = ORDER_TYPE_LABELS[order.orderType];

  return (
    <section className="rounded-2xl border border-outline-variant/70 bg-surface-container-lowest p-5 shadow-xs sm:p-6">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-accent">
            {t("Fulfilment", "አፈጻጸም", "Raawwii")}
          </p>
          <h2 className="mt-1 font-display text-xl font-semibold text-on-surface">
            {t(typeMeta[0], typeMeta[1], typeMeta[2])}{" "}
            {t("details", "ዝርዝር", "bal'ina")}
          </h2>
        </div>
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary-container text-primary">
          {fulfilmentIcon(order)}
        </span>
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,235px)]">
        <div className="rounded-xl border border-outline-variant/50 bg-surface-container-low/70 p-4">
          {order.orderType === "DINE_IN" && (
            <div className="space-y-2">
              {order.tableNumber ? (
                <p className="font-display text-2xl font-semibold text-primary">
                  {t("Table", "ጠረጴዛ", "Minjaa")} #{order.tableNumber}
                </p>
              ) : (
                <p className="text-sm font-bold text-on-surface">
                  {t("Table service", "የጠረጴዛ አገልግሎት", "Tajaajila minjaa")}
                </p>
              )}
              <p className="text-xs leading-relaxed text-on-surface-muted">
                {order.tableNumber
                  ? t(
                      "Relax — we'll bring your order to your table when it's ready. Keep your order number handy.",
                      "ዘጋ ይበሉ — ትዕዛዝዎ ዝግጁ ሲሆን ወደ ጠረጴዛዎ እናመጣለን። የትዕዛዝ ቁጥርዎን አብረው ያስቀምጡ።",
                      "Qophaa'i — ajajni kee yeroo qophaa'u gara minjaa keetti ni fida. Lakkoofsa ajajaa kee qabatti qabi.",
                    )
                  : t(
                      "Show your order number to staff so they can find your table.",
                      "ሰራተኞቹ ጠረጴዛዎን እንዲያገኙ የትዕዛዝ ቁጥርዎን ያሳዩ።",
                      "Hojjettoonni minjaa kee akka argatan lakkoofsa ajajaa kee agarsiisi.",
                    )}
              </p>
              <p className="inline-flex items-center gap-1.5 rounded-lg bg-surface-container-lowest px-2.5 py-1 text-[11px] font-bold text-on-surface">
                {t("Order", "ትዕዛዝ", "Ajaja")} #{order.orderNumber}
              </p>
            </div>
          )}

          {order.orderType === "PICKUP" && (
            <div className="space-y-2">
              <p className="font-display text-2xl font-semibold text-primary">
                #{order.orderNumber}
              </p>
              <p className="text-sm font-bold text-on-surface">
                {t(
                  "Collect at the branch counter",
                  "ከቅርንጫፉ ቆጣሪ ይውሰዱ",
                  "Kawaa damee irraa fudhadhu",
                )}
              </p>
              <p className="text-xs leading-relaxed text-on-surface-muted">
                {t(
                  "When your order is marked Ready, show this order number to staff at the counter and we'll hand it over.",
                  "ትዕዛዝዎ “ዝግጁ” ሲሆን ይህን የትዕዛዝ ቁጥር ለቆጣሪው ሰራተኛ ያሳዩና እንሰጥዎታለን።",
                  "Yeroo ajajni kee \"Qophaa'eera\" jedhu lakkoofsa ajajaa kana hojjetaa kawaa irra jiruuf agarsiisiitii ni kennina.",
                )}
              </p>
            </div>
          )}

          {order.orderType === "DELIVERY" && (
            <div className="space-y-2">
              {order.deliveryZoneName && (
                <span className="inline-flex items-center gap-1.5 rounded-full bg-primary-container px-2.5 py-1 text-[11px] font-bold text-on-primary-container">
                  <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                  {order.deliveryZoneName}
                </span>
              )}
              {order.deliveryAddress?.line1 && (
                <p className="text-xs font-semibold leading-relaxed text-on-surface">
                  {order.deliveryAddress.line1}
                </p>
              )}
              {order.deliveryAddress?.landmark && (
                <p className="flex items-start gap-1.5 text-[11px] leading-relaxed text-on-surface-muted">
                  <MapPin
                    className="mt-px h-3.5 w-3.5 shrink-0"
                    aria-hidden="true"
                  />
                  <span>{order.deliveryAddress.landmark}</span>
                </p>
              )}
              <p className="text-xs leading-relaxed text-on-surface-muted">
                {t(
                  "Your rider will call you when they arrive at your address.",
                  "ማድረሻ ሰራተኛው አድራሻዎ ሲደርስ ይደውሉልዎታል።",
                  "Namni geessu yeroo teessoo kee ga'u ni bilbila.",
                )}
              </p>
            </div>
          )}
        </div>

        <div className="flex flex-col gap-2 rounded-xl border border-outline-variant/50 bg-surface-container-low/70 p-4">
          <p className="flex items-start gap-2 text-xs font-bold text-on-surface">
            <Store
              className="mt-px h-4 w-4 shrink-0 text-primary"
              aria-hidden="true"
            />
            <span>{branchName}</span>
          </p>
          {branch?.address && (
            <p className="flex items-start gap-1.5 text-[11px] leading-relaxed text-on-surface-muted">
              <MapPin
                className="mt-px h-3.5 w-3.5 shrink-0"
                aria-hidden="true"
              />
              <span>{branch.address}</span>
            </p>
          )}
          {branch?.phone ? (
            <a
              href={`tel:${branch.phone}`}
              className="mt-auto inline-flex h-11 items-center justify-center gap-1.5 rounded-lg bg-primary px-3 text-xs font-semibold text-on-primary shadow-xs transition-colors hover:bg-primary-light"
            >
              <Phone className="h-3.5 w-3.5" aria-hidden="true" />
              {t("Call branch", "ቅርንጫፉን ይደውሉ", "Damee bilbili")}
            </a>
          ) : (
            <p className="mt-auto text-[11px] text-on-surface-faint">
              {t(
                "Contact the branch from the counter if you need help.",
                "እርዳታ ከፈለጉ ከቆጣሪው ቅርንጫፉን ያገናኙ።",
                "Gargaarsa yoo barbaadde kawaa irraa damee qunnami.",
              )}
            </p>
          )}
          {branch?.phone && (
            <p className="text-center text-[10px] tabular-nums text-on-surface-faint">
              {branch.phone}
            </p>
          )}
        </div>
      </div>
    </section>
  );
}

/* ─── Items, totals & actions ───────────────────────────────────────────── */

interface ItemsSectionProps {
  order: PublicOrder;
  onOpenReceipt: () => void;
  onOrderAgain: () => void;
}

export function ItemsSection({
  order,
  onOpenReceipt,
  onOrderAgain,
}: ItemsSectionProps) {
  const { t } = useLanguage();
  const totalItems = order.items.reduce(
    (sum, item) => sum + (Number(item.quantity) || 0),
    0,
  );

  return (
    <section className="rounded-2xl border border-outline-variant/70 bg-surface-container-lowest p-5 shadow-xs sm:p-6">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-accent">
            {t("Order summary", "የትዕዛዝ ማጠቃለያ", "Cuunfaa ajajaa")}
          </p>
          <h2 className="mt-1 font-display text-xl font-semibold text-on-surface">
            {t("Your items", "የእርስዎ እቃዎች", "Meeshaalee kee")}
          </h2>
        </div>
        <span className="rounded-full bg-surface-container px-2.5 py-1 text-[11px] font-semibold tabular-nums text-on-surface-muted">
          {totalItems}{" "}
          {totalItems === 1
            ? t("item", "እቃ", "meeshaa")
            : t("items", "እቃዎች", "meeshaalee")}
        </span>
      </div>

      <ul className="mt-4 divide-y divide-outline-variant/50 border-y border-outline-variant/50">
        {order.items.map((item) => (
          <li key={item.id} className="py-3">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-semibold leading-snug text-on-surface">
                  <span className="mr-1.5 tabular-nums text-on-surface-muted">
                    {item.quantity}×
                  </span>
                  {t(
                    item.name,
                    item.nameAm ?? item.name,
                    item.nameOm ?? item.name,
                  )}
                </p>
                {item.selectedOptions && item.selectedOptions.length > 0 && (
                  <p className="mt-0.5 text-[11px] leading-relaxed text-on-surface-muted">
                    {item.selectedOptions
                      .map((option) =>
                        t(
                          option.optionName,
                          option.optionNameAm ?? option.optionName,
                          option.optionNameOm ?? option.optionName,
                        ),
                      )
                      .join(" · ")}
                  </p>
                )}
                {item.notes && (
                  <p className="mt-1 rounded-md bg-surface-container/70 px-2 py-1 text-[11px] leading-relaxed text-on-surface-muted">
                    {t("Note", "ማስታወሻ", "Yaadannoo")}: {item.notes}
                  </p>
                )}
              </div>
              <span className="shrink-0 text-sm font-bold tabular-nums text-on-surface">
                {formatCurrency(item.subtotal)}
              </span>
            </div>
          </li>
        ))}
      </ul>

      {order.notes && (
        <div className="mt-4 rounded-xl border border-outline-variant/50 bg-surface-container-low/70 px-3.5 py-3">
          <p className="text-[10px] font-bold uppercase tracking-wider text-on-surface-muted">
            {t("Order notes", "የትዕዛዝ ማስታወሻ", "Yaada ajajaa")}
          </p>
          <p className="mt-1 text-xs leading-relaxed text-on-surface-muted">
            {order.notes}
          </p>
        </div>
      )}

      <div className="mt-4 space-y-2 text-xs">
        <div className="flex items-center justify-between text-on-surface-muted">
          <span>{t("Subtotal", "ድምር", "Ida'ama")}</span>
          <span className="font-semibold tabular-nums text-on-surface">
            {formatCurrency(order.subtotal)}
          </span>
        </div>
        <div className="flex items-center justify-between text-on-surface-muted">
          <span>
            {t("VAT", "ቫት", "VAT")} ({order.taxRate ?? order.branch?.taxRate ?? 15}%{" "}
            {t("included", "ተካቷል", "dabalameera")})
          </span>
          <span className="font-semibold tabular-nums text-on-surface">
            {formatCurrency(order.vat)}
          </span>
        </div>
        {order.deliveryFee > 0 && (
          <div className="flex items-center justify-between text-on-surface-muted">
            <span>
              {t("Delivery fee", "የማድረሻ ክፍያ", "Kaffaltii geessuu")}
              {order.deliveryZoneName ? ` · ${order.deliveryZoneName}` : ""}
            </span>
            <span className="font-semibold tabular-nums text-on-surface">
              {formatCurrency(order.deliveryFee)}
            </span>
          </div>
        )}
        <div className="flex items-center justify-between border-t border-outline-variant/60 pt-3">
          <span className="text-sm font-bold text-on-surface">
            {t("Total", "ጠቅላላ", "Waliigala")}
          </span>
          <span className="font-display text-2xl font-semibold tabular-nums text-primary">
            {formatCurrency(order.total)}
          </span>
        </div>
        <p className="text-[11px] leading-relaxed text-on-surface-faint">
          {t(
            "All prices include VAT — there is no service charge.",
            "ሁሉም ዋጋዎች ቫትን ያካትታሉ — የአገልግሎት ክፍያ የለም።",
            "Gatiin hundi VAT dabalatee dha — kaffaltiin tajaajilaa hin jiru.",
          )}
        </p>
      </div>

      <div className="mt-5 grid gap-2 sm:grid-cols-2">
        <Button
          variant="outline"
          size="md"
          onClick={onOpenReceipt}
          icon={<ReceiptText className="h-4 w-4" />}
        >
          {t("View receipt", "ደረሰኝ ይመልከቱ", "Nagahee ilaali")}
        </Button>
        <Button
          variant="primary"
          size="md"
          onClick={onOrderAgain}
          icon={<RotateCcw className="h-4 w-4" />}
        >
          {t("Order again", "እንደገና አዝዝ", "Irra Deebi'ii Ajaji")}
        </Button>
      </div>
    </section>
  );
}

/* ─── Receipt sheet ─────────────────────────────────────────────────────── */

interface ReceiptSheetProps {
  isOpen: boolean;
  onClose: () => void;
  order: PublicOrder;
}

export function ReceiptSheet({ isOpen, onClose, order }: ReceiptSheetProps) {
  const { t } = useLanguage();
  const tr = (value: Triple) => t(value[0], value[1], value[2]);

  const orderMeta = statusMetaOf(ORDER_STATUS_META, order.status);
  const paymentMeta = statusMetaOf(PAYMENT_STATUS_META, order.paymentStatus);
  const typeMeta = ORDER_TYPE_LABELS[order.orderType];
  const branchName = order.branch?.name
    ? t(
        order.branch.name,
        order.branch.nameAm ?? order.branch.name,
        order.branch.nameOm ?? order.branch.name,
      )
    : t("Branch", "ቅርንጫፍ", "Damee");
  const methodLabel = order.paymentMethod
    ? labelOf(PAYMENT_METHOD_LABELS, order.paymentMethod.toUpperCase())
    : null;
  const reference =
    order.paymentReference ?? order.latestPaymentAttempt?.reference ?? null;

  return (
    <Sheet
      isOpen={isOpen}
      onClose={onClose}
      title={t("Receipt", "ደረሰኝ", "Nagahee")}
      description={`${t("Order", "ትዕዛዝ", "Ajaja")} #${order.orderNumber}`}
      widthClass="sm:w-[430px] lg:w-[460px]"
      closeLabel={t("Close", "ዝጋ", "Cufi")}
      footer={
        <div className="flex gap-2">
          <Button variant="outline" size="md" className="flex-1" onClick={onClose}>
            {t("Close", "ዝጋ", "Cufi")}
          </Button>
          <Button
            variant="primary"
            size="md"
            className="flex-1"
            onClick={() => window.print()}
            icon={<Printer className="h-4 w-4" />}
          >
            {t("Print receipt", "ደረሰኝ አትም", "Nagahee Maxxansi")}
          </Button>
        </div>
      }
    >
      <article className="space-y-4 text-xs">
        <header className="space-y-1 border-b border-dashed border-outline-variant pb-4 text-center">
          <p className="font-display text-xl font-semibold text-on-surface">
            {branchName}
          </p>
          {order.branch?.address && (
            <p className="text-[11px] leading-relaxed text-on-surface-muted">
              {order.branch.address}
            </p>
          )}
          {order.branch?.phone && (
            <p className="text-[11px] tabular-nums text-on-surface-muted">
              {order.branch.phone}
            </p>
          )}
          {order.branch?.tin && (
            <p className="text-[10px] tabular-nums text-on-surface-faint">
              {t("TIN", "የቲን ቁጥር", "Lakkoofsa TIN")}: {order.branch.tin}
            </p>
          )}
        </header>

        <section className="flex flex-wrap items-start justify-between gap-2 rounded-xl bg-surface-container-low/70 p-3.5">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-on-surface-muted">
              {t("Order", "ትዕዛዝ", "Ajaja")}
            </p>
            <p className="font-display text-2xl font-semibold text-primary">
              #{order.orderNumber}
            </p>
            <p className="mt-0.5 text-[11px] tabular-nums text-on-surface-muted">
              {formatDateTime(order.createdAt)}
            </p>
          </div>
          <div className="flex flex-col items-end gap-1.5">
            <StatusBadge tone={orderMeta.tone} size="sm" dot>
              {tr(orderMeta.label)}
            </StatusBadge>
            <StatusBadge tone={paymentMeta.tone} size="sm">
              {tr(paymentMeta.label)}
            </StatusBadge>
          </div>
        </section>

        <section className="grid grid-cols-2 gap-2 text-[11px]">
          <div className="rounded-xl border border-outline-variant/50 p-3">
            <p className="text-[10px] font-bold uppercase tracking-wider text-on-surface-muted">
              {t("Fulfilment", "አፈጻጸም", "Raawwii")}
            </p>
            <p className="mt-1 font-bold text-on-surface">{tr(typeMeta)}</p>
            {order.orderType === "DINE_IN" && order.tableNumber && (
              <p className="mt-0.5 text-on-surface-muted">
                {t("Table", "ጠረጴዛ", "Minjaa")} #{order.tableNumber}
              </p>
            )}
            {order.orderType === "DELIVERY" && (
              <p className="mt-0.5 leading-relaxed text-on-surface-muted">
                {order.deliveryZoneName ? `${order.deliveryZoneName} · ` : ""}
                {order.deliveryAddress?.line1 ?? ""}
              </p>
            )}
          </div>
          <div className="rounded-xl border border-outline-variant/50 p-3">
            <p className="text-[10px] font-bold uppercase tracking-wider text-on-surface-muted">
              {t("Customer", "ደንበኛ", "Maamila")}
            </p>
            <p className="mt-1 font-bold text-on-surface">{order.customerName}</p>
            {order.customerPhone && (
              <p className="mt-0.5 tabular-nums text-on-surface-muted">
                {order.customerPhone}
              </p>
            )}
          </div>
        </section>

        <section>
          <p className="mb-2 text-[10px] font-bold uppercase tracking-wider text-on-surface-muted">
            {t("Items", "እቃዎች", "Meeshaalee")}
          </p>
          <ul className="divide-y divide-outline-variant/40 rounded-xl border border-outline-variant/50">
            {order.items.map((item) => (
              <li key={item.id} className="flex items-start justify-between gap-3 px-3 py-2.5">
                <div className="min-w-0">
                  <p className="font-semibold text-on-surface">
                    <span className="mr-1 tabular-nums text-on-surface-muted">
                      {item.quantity}×
                    </span>
                    {t(
                      item.name,
                      item.nameAm ?? item.name,
                      item.nameOm ?? item.name,
                    )}
                  </p>
                  {item.selectedOptions && item.selectedOptions.length > 0 && (
                    <p className="mt-0.5 text-[10px] leading-relaxed text-on-surface-muted">
                      {item.selectedOptions
                        .map((option) =>
                          t(
                            option.optionName,
                            option.optionNameAm ?? option.optionName,
                            option.optionNameOm ?? option.optionName,
                          ),
                        )
                        .join(" · ")}
                    </p>
                  )}
                  {item.notes && (
                    <p className="mt-0.5 text-[10px] text-on-surface-faint">
                      {item.notes}
                    </p>
                  )}
                </div>
                <span className="shrink-0 font-bold tabular-nums text-on-surface">
                  {formatCurrency(item.subtotal)}
                </span>
              </li>
            ))}
          </ul>
        </section>

        {order.notes && (
          <p className="rounded-xl border border-outline-variant/50 bg-surface-container-low/60 px-3 py-2.5 leading-relaxed text-on-surface-muted">
            <span className="block text-[10px] font-bold uppercase tracking-wider text-on-surface-faint">
              {t("Order notes", "የትዕዛዝ ማስታወሻ", "Yaada ajajaa")}
            </span>
            {order.notes}
          </p>
        )}

        <section className="space-y-1.5 rounded-xl bg-surface-container-low/70 p-3.5">
          <div className="flex justify-between text-on-surface-muted">
            <span>{t("Subtotal", "ድምር", "Ida'ama")}</span>
            <span className="font-semibold tabular-nums text-on-surface">
              {formatCurrency(order.subtotal)}
            </span>
          </div>
          <div className="flex justify-between text-on-surface-muted">
            <span>
              {t("VAT", "ቫት", "VAT")} ({order.taxRate ?? order.branch?.taxRate ?? 15}%)
            </span>
            <span className="font-semibold tabular-nums text-on-surface">
              {formatCurrency(order.vat)}
            </span>
          </div>
          {order.deliveryFee > 0 && (
            <div className="flex justify-between text-on-surface-muted">
              <span>{t("Delivery fee", "የማድረሻ ክፍያ", "Kaffaltii geessuu")}</span>
              <span className="font-semibold tabular-nums text-on-surface">
                {formatCurrency(order.deliveryFee)}
              </span>
            </div>
          )}
          <div className="flex items-center justify-between border-t border-outline-variant/60 pt-2">
            <span className="text-sm font-bold text-on-surface">
              {t("Total", "ጠቅላላ", "Waliigala")}
            </span>
            <span className="font-display text-xl font-semibold tabular-nums text-primary">
              {formatCurrency(order.total)}
            </span>
          </div>
        </section>

        <section className="space-y-1.5 rounded-xl border border-outline-variant/50 p-3.5 text-[11px]">
          <p className="text-[10px] font-bold uppercase tracking-wider text-on-surface-muted">
            {t("Payment", "ክፍያ", "Kaffaltii")}
          </p>
          <div className="flex items-center justify-between">
            <span className="text-on-surface-muted">
              {t("Status", "ሁኔታ", "Haala")}
            </span>
            <StatusBadge tone={paymentMeta.tone} size="sm">
              {tr(paymentMeta.label)}
            </StatusBadge>
          </div>
          {methodLabel && (
            <div className="flex justify-between">
              <span className="text-on-surface-muted">
                {t("Method", "የክፍያ ዘዴ", "Mala kaffaltii")}
              </span>
              <span className="font-semibold text-on-surface">
                {t(methodLabel[0], methodLabel[1], methodLabel[2])}
              </span>
            </div>
          )}
          {reference && (
            <div className="flex justify-between gap-3">
              <span className="text-on-surface-muted">
                {t("Reference", "ማጣቀሻ", "Wabii")}
              </span>
              <span className="truncate font-mono font-bold text-on-surface">
                {reference}
              </span>
            </div>
          )}
          {order.paidAt && (
            <div className="flex justify-between gap-3">
              <span className="text-on-surface-muted">
                {t("Paid at", "የተከፈለበት", "Kaffalame")}
              </span>
              <span className="font-semibold tabular-nums text-on-surface">
                {formatDateTime(order.paidAt)}
              </span>
            </div>
          )}
        </section>

        <p className="text-center text-[10px] text-on-surface-faint">
          {t(
            "Thank you for dining with us.",
            "ከእኛ ጋር ስለተመገቡ እናመሰግናለን።",
            "Nu waliin waan nyaataniif galatoomaa.",
          )}
        </p>
      </article>
    </Sheet>
  );
}
