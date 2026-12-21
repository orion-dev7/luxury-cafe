"use client";

import React from "react";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { useCart } from "@/contexts/CartContext";
import { useLanguage } from "@/contexts/LanguageContext";

export function ActiveOrderBanner() {
  const { t } = useLanguage();
  const { draftOrderId, trackingCode } = useCart();

  if (!draftOrderId || !trackingCode) return null;

  return (
    <div className="w-full bg-linear-to-r from-primary/15 via-primary/10 to-primary/5 border-b border-primary/20 backdrop-blur-md sticky top-0 z-40 px-4 py-3 shadow-sm transition-all animate-in fade-in slide-in-from-top-2 duration-300">
      <div className="max-w-3xl mx-auto flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary text-on-primary font-mono text-sm font-black shadow-sm">
            #{trackingCode}
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-primary opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2 w-2 bg-primary"></span>
              </span>
              <p className="text-xs font-bold text-on-surface truncate">
                {t("Active Selection Code", "ንቁ የመከታተያ ኮድ")}
              </p>
            </div>
            <p className="text-[11px] text-outline truncate">
              {t(
                "Show code to waiter or track status",
                "ኮዱን ለአስተናጋጁ ያሳዩ ወይም ሁኔታውን ይከታተሉ",
              )}
            </p>
          </div>
        </div>

        <Link
          href="/checkout"
          className="inline-flex items-center gap-1 shrink-0 px-3 py-1.5 rounded-full bg-primary text-on-primary text-xs font-bold hover:opacity-90 transition-all shadow-sm"
        >
          <span>{t("Track", "ተከታተል")}</span>
          <ChevronRight className="w-3.5 h-3.5" />
        </Link>
      </div>
    </div>
  );
}
