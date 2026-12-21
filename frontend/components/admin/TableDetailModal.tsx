"use client";

import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { adminApi, type AdminServiceRequest } from "@/lib/api/admin";
import { Table, TableStatus, type WaiterOrderItem } from "@/types";
import {
  X,
  Clock,
  Check,
  Loader2,
  Armchair,
  CalendarClock,
  ReceiptText,
  ArrowRight,
  Sparkles,
} from "lucide-react";
import { Avatar } from "@/components/shared/Avatar";

interface TableDetailModalProps {
  table: Table;
  onClose: () => void;
  onOpenTable: () => void;
  onCancelReservation: () => void;
  onMarkAvailable: () => void;
  onManageOrder: () => void;
  userRole: string;
}

const STATUS_STYLES: Record<
  TableStatus,
  { badge: string; dot: string; label: string; tile: string; button: string }
> = {
  AVAILABLE: {
    badge: "bg-success-container text-on-success-container border-success/30",
    dot: "bg-success",
    label: "Available",
    tile: "text-success bg-success-container/70",
    button: "",
  },
  OCCUPIED: {
    badge: "bg-accent-container text-on-accent-container border-accent/30",
    dot: "bg-accent",
    label: "Occupied",
    tile: "text-accent bg-accent-container/70",
    button: "",
  },
  RESERVED: {
    badge: "bg-info-container text-on-info-container border-info/30",
    dot: "bg-info",
    label: "Reserved",
    tile: "text-info bg-info-container/70",
    button: "",
  },
  CLEANING: {
    badge: "bg-surface-container-high text-on-surface-muted border-outline-variant/40",
    dot: "bg-on-surface-faint",
    label: "Cleaning",
    tile: "text-on-surface-muted bg-surface-container-high",
    button: "",
  },
};

