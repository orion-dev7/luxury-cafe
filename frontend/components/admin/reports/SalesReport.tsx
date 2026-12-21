"use client";

import { useState } from "react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Loader2 } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { useBranch } from "@/contexts/BranchContext";
import { adminApi } from "@/lib/api/admin";
import { RestaurantReport } from "@/types/report";
import type { ReportPaymentMethod, ReportOrderTypeSplit, ReportTopFood, ReportStaffPerformance, ReportExpensePoint, ReportDailyPoint, ReportSalesPoint } from "@/types/report";
import { CHART_COLORS, MetricCard, SectionCard, formatCompact, formatCurrency, formatNumber } from "./ReportPrimitives";
import ExportButton, { type ExportAction } from "@/components/admin/ExportButton";
import { toCSV, downloadCSV, dateStamp } from "@/lib/export/csv";
import { exportElementToPDF, printSelector } from "@/lib/export/pdf";

type Period = "TODAY" | "WEEK" | "MONTH";

const PERIODS: { value: Period; label: string }[] = [
  { value: "TODAY", label: "Today" },
  { value: "WEEK", label: "This Week" },
  { value: "MONTH", label: "This Month" },
];

const PAYMENT_LABELS: Record<string, string> = {
  Cash: "Cash",
  Card: "Card",
  Transfer: "Transfer",
  Other: "Other",
};

