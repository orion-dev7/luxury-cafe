"use client";

import { useMemo, useState } from "react";
import { ArrowDown, ArrowUp, Loader2 } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { useBranch } from "@/contexts/BranchContext";
import { adminApi } from "@/lib/api/admin";
import { RestaurantReport } from "@/types/report";
import { SectionCard, formatCurrency, formatNumber } from "./ReportPrimitives";
import ExportButton, { type ExportAction } from "@/components/admin/ExportButton";
import { toCSV, downloadCSV, dateStamp } from "@/lib/export/csv";
import { exportElementToPDF, printSelector } from "@/lib/export/pdf";

type Period = "TODAY" | "WEEK" | "MONTH";
type SortKey = "revenue" | "orders" | "avgTicket" | "name" | "tips";

const PERIODS: { value: Period; label: string }[] = [
  { value: "TODAY", label: "Today" },
  { value: "WEEK", label: "This Week" },
  { value: "MONTH", label: "This Month" },
];

const COLUMNS: { key: SortKey; label: string; align?: string }[] = [
  { key: "name", label: "Waiter" },
  { key: "orders", label: "Orders", align: "text-right" },
  { key: "revenue", label: "Revenue", align: "text-right" },
  { key: "avgTicket", label: "Avg Ticket", align: "text-right" },
  { key: "tips", label: "Tips", align: "text-right" },
];

export function WaiterPerformanceTable() {
  const { selectedBranch } = useBranch();
  const [period, setPeriod] = useState<Period>("WEEK");
  const [sortKey, setSortKey] = useState<SortKey>("revenue");
  const [sortDir, setSortDir] = useState<1 | -1>(-1);

  const { data, isLoading, isError } = useQuery({
    queryKey: ["adminReports", selectedBranch?.id, period],
    queryFn: () => adminApi.getReports({ branchId: selectedBranch?.id, period }),
  });

  const report = data as RestaurantReport | undefined;

  const rows = useMemo(() => {
    if (!report?.staffPerformance) return [];
    return [...report.staffPerformance].sort((a, b) => {
      const av = a[sortKey] ?? 0;
      const bv = b[sortKey] ?? 0;
      if (typeof av === "string" || typeof bv === "string") {
        return sortDir * String(av).localeCompare(String(bv));
      }
      return sortDir * ((av as number) - (bv as number));
    });
  }, [report, sortKey, sortDir]);

  const toggleSort = (key: SortKey) => {
    if (key === sortKey) {
      setSortDir((d) => (d === 1 ? -1 : 1));
    } else {
      setSortKey(key);
      setSortDir(key === "name" ? 1 : -1);
    }
  };

  const maxRevenue = report?.staffPerformance?.[0]?.revenue ?? 1;

  const handleExport = async (action: ExportAction) => {
    if (!report) return;
    const csvRows = rows.map((s) => ({
      Section: "Waiter performance",
      Waiter: s.name,
      Orders: s.orders,
      "Revenue (ETB)": s.revenue.toFixed(2),
      "Avg ticket (ETB)": (s.avgTicket ?? 0).toFixed(2),
      "Tips (ETB)": (s.tips ?? 0).toFixed(2),
    }));

    if (action === "csv") {
      downloadCSV(`waiters-report-${dateStamp()}.csv`, toCSV(csvRows));
    } else if (action === "pdf") {
      const el = document.getElementById("waiters-report-print");
      if (el) await exportElementToPDF(el, `waiters-report-${dateStamp()}.pdf`);
    } else if (action === "print") {
      await printSelector("#waiters-report-print", `Waiter Performance · ${report.periodLabel}`);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-on-surface tracking-tight">Waiter Performance</h1>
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
        </div>
      </div>

      {isLoading && (
        <div className="flex items-center justify-center py-24">
          <Loader2 className="w-5 h-5 animate-spin text-on-surface-faint" />
        </div>
      )}

      {isError || (!isLoading && !report) ? (
        <div className="py-20 text-center text-sm text-rose-500">Failed to load performance data.</div>
      ) : report ? (
        <div id="waiters-report-print">
          <SectionCard title="Staff" subtitle="Waiters sorted by revenue">
          {rows.length === 0 ? (
            <div className="py-10 text-center text-xs text-on-surface-faint font-medium">
              No waiter activity in this period.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs mobile-cards">
                <thead>
                  <tr className="text-[10px] font-bold uppercase tracking-wider text-on-surface-faint border-b border-outline-variant/40">
                    {COLUMNS.map((col) => (
                      <th key={col.key} className={`py-2 pr-4 last:pr-0 ${col.align ?? ""}`}>
                        <button
                          type="button"
                          onClick={() => toggleSort(col.key)}
                          className={`inline-flex items-center gap-1 uppercase tracking-wider hover:text-on-surface-muted ${
                            sortKey === col.key ? "text-on-surface" : ""
                          }`}
                        >
                          {col.label}
                          {sortKey === col.key &&
                            (sortDir === 1 ? <ArrowUp className="w-3 h-3" /> : <ArrowDown className="w-3 h-3" />)}
                        </button>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant/40">
                  {rows.map((staff) => (
                    <tr key={staff.waiterId ?? staff.name}>
                      <td className="py-3 pr-4" data-label="Waiter">
                        <div className="flex items-center gap-2.5">
                          <div className="w-7 h-7 rounded-full bg-surface-container-high border border-outline-variant/50 flex items-center justify-center text-[10px] font-bold text-on-surface-muted">
                            {staff.name.charAt(0).toUpperCase()}
                          </div>
                          <div className="min-w-0">
                            <p className="font-semibold text-on-surface">{staff.name}</p>
                            <div className="h-1 w-20 bg-surface-container-high rounded-full mt-1 overflow-hidden">
                              <div className="h-full bg-primary rounded-full" style={{ width: `${(staff.revenue / maxRevenue) * 100}%` }} />
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 pr-4 text-right text-on-surface-muted" data-label="Orders">{formatNumber(staff.orders)}</td>
                      <td className="py-3 pr-4 text-right font-bold text-on-surface" data-label="Revenue">{formatCurrency(staff.revenue)}</td>
                      <td className="py-3 pr-4 text-right text-on-surface-muted" data-label="Avg Ticket">{formatCurrency(staff.avgTicket ?? 0)}</td>
                      <td className="py-3 text-right text-emerald-600 font-semibold" data-label="Tips">{formatCurrency(staff.tips ?? 0)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </SectionCard>
        </div>
      ) : null}
    </div>
  );
}