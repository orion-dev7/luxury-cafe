"use client";

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useBranch } from "@/contexts/BranchContext";
import { adminApi } from "@/lib/api/admin";
import { LoadingSpinner } from "@/components/shared/LoadingSpinner";
import ErrorState from "@/components/shared/ErrorState";
import {
  LineChart,
  Receipt,
  Banknote,
  Smartphone,
  XCircle,
  Clock,
  CheckCircle2,
  ChefHat,
  AlertTriangle,
  Search,
  Wallet,
  Ban,
} from "lucide-react";

/**
 * My Sales — Waiter-facing order & sales history.
 *
 * Three filter groups:
 *   - Time: Today / Yesterday / This Week / This Month
 *   - Order Status: Active (in-kitchen) / Open Tab (unpaid) /
 *                   Paid & Completed / Voided
 *   - Payment Method: All / Cash / Mobile Transfer
 *
 * Each row: table, time, items summary, total, tip, payment method,
 * status badge, void reason when applicable.
 *
 * Data is fetched from the real backend API (analytics/waiter-orders).
 */

type TimeFilter = "TODAY" | "YESTERDAY" | "WEEK" | "MONTH";

type StatusFilter = "ACTIVE" | "OPEN_TAB" | "PAID" | "VOIDED";

type PaymentFilter = "ALL" | "CASH" | "MOBILE";

interface OrderRow {
  id: string;
  tableNumber: number;
  createdAt: Date;
  status: StatusFilter;
  paymentMethod: "CASH" | "MOBILE" | null;
  itemSummary: string;
  total: number;
  tip: number;
  voidReason?: string;
}

const TIME_OPTIONS: { label: string; value: TimeFilter }[] = [
  { label: "Today", value: "TODAY" },
  { label: "Yesterday", value: "YESTERDAY" },
  { label: "This Week", value: "WEEK" },
  { label: "This Month", value: "MONTH" },
];

const STATUS_OPTIONS: { label: string; value: StatusFilter; icon: typeof ChefHat }[] = [
  { label: "Active", value: "ACTIVE", icon: ChefHat },
  { label: "Open Tab", value: "OPEN_TAB", icon: Clock },
  { label: "Paid & Completed", value: "PAID", icon: CheckCircle2 },
  { label: "Voided", value: "VOIDED", icon: Ban },
];

const PAYMENT_OPTIONS: { label: string; value: PaymentFilter; icon: typeof Banknote }[] = [
  { label: "All", value: "ALL", icon: Wallet },
  { label: "Cash", value: "CASH", icon: Banknote },
  { label: "Mobile", value: "MOBILE", icon: Smartphone },
];

// Backend query provides this data

