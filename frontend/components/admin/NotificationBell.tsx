"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell, CheckCheck, ChevronRight, Loader2 } from "lucide-react";
import { adminApi } from "@/lib/api/admin";

interface NotificationItem {
  _id: string;
  type: string;
  title: string;
  message: string;
  isRead: boolean;
  createdAt: string;
  data?: Record<string, unknown>;
}

const TYPE_ICON_COLORS: Record<string, string> = {
  ORDER_NEW: "bg-sky-50 text-sky-600",
  ORDER_CONFIRMED: "bg-emerald-50 text-emerald-600",
  ORDER_COMPLETED: "bg-emerald-50 text-emerald-600",
  BILL_REQUESTED: "bg-amber-50 text-amber-600",
  SERVICE_REQUEST: "bg-amber-50 text-amber-600",
  VOID_REQUESTED: "bg-rose-50 text-rose-600",
  VOID_APPROVED: "bg-emerald-50 text-emerald-600",
  ORDER_ASSIGNED: "bg-indigo-50 text-indigo-600",
  LOW_STOCK: "bg-rose-50 text-rose-600",
  SHIFT_REMINDER: "bg-violet-50 text-violet-600",
};

const TYPE_BULLET: Record<string, string> = {
  ORDER_NEW: "●",
  ORDER_CONFIRMED: "●",
  ORDER_COMPLETED: "●",
  BILL_REQUESTED: "●",
  SERVICE_REQUEST: "●",
  VOID_REQUESTED: "●",
  VOID_APPROVED: "●",
  ORDER_ASSIGNED: "●",
  LOW_STOCK: "●",
  SHIFT_REMINDER: "●",
};

function relativeTime(input: string): string {
  const date = new Date(input);
  if (Number.isNaN(date.getTime())) return "";
  const diffSeconds = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000));
  if (diffSeconds < 60) return "just now";
  const diffMinutes = Math.floor(diffSeconds / 60);
  if (diffMinutes < 60) return `${diffMinutes}m ago`;
  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 7) return `${diffDays}d ago`;
  return date.toLocaleDateString(undefined, { month: "short", day: "numeric" });
}

export function NotificationBell({ branchId }: { branchId?: string }) {
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const popoverRef = useRef<HTMLDivElement | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ["adminNotifications", branchId, "preview"],
    queryFn: () => adminApi.getNotifications({ limit: 8 }),
    staleTime: 10_000,
  });

  const notifications: NotificationItem[] = data?.data ?? [];
  const unreadCount = data?.unreadCount ?? 0;

  useEffect(() => {
    if (!open) return;
    const handleClickOutside = (event: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [open]);

  const markRead = useCallback(
    async (id: string) => {
      try {
        await adminApi.markNotificationRead(id);
      } finally {
        queryClient.invalidateQueries({ queryKey: ["adminNotifications", branchId] });
        queryClient.invalidateQueries({ queryKey: ["adminNotifications", branchId, "preview"] });
      }
    },
    [branchId, queryClient],
  );

  const markAllRead = useCallback(async () => {
    try {
      await adminApi.markAllNotificationsRead();
    } finally {
      queryClient.invalidateQueries({ queryKey: ["adminNotifications", branchId] });
      queryClient.invalidateQueries({ queryKey: ["adminNotifications", branchId, "preview"] });
    }
  }, [branchId, queryClient]);

  return (
    <div className="relative" ref={popoverRef}>
      <button
        type="button"
        onClick={() => setOpen((current) => !current)}
        className="relative p-2 rounded-full text-on-surface-muted hover:text-on-surface hover:bg-surface-container transition-colors"
        aria-label={`Notifications${unreadCount ? ` (${unreadCount} unread)` : ""}`}
      >
        <Bell className="w-4.5 h-4.5" />

        {unreadCount > 0 && (
          <span className="absolute top-0 right-0 min-w-4 h-4 px-1 rounded-full bg-danger text-white text-[10px] font-bold flex items-center justify-center ring-2 ring-surface-container-lowest">
            {unreadCount > 99 ? "99+" : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 top-full mt-2 w-85 max-w-[calc(100vw-2rem)] bg-surface-container-lowest border border-outline-variant/50 rounded-2xl shadow-xl z-50 overflow-hidden">
          <div className="flex items-center justify-between px-4 py-3 border-b border-outline-variant/40">
            <div>
              <h3 className="text-sm font-bold text-on-surface">Notifications</h3>
              <p className="text-[11px] text-on-surface-faint font-medium">
                {unreadCount > 0 ? `${unreadCount} unread` : "All caught up"}
              </p>
            </div>

            {unreadCount > 0 && (
              <button
                type="button"
                onClick={markAllRead}
                className="flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold text-success hover:bg-success-container transition-colors"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                Mark all read
              </button>
            )}
          </div>

          <div className="max-h-80 overflow-y-auto divide-y divide-outline-variant/40">
            {isLoading && notifications.length === 0 && (
              <div className="flex items-center justify-center gap-2 py-8 text-xs text-on-surface-faint">
                <Loader2 className="w-4 h-4 animate-spin" />
                Loading…
              </div>
            )}

            {!isLoading && notifications.length === 0 && (
              <div className="py-8 text-center">
                <Bell className="w-6 h-6 text-on-surface-faint mx-auto" />
                <p className="text-xs text-on-surface-faint font-medium mt-2">No notifications yet</p>
              </div>
            )}

            {notifications.map((notification) => {
              const dotColor = TYPE_ICON_COLORS[notification.type] || "bg-surface-container-high text-on-surface-muted";

              return (
                <button
                  key={notification._id}
                  type="button"
                  onClick={() => {
                    if (!notification.isRead) markRead(notification._id);
                    setOpen(false);
                  }}
                  className={`w-full text-left px-4 py-3 hover:bg-surface-container transition-colors flex gap-3 ${
                    notification.isRead ? "opacity-70" : ""
                  }`}
                >
                  <span
                    className={`mt-0.5 w-6 h-6 shrink-0 rounded-full flex items-center justify-center text-[10px] ${dotColor}`}
                  >
                    {TYPE_BULLET[notification.type] || "●"}
                  </span>

                  <span className="min-w-0 flex-1">
                    <span className={`block text-xs font-semibold ${notification.isRead ? "text-on-surface-muted" : "text-on-surface"}`}>
                      {notification.title}
                    </span>
                    <span className="block text-[11px] text-on-surface-muted leading-snug mt-0.5 line-clamp-2">
                      {notification.message}
                    </span>
                    <span className="block text-[10px] text-on-surface-faint font-medium mt-1">
                      {relativeTime(notification.createdAt)}
                    </span>
                  </span>
                </button>
              );
            })}
          </div>

          <Link
            href="/admin/notifications"
            onClick={() => setOpen(false)}
            className="flex items-center justify-center gap-1 px-4 py-2.5 border-t border-outline-variant/40 text-xs font-semibold text-on-surface-muted hover:bg-surface-container transition-colors"
          >
            View all notifications
            <ChevronRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      )}
    </div>
  );
}