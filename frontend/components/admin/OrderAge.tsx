"use client";

import { useEffect, useState } from "react";
import { Clock } from "lucide-react";

import { useLanguage } from "@/contexts/LanguageContext";
import type { AdminOrder } from "@/types";
import { orderUrgency } from "@/lib/orderUrgency";

type UrgencyOrder = Pick<
  AdminOrder,
  "status" | "createdAt" | "updatedAt" | "paidAt" | "statusHistory"
>;

function formatMinutesLabel(
  minutes: number,
  t: (en: string, am?: string, om?: string) => string,
): string {
  const total = Math.max(0, Math.round(minutes));
  if (total < 1) return t("just now", "አሁን ብቻ", "Ammauma");
  const unitMin = t("min", "ደቂቃ", "daqiiqaa");
  if (total < 60) return `${total} ${unitMin}`;
  const hours = Math.floor(total / 60);
  const rest = total % 60;
  const unitHour = t("h", "ሰዓት", "sa'aatii");
  return rest > 0
    ? `${hours} ${unitHour} ${rest} ${unitMin}`
    : `${hours} ${unitHour}`;
}

interface OrderAgeProps {
  order: UrgencyOrder;
  className?: string;
}

/**
 * Live age + stall indicator for an order. Ticks every 30 seconds and uses the
 * shared urgency helper so every admin surface agrees on what is overdue.
 */
export default function OrderAge({ order, className = "" }: OrderAgeProps) {
  const { t } = useLanguage();
  const [now, setNow] = useState<number>(() => Date.now());

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, []);

  const urgency = orderUrgency(order, now);
  const ageLabel = formatMinutesLabel(urgency.ageMs / 60_000, t);
  const stageLabel = formatMinutesLabel(urgency.stageAgeMs / 60_000, t);
  const isActive = urgency.thresholdMinutes !== null;

  const toneClass = urgency.isOverdue
    ? "text-danger bg-danger-container/70 ring-danger/25"
    : urgency.level === "watch"
      ? "text-warning bg-warning-container/70 ring-warning/25"
      : "text-on-surface-muted bg-surface-container/70 ring-outline-variant/40";

  const stateLabel = urgency.isOverdue
    ? `${t("Overdue", "ዘግይቷል", "Tureera")} ${stageLabel}`
    : urgency.noMovement
      ? `${t("No movement", "እንቅስቃሴ የለም", "Sochii hin jiru")} ${stageLabel}`
      : null;

  const ariaLabel =
    isActive && stateLabel
      ? `${t("Order age", "የትዕዛዝ ዕድሜ", "Umurii ajajaa")} ${ageLabel} · ${stateLabel}`
      : `${t("Order age", "የትዕዛዝ ዕድሜ", "Umurii ajajaa")} ${ageLabel}`;

  return (
    <span
      className={`inline-flex items-center gap-1.5 ${className}`}
      aria-label={ariaLabel}
      data-urgency={urgency.level}
      data-overdue={urgency.isOverdue ? "true" : "false"}
    >
      <span className="inline-flex items-center gap-1 text-[11px] font-semibold tabular-nums text-on-surface-muted">
        <Clock className="h-3 w-3" aria-hidden="true" />
        {ageLabel}
      </span>
      {isActive && stateLabel && (
        <span
          className={`inline-flex items-center rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none tabular-nums ring-1 ring-inset ${toneClass}`}
        >
          {stateLabel}
        </span>
      )}
    </span>
  );
}

export { OrderAge, formatMinutesLabel };
