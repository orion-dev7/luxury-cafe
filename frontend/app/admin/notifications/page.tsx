"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  Bell,
  BellRing,
  CheckCheck,
  ExternalLink,
  Mail,
  MailOpen,
  MessageCircle,
  Radio,
  RefreshCw,
  Send,
  Smartphone,
  XCircle,
} from "lucide-react";

import { useBranch } from "@/contexts/BranchContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { adminApi } from "@/lib/api/admin";
import type {
  DeliveryStatus,
  NotificationChannel,
  NotificationDelivery,
  NotificationEventItem,
  NotificationItem,
} from "@/types";
import { LoadingSpinner } from "@/components/shared/LoadingSpinner";
import EmptyState from "@/components/shared/EmptyState";
import ErrorState from "@/components/shared/ErrorState";
import Button from "@/components/shared/Button";
import { useToast } from "@/components/shared/Toast";
import { formatDateTime } from "@/lib/format";
import {
  DELIVERY_STATUS_LABELS,
  NOTIFICATION_CHANNEL_LABELS,
  NOTIFICATION_TYPE_LABELS,
  labelOf,
  type LocalizedLabel,
} from "@/lib/labels";
import {
  getBrowserPushState,
  isIOSDevice,
  isStandalonePwa,
  isPushSupported,
  subscribeToPush,
  unsubscribeFromPush,
  type BrowserPushState,
} from "@/lib/push";

const TYPE_COLORS: Record<string, { dot: string; badge: string }> = {
  ORDER_PAID: {
    dot: "bg-emerald-500",
    badge: "bg-emerald-50 text-emerald-700 border-emerald-200",
  },
  PAYMENT_NEEDS_REVIEW: {
    dot: "bg-amber-500",
    badge: "bg-amber-50 text-amber-700 border-amber-200",
  },
  PAYMENT_FAILED: {
    dot: "bg-rose-500",
    badge: "bg-rose-50 text-rose-700 border-rose-200",
  },
  ORDER_PREPARING: {
    dot: "bg-sky-500",
    badge: "bg-sky-50 text-sky-700 border-sky-200",
  },
  ORDER_READY: {
    dot: "bg-violet-500",
    badge: "bg-violet-50 text-violet-700 border-violet-200",
  },
  ORDER_OUT_FOR_DELIVERY: {
    dot: "bg-indigo-500",
    badge: "bg-indigo-50 text-indigo-700 border-indigo-200",
  },
  ORDER_DELIVERED: {
    dot: "bg-emerald-500",
    badge: "bg-emerald-50 text-emerald-700 border-emerald-200",
  },
  ORDER_CANCELLED: {
    dot: "bg-rose-500",
    badge: "bg-rose-50 text-rose-700 border-rose-200",
  },
  DAILY_SUMMARY: {
    dot: "bg-teal-500",
    badge: "bg-teal-50 text-teal-700 border-teal-200",
  },
  SYSTEM: {
    dot: "bg-slate-500",
    badge: "bg-slate-50 text-slate-700 border-slate-200",
  },
};

const FILTER_TYPES = Object.keys(NOTIFICATION_TYPE_LABELS);

const CHANNEL_ORDER: NotificationChannel[] = [
  "SSE",
  "PUSH",
  "TELEGRAM_OWNER",
  "TELEGRAM_BRANCH",
  "SMS",
];

const DELIVERY_STATUSES: DeliveryStatus[] = [
  "PENDING",
  "SENT",
  "FAILED",
  "DEAD",
  "SKIPPED",
];

const DELIVERY_STATUS_STYLES: Record<DeliveryStatus, string> = {
  PENDING: "bg-sky-50 text-sky-700 border-sky-200",
  SENT: "bg-emerald-50 text-emerald-700 border-emerald-200",
  FAILED: "bg-amber-50 text-amber-700 border-amber-200",
  DEAD: "bg-rose-50 text-rose-700 border-rose-200",
  SKIPPED: "bg-slate-50 text-slate-600 border-slate-200",
};

function typeLabel(type: string): LocalizedLabel {
  return labelOf(NOTIFICATION_TYPE_LABELS, type);
}

function deliveryStatusLabel(status: string): LocalizedLabel {
  return labelOf(DELIVERY_STATUS_LABELS, status);
}

