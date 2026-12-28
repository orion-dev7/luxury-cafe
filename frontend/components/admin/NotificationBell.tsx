"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell, CheckCheck, ChevronRight, Loader2 } from "lucide-react";
import { adminApi } from "@/lib/api/admin";
import type { NotificationItem } from "@/types";
import { useLanguage } from "@/contexts/LanguageContext";
import { getIntlLocale } from "@/lib/i18n";
import {
  countUnreadAlerts,
  getAdminAlertsSnapshot,
  getServerAdminAlertsSnapshot,
  markAdminAlertsSeen,
  subscribeAdminAlerts,
} from "@/lib/adminAlerts";

const TYPE_ICON_COLORS: Record<string, string> = {
  ORDER_PAID: "bg-success-container text-success",
  PAYMENT_NEEDS_REVIEW: "bg-warning-container text-warning",
  PAYMENT_FAILED: "bg-danger-container text-danger",
  ORDER_PREPARING: "bg-info-container text-info",
  ORDER_READY: "bg-info-container text-info",
  ORDER_OUT_FOR_DELIVERY: "bg-info-container text-info",
  ORDER_DELIVERED: "bg-success-container text-success",
  ORDER_CANCEL_REQUESTED: "bg-warning-container text-warning",
  ORDER_CANCELLED: "bg-danger-container text-danger",
  SYSTEM: "bg-surface-container-high text-on-surface-muted",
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

function notificationHref(notification: NotificationItem): string {
  const orderId = notification.data?.orderId;
  if (typeof orderId === "string" && orderId) {
    if (
      notification.type === "PAYMENT_NEEDS_REVIEW" ||
      notification.type === "PAYMENT_FAILED"
    ) {
      return `/admin/payments?order=${orderId}`;
    }
    return `/admin/orders?order=${orderId}`;
  }
  return "/admin/notifications";
}

export function NotificationBell({ branchId }: { branchId?: string }) {
  const { t } = useLanguage();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const popoverRef = useRef<HTMLDivElement | null>(null);

  const alertsState = useSyncExternalStore(
    subscribeAdminAlerts,
    getAdminAlertsSnapshot,
    getServerAdminAlertsSnapshot,
  );
  const alerts = alertsState.alerts;
  const unreadAlerts = countUnreadAlerts(alerts, alertsState.lastSeenAt);

  const { data, isLoading } = useQuery({
    queryKey: ["adminNotifications", branchId, "preview"],
    queryFn: () => adminApi.getNotifications({ limit: 8 }),
    staleTime: 10_000,
  });

  const notifications: NotificationItem[] = data?.data ?? [];
  const serverUnread = data?.unreadCount ?? 0;
  const unreadCount = Math.max(unreadAlerts, serverUnread);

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

  const toggleOpen = () => {
    if (!open) markAdminAlertsSeen();
    setOpen((current) => !current);
  };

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
    markAdminAlertsSeen();
    try {
      await adminApi.markAllNotificationsRead();
    } catch {
      // best-effort
    } finally {
      queryClient.invalidateQueries({ queryKey: ["adminNotifications"] });
    }
  }, [queryClient]);

  const openAlert = (href?: string) => {
    markAdminAlertsSeen();
    setOpen(false);
    router.push(href || "/admin/notifications");
  };

  const openNotification = (notification: NotificationItem) => {
    if (!notification.isRead) void markRead(notification.id);
    setOpen(false);
    router.push(notificationHref(notification));
  };

  const hasAnything = alerts.length > 0 || notifications.length > 0;

  return (
    <div className="relative" ref={popoverRef}>
      <button
        type="button"
        onClick={toggleOpen}
        className="relative flex h-11 w-11 items-center justify-center rounded-full text-on-surface-muted transition-colors hover:bg-surface-container hover:text-on-surface"
        aria-label={
          unreadCount
            ? `${t("Notifications", "ማሳወቂያዎች", "Beeksisawwan")} (${unreadCount} ${t("unread", "ያልተነበበ", "hin dubbatamne")})`
            : t("Notifications", "ማሳወቂያዎች", "Beeksisawwan")
        }
        aria-expanded={open}
      >
        <Bell className="w-4.5 h-4.5" />

        {unreadCount > 0 && (
          <span className="absolute top-0 right-0 min-w-4 h-4 px-1 rounded-full bg-danger text-on-danger text-[10px] font-bold flex items-center justify-center ring-2 ring-surface-container-lowest tabular-nums">
            {unreadCount > 99 ? "99+" : unreadCount}
          </span>
        )}
      </button>

      {open && (
        <div className="fixed left-3 right-3 top-[4.25rem] z-50 w-auto overflow-hidden rounded-2xl border border-outline-variant/50 bg-surface-container-lowest shadow-xl sm:absolute sm:left-auto sm:right-0 sm:top-full sm:mt-2 sm:w-85 sm:max-w-[calc(100vw-2rem)]">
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
                className="flex h-11 items-center gap-1 rounded-lg px-3 text-[11px] font-semibold text-success transition-colors hover:bg-success-container"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                {t("Mark all read", "ሁሉንም እንደተነበበ ምልክት አድርግ", "Hunda akka dubbatameetti mallattoo godhi")}
              </button>
            )}
          </div>

          <div className="max-h-80 overflow-y-auto divide-y divide-outline-variant/40">
            {isLoading && alerts.length === 0 && notifications.length === 0 && (
              <div className="flex items-center justify-center gap-2 py-8 text-xs text-on-surface-faint">
                <Loader2 className="w-4 h-4 animate-spin" />
                {t("Loading…", "በመጫን ላይ…", "Fe'aa jira…")}
              </div>
            )}

            {!isLoading && !hasAnything && (
              <div className="py-8 text-center">
                <Bell className="w-6 h-6 text-on-surface-faint mx-auto" />
                <p className="text-xs text-on-surface-faint font-medium mt-2">
                  {t("No notifications yet", "እስካሁን ማሳወቂያ የለም", "Ammaaf beeksisni hin jiru")}
                </p>
              </div>
            )}

            {alerts.length > 0 && (
              <div>
                <p className="px-4 pt-3 pb-1 text-[11px] font-bold uppercase tracking-widest text-on-surface-faint">
                  {t("Live alerts", "ቀጥታ ማንቂያዎች", "Akeekkachiisa kallattii")}
                </p>
                {alerts.map((alert) => {
                  const dotColor =
                    TYPE_ICON_COLORS[alert.type] ||
                    "bg-surface-container-high text-on-surface-muted";
                  return (
                    <button
                      key={alert.id}
                      type="button"
                      onClick={() => openAlert(alert.href)}
                      className="w-full text-left px-4 py-3 hover:bg-surface-container transition-colors flex gap-3"
                    >
                      <span
                        className={`mt-0.5 w-6 h-6 shrink-0 rounded-full flex items-center justify-center text-[10px] ${dotColor}`}
                      >
                        ●
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-xs font-semibold text-on-surface">
                          {alert.title}
                          {alert.orderNumber ? ` · #${alert.orderNumber}` : ""}
                        </span>
                        <span className="block text-[11px] text-on-surface-muted leading-snug mt-0.5 line-clamp-2">
                          {alert.message}
                        </span>
                        <span className="block text-[10px] text-on-surface-faint font-medium mt-1">
                          {relativeTime(alert.createdAt, t)}
                        </span>
                      </span>
                      {alert.href && (
                        <ChevronRight className="w-3.5 h-3.5 text-on-surface-faint shrink-0 mt-1" />
                      )}
                    </button>
                  );
                })}
              </div>
            )}

            {notifications.length > 0 && (
              <div>
                {alerts.length > 0 && (
                  <p className="px-4 pt-3 pb-1 text-[11px] font-bold uppercase tracking-widest text-on-surface-faint">
                    {t("Recent notifications", "የቅርብ ጊዜ ማሳወቂያዎች", "Beeksisawwan dhiyeenya kanaa")}
                  </p>
                )}
                {notifications.map((notification) => {
                  const dotColor =
                    TYPE_ICON_COLORS[notification.type] ||
                    "bg-surface-container-high text-on-surface-muted";

                  return (
                    <button
                      key={notification.id}
                      type="button"
                      onClick={() => openNotification(notification)}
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
            )}
          </div>

          <Link
            href="/admin/notifications"
            onClick={() => {
              markAdminAlertsSeen();
              setOpen(false);
            }}
            className="flex min-h-11 items-center justify-center gap-1 border-t border-outline-variant/40 px-4 text-xs font-semibold text-on-surface-muted transition-colors hover:bg-surface-container"
          >
            {t("View all notifications", "ሁሉንም ማሳወቂያዎች ተመልከት", "Beeksisawwan Hunda Ilaali")}
            <ChevronRight className="w-3.5 h-3.5" />
          </Link>
        </div>
      )}
    </div>
  );
}