export default function WaiterOrderHistoryPage() {
  const { selectedBranch } = useBranch();
  const branchId = selectedBranch?.id;

  const { data: userProfile } = useQuery({
    queryKey: ["adminUser"],
    queryFn: adminApi.getMe,
  });

  const waiterId = userProfile?.id ?? "demo-waiter";
  const waiterName = userProfile?.name ?? "Waiter";

  const [timeFilter, setTimeFilter] = useState<TimeFilter>("TODAY");
  const [statusFilter, setStatusFilter] = useState<StatusFilter | "ALL">("ALL");
  const [paymentFilter, setPaymentFilter] = useState<PaymentFilter>("ALL");
  const [search, setSearch] = useState("");

  const { data: apiResponse, isLoading, isError } = useQuery({
    queryKey: ["waiterOrders", branchId, waiterId, timeFilter],
    queryFn: () => adminApi.getWaiterOrders({
      branchId: branchId || "",
      waiterId: waiterId || "",
      range: timeFilter,
    }),
    enabled: !!waiterId && waiterId !== "demo-waiter",
  });

  const ordersData = useMemo(() => {
    if (!apiResponse || !Array.isArray(apiResponse)) return [];
    return apiResponse.map((o) => ({
      ...o,
      createdAt: new Date(o.createdAt)
    }));
  }, [apiResponse]);

  const filtered: OrderRow[] = useMemo(() => {
    return ordersData.filter((o) => {
      if (statusFilter !== "ALL" && o.status !== statusFilter) return false;
      if (paymentFilter !== "ALL") {
        // Open/active/voided orders have no payment yet.
        if (o.paymentMethod !== paymentFilter) return false;
      }
      if (search.trim()) {
        const q = search.trim().toLowerCase();
        if (
          !o.itemSummary.toLowerCase().includes(q) &&
          !`table ${o.tableNumber}`.includes(q) &&
          !o.id.toLowerCase().includes(q)
        ) {
          return false;
        }
      }
      return true;
    });
  }, [ordersData, statusFilter, paymentFilter, search]);

  const kpis = useMemo(() => {
    const paid = filtered.filter((o) => o.status === "PAID");
    const sales = paid.reduce((sum, o) => sum + o.total, 0);
    const tips = paid.reduce((sum, o) => sum + o.tip, 0);
    return {
      orderCount: filtered.length,
      paidCount: paid.length,
      sales,
      tips,
      voidCount: filtered.filter((o) => o.status === "VOIDED").length,
    };
  }, [filtered]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <LineChart className="w-5 h-5 text-on-surface-muted" />
            <h1 className="text-2xl font-bold text-on-surface tracking-tight">
              My Sales
            </h1>
          </div>
          <p className="text-xs text-on-surface-muted mt-1">
            Order history for {waiterName}
          </p>
        </div>

        {/* Search */}
        <div className="relative w-full sm:w-72">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-faint pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search items, table #, id…"
            className="w-full pl-9 pr-3 py-2 bg-surface-container-lowest border border-outline-variant/50 rounded-xl text-xs font-medium text-on-surface-muted focus:outline-none focus:ring-2 focus:ring-primary/20"
          />
        </div>
      </div>

      {/* Time filter */}
      <FilterRow
        label="Time"
        options={TIME_OPTIONS}
        value={timeFilter}
        onChange={(v) => setTimeFilter(v as TimeFilter)}
      />

      {/* Status filter */}
      <FilterRow
        label="Status"
        options={STATUS_OPTIONS}
        value={statusFilter}
        onChange={(v) => setStatusFilter(v as StatusFilter | "ALL")}
        extraOption={{ label: "All", value: "ALL" }}
      />

      {/* Payment filter */}
      <FilterRow
        label="Payment"
        options={PAYMENT_OPTIONS}
        value={paymentFilter}
        onChange={(v) => setPaymentFilter(v as PaymentFilter)}
      />

      {isError ? (
        <ErrorState
          title="Failed to load order history"
          className="py-10"
        />
      ) : isLoading ? (
        <div className="flex items-center justify-center py-16">
          <LoadingSpinner size="md" label="Loading order history…" />
        </div>
      ) : (
        <>
          {/* KPIs */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <KpiCard
              icon={Receipt}
              label="Orders"
              value={kpis.orderCount.toString()}
              accent="slate"
              sub={`${kpis.paidCount} paid`}
            />
            <KpiCard
              icon={Wallet}
              label="Sales"
              value={`ETB ${kpis.sales.toFixed(2)}`}
              accent="emerald"
            />
            <KpiCard
              icon={Banknote}
              label="Tips"
              value={`ETB ${kpis.tips.toFixed(2)}`}
              accent="amber"
            />
            <KpiCard
              icon={XCircle}
              label="Voided"
              value={kpis.voidCount.toString()}
              accent="rose"
            />
          </div>

          {/* Orders table */}
          <div className="bg-surface-container-lowest border border-outline-variant/50 rounded-2xl shadow-xs overflow-hidden">
            <div className="px-5 py-3 border-b border-outline-variant/40 flex items-center justify-between">
              <h2 className="text-sm font-bold text-on-surface">Orders</h2>
              <span className="text-[11px] text-on-surface-muted">
                {filtered.length} result{filtered.length === 1 ? "" : "s"}
              </span>
            </div>

            {filtered.length === 0 ? (
              <div className="px-5 py-12 text-center text-xs text-on-surface-faint">
                No orders match these filters.
              </div>
            ) : (
              <div className="divide-y divide-outline-variant/40">
                {filtered.map((o) => (
                  <OrderRowItem key={o.id} order={o} />
                ))}
              </div>
            )}
          </div>

        </>
      )}
    </div>
  );
}

function FilterRow({
  label,
  options,
  value,
  onChange,
  extraOption,
}: {
  label: string;
  options: { label: string; value: string; icon?: React.ComponentType<{ className?: string }> }[];
  value: string;
  onChange: (v: string) => void;
  extraOption?: { label: string; value: string };
}) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center gap-2">
      <span className="text-[11px] font-bold uppercase tracking-wider text-on-surface-faint w-20">
        {label}
      </span>
      <div className="inline-flex p-1 bg-surface-container-high rounded-xl border border-outline-variant/50 flex-wrap">
        {extraOption && (
          <Pill
            label={extraOption.label}
            active={value === extraOption.value}
            onClick={() => onChange(extraOption.value)}
          />
        )}
        {options.map((opt) => {
          const Icon = opt.icon;
          return (
            <Pill
              key={opt.value}
              label={opt.label}
              active={value === opt.value}
              onClick={() => onChange(opt.value)}
              icon={Icon}
            />
          );
        })}
      </div>
    </div>
  );
}

