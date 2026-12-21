"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useBranch } from "@/contexts/BranchContext";
import { adminApi } from "@/lib/api/admin";
import {
  TrendingUp,
  Users,
  Clock,
  Wallet,
  Banknote,
  Hourglass,
  Star,
} from "lucide-react";
import { LoadingSpinner } from "@/components/shared/LoadingSpinner";
import ErrorState from "@/components/shared/ErrorState";

/**
 * My Performance — Waiter-facing dashboard.
 *
 * Shows personal stats for the currently signed-in waiter:
 *  - Tables served (today / this week)
 *  - Average time per table
 *  - Total sales attributed to this waiter
 *  - Tips received (count + sum)
 *  - Earnings per hour (estimate)
 *
 * Data is fetched from the real backend API (analytics/waiter-performance).
 */

type Range = "TODAY" | "WEEK" | "MONTH";

interface WaiterPerformance {
  waiterId: string;
  waiterName: string;
  range: Range;
  tablesServed: number;
  guestsServed: number;
  avgTimePerTableMinutes: number;
  hoursWorked: number;
  totalSales: number;
  tipCount: number;
  tipTotal: number;
  topItems: { name: string; count: number }[];
}

// Backend query provides this data

export default function WaiterPerformancePage() {
  const { selectedBranch } = useBranch();
  const branchId = selectedBranch?.id;

  const { data: userProfile } = useQuery({
    queryKey: ["adminUser"],
    queryFn: adminApi.getMe,
  });

  const isManagerOrOwner = userProfile?.role === "OWNER" || userProfile?.role === "MANAGER";

  // If Manager/Owner, fetch waiters to populate a dropdown
  const { data: waiters = [], isLoading: isLoadingWaiters } = useQuery({
    queryKey: ["waiters", branchId || "all"],
    queryFn: async () => {
      const all = await adminApi.getStaff(branchId);
      return (all || [])
        .filter((s) => s.role === "WAITER")
        .map((s) => ({ id: s.id || (s as { _id?: string })._id || "", name: s.name }));
    },
    enabled: !!isManagerOrOwner,
  });

  const [selectedWaiterId, setSelectedWaiterId] = useState<string>("");

  const effectiveWaiterId = isManagerOrOwner
    ? (selectedWaiterId || (waiters.length > 0 ? waiters[0].id : ""))
    : userProfile?.id;

  const effectiveWaiterName = isManagerOrOwner
    ? waiters.find(w => w.id === effectiveWaiterId)?.name || "Selected Waiter"
    : userProfile?.name || "Waiter";

  const [range, setRange] = useState<Range>("TODAY");

  const { data: apiResponse, isLoading, isError } = useQuery({
    queryKey: ["waiterPerformance", branchId, effectiveWaiterId, range],
    queryFn: () => adminApi.getWaiterPerformance({
      branchId: branchId || "",
      waiterId: effectiveWaiterId || "",
      range,
    }),
    enabled: !!effectiveWaiterId && effectiveWaiterId !== "demo-waiter",
  });

  const data: WaiterPerformance | undefined = apiResponse;

  const earningsPerHour =
    data && data.hoursWorked > 0 ? (data.totalSales + data.tipTotal) / data.hoursWorked : 0;

  const rangeLabel =
    range === "TODAY" ? "Today" : range === "WEEK" ? "This Week" : "This Month";

  if (!userProfile || (isManagerOrOwner && isLoadingWaiters)) {
    return (
      <div className="flex items-center justify-center py-16">
        <LoadingSpinner size="md" label="Loading..." />
      </div>
    );
  }

  if (isManagerOrOwner && waiters.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center py-16 space-y-4">
        <Users className="w-12 h-12 text-on-surface-faint" />
        <p className="text-on-surface-muted font-medium text-sm">No waiters found in this branch.</p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <TrendingUp className="w-5 h-5 text-on-surface-muted" />
            <h1 className="text-2xl font-bold text-on-surface tracking-tight">
              {isManagerOrOwner ? "Waiter Performance" : "My Performance"}
            </h1>
          </div>
          <p className="text-xs text-on-surface-muted mt-1">
            {isManagerOrOwner ? `Performance stats for ${effectiveWaiterName}` : `Personal stats for ${effectiveWaiterName}`} · {rangeLabel}
          </p>
        </div>

        <div className="flex items-center gap-3">
          {isManagerOrOwner && waiters.length > 0 && (
            <select
              value={effectiveWaiterId}
              onChange={(e) => setSelectedWaiterId(e.target.value)}
              className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-outline-variant/50 bg-surface-container-lowest text-on-surface-muted focus:outline-none focus:ring-2 focus:ring-primary/10"
            >
              {waiters.map(w => (
                <option key={w.id} value={w.id}>{w.name}</option>
              ))}
            </select>
          )}
          <RangeToggle value={range} onChange={setRange} />
        </div>
      </div>

      {isError ? (
        <ErrorState
          title="Failed to load performance data"
          description="Please try again in a moment."
          className="py-10"
        />
      ) : isLoading || !data ? (
        <div className="flex items-center justify-center py-16">
          <LoadingSpinner size="md" label="Loading performance…" />
        </div>
      ) : (
        <>
          {/* KPI grid */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <KpiCard
              icon={Users}
              label="Tables Served"
              value={data.tablesServed.toString()}
              accent="success"
            />
            <KpiCard
              icon={Clock}
              label="Avg Time / Table"
              value={`${data.avgTimePerTableMinutes}m`}
              accent="info"
            />
            <KpiCard
              icon={Wallet}
              label="Total Sales"
              value={`ETB ${data.totalSales.toFixed(2)}`}
              accent="warning"
            />
            <KpiCard
              icon={Banknote}
              label="Tips"
              value={`ETB ${data.tipTotal.toFixed(2)}`}
              sub={`${data.tipCount} tips`}
              accent="danger"
            />
          </div>

          {/* Secondary KPIs */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <KpiCard
              icon={Hourglass}
              label="Hours Worked"
              value={`${data.hoursWorked}h`}
              accent="slate"
            />
            <KpiCard
              icon={Star}
              label="Earnings / Hour"
              value={`ETB ${earningsPerHour.toFixed(2)}`}
              sub="Sales + tips"
              accent="accent"
            />
            <KpiCard
              icon={Users}
              label="Guests Served"
              value={data.guestsServed.toString()}
              accent="primary"
            />
          </div>

          {/* Top upsold items */}
          <div className="bg-surface-container-lowest border border-outline-variant/50 rounded-2xl p-5 shadow-xs">
            <h2 className="text-sm font-bold text-on-surface mb-1">
              Top items you sold
            </h2>
            <p className="text-[11px] text-on-surface-muted mb-4">
              Pitch these to boost your numbers.
            </p>
            <ul className="divide-y divide-outline-variant/40">
              {data.topItems.map((item, idx) => (
                <li
                  key={item.name}
                  className="flex items-center justify-between py-2.5"
                >
                  <div className="flex items-center gap-3">
                    <span className="w-6 h-6 rounded-full bg-surface-container-high text-on-surface-muted text-[11px] font-bold flex items-center justify-center">
                      {idx + 1}
                    </span>
                    <span className="text-xs font-semibold text-on-surface">
                      {item.name}
                    </span>
                  </div>
                  <span className="text-xs font-bold text-on-surface-muted">
                    {item.count}
                  </span>
                </li>
              ))}
            </ul>
          </div>

        </>
      )}
    </div>
  );
}

function RangeToggle({
  value,
  onChange,
}: {
  value: Range;
  onChange: (r: Range) => void;
}) {
  const options: { label: string; value: Range }[] = [
    { label: "Today", value: "TODAY" },
    { label: "Week", value: "WEEK" },
    { label: "Month", value: "MONTH" },
  ];

  return (
    <div className="inline-flex p-1 bg-surface-container-high rounded-xl border border-outline-variant/50 self-start">
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            onClick={() => onChange(opt.value)}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors ${
              active
                ? "bg-surface-container-lowest text-on-surface shadow-xs"
                : "text-on-surface-muted hover:text-on-surface-muted"
            }`}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}

interface KpiCardProps {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: string;
  sub?: string;
  accent:
    | "success"
    | "info"
    | "warning"
    | "danger"
    | "slate"
    | "accent"
    | "primary";
}

const ACCENT: Record<KpiCardProps["accent"], { ring: string; icon: string }> = {
  success: { ring: "ring-success/25", icon: "text-success" },
  info: { ring: "ring-info/25", icon: "text-info" },
  warning: { ring: "ring-warning/25", icon: "text-warning" },
  danger: { ring: "ring-danger/25", icon: "text-danger" },
  slate: { ring: "ring-outline-variant/50", icon: "text-on-surface-muted" },
  accent: { ring: "ring-accent/25", icon: "text-accent" },
  primary: { ring: "ring-primary/25", icon: "text-primary" },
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