export function SalesReport() {
  const { selectedBranch } = useBranch();
  const [period, setPeriod] = useState<Period>("WEEK");

  const { data, isLoading, isError } = useQuery({
    queryKey: ["adminReports", selectedBranch?.id, period],
    queryFn: () => adminApi.getReports({ branchId: selectedBranch?.id, period }),
  });

  const chartData: { label: string; revenue: number; orders?: number }[] = data?.dailyRevenue?.length
    ? data.dailyRevenue.map((d: ReportDailyPoint) => ({
        label: d.label ?? d.date.slice(5),
        revenue: d.revenue,
        orders: d.orders,
      }))
    : (data?.salesTrend ?? []).map((d: ReportSalesPoint) => ({ label: d.label, revenue: d.sales }));

  const handleExport = async (action: ExportAction) => {
    if (!data) return;
    const rows = [
      ...(data.dailyRevenue ?? []).map((d: ReportDailyPoint) => ({
        Section: "Daily revenue",
        Date: d.label ?? d.date,
        "Revenue (ETB)": d.revenue.toFixed(2),
        Orders: d.orders,
      })),
      ...(data.paymentBreakdown ?? []).map((p: ReportPaymentMethod) => ({
        Section: "Payment methods",
        Method: p.method,
        Count: p.count,
        "Amount (ETB)": p.amount.toFixed(2),
      })),
      ...(data.orderTypeSplit ?? []).map((t: ReportOrderTypeSplit) => ({
        Section: "Order types",
        Type: t.type === "WALK_IN" ? "Walk-in" : "Dine-in",
        Orders: t.count,
        "Revenue (ETB)": t.revenue.toFixed(2),
      })),
      ...(data.topFoods ?? []).map((f: ReportTopFood) => ({
        Section: "Top items",
        Name: f.name,
        Category: f.category ?? "—",
        Orders: f.orders,
        Quantity: f.quantity ?? 0,
        "Revenue (ETB)": f.revenue.toFixed(2),
      })),
      ...(data.staffPerformance ?? []).map((s: ReportStaffPerformance) => ({
        Section: "Waiter performance",
        Waiter: s.name,
        Orders: s.orders,
        "Revenue (ETB)": s.revenue.toFixed(2),
      })),
      ...(data.expensesByCategory ?? []).map((e: ReportExpensePoint) => ({
        Section: "Expenses by category",
        Category: e.category,
        "Amount (ETB)": e.amount.toFixed(2),
      })),
    ];

    if (action === "csv") {
      downloadCSV(`sales-report-${dateStamp()}.csv`, toCSV(rows));
    } else if (action === "pdf") {
      const el = document.getElementById("sales-report-print");
      if (el) await exportElementToPDF(el, `sales-report-${dateStamp()}.pdf`);
    } else if (action === "print") {
      await printSelector("#sales-report-print", `Sales Report · ${data.periodLabel}`);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-on-surface tracking-tight">Sales Report</h1>
          <p className="text-xs text-on-surface-muted font-medium mt-1">{data?.periodLabel}</p>
        </div>

        <div className="flex items-center gap-2">
          <ExportButton onExport={handleExport} label="Export" />
          <div className="flex items-center gap-1 bg-surface-container-high p-1 rounded-xl">
            {PERIODS.map((p) => (
              <button
                key={p.value}
                type="button"
                onClick={() => setPeriod(p.value)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  period === p.value
                    ? "bg-surface-container-lowest text-on-surface shadow-sm"
                    : "text-on-surface-muted hover:text-on-surface"
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {isLoading && (
        <div className="flex items-center justify-center py-24">
          <Loader2 className="w-5 h-5 animate-spin text-on-surface-faint" />
        </div>
      )}

      {isError || (!isLoading && !data) ? (
        <div className="py-20 text-center text-sm text-rose-500">
          Failed to load the sales report.
        </div>
      ) : data ? (
        <div id="sales-report-print" className="space-y-5">
          <ReportBody report={data as RestaurantReport} chartData={chartData} />
        </div>
      ) : null}
    </div>
  );
}

function ReportBody({
  report,
  chartData,
}: {
  report: RestaurantReport;
  chartData: { label: string; revenue: number; orders?: number }[];
}) {
  return (
    <>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricCard
          label="Total Sales"
          value={formatCurrency(report.totalSales)}
          delta={report.totalSalesChange}
          sub={`prev: ${formatCurrency(report.previousPeriodSales)}`}
          accent="bg-primary"
        />
        <MetricCard
          label="Orders"
          value={formatNumber(report.totalOrders)}
          delta={report.totalOrdersChange}
          sub={`prev: ${report.previousPeriodOrders}`}
          accent="bg-emerald-500"
        />
        <MetricCard
          label="Avg Ticket"
          value={formatCurrency(report.avgTicket)}
          delta={report.avgTicketChange}
          sub="per order"
          accent="bg-sky-500"
        />
        <MetricCard
          label="Profit Margin"
          value={`${report.profitMargin}%`}
          sub={`profit: ${formatCurrency(report.estimatedProfit)}`}
          accent="bg-amber-500"
        />
      </div>

      <SectionCard title="Revenue trend" subtitle="Sales and order volume">
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={chartData} margin={{ top: 5, right: 5, bottom: 0, left: -10 }}>
              <defs>
                <linearGradient id="revenueFill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#0f172a" stopOpacity={0.18} />
                  <stop offset="100%" stopColor="#0f172a" stopOpacity={0.02} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
              <XAxis dataKey="label" tick={{ fontSize: 10, fill: "#64748b" }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fontSize: 10, fill: "#64748b" }} axisLine={false} tickLine={false} tickFormatter={formatCompact} />
              <Tooltip
                formatter={(value, name) => [
                  name === "orders" ? formatNumber(Number(value)) : formatCurrency(Number(value)),
                  name === "orders" ? "Orders" : "Revenue",
                ]}
                contentStyle={{ borderRadius: 12, border: "1px solid #e2e8f0", fontSize: 12 }}
              />
              <Area type="monotone" dataKey="revenue" stroke="#0f172a" strokeWidth={2} fill="url(#revenueFill)" />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </SectionCard>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <SectionCard title="Payments" subtitle="Revenue by payment method">
          {report.paymentBreakdown.length === 0 ? (
            <EmptyChart />
          ) : (
            <>
              <div className="h-44">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={report.paymentBreakdown}
                      dataKey="amount"
                      nameKey="method"
                      innerRadius={42}
                      outerRadius={64}
                      paddingAngle={3}
                      strokeWidth={2}
                    >
                      {report.paymentBreakdown.map((entry, index) => (
                        <Cell key={entry.method} fill={CHART_COLORS[index % CHART_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(value, name) => [formatCurrency(Number(value)), PAYMENT_LABELS[String(name)] ?? String(name)]}
                      contentStyle={{ borderRadius: 12, border: "1px solid #e2e8f0", fontSize: 12 }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="mt-3 space-y-1.5">
                {report.paymentBreakdown.map((entry, index) => (
                  <div key={entry.method} className="flex items-center justify-between text-xs">
                    <span className="flex items-center gap-1.5 font-medium text-on-surface-muted">
                      <span className="w-2 h-2 rounded-full" style={{ background: CHART_COLORS[index % CHART_COLORS.length] }} />
                      {PAYMENT_LABELS[entry.method] ?? entry.method}
                    </span>
                    <span className="font-semibold text-on-surface">{formatCurrency(entry.amount)}</span>
                  </div>
                ))}
              </div>
            </>
          )}
        </SectionCard>

        <SectionCard title="Menu categories" subtitle="Revenue by category">
          {report.categoryRevenue.length === 0 ? (
            <EmptyChart />
          ) : (
            <>
              <div className="h-44">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={report.categoryRevenue}
                      dataKey="revenue"
                      nameKey="category"
                      innerRadius={42}
                      outerRadius={64}
                      paddingAngle={3}
                      strokeWidth={2}
                    >
                      {report.categoryRevenue.map((entry, index) => (
                        <Cell key={entry.category} fill={CHART_COLORS[index % CHART_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(value, name) => [formatCurrency(Number(value)), String(name)]}
                      contentStyle={{ borderRadius: 12, border: "1px solid #e2e8f0", fontSize: 12 }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="mt-3 space-y-1.5">
                {report.categoryRevenue.slice(0, 5).map((entry, index) => (
                  <div key={entry.category} className="flex items-center justify-between text-xs">
                    <span className="flex items-center gap-1.5 font-medium text-on-surface-muted truncate">
                      <span className="w-2 h-2 rounded-full shrink-0" style={{ background: CHART_COLORS[index % CHART_COLORS.length] }} />
                      {entry.category}
                    </span>
                    <span className="font-semibold text-on-surface">{formatCurrency(entry.revenue)}</span>
                  </div>
                ))}
              </div>
            </>
          )}
        </SectionCard>

        <SectionCard title="Order types" subtitle="Dine-in vs walk-in">
          {report.orderTypeSplit.length === 0 ? (
            <EmptyChart />
          ) : (
            <>
              <div className="h-44">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={report.orderTypeSplit.map((s) => ({ ...s, label: s.type === "WALK_IN" ? "Walk-in" : "Dine-in" }))}
                      dataKey="revenue"
                      nameKey="label"
                      innerRadius={42}
                      outerRadius={64}
                      paddingAngle={3}
                      strokeWidth={2}
                    >
                      {report.orderTypeSplit.map((entry, index) => (
                        <Cell key={entry.type} fill={CHART_COLORS[index % CHART_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(value, name) => [formatCurrency(Number(value)), String(name)]}
                      contentStyle={{ borderRadius: 12, border: "1px solid #e2e8f0", fontSize: 12 }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="mt-3 space-y-1.5">
                {report.orderTypeSplit.map((entry, index) => (
                  <div key={entry.type} className="flex items-center justify-between text-xs">
                    <span className="flex items-center gap-1.5 font-medium text-on-surface-muted">
                      <span className="w-2 h-2 rounded-full" style={{ background: CHART_COLORS[index % CHART_COLORS.length] }} />
                      {entry.type === "WALK_IN" ? "Walk-in" : "Dine-in"}
                    </span>
                    <span className="font-semibold text-on-surface">{formatCurrency(entry.revenue)}</span>
                  </div>
                ))}
              </div>
            </>
          )}
        </SectionCard>
      </div>

      {report.topFoods.length > 0 && (
        <SectionCard title="Top foods" subtitle={`${report.topFoods.length} best sellers`}>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="text-[10px] font-bold uppercase tracking-wider text-on-surface-faint border-b border-outline-variant/40">
                  <th className="py-2 pr-4">Rank</th>
                  <th className="py-2 pr-4">Item</th>
                  <th className="py-2 pr-4 text-right">Orders</th>
                  <th className="py-2 text-right">Revenue</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant/40">
                {report.topFoods.slice(0, 10).map((food, index) => (
                  <tr key={food.foodId ?? food.name}>
                    <td className="py-2.5 pr-4 text-on-surface-faint font-semibold">{index + 1}</td>
                    <td className="py-2.5 pr-4 font-semibold text-on-surface">{food.name}</td>
                    <td className="py-2.5 pr-4 text-right text-on-surface-muted">{formatNumber(food.orders)}</td>
                    <td className="py-2.5 text-right font-bold text-on-surface">{formatCurrency(food.revenue)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </SectionCard>
      )}
    </>
  );
}

function EmptyChart({ label = "No data for this period" }: { label?: string }) {
  return (
    <div className="h-28 flex items-center justify-center text-xs text-on-surface-faint font-medium">
      {label}
    </div>
  );
}