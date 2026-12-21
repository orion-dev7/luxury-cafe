"use client";

import { TrendingUp, TrendingDown, Building2, Activity, Users } from "lucide-react";

function formatCurrency(value: number) {
  return `${value.toLocaleString(undefined, { maximumFractionDigits: 0 })} ETB`;
}

export interface BranchComparisonData {
  id: string;
  name: string;
  nameAm?: string;
  address?: string;
  phone?: string;
  revenue: number;
  orderCount: number;
  avgTicket: number;
  weekRevenue: number;
  revenueChange: number;
  activeOrders: number;
  tables: { total: number; occupied: number };
  staffCount: number;
  lowStockCount: number;
  revenueShare: number;
  lowStock: { name: string; currentQuantity: number; minQuantity: number; unit: string }[];
}

export function BranchComparisonCard({
  branch,
  isBest = false,
  isWorst = false,
}: {
  branch: BranchComparisonData;
  isBest?: boolean;
  isWorst?: boolean;
}) {
  const occupancy = branch.tables.total > 0
    ? Math.round((branch.tables.occupied / branch.tables.total) * 100)
    : 0;

  return (
    <div className="bg-surface-container-lowest border border-outline-variant/50 rounded-2xl p-5 space-y-4">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <span className="w-10 h-10 rounded-xl bg-surface-container-high text-on-surface-muted flex items-center justify-center shrink-0">
            <Building2 className="w-5 h-5" />
          </span>
          <div className="min-w-0">
            <h3 className="font-bold text-on-surface truncate">{branch.name}</h3>
            <p className="text-[11px] text-on-surface-faint truncate">{branch.address || "Branch"}</p>
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {isBest && (
            <span className="px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold">
              Best Today
            </span>
          )}
          {isWorst && (
            <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-700 border border-amber-200 text-[10px] font-bold">
              Slowest
            </span>
          )}
        </div>
      </div>

      <div className="flex items-end justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold text-on-surface-faint">Revenue today</p>
          <p className="text-2xl font-black text-on-surface tracking-tight">{formatCurrency(branch.revenue)}</p>
        </div>
        <div className="text-right">
          <p className="text-[11px] font-semibold text-on-surface-faint">Share</p>
          <p className="flex items-center justify-end gap-1 text-sm font-black text-on-surface-muted">
            {branch.revenueShare > 0 && <TrendingUp className="w-3.5 h-3.5 text-emerald-500" />}
            {branch.revenueShare}%
          </p>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-3 text-center">
        <div className="bg-surface-container rounded-xl py-2.5">
          <p className="text-base font-black text-on-surface">{branch.orderCount}</p>
          <p className="text-[10px] font-semibold text-on-surface-faint uppercase tracking-wide">Orders</p>
        </div>
        <div className="bg-surface-container rounded-xl py-2.5">
          <p className="text-base font-black text-on-surface">{formatCurrency(branch.avgTicket)}</p>
          <p className="text-[10px] font-semibold text-on-surface-faint uppercase tracking-wide">Avg Ticket</p>
        </div>
        <div className="bg-surface-container rounded-xl py-2.5">
          <p className="text-base font-black text-on-surface">{branch.activeOrders}</p>
          <p className="text-[10px] font-semibold text-on-surface-faint uppercase tracking-wide">Active</p>
        </div>
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between text-[11px] font-semibold text-on-surface-muted">
          <span className="flex items-center gap-1.5">
            <Activity className="w-3.5 h-3.5 text-on-surface-faint" />
            Table occupancy
          </span>
          <span className="text-on-surface-muted">
            {branch.tables.occupied}/{branch.tables.total} ({occupancy}%)
          </span>
        </div>
        <div className="h-1.5 rounded-full bg-surface-container-high overflow-hidden">
          <div
            className={`h-full rounded-full transition-all ${
              occupancy >= 70 ? "bg-rose-500" : occupancy >= 40 ? "bg-amber-400" : "bg-emerald-500"
            }`}
            style={{ width: `${occupancy}%` }}
          />
        </div>

        <div className="flex items-center justify-between text-[11px] font-semibold text-on-surface-muted pt-1">
          <span className="flex items-center gap-1.5">
            <Users className="w-3.5 h-3.5 text-on-surface-faint" />
            Staff on duty
          </span>
          <span className="text-on-surface-muted">{branch.staffCount}</span>
        </div>

        <div className="flex items-center justify-between text-[11px] font-semibold text-on-surface-muted">
          <span className="flex items-center gap-1.5">
            <TrendingDown className="w-3.5 h-3.5 text-on-surface-faint" />
            Low stock
          </span>
          {branch.lowStockCount > 0 ? (
            <span className="text-rose-600 font-bold">{branch.lowStockCount} items</span>
          ) : (
            <span className="text-emerald-600">OK</span>
          )}
        </div>
      </div>
    </div>
  );
}