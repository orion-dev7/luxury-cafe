"use client";

import { TrendingUp, TrendingDown, Receipt } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { adminApi } from "@/lib/api/admin";

function formatCurrency(value: number) {
  return `${value.toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} ETB`;
}

interface ExpenseSummaryProps {
  branchId?: string;
}

export function ExpenseSummary({ branchId }: ExpenseSummaryProps) {
  const { data: summary, isLoading } = useQuery({
    queryKey: ["adminExpenseSummary", branchId],
    queryFn: () => adminApi.getExpenseSummary(branchId),
    enabled: true,
  });

  if (isLoading || !summary) {
    return (
      <div className="bg-surface-container-lowest border border-outline-variant/50 rounded-2xl p-5 animate-pulse">
        <div className="flex flex-col gap-2">
          <div className="h-3 w-24 rounded bg-surface-container-high" />
          <div className="h-7 w-36 rounded bg-surface-container-high mt-2" />
          <div className="h-3 w-52 rounded bg-surface-container-high mt-2" />
        </div>
      </div>
    );
  }

  const isUp = (summary.changePercent ?? 0) >= 0;

  return (
    <div className="bg-surface-container-lowest border border-outline-variant/50 rounded-2xl p-5">
      <div className="flex items-center justify-between">
        <p className="text-[10px] uppercase tracking-wider font-bold text-on-surface-faint">
          This Month vs Last Month
        </p>

        <div className="w-8 h-8 rounded-xl bg-red-50 flex items-center justify-center">
          <Receipt className="w-4 h-4 text-red-600" />
        </div>
      </div>

      <p className="text-2xl font-bold text-on-surface mt-3">
        {formatCurrency(summary.thisMonthTotal)}
      </p>

      <p className="flex items-center gap-1 text-[11px] font-bold mt-1.5">
        {summary.changePercent !== null ? (
          <>
            <span
              className={`inline-flex items-center gap-1 ${
                isUp ? "text-red-600" : "text-emerald-600"
              }`}
            >
              {isUp ? (
                <TrendingUp className="w-3.5 h-3.5" />
              ) : (
                <TrendingDown className="w-3.5 h-3.5" />
              )}
              {Math.abs(Math.round(summary.changePercent))}%
            </span>
            <span className="text-on-surface-faint">vs last month</span>
          </>
        ) : (
          <span className="text-on-surface-faint">No last-month data</span>
        )}
      </p>

      <p className="text-xs text-on-surface-muted mt-3">
        {summary.thisMonthCount} expense
        {summary.thisMonthCount === 1 ? "" : "s"} recorded this month
      </p>
    </div>
  );
}
