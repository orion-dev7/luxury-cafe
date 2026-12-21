"use client";

import { ReactNode, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useBranch } from "@/contexts/BranchContext";
import { adminApi } from "@/lib/api/admin";
import CashShiftModal from "@/components/admin/CashShiftModal";
import CashFlowView, { CashFlowData } from "@/components/admin/CashFlowView";
import HandoverTimeline from "@/components/admin/HandoverTimeline";
import WaiterDebtCard, { WaiterDebt, WaiterDebtOrder } from "@/components/admin/WaiterDebtCard";
import ZReport, { ZReportData } from "@/components/admin/ZReport";
import { LoadingSpinner } from "@/components/shared/LoadingSpinner";
import {
  HandCoins,
  Loader2,
  Plus,
  CheckCircle2,
  Printer,
  X,
  Clock,
  FileText,
  Users,
  AlertTriangle,
  CalendarDays,
  PiggyBank,
  Layers,
} from "lucide-react";

function Money({ value, className = "" }: { value: number; className?: string }) {
  return (
    <span className={className}>
      ETB{" "}
      {Number(value || 0).toLocaleString("en-US", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      })}
    </span>
  );
}

function fade(iso: string | undefined): string {
  if (!iso) return "—";
  return new Date(iso).toLocaleString([], {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

interface SettleFlowShape {
  hasOpenShift: boolean;
  shiftCount: number;
  grouped?: boolean;
  shift?: {
    id?: string;
    branchId?: string;
    branchName?: string;
    openedByName?: string;
    openedAt?: string;
  };
  flow?: CashFlowData | null;
  branches?: {
    id: string;
    name: string;
    shiftId: string;
    openedByName: string;
    openedAt: string;
    flow?: CashFlowData;
  }[];
}

interface ShiftRow {
  _id?: string;
  id?: string;
  status?: string;
  branchId?: { id?: string; name?: string };
  openedBy?: { id?: string; name?: string };
  closedBy?: { id?: string; name?: string };
  openedAt: string;
  closedAt?: string | null;
  startingFloat: number;
  expectedCash: number;
  actualCash: number | null;
  overageShortage: number | null;
}

interface ShiftDetailHandover {
  _id?: string;
  amount: number;
  createdAt: string;
  waiterId?: { name?: string };
  cashierId?: { name?: string };
}

interface ShiftDetailOrder {
  _id?: string;
  id?: string;
  orderNumber: string;
  total: number;
  tipAmount?: number;
  paymentMethod?: string;
  tableNumber?: number | null;
  waiterName?: string;
  createdAt: string;
}

interface ShiftDetailData {
  shift: {
    openedAt: string;
    closedAt?: string | null;
    startingFloat: number;
    expectedCash: number;
    actualCash: number | null;
    overageShortage?: number | null;
    notes?: string;
    openedBy?: { name?: string } | null;
    closedBy?: { name?: string } | null;
    branchId?: { name?: string } | null;
  };
  totalRevenue: number;
  totalTips: number;
  settlementsIn: number;
  cancelledCount: number;
  orders: ShiftDetailOrder[];
  handovers: ShiftDetailHandover[];
  payments: { method: string; count: number; amount: number }[];
}

function PrintModal({
  title,
  accent,
  onClose,
  children,
}: {
  title: string;
  accent: string;
  onClose: () => void;
  children: ReactNode;
}) {
  return (
    <div className="modal-backdrop fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 print:bg-surface-container-lowest print:p-0 overflow-y-auto">
      <div className="modal-card bg-surface-container-lowest w-full max-w-xl my-8 rounded-3xl shadow-2xl overflow-hidden border border-outline-variant/50 print:w-full print:max-w-none print:shadow-none print:border-none print:rounded-none print:my-0">
        <div className="flex items-center justify-between px-5 py-4 border-b border-outline-variant/40 print:hidden sticky top-0 bg-surface-container-lowest z-10">
          <span className={`inline-flex items-center gap-2 text-xs font-bold ${accent}`}>
            {title}
          </span>
          <button
            onClick={onClose}
            className="w-8 h-8 flex items-center justify-center rounded-lg hover:bg-surface-container-high text-on-surface-muted"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="px-5 py-6 print:p-0">{children}</div>
        <div className="flex gap-3 px-5 py-4 border-t border-outline-variant/40 print:hidden sticky bottom-0 bg-surface-container-lowest">
          <button
            onClick={onClose}
            className="flex-1 py-2.5 border border-outline-variant/50 text-on-surface-muted rounded-xl font-bold hover:bg-surface-container transition-colors"
          >
            Close
          </button>
          <button
            onClick={() => window.print()}
            className="flex-[2] py-2.5 bg-primary text-white rounded-xl font-bold flex items-center justify-center gap-2 hover:bg-primary transition-colors"
          >
            <Printer className="w-4 h-4" />
            Print
          </button>
        </div>
      </div>
    </div>
  );
}

export default function SettlementPage() {
  const queryClient = useQueryClient();
  const { selectedBranch } = useBranch();
  const branchId = selectedBranch?.id;
  const branchName = selectedBranch?.name;

  const [shiftModal, setShiftModal] = useState<"open" | "close" | null>(null);
  const [zReportModal, setZReportModal] = useState<{ shiftId?: string } | null>(null);
  const [detailShiftId, setDetailShiftId] = useState<string | null>(null);
  const [receiptDebt, setReceiptDebt] = useState<WaiterDebt | null>(null);

  const { data: userProfile } = useQuery({
    queryKey: ["adminUser"],
    queryFn: adminApi.getMe,
  });

  const { data: flowRes, isLoading: flowLoading } = useQuery<SettleFlowShape>({
    queryKey: ["settlementFlow", branchId],
    queryFn: () => adminApi.getSettlementFlow(),
    refetchInterval: 15000,
  });

  const { data: debtsList = [], isLoading: debtsLoading } = useQuery<WaiterDebt[]>({
    queryKey: ["waiterDebts", branchId],
    queryFn: adminApi.getWaiterDebts,
    refetchInterval: 15000,
  });

  const { data: histRes, isLoading: histLoading } = useQuery<{ data: ShiftRow[] }>({
    queryKey: ["shiftHistory", branchId],
    queryFn: () => adminApi.getShiftHistory({ branchId: branchId || "", limit: 15 }),
    refetchInterval: 60000,
  });

  const zShiftId = zReportModal?.shiftId ?? flowRes?.shift?.id;
  const { data: zReport, isFetching: zLoading } = useQuery({
    queryKey: ["zReport", zShiftId],
    queryFn: () => adminApi.getZReport(zShiftId),
    enabled: Boolean(zReportModal && zShiftId),
  });

  const { data: detailRes, isFetching: detailLoading } = useQuery({
    queryKey: ["shiftDetail", detailShiftId],
    queryFn: () => adminApi.getShiftDetail(detailShiftId as string),
    enabled: Boolean(detailShiftId),
  });

  const settleMutation = useMutation({
    mutationFn: async (waiterIds: string[]) => {
      for (const id of waiterIds) {
        await adminApi.settleWaiterCash(id);
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["waiterDebts"] });
      queryClient.invalidateQueries({ queryKey: ["settlementFlow"] });
      queryClient.invalidateQueries({ queryKey: ["adminHandoverLogs"] });
      queryClient.invalidateQueries({ queryKey: ["zReport"] });
    },
  });

  const invalidateShiftViews = () => {
    queryClient.invalidateQueries({ queryKey: ["adminActiveShift"] });
    queryClient.invalidateQueries({ queryKey: ["settlementFlow"] });
    queryClient.invalidateQueries({ queryKey: ["shiftHistory"] });
    queryClient.invalidateQueries({ queryKey: ["adminHandoverLogs"] });
  };

  const hasOpen = flowLoading ? false : Boolean(flowRes?.hasOpenShift);
  const flow = flowRes?.flow;
  const shift = flowRes?.shift;
  const shiftCount = flowRes?.shiftCount || 0;
  const branches = flowRes?.branches || [];

  const debts = debtsList;
  const totalDebt = debts.reduce((s, d) => s + (d.debt || 0), 0);
  const hasDebts = debts.length > 0;

  const shifts = histRes?.data || [];
  const shiftDetail = detailRes;

  const sectionHeader = (
    icon: ReactNode,
    title: string,
    subtitle?: string,
    right?: ReactNode,
  ) => (
    <div className="flex items-start sm:items-center justify-between gap-4 flex-col sm:flex-row">
      <div className="flex items-center gap-3">
        <span className="w-10 h-10 rounded-2xl bg-surface-container-high flex items-center justify-center text-on-surface-muted">
          {icon}
        </span>
        <div>
          <h2 className="text-base font-black text-on-surface tracking-tight">{title}</h2>
          {subtitle && <p className="text-xs text-on-surface-muted mt-0.5">{subtitle}</p>}
        </div>
      </div>
      {right}
    </div>
  );

  return (
    <div className="space-y-8">
      {/* ── Header ── */}
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-3 mb-1">
            <div className="w-10 h-10 bg-emerald-50 rounded-xl flex items-center justify-center">
              <HandCoins className="w-5 h-5 text-emerald-600" />
            </div>
            <h1 className="text-2xl font-black text-on-surface tracking-tight">Settlement</h1>
          </div>
          <p className="text-on-surface-muted text-sm pl-1">
            Cash desk, waiter debts &amp; shift accounting{branchName ? ` · ${branchName}` : ""}
          </p>
        </div>

        <div className="flex gap-2">
          {hasOpen ? (
            <>
              <button
                onClick={() => setZReportModal({})}
                className="px-4 py-2.5 bg-surface-container-lowest border border-outline-variant/50 text-on-surface-muted rounded-xl text-xs font-bold flex items-center gap-2 hover:border-outline transition-colors"
              >
                <FileText className="w-4 h-4" />
                Z-Report
              </button>
              <button
                onClick={() => setShiftModal("close")}
                className="px-4 py-2.5 bg-rose-600 text-white rounded-xl text-xs font-bold flex items-center gap-2 hover:bg-rose-700 transition-colors"
              >
                <CheckCircle2 className="w-4 h-4" />
                Close Register
              </button>
            </>
          ) : (
            <button
              onClick={() => setShiftModal("open")}
              className="px-4 py-2.5 bg-primary text-white rounded-xl text-xs font-bold flex items-center gap-2 hover:bg-primary transition-colors"
            >
              <Plus className="w-4 h-4" />
              Open Register
            </button>
          )}
        </div>
      </div>

      {/* ── Shift status banner ── */}
      {flowLoading ? (
        <div className="flex items-center gap-3 bg-surface-container border border-outline-variant/50 rounded-2xl px-5 py-4 text-on-surface-faint">
          <Loader2 className="w-4 h-4 animate-spin" />
          <p className="text-sm font-semibold">Checking register…</p>
        </div>
      ) : hasOpen ? (
        <div className="bg-gradient-to-r from-emerald-700 to-emerald-600 rounded-2xl px-5 py-4 text-white shadow-lg shadow-emerald-700/20 flex flex-col sm:flex-row sm:items-center gap-3 sm:justify-between">
          <div className="flex items-center gap-3">
            <span className="w-9 h-9 bg-surface-container-lowest/20 rounded-xl flex items-center justify-center">
              <PiggyBank className="w-5 h-5" />
            </span>
            <div>
              <p className="font-bold text-sm">
                Register open · {shift?.branchName || "this branch"}
                {shiftCount > 1 ? ` + ${shiftCount - 1} more` : ""}
              </p>
              <p className="text-emerald-100 text-xs">
                Opened {fade(shift?.openedAt)} by {shift?.openedByName || "cashier"} · reporting
                live
              </p>
            </div>
          </div>
          <span className="inline-flex items-center gap-1.5 text-emerald-50 text-xs font-bold self-start sm:self-auto">
            <span className="w-2 h-2 rounded-full bg-emerald-300 animate-pulse" />
            Open Register
          </span>
        </div>
      ) : (
        <div className="bg-surface-container-lowest border border-dashed border-outline rounded-2xl px-5 py-4 flex flex-col sm:flex-row sm:items-center gap-3 sm:justify-between">
          <div className="flex items-center gap-3">
            <span className="w-9 h-9 bg-surface-container-high rounded-xl flex items-center justify-center text-on-surface-muted">
              <PiggyBank className="w-5 h-5" />
            </span>
            <div>
              <p className="font-bold text-sm text-on-surface">No open register</p>
              <p className="text-xs text-on-surface-muted">
                Open a register to start tracking cash, settlements and debts.
              </p>
            </div>
          </div>
          <button
            onClick={() => setShiftModal("open")}
            className="px-4 py-2 bg-primary text-white rounded-xl text-xs font-bold flex items-center gap-2 self-start sm:self-auto hover:bg-primary transition-colors"
          >
            <Plus className="w-4 h-4" />
            Open Register
          </button>
        </div>
      )}

      {/* ── Open Registers (multi-branch) ── */}
      {hasOpen && shiftCount > 1 && (
        <div className="bg-surface-container-lowest border border-outline-variant/50 rounded-2xl overflow-hidden">
          <div className="px-5 py-4 border-b border-outline-variant/40 flex items-center justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-3">
              <span className="w-9 h-9 bg-violet-50 rounded-xl flex items-center justify-center text-violet-600">
                <Layers className="w-4 h-4" />
              </span>
              <div>
                <h3 className="font-bold text-sm text-on-surface">Branches with open registers</h3>
                <p className="text-xs text-on-surface-faint">All branches are visible in the ledger below</p>
              </div>
            </div>
          </div>
          <div className="p-5 grid grid-cols-1 md:grid-cols-2 gap-4">
            {branches.map((b) => (
              <div
                key={b.shiftId}
                className="flex items-center justify-between border border-outline-variant/50 bg-surface-container/50 rounded-xl px-4 py-3"
              >
                <div>
                  <p className="text-sm font-bold text-on-surface">{b.name}</p>
                  <p className="text-xs text-on-surface-muted">
                    {fade(b.openedAt)} · {b.openedByName}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-[11px] text-on-surface-faint font-semibold">Expected</p>
                  <p className="text-sm font-black text-on-surface">
                    <Money value={b.flow?.expectedCash ?? 0} />
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ── Cash Flow Ledger + Debts + Handovers ── */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
        <div className="xl:col-span-1">
          <CashFlowView
            flow={flow ?? null}
            cashierName={shift?.openedByName}
            branchName={shift?.branchName}
            openedAt={shift?.openedAt}
          />
        </div>

        <div className="xl:col-span-2 space-y-6">
          {/* Waiter debts */}
          <div>
            <div className="mb-4">
              {sectionHeader(
                <Users className="w-4 h-4" />,
                "Waiter Debts",
                `${debts.length} waiter${debts.length === 1 ? "" : "s"} awaiting cash settlement`,
                hasDebts ? (
                  <button
                    onClick={() => settleMutation.mutate(debts.map((d) => d.waiter.id))}
                    disabled={settleMutation.isPending}
                    className="px-4 py-2.5 bg-emerald-600 text-white rounded-xl text-xs font-bold flex items-center gap-2 hover:bg-emerald-700 disabled:opacity-50 transition-colors"
                  >
                    {settleMutation.isPending ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <CheckCircle2 className="w-4 h-4" />
                    )}
                    Settle All
                    <span className="text-emerald-100">· <Money value={totalDebt} /></span>
                  </button>
                ) : undefined,
              )}
            </div>

            {settleMutation.isError && (
              <div className="mb-4 flex items-center gap-2 text-xs font-semibold text-rose-700 bg-rose-50 border border-rose-200 rounded-xl px-4 py-3">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>
                  {settleMutation.error?.message || "Settlement failed. Only the shift cashier can settle cash."}
                </span>
              </div>
            )}

            {debtsLoading ? (
              <div className="flex justify-center py-12">
                <LoadingSpinner size="md" label="Loading debts…" />
              </div>
            ) : hasDebts ? (
              <div className="grid grid-cols-1 md:grid-cols-2 2xl:grid-cols-3 gap-4">
                {debts.map((d: WaiterDebt, idx) => (
                  <WaiterDebtCard
                    key={d.waiter.id || idx}
                    debt={d}
                    onSettle={(waiterId) => settleMutation.mutate([waiterId])}
                    onReceipt={setReceiptDebt}
                    settling={settleMutation.isPending}
                  />
                ))}
              </div>
            ) : (
              <div className="bg-surface-container-lowest border border-outline-variant/50 rounded-2xl p-10 text-center">
                <CheckCircle2 className="w-9 h-9 text-emerald-200 mx-auto mb-3" />
                <p className="text-sm font-bold text-on-surface">No pending waiter debts</p>
                <p className="text-xs text-on-surface-faint mt-1">
                  All waiter cash has been handed over to the register.
                </p>
              </div>
            )}
          </div>

          {/* Handover timeline */}
          <HandoverTimeline
            shiftId={hasOpen ? shift?.id : undefined}
            className="bg-surface-container-lowest border border-outline-variant/50"
          />
        </div>
      </div>

      {/* ── Shift History ── */}
      <div className="bg-surface-container-lowest border border-outline-variant/50 rounded-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-outline-variant/40 flex items-center justify-between flex-wrap gap-3">
          <div className="flex items-center gap-3">
            <span className="w-9 h-9 bg-surface-container-high rounded-xl flex items-center justify-center text-on-surface-muted">
              <Clock className="w-4 h-4" />
            </span>
            <div>
              <h3 className="font-bold text-sm text-on-surface">Shift History</h3>
              <p className="text-xs text-on-surface-faint mt-0.5">Z-reports, drawer accuracy and per-order detail</p>
            </div>
          </div>
        </div>

        {histLoading ? (
          <div className="flex justify-center py-12">
            <LoadingSpinner size="md" label="Loading shifts…" />
          </div>
        ) : shifts.length === 0 ? (
          <div className="p-14 text-center">
            <CalendarDays className="w-10 h-10 text-on-surface-faint mx-auto mb-3" />
            <p className="text-sm font-semibold text-on-surface-muted">No shifts yet</p>
            <p className="text-xs text-on-surface-faint mt-1">Opened and closed registers will appear here.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-surface-container border-b border-outline-variant/40">
                <tr>
                  {["Shift", "Opened", "Closed", "Float", "Expected", "Actual", "Result", ""].map(
                    (h) => (
                      <th
                        key={h}
                        className="p-4 text-xs font-bold text-on-surface-faint uppercase tracking-wider whitespace-nowrap"
                      >
                        {h}
                      </th>
                    ),
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant/40">
                {shifts.map((s: ShiftRow) => {
                  const diff = s.overageShortage;
                  const open = new Date(s.openedAt);
                  const close = s.closedAt ? new Date(s.closedAt) : null;
                  const durMs = close ? close.getTime() - open.getTime() : 0;
                  const dh = Math.floor(durMs / 3600000);
                  const dm = Math.floor((durMs % 3600000) / 60000);
                  return (
                    <tr key={s._id || s.id} className="hover:bg-surface-container/50 transition-colors">
                      <td className="p-4">
                        <span className="inline-flex items-center gap-1.5">
                          <span className={`w-2 h-2 rounded-full ${s.status === "OPEN" ? "bg-emerald-500" : "bg-outline-variant/50"}`} />
                          <span className="font-bold text-on-surface">
                            {s.status === "OPEN" ? "Open" : "Closed"}
                          </span>
                        </span>
                        <p className="text-[10px] text-on-surface-faint mt-0.5">{s.branchId?.name || ""}</p>
                      </td>
                      <td className="p-4">
                        <p className="font-semibold text-on-surface text-sm">
                          {open.toLocaleDateString([], { month: "short", day: "numeric" })}
                        </p>
                        <p className="text-[11px] text-on-surface-faint">
                          {open.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })} · {s.openedBy?.name || "—"}
                        </p>
                      </td>
                      <td className="p-4 text-sm text-on-surface-muted font-medium">
                        {close
                          ? `${close.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}${close.toDateString() !== open.toDateString() ? ` · ${close.toLocaleDateString([], { month: "short", day: "numeric" })}` : ""}`
                          : "—"}
                        {close && (
                          <span className="block text-[11px] text-on-surface-faint">{dh}h {dm}m</span>
                        )}
                      </td>
                      <td className="p-4 font-semibold text-on-surface-muted text-xs whitespace-nowrap">
                        <Money value={s.startingFloat} />
                      </td>
                      <td className="p-4 font-semibold text-on-surface-muted text-xs whitespace-nowrap">
                        <Money value={s.expectedCash} />
                      </td>
                      <td className="p-4 font-black text-on-surface text-xs whitespace-nowrap">
                        {s.actualCash != null ? <Money value={s.actualCash} /> : "—"}
                      </td>
                      <td className="p-4">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold whitespace-nowrap ${
                            s.status === "OPEN"
                              ? "bg-surface-container-high text-on-surface-muted"
                              : diff === 0
                                ? "bg-emerald-50 text-emerald-700"
                                : (diff || 0) > 0
                                  ? "bg-amber-50 text-amber-700"
                                  : "bg-rose-50 text-rose-700"
                          }`}
                        >
                          {s.status === "OPEN"
                            ? "In progress"
                            : diff === 0
                              ? "Exact"
                              : (diff || 0) > 0
                                ? `+${Number(diff).toFixed(2)} over`
                                : `${Number(Math.abs(diff || 0)).toFixed(2)} short`}
                        </span>
                      </td>
                      <td className="p-4">
                        <div className="flex gap-1.5 justify-end">
                          <button
                            onClick={() => setDetailShiftId(s._id || s.id || null)}
                            title="View shift detail"
                            className="w-8 h-8 flex items-center justify-center rounded-lg border border-outline-variant/50 text-on-surface-muted hover:bg-surface-container-high transition-colors"
                          >
                            <Clock className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => setZReportModal({ shiftId: s._id || s.id })}
                            title="Print Z-Report"
                            className="w-8 h-8 flex items-center justify-center rounded-lg border border-outline-variant/50 text-on-surface-muted hover:bg-surface-container-high transition-colors"
                          >
                            <FileText className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* ── Modals ── */}
      {shiftModal && (
        <CashShiftModal
          mode={shiftModal}
          shift={flow}
          onClose={() => {
            setShiftModal(null);
            invalidateShiftViews();
          }}
        />
      )}

      {zReportModal && (
        <PrintModal
          title="Z-Report Preview"
          accent="text-on-surface-muted"
          onClose={() => setZReportModal(null)}
        >
          {zLoading ? (
            <div className="flex justify-center py-10">
              <LoadingSpinner size="md" label="Loading Z-report…" />
            </div>
          ) : (
            <ZReport report={(zReport as ZReportData) || null} />
          )}
        </PrintModal>
      )}

      {detailShiftId && (
        <PrintModal
          title={`Shift Detail${shiftDetail?.shift?.branchId?.name ? ` · ${shiftDetail.shift.branchId.name}` : ""}`}
          accent="text-on-surface-muted"
          onClose={() => setDetailShiftId(null)}
        >
          {detailLoading || !shiftDetail ? (
            <div className="flex justify-center py-10">
              <LoadingSpinner size="md" label="Loading shift details…" />
            </div>
          ) : (
            <ShiftDetailContent data={shiftDetail} />
          )}
        </PrintModal>
      )}

      {receiptDebt && (
        <PrintModal
          title="Cash Handover Slip"
          accent="text-emerald-700"
          onClose={() => setReceiptDebt(null)}
        >
          <ReceiptContent debt={receiptDebt} cashierName={userProfile?.name} />
        </PrintModal>
      )}
    </div>
  );
}

function ShiftDetailContent({ data }: { data: ShiftDetailData }) {
  if (!data) return null;
  const shift = data.shift;
  const openedAt = new Date(shift.openedAt);
  const closedAt = shift.closedAt ? new Date(shift.closedAt) : null;
  const rows: [string, string][] = [
    ["Branch", shift.branchId?.name || "—"],
    ["Opened", fade(shift.openedAt)],
    ["Closed", closedAt ? fade(shift.closedAt ?? undefined) : "Open"],
    ["Cashier", shift.openedBy?.name || "—"],
    ["Closed By", shift.closedBy?.name || "—"],
    ["Float", `ETB ${Number(shift.startingFloat || 0).toFixed(2)}`],
    ["Notes", shift.notes ? String(shift.notes) : "—"],
  ];

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
        {[
          { label: "Revenue", value: `ETB ${Number(data.totalRevenue || 0).toFixed(2)}` },
          { label: "Orders", value: `${data.orders?.length || 0}` },
          { label: "Cancelled", value: `${data.cancelledCount || 0}` },
          { label: "Settlements", value: `ETB ${Number(data.settlementsIn || 0).toFixed(2)}` },
          { label: "Tips", value: `ETB ${Number(data.totalTips || 0).toFixed(2)}` },
          {
            label: "Started",
            value:
              openedAt.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) ||
              "—",
          },
        ].map((k) => (
          <div key={k.label} className="bg-surface-container rounded-xl p-3 border border-outline-variant/50">
            <p className="text-[10px] font-bold text-on-surface-faint uppercase tracking-wider">{k.label}</p>
            <p className="text-base font-black text-on-surface mt-1">{k.value}</p>
          </div>
        ))}
      </div>

      <div className="border border-outline-variant/50 rounded-xl overflow-hidden">
        <p className="px-4 py-2.5 bg-surface-container border-b border-outline-variant/50 text-xs font-black text-on-surface-muted uppercase tracking-wider">
          Shift Meta
        </p>
        <div className="divide-y divide-outline-variant/40 px-4">
          {rows.map(([label, value]) => (
            <div key={label} className="py-2 text-sm flex justify-between gap-4">
              <span className="text-on-surface-muted">{label}</span>
              <span className="font-bold text-on-surface text-right">{value}</span>
            </div>
          ))}
        </div>
      </div>

      {(data.payments?.length || 0) > 0 && (
        <div className="border border-outline-variant/50 rounded-xl overflow-hidden">
          <p className="px-4 py-2.5 bg-surface-container border-b border-outline-variant/50 text-xs font-black text-on-surface-muted uppercase tracking-wider">
            Payments
          </p>
          <div className="divide-y divide-outline-variant/40">
            {data.payments.map((p) => (
              <div key={p.method} className="px-4 py-2.5 text-sm flex items-center justify-between">
                <span className="font-semibold text-on-surface-muted">{p.method}</span>
                <span className="font-black text-on-surface">
                  {p.count} × ETB {Number(p.amount).toFixed(2)}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {(data.handovers?.length || 0) > 0 && (
        <div className="border border-outline-variant/50 rounded-xl overflow-hidden">
          <p className="px-4 py-2.5 bg-surface-container border-b border-outline-variant/50 text-xs font-black text-on-surface-muted uppercase tracking-wider">
            Handovers ({data.handovers.length})
          </p>
          <div className="divide-y divide-outline-variant/40 max-h-60 overflow-y-auto">
            {data.handovers.map((h, i) => (
              <div key={h._id || i} className="px-4 py-2.5 text-sm flex items-center justify-between">
                <span className="font-semibold text-on-surface-muted">
                  {h.waiterId?.name || "Waiter"}
                  <span className="text-on-surface-faint text-xs ml-2">{fade(h.createdAt)}</span>
                </span>
                <span className="font-black text-emerald-600">ETB {Number(h.amount || 0).toFixed(2)}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {(data.orders?.length || 0) > 0 && (
        <div className="border border-outline-variant/50 rounded-xl overflow-hidden">
          <p className="px-4 py-2.5 bg-surface-container border-b border-outline-variant/50 text-xs font-black text-on-surface-muted uppercase tracking-wider">
            Orders ({data.orders.length})
          </p>
          <div className="divide-y divide-outline-variant/40 max-h-72 overflow-y-auto">
            {data.orders.map((o) => (
              <div key={o.id || o._id} className="px-4 py-2.5 text-xs flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-bold text-on-surface truncate">
                    {o.orderNumber} · {o.waiterName || "POS"}
                  </p>
                  <p className="text-on-surface-faint">
                    {fade(o.createdAt)} · {o.paymentMethod || "—"}
                    {o.tableNumber ? ` · Table ${o.tableNumber}` : ""}
                  </p>
                </div>
                <span className="font-black text-on-surface whitespace-nowrap">
                  ETB {Number(o.total).toFixed(2)}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function ReceiptContent({ debt, cashierName }: { debt: WaiterDebt; cashierName?: string }) {
  const orders = debt.orders ?? [];
  return (
    <div className="bg-surface-container-lowest text-on-surface font-mono text-[13px] leading-5 max-w-sm mx-auto">
      <div className="text-center border-b border-dashed border-outline pb-2 mb-3">
        <p className="font-black text-base">CASH HANDOVER</p>
        <p className="text-xs">Handover Slip</p>
        <p className="text-xs mt-0.5">{fade(new Date().toISOString())}</p>
      </div>
      <div className="border-b border-dashed border-outline pb-2 mb-2">
        <div className="flex justify-between">
          <span className="text-on-surface-muted">Waiter</span>
          <span className="font-bold">{debt.waiter.name}</span>
        </div>
        <div className="flex justify-between">
          <span className="text-on-surface-muted">Received By</span>
          <span className="font-bold">{cashierName || "Cashier"}</span>
        </div>
        <div className="flex justify-between">
          <span className="text-on-surface-muted">Orders</span>
          <span className="font-bold">{debt.orderCount}</span>
        </div>
      </div>
      <div className="mb-2">
        {orders.map((o: WaiterDebtOrder) => (
          <div key={o.id} className="flex justify-between">
            <span>
              {o.orderNumber}
              <span className="text-on-surface-faint"> #{o.tableNumber || ""}</span>
            </span>
            <span>ETB {Number(o.total).toFixed(2)}</span>
          </div>
        ))}
      </div>
      <div className="border-t-2 border-primary pt-2 flex justify-between font-black text-base">
        <span>TOTAL</span>
        <span>ETB {Number(debt.debt).toFixed(2)}</span>
      </div>
      <div className="text-center text-[11px] text-on-surface-faint mt-4">
        __________________________<br />
        Signature
      </div>
    </div>
  );
}