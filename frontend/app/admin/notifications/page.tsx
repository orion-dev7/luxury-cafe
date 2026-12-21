"use client";

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell, CheckCheck, Mail, MailOpen } from "lucide-react";

import { useBranch } from "@/contexts/BranchContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { adminApi } from "@/lib/api/admin";
import { LoadingSpinner } from "@/components/shared/LoadingSpinner";
import EmptyState from "@/components/shared/EmptyState";
import ErrorState from "@/components/shared/ErrorState";
import { formatDateTime } from "@/lib/format";

interface NotificationItem {
  _id: string;
  type: string;
  title: string;
  message: string;
  isRead: boolean;
  readAt?: string;
  createdAt: string;
  data?: Record<string, unknown>;
}

const TYPE_COLORS: Record<string, { dot: string; badge: string }> = {
  ORDER_NEW: { dot: "bg-sky-500", badge: "bg-sky-50 text-sky-700 border-sky-200" },
  ORDER_CONFIRMED: { dot: "bg-emerald-500", badge: "bg-emerald-50 text-emerald-700 border-emerald-200" },
  ORDER_COMPLETED: { dot: "bg-emerald-500", badge: "bg-emerald-50 text-emerald-700 border-emerald-200" },
  BILL_REQUESTED: { dot: "bg-amber-500", badge: "bg-amber-50 text-amber-700 border-amber-200" },
  SERVICE_REQUEST: { dot: "bg-amber-500", badge: "bg-amber-50 text-amber-700 border-amber-200" },
  VOID_REQUESTED: { dot: "bg-rose-500", badge: "bg-rose-50 text-rose-700 border-rose-200" },
  VOID_APPROVED: { dot: "bg-emerald-500", badge: "bg-emerald-50 text-emerald-700 border-emerald-200" },
  ORDER_ASSIGNED: { dot: "bg-indigo-500", badge: "bg-indigo-50 text-indigo-700 border-indigo-200" },
  LOW_STOCK: { dot: "bg-rose-500", badge: "bg-rose-50 text-rose-700 border-rose-200" },
  SHIFT_REMINDER: { dot: "bg-violet-500", badge: "bg-violet-50 text-violet-700 border-violet-200" },
};

const TYPE_LABEL: Record<string, string> = {
  ORDER_NEW: "New order",
  ORDER_CONFIRMED: "Order confirmed",
  ORDER_COMPLETED: "Order completed",
  BILL_REQUESTED: "Bill requested",
  SERVICE_REQUEST: "Service request",
  VOID_REQUESTED: "Void requested",
  VOID_APPROVED: "Void approved",
  ORDER_ASSIGNED: "Order assigned",
  LOW_STOCK: "Low stock",
  SHIFT_REMINDER: "Shift",
};

function formatDate(value: string) {
  return formatDateTime(value) || "";
}

function typeLabel(type: string) {
  return TYPE_LABEL[type] ?? type.replace(/_/g, " ").toLowerCase();
}

