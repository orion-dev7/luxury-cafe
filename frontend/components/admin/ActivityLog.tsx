"use client";

import { useQuery } from "@tanstack/react-query";
import { Activity, ChevronLeft, ChevronRight } from "lucide-react";
import { useState } from "react";
import { adminApi } from "@/lib/api/admin";

const ACTION_STYLES: Record<string, string> = {
  CREATE: "bg-emerald-50 text-emerald-700",
  UPDATE: "bg-sky-50 text-sky-700",
  DELETE: "bg-rose-50 text-rose-600",
  STATUS_CHANGE: "bg-amber-50 text-amber-700",
  LOGIN: "bg-surface-container-high text-on-surface-muted",
  LOGOUT: "bg-surface-container-high text-on-surface-muted",
};

function formatTime(value: string) {
  return new Intl.DateTimeFormat("en", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

interface ActivityLogProps {
  staffId: string;
}

export function ActivityLog({ staffId }: ActivityLogProps) {
  const [page, setPage] = useState(1);

  const { data, isLoading } = useQuery({
    queryKey: ["staffActivity", staffId, page],
    queryFn: () => adminApi.getStaffActivity(staffId, page, 20),
  });

  if (isLoading) {
    return (
      <div className="space-y-2 animate-pulse">
        {Array.from({ length: 5 }).map((_, i) => (
          <div key={i} className="h-16 bg-surface-container-high rounded-xl" />
        ))}
      </div>
    );
  }

  const logs = data?.logs || [];
  const pages = data?.pagination.pages ?? 1;

  return (
    <div>
      <div className="flex items-center justify-between mb-3">
        <p className="text-[10px] uppercase tracking-wider font-bold text-on-surface-faint">
          Recent Activity
        </p>
        <span className="text-[10px] text-on-surface-faint font-medium">
          {data?.pagination.total ?? 0} total
        </span>
      </div>

      {logs.length === 0 ? (
        <div className="flex flex-col items-center py-10 text-center">
          <Activity className="w-8 h-8 text-on-surface-faint mb-2" />
          <p className="text-sm text-on-surface-muted font-semibold">
            No activity recorded yet.
          </p>
        </div>
      ) : (
        <>
          <div className="flex flex-col gap-2">
            {logs.map((log) => (
              <div
                key={log.id || (log as { _id?: string })._id}
                className="flex items-start gap-3 bg-surface-container-lowest border border-outline-variant/40 rounded-xl p-3"
              >
                <span
                  className={`shrink-0 inline-flex px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider mt-0.5 ${
                    ACTION_STYLES[log.action] || "bg-surface-container-high text-on-surface-muted"
                  }`}
                >
                  {log.action}
                </span>

                <div className="min-w-0 flex-1">
                  <p className="text-xs font-semibold text-on-surface leading-relaxed">
                    {log.description}
                  </p>
                  <div className="flex items-center gap-2 mt-1">
                    <span className="text-[10px] text-on-surface-faint font-medium">
                      {log.entityType}
                    </span>
                    <span className="w-1 h-1 rounded-full bg-outline-variant/40" />
                    <span className="text-[10px] text-on-surface-faint">
                      {formatTime(log.createdAt)}
                    </span>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {pages > 1 && (
            <div className="flex items-center justify-between mt-4">
              <button
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page <= 1}
                className="flex items-center gap-1 px-2 py-1.5 rounded-lg text-[10px] font-bold text-on-surface-muted hover:bg-surface-container-high disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              >
                <ChevronLeft className="w-3 h-3" />
                Prev
              </button>
              <span className="text-[10px] text-on-surface-faint font-medium">
                Page {page} of {pages}
              </span>
              <button
                onClick={() => setPage((p) => Math.min(pages, p + 1))}
                disabled={page >= pages}
                className="flex items-center gap-1 px-2 py-1.5 rounded-lg text-[10px] font-bold text-on-surface-muted hover:bg-surface-container-high disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
              >
                Next
                <ChevronRight className="w-3 h-3" />
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}