"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Loader2,
  Lock,
  CheckCircle2,
  AlertCircle,
  Printer,
  FileText,
  Banknote,
  Minus,
  Plus,
} from "lucide-react";
import { adminApi, type ShiftSummary } from "@/lib/api/admin";

interface ShiftFloatInfo {
  startingFloat: number;
  expectedCash?: number;
  cashSales?: number;
  cardSales?: number;
  transferSales?: number;
}

interface CashShiftModalProps {
  mode: "open" | "close";
  shift?: ShiftFloatInfo | null;
  onClose?: () => void;
}

const QUICK_FLOATS = [0, 1000, 2000, 5000, 10000];
const DENOMINATIONS = [
  { value: 100, label: "100 ETB" },
  { value: 50, label: "50 ETB" },
  { value: 20, label: "20 ETB" },
  { value: 10, label: "10 ETB" },
  { value: 5, label: "5 ETB" },
  { value: 1, label: "1 ETB" },
];

export default function CashShiftModal({ mode, shift, onClose }: CashShiftModalProps) {
  const queryClient = useQueryClient();
  const [amount, setAmount] = useState("");
  const [notes, setNotes] = useState("");
  const [countMode, setCountMode] = useState<"typed" | "count">("typed");
  const [counts, setCounts] = useState<Record<number, string>>({});
  const [closedShiftData, setClosedShiftData] = useState<ShiftSummary | null>(
    null,
  );

  const isClosing = mode === "close";

  const countedTotal = DENOMINATIONS.reduce(
    (sum, d) => sum + d.value * (Number(counts[d.value]) || 0),
    0,
  );

  const effectiveAmount = isClosing && countMode === "count" ? countedTotal.toString() : amount;

  const parsedAmount = Number(effectiveAmount) || 0;
  const difference = isClosing && shift ? parsedAmount - (shift.expectedCash ?? 0) : 0;

  const setCount = (denomValue: number, delta: number) => {
    setCounts((prev) => {
      const current = Number(prev[denomValue]) || 0;
      const next = Math.max(0, current + delta);
      return { ...prev, [denomValue]: next === 0 ? "" : String(next) };
    });
  };

  const shiftMutation = useMutation({
    mutationFn: () => {
      if (isClosing) {
        return adminApi.closeShift(parsedAmount, notes);
      }
      return adminApi.openShift(parsedAmount, notes);
    },
    onSuccess: (data: ShiftSummary) => {
      queryClient.invalidateQueries({ queryKey: ["adminActiveShift"] });
      if (isClosing) {
        setClosedShiftData(data);
      } else {
        if (onClose) onClose();
      }
    },
  });

  return (
    <div className="modal-backdrop fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 print:bg-surface-container-lowest print:p-0">
      <div className="modal-card bg-surface-container-lowest w-full max-w-md rounded-3xl shadow-2xl overflow-hidden border border-outline-variant/50 print:shadow-none print:border-none print:w-full print:max-w-none">

        {closedShiftData ? (
          <div className="p-8">
            {/* Z-Report screen (printable) */}
            <div className="text-center mb-6">
              <div className="w-16 h-16 rounded-full mx-auto flex items-center justify-center mb-4 bg-emerald-50 text-emerald-600 print:hidden">
                <FileText className="w-8 h-8" />
              </div>
              <h2 className="text-2xl font-black text-on-surface uppercase tracking-widest">Z-Report</h2>
              <p className="text-sm text-on-surface-muted font-medium mt-1">End of Shift Summary</p>
            </div>

            <div className="space-y-4 font-mono text-sm border-t border-b border-dashed border-outline py-6">
              <div className="flex justify-between">
                <span className="text-on-surface-muted">Date</span>
                <span className="font-bold text-on-surface">
                  {new Date().toLocaleDateString()} {new Date().toLocaleTimeString()}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-on-surface-muted">Starting Float</span>
                <span className="font-bold text-on-surface">{closedShiftData.startingFloat?.toFixed(2)} ETB</span>
              </div>
              <div className="flex justify-between">
                <span className="text-on-surface-muted">Cash Sales</span>
                <span className="font-bold text-on-surface">{closedShiftData.cashSales?.toFixed(2) || "0.00"} ETB</span>
              </div>
              <div className="flex justify-between">
                <span className="text-on-surface-muted">Card Sales</span>
                <span className="font-bold text-on-surface">{closedShiftData.cardSales?.toFixed(2) || "0.00"} ETB</span>
              </div>
              <div className="flex justify-between">
                <span className="text-on-surface-muted">Transfer Sales</span>
                <span className="font-bold text-on-surface">{closedShiftData.transferSales?.toFixed(2) || "0.00"} ETB</span>
              </div>
              <div className="flex justify-between">
                <span className="text-on-surface-muted">Expected in Drawer</span>
                <span className="font-bold text-on-surface">{closedShiftData.expectedCash?.toFixed(2)} ETB</span>
              </div>
              <div className="flex justify-between pt-4 mt-4 border-t border-outline-variant/40">
                <span className="text-on-surface-muted font-semibold">Actual Counted</span>
                <span className="font-black text-on-surface text-base">{closedShiftData.actualCash?.toFixed(2)} ETB</span>
              </div>
              <div className={`flex justify-between p-3 rounded-lg mt-2 ${
                (closedShiftData.overageShortage || 0) === 0
                  ? "bg-emerald-50 text-emerald-700"
                  : (closedShiftData.overageShortage || 0) > 0
                    ? "bg-amber-50 text-amber-700"
                    : "bg-rose-50 text-rose-700"
              }`}>
                <span className="font-bold">
                  {(closedShiftData.overageShortage || 0) === 0 ? "Difference" : (closedShiftData.overageShortage || 0) > 0 ? "Overage" : "Shortage"}
                </span>
                <span className="font-black">
                  {Math.abs(closedShiftData.overageShortage || 0).toFixed(2)} ETB
                </span>
              </div>
            </div>

            <div className="mt-8 flex gap-3 print:hidden">
              <button
                onClick={() => { if (onClose) onClose(); }}
                className="flex-1 py-3 px-4 border border-outline-variant/50 text-on-surface-muted rounded-xl font-bold hover:bg-surface-container transition-colors"
              >
                Close
              </button>
              <button
                onClick={() => window.print()}
                className="flex-[2] py-3 px-4 bg-primary text-white rounded-xl font-bold flex items-center justify-center gap-2 hover:bg-primary transition-colors"
              >
                <Printer className="w-5 h-5" />
                Print Report
              </button>
            </div>
          </div>
        ) : (
          <>
            <div className="p-6 bg-surface-container border-b border-outline-variant/50 text-center">
              <div className="w-16 h-16 rounded-full mx-auto flex items-center justify-center mb-4 shadow-inner bg-surface-container-high text-on-surface-muted">
                {isClosing ? <Lock className="w-8 h-8" /> : <Banknote className="w-8 h-8" />}
              </div>
              <h2 className="text-2xl font-black text-on-surface tracking-tight">
                {isClosing ? "Close Register" : "Open Register"}
              </h2>
              <p className="text-sm text-on-surface-muted mt-2">
                {isClosing
                  ? "End your shift and declare your final cash drawer count."
                  : "Start your shift by declaring your starting cash float."}
              </p>
            </div>

            <div className="p-6 space-y-6">
              {isClosing && shift && (
                <div className="bg-surface-container rounded-xl p-4 border border-outline-variant/50 space-y-2">
                  <div className="flex justify-between text-sm">
                    <span className="text-on-surface-muted">Starting Float</span>
                    <span className="font-semibold text-on-surface">{shift.startingFloat.toFixed(2)} ETB</span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-on-surface-muted">Cash Sales</span>
                    <span className="font-semibold text-on-surface">{shift.cashSales?.toFixed(2) || "0.00"} ETB</span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-on-surface-muted">Card Sales</span>
                    <span className="font-semibold text-on-surface">{shift.cardSales?.toFixed(2) || "0.00"} ETB</span>
                  </div>
                  <div className="flex justify-between text-sm">
                    <span className="text-on-surface-muted">Transfer Sales</span>
                    <span className="font-semibold text-on-surface">{shift.transferSales?.toFixed(2) || "0.00"} ETB</span>
                  </div>
                  <div className="pt-2 mt-2 border-t border-outline-variant/50 flex justify-between text-sm font-black">
                    <span className="text-on-surface">Expected in Drawer</span>
                    <span className="text-on-surface">{(shift.expectedCash ?? 0).toFixed(2)} ETB</span>
                  </div>
                </div>
              )}

              {!isClosing && (
                <div className="flex flex-wrap gap-2">
                  {QUICK_FLOATS.map((qf) => (
                    <button
                      key={qf}
                      type="button"
                      onClick={() => setAmount(String(qf))}
                      className={`px-3.5 py-2 rounded-xl text-xs font-bold border transition-all ${
                        Number(amount) === qf
                          ? "bg-primary border-primary text-white"
                          : "border-outline-variant/50 text-on-surface-muted hover:border-outline bg-surface-container-lowest"
                      }`}
                    >
                      {qf === 0 ? "Empty" : `${qf.toLocaleString()} ETB`}
                    </button>
                  ))}
                </div>
              )}

              {isClosing && (
                <div className="flex bg-surface-container-high p-1 rounded-xl gap-1">
                  {(["count", "typed"] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setCountMode(m)}
                      className={`flex-1 py-2 rounded-lg text-xs font-bold transition-all ${
                        countMode === m ? "bg-surface-container-lowest text-on-surface shadow-sm" : "text-on-surface-muted"
                      }`}
                    >
                      {m === "count" ? "Count Bills" : "Type Amount"}
                    </button>
                  ))}
                </div>
              )}

              {isClosing && countMode === "count" ? (
                <div className="space-y-2">
                  {DENOMINATIONS.map((d) => {
                    const count = Number(counts[d.value]) || 0;
                    return (
                      <div
                        key={d.value}
                        className="flex items-center justify-between p-3 bg-surface-container-lowest border border-outline-variant/50 rounded-xl"
                      >
                        <span className="text-sm font-bold text-on-surface-muted">{d.label}</span>
                        <div className="flex items-center gap-3">
                          <button
                            type="button"
                            onClick={() => setCount(d.value, -1)}
                            className="w-8 h-8 rounded-lg bg-surface-container-high flex items-center justify-center text-on-surface-muted hover:bg-outline-variant/40 transition-colors"
                          >
                            <Minus className="w-3.5 h-3.5" />
                          </button>
                          <span className="w-8 text-center font-black text-on-surface">
                            {count || 0}
                          </span>
                          <button
                            type="button"
                            onClick={() => setCount(d.value, 1)}
                            className="w-8 h-8 rounded-lg bg-surface-container-high flex items-center justify-center text-on-surface-muted hover:bg-outline-variant/40 transition-colors"
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                          <span className="w-20 text-right text-xs font-bold text-on-surface-muted">
                            {(d.value * count).toLocaleString()} ETB
                          </span>
                        </div>
                      </div>
                    );
                  })}
                  <div className="flex justify-between p-3 bg-primary text-white rounded-xl font-black text-sm">
                    <span>Total Counted</span>
                    <span>{countedTotal.toLocaleString()} ETB</span>
                  </div>
                </div>
              ) : (
                <div>
                  <label className="block text-sm font-bold text-on-surface-muted mb-2">
                    {isClosing ? "Actual Cash Counted (ETB)" : "Starting Float (ETB)"}
                  </label>
                  <div className="relative">
                    <div className="absolute inset-y-0 left-0 pl-4 flex items-center pointer-events-none">
                      <span className="text-on-surface-faint font-bold">ETB</span>
                    </div>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={amount}
                      onChange={(e) => setAmount(e.target.value)}
                      className="w-full pl-14 pr-4 py-3 bg-surface-container-lowest border border-outline-variant/50 rounded-xl text-lg font-bold text-on-surface focus:ring-2 focus:ring-primary/20 outline-none transition-all"
                      placeholder="0.00"
                    />
                  </div>
                </div>
              )}

              {isClosing && effectiveAmount !== "" && (
                <div className={`p-4 rounded-xl flex items-start gap-3 border ${
                  difference === 0
                    ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                    : difference > 0
                      ? "bg-amber-50 border-amber-200 text-amber-800"
                      : "bg-rose-50 border-rose-200 text-rose-800"
                }`}>
                  {difference === 0 ? (
                    <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5" />
                  ) : (
                    <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
                  )}
                  <div>
                    <p className="font-bold text-sm">
                      {difference === 0
                        ? "Drawer is perfectly balanced!"
                        : difference > 0
                          ? `Overage of ${Math.abs(difference).toFixed(2)} ETB`
                          : `Shortage of ${Math.abs(difference).toFixed(2)} ETB`}
                    </p>
                    {difference !== 0 && (
                      <p className="text-xs mt-1 opacity-80">
                        This discrepancy will be recorded in the shift log.
                      </p>
                    )}
                  </div>
                </div>
              )}

              <div>
                <label className="block text-sm font-bold text-on-surface-muted mb-2">
                  Notes (Optional)
                </label>
                <textarea
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full px-4 py-3 bg-surface-container-lowest border border-outline-variant/50 rounded-xl text-sm font-medium focus:ring-2 focus:ring-primary/20 outline-none transition-all resize-none h-24"
                  placeholder="Any details about the drawer..."
                />
              </div>

              <div className="flex gap-3 pt-2">
                {onClose && (
                  <button
                    type="button"
                    onClick={onClose}
                    className="flex-1 py-3 px-4 bg-surface-container-lowest border border-outline-variant/50 text-on-surface-muted rounded-xl font-bold hover:bg-surface-container transition-colors"
                  >
                    Cancel
                  </button>
                )}
                <button
                  onClick={() => shiftMutation.mutate()}
                  disabled={
                    (effectiveAmount === "" && !(isClosing && countMode === "count")) ||
                    shiftMutation.isPending
                  }
                  className="flex-[2] py-3 px-4 rounded-xl text-white font-bold flex items-center justify-center gap-2 transition-all shadow-md hover:shadow-lg disabled:opacity-50 disabled:cursor-not-allowed bg-primary hover:bg-primary"
                >
                  {shiftMutation.isPending ? (
                    <Loader2 className="w-5 h-5 animate-spin" />
                  ) : isClosing ? (
                    "Close Shift"
                  ) : (
                    "Open Shift"
                  )}
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}