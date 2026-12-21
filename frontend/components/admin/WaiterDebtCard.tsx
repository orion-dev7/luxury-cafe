"use client";

import { useState } from "react";
import { Banknote, CheckCircle2, Loader2, Printer, User } from "lucide-react";

export interface WaiterDebtOrder {
  id: string;
  orderNumber: string;
  tableNumber?: number | null;
  total: number;
  createdAt: string;
}

export interface WaiterDebt {
  waiter: { id: string; name: string; email?: string };
  debt: number;
  orderCount: number;
  orders?: WaiterDebtOrder[];
}

interface WaiterDebtCardProps {
  debt: WaiterDebt;
  onSettle: (waiterId: string) => void;
  onReceipt: (debt: WaiterDebt) => void;
  settling?: boolean;
}

export function formatETBLabel(value: number): string {
  return `ETB ${Number(value || 0).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function formatTime(iso: string): string {
  return new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

export default function WaiterDebtCard({
  debt,
  onSettle,
  onReceipt,
  settling,
}: WaiterDebtCardProps) {
  const [expanded, setExpanded] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const orders = debt.orders ?? [];

  return (
    <div className="bg-surface-container-lowest rounded-2xl border border-outline-variant/20 p-5 hover:shadow-md transition-all">
      <div className="flex items-center gap-3 mb-5">
        <div className="w-11 h-11 rounded-full bg-surface-container-high flex items-center justify-center font-black text-on-surface text-base border border-outline-variant/40">
          {debt.waiter.name?.charAt(0).toUpperCase() || "?"}
        </div>
        <div className="min-w-0">
          <p className="font-bold text-on-surface truncate">{debt.waiter.name}</p>
          <p className="text-xs text-on-surface-muted">
            {debt.orderCount} pending order{debt.orderCount === 1 ? "" : "s"}
          </p>
        </div>
      </div>

      <div className="flex items-center justify-between mb-5">
        <p className="text-xs text-on-surface-muted font-medium">Pending Cash</p>
        <p className="text-2xl font-black text-danger">{formatETBLabel(debt.debt)}</p>
      </div>

      {orders.length > 0 && (
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="w-full mb-3 px-3 py-2 border border-outline-variant/30 rounded-xl text-xs font-semibold text-on-surface-muted hover:bg-surface-container/50 transition-colors flex items-center justify-between"
        >
          <span>{expanded ? "Hide Orders" : "View Orders"}</span>
          <span className={`transition-transform ${expanded ? "rotate-180" : ""}`}>
            <User className="w-3.5 h-3.5" />
          </span>
        </button>
      )}

      {expanded && orders.length > 0 && (
        <div className="mb-4 border border-outline-variant/20 rounded-xl divide-y divide-outline-variant/10 max-h-56 overflow-y-auto">
          {orders.map((o: WaiterDebtOrder) => (
            <div key={o.id} className="px-3 py-2.5 flex items-center justify-between gap-3">
              <div>
                <p className="text-xs font-bold text-on-surface">{o.orderNumber}</p>
                <p className="text-[10px] text-on-surface-muted">
                  {o.tableNumber ? `${formatTime(o.createdAt)} · Table ${o.tableNumber}` : formatTime(o.createdAt)}
                </p>
              </div>
              <span className="text-xs font-bold text-on-surface">{formatETBLabel(o.total)}</span>
            </div>
          ))}
          <div className="px-3 py-2.5 bg-surface-container/50 flex items-center justify-between">
            <span className="text-[11px] font-bold text-on-surface-muted">Total Due</span>
            <span className="text-xs font-black text-danger">{formatETBLabel(debt.debt)}</span>
          </div>
        </div>
      )}

      <div className="flex gap-2">
        {confirming ? (
          <div className="flex-1 space-y-2.5">
            <p className="text-xs text-on-surface text-center font-medium bg-surface-container/60 rounded-xl px-3 py-2">
              Confirm collecting {formatETBLabel(debt.debt)} from {debt.waiter.name}?
            </p>
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => setConfirming(false)}
                className="py-2.5 border border-outline-variant/30 rounded-xl text-xs font-bold text-on-surface-muted hover:bg-surface-container/60 transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={() => onSettle(debt.waiter.id)}
                disabled={settling}
                className="py-2.5 bg-emerald-600 text-white rounded-xl text-xs font-bold hover:bg-emerald-700 disabled:opacity-50 flex items-center justify-center gap-1.5 transition-colors"
              >
                {settling ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <CheckCircle2 className="w-3.5 h-3.5" />}
                Confirm
              </button>
            </div>
          </div>
        ) : (
          <>
            <button
              onClick={() => setConfirming(true)}
              disabled={debt.debt === 0}
              className="flex-1 py-3 bg-on-surface text-on-surface-inverse rounded-xl text-xs font-bold hover:bg-on-surface/90 disabled:opacity-40 flex items-center justify-center gap-2 transition-colors"
            >
              <Banknote className="w-4 h-4" />
              Collect Cash
            </button>
            <button
              onClick={() => onReceipt(debt)}
              disabled={debt.debt === 0}
              title="Print handover slip"
              className="px-3 py-3 border border-outline-variant/30 rounded-xl text-on-surface-muted hover:bg-surface-container/60 disabled:opacity-40 transition-colors"
            >
              <Printer className="w-4 h-4" />
            </button>
          </>
        )}
      </div>
    </div>
  );
}