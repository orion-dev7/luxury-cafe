"use client";

import { formatETB } from "./CashFlowView";

export interface ZReportData {
  shiftNumber: number;
  restaurantName?: string;
  branchName?: string;
  openedByName?: string;
  closedByName?: string;
  openedAt?: string;
  closedAt?: string;
  startingFloat: number;
  salesByMethod?: { cash: number; card: number; transfer: number };
  settlementsIn: number;
  cashRefunds: number;
  tips: number;
  cashRegister: number;
  expectedCash: number;
  actualCash: number | null;
  overageShortage: number | null;
  grossSales: number;
  totalOrders: number;
  cancelledOrders: number;
  totalOrderItems: number;
  salesByOrders?: { method: string; count: number; amount: number }[];
  status: string;
}

function ct(iso: string | undefined): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleString([], {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function line(label: string, value: string, bold = false): string {
  return bold ? `${label}${value}` : `${label}${value}`;
}

export default function ZReport({ report, restaurantName = "Tana Restaurant" }: { report: ZReportData | null; restaurantName?: string }) {
  if (!report) {
    return (
      <div className="p-8 text-center text-sm text-on-surface-muted">
        No shift to report. Open a register first.
      </div>
    );
  }

  const cash = report.salesByMethod?.cash || 0;
  const card = report.salesByMethod?.card || 0;
  const transfer = report.salesByMethod?.transfer || 0;
  const gross = report.grossSales;
  const expected = report.expectedCash;
  const actual = report.actualCash;
  const diff = report.overageShortage;

  const row = (label: string, value: string, big = false) => (
    <div key={label} className={`flex items-center justify-between ${big ? "py-1" : "py-0.5"}`}>
      <span className={big ? "font-black uppercase" : ""}>{label}</span>
      <span className={`font-mono ${big ? "font-black" : ""}`}>{value}</span>
    </div>
  );

  return (
    <div className="bg-surface-container-lowest text-black rounded-xl p-6 font-mono text-[13px] leading-5">
      <div className="text-center border-b-2 border-black pb-2 mb-3">
        <p className="font-black text-base">{restaurantName}</p>
        <p className="text-xs">Z-REPORT{report.status === "OPEN" ? " · CURRENT SHIFT" : " · SHIFT CLOSED"}</p>
        <p className="text-xs">{report.branchName || ""}</p>
        <p className="text-xs mt-1">Shift #{report.shiftNumber}</p>
      </div>

      <div className="border-b border-black mb-2">
        {row("Opened", ct(report.openedAt))}
        {row("Closed", ct(report.closedAt))}
        {row("Cashier", report.openedByName || "—")}
        {report.closedByName ? row("Closed By", report.closedByName) : null}
      </div>

      <div className="border-b border-black mb-2 pb-1">
        <p className="font-black underline mb-1">TOTALS</p>
        {row("Cash Sales", formatETB(cash))}
        {row("Settlements In", formatETB(report.settlementsIn))}
        {row("Cash Refunds", `-${formatETB(report.cashRefunds)}`)}
      </div>

      <div className="border-b border-black mb-2 pb-1">
        <p className="font-black underline mb-1">GROSS</p>
        {row("Orders", String(report.totalOrders))}
        {row("Cancelled", String(report.cancelledOrders))}
        {row("Items Sold", String(report.totalOrderItems))}
        {row("Gross Sales (ETB)", formatETB(gross), true)}
      </div>

      <div className="border-b border-black mb-2 pb-1">
        <p className="font-black underline mb-1">PAYMENTS</p>
        {row("Cash", formatETB(cash + report.settlementsIn))}
        {row("Card", formatETB(card))}
        {row("Transfer", formatETB(transfer))}
        {row("Tips", formatETB(report.tips))}
      </div>

      <div className="border-b border-black mb-2 pb-1">
        <p className="font-black underline mb-1">CASH DRAWER</p>
        {row("Float", formatETB(report.startingFloat))}
        {row("Register", formatETB(report.cashRegister))}
        {row("Expected", formatETB(expected), true)}
        {row("Counted", formatETB(actual ?? 0), true)}
        {row(
          diff === null ? "Difference" : (diff ?? 0) > 0 ? "OVERRAGE" : (diff ?? 0) < 0 ? "SHORTAGE" : "Difference",
          formatETB(Math.abs(diff ?? 0)),
          true,
        )}
      </div>

      {report.salesByOrders && report.salesByOrders.length > 0 && (
        <div>
          <p className="font-black underline mb-1">BY PAYMENT ROUNDED</p>
          {report.salesByOrders.map((s) =>
            row(`${s.method} (${s.count})`, formatETB(s.amount)),
          )}
        </div>
      )}

      <div className="text-center border-t border-black pt-2 mt-3 text-xs">
        E&OE · {line("Generated ", ct(new Date().toISOString()))}
      </div>
    </div>
  );
}