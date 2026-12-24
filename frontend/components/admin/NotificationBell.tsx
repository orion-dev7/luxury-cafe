"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell, CheckCheck, ChevronRight, Loader2 } from "lucide-react";
import { adminApi } from "@/lib/api/admin";
import type { NotificationItem } from "@/types";
import { useLanguage } from "@/contexts/LanguageContext";
import { getIntlLocale } from "@/lib/i18n";

const TYPE_ICON_COLORS: Record<string, string> = {
  ORDER_PAID: "bg-emerald-50 text-emerald-600",
  PAYMENT_NEEDS_REVIEW: "bg-amber-50 text-amber-600",
  PAYMENT_FAILED: "bg-rose-50 text-rose-600",
  ORDER_PREPARING: "bg-sky-50 text-sky-600",
  ORDER_READY: "bg-sky-50 text-sky-600",
  ORDER_OUT_FOR_DELIVERY: "bg-indigo-50 text-indigo-600",
  ORDER_DELIVERED: "bg-emerald-50 text-emerald-600",
  ORDER_CANCELLED: "bg-rose-50 text-rose-600",
  SYSTEM: "bg-slate-50 text-slate-600",
};

function relativeTime(
  input: string,
  t: (en: string, am?: string, om?: string) => string,
): string {
  const date = new Date(input);
  if (Number.isNaN(date.getTime())) return "";
  const diffSeconds = Math.max(
    0,
    Math.floor((Date.now() - date.getTime()) / 1000),
  );
  if (diffSeconds < 60) return t("just now", "አሁን ብቻ", "Ammauma");
  const diffMinutes = Math.floor(diffSeconds / 60);
  if (diffMinutes < 60)
    return `${diffMinutes}${t("m ago", " ደቂቃ በፊት", " daqiiqaa dura")}`;
  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24)
    return `${diffHours}${t("h ago", " ሰዓት በፊት", " sa'aatii dura")}`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 7)
    return `${diffDays}${t("d ago", " ቀን በፊት", " guyyaa dura")}`;
  return date.toLocaleDateString(getIntlLocale(), {
    month: "short",
    day: "numeric",
  });
}

export function NotificationBell({ branchId }: { branchId?: string }) {
  const { t } = useLanguage();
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
      if (
        popoverRef.current &&
        !popoverRef.current.contains(event.target as Node)
      ) {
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
      } catch {
        // best-effort; list refresh below still runs
      } finally {
        queryClient.invalidateQueries({ queryKey: ["adminNotifications"] });
      }
    },
    [queryClient],
  );

  const markAllRead = useCallback(async () => {
    try {
      await adminApi.markAllNotificationsRead();
    } catch {
      // best-effort
    } finally {
      queryClient.invalidateQueries({ queryKey: ["adminNotifications"] });
    }
  }, [queryClient]);

  return (
    <div className="relative" ref={popoverRef}>
      <button
        type="button"
        onClick={() => setOpen((current) => !current)}
        className="relative p-2 rounded-full text-on-surface-muted hover:text-on-surface hover:bg-surface-container transition-colors"
        aria-label={
          unreadCount
            ? `${t("Notifications", "ማሳወቂያዎች", "Beeksisawwan")} (${unreadCount} ${t("unread", "ያልተነበበ", "hin dubbatamne")})`
            : t("Notifications", "ማሳወቂያዎች", "Beeksisawwan")
        }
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
              <h3 className="text-sm font-bold text-on-surface">
                {t("Notifications", "ማሳወቂያዎች", "Beeksisawwan")}
              </h3>
              <p className="text-[11px] text-on-surface-faint font-medium">
                {unreadCount > 0
                  ? `${unreadCount} ${t("unread", "ያልተነበበ", "hin dubbatamne")}`
                  : t("All caught up", "ሁሉንም ተከታትለዋል", "Hundi isin bira ga'eera")}
              </p>
            </div>

            {unreadCount > 0 && (
              <button
                type="button"
                onClick={markAllRead}
                className="flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold text-success hover:bg-success-container transition-colors"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                {t("Mark all read", "ሁሉንም እንደተነበበ ምልክት አድርግ", "Hunda akka dubbatameetti mallattoo godhi")}
              </button>
            )}
          </div>

          <div className="max-h-80 overflow-y-auto divide-y divide-outline-variant/40">
            {isLoading && notifications.length === 0 && (
              <div className="flex items-center justify-center gap-2 py-8 text-xs text-on-surface-faint">
                <Loader2 className="w-4 h-4 animate-spin" />
                {t("Loading…", "በመጫን ላይ…", "Fe'aa jira…")}
              </div>
            )}

            {!isLoading && notifications.length === 0 && (
              <div className="py-8 text-center">
                <Bell className="w-6 h-6 text-on-surface-faint mx-auto" />
                <p className="text-xs text-on-surface-faint font-medium mt-2">
                  {t("No notifications yet", "እስካሁን ማሳወቂያ የለም", "Ammaaf beeksisni hin jiru")}
                </p>
              </div>
            )}

            {notifications.map((notification) => {
              const dotColor =
                TYPE_ICON_COLORS[notification.type] ||
                "bg-surface-container-high text-on-surface-muted";

              return (
                <button
                  key={notification.id}
                  type="button"
                  onClick={() => {
                    if (!notification.isRead) markRead(notification.id);
                    setOpen(false);
                  }}
                  className={`w-full text-left px-4 py-3 hover:bg-surface-container transition-colors flex gap-3 ${
                    notification.isRead ? "opacity-70" : ""
                  }`}
                >
                  <span
                    className={`mt-0.5 w-6 h-6 shrink-0 rounded-full flex items-center justify-center text-[10px] ${dotColor}`}
                  >
                    ●
                  </span>

                  <span className="min-w-0 flex-1">
                    <span
                      className={`block text-xs font-semibold ${
                        notification.isRead
                          ? "text-on-surface-muted"
                          : "text-on-surface"
                      }`}
                    >
                      {notification.title}
                    </span>
                    <span className="block text-[11px] text-on-surface-muted leading-snug mt-0.5 line-clamp-2">
                      {notification.message}
                    </span>
                    <span className="block text-[10px] text-on-surface-faint font-medium mt-1">
                      {relativeTime(notification.createdAt, t)}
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
            {t("View all notifications", "ሁሉንም ማሳወቂያዎች ተመልከት", "Beeksisawwan Hunda Ilaali")}
            <ChevronRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      )}
    </div>
  );
}
