"use client";

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Handshake, Loader2, ArrowDownLeft } from "lucide-react";
import { adminApi } from "@/lib/api/admin";

export function formatHandoverETB(value: number): string {
  return `ETB ${Number(value || 0).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

const RANGE_PRESETS = [
  { label: "Today", value: "today" },
  { label: "This Week", value: "week" },
  { label: "All Time", value: "all" },
];

interface HandoverEntry {
  _id?: string;
  id?: string;
  amount: number;
  createdAt: string;
  waiterId?: { id?: string; name?: string };
  cashierId?: { id?: string; name?: string };
}

function getRange(preset: string): { start?: string; end?: string } {
  if (preset === "all") return {};
  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (preset === "today") {
    return { start: todayStart.toISOString() };
  }
  const weekStart = new Date(todayStart);
  weekStart.setDate(weekStart.getDate() - todayStart.getDay());
  return { start: weekStart.toISOString() };
}

interface HandoverTimelineProps {
  /** Optional shift to scope the timeline to. */
  shiftId?: string;
  className?: string;
}

export default function HandoverTimeline({ shiftId, className = "" }: HandoverTimelineProps) {
  const [preset, setPreset] = useState("today");

  const { data: logs = [], isLoading } = useQuery({
    queryKey: ["adminHandoverLogs", shiftId, preset],
    queryFn: () => {
      const range = getRange(preset);
      return adminApi.getHandoverLogs({
        ...(shiftId ? { shiftId } : {}),
        ...(range.start ? { startDate: range.start } : {}),
        ...(range.end ? { endDate: range.end } : {}),
      });
    },
    refetchInterval: 30000,
  });

  const sorted = useMemo(
    () =>
      [...(logs as HandoverEntry[])].sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
      ),
    [logs],
  );

  const total = sorted.reduce((s, l) => s + (l.amount || 0), 0);

  return (
    <div className={`bg-surface-container-lowest rounded-2xl border border-outline-variant/20 p-6 ${className}`}>
      <div className="flex items-center justify-between gap-3 mb-4 flex-wrap">
        <div className="flex items-center gap-3">
          <span className="w-10 h-10 rounded-xl bg-primary-container/50 flex items-center justify-center text-primary">
            <Handshake className="w-5 h-5" />
          </span>
          <div>
            <h3 className="text-sm font-bold text-on-surface">Handover Logs</h3>
            <p className="text-xs text-on-surface-muted">
              {isLoading ? "Loading…" : `${sorted.length} handover${sorted.length === 1 ? "" : "s"}`}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1 bg-surface-container/50 p-1 rounded-xl">
          {RANGE_PRESETS.map((p) => (
            <button
              key={p.value}
              onClick={() => setPreset(p.value)}
              className={`px-3 py-1.5 rounded-lg text-[11px] font-semibold transition-all ${
                preset === p.value
                  ? "bg-surface-container-lowest text-on-surface shadow-sm"
                  : "text-on-surface-muted hover:text-on-surface"
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>

      {isLoading ? (
        <div className="flex justify-center p-10">
          <Loader2 className="w-6 h-6 animate-spin text-on-surface-faint" />
        </div>
      ) : sorted.length === 0 ? (
        <div className="bg-surface-container/40 border border-dashed border-outline-variant rounded-xl p-8 text-center text-sm text-on-surface-muted">
          No waiter handovers recorded yet for this range.
        </div>
      ) : (
        <div className="space-y-1">
          {sorted.map((log, idx) => (
            <div key={log._id || log.id || idx} className="relative flex gap-4 pl-5 pb-4">
              {idx < sorted.length - 1 && (
                <span className="absolute left-[7px] top-4 bottom-0 w-px bg-outline-variant/40" />
              )}
              <span className="absolute left-0 top-1.5 w-[15px] h-[15px] rounded-full bg-emerald-100 flex items-center justify-center">
                <span className="w-[7px] h-[7px] rounded-full bg-emerald-500" />
              </span>
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-3">
                  <p className="text-xs font-bold text-on-surface truncate">
                    {log.waiterId?.name || "Waiter"}
                  </p>
                  <span className="inline-flex items-center gap-1 text-xs font-black text-emerald-600 shrink-0">
                    <ArrowDownLeft className="w-3.5 h-3.5" />
                    {formatHandoverETB(log.amount)}
                  </span>
                </div>
                <p className="text-[11px] text-on-surface-muted">
                  {new Date(log.createdAt).toLocaleString([], {
                    month: "short",
                    day: "numeric",
                    hour: "2-digit",
                    minute: "2-digit",
                  })}
                  {log.cashierId?.name ? ` · received by ${log.cashierId.name}` : ""}
                </p>
              </div>
            </div>
          ))}
          <div className="flex items-center justify-between px-4 py-3 bg-surface-container/50 rounded-xl">
            <span className="text-xs font-bold text-on-surface-muted">Total received</span>
            <span className="text-sm font-black text-emerald-600">{formatHandoverETB(total)}</span>
          </div>
        </div>
      )}
    </div>
  );
}