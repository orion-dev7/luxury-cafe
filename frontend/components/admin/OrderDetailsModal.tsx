"use client";

import {
  X,
  Receipt,
  Clock,
  User,
  Phone,
  CreditCard,
  Wallet,
  Banknote,
  FileText,
  AlertTriangle,
  type LucideIcon,
} from "lucide-react";
import OrderTimeline from "./OrderTimeline";
import { type AdminOrder, type AdminOrderItem } from "@/lib/api/admin";

interface OrderHistoryEntry {
  status: string;
  timestamp: string;
  note?: string;
}

type AdminOrderWithHistory = AdminOrder & {
  waiterName?: string;
  statusHistory?: OrderHistoryEntry[];
};

interface OrderDetailsModalProps {
  order: AdminOrderWithHistory | null;
  onClose: () => void;
}

const PAYMENT_ICONS: Record<string, LucideIcon> = {
  Cash: Banknote,
  Card: CreditCard,
  Transfer: FileText,
};

function itemFood(item: AdminOrderItem) {
  return typeof item.foodId === "object" && item.foodId !== null
    ? item.foodId
    : undefined;
}

export default function OrderDetailsModal({ order, onClose }: OrderDetailsModalProps) {
  if (!order) return null;

  const items = order.items || [];
  const paymentMethod = order.paymentMethod;
  const isSplit = Array.isArray(order.paymentBreakdown) && order.paymentBreakdown.length > 0;
  const timeline = order.statusHistory || [];
  const waiterName =
    order.waiterId && typeof order.waiterId === "object"
      ? order.waiterId.name
      : order.waiterName;

  return (
    <div className="modal-backdrop fixed inset-0 z-50 flex items-center justify-center p-4">
      <div
        className="absolute inset-0 bg-primary/40 backdrop-blur-sm"
        onClick={onClose}
      />

      <div className="modal-card relative w-full max-w-lg bg-surface-container-lowest rounded-3xl shadow-xl overflow-hidden flex flex-col max-h-[90vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-outline-variant/40 bg-surface-container/40">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-lg font-black text-on-surface">
                {order.orderNumber || `#${String(order.id).slice(-5).toUpperCase()}`}
              </h2>
              {order.trackingCode && (
                <span className="font-mono text-xs font-black text-on-surface-muted bg-outline-variant/40 px-2 py-0.5 rounded-md">
                  #{order.trackingCode}
                </span>
              )}
            </div>
            <div className="flex items-center gap-2 mt-1">
              <StatusBadge status={order.status} />
              <span className="text-xs text-on-surface-muted">
                Table {order.tableNumber ?? "?"}
              </span>
              {order.orderType === "WALK_IN" && (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-surface-container-high text-on-surface-muted border border-outline-variant/50">
                  Walk-in
                </span>
              )}
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-on-surface-faint hover:bg-surface-container-high hover:text-on-surface rounded-xl transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable content */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* Metadata grid */}
          <div className="grid grid-cols-2 gap-4 text-sm">
            <MetaItem
              icon={<Clock className="w-4 h-4 text-on-surface-faint" />}
              label="Date & Time"
              value={new Date(order.createdAt).toLocaleString()}
            />
            {order.waiterId && (
              <MetaItem
                icon={<User className="w-4 h-4 text-on-surface-faint" />}
                label="Waiter"
                value={waiterName || "—"}
              />
            )}
            {order.customerName && (
              <MetaItem
                icon={<User className="w-4 h-4 text-on-surface-faint" />}
                label="Customer"
                value={order.customerName}
              />
            )}
            {order.customerPhone && (
              <MetaItem
                icon={<Phone className="w-4 h-4 text-on-surface-faint" />}
                label="Phone"
                value={order.customerPhone}
              />
            )}
            {(order.guestsCount ?? 0) > 1 && (
              <MetaItem
                icon={<User className="w-4 h-4 text-on-surface-faint" />}
                label="Guests"
                value={String(order.guestsCount)}
              />
            )}
            {paymentMethod && (
              <MetaItem
                icon={(() => {
                  const Icon = PAYMENT_ICONS[paymentMethod] || Wallet;
                  return <Icon className="w-4 h-4 text-on-surface-faint" />;
                })()}
                label="Payment"
                value={isSplit ? `Split (${(order.paymentBreakdown ?? []).length} methods)` : paymentMethod}
              />
            )}
          </div>

          <hr className="border-outline-variant/40" />

          {/* Order Items */}
          <div>
            <h3 className="text-sm font-bold text-on-surface mb-3 flex items-center gap-1.5">
              <Receipt className="w-4 h-4 text-on-surface-faint" />
              Order Items
              <span className="text-xs font-normal text-on-surface-faint ml-1">
                ({items.reduce((s: number, i: AdminOrderItem) => s + i.quantity, 0)} total)
              </span>
            </h3>
            <div className="space-y-2">
              {items.length === 0 ? (
                <p className="text-xs text-on-surface-faint italic">No items found.</p>
              ) : (
                items.map((item: AdminOrderItem, idx: number) => {
                  const isVoided = item.status === "VOIDED";
                  return (
                    <div
                      key={item.id || idx}
                      className={`flex justify-between items-start px-3 py-2.5 rounded-xl border transition-colors ${
                        isVoided
                          ? "bg-rose-50/60 border-rose-200/60 opacity-60"
                          : "bg-surface-container/50 border-outline-variant/40"
                      }`}
                    >
                      <div className="flex-1 min-w-0">
                        <p className={`text-sm font-semibold ${isVoided ? "text-on-surface-faint line-through" : "text-on-surface"}`}>
                          {item.quantity}x {itemFood(item)?.name || item.name}
                        </p>
                        {(item.notes || (item.quickNotes && item.quickNotes.length > 0)) && (
                          <div className="flex flex-wrap gap-1 mt-1">
                            {item.quickNotes?.map((qn: string) => (
                              <span key={qn} className="text-[10px] bg-amber-100 text-amber-700 px-1.5 py-0.5 rounded-md font-medium">
                                {qn}
                              </span>
                            ))}
                            {item.notes && (
                              <span className="text-[11px] text-on-surface-muted italic">
                                Note: {item.notes}
                              </span>
                            )}
                          </div>
                        )}
                        {isVoided && (
                          <p className="text-[10px] text-rose-500 mt-0.5 flex items-center gap-1">
                            <AlertTriangle className="w-3 h-3" />
                            Voided
                          </p>
                        )}
                      </div>
                      <div className="text-right ml-3 flex-shrink-0">
                        <p className={`text-sm font-semibold ${isVoided ? "text-on-surface-faint line-through" : "text-on-surface"}`}>
                          {(item.subtotal || item.quantity * (itemFood(item)?.price || item.unitPrice || 0)).toLocaleString()} ETB
                        </p>
                        <p className="text-[10px] text-on-surface-faint">
                          @{(itemFood(item)?.price || item.unitPrice || 0).toLocaleString()} ea
                        </p>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          <hr className="border-outline-variant/40" />

          {/* Totals */}
          <div className="space-y-1.5 text-sm">
            <div className="flex justify-between text-on-surface-muted">
              <span>Subtotal</span>
              <span>{(order.subtotal || 0).toLocaleString()} ETB</span>
            </div>
            {order.discount > 0 && (
              <div className="flex justify-between text-rose-500">
                <span>Discount</span>
                <span>-{order.discount.toLocaleString()} ETB</span>
              </div>
            )}
            <div className="flex justify-between text-on-surface-muted">
              <span>Tax</span>
              <span>{(order.tax || 0).toLocaleString()} ETB</span>
            </div>
            {order.tipAmount > 0 && (
              <div className="flex justify-between text-emerald-600">
                <span>Tip</span>
                <span>+{order.tipAmount.toLocaleString()} ETB</span>
              </div>
            )}
            <div className="flex justify-between text-lg font-black text-on-surface pt-2 border-t border-outline-variant/40 mt-2">
              <span>Total</span>
              <span>{(order.total || 0).toLocaleString()} ETB</span>
            </div>
          </div>

          {/* Payment Breakdown (split payments) */}
          {isSplit && (
            <>
              <hr className="border-outline-variant/40" />
              <div>
                <h3 className="text-sm font-bold text-on-surface mb-2">Payment Breakdown</h3>
                <div className="space-y-1.5">
                  {(order.paymentBreakdown ?? []).map((p, idx: number) => {
                    const Icon = PAYMENT_ICONS[p.method] || Wallet;
                    return (
                      <div key={idx} className="flex items-center justify-between text-sm">
                        <span className="flex items-center gap-1.5 text-on-surface-muted">
                          <Icon className="w-3.5 h-3.5 text-on-surface-faint" />
                          {p.method}
                        </span>
                        <span className="font-semibold text-on-surface">{p.amount.toLocaleString()} ETB</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </>
          )}

          {/* Void reason */}
          {order.voidReason && order.status === "CANCELLED" && (
            <>
              <hr className="border-outline-variant/40" />
              <div className="bg-rose-50 border border-rose-200/60 rounded-xl p-3">
                <p className="text-[11px] font-bold text-rose-700 uppercase tracking-wider mb-1">Void Reason</p>
                <p className="text-sm text-rose-800">{order.voidReason}</p>
              </div>
            </>
          )}

          {/* Status Timeline */}
          {timeline.length > 0 && (
            <>
              <hr className="border-outline-variant/40" />
              <div>
                <h3 className="text-sm font-bold text-on-surface mb-3">Status Timeline</h3>
                <OrderTimeline events={timeline} currentStatus={order.status} />
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-outline-variant/40 bg-surface-container flex gap-2">
          <button
            onClick={onClose}
            className="flex-1 py-2.5 bg-primary text-white rounded-xl text-sm font-bold hover:bg-primary transition-colors"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}

function MetaItem({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="space-y-1">
      <p className="text-[10px] font-semibold text-on-surface-faint uppercase tracking-wider">{label}</p>
      <div className="flex items-center gap-1.5 text-on-surface-muted text-sm">
        {icon}
        <span className="truncate">{value}</span>
      </div>
    </div>
  );
}

function StatusBadge({ status }: { status: string }) {
  const STYLES: Record<string, string> = {
    DRAFT: "bg-surface-container-high text-on-surface-muted",
    OPEN: "bg-amber-50 text-amber-700",
    SUBMITTED: "bg-blue-50 text-blue-700",
    IN_PROGRESS: "bg-yellow-50 text-yellow-700",
    SERVED: "bg-indigo-50 text-indigo-700",
    COMPLETED: "bg-emerald-50 text-emerald-700",
    CANCELLED: "bg-rose-50 text-rose-700",
  };
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold ${STYLES[status] || "bg-surface-container-high text-on-surface-muted"}`}>
      {status}
    </span>
  );
}
