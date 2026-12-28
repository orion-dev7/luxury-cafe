"use client";

import { Check } from "lucide-react";

import { useLanguage } from "@/contexts/LanguageContext";

/* ─── Compact progress: Details → Payment ───────────────────────────────── */

type StepKey = "details" | "pay";

const STEP_LABELS: Record<StepKey, readonly [string, string, string]> = {
  details: ["Details", "ዝርዝር", "Bal'ina"],
  pay: ["Payment", "ክፍያ", "Kaffaltii"],
};

const STEP_ORDER: readonly StepKey[] = ["details", "pay"];

export default function CheckoutProgress({ current }: { current: StepKey }) {
  const { t } = useLanguage();
  const currentIndex = STEP_ORDER.indexOf(current);

  return (
    <div className="mb-4 rounded-xl border border-outline-variant/60 bg-surface-container-lowest px-3 py-2.5 shadow-xs">
      <ol
        aria-label={t("Checkout progress", "የክፍያ ሂደት", "Adeemsa kaffaltii")}
        className="flex items-center gap-2"
      >
        {STEP_ORDER.map((step, index) => {
          const label = STEP_LABELS[step];
          const isComplete = index < currentIndex;
          const isCurrent = index === currentIndex;
          return (
            <li
              key={step}
              className="flex min-w-0 flex-1 items-center gap-2"
              aria-current={isCurrent ? "step" : undefined}
            >
              <div className="flex min-w-0 items-center gap-2">
                <span
                  className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[10px] font-bold ${
                    isComplete
                      ? "bg-accent text-on-accent"
                      : isCurrent
                        ? "bg-primary text-on-primary shadow-xs"
                        : "bg-surface-container-high text-on-surface-faint"
                  }`}
                >
                  {isComplete ? (
                    <Check className="h-3 w-3" aria-hidden="true" />
                  ) : (
                    index + 1
                  )}
                </span>
                <span
                  className={`truncate text-[11px] font-semibold sm:text-xs ${
                    isCurrent
                      ? "text-on-surface"
                      : isComplete
                        ? "text-on-surface-muted"
                        : "text-on-surface-faint"
                  }`}
                >
                  {t(label[0], label[1], label[2])}
                </span>
              </div>
              {index < STEP_ORDER.length - 1 && (
                <span
                  aria-hidden="true"
                  className={`h-px min-w-4 flex-1 ${
                    isComplete ? "bg-accent/50" : "bg-outline-variant"
                  }`}
                />
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
}
