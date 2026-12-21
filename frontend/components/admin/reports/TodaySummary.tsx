"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Loader2, Users } from "lucide-react";

import { useBranch } from "@/contexts/BranchContext";
import { adminApi } from "@/lib/api/admin";
import { TodayReport } from "@/types/report";
import { useQuery } from "@tanstack/react-query";
import { CHART_COLORS, MetricCard, SectionCard, formatCompact, formatCurrency, formatNumber } from "./ReportPrimitives";
import ExportButton, { type ExportAction } from "@/components/admin/ExportButton";
import { toCSV, downloadCSV, dateStamp } from "@/lib/export/csv";
import { exportElementToPDF, printSelector } from "@/lib/export/pdf";

const LEGEND_LABELS: Record<string, string> = {
  Cash: "Cash",
  Card: "Card",
  Transfer: "Transfer",
  Other: "Other",
};

export function TodaySummary() {
  const { selectedBranch } = useBranch();

  const { data, isLoading, isError } = useQuery({
    queryKey: ["adminTodayReport", selectedBranch?.id],
    queryFn: () => adminApi.getTodayReport(selectedBranch?.id),
  });

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-24">
        <Loader2 className="w-5 h-5 animate-spin text-on-surface-faint" />
      </div>
    );
  }

  if (isError || !data) {
    return (
      <div className="py-20 text-center text-sm text-rose-500">
        Failed to load today&apos;s report.
      </div>
    );
  }

  const report = data as TodayReport;

  const handleExport = async (action: ExportAction) => {
    const rows = [
      ...report.paymentBreakdown.map((p) => ({
        Section: "Payment methods",
        Method: p.method,
        Count: p.count,
        "Amount (ETB)": p.amount.toFixed(2),
      })),
      ...report.hourlyRevenue.map((h) => ({
        Section: "Hourly revenue",
        Hour: h.label,
        "Sales (ETB)": h.sales.toFixed(2),
      })),
      ...report.topItems.map((i) => ({
        Section: "Top items",
        Name: i.name,
        Quantity: i.quantity,
        Orders: i.orders,
        "Revenue (ETB)": i.revenue.toFixed(2),
      })),
      ...report.staffPerformance.map((s) => ({
        Section: "Waiter performance",
        Waiter: s.name,
        Orders: s.orders,
        "Revenue (ETB)": s.revenue.toFixed(2),
      })),
    ];

    if (action === "csv") {
      downloadCSV(`today-report-${dateStamp()}.csv`, toCSV(rows));
    } else if (action === "pdf") {
      const el = document.getElementById("today-report-print");
      if (el) await exportElementToPDF(el, `today-report-${dateStamp()}.pdf`);
    } else if (action === "print") {
      await printSelector("#today-report-print", `Today Report · ${report.periodLabel}`);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-on-surface tracking-tight">Today&apos;s Summary</h1>
          <p className="text-xs text-on-surface-muted font-medium mt-1">{report.periodLabel}</p>
        </div>

        <div className="flex items-center gap-2">
          <ExportButton onExport={handleExport} label="Export" />
          <p className="hidden sm:flex text-xs font-semibold text-on-surface-muted items-center gap-1.5">
            <Users className="w-3.5 h-3.5 text-on-surface-faint" />
            {formatNumber(report.guestsServed)} guests served
          </p>
        </div>
      </div>

      <div id="today-report-print" className="space-y-5">

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <MetricCard
          label="Revenue"
          value={formatCurrency(report.revenue)}
          delta={report.revenueChange}
          sub="vs same day last week"
          accent="bg-primary"
        />
        <MetricCard
          label="Orders"
          value={formatNumber(report.orderCount)}
          delta={report.orderCountChange}
          sub={`last week: ${report.lastWeekOrderCount}`}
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
          label="Est. Profit"
          value={formatCurrency(report.estimatedProfit)}
          sub={`expenses: ${formatCurrency(report.totalExpenses)}`}
          accent="bg-amber-500"
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <SectionCard
          title="Revenue by hour"
          subtitle="Completed orders today"
          className="lg:col-span-2"
        >
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={report.hourlyRevenue} margin={{ top: 5, right: 5, bottom: 0, left: -10 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                <XAxis dataKey="label" tick={{ fontSize: 10, fill: "#64748b" }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 10, fill: "#64748b" }} axisLine={false} tickLine={false} tickFormatter={formatCompact} />
                <Tooltip
                  formatter={(value) => [formatCurrency(Number(value)), "Revenue"]}
                  contentStyle={{ borderRadius: 12, border: "1px solid #e2e8f0", fontSize: 12, boxShadow: "0 8px 24px rgba(0,0,0,0.08)" }}
                />
                <Bar dataKey="sales" fill="#0f172a" radius={[6, 6, 0, 0]} maxBarSize={36} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </SectionCard>

        <SectionCard title="Payments" subtitle="By payment method">
          {report.paymentBreakdown.length === 0 ? (
            <EmptyChart />
          ) : (
            <div>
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
                      formatter={(value, name) => [formatCurrency(Number(value)), LEGEND_LABELS[String(name)] ?? String(name)]}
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
                      {LEGEND_LABELS[entry.method] ?? entry.method}
                    </span>
                    <span className="font-semibold text-on-surface">{formatCurrency(entry.amount)}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </SectionCard>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <SectionCard title="Top items" subtitle="Best sellers today" className="lg:col-span-2">
          {report.topItems.length === 0 ? (
            <EmptyChart label="No completed orders today" />
          ) : (
            <ol className="space-y-3">
              {report.topItems.map((item, index) => (
                <li key={item.name} className="flex items-center gap-4">
                  <span className={`w-6 h-6 shrink-0 rounded-full flex items-center justify-center text-[11px] font-bold ${index === 0 ? "bg-primary text-white" : "bg-surface-container-high text-on-surface-muted"}`}>
                    {index + 1}
                  </span>

                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline justify-between gap-2">
                      <p className="text-xs font-semibold text-on-surface truncate">{item.name}</p>
                      <p className="text-xs font-bold text-on-surface">{formatCurrency(item.revenue)}</p>
                    </div>
                    <div className="flex items-center gap-3 text-[10px] font-medium text-on-surface-faint mt-0.5">
                      <span>{formatNumber(item.quantity)} sold</span>
                      <span>·</span>
                      <span>{formatNumber(item.orders)} orders</span>
                    </div>
                    <div className="h-1.5 bg-surface-container-high rounded-full mt-1.5 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-primary"
                        style={{ width: `${(item.revenue / report.topItems[0].revenue) * 100}%` }}
                      />
                    </div>
                  </div>
                </li>
              ))}
            </ol>
          )}
        </SectionCard>

        <SectionCard title="Dine-in vs Walk-in" subtitle="Order type split">
          {report.orderTypeSplit.length === 0 ? (
            <EmptyChart />
          ) : (
            <div>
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
                      {report.orderTypeSplit.map((_, index) => (
                        <Cell key={index} fill={CHART_COLORS[index % CHART_COLORS.length]} />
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
                {report.orderTypeSplit.map((entry, index) => {
                  const isWalkIn = String(entry.type) === "WALK_IN";
                  return (
                    <div key={entry.type} className="flex items-center justify-between text-xs">
                      <span className="flex items-center gap-1.5 font-medium text-on-surface-muted">
                        <span className="w-2 h-2 rounded-full" style={{ background: CHART_COLORS[index % CHART_COLORS.length] }} />
                        {isWalkIn ? "Walk-in" : "Dine-in"}
                      </span>
                      <span>
                        <span className="font-semibold text-on-surface">{formatCurrency(entry.revenue)}</span>
                        <span className="text-on-surface-faint font-medium ml-1.5">· {entry.count} orders</span>
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </SectionCard>
      </div>

      {report.staffPerformance.length > 0 && (
        <SectionCard title="Staff performance" subtitle="Waiters by revenue today">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="text-[10px] font-bold uppercase tracking-wider text-on-surface-faint border-b border-outline-variant/40">
                  <th className="py-2 pr-4">Waiter</th>
                  <th className="py-2 pr-4 text-right">Orders</th>
                  <th className="py-2 text-right">Revenue</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant/40">
                {report.staffPerformance.map((staff) => (
                  <tr key={staff.waiterId ?? staff.name}>
                    <td className="py-2.5 pr-4 font-semibold text-on-surface">{staff.name}</td>
                    <td className="py-2.5 pr-4 text-right text-on-surface-muted">{formatNumber(staff.orders)}</td>
                    <td className="py-2.5 text-right font-bold text-on-surface">{formatCurrency(staff.revenue)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </SectionCard>
      )}
      </div>
    </div>
  );
}

function EmptyChart({ label = "No data yet" }: { label?: string }) {
  return (
    <div className="h-28 flex items-center justify-center text-xs text-on-surface-faint font-medium">
      {label}
    </div>
  );
}