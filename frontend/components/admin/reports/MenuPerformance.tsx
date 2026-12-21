"use client";

import { useState } from "react";
import { Loader2, PackageX, Trophy } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { useBranch } from "@/contexts/BranchContext";
import { adminApi } from "@/lib/api/admin";
import { RestaurantReport } from "@/types/report";
import { SectionCard, formatCurrency, formatNumber } from "./ReportPrimitives";
import ExportButton, { type ExportAction } from "@/components/admin/ExportButton";
import { toCSV, downloadCSV, dateStamp } from "@/lib/export/csv";
import { exportElementToPDF, printSelector } from "@/lib/export/pdf";

type Period = "TODAY" | "WEEK" | "MONTH";
type SortKey = "revenue" | "quantity" | "orders";

const PERIODS: { value: Period; label: string }[] = [
  { value: "TODAY", label: "Today" },
  { value: "WEEK", label: "This Week" },
  { value: "MONTH", label: "This Month" },
];

const SORTS: { key: SortKey; label: string }[] = [
  { key: "revenue", label: "Revenue" },
  { key: "quantity", label: "Qty Sold" },
  { key: "orders", label: "Orders" },
];

export function MenuPerformance() {
  const { selectedBranch } = useBranch();
  const [period, setPeriod] = useState<Period>("WEEK");
  const [sortKey, setSortKey] = useState<SortKey>("revenue");

  const { data, isLoading, isError } = useQuery({
    queryKey: ["adminReports", selectedBranch?.id, period],
    queryFn: () => adminApi.getReports({ branchId: selectedBranch?.id, period }),
  });

  const report = data as RestaurantReport | undefined;

  const sortedTop = report
    ? [...report.topFoods]
        .sort((a, b) => (b[sortKey] ?? 0) - (a[sortKey] ?? 0))
        .slice(0, 20)
    : [];

  const maxRevenue = report?.topFoods?.[0]?.revenue ?? 1;

  const handleExport = async (action: ExportAction) => {
    if (!report) return;
    const rows = [
      ...sortedTop.map((f, index) => ({
        Section: "Top items",
        Rank: index + 1,
        Name: f.name,
        Category: f.category ?? "—",
        Quantity: f.quantity ?? 0,
        Orders: f.orders,
        "Revenue (ETB)": f.revenue.toFixed(2),
      })),
      ...report.zeroSalesItems.map((item) => ({
        Section: "Zero-sales items",
        Name: item.name,
        Category: item.category,
      })),
      ...report.categoryRevenue.map((c) => ({
        Section: "Category performance",
        Category: c.category,
        Orders: c.orders,
        "Revenue (ETB)": c.revenue.toFixed(2),
      })),
    ];

    if (action === "csv") {
      downloadCSV(`menu-report-${dateStamp()}.csv`, toCSV(rows));
    } else if (action === "pdf") {
      const el = document.getElementById("menu-report-print");
      if (el) await exportElementToPDF(el, `menu-report-${dateStamp()}.pdf`);
    } else if (action === "print") {
      await printSelector("#menu-report-print", `Menu Performance · ${report.periodLabel}`);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-on-surface tracking-tight">Menu Performance</h1>
          <p className="text-xs text-on-surface-muted font-medium mt-1">{report?.periodLabel}</p>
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
                  period === p.value ? "bg-surface-container-lowest text-on-surface shadow-sm" : "text-on-surface-muted hover:text-on-surface"
                }`}
              >
                {p.label}
              </button>
            ))}
          </div>

          <select
            value={sortKey}
            onChange={(e) => setSortKey(e.target.value as SortKey)}
            className="px-3 py-2 bg-surface-container-lowest border border-outline-variant/50 rounded-xl text-xs font-semibold text-on-surface-muted focus:outline-none focus:ring-2 focus:ring-primary/20"
          >
            {SORTS.map((s) => (
              <option key={s.key} value={s.key}>{s.label}</option>
            ))}
          </select>
        </div>
      </div>

      {isLoading && (
        <div className="flex items-center justify-center py-24">
          <Loader2 className="w-5 h-5 animate-spin text-on-surface-faint" />
        </div>
      )}

      {isError || (!isLoading && !report) ? (
        <div className="py-20 text-center text-sm text-rose-500">Failed to load menu performance.</div>
      ) : report ? (
        <div id="menu-report-print" className="space-y-5">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
          <SectionCard
            title="Top 20 items"
            subtitle={`Sorted by ${SORTS.find((s) => s.key === sortKey)?.label.toLowerCase()}`}
            className="lg:col-span-2"
          >
            {sortedTop.length === 0 ? (
              <EmptyChart label="No sales in this period" />
            ) : (
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="text-[10px] font-bold uppercase tracking-wider text-on-surface-faint border-b border-outline-variant/40">
                    <th className="py-2 pr-4">#</th>
                    <th className="py-2 pr-4">Item</th>
                    <th className="py-2 pr-4 text-right">Category</th>
                    <th className="py-2 pr-4 text-right">Qty</th>
                    <th className="py-2 pr-4 text-right">Orders</th>
                    <th className="py-2 text-right">Revenue</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant/40">
                  {sortedTop.map((food, index) => (
                    <tr key={food.foodId ?? food.name}>
                      <td className="py-2.5 pr-4 text-on-surface-faint font-semibold">{index + 1}</td>
                      <td className="py-2.5 pr-4">
                        <p className="font-semibold text-on-surface">{food.name}</p>
                        <div className="h-1 w-24 bg-surface-container-high rounded-full mt-1 overflow-hidden">
                          <div className="h-full bg-primary rounded-full" style={{ width: `${(food.revenue / maxRevenue) * 100}%` }} />
                        </div>
                      </td>
                      <td className="py-2.5 pr-4 text-right text-on-surface-muted">{food.category ?? "—"}</td>
                      <td className="py-2.5 pr-4 text-right text-on-surface-muted">{formatNumber(food.quantity ?? 0)}</td>
                      <td className="py-2.5 pr-4 text-right text-on-surface-muted">{formatNumber(food.orders)}</td>
                      <td className="py-2.5 text-right font-bold text-on-surface">{formatCurrency(food.revenue)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </SectionCard>

          <div className="space-y-5">
            <SectionCard title="Zero-sales items" subtitle="Menu items with no sales">
              {report.zeroSalesItems.length === 0 ? (
                <div className="py-8 text-center">
                  <Trophy className="w-6 h-6 text-emerald-400 mx-auto" />
                  <p className="text-xs text-on-surface-muted font-medium mt-2">All items sold this period</p>
                </div>
              ) : (
                <ul className="space-y-2">
                  {report.zeroSalesItems.map((item) => (
                    <li key={item.foodId} className="flex items-center gap-2.5 text-xs">
                      <PackageX className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                      <span className="font-medium text-on-surface-muted truncate flex-1">{item.name}</span>
                      <span className="text-[10px] text-on-surface-faint font-semibold uppercase">{item.category}</span>
                    </li>
                  ))}
                </ul>
              )}
            </SectionCard>

            <SectionCard title="Category performance">
              {report.categoryRevenue.length === 0 ? (
                <EmptyChart />
              ) : (
                <div className="space-y-3">
                  {report.categoryRevenue.map((entry) => {
                    const max = report.categoryRevenue[0].revenue || 1;
                    return (
                      <div key={entry.category}>
                        <div className="flex items-baseline justify-between text-xs mb-1">
                          <span className="font-semibold text-on-surface-muted">{entry.category}</span>
                          <span className="text-on-surface-muted">
                            {formatCurrency(entry.revenue)} · {formatNumber(entry.orders)} orders
                          </span>
                        </div>
                        <div className="h-2 bg-surface-container-high rounded-full overflow-hidden">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-primary to-primary-light"
                            style={{ width: `${(entry.revenue / max) * 100}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </SectionCard>
          </div>
        </div>
        </div>
      ) : null}
    </div>
  );
}

function EmptyChart({ label = "No data" }: { label?: string }) {
  return <div className="py-8 text-center text-xs text-on-surface-faint font-medium">{label}</div>;
}