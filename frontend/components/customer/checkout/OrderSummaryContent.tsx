"use client";

import { AlertCircle, RefreshCw } from "lucide-react";

import { useLanguage } from "@/contexts/LanguageContext";
import type { OrderQuote } from "@/types";
import { formatCurrency } from "@/lib/format";
import { Skeleton } from "@/components/shared/Skeleton";

/* ─── Summary content (shared by desktop sticky / mobile collapsible) ──── */

export interface SummaryContentProps {
  quote?: OrderQuote;
  quoteFetching: boolean;
  quotePending: boolean;
  quoteErrorMessage: string | null;
  quotePlaceholder: string | null;
  isEstimate: boolean;
  totalItems: number;
  onRetry: () => void;
}

export default function OrderSummaryContent({
  quote,
  quoteFetching,
  quotePending,
  quoteErrorMessage,
  quotePlaceholder,
  isEstimate,
  totalItems,
  onRetry,
}: SummaryContentProps) {
  const { t } = useLanguage();

  if (quoteErrorMessage) {
    return (
      <div
        role="alert"
        className="space-y-2.5 rounded-xl border border-danger/30 bg-danger-container/70 p-3.5 text-xs text-on-danger-container"
      >
        <p className="flex items-start gap-2 font-semibold leading-relaxed">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{quoteErrorMessage}</span>
        </p>
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex h-11 items-center gap-1.5 rounded-lg border border-danger/25 bg-surface-container-lowest px-3 text-[11px] font-bold text-danger transition-colors hover:bg-surface-container-low"
        >
          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
          {t("Recalculate", "እንደገና አስላ", "Irra Deebi'ii Shallagi")}
        </button>
      </div>
    );
  }

  if (!quote) {
    if (quotePlaceholder) {
      return (
        <p className="rounded-xl border border-outline-variant/60 bg-surface-container/50 p-3.5 text-xs leading-relaxed text-on-surface-muted">
          {quotePlaceholder}
        </p>
      );
    }
    return (
      <div
        role="status"
        aria-live="polite"
        className="space-y-3 rounded-xl border border-outline-variant/50 bg-surface-container/40 p-3.5"
      >
        <div className="flex items-center justify-between gap-3">
          <Skeleton height={12} width="45%" />
          <Skeleton height={12} width={70} />
        </div>
        <div className="flex items-center justify-between gap-3">
          <Skeleton height={12} width="35%" />
          <Skeleton height={12} width={64} />
        </div>
        <div className="flex items-center justify-between gap-3 border-t border-outline-variant/50 pt-3">
          <Skeleton height={16} width="25%" />
          <Skeleton height={20} width={92} />
        </div>
        <p className="flex items-center gap-2 text-[11px] text-on-surface-muted">
          <RefreshCw
            className={`h-3.5 w-3.5 ${quoteFetching ? "animate-spin" : ""}`}
            aria-hidden="true"
          />
          {t(
            "Calculating your total…",
            "ጠቅላላውን በማስላት ላይ…",
            "Waliigala kee shallagaa jira…",
          )}
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-2.5 text-sm">
      <div className="flex items-center justify-between gap-3 text-on-surface-muted">
        <span>
          {t("Subtotal", "ድምር", "Ida'ama")} ·{" "}
          <span className="tabular-nums">{totalItems}</span>{" "}
          {totalItems === 1
            ? t("item", "እቃ", "meeshaa")
            : t("items", "እቃዎች", "meeshaalee")}
        </span>
        <span className="font-semibold tabular-nums text-on-surface">
          {formatCurrency(quote.subtotal)}
        </span>
      </div>

      {quote.deliveryFee > 0 && (
        <div className="flex items-center justify-between gap-3 text-on-surface-muted">
          <span>
            {t("Delivery fee", "የማድረሻ ክፍያ", "Kaffaltii Geessuu")}
            {quote.zoneName ? (
              <span className="block text-[11px] text-on-surface-faint">
                {quote.zoneName}
              </span>
            ) : null}
          </span>
          <span className="font-semibold tabular-nums text-on-surface">
            {formatCurrency(quote.deliveryFee)}
          </span>
        </div>
      )}

      <div className="flex items-center justify-between gap-3 text-on-surface-muted">
        <span>
          {t("VAT (included)", "ተጨማሪ እሴት ታክስ (ተካቷል)", "VAT (dabalameera)")}
        </span>
        <span className="font-semibold tabular-nums text-on-surface">
          {formatCurrency(quote.vat)}
        </span>
      </div>

      <div className="flex items-center justify-between gap-3 border-t border-outline-variant/60 pt-2.5">
        <span className="font-bold text-on-surface">
          {t("Total", "ጠቅላላ", "Waliigala")}
        </span>
        <span className="font-display text-2xl font-semibold tabular-nums text-primary">
          {formatCurrency(quote.total)}
        </span>
      </div>

      {quotePending && (
        <p
          role="status"
          aria-live="polite"
          className="flex items-center gap-1.5 text-[11px] leading-relaxed text-on-surface-muted"
        >
          <RefreshCw
            className={`h-3.5 w-3.5 shrink-0 ${quoteFetching ? "animate-spin" : ""}`}
            aria-hidden="true"
          />
          {isEstimate
            ? t(
                "Estimated total — confirming with the branch…",
                "ግምታዊ ጠቅላላ — ከቅርንጫፉ ጋር በማረጋገጥ ላይ…",
                "Waliigala tilmaamaa — damee waliin mirkaneessaa jira…",
              )
            : t(
                "Updating total…",
                "ጠቅላላውን በማዘመን ላይ…",
                "Waliigala haaromsaa jira…",
              )}
        </p>
      )}

      {quotePlaceholder && (
        <p className="rounded-lg border border-outline-variant/60 bg-surface-container/40 px-3 py-2 text-[11px] leading-relaxed text-on-surface-muted">
          {quotePlaceholder}
        </p>
      )}

      <p className="rounded-lg bg-surface-container/50 px-3 py-2 text-[11px] leading-relaxed text-on-surface-muted">
        {(() => {
          const rate =
            typeof quote.taxRate === "number" && Number.isFinite(quote.taxRate)
              ? quote.taxRate
              : null;
          const rateLabel =
            rate === null
              ? null
              : Number.isInteger(rate)
                ? String(rate)
                : rate.toFixed(1);
          return rateLabel
            ? t(
                `All prices include ${rateLabel}% VAT — there is no service charge. The branch recalculates and confirms this total when you place the order.`,
                `ሁሉም ዋጋዎች ${rateLabel}% ተጨማሪ እሴት ታክስን ያካትታሉ — የአገልግሎት ክፍያ የለም። ትዕዛዙን ሲያስቀምጡ ቅርንጫፉ ጠቅላላውን እንደገና አስልቶ ያረጋግጣል።`,
                `Gatiin hundi VAT ${rateLabel}% dabalatee dha — kaffaltiin tajaajilaa hin jiru. Yeroo ajaja kennitu dameen waliigala kana irra deebi'ee shallagitee mirkaneessa.`,
              )
            : t(
                "All prices include VAT — there is no service charge. The branch recalculates and confirms this total when you place the order.",
                "ሁሉም ዋጋዎች ተጨማሪ እሴት ታክስን ያካትታሉ — የአገልግሎት ክፍያ የለም። ትዕዛዙን ሲያስቀምጡ ቅርንጫፉ ጠቅላላውን እንደገና አስልቶ ያረጋግጣል።",
                "Gatiin hundi VAT dabalatee dha — kaffaltiin tajaajilaa hin jiru. Yeroo ajaja kennitu dameen waliigala kana irra deebi'ee shallagitee mirkaneessa.",
              );
        })()}
      </p>
    </div>
  );
}
