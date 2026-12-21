"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useBranch } from "@/contexts/BranchContext";
import { adminApi, type CashierPerformanceData } from "@/lib/api/admin";
import { LoadingSpinner } from "@/components/shared/LoadingSpinner";
import ErrorState from "@/components/shared/ErrorState";
import {
  TrendingUp,
  Users,
  Wallet,
  Banknote,
  Star,
  Receipt,
  CreditCard,
  BarChart3,
  Clock,
  CheckCircle2,
  Smartphone,
  ShoppingBag,
} from "lucide-react";

type Range = "TODAY" | "WEEK" | "MONTH";

function formatCurrency(value: number) {
  return value.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export default function CashierPerformancePage() {
  const { selectedBranch } = useBranch();
  const branchId = selectedBranch?.id;

  const { data: userProfile } = useQuery({
    queryKey: ["adminUser"],
    queryFn: adminApi.getMe,
  });

  const isManagerOrOwner = userProfile?.role === "OWNER" || userProfile?.role === "MANAGER";

  // If Manager/Owner, fetch cashiers to populate a dropdown
  const { data: cashiers = [] } = useQuery({
    queryKey: ["cashiers", branchId || "all"],
    queryFn: async () => {
      const all = await adminApi.getStaff(branchId);
      return (all || [])
        .filter((s) => s.role === "CASHIER")
        .map((s) => ({ id: s.id || (s as { _id?: string })._id || "", name: s.name }));
    },
    enabled: !!isManagerOrOwner,
  });

  const [selectedCashierId, setSelectedCashierId] = useState<string>("ALL");

  const effectiveCashierId = isManagerOrOwner && selectedCashierId !== "ALL"
    ? selectedCashierId
    : (isManagerOrOwner ? undefined : userProfile?.id);

  const effectiveCashierName = isManagerOrOwner && selectedCashierId !== "ALL"
    ? cashiers.find(c => c.id === effectiveCashierId)?.name || "Selected Cashier"
    : (isManagerOrOwner ? "All Cashiers" : (userProfile?.name || "Cashier"));


  const [range, setRange] = useState<Range>("TODAY");

  const { data: apiResponse, isLoading, isError } = useQuery({
    queryKey: ["cashierPerformance", branchId, range, effectiveCashierId],
    queryFn: () => adminApi.getCashierPerformance({ branchId: branchId || "", range, cashierId: effectiveCashierId }),
  });

  type PerformanceData = CashierPerformanceData & {
    totalSales?: number;
    avgTransactionValue?: number;
  };

  const data: PerformanceData = (apiResponse?.data || {}) as PerformanceData;
  const rangeLabel = range === "TODAY" ? "Today" : range === "WEEK" ? "This Week" : "This Month";

  const totalPayments =
    (data?.paymentBreakdown?.cash || 0) +
    (data?.paymentBreakdown?.card || 0) +
    (data?.paymentBreakdown?.transfer || 0);

  const paymentBreakdown = [
    { label: "Cash", value: data?.paymentBreakdown?.cash || 0, color: "bg-success", textColor: "text-success", bg: "bg-success-container", icon: Banknote },
    { label: "Card", value: data?.paymentBreakdown?.card || 0, color: "bg-info", textColor: "text-info", bg: "bg-info-container", icon: CreditCard },
    { label: "Transfer", value: data?.paymentBreakdown?.transfer || 0, color: "bg-accent", textColor: "text-accent", bg: "bg-accent-container", icon: Smartphone },
  ];

  const shiftHistory = data?.shiftHistory || [];
  const waiterBreakdown = data?.waiterBreakdown || [];
  const chartData = data?.chartData || [];
  const chartMax = chartData.length > 0 ? Math.max(...chartData.map((d) => d.value)) || 1 : 1;
  const todayDayIndex = new Date().getDay(); // 0=Sun, 1=Mon...
  // chartData is Mon-Sun indexed 0-6
  const todayChartIndex = todayDayIndex === 0 ? 6 : todayDayIndex - 1;

  if (isLoading || !userProfile) {
    return (
      <div className="flex items-center justify-center py-24">
        <LoadingSpinner size="md" label="Loading performance data…" />
      </div>
    );
  }

  if (isError) {
    return (
      <ErrorState
        title="Failed to load performance data"
        className="py-16"
      />
    );
  }

  return (
    <div className="space-y-8">

      {/* ── Header ── */}
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-3 mb-1">
            <div className="w-10 h-10 bg-success-container rounded-xl flex items-center justify-center">
              <TrendingUp className="w-5 h-5 text-success" />
            </div>
            <h1 className="text-2xl font-black text-on-surface tracking-tight">
              {isManagerOrOwner ? "Cashier Performance" : "My Performance"}
            </h1>
          </div>
          <p className="text-on-surface-muted text-sm pl-1">
            {effectiveCashierName} · Cashier · {rangeLabel}
          </p>
        </div>

        <div className="flex items-center gap-3">
          {isManagerOrOwner && cashiers.length > 0 && (
            <select
              value={selectedCashierId}
              onChange={(e) => setSelectedCashierId(e.target.value)}
              className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-outline-variant/50 bg-surface-container-lowest text-on-surface-muted focus:outline-none focus:ring-2 focus:ring-primary/10"
            >
              <option value="ALL">All Cashiers</option>
              {cashiers.map(c => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          )}

          <div className="flex bg-surface-container-high p-1 rounded-xl self-start sm:self-auto">
            {(["TODAY", "WEEK", "MONTH"] as Range[]).map((r) => (
              <button
                key={r}
                onClick={() => setRange(r)}
                className={`px-4 py-2 text-xs font-bold rounded-lg transition-all ${
                  range === r ? "bg-surface-container-lowest text-on-surface shadow-sm" : "text-on-surface-muted hover:text-on-surface-muted"
                }`}
              >
                {r === "TODAY" ? "Today" : r === "WEEK" ? "Week" : "Month"}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* ── KPI Cards ── */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">

        {/* Total Revenue — hero card */}
        <div className="col-span-2 lg:col-span-1 bg-gradient-to-br from-success to-success/85 rounded-2xl p-5 text-white shadow-lg shadow-success/25 relative overflow-hidden">
          <div className="absolute -right-4 -top-4 w-24 h-24 bg-surface-container-lowest/10 rounded-full" />
          <div className="absolute -right-2 -bottom-6 w-20 h-20 bg-surface-container-lowest/5 rounded-full" />
          <div className="w-9 h-9 bg-surface-container-lowest/20 rounded-xl flex items-center justify-center mb-4 relative">
            <Wallet className="w-5 h-5 text-white" />
          </div>
          <p className="text-success-container text-xs font-bold uppercase tracking-wider">Total Revenue</p>
          <p className="text-3xl font-black mt-1 tracking-tight leading-none">
            {formatCurrency(data?.totalSales || 0)}
          </p>
          <p className="text-success-container/80 text-xs mt-1.5">ETB · {rangeLabel}</p>
        </div>

        {/* Total Transactions */}
        <div className="bg-surface-container-lowest border border-outline-variant/50 rounded-2xl p-5 hover:shadow-md transition-shadow relative overflow-hidden">
          <div className="absolute top-0 right-0 p-4 opacity-[0.04]"><Receipt className="w-20 h-20" /></div>
          <div className="w-9 h-9 bg-info-container rounded-xl flex items-center justify-center mb-4">
            <Receipt className="w-5 h-5 text-info" />
          </div>
          <p className="text-on-surface-muted text-xs font-bold uppercase tracking-wider">Transactions</p>
          <p className="text-3xl font-black text-on-surface mt-1">{data?.totalTransactions || 0}</p>
          <p className="text-on-surface-faint text-xs mt-1">Total orders processed</p>
        </div>

        {/* Walk-Ins */}
        <div className="bg-surface-container-lowest border border-outline-variant/50 rounded-2xl p-5 hover:shadow-md transition-shadow relative overflow-hidden">
          <div className="absolute top-0 right-0 p-4 opacity-[0.04]"><Users className="w-20 h-20" /></div>
          <div className="w-9 h-9 bg-warning-container rounded-xl flex items-center justify-center mb-4">
            <Users className="w-5 h-5 text-warning" />
          </div>
          <p className="text-on-surface-muted text-xs font-bold uppercase tracking-wider">Walk-Ins</p>
          <p className="text-3xl font-black text-on-surface mt-1">{data?.walkInsServed || 0}</p>
          <p className="text-on-surface-faint text-xs mt-1">Direct POS orders</p>
        </div>

        {/* Avg Transaction */}
        <div className="bg-surface-container-lowest border border-outline-variant/50 rounded-2xl p-5 hover:shadow-md transition-shadow relative overflow-hidden">
          <div className="absolute top-0 right-0 p-4 opacity-[0.04]"><BarChart3 className="w-20 h-20" /></div>
          <div className="w-9 h-9 bg-accent-container rounded-xl flex items-center justify-center mb-4">
            <BarChart3 className="w-5 h-5 text-accent" />
          </div>
          <p className="text-on-surface-muted text-xs font-bold uppercase tracking-wider">Avg. Transaction</p>
          <p className="text-3xl font-black text-on-surface mt-1">
            {formatCurrency(data?.avgTransactionValue || 0)}
          </p>
          <p className="text-on-surface-faint text-xs mt-1">ETB per order</p>
        </div>
      </div>

      {/* ── Middle Row: Payment Breakdown + Top Items ── */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">

        {/* Payment Method Breakdown */}
        <div className="bg-surface-container-lowest border border-outline-variant/50 rounded-2xl p-5 hover:shadow-md transition-shadow">
          <div className="flex items-center gap-3 mb-6">
            <div className="w-9 h-9 bg-surface-container-high rounded-xl flex items-center justify-center">
              <Wallet className="w-5 h-5 text-on-surface-muted" />
            </div>
            <div>
              <h3 className="font-bold text-on-surface">Payment Methods</h3>
              <p className="text-xs text-on-surface-faint mt-0.5">Revenue by payment type</p>
            </div>
          </div>

          {totalPayments === 0 ? (
            <div className="flex flex-col items-center justify-center h-32 text-on-surface-faint">
              <Wallet className="w-8 h-8 opacity-20 mb-2" />
              <p className="text-sm font-medium">No payment data yet</p>
            </div>
          ) : (
            <div className="space-y-5">
              {paymentBreakdown.map(({ label, value, color, textColor, bg, icon: Icon }) => {
                const pct = totalPayments > 0 ? (value / totalPayments) * 100 : 0;
                return (
                  <div key={label}>
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center gap-2.5">
                        <div className={`w-7 h-7 ${bg} rounded-lg flex items-center justify-center`}>
                          <Icon className={`w-4 h-4 ${textColor}`} />
                        </div>
                        <span className="text-sm font-semibold text-on-surface-muted">{label}</span>
                      </div>
                      <div className="text-right">
                        <span className="text-sm font-black text-on-surface">{formatCurrency(value)} ETB</span>
                        <span className="text-xs text-on-surface-faint ml-2">{pct.toFixed(0)}%</span>
                      </div>
                    </div>
                    <div className="h-2 bg-surface-container-high rounded-full overflow-hidden">
                      <div
                        className={`h-full ${color} rounded-full transition-all duration-700`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Top Walk-In Items */}
        <div className="bg-surface-container-lowest border border-outline-variant/50 rounded-2xl p-5 hover:shadow-md transition-shadow">
          <div className="flex items-center gap-3 mb-6">
            <div className="w-9 h-9 bg-surface-container-high rounded-xl flex items-center justify-center">
              <Star className="w-5 h-5 text-on-surface-muted" />
            </div>
            <div>
              <h3 className="font-bold text-on-surface">Top Walk-In Items</h3>
              <p className="text-xs text-on-surface-faint mt-0.5">Most sold items this period</p>
            </div>
          </div>

          {!data.topItems || data.topItems.length === 0 ? (
            <div className="flex flex-col items-center justify-center h-32 text-on-surface-faint">
              <ShoppingBag className="w-8 h-8 opacity-20 mb-2" />
              <p className="text-sm font-medium">No items sold yet</p>
            </div>
          ) : (
            <div className="space-y-4">
              {data.topItems.map((item, idx) => {
                const maxCount = data.topItems?.[0]?.count || 1;
                const pct = (item.count / maxCount) * 100;
                return (
                  <div key={idx}>
                    <div className="flex items-center justify-between mb-1.5">
                      <div className="flex items-center gap-2.5">
                        <span className="text-sm w-5 text-center">
                          {idx === 0 ? "🥇" : idx === 1 ? "🥈" : idx === 2 ? "🥉" : `${idx + 1}.`}
                        </span>
                        <span className="text-sm font-semibold text-on-surface line-clamp-1">{item.name}</span>
                      </div>
                      <span className="text-xs font-black bg-surface-container-high text-on-surface-muted px-2.5 py-1 rounded-lg shrink-0">
                        {item.count}×
                      </span>
                    </div>
                    <div className="ml-8 h-1.5 bg-surface-container-high rounded-full overflow-hidden">
                      <div
                        className="h-full bg-gradient-to-r from-primary-light to-primary-container rounded-full transition-all duration-700"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* ── Sales Trend Chart ── */}
      <div className="bg-surface-container-lowest border border-outline-variant/50 rounded-2xl p-6 hover:shadow-md transition-shadow">
        <div className="flex items-center gap-3 mb-6">
          <div className="w-9 h-9 bg-surface-container-high rounded-xl flex items-center justify-center">
            <TrendingUp className="w-5 h-5 text-on-surface-muted" />
          </div>
          <div>
            <h3 className="font-bold text-on-surface">Sales Trend</h3>
            <p className="text-xs text-on-surface-faint mt-0.5">All revenue processed · {rangeLabel}</p>
          </div>
        </div>

        {chartData.length === 0 || chartMax <= 0 ? (
          <div className="flex flex-col items-center justify-center h-48 text-on-surface-faint">
            <BarChart3 className="w-10 h-10 opacity-20 mb-3" />
            <p className="text-sm font-medium">No trend data available</p>
          </div>
        ) : (
          <div className="flex items-end justify-between h-52 gap-2 pt-2">
            {chartData.map((d, i) => {
              const heightPct = Math.max(4, (d.value / chartMax) * 100);
              const isActive = range === "TODAY"
                ? i === todayChartIndex
                : range === "WEEK"
                ? i === todayChartIndex
                : false;
              return (
                <div key={i} className="flex flex-col items-center flex-1 gap-2 group">
                  <div className="relative w-full flex justify-center h-full items-end">
                    {d.value > 0 && (
                      <div className="absolute -top-8 left-1/2 -translate-x-1/2 opacity-0 group-hover:opacity-100 bg-primary text-white text-xs font-bold py-1 px-2 rounded-lg pointer-events-none whitespace-nowrap transition-opacity z-10 shadow-lg">
                        {formatCurrency(d.value)} ETB
                      </div>
                    )}
                    <div
                      className={`w-full max-w-[36px] rounded-t-xl transition-all duration-500 ${
                        isActive
                          ? "bg-gradient-to-t from-success to-success/80 shadow-sm shadow-success/25"
                          : "bg-surface-container-high group-hover:bg-outline-variant/40"
                      }`}
                      style={{ height: `${heightPct}%` }}
                    />
                  </div>
                  <span className={`text-[11px] font-bold ${isActive ? "text-success" : "text-on-surface-faint"}`}>
                    {d.label}
                  </span>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* ── Per-Waiter Revenue Table ── */}
      <div className="bg-surface-container-lowest border border-outline-variant/50 rounded-2xl overflow-hidden hover:shadow-md transition-shadow">
        <div className="p-5 border-b border-outline-variant/40">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 bg-surface-container-high rounded-xl flex items-center justify-center">
              <Users className="w-5 h-5 text-on-surface-muted" />
            </div>
            <div>
              <h3 className="font-bold text-on-surface">Revenue Processed per Waiter</h3>
              <p className="text-xs text-on-surface-faint mt-0.5">Table orders grouped by waiter · {rangeLabel}</p>
            </div>
          </div>
        </div>

        {waiterBreakdown.length === 0 ? (
          <div className="p-14 text-center">
            <Users className="w-10 h-10 text-on-surface-faint mx-auto mb-3" />
            <p className="text-sm font-semibold text-on-surface-muted">No waiter orders processed yet</p>
            <p className="text-xs text-on-surface-faint mt-1">
              Table orders you checkout will appear here, grouped by waiter.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-surface-container border-b border-outline-variant/40">
                <tr>
                  <th className="p-4 text-xs font-bold text-on-surface-faint uppercase tracking-wider">#</th>
                  <th className="p-4 text-xs font-bold text-on-surface-faint uppercase tracking-wider">Waiter</th>
                  <th className="p-4 text-xs font-bold text-on-surface-faint uppercase tracking-wider">Orders</th>
                  <th className="p-4 text-xs font-bold text-on-surface-faint uppercase tracking-wider">Revenue</th>
                  <th className="p-4 text-xs font-bold text-on-surface-faint uppercase tracking-wider">Share</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant/40">
                {waiterBreakdown.map((w, idx) => {
                  const totalTableRevenue = waiterBreakdown.reduce((s: number, x) => s + x.revenue, 0);
                  const share = totalTableRevenue > 0 ? (w.revenue / totalTableRevenue) * 100 : 0;
                  return (
                    <tr key={idx} className="hover:bg-surface-container/50 transition-colors">
                      <td className="p-4 text-on-surface-faint font-medium text-xs">{idx + 1}</td>
                      <td className="p-4">
                        <div className="flex items-center gap-3">
                          <div className="w-8 h-8 rounded-full bg-gradient-to-br from-surface-container-high to-surface-container flex items-center justify-center font-black text-on-surface-muted text-xs border border-outline-variant/50 shrink-0">
                            {w.name?.charAt(0).toUpperCase() || "?"}
                          </div>
                          <span className="font-semibold text-on-surface">{w.name}</span>
                        </div>
                      </td>
                      <td className="p-4">
                        <span className="px-2 py-1 bg-surface-container-high text-on-surface-muted rounded-lg text-xs font-bold">
                          {w.orders} orders
                        </span>
                      </td>
                      <td className="p-4 font-black text-on-surface">
                        {formatCurrency(w.revenue)} ETB
                      </td>
                      <td className="p-4">
                        <div className="flex items-center gap-2">
                          <div className="flex-1 h-2 bg-surface-container-high rounded-full overflow-hidden max-w-[80px]">
                            <div
                              className="h-full bg-gradient-to-r from-success to-success/80 rounded-full transition-all duration-700"
                              style={{ width: `${share}%` }}
                            />
                          </div>
                          <span className="text-xs font-bold text-on-surface-muted shrink-0">{share.toFixed(0)}%</span>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* ── Shift History ── */}
      <div className="bg-surface-container-lowest border border-outline-variant/50 rounded-2xl overflow-hidden hover:shadow-md transition-shadow">
        <div className="p-5 border-b border-outline-variant/40">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 bg-surface-container-high rounded-xl flex items-center justify-center">
              <Clock className="w-5 h-5 text-on-surface-muted" />
            </div>
            <div>
              <h3 className="font-bold text-on-surface">Recent Shift History</h3>
              <p className="text-xs text-on-surface-faint mt-0.5">Your last 7 closed shifts with drawer accuracy</p>
            </div>
          </div>
        </div>

        {shiftHistory.length === 0 ? (
          <div className="p-14 text-center">
            <Clock className="w-10 h-10 text-on-surface-faint mx-auto mb-3" />
            <p className="text-sm font-semibold text-on-surface-muted">No shift history yet</p>
            <p className="text-xs text-on-surface-faint mt-1">Closed register shifts will appear here.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-surface-container border-b border-outline-variant/40">
                <tr>
                  {["Date", "Duration", "Starting Float", "Expected Cash", "Actual Cash", "Difference"].map(h => (
                    <th key={h} className="p-4 text-xs font-bold text-on-surface-faint uppercase tracking-wider whitespace-nowrap">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant/40">
                {shiftHistory.map((shift, idx) => {
                  const diff = shift.overageShortage || 0;
                  const openedAt = new Date(shift.openedAt);
                  const closedAt = new Date(shift.closedAt ?? "");
                  const durationMs = closedAt.getTime() - openedAt.getTime();
                  const dh = Math.floor(durationMs / 3600000);
                  const dm = Math.floor((durationMs % 3600000) / 60000);
                  return (
                    <tr key={idx} className="hover:bg-surface-container/50 transition-colors">
                      <td className="p-4">
                        <p className="font-semibold text-on-surface text-xs">
                          {openedAt.toLocaleDateString("en", { month: "short", day: "numeric" })}
                        </p>
                        <p className="text-on-surface-faint text-[10px]">
                          {openedAt.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                        </p>
                      </td>
                      <td className="p-4 text-on-surface-muted font-medium text-xs">{dh}h {dm}m</td>
                      <td className="p-4 text-on-surface-muted font-semibold text-xs">
                        {formatCurrency(shift.startingFloat)} ETB
                      </td>
                      <td className="p-4 text-on-surface-muted font-semibold text-xs">
                        {formatCurrency(shift.expectedCash)} ETB
                      </td>
                      <td className="p-4 font-black text-on-surface text-xs">
                        {shift.actualCash != null ? `${formatCurrency(shift.actualCash)} ETB` : "—"}
                      </td>
                      <td className="p-4">
                        <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold ${
                          diff === 0
                            ? "bg-success-container text-on-success-container"
                            : diff > 0
                            ? "bg-warning-container text-on-warning-container"
                            : "bg-danger-container text-on-danger-container"
                        }`}>
                          {diff === 0 ? (
                            <><CheckCircle2 className="w-3 h-3" /> Exact</>
                          ) : diff > 0 ? (
                            <>+{formatCurrency(diff)} ETB over</>
                          ) : (
                            <>{formatCurrency(Math.abs(diff))} ETB short</>
                          )}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

    </div>
  );
}
