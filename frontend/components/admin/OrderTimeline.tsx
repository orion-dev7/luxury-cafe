"use client";

import {
  FileEdit,
  Send,
  ChefHat,
  Utensils,
  CheckCircle2,
  XCircle,
  Clock,
  type LucideIcon,
} from "lucide-react";

interface TimelineEvent {
  status: string;
  timestamp: string;
  note?: string;
  label?: string;
}

interface OrderTimelineProps {
  events: TimelineEvent[];
  currentStatus: string;
}

const STATUS_CONFIG: Record<string, { icon: LucideIcon; color: string; bg: string; label: string }> = {
  DRAFT: { icon: FileEdit, color: "text-on-surface-muted", bg: "bg-surface-container-high", label: "Draft Created" },
  OPEN: { icon: Send, color: "text-amber-600", bg: "bg-amber-100", label: "Order Opened" },
  SUBMITTED: { icon: Send, color: "text-blue-600", bg: "bg-blue-100", label: "Sent to Kitchen" },
  IN_PROGRESS: { icon: ChefHat, color: "text-yellow-600", bg: "bg-yellow-100", label: "Cooking" },
  SERVED: { icon: Utensils, color: "text-indigo-600", bg: "bg-indigo-100", label: "Served" },
  COMPLETED: { icon: CheckCircle2, color: "text-emerald-600", bg: "bg-emerald-100", label: "Completed" },
  CANCELLED: { icon: XCircle, color: "text-rose-600", bg: "bg-rose-100", label: "Cancelled" },
};

export default function OrderTimeline({ events, currentStatus }: OrderTimelineProps) {
  // Deduplicate consecutive identical statuses (e.g. a revert to OPEN while
  // staying OPEN) and sort by timestamp
  const uniqueEvents = events
    .slice()
    .sort((a, b) => new Date(a.timestamp).getTime() - new Date(b.timestamp).getTime())
    .filter((evt, idx, arr) => {
      if (idx === 0) return true;
      return evt.status !== arr[idx - 1].status;
    });

  if (uniqueEvents.length === 0) {
    return (
      <div className="text-center py-4">
        <p className="text-xs text-on-surface-faint italic">No status history available</p>
      </div>
    );
  }

  // Always append the current status if it's not already the last visible entry
  const lastStatus = uniqueEvents[uniqueEvents.length - 1].status;
  const displayEvents =
    currentStatus && lastStatus !== currentStatus
      ? [...uniqueEvents, { status: currentStatus, timestamp: events[events.length - 1]?.timestamp || "", note: undefined }]
      : uniqueEvents;

  return (
    <div className="space-y-0">
      {displayEvents.map((evt, idx) => {
        const config = STATUS_CONFIG[evt.status] || STATUS_CONFIG["OPEN"];
        const Icon = config.icon;
        const isLast = idx === displayEvents.length - 1;

        return (
          <div key={`${evt.status}-${idx}`} className="flex gap-3">
            {/* Connector line + dot */}
            <div className="flex flex-col items-center">
              <div className={`w-7 h-7 rounded-full ${config.bg} flex items-center justify-center flex-shrink-0 ${isLast ? "ring-2 ring-offset-1 ring-outline-variant/50" : ""}`}>
                <Icon className={`w-3.5 h-3.5 ${config.color}`} />
              </div>
              {!isLast && <div className="w-px flex-1 bg-outline-variant/40 my-1" />}
            </div>

            {/* Content */}
            <div className={`pb-4 ${isLast ? "pt-0" : "pt-0.5"}`}>
              <p className={`text-xs font-semibold ${isLast ? "text-on-surface" : "text-on-surface-muted"}`}>
                {config.label}
                {isLast && (
                  <span className="ml-1.5 text-[10px] font-bold text-on-surface-faint uppercase">
                    (current)
                  </span>
                )}
              </p>
              {evt.note && <p className="text-[11px] text-on-surface-muted mt-0.5">{evt.note}</p>}
              {evt.timestamp && (
                <div className="flex items-center gap-1 mt-0.5">
                  <Clock className="w-3 h-3 text-on-surface-faint" />
                  <span className="text-[11px] text-on-surface-faint">
                    {new Date(evt.timestamp).toLocaleString()}
                  </span>
                </div>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}