function formatElapsed(iso: string) {
  if (!iso) return "just now";
  const mins = Math.floor((Date.now() - new Date(iso).getTime()) / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  return `${hrs}h ${mins % 60}m ago`;
}

function requestTypeLabel(type: string): string {
  if (type === "CALL_WAITER") return "Call Waiter";
  if (type === "REQUEST_BILL") return "Request Bill";
  if (type === "ASSISTANCE") return "Assistance";
  return type;
}

export default function TableDetailModal({
  table,
  onClose,
  onOpenTable,
  onCancelReservation,
  onMarkAvailable,
  onManageOrder,
  userRole,
}: TableDetailModalProps) {
  const queryClient = useQueryClient();
  const style = STATUS_STYLES[table.status as TableStatus];
  const canAssignWaiter = userRole === "OWNER" || userRole === "MANAGER";

  const [statusMenuOpen, setStatusMenuOpen] = useState(false);
  const [guestName, setGuestName] = useState(table.reservedForName || "");

  const order = table.activeOrder;

  const { data: allRequests, isLoading: requestsLoading } = useQuery({
    queryKey: ["adminServiceRequests", table.branchId],
    queryFn: () => adminApi.getServiceRequests(table.branchId),
  });

  const tableRequests =
    allRequests?.filter(
      (r: AdminServiceRequest) => r.tableId?._id === table.id,
    ) || [];

  const { data: staffList } = useQuery({
    queryKey: ["adminStaff", table.branchId],
    queryFn: () => adminApi.getStaff(table.branchId),
    enabled: canAssignWaiter,
  });

  const waiters = staffList?.filter((s) => s.role === "WAITER") || [];

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ["adminTables", table.branchId] });
    queryClient.invalidateQueries({ queryKey: ["adminOrders", table.branchId] });
    queryClient.invalidateQueries({ queryKey: ["adminServiceRequests", table.branchId] });
  };

  const setStatusMutation = useMutation({
    mutationFn: ({ status, reservedForName }: { status: TableStatus; reservedForName?: string }) =>
      adminApi.updateTableStatus(table.id, status, reservedForName),
    onSuccess: () => {
      invalidate();
      setStatusMenuOpen(false);
    },
  });

  const assignWaiterMutation = useMutation({
    mutationFn: (waiterId: string | null) => adminApi.assignWaiter(table.id, waiterId),
    onSuccess: invalidate,
  });

  const acceptMutation = useMutation({
    mutationFn: adminApi.acceptServiceRequest,
    onSuccess: invalidate,
  });

  const resolveMutation = useMutation({
    mutationFn: adminApi.resolveServiceRequest,
    onSuccess: invalidate,
  });

  const requestBillMutation = useMutation({
    mutationFn: () => adminApi.requestBill(order!.id),
    onSuccess: invalidate,
  });

  const statusOptions: TableStatus[] = ["AVAILABLE", "OCCUPIED", "RESERVED", "CLEANING"];

  return (
    <div className="modal-backdrop fixed inset-0 bg-black/40 backdrop-blur-xs flex items-center justify-center p-4 z-50">
      <div className="modal-card bg-surface text-on-surface rounded-2xl border border-outline-variant shadow-xl w-full max-w-md p-6 space-y-5 max-h-[88vh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-outline-variant/60">
          <div className="flex items-center gap-3">
            <div className={`w-12 h-12 rounded-2xl flex flex-col items-center justify-center ${style.tile}`}>
              <span className="text-xl font-black leading-none">{table.tableNumber}</span>
            </div>
            <div>
              <h2 className="text-base font-bold">Table {table.tableNumber}</h2>
              <div className="flex items-center gap-2 mt-1">
                <span
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold border ${style.badge}`}
                >
                  <span className={`w-1.5 h-1.5 rounded-full ${style.dot}`} />
                  {style.label}
                </span>
                <span className="inline-flex items-center gap-1 text-[11px] text-on-surface-muted">
                  <Armchair className="w-3 h-3" /> {table.capacity} seats
                </span>
              </div>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1 text-outline hover:text-on-surface rounded-lg hover:bg-surface-container transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Change status + assign waiter */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <label className="text-[11px] font-semibold text-on-surface-muted uppercase tracking-wider">
              Status
            </label>
            <div className="relative">
              <button
                onClick={() => setStatusMenuOpen((v) => !v)}
                disabled={setStatusMutation.isPending}
                className="w-full flex items-center justify-between px-3 py-2.5 bg-surface-container-lowest border border-outline-variant rounded-xl text-xs font-bold transition-all hover:border-outline"
              >
                {setStatusMutation.isPending ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-on-surface-muted" />
                ) : (
                  <span className="inline-flex items-center gap-1.5">
                    <span className={`w-2 h-2 rounded-full ${STATUS_STYLES[table.status as TableStatus].dot}`} />
                    {STATUS_STYLES[table.status as TableStatus].label}
                  </span>
                )}
                <span className="text-on-surface-faint">▾</span>
              </button>
              {statusMenuOpen && (
                <div className="absolute z-10 mt-1 w-full bg-surface-container-lowest border border-outline-variant rounded-xl shadow-lg p-1 space-y-0.5">
                  {statusOptions.map((s) => (
                    <button
                      key={s}
                      onClick={() => setStatusMutation.mutate({ status: s, reservedForName: s === "RESERVED" ? guestName : undefined })}
                      className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs font-semibold hover:bg-surface-container transition-colors"
                    >
                      <span className={`w-2 h-2 rounded-full ${STATUS_STYLES[s].dot}`} />
                      {STATUS_STYLES[s].label}
                    </button>
                  ))}
                </div>
              )}
            </div>
            {table.status === "RESERVED" && (
              <input
                value={guestName}
                onChange={(e) => setGuestName(e.target.value)}
                onBlur={() => {
                  if (guestName !== (table.reservedForName || "")) {
                    setStatusMutation.mutate({ status: "RESERVED", reservedForName: guestName });
                  }
                }}
                placeholder="Guest name…"
                className="w-full px-3 py-2 bg-surface-container-lowest border border-outline-variant rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-primary"
              />
            )}
          </div>

          <div className="space-y-1.5">
            <label className="text-[11px] font-semibold text-on-surface-muted uppercase tracking-wider">
              Waiter
            </label>
            {assignWaiterMutation.isPending ? (
              <div className="w-full px-3 py-2.5 bg-surface-container-lowest border border-outline-variant rounded-xl flex items-center">
                <Loader2 className="w-3.5 h-3.5 animate-spin text-on-surface-muted" />
              </div>
            ) : canAssignWaiter ? (
              <select
                value={table.assignedWaiterId || ""}
                onChange={(e) => assignWaiterMutation.mutate(e.target.value || null)}
                className="w-full px-3 py-2.5 bg-surface-container-lowest border border-outline-variant rounded-xl text-xs font-semibold focus:outline-none focus:ring-2 focus:ring-primary"
              >
                <option value="">Unassigned</option>
                {waiters.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name}
                  </option>
                ))}
              </select>
            ) : (
              <div className="w-full px-3 py-2.5 bg-surface-container-lowest border border-outline-variant rounded-xl text-xs font-semibold flex items-center gap-2">
                {table.assignedWaiter ? (
                  <>
                    <Avatar name={table.assignedWaiter} size="sm" className="w-5 h-5 text-[9px]" />
                    {table.assignedWaiter}
                  </>
                ) : (
                  <span className="text-on-surface-muted">Unassigned</span>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Reservation info */}
        {table.status === "RESERVED" && table.reservedAt && (
          <div className="flex items-center gap-2 text-xs text-info px-3 py-2 rounded-xl bg-info-container/60 border border-info/20">
            <CalendarClock className="w-4 h-4 shrink-0" />
            <span className="font-semibold">
              Reserved {formatElapsed(table.reservedAt)} ago
              {table.reservedForName ? ` for ${table.reservedForName}` : ""}
            </span>
          </div>
        )}

        {/* Current order */}
        <div className="space-y-2">
          <p className="text-[11px] font-semibold text-on-surface-muted uppercase tracking-wider">
            Current Order
          </p>

          {order ? (
            <div className="px-3 py-3 rounded-xl bg-surface-container-low/70 border border-outline-variant/40 space-y-2.5">
              {/* Line items */}
              {order.items && order.items.length > 0 ? (
                <div className="space-y-1.5 max-h-40 overflow-y-auto">
                  {order.items.map((item: WaiterOrderItem, idx: number) => (
                    <div key={item.id || idx} className="flex items-start justify-between gap-2 text-xs">
                      <div className="min-w-0">
                        <span className="font-bold text-on-surface">
                          {item.quantity}× {item.name}
                        </span>
                        {(item.notes || (item.quickNotes && item.quickNotes.length > 0)) && (
                          <p className="text-[10px] text-accent truncate">
                            {item.notes || item.quickNotes?.join(", ") || ""}
                          </p>
                        )}
                      </div>
                      <span className="font-semibold text-on-surface shrink-0">
                        {((item.price || 0) * (item.quantity || 1)).toLocaleString()} ETB
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-on-surface-muted">
                  {order.itemCount} item{order.itemCount === 1 ? "" : "s"} on this order.
                </p>
              )}

              {/* Totals */}
              {(order.subtotal !== undefined || order.total) && (
                <div className="border-t border-outline-variant/40 pt-2 space-y-1 text-[11px]">
                  {order.subtotal !== undefined && (
                    <div className="flex justify-between text-on-surface-muted">
                      <span>Subtotal</span>
                      <span>{order.subtotal.toLocaleString()} ETB</span>
                    </div>
                  )}
                  {order.taxAmount !== undefined && order.taxAmount > 0 && (
                    <div className="flex justify-between text-on-surface-muted">
                      <span>Tax</span>
                      <span>{order.taxAmount.toLocaleString()} ETB</span>
                    </div>
                  )}
                  <div className="flex justify-between font-bold text-on-surface pt-0.5">
                    <span>Total</span>
                    <span className="text-primary">
                      {(order.total || 0).toLocaleString()} ETB
                    </span>
                  </div>
                </div>
              )}

              <div className="flex items-center justify-between text-[11px] text-on-surface-faint">
                <span className="inline-flex items-center gap-1">
                  <Clock className="w-3 h-3" />
                  Opened {formatElapsed(order.openedAt)}
                </span>
                {order.status && (
                  <span className="font-bold text-on-surface-muted uppercase">
                    {order.status.replace("_", " ")}
                  </span>
                )}
              </div>

              <div className="flex flex-wrap gap-2 pt-0.5">
                <button
                  onClick={onManageOrder}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 px-3 py-2.5 bg-primary text-on-primary rounded-xl text-[11px] font-bold hover:opacity-90 active:scale-95 transition-all"
                >
                  <ReceiptText className="w-3.5 h-3.5" />
                  View Full Order
                </button>
                {!order.billRequested && (
                  <button
                    onClick={() => requestBillMutation.mutate()}
                    disabled={requestBillMutation.isPending}
                    className="inline-flex flex-1 items-center justify-center gap-1.5 px-3 py-2.5 bg-accent-container text-on-accent-container border border-accent/30 rounded-xl text-[11px] font-bold hover:opacity-90 disabled:opacity-50 active:scale-95 transition-all"
                  >
                    {requestBillMutation.isPending ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <>
                        <Sparkles className="w-3.5 h-3.5" />
                        Request Bill
                      </>
                    )}
                  </button>
                )}
              </div>
              {order.billRequested && (
                <div className="flex items-center gap-1.5 text-[11px] font-semibold text-accent px-2.5 py-1.5 rounded-lg bg-accent-container/60 border border-accent/20">
                  <Check className="w-3.5 h-3.5" />
                  Bill already requested for this order.
                </div>
              )}
            </div>
          ) : (
            <div className="px-3 py-3 rounded-xl bg-surface-container-low/60 border border-outline-variant/30 space-y-2">
              <p className="text-xs text-on-surface-muted">No active order</p>
              <div className="flex flex-wrap gap-2">
                <button
                  onClick={onManageOrder}
                  className="inline-flex flex-1 items-center justify-center gap-1.5 px-3 py-2.5 bg-primary text-on-primary rounded-xl text-[11px] font-bold hover:opacity-90 active:scale-95 transition-all"
                >
                  <ReceiptText className="w-3.5 h-3.5" />
                  Create Order
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Service requests */}
        <div className="space-y-2">
          <p className="text-[11px] font-semibold text-on-surface-muted uppercase tracking-wider">
            Service Requests
          </p>

          {requestsLoading ? (
            <div className="flex items-center justify-center py-4">
              <Loader2 className="w-4 h-4 text-on-surface-muted animate-spin" />
            </div>
          ) : !tableRequests || tableRequests.length === 0 ? (
            <p className="text-[11px] text-on-surface-muted px-3 py-2">
              No requests for this table.
            </p>
          ) : (
            <div className="space-y-2">
              {tableRequests.map((req: AdminServiceRequest) => (
                <div
                  key={req.id}
                  className={`px-3 py-2.5 rounded-xl border space-y-1.5 ${
                    req.status === "RESOLVED"
                      ? "bg-surface-container-low/50 border-outline-variant/30"
                      : "bg-danger-container/60 border-danger/30"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-on-surface">
                      {requestTypeLabel(req.type)}
                    </span>
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                        req.status === "PENDING"
                          ? "bg-danger-container text-on-danger-container"
                          : req.status === "ACCEPTED"
                            ? "bg-accent-container text-on-accent-container"
                            : "bg-success-container text-on-success-container"
                      }`}
                    >
                      {req.status}
                    </span>
                  </div>
                  <p className="text-[11px] text-on-surface-muted flex justify-between gap-2">
                    <span>{formatElapsed(req.createdAt)}</span>
                    {req.status === "ACCEPTED" && req.acceptedBy && (
                      <span>by {req.acceptedBy.name}</span>
                    )}
                  </p>

                  {req.status !== "RESOLVED" && (
                    <div className="flex gap-2 pt-0.5">
                      {req.status === "PENDING" && (
                        <button
                          onClick={() => acceptMutation.mutate(req.id)}
                          disabled={acceptMutation.isPending}
                          className="flex-1 px-2.5 py-1.5 bg-surface-container-lowest border border-outline-variant text-on-surface rounded-lg text-[11px] font-bold hover:bg-surface-container disabled:opacity-50 active:scale-95 transition-all"
                        >
                          Accept
                        </button>
                      )}
                      <button
                        onClick={() => resolveMutation.mutate(req.id)}
                        disabled={resolveMutation.isPending}
                        className="flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-1.5 bg-primary text-on-primary rounded-lg text-[11px] font-bold hover:opacity-90 disabled:opacity-50 active:scale-95 transition-all"
                      >
                        {resolveMutation.isPending ? (
                          <Loader2 className="w-3 h-3 animate-spin" />
                        ) : (
                          <>
                            <Check className="w-3 h-3" />
                            Resolve
                          </>
                        )}
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Footer actions */}
        <div className="flex flex-wrap gap-2 pt-3 border-t border-outline-variant/60">
          {table.status === "AVAILABLE" && (
            <>
              <button
                onClick={onOpenTable}
                className="flex-1 px-4 py-2.5 bg-primary text-on-primary rounded-xl text-xs font-bold hover:opacity-90 active:scale-95 transition-all"
              >
                Seat Guests
              </button>
              <button
                onClick={() => setStatusMutation.mutate({ status: "RESERVED", reservedForName: guestName })}
                className="flex-1 px-4 py-2.5 bg-info text-on-info rounded-xl text-xs font-bold hover:opacity-90 active:scale-95 transition-all"
              >
                Reserve
              </button>
            </>
          )}

          {table.status === "RESERVED" && (
            <>
              <button
                onClick={onOpenTable}
                className="flex-1 px-4 py-2.5 bg-primary text-on-primary rounded-xl text-xs font-bold hover:opacity-90 active:scale-95 transition-all"
              >
                Seat Guests
              </button>
              <button
                onClick={onCancelReservation}
                className="flex-1 px-4 py-2.5 bg-surface-container-lowest border border-outline/40 text-danger rounded-xl text-xs font-bold hover:bg-danger-container/50 active:scale-95 transition-all"
              >
                Cancel Reservation
              </button>
            </>
          )}

          {table.status === "CLEANING" && (
            <button
              onClick={onMarkAvailable}
              className="flex-1 px-4 py-2.5 bg-primary text-on-primary rounded-xl text-xs font-bold hover:opacity-90 active:scale-95 transition-all"
            >
              Mark Available
            </button>
          )}

          {table.status === "OCCUPIED" && !order && (
            <button
              onClick={onManageOrder}
              className="flex-1 px-4 py-2.5 bg-surface-container-lowest border border-outline/40 text-on-surface rounded-xl text-xs font-bold hover:bg-surface-container active:scale-95 transition-all"
            >
              Add Order
            </button>
          )}
        </div>
      </div>
    </div>
  );
}