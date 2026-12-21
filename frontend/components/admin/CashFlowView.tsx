"use client";

import { Banknote, Lock, CalendarClock } from "lucide-react";

export interface CashFlowData {
  startingFloat: number;
  cashRegister: number;
  settlementsIn: number;
  cashRecorded: number;
  cardSales: number;
  transferSales: number;
  cashRefunds: number;
  tips: number;
  expectedCash: number;
  actualCash: number | null;
  overageShortage: number | null;
  status: string;
  openedAt?: string;
}

interface CashFlowViewProps {
  flow: CashFlowData | null;
  cashierName?: string;
  branchName?: string;
  openedAt?: string;
}

export function formatETB(value: number | null | undefined): string {
  if (value === null || value === undefined) return "0.00";
  return `${Number(value).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export default function CashFlowView({
  flow,
  cashierName,
  branchName,
  openedAt,
}: CashFlowViewProps) {
  if (!flow) {
    return (
      <div className="bg-surface-container-lowest rounded-2xl border border-outline-variant/20 p-6">
        <div className="flex items-center gap-3 mb-4">
          <span className="w-10 h-10 rounded-xl bg-surface-container-high flex items-center justify-center text-on-surface-faint">
            <Lock className="w-5 h-5" />
          </span>
          <div>
            <h2 className="text-sm font-bold text-on-surface">Cash Flow</h2>
            <p className="text-xs text-on-surface-muted">Register is closed</p>
          </div>
        </div>
        <div className="rounded-xl border border-dashed border-outline-variant bg-surface-container/40 p-8 text-center text-sm text-on-surface-muted">
          No open shift. Open a register to start tracking cash flow.
        </div>
      </div>
    );
  }

  const difference = flow.overageShortage;
  const drawerLines = [
    { label: "Starting Float", amount: flow.startingFloat, sign: "+" as const, bold: false },
    { label: "Cash Sales (register)", amount: flow.cashRegister, sign: "+" as const, bold: false },
    { label: "Settlements In (waiters)", amount: flow.settlementsIn, sign: "+" as const, bold: false },
    {
      label: "Cash Refunds",
      amount: flow.cashRefunds,
      sign: (flow.cashRefunds || 0) > 0 ? ("-" as const) : ("+" as const),
      bold: false,
    },
    { label: "Expected Cash", amount: flow.expectedCash, sign: "+" as const, bold: true },
    { label: "Actual Cash (counted)", amount: flow.actualCash ?? 0, sign: "+" as const, bold: true },
    {
      label: difference === null ? "Difference" : (difference || 0) === 0 ? "Difference" : difference > 0 ? "Overage" : "Shortage",
      amount: Math.abs(difference ?? 0),
      sign: difference === null ? ("+" as const) : (difference || 0) > 0 ? ("+" as const) : ("-" as const),
      bold: true,
    },
  ];

  return (
    <div className="bg-surface-container-lowest rounded-2xl border border-outline-variant/20 p-6">
      <div className="flex items-start justify-between gap-3 mb-5">
        <div className="flex items-center gap-3">
          <span className="w-10 h-10 rounded-xl bg-emerald-50 flex items-center justify-center text-emerald-600">
            <Banknote className="w-5 h-5" />
          </span>
          <div>
            <h2 className="text-sm font-bold text-on-surface">Cash Flow</h2>
            <p className="text-xs text-on-surface-muted">
              {cashierName || "Cashier"}
              {branchName ? ` · ${branchName}` : ""}
            </p>
          </div>
        </div>
        {openedAt && (
          <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-on-surface-muted">
            <CalendarClock className="w-3.5 h-3.5" />
            {new Date(openedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
          </span>
        )}
      </div>

      <div className="font-mono text-sm rounded-xl border border-outline-variant/20 overflow-hidden">
        {drawerLines.map((line, i) => {
          const isResultRow = i === drawerLines.length - 1;
          const resultTone =
            isResultRow && difference !== null
              ? (difference ?? 0) === 0
                ? "bg-emerald-50 text-emerald-700"
                : (difference ?? 0) > 0
                  ? "bg-amber-50 text-amber-700"
                  : "bg-rose-50 text-rose-700"
              : null;
          return (
            <div
              key={i}
              className={`flex items-center justify-between px-5 py-2.5 ${
                i > 0 && !isResultRow && i !== 3 ? "border-t border-outline-variant/20" : ""
              } ${i === 3 ? "border-t border-dashed border-outline-variant/30" : ""} ${
                line.bold ? "bg-surface-container/60 text-on-surface" : ""
              } ${resultTone ?? ""}`}
            >
              <span className={line.bold ? "font-black" : "text-on-surface-muted"}>
                {line.label}
              </span>
              <span className="font-black whitespace-nowrap">
                {line.sign}
                {formatETB(line.amount)}
              </span>
            </div>
          );
        })}
        <div className="flex items-center justify-between px-5 py-2.5 border-t border-outline-variant/20 text-[11px] text-on-surface-muted">
          <span>Card &amp; Transfer sales (non-cash)</span>
          <span className="font-mono font-bold text-on-surface">
            {formatETB((flow.cardSales || 0) + (flow.transferSales || 0))}
          </span>
        </div>
        <div className="flex items-center justify-between px-5 py-2.5 border-t border-outline-variant/20 text-[11px] text-on-surface-muted">
          <span>Tips collected</span>
          <span className="font-mono font-bold text-on-surface">{formatETB(flow.tips)}</span>
        </div>
      </div>
    </div>
  );
}