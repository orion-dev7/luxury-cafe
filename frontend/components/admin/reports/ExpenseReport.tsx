"use client";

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
import { Loader2, PieChart as PieIcon } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { useBranch } from "@/contexts/BranchContext";
import { adminApi } from "@/lib/api/admin";
import { RestaurantReport } from "@/types/report";
import { getExpenseCategoryLabel } from "@/lib/expense";
import { CHART_COLORS, SectionCard, formatCompact, formatCurrency } from "./ReportPrimitives";
import ExportButton, { type ExportAction } from "@/components/admin/ExportButton";
import { toCSV, downloadCSV, dateStamp } from "@/lib/export/csv";
import { exportElementToPDF, printSelector } from "@/lib/export/pdf";

export function ExpenseReport() {
  const { selectedBranch } = useBranch();

  const { data: todayData } = useQuery({
    queryKey: ["adminTodayReport", selectedBranch?.id],
    queryFn: () => adminApi.getTodayReport(selectedBranch?.id),
  });

  const { data, isLoading, isError } = useQuery({
    queryKey: ["adminReports", selectedBranch?.id, "MONTH"],
    queryFn: () => adminApi.getReports({ branchId: selectedBranch?.id, period: "MONTH" }),
  });

  const report = data as RestaurantReport | undefined;
  const todayExpenses = todayData?.totalExpenses ?? 0;

  const handleExport = async (action: ExportAction) => {
    if (!report) return;
    const rows = [
      {
        Section: "Summary",
        Metric: "Total expenses",
        "Amount (ETB)": report.totalExpenses.toFixed(2),
      },
      { Section: "Summary", Metric: "Food cost", "Amount (ETB)": report.foodCost.toFixed(2) },
      { Section: "Summary", Metric: "Estimated profit", "Amount (ETB)": report.estimatedProfit.toFixed(2) },
      ...report.expensesByCategory.map((e) => ({
        Section: "By category",
        Category: getExpenseCategoryLabel(e.category),
        "Amount (ETB)": e.amount.toFixed(2),
      })),
      ...report.expenseTrend.map((e) => ({
        Section: "Spending trend",
        Date: e.date,
        "Amount (ETB)": e.amount.toFixed(2),
      })),
    ];

    if (action === "csv") {
      downloadCSV(`expense-report-${dateStamp()}.csv`, toCSV(rows));
    } else if (action === "pdf") {
      const el = document.getElementById("expense-report-print");
      if (el) await exportElementToPDF(el, `expense-report-${dateStamp()}.pdf`);
    } else if (action === "print") {
      await printSelector("#expense-report-print", `Expense Report · ${report.periodLabel}`);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-on-surface tracking-tight">Expense Report</h1>
          <p className="text-xs text-on-surface-muted font-medium mt-1">{report?.periodLabel}</p>
        </div>

        <div className="flex items-center gap-2">
          <ExportButton onExport={handleExport} label="Export" />
        </div>
      </div>

      {isLoading && (
        <div className="flex items-center justify-center py-24">
          <Loader2 className="w-5 h-5 animate-spin text-on-surface-faint" />
        </div>
      )}

      {isError || (!isLoading && !report) ? (
        <div className="py-20 text-center text-sm text-rose-500">Failed to load expenses.</div>
      ) : report ? (
        <div id="expense-report-print" className="space-y-5">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <SectionCard title="Summary" subtitle="This month">
            <div className="space-y-3">
              <div className="bg-surface-container rounded-2xl p-4">
                <p className="text-[11px] font-bold uppercase tracking-wider text-on-surface-faint">Total expenses</p>
                <p className="text-2xl font-bold text-on-surface tracking-tight mt-1">{formatCurrency(report.totalExpenses)}</p>
                <p className="text-[11px] font-medium text-on-surface-faint mt-1">
                  Today: {formatCurrency(todayExpenses)}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="bg-rose-50/60 rounded-2xl p-4">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-rose-400">Food cost</p>
                  <p className="text-base font-bold text-on-surface mt-1">{formatCurrency(report.foodCost)}</p>
                </div>
                <div className="bg-amber-50/60 rounded-2xl p-4">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-amber-500">Profit</p>
                  <p className="text-base font-bold text-on-surface mt-1">{formatCurrency(report.estimatedProfit)}</p>
                </div>
              </div>
            </div>
          </SectionCard>

          <SectionCard title="By category" subtitle="Expenses grouped by category">
            {report.expensesByCategory.length === 0 ? (
              <EmptyChart label="No expenses recorded" />
            ) : (
              <>
                <div className="h-44">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={report.expensesByCategory.map((e) => ({ ...e, label: getExpenseCategoryLabel(e.category) }))}
                        dataKey="amount"
                        nameKey="label"
                        innerRadius={42}
                        outerRadius={64}
                        paddingAngle={3}
                        strokeWidth={2}
                      >
                        {report.expensesByCategory.map((entry, index) => (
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
                  {report.expensesByCategory.map((entry, index) => (
                    <div key={entry.category} className="flex items-center justify-between text-xs">
                      <span className="flex items-center gap-1.5 font-medium text-on-surface-muted">
                        <span className="w-2 h-2 rounded-full shrink-0" style={{ background: CHART_COLORS[index % CHART_COLORS.length] }} />
                        {getExpenseCategoryLabel(entry.category)}
                      </span>
                      <span className="font-semibold text-on-surface">{formatCurrency(entry.amount)}</span>
                    </div>
                  ))}
                </div>
              </>
            )}
          </SectionCard>

          <SectionCard title="Spending trend" subtitle="Daily expenses this month">
            {report.expenseTrend.length === 0 ? (
              <EmptyChart label="No expenses recorded" />
            ) : (
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={report.expenseTrend.map((e) => ({ date: e.date.slice(5).replace("-", "/"), amount: e.amount }))} margin={{ top: 5, right: 5, bottom: 0, left: -10 }}>
                    <defs>
                      <linearGradient id="expenseFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#f43f5e" stopOpacity={0.18} />
                        <stop offset="100%" stopColor="#f43f5e" stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
                    <XAxis dataKey="date" tick={{ fontSize: 10, fill: "#64748b" }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fontSize: 10, fill: "#64748b" }} axisLine={false} tickLine={false} tickFormatter={formatCompact} />
                    <Tooltip
                      formatter={(value) => [formatCurrency(Number(value)), "Expenses"]}
                      contentStyle={{ borderRadius: 12, border: "1px solid #e2e8f0", fontSize: 12 }}
                    />
                    <Area type="monotone" dataKey="amount" stroke="#f43f5e" strokeWidth={2} fill="url(#expenseFill)" />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            )}
          </SectionCard>
        </div>
        </div>
      ) : null}
    </div>
  );
}

function EmptyChart({ label = "No data" }: { label?: string }) {
  return (
    <div className="h-44 flex flex-col items-center justify-center text-xs text-on-surface-faint font-medium">
      <PieIcon className="w-5 h-5 text-on-surface-faint mb-1" />
      {label}
    </div>
  );
}