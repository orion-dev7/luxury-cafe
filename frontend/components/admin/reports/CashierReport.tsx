"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { useBranch } from "@/contexts/BranchContext";
import { adminApi } from "@/lib/api/admin";
import { SectionCard, formatCurrency, formatNumber } from "./ReportPrimitives";
import ExportButton, { type ExportAction } from "@/components/admin/ExportButton";
import { toCSV, downloadCSV, dateStamp } from "@/lib/export/csv";
import { exportElementToPDF, printSelector } from "@/lib/export/pdf";

type Range = "TODAY" | "WEEK" | "MONTH";

const RANGES: { value: Range; label: string }[] = [
  { value: "TODAY", label: "Today" },
  { value: "WEEK", label: "This Week" },
  { value: "MONTH", label: "This Month" },
];

interface CashierShift {
  openedAt?: string;
  closedAt?: string;
  startingFloat: number;
  cashSales: number;
  expectedCash?: number;
  actualCash?: number;
  overageShortage?: number;
}

interface CashierReportData {
  totalSales?: number;
  totalTransactions?: number;
  avgTransactionValue?: number;
  drawerAccuracy?: number | null;
  paymentBreakdown?: Partial<Record<"cash" | "card" | "transfer", number>>;
  shiftHistory?: CashierShift[];
}

export function CashierReport() {
  const { selectedBranch } = useBranch();
  const [range, setRange] = useState<Range>("TODAY");

  const { data, isLoading, isError } = useQuery({
    queryKey: ["cashierPerformance", selectedBranch?.id, range],
    queryFn: () => adminApi.getCashierPerformance({ branchId: selectedBranch?.id ?? "", range }),
  });

  const report = data as CashierReportData;

  const handleExport = async (action: ExportAction) => {
    if (!report) return;
    const rows = [
      ...(["cash", "card", "transfer"] as const).map((method) => ({
        Section: "Payment methods",
        Method: method,
        "Amount (ETB)": (report.paymentBreakdown?.[method] ?? 0).toFixed(2),
      })),
      ...((report.shiftHistory ?? []) as CashierShift[]).map((shift) => ({
        Section: "Shift history",
        Opened: shift.openedAt ? new Date(shift.openedAt).toLocaleString() : "",
        Closed: shift.closedAt ? new Date(shift.closedAt).toLocaleString() : "",
        "Starting float (ETB)": shift.startingFloat.toFixed(2),
        "Cash sales (ETB)": shift.cashSales.toFixed(2),
        "Expected (ETB)": (shift.expectedCash ?? 0).toFixed(2),
        "Actual (ETB)": (shift.actualCash ?? 0).toFixed(2),
        "Variance (ETB)": (shift.overageShortage ?? 0).toFixed(2),
      })),
    ];

    if (action === "csv") {
      downloadCSV(`cashier-report-${dateStamp()}.csv`, toCSV(rows));
    } else if (action === "pdf") {
      const el = document.getElementById("cashier-report-print");
      if (el) await exportElementToPDF(el, `cashier-report-${dateStamp()}.pdf`);
    } else if (action === "print") {
      await printSelector("#cashier-report-print", `Cashier Report · ${range.toLowerCase()} summary`);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-on-surface tracking-tight">Cashier Report</h1>
          <p className="text-xs text-on-surface-muted font-medium mt-1 capitalize">{range.toLowerCase()} summary</p>
        </div>

        <div className="flex items-center gap-2">
          <ExportButton onExport={handleExport} label="Export" />
          <div className="flex items-center gap-1 bg-surface-container-high p-1 rounded-xl">
          {RANGES.map((r) => (
            <button
              key={r.value}
              type="button"
              onClick={() => setRange(r.value)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                range === r.value ? "bg-surface-container-lowest text-on-surface shadow-sm" : "text-on-surface-muted hover:text-on-surface"
              }`}
            >
              {r.label}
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
        <div className="py-20 text-center text-sm text-rose-500">Failed to load the cashier report.</div>
      ) : report ? (
        <div id="cashier-report-print" className="space-y-5">
          <div className="grid grid-cols-1 gap-5">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <SummaryCell label="Total sales" value={formatCurrency(report.totalSales)} />
            <SummaryCell label="Transactions" value={formatNumber(report.totalTransactions)} />
            <SummaryCell label="Avg per transaction" value={formatCurrency(report.avgTransactionValue)} />
            <SummaryCell label="Drawer accuracy" value={report.drawerAccuracy != null ? `${report.drawerAccuracy}%` : "—"} />
          </div>

          {report.paymentBreakdown && (
            <SectionCard title="Payment methods" subtitle="Revenue by method">
              <div className="grid grid-cols-3 gap-3">
                {(["cash", "card", "transfer"] as const).map((method) => (
                  <div key={method} className="bg-surface-container rounded-2xl p-4 text-center">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-on-surface-faint">{method}</p>
                    <p className="text-lg font-bold text-on-surface mt-1">{formatCurrency(report.paymentBreakdown?.[method] ?? 0)}</p>
                  </div>
                ))}
              </div>
            </SectionCard>
          )}

          {report.shiftHistory && report.shiftHistory.length > 0 && (
            <SectionCard title="Shift history" subtitle="Recent closed shifts">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs mobile-cards">
                  <thead>
                    <tr className="text-[10px] font-bold uppercase tracking-wider text-on-surface-faint border-b border-outline-variant/40">
                      <th className="py-2 pr-4">Opened</th>
                      <th className="py-2 pr-4">Closed</th>
                      <th className="py-2 pr-4 text-right">Starting float</th>
                      <th className="py-2 pr-4 text-right">Cash sales</th>
                      <th className="py-2 pr-4 text-right">Expected</th>
                      <th className="py-2 pr-4 text-right">Actual</th>
                      <th className="py-2 text-right">Variance</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-outline-variant/40">
                    {report.shiftHistory.map((shift: CashierShift, index: number) => (
                      <tr key={index}>
                        <td className="py-2.5 pr-4 text-on-surface-muted" data-label="Opened">{new Date(shift.openedAt ?? "").toLocaleString()}</td>
                        <td className="py-2.5 pr-4 text-on-surface-muted" data-label="Closed">{shift.closedAt ? new Date(shift.closedAt).toLocaleString() : "—"}</td>
                        <td className="py-2.5 pr-4 text-right text-on-surface-muted" data-label="Starting float">{formatCurrency(shift.startingFloat)}</td>
                        <td className="py-2.5 pr-4 text-right text-on-surface-muted" data-label="Cash sales">{formatCurrency(shift.cashSales)}</td>
                        <td className="py-2.5 pr-4 text-right text-on-surface-muted" data-label="Expected">{formatCurrency(shift.expectedCash ?? 0)}</td>
                        <td className="py-2.5 pr-4 text-right text-on-surface-muted" data-label="Actual">{formatCurrency(shift.actualCash ?? 0)}</td>
                        <td className="py-2.5 text-right font-bold text-on-surface" data-label="Variance">{formatCurrency(shift.overageShortage ?? 0)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </SectionCard>
          )}
        </div>
        </div>
      ) : null}
    </div>
  );
}

function SummaryCell({ label, value }: { label: string; value: string }) {
  return (
    <div className="bg-surface-container-lowest border border-outline-variant/50 rounded-2xl p-5 shadow-sm overflow-hidden relative">
      <span className="absolute inset-x-0 top-0 h-1 bg-primary" />
      <p className="text-[11px] font-bold uppercase tracking-wider text-on-surface-faint">{label}</p>
      <p className="text-2xl font-bold text-on-surface tracking-tight mt-1.5">{value}</p>
    </div>
  );
}