export default function NotificationsPage() {
  const { selectedBranch } = useBranch();
  const queryClient = useQueryClient();
  const { t } = useLanguage();

  const [typeFilter, setTypeFilter] = useState("ALL");
  const [unreadOnly, setUnreadOnly] = useState(false);

  const { data, isLoading, isError } = useQuery({
    queryKey: ["adminNotifications", selectedBranch?.id, typeFilter, unreadOnly],
    queryFn: () =>
      adminApi.getNotifications({
        limit: 100,
        type: typeFilter === "ALL" ? undefined : typeFilter,
        unreadOnly: unreadOnly || undefined,
      }),
    staleTime: 10_000,
  });

  const notifications: NotificationItem[] = data?.data ?? [];
  const unreadCount = data?.unreadCount ?? 0;

  const markRead = async (id: string) => {
    try {
      await adminApi.markNotificationRead(id);
    } finally {
      queryClient.invalidateQueries({ queryKey: ["adminNotifications", selectedBranch?.id] });
      queryClient.invalidateQueries({ queryKey: ["adminNotifications", selectedBranch?.id, "preview"] });
    }
  };

  const markAllRead = async () => {
    try {
      await adminApi.markAllNotificationsRead();
    } finally {
      queryClient.invalidateQueries({ queryKey: ["adminNotifications", selectedBranch?.id] });
      queryClient.invalidateQueries({ queryKey: ["adminNotifications", selectedBranch?.id, "preview"] });
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-on-surface tracking-tight">Notifications</h1>
        <p className="text-xs text-on-surface-muted font-medium mt-1">
          {unreadCount > 0 ? `${unreadCount} ${t("unread")} ${t(unreadCount !== 1 ? "notifications" : "notification")}` : t("You're all caught up")}
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setUnreadOnly((value) => !value)}
          className={`px-3 py-2 rounded-xl text-xs font-semibold ${
            unreadOnly
              ? "bg-primary text-white"
              : "bg-surface-container-lowest border border-outline-variant/50 text-on-surface-muted hover:bg-surface-container"
          }`}
        >
          {t("Unread only")}
        </button>

        <span className="w-px h-5 bg-outline-variant/40 mx-1 hidden sm:block" />

        <button
          type="button"
          onClick={() => setTypeFilter("ALL")}
          className={`px-3 py-2 rounded-xl text-xs font-semibold ${
            typeFilter === "ALL"
              ? "bg-primary text-white"
              : "bg-surface-container-lowest border border-outline-variant/50 text-on-surface-muted hover:bg-surface-container"
          }`}
        >
          {t("All")}
        </button>

        {Object.keys(TYPE_LABEL).map((type) => (
          <button
            key={type}
            type="button"
            onClick={() => setTypeFilter(type)}
            className={`px-3 py-2 rounded-xl text-xs font-semibold ${
              typeFilter === type
                ? "bg-primary text-white"
                : "bg-surface-container-lowest border border-outline-variant/50 text-on-surface-muted hover:bg-surface-container"
            }`}
          >
            {t(TYPE_LABEL[type])}
          </button>
        ))}
      </div>

      <div className="bg-surface-container-lowest border border-outline-variant/50 rounded-2xl shadow-sm overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-outline-variant/40">
          <div className="flex items-center gap-2 text-sm font-semibold text-on-surface">
            <Bell className="w-4 h-4 text-on-surface-faint" />
            Activity
          </div>

          {unreadCount > 0 && (
            <button
              type="button"
              onClick={markAllRead}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-emerald-600 hover:bg-emerald-50 border border-emerald-200 transition-colors"
            >
              <CheckCheck className="w-3.5 h-3.5" />
              {t("Mark all as read")}
            </button>
          )}
        </div>

        {isLoading && (
          <div className="flex items-center justify-center gap-2 py-16 text-sm text-on-surface-faint">
            <LoadingSpinner size="sm" label={t("Loading notifications…")} />
            {t("Loading notifications…")}
          </div>
        )}

        {isError && !isLoading && (
          <ErrorState
            title={t("Failed to load notifications")}
            description={t("Please try again in a moment.")}
            className="py-6"
          />
        )}

        {!isLoading && !isError && notifications.length === 0 && (
          <EmptyState
            icon={<Bell className="w-7 h-7" />}
            title={t("No notifications yet")}
            description={t("New orders, calls, void requests and stock alerts will appear here.")}
            className="py-10"
          />
        )}

        {!isLoading && !isError && notifications.length > 0 && (
          <div className="divide-y divide-outline-variant/40">
            {notifications.map((notification, idx) => {
              const colors = TYPE_COLORS[notification.type] ?? {
                dot: "bg-outline",
                badge: "bg-surface-container text-on-surface-muted border-outline-variant/50",
              };

              return (
                <div
                  key={notification._id || idx}
                  className={`flex items-start gap-4 px-5 py-4 transition-colors ${
                    notification.isRead ? "bg-surface-container-lowest" : "bg-sky-50/40"
                  }`}
                >
                  <span className="mt-1.5 shrink-0">
                    {notification.isRead ? (
                      <MailOpen className="w-4.5 h-4.5 text-on-surface-faint" />
                    ) : (
                      <span className={`block w-2.5 h-2.5 mt-1 rounded-full ${colors.dot}`} />
                    )}
                  </span>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold text-on-surface">
                        {notification.title}
                      </span>

                      <span className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full border ${colors.badge}`}>
                        {typeLabel(notification.type)}
                      </span>
                    </div>

                    <p className="text-xs text-on-surface-muted leading-relaxed mt-1">
                      {notification.message}
                    </p>

                    <p className="text-[11px] text-on-surface-faint font-medium mt-1.5">
                      {formatDate(notification.createdAt)}
                    </p>
                  </div>

                  {!notification.isRead && (
                    <button
                      type="button"
                      onClick={() => markRead(notification._id)}
                      className="shrink-0 flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold text-on-surface-muted hover:text-on-surface hover:bg-surface-container-high border border-outline-variant/50 transition-colors"
                    >
                      <Mail className="w-3.5 h-3.5" />
                      {t("Mark read")}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}