function Pill({
  label,
  active,
  onClick,
  icon: Icon,
}: {
  label: string;
  active: boolean;
  onClick: () => void;
  icon?: React.ComponentType<{ className?: string }>;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors inline-flex items-center gap-1.5 ${
        active
          ? "bg-surface-container-lowest text-on-surface shadow-xs"
          : "text-on-surface-muted hover:text-on-surface-muted"
      }`}
    >
      {Icon && <Icon className="w-3.5 h-3.5" />}
      {label}
    </button>
  );
}

function OrderRowItem({ order }: { order: OrderRow }) {
  const time = order.createdAt.toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });

  return (
    <div className="px-5 py-3 flex items-start gap-4 hover:bg-surface-container/50 transition-colors">
      {/* Table badge */}
      <div className="w-10 h-10 rounded-xl bg-surface-container-high border border-outline-variant/50 flex items-center justify-center text-[11px] font-bold text-on-surface-muted shrink-0">
        T{order.tableNumber}
      </div>

      {/* Middle: items + meta */}
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 flex-wrap">
          <StatusBadge status={order.status} />
          <PaymentBadge method={order.paymentMethod} />
          <span className="text-[11px] text-on-surface-faint">{time}</span>
        </div>
        <p className="text-xs font-semibold text-on-surface mt-1 truncate">
          {order.itemSummary}
        </p>
        {order.voidReason && (
          <p className="text-[11px] text-rose-600 mt-1 flex items-center gap-1">
            <AlertTriangle className="w-3 h-3" />
            {order.voidReason}
          </p>
        )}
      </div>

      {/* Right: amounts */}
      <div className="text-right shrink-0">
        <p className="text-sm font-bold text-on-surface">
          ETB {order.total.toFixed(2)}
        </p>
        {order.tip > 0 && (
          <p className="text-[11px] text-emerald-600 font-semibold">
            +ETB {order.tip.toFixed(2)} tip
          </p>
        )}
      </div>
    </div>
  );
}

function StatusBadge({ status }: { status: StatusFilter }) {
  const map: Record<StatusFilter, { label: string; cls: string; icon: typeof ChefHat }> = {
    ACTIVE: {
      label: "Active",
      cls: "bg-warning-container text-on-warning-container border-warning/30",
      icon: ChefHat,
    },
    OPEN_TAB: {
      label: "Open Tab",
      cls: "bg-info-container text-on-info-container border-info/30",
      icon: Clock,
    },
    PAID: {
      label: "Paid",
      cls: "bg-success-container text-on-success-container border-success/30",
      icon: CheckCircle2,
    },
    VOIDED: {
      label: "Voided",
      cls: "bg-danger-container text-on-danger-container border-danger/30",
      icon: Ban,
    },
  };
  const s = map[status];
  const Icon = s.icon;
  return (
    <span
      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[11px] font-semibold ${s.cls}`}
    >
      <Icon className="w-3 h-3" />
      {s.label}
    </span>
  );
}

function PaymentBadge({ method }: { method: "CASH" | "MOBILE" | null }) {
  if (!method) {
    return (
      <span className="inline-flex items-center px-2 py-0.5 rounded-md border border-outline-variant/50 bg-surface-container text-on-surface-muted text-[11px] font-semibold">
        Unpaid
      </span>
    );
  }
  if (method === "CASH") {
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-success/30 bg-success-container text-on-success-container text-[11px] font-semibold">
        <Banknote className="w-3 h-3" />
        Cash
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border border-info/30 bg-info-container text-on-info-container text-[11px] font-semibold">
      <Smartphone className="w-3 h-3" />
      Mobile
    </span>
  );
}

interface KpiCardProps {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: string;
  sub?: string;
  accent: "emerald" | "amber" | "rose" | "slate";
}

const ACCENT: Record<KpiCardProps["accent"], { ring: string; icon: string }> = {
  emerald: { ring: "ring-emerald-100", icon: "text-emerald-600" },
  amber: { ring: "ring-amber-100", icon: "text-amber-600" },
  rose: { ring: "ring-rose-100", icon: "text-rose-600" },
  slate: { ring: "ring-outline-variant/50", icon: "text-on-surface-muted" },
};

function KpiCard({ icon: Icon, label, value, sub, accent }: KpiCardProps) {
  const a = ACCENT[accent];
  return (
    <div className="bg-surface-container-lowest border border-outline-variant/50 rounded-2xl p-4 shadow-xs">
      <div className="flex items-center gap-2">
        <div
          className={`w-8 h-8 rounded-lg bg-surface-container ring-1 ${a.ring} flex items-center justify-center`}
        >
          <Icon className={`w-4 h-4 ${a.icon}`} />
        </div>
        <p className="text-[11px] font-semibold uppercase tracking-wider text-on-surface-faint">
          {label}
        </p>
      </div>
      <p className="mt-3 text-2xl font-bold text-on-surface tracking-tight">
        {value}
      </p>
      {sub && <p className="text-[11px] text-on-surface-muted mt-0.5">{sub}</p>}
    </div>
  );
}