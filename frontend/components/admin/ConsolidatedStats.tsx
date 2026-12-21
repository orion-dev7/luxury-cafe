"use client";

import { TrendingUp, TrendingDown, Receipt, RefreshCw } from "lucide-react";

function formatCurrency(value: number) {
  return `${value.toLocaleString(undefined, { maximumFractionDigits: 0 })} ETB`;
}

interface ConsolidatedStatsProps {
  branchCount: number;
  todayRevenue: number;
  todayOrders: number;
  best: { id: string; name: string; revenue: number; orderCount: number } | null;
  worst: { id: string; name: string; revenue: number; orderCount: number } | null;
  totalLowStock: number;
}

export function ConsolidatedStats({
  branchCount,
  todayRevenue,
  todayOrders,
  best,
  worst,
  totalLowStock,
}: ConsolidatedStatsProps) {
  const stats = [
    {
      label: "Branches",
      value: String(branchCount),
      sub: "active locations",
      icon: RefreshCw,
      tone: "bg-primary text-white",
    },
    {
      label: "Total Revenue (Today)",
      value: formatCurrency(todayRevenue),
      sub: best ? `led by ${best.name}` : "across all branches",
      icon: TrendingUp,
      tone: "bg-emerald-500 text-white",
    },
    {
      label: "Orders Today",
      value: String(todayOrders),
      sub:
        worst && branchCount > 1
          ? `${worst.name} needs attention`
          : "all completed orders",
      icon: Receipt,
      tone: "bg-blue-500 text-white",
    },
    {
      label: "Low Stock Items",
      value: String(totalLowStock),
      sub: "need restocking",
      icon: TrendingDown,
      tone: "bg-rose-500 text-white",
    },
  ];

  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {stats.map((stat) => {
        const Icon = stat.icon;
        return (
          <div key={stat.label} className="bg-surface-container-lowest border border-outline-variant/50 rounded-2xl p-5 flex items-center gap-4">
            <span className={`w-12 h-12 rounded-xl flex items-center justify-center shrink-0 ${stat.tone}`}>
              <Icon className="w-6 h-6" />
            </span>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-on-surface-faint">{stat.label}</p>
              <p className="text-xl font-black text-on-surface tracking-tight truncate">{stat.value}</p>
              <p className="text-[11px] text-on-surface-faint truncate">{stat.sub}</p>
            </div>
          </div>
        );
      })}
    </div>
  );
}