export default function NotificationsPage() {
  const { selectedBranch } = useBranch();
  const queryClient = useQueryClient();
  const { t } = useLanguage();
  const { toast } = useToast();

  const [typeFilter, setTypeFilter] = useState("ALL");
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [statusFilter, setStatusFilter] = useState<DeliveryStatus | "ALL">("ALL");
  const [channelFilter, setChannelFilter] = useState<NotificationChannel | "ALL">("ALL");
  const [smsPhone, setSmsPhone] = useState("");
  const [testLanguage, setTestLanguage] = useState<"en" | "am" | "om">("en");
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [pushState, setPushState] = useState<BrowserPushState>("unsupported");
  const [iosNeedsInstall, setIosNeedsInstall] = useState(false);

  const branchKey = selectedBranch?.id ?? "all";

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: [
      "adminNotifications",
      selectedBranch?.id ?? "all",
      "list",
      typeFilter,
      unreadOnly,
    ],
    queryFn: () =>
      adminApi.getNotifications({
        limit: 100,
        type: typeFilter === "ALL" ? undefined : typeFilter,
        unreadOnly: unreadOnly || undefined,
      }),
    staleTime: 10_000,
  });

  const statusQuery = useQuery({
    queryKey: ["adminNotificationStatus", branchKey],
    queryFn: () => adminApi.getNotificationStatus(),
    refetchInterval: 30_000,
    staleTime: 10_000,
  });

  const eventsQuery = useQuery({
    queryKey: ["adminNotificationEvents", branchKey, statusFilter, channelFilter],
    queryFn: () =>
      adminApi.getNotificationEvents({
        limit: 50,
        status: statusFilter === "ALL" ? undefined : statusFilter,
        channel: channelFilter === "ALL" ? undefined : channelFilter,
      }),
    refetchInterval: 10_000,
    staleTime: 5_000,
  });

  useEffect(() => {
    let active = true;
    const load = async () => {
      const needsInstall = isIOSDevice() && !isStandalonePwa();
      if (active) setIosNeedsInstall(needsInstall);
      const state = await getBrowserPushState();
      if (active) setPushState(state);
    };
    void load();
    return () => {
      active = false;
    };
  }, []);

  const notifications: NotificationItem[] = data?.data ?? [];
  const unreadCount = data?.unreadCount ?? 0;
  const status = statusQuery.data;
  const events: NotificationEventItem[] = eventsQuery.data?.events ?? [];

  const invalidate = useCallback(() => {
    queryClient.invalidateQueries({ queryKey: ["adminNotifications"] });
    queryClient.invalidateQueries({ queryKey: ["adminNotificationStatus"] });
    queryClient.invalidateQueries({ queryKey: ["adminNotificationEvents"] });
  }, [queryClient]);

  const markRead = async (id: string) => {
    try {
      await adminApi.markNotificationRead(id);
    } catch {
      // best-effort; refresh below still runs
    } finally {
      invalidate();
    }
  };

  const markAllRead = async () => {
    try {
      await adminApi.markAllNotificationsRead();
    } catch {
      // best-effort
    } finally {
      invalidate();
    }
  };

  const refreshPushState = async () => {
    const state = await getBrowserPushState();
    setPushState(state);
  };

  const sendTest = async (channel: NotificationChannel) => {
    if (!selectedBranch) {
      toast({
        title: t("Select a branch first"),
        description: t("Choose a branch in the header before sending a test notification."),
        type: "warning",
      });
      return;
    }
    const phone = smsPhone.trim();
    if (channel === "SMS" && !phone) {
      toast({
        title: t("Enter a phone number"),
        description: t("SMS tests need a destination phone number."),
        type: "warning",
      });
      return;
    }

    setBusyAction(`test:${channel}`);
    try {
      const result = await adminApi.sendTestNotification({
        channel,
        language: testLanguage,
        ...(channel === "SMS" ? { phone } : {}),
      });
      const delivery = result.event?.deliveries?.find(
        (item) => item.channel === channel,
      );
      const label = t(...labelOf(NOTIFICATION_CHANNEL_LABELS, channel));
      if (delivery?.status === "SENT") {
        toast({
          title: t("Test sent"),
          description: `${label} · ${t("delivered")}`,
          type: "success",
        });
      } else if (delivery?.status === "SKIPPED") {
        toast({
          title: `${label} ${t("skipped")}`,
          description: delivery.lastError || t("Channel is not configured."),
          type: "warning",
        });
      } else if (delivery?.status === "FAILED" || delivery?.status === "DEAD") {
        toast({
          title: `${label} ${t("failed")}`,
          description: delivery.lastError || t("Check the delivery log below."),
          type: "error",
        });
      } else {
        toast({
          title: t("Test queued"),
          description: t("The outbox worker will retry shortly."),
          type: "info",
        });
      }
    } catch (error) {
      toast({
        title: t("Could not send test"),
        description: error instanceof Error ? error.message : t("Please try again."),
        type: "error",
      });
    } finally {
      setBusyAction(null);
      invalidate();
    }
  };

  const retryDelivery = async (eventId: string, delivery: NotificationDelivery) => {
    setBusyAction(`retry:${delivery.id}`);
    try {
      const result = await adminApi.retryNotificationDelivery(eventId, delivery.id);
      const updated = result.event?.deliveries?.find((d) => d.id === delivery.id);
      if (result.outcome?.sent || updated?.status === "SENT") {
        toast({
          title: t("Delivery resent"),
          description: t(...labelOf(NOTIFICATION_CHANNEL_LABELS, delivery.channel)),
          type: "success",
        });
      } else {
        toast({
          title: t("Retry did not succeed"),
          description:
            updated?.lastError ||
            t("The delivery was queued again with backoff."),
          type: "warning",
        });
      }
    } catch (error) {
      toast({
        title: t("Retry failed"),
        description: error instanceof Error ? error.message : t("Please try again."),
        type: "error",
      });
    } finally {
      setBusyAction(null);
      invalidate();
    }
  };

  const connectPush = async () => {
    const publicKey = status?.push.publicKey;
    if (!publicKey) {
      toast({
        title: t("Web Push is not configured"),
        description: t("Add VAPID keys to the server environment first."),
        type: "warning",
      });
      return;
    }
    if (!isPushSupported()) {
      toast({
        title: t("Push is not supported here"),
        description: t("Use a modern browser over HTTPS, or install the app on iOS first."),
        type: "warning",
      });
      return;
    }
    setBusyAction("push:subscribe");
    try {
      const subscription = await subscribeToPush(publicKey);
      await adminApi.subscribePush(subscription);
      await refreshPushState();
      toast({
        title: t("Push enabled on this device"),
        description: t("You will receive order alerts even when the dashboard is closed."),
        type: "success",
      });
    } catch (error) {
      await refreshPushState();
      toast({
        title: t("Could not enable push"),
        description: error instanceof Error ? error.message : t("Please try again."),
        type: "error",
      });
    } finally {
      setBusyAction(null);
      invalidate();
    }
  };

  const disconnectPush = async () => {
    setBusyAction("push:unsubscribe");
    try {
      const endpoint = await unsubscribeFromPush();
      if (endpoint) {
        await adminApi.unsubscribePush(endpoint);
      }
      await refreshPushState();
      toast({
        title: t("Push disabled on this device"),
        type: "success",
      });
    } catch (error) {
      toast({
        title: t("Could not disable push"),
        description: error instanceof Error ? error.message : t("Please try again."),
        type: "error",
      });
    } finally {
      setBusyAction(null);
      invalidate();
    }
  };

  const cardClass =
    "rounded-2xl border border-outline-variant/40 bg-surface-container-lowest p-4 shadow-xs flex flex-col gap-3";

  const renderTestButton = (channel: NotificationChannel, label: string) => (
    <Button
      type="button"
      variant="secondary"
      size="sm"
      loading={busyAction === `test:${channel}`}
      disabled={Boolean(busyAction)}
      onClick={() => void sendTest(channel)}
      icon={<Send className="w-3.5 h-3.5" />}
    >
      {label}
    </Button>
  );

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-on-surface tracking-tight">
          {t("Notifications")}
        </h1>
        <p className="text-xs text-on-surface-muted font-medium mt-1">
          {unreadCount > 0
            ? `${unreadCount} ${t("unread")} ${t(
                unreadCount !== 1 ? "notifications" : "notification",
                unreadCount !== 1 ? "ማሳወቂያዎች" : "ማሳወቂያ",
                unreadCount !== 1 ? "beeksisawwan" : "beeksisa",
              )}`
            : t("You're all caught up")}
        </p>
      </div>

      {/* ─── Channels ─────────────────────────────────────────────── */}
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-on-surface">
              {t("Delivery channels")}
            </h2>
            <p className="text-[11px] text-on-surface-faint">
              {selectedBranch
                ? `${t("Branch")}: ${t(
                    selectedBranch.name,
                    selectedBranch.nameAm,
                    selectedBranch.nameOm,
                  )}`
                : t("Select a branch to send test notifications.")}
            </p>
            <div className="mt-2 flex items-center gap-1.5">
              <label
                htmlFor="test-language"
                className="text-[11px] font-semibold text-on-surface-muted"
              >
                {t("Message language", "የመልእክት ቋንቋ", "Afaan Ergaa")}
              </label>
              <select
                id="test-language"
                value={testLanguage}
                onChange={(e) =>
                  setTestLanguage(e.target.value as "en" | "am" | "om")
                }
                className="rounded-lg border border-outline-variant/60 bg-surface-container-lowest px-2 py-1 text-[11px] font-semibold text-on-surface focus:border-primary focus:outline-none"
              >
                <option value="en">English</option>
                <option value="am">አማርኛ</option>
                <option value="om">Afaan Oromoo</option>
              </select>
            </div>
          </div>
          {statusQuery.isFetching && (
            <LoadingSpinner size="sm" label={t("Refreshing status")} />
          )}
        </div>

        {statusQuery.isError && !status && (
          <ErrorState
            title={t("Failed to load channel status")}
            description={t("Please try again in a moment.")}
            onRetry={() => statusQuery.refetch()}
            className="py-6"
          />
        )}

        {status && (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
            {/* Dashboard SSE */}
            <div className={cardClass}>
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Radio className="w-4 h-4 text-on-surface-faint" />
                  <div>
                    <p className="text-xs font-bold text-on-surface">
                      {t("Dashboard (live)")}
                    </p>
                    <p className="text-[11px] text-on-surface-faint">
                      {t("SSE with replay")}
                    </p>
                  </div>
                </div>
                <span
                  className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full border ${
                    status.sse.connectedClients > 0
                      ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                      : "bg-slate-50 text-slate-600 border-slate-200"
                  }`}
                >
                  {status.sse.connectedClients} {t("clients")}
                </span>
              </div>
              <p className="text-[11px] text-on-surface-muted leading-relaxed">
                {t("Staff who are logged in see alerts instantly. Missed events replay on reconnect.")}
              </p>
              <div className="flex items-center gap-2 mt-auto">
                {renderTestButton("SSE", t("Send test"))}
              </div>
            </div>

            {/* Telegram owner */}
            <div className={cardClass}>
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  <MessageCircle className="w-4 h-4 text-on-surface-faint" />
                  <div>
                    <p className="text-xs font-bold text-on-surface">
                      {t("Telegram owner DM")}
                    </p>
                    <p className="text-[11px] text-on-surface-faint">
                      {status.telegram.botUsername
                        ? `@${status.telegram.botUsername}`
                        : t("Owner alerts")}
                    </p>
                  </div>
                </div>
                <span
                  className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full border ${
                    status.telegram.configured && status.telegram.ownerPaired
                      ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                      : status.telegram.configured
                        ? "bg-amber-50 text-amber-700 border-amber-200"
                        : "bg-slate-50 text-slate-600 border-slate-200"
                  }`}
                >
                  {!status.telegram.configured
                    ? t("Not configured")
                    : status.telegram.ownerPaired
                      ? t("Paired")
                      : t("Not paired")}
                </span>
              </div>
              <div className="text-[11px] text-on-surface-muted space-y-1">
                {!status.telegram.configured && (
                  <p>{t("Set TELEGRAM_BOT_TOKEN and TELEGRAM_WEBHOOK_SECRET on the server.")}</p>
                )}
                {status.telegram.configured && !status.telegram.ownerPaired && (
                  <p>{t("Generate an owner pairing code in Settings → Telegram pairing.")}</p>
                )}
                {status.telegram.ownerPaired && (
                  <p>
                    {status.telegram.ownerChatCount} {t("owner chat(s) linked")}
                  </p>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2 mt-auto">
                {renderTestButton("TELEGRAM_OWNER", t("Send test"))}
                <Link
                  href="/admin/settings#telegram-pairing"
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-primary hover:underline"
                >
                  {t("Pairing")}
                  <ExternalLink className="w-3 h-3" />
                </Link>
              </div>
            </div>

            {/* Telegram branch group */}
            <div className={cardClass}>
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  <BellRing className="w-4 h-4 text-on-surface-faint" />
                  <div>
                    <p className="text-xs font-bold text-on-surface">
                      {t("Telegram branch group")}
                    </p>
                    <p className="text-[11px] text-on-surface-faint">
                      {selectedBranch
                        ? t(
                            selectedBranch.name,
                            selectedBranch.nameAm,
                            selectedBranch.nameOm,
                          )
                        : t("Select a branch")}
                    </p>
                  </div>
                </div>
                <span
                  className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full border ${
                    status.telegram.configured && status.telegram.branchGroupPaired
                      ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                      : status.telegram.configured
                        ? "bg-amber-50 text-amber-700 border-amber-200"
                        : "bg-slate-50 text-slate-600 border-slate-200"
                  }`}
                >
                  {!status.telegram.configured
                    ? t("Not configured")
                    : status.telegram.branchGroupPaired
                      ? t("Paired")
                      : t("Not paired")}
                </span>
              </div>
              <div className="text-[11px] text-on-surface-muted space-y-1">
                {status.telegram.branchGroupPaired && status.telegram.branchGroupId ? (
                  <p className="font-mono text-[10px] break-all">
                    {t("Group")}: {status.telegram.branchGroupId}
                  </p>
                ) : (
                  <p>
                    {!selectedBranch
                      ? t("Pick a branch in the header to see or pair its group.")
                      : t("Add the bot to the branch group, then send /start <code> inside the group.")}
                  </p>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2 mt-auto">
                {renderTestButton("TELEGRAM_BRANCH", t("Send test"))}
                <Link
                  href="/admin/settings#telegram-pairing"
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-primary hover:underline"
                >
                  {t("Pairing")}
                  <ExternalLink className="w-3 h-3" />
                </Link>
              </div>
            </div>

            {/* Web Push */}
            <div className={cardClass}>
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Smartphone className="w-4 h-4 text-on-surface-faint" />
                  <div>
                    <p className="text-xs font-bold text-on-surface">
                      {t("Web Push")}
                    </p>
                    <p className="text-[11px] text-on-surface-faint">
                      {status.push.activeSubscriptions} {t("device(s)")}
                      {status.push.mySubscriptions > 0
                        ? ` · ${status.push.mySubscriptions} ${t("yours")}`
                        : ""}
                    </p>
                  </div>
                </div>
                <span
                  className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full border ${
                    !status.push.configured
                      ? "bg-slate-50 text-slate-600 border-slate-200"
                      : pushState === "subscribed"
                        ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                        : pushState === "denied"
                          ? "bg-rose-50 text-rose-700 border-rose-200"
                          : "bg-amber-50 text-amber-700 border-amber-200"
                  }`}
                >
                  {!status.push.configured
                    ? t("Not configured")
                    : pushState === "subscribed"
                      ? t("This device on")
                      : pushState === "denied"
                        ? t("Blocked")
                        : t("This device off")}
                </span>
              </div>
              <div className="text-[11px] text-on-surface-muted space-y-1">
                {!status.push.configured ? (
                  <p>{t("Add VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY on the server.")}</p>
                ) : iosNeedsInstall ? (
                  <p className="rounded-lg bg-amber-50 border border-amber-200 text-amber-800 px-2.5 py-2">
                    {t("On iPhone/iPad, tap Share → Add to Home Screen, then open the installed app to enable push.")}
                  </p>
                ) : pushState === "denied" ? (
                  <p>{t("Notifications are blocked in your browser settings for this site.")}</p>
                ) : (
                  <p>{t("Enable browser push to get paid-order alerts with the dashboard closed.")}</p>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2 mt-auto">
                {status.push.configured && pushState === "subscribed" ? (
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    loading={busyAction === "push:unsubscribe"}
                    disabled={Boolean(busyAction)}
                    onClick={() => void disconnectPush()}
                  >
                    {t("Disable on this device")}
                  </Button>
                ) : (
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    loading={busyAction === "push:subscribe"}
                    disabled={
                      Boolean(busyAction) ||
                      !status.push.configured ||
                      !isPushSupported() ||
                      iosNeedsInstall ||
                      pushState === "denied"
                    }
                    onClick={() => void connectPush()}
                  >
                    {t("Enable on this device")}
                  </Button>
                )}
                {renderTestButton("PUSH", t("Send test"))}
              </div>
            </div>

            {/* SMS */}
            <div className={cardClass}>
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  <MessageCircle className="w-4 h-4 text-on-surface-faint" />
                  <div>
                    <p className="text-xs font-bold text-on-surface">SMS</p>
                    <p className="text-[11px] text-on-surface-faint">
                      {status.sms.provider}
                      {status.sms.senderId ? ` · ${status.sms.senderId}` : ""}
                    </p>
                  </div>
                </div>
                <span
                  className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full border ${
                    status.sms.configured
                      ? "bg-emerald-50 text-emerald-700 border-emerald-200"
                      : "bg-slate-50 text-slate-600 border-slate-200"
                  }`}
                >
                  {status.sms.configured ? t("Configured") : t("Not configured")}
                </span>
              </div>
              {!status.sms.configured ? (
                <p className="text-[11px] text-on-surface-muted">
                  {t("Set SMS_PROVIDER=afromessage, AFROMESSAGE_API_KEY and AFROMESSAGE_SENDER_ID on the server.")}
                </p>
              ) : (
                <p className="text-[11px] text-on-surface-muted">
                  {t(
                    "Order updates are sent when a customer phone is available (≤160 characters, en/am/om).",
                    "የትዕዛዝ ማሳወቂያዎች የደንበኛ ስልክ ሲገኝ ይላካሉ (ቢበዛ 160 ቁምፊ፣ እንግሊዝኛ/አማርኛ/ኦሮምኛ)።",
                    "Beeksisawwan ajajaa yeroo bilbilli maamila argame ni ergamu (hanga arfii 160, en/am/om).",
                  )}
                </p>
              )}
              <div className="flex flex-wrap items-center gap-2 mt-auto">
                <input
                  value={smsPhone}
                  onChange={(e) => setSmsPhone(e.target.value)}
                  placeholder="+2519…"
                  aria-label={t("Test phone number")}
                  className="w-36 rounded-lg border border-outline-variant/60 bg-surface-container-lowest px-2.5 py-1.5 text-xs text-on-surface focus:border-primary focus:outline-none"
                />
                {renderTestButton("SMS", t("Send test"))}
              </div>
            </div>
          </div>
        )}
      </section>

      {/* ─── Outbox deliveries ────────────────────────────────────── */}
      <section className="bg-surface-container-lowest border border-outline-variant/50 rounded-2xl shadow-xs overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 border-b border-outline-variant/40">
          <div className="flex items-center gap-2 text-sm font-semibold text-on-surface">
            <Send className="w-4 h-4 text-on-surface-faint" />
            {t("Recent deliveries")}
            <span className="text-[11px] font-medium text-on-surface-faint">
              {eventsQuery.data?.totalCount ?? 0}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={channelFilter}
              onChange={(e) =>
                setChannelFilter(e.target.value as NotificationChannel | "ALL")
              }
              aria-label={t("Filter by channel")}
              className="rounded-lg border border-outline-variant/60 bg-surface-container-lowest px-2.5 py-1.5 text-xs text-on-surface focus:border-primary focus:outline-none"
            >
              <option value="ALL">{t("All channels")}</option>
              {CHANNEL_ORDER.map((channel) => (
                <option key={channel} value={channel}>
                  {t(...labelOf(NOTIFICATION_CHANNEL_LABELS, channel))}
                </option>
              ))}
            </select>
            <select
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as DeliveryStatus | "ALL")
              }
              aria-label={t("Filter by delivery status")}
              className="rounded-lg border border-outline-variant/60 bg-surface-container-lowest px-2.5 py-1.5 text-xs text-on-surface focus:border-primary focus:outline-none"
            >
              <option value="ALL">{t("All statuses")}</option>
              {DELIVERY_STATUSES.map((deliveryStatus) => (
                <option key={deliveryStatus} value={deliveryStatus}>
                  {t(...deliveryStatusLabel(deliveryStatus))}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => {
                invalidate();
                void statusQuery.refetch();
                void eventsQuery.refetch();
              }}
              className="p-2 rounded-lg border border-outline-variant/50 text-on-surface-muted hover:text-on-surface hover:bg-surface-container transition-colors"
              aria-label={t("Refresh")}
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${eventsQuery.isFetching ? "animate-spin" : ""}`}
              />
            </button>
          </div>
        </div>

        {eventsQuery.isLoading && (
          <div className="flex items-center justify-center gap-2 py-12 text-sm text-on-surface-faint">
            <LoadingSpinner size="sm" label={t("Loading deliveries…")} />
            {t("Loading deliveries…")}
          </div>
        )}

        {eventsQuery.isError && !eventsQuery.isLoading && (
          <ErrorState
            title={t("Failed to load deliveries")}
            description={t("Please try again in a moment.")}
            onRetry={() => eventsQuery.refetch()}
            className="py-6"
          />
        )}

        {!eventsQuery.isLoading && !eventsQuery.isError && events.length === 0 && (
          <EmptyState
            icon={<Send className="w-7 h-7" />}
            title={t("No notifications sent yet")}
            description={t("Paid orders, review alerts and tests will show their Telegram, SMS and push delivery status here.")}
            className="py-8"
          />
        )}

        {!eventsQuery.isLoading && !eventsQuery.isError && events.length > 0 && (
          <div className="divide-y divide-outline-variant/40">
            {events.map((event) => {
              const colors = TYPE_COLORS[event.type] ?? {
                dot: "bg-outline",
                badge:
                  "bg-surface-container text-on-surface-muted border-outline-variant/50",
              };
              return (
                <div key={event.id} className="px-5 py-4 space-y-2.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className={`block w-2 h-2 rounded-full ${colors.dot}`} />
                    <span className="text-sm font-bold text-on-surface">
                      {event.title}
                    </span>
                    <span
                      className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full border ${colors.badge}`}
                    >
                      {t(...typeLabel(event.type))}
                    </span>
                    <span className="text-[11px] text-on-surface-faint font-medium ml-auto">
                      {formatDateTime(event.createdAt)}
                    </span>
                  </div>
                  {event.message && event.message !== event.title && (
                    <p className="text-xs text-on-surface-muted">{event.message}</p>
                  )}

                  <div className="space-y-1.5">
                    {event.deliveries.map((delivery) => {
                      const canRetry =
                        delivery.status === "FAILED" ||
                        delivery.status === "DEAD" ||
                        delivery.status === "SKIPPED";
                      return (
                        <div
                          key={delivery.id}
                          className="rounded-xl border border-outline-variant/40 bg-surface-container-lowest px-3 py-2 text-[11px]"
                        >
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-semibold text-on-surface">
                              {t(
                                ...labelOf(
                                  NOTIFICATION_CHANNEL_LABELS,
                                  delivery.channel,
                                ),
                              )}
                            </span>
                            <span
                              className={`text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded-full border ${DELIVERY_STATUS_STYLES[delivery.status] ?? "bg-surface-container text-on-surface-muted border-outline-variant/50"}`}
                            >
                              {t(...deliveryStatusLabel(delivery.status))}
                            </span>
                            <span className="text-on-surface-faint">
                              {t("attempts")}: {delivery.attempts}
                            </span>
                            {delivery.target && (
                              <span className="font-mono text-[10px] text-on-surface-faint break-all">
                                {delivery.target}
                              </span>
                            )}
                            {delivery.status === "PENDING" && delivery.nextAttemptAt && (
                              <span className="text-on-surface-faint">
                                {t("next try")}: {formatDateTime(delivery.nextAttemptAt)}
                              </span>
                            )}
                            {delivery.sentAt && (
                              <span className="text-on-surface-faint">
                                {t("sent")}: {formatDateTime(delivery.sentAt)}
                              </span>
                            )}
                            {delivery.deliveredAt && (
                              <span className="text-emerald-600">
                                {t("delivered")}: {formatDateTime(delivery.deliveredAt)}
                              </span>
                            )}
                            {delivery.dlrStatus && (
                              <span className="text-on-surface-faint">
                                DLR: {delivery.dlrStatus}
                              </span>
                            )}
                            {delivery.providerMessageId && (
                              <span className="font-mono text-[10px] text-on-surface-faint">
                                id: {delivery.providerMessageId}
                              </span>
                            )}
                            {canRetry && (
                              <button
                                type="button"
                                onClick={() => void retryDelivery(event.id, delivery)}
                                disabled={busyAction === `retry:${delivery.id}`}
                                className="ml-auto inline-flex items-center gap-1 px-2 py-1 rounded-md border border-outline-variant/60 text-[10px] font-semibold text-on-surface-muted hover:text-on-surface hover:bg-surface-container disabled:opacity-50"
                              >
                                <RefreshCw
                                  className={`w-3 h-3 ${busyAction === `retry:${delivery.id}` ? "animate-spin" : ""}`}
                                />
                                {t("Retry")}
                              </button>
                            )}
                          </div>
                          {delivery.lastError && (
                            <p className="mt-1.5 flex items-start gap-1.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 px-2 py-1.5 break-words">
                              {delivery.status === "SKIPPED" ? (
                                <AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                              ) : (
                                <XCircle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                              )}
                              <span>{delivery.lastError}</span>
                            </p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* ─── In-app notifications ─────────────────────────────────── */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setUnreadOnly((value) => !value)}
          className={`px-3 py-2 rounded-xl text-xs font-semibold transition-colors ${
            unreadOnly
              ? "bg-primary text-on-primary"
              : "bg-surface-container-lowest border border-outline-variant/50 text-on-surface-muted hover:bg-surface-container"
          }`}
        >
          {t("Unread only")}
        </button>

        <span className="w-px h-5 bg-outline-variant/40 mx-1 hidden sm:block" />

        <button
          type="button"
          onClick={() => setTypeFilter("ALL")}
          className={`px-3 py-2 rounded-xl text-xs font-semibold transition-colors ${
            typeFilter === "ALL"
              ? "bg-primary text-on-primary"
              : "bg-surface-container-lowest border border-outline-variant/50 text-on-surface-muted hover:bg-surface-container"
          }`}
        >
          {t("All")}
        </button>

        {FILTER_TYPES.map((type) => (
          <button
            key={type}
            type="button"
            onClick={() => setTypeFilter(type)}
            className={`px-3 py-2 rounded-xl text-xs font-semibold transition-colors ${
              typeFilter === type
                ? "bg-primary text-on-primary"
                : "bg-surface-container-lowest border border-outline-variant/50 text-on-surface-muted hover:bg-surface-container"
            }`}
          >
            {t(...labelOf(NOTIFICATION_TYPE_LABELS, type))}
          </button>
        ))}
      </div>

      <div className="bg-surface-container-lowest border border-outline-variant/50 rounded-2xl shadow-xs overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-outline-variant/40">
          <div className="flex items-center gap-2 text-sm font-semibold text-on-surface">
            <Bell className="w-4 h-4 text-on-surface-faint" />
            {t("In-app notifications")}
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
            onRetry={() => refetch()}
            className="py-6"
          />
        )}

        {!isLoading && !isError && notifications.length === 0 && (
          <EmptyState
            icon={<Bell className="w-7 h-7" />}
            title={t("No notifications yet")}
            description={t(
              "Paid orders, payment reviews and order updates will appear here.",
            )}
            className="py-10"
          />
        )}

        {!isLoading && !isError && notifications.length > 0 && (
          <div className="divide-y divide-outline-variant/40">
            {notifications.map((notification) => {
              const colors = TYPE_COLORS[notification.type] ?? {
                dot: "bg-outline",
                badge:
                  "bg-surface-container text-on-surface-muted border-outline-variant/50",
              };

              return (
                <div
                  key={notification.id}
                  className={`flex items-start gap-4 px-5 py-4 transition-colors ${
                    notification.isRead
                      ? "bg-surface-container-lowest"
                      : "bg-sky-50/40"
                  }`}
                >
                  <span className="mt-1.5 shrink-0">
                    {notification.isRead ? (
                      <MailOpen className="w-4.5 h-4.5 text-on-surface-faint" />
                    ) : (
                      <span
                        className={`block w-2.5 h-2.5 mt-1 rounded-full ${colors.dot}`}
                      />
                    )}
                  </span>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-bold text-on-surface">
                        {notification.title}
                      </span>

                      <span
                        className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full border ${colors.badge}`}
                      >
                        {t(...typeLabel(notification.type))}
                      </span>
                    </div>

                    <p className="text-xs text-on-surface-muted leading-relaxed mt-1">
                      {notification.message}
                    </p>

                    <p className="text-[11px] text-on-surface-faint font-medium mt-1.5">
                      {formatDateTime(notification.createdAt)}
                    </p>
                  </div>

                  {!notification.isRead && (
                    <button
                      type="button"
                      onClick={() => markRead(notification.id)}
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
