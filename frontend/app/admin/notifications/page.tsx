"use client";

import {
  useCallback,
  useEffect,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
} from "react";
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
import { LOCALE_LABELS } from "@/lib/i18n";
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
    dot: "bg-success",
    badge: "bg-success-container text-on-success-container border-success/25",
  },
  PAYMENT_NEEDS_REVIEW: {
    dot: "bg-warning",
    badge: "bg-warning-container text-on-warning-container border-warning/25",
  },
  PAYMENT_FAILED: {
    dot: "bg-danger",
    badge: "bg-danger-container text-on-danger-container border-danger/25",
  },
  ORDER_PREPARING: {
    dot: "bg-info",
    badge: "bg-info-container text-on-info-container border-info/25",
  },
  ORDER_READY: {
    dot: "bg-primary",
    badge: "bg-primary-container text-on-primary-container border-primary/25",
  },
  ORDER_OUT_FOR_DELIVERY: {
    dot: "bg-accent",
    badge: "bg-accent-container text-on-accent-container border-accent/25",
  },
  ORDER_DELIVERED: {
    dot: "bg-success",
    badge: "bg-success-container text-on-success-container border-success/25",
  },
  ORDER_CANCEL_REQUESTED: {
    dot: "bg-warning",
    badge: "bg-warning-container text-on-warning-container border-warning/25",
  },
  ORDER_CANCELLED: {
    dot: "bg-danger",
    badge: "bg-danger-container text-on-danger-container border-danger/25",
  },
  DAILY_SUMMARY: {
    dot: "bg-info",
    badge: "bg-info-container text-on-info-container border-info/25",
  },
  SYSTEM: {
    dot: "bg-on-surface-muted",
    badge: "bg-surface-container text-on-surface-muted border-outline-variant/50",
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
  PENDING: "bg-info-container text-on-info-container border-info/25",
  SENT: "bg-success-container text-on-success-container border-success/25",
  FAILED: "bg-warning-container text-on-warning-container border-warning/25",
  DEAD: "bg-danger-container text-on-danger-container border-danger/25",
  SKIPPED:
    "bg-surface-container text-on-surface-muted border-outline-variant/50",
};

const BADGE_SUCCESS =
  "bg-success-container text-on-success-container border-success/25";
const BADGE_WARNING =
  "bg-warning-container text-on-warning-container border-warning/25";
const BADGE_DANGER =
  "bg-danger-container text-on-danger-container border-danger/25";
const BADGE_NEUTRAL =
  "bg-surface-container text-on-surface-muted border-outline-variant/50";

type NotificationsTab = "inbox" | "deliveries" | "channels";

const NOTIFICATION_TABS: Array<{
  id: NotificationsTab;
  label: LocalizedLabel;
  icon: typeof Bell;
}> = [
  {
    id: "inbox",
    label: ["Inbox", "የመግቢያ ሳጥን", "Sanduuqa Seensaa"],
    icon: Bell,
  },
  {
    id: "deliveries",
    label: ["Delivery log", "የማድረሻ መዝገብ", "Galmee Ergaa"],
    icon: Send,
  },
  {
    id: "channels",
    label: ["Channels & tests", "ቻናሎች እና ሙከራዎች", "Chaanaalota fi Qormaata"],
    icon: Radio,
  },
];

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

  const [activeTab, setActiveTab] = useState<NotificationsTab>("inbox");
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

  const tryAgainMessage = t(
    "Please check your connection and try again.",
    "እባክዎ ግንኙነትዎን ያረጋግጡ እና እንደገና ይሞክሩ።",
    "Maaloo wal qunnamtii keessan mirkaneessaa irra deebi'ii yaalaa.",
  );

  const handleTabKeyDown = (
    event: ReactKeyboardEvent<HTMLButtonElement>,
    currentIndex: number,
  ) => {
    let nextIndex = currentIndex;
    if (event.key === "ArrowRight") {
      nextIndex = (currentIndex + 1) % NOTIFICATION_TABS.length;
    } else if (event.key === "ArrowLeft") {
      nextIndex =
        (currentIndex - 1 + NOTIFICATION_TABS.length) %
        NOTIFICATION_TABS.length;
    } else if (event.key === "Home") {
      nextIndex = 0;
    } else if (event.key === "End") {
      nextIndex = NOTIFICATION_TABS.length - 1;
    } else {
      return;
    }
    event.preventDefault();
    const nextTab = NOTIFICATION_TABS[nextIndex];
    setActiveTab(nextTab.id);
    document.getElementById(`notifications-tab-${nextTab.id}`)?.focus();
  };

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
        title: t("Select a branch first", "መጀመሪያ ቅርንጫፍ ይምረጡ", "Duraan damee filadhu"),
        description: t("Choose a branch in the header before sending a test notification.", "የሙከራ ማሳወቂያ ከመላክ በፊት በአርዕስቱ ውስጥ ቅርንጫፍ ይምረጡ።", "Beeksisa qormaataa osoo hin ergin dura mata duree keessatti damee filadhu."),
        type: "warning",
      });
      return;
    }
    const phone = smsPhone.trim();
    if (channel === "SMS" && !phone) {
      toast({
        title: t("Enter a phone number", "የስልክ ቁጥር ያስገቡ", "Lakkoofsa bilbilaa galchi"),
        description: t("SMS tests need a destination phone number.", "የSMS ሙከራዎች የመድረሻ የስልክ ቁጥር ይፈልጋሉ።", "Qormaan SMS lakkoofsa bilbilaa addresii barbaada."),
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
          title: t("Test sent", "ሙከራ ተልኳል", "Qormaanni ergameera"),
          description: `${label} · ${t("delivered", "ተደርሷል", "ga'eera")}`,
          type: "success",
        });
      } else if (delivery?.status === "SKIPPED") {
        toast({
          title: `${label} ${t("skipped", "ተዘሏል", "darbameera")}`,
          description: delivery.lastError || t("Channel is not configured.", "ቻናሉ አልተዋቀረም።", "Chaanaalli hin qindaa'in."),
          type: "warning",
        });
      } else if (delivery?.status === "FAILED" || delivery?.status === "DEAD") {
        toast({
          title: `${label} ${t("failed", "አልተሳካም", "hin milkoofne")}`,
          description: delivery.lastError || t("Check the delivery log below.", "ከታች ያለውን የማድረሻ መዝገብ ይመልከቱ።", "Galmee ergaa jalaa ilaali."),
          type: "error",
        });
      } else {
        toast({
          title: t("Test queued", "ሙከራ ተሰልፏል", "Qormaanni tarreeffameera"),
          description: t("The outbox worker will retry shortly.", "የመልእክት ላኪው ሰራተኛ በቅርቡ እንደገና ይሞክራል።", "Hojjetaan ergaa alaatti irra deebi'ee yaaluuf dhiyeenya kana."),
          type: "info",
        });
      }
    } catch (error) {
      console.error("Failed to send test notification", error);
      toast({
        title: t("Could not send test", "ሙከራ መላክ አልተቻለም", "Qormaata erguu hin dandeenye"),
        description: tryAgainMessage,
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
          title: t("Delivery resent", "ማድረስ እንደገና ተልኳል", "Geessuun irra deebi'amee ergameera"),
          description: t(...labelOf(NOTIFICATION_CHANNEL_LABELS, delivery.channel)),
          type: "success",
        });
      } else {
        toast({
          title: t("Retry did not succeed", "እንደገና መሞከር አልተሳካም", "Irra deebi'ii yaaluun hin milkoofne"),
          description:
            updated?.lastError ||
            t("The delivery was queued again with backoff.", "ማድረሱ በኋላ መዘግየት እንደገና ተሰልፏል።", "Ergaan yeroo addaan kufuun irra deebi'amee tarreeffameera."),
          type: "warning",
        });
      }
    } catch (error) {
      console.error("Failed to retry notification delivery", error);
      toast({
        title: t("Retry failed", "እንደገና መሞከር አልተሳካም", "Irra deebiin hin milkoofne"),
        description: tryAgainMessage,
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
        title: t("Web Push is not configured", "የድር ማሳወቂያ አልተዋቀረም", "Web Push hin qindaa'in"),
        description: t("Add VAPID keys to the server environment first.", "መጀመሪያ የVAPID ቁልፎችን በአገልጋይ አካባቢ ላይ ጨምር።", "Duraan furtuu VAPID naannoo sarvaraa irratti dabali."),
        type: "warning",
      });
      return;
    }
    if (!isPushSupported()) {
      toast({
        title: t("Push is not supported here", "push እዚህ አይደገፍም", "Push asitti hin deggeramu"),
        description: t("Use a modern browser over HTTPS, or install the app on iOS first.", "በHTTPS ላይ ዘመናዊ አሳሽ ይጠቀሙ፣ ወይም መጀመሪያ መተግበሪያውን በiOS ላይ ይጫኑ።", "Browser ammayyaa HTTPS irratti fayyadami, ykn dura appii iOS irratti fe'i."),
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
        title: t("Push enabled on this device", "በዚህ መሣሪያ ላይ push ተካፍቷል", "Meeshaa kana irratti push banameera"),
        description: t("You will receive order alerts even when the dashboard is closed.", "ዳሽቦርዱ ተዘግቶ ሳለም የትዕዛዝ ማሳወቂያዎችን ይቀበላሉ።", "Daashboordiin cufaa jiraannoo illee beeksisawwan ajajaa ni argatta."),
        type: "success",
      });
    } catch (error) {
      console.error("Failed to enable push", error);
      await refreshPushState();
      toast({
        title: t("Could not enable push", "ማሳወቂያን ማንቃት አልተቻለም", "Push banuu hin dandeenye"),
        description: tryAgainMessage,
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
        title: t("Push disabled on this device", "በዚህ መሣሪያ ላይ push ተሰናክሏል", "Meeshaa kana irratti push dhaameera"),
        type: "success",
      });
    } catch (error) {
      console.error("Failed to disable push", error);
      toast({
        title: t("Could not disable push", "ማሳወቂያን ማጥፋት አልተቻለም", "Push dhaamsuu hin dandeenye"),
        description: tryAgainMessage,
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
      className="min-h-11"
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
          {t("Notifications", "ማሳወቂያዎች", "Beeksisawwan")}
        </h1>
        <p className="text-xs text-on-surface-muted font-medium mt-1">
          {unreadCount > 0
            ? `${unreadCount} ${t("unread", "ያልተነበበ", "hin dubbatamne")} ${t(
                unreadCount !== 1 ? "notifications" : "notification",
                unreadCount !== 1 ? "ማሳወቂያዎች" : "ማሳወቂያ",
                unreadCount !== 1 ? "beeksisawwan" : "beeksisa",
              )}`
            : t("You're all caught up", "ሁሉንም ተከታትለዋል", "Hundi isin bira ga'eera")}
        </p>
      </div>

      <div
        role="tablist"
        aria-label={t(
          "Notification sections",
          "የማሳወቂያ ክፍሎች",
          "Kutaalee beeksisaa",
        )}
        className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {NOTIFICATION_TABS.map((tab, index) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          const badge =
            tab.id === "inbox"
              ? unreadCount
              : tab.id === "deliveries"
                ? (eventsQuery.data?.totalCount ?? 0)
                : 0;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              id={`notifications-tab-${tab.id}`}
              aria-selected={active}
              aria-controls={`notifications-panel-${tab.id}`}
              tabIndex={active ? 0 : -1}
              onClick={() => setActiveTab(tab.id)}
              onKeyDown={(event) => handleTabKeyDown(event, index)}
              className={`inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl border px-3.5 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 ${
                active
                  ? "border-primary bg-primary text-on-primary"
                  : "border-outline-variant/60 bg-surface-container-lowest text-on-surface-muted hover:bg-surface-container hover:text-on-surface"
              }`}
            >
              <Icon className="h-3.5 w-3.5" aria-hidden="true" />
              {t(...tab.label)}
              {badge > 0 && (
                <span
                  className={`inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1 text-[10px] font-bold tabular-nums ${
                    active
                      ? "bg-on-primary/20 text-on-primary"
                      : "bg-surface-container-high text-on-surface-muted"
                  }`}
                >
                  {badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {activeTab === "inbox" && (
        <div
          role="tabpanel"
          id="notifications-panel-inbox"
          aria-labelledby="notifications-tab-inbox"
          className="space-y-4"
        >
      {/* ─── In-app notifications ─────────────────────────────────── */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setUnreadOnly((value) => !value)}
          className={`min-h-11 rounded-xl px-3 text-xs font-semibold transition-colors ${
            unreadOnly
              ? "bg-primary text-on-primary"
              : "bg-surface-container-lowest border border-outline-variant/50 text-on-surface-muted hover:bg-surface-container"
          }`}
        >
          {t("Unread only", "ያልተነበቡ ብቻ", "Kan hin dubbatamne qofa")}
        </button>

        <span className="w-px h-5 bg-outline-variant/40 mx-1 hidden sm:block" />

        <button
          type="button"
          onClick={() => setTypeFilter("ALL")}
          className={`min-h-11 rounded-xl px-3 text-xs font-semibold transition-colors ${
            typeFilter === "ALL"
              ? "bg-primary text-on-primary"
              : "bg-surface-container-lowest border border-outline-variant/50 text-on-surface-muted hover:bg-surface-container"
          }`}
        >
          {t("All", "ሁሉም", "Hunda")}
        </button>

        {FILTER_TYPES.map((type) => (
          <button
            key={type}
            type="button"
            onClick={() => setTypeFilter(type)}
            className={`min-h-11 rounded-xl px-3 text-xs font-semibold transition-colors ${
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
            {t("In-app notifications", "በመተግበሪያ ውስጥ ማሳወቂያዎች", "Beeksisawwan appii keessatti")}
          </div>

          {unreadCount > 0 && (
            <button
              type="button"
              onClick={markAllRead}
              className="flex min-h-11 items-center gap-1.5 rounded-xl border border-success/30 px-3 text-xs font-semibold text-success transition-colors hover:bg-success-container"
            >
              <CheckCheck className="w-3.5 h-3.5" />
              {t("Mark all as read", "ሁሉንም እንደተነበበ ምልክት አድርግ", "Hunda akka dubbatameetti mallattoo godhi")}
            </button>
          )}
        </div>

        {isLoading && (
          <div className="flex items-center justify-center gap-2 py-16 text-sm text-on-surface-faint">
            <LoadingSpinner size="sm" label={t("Loading notifications…", "ማሳወቂያዎችን በመጫን ላይ…", "Beeksisawwan fe'aa jira…")} />
            {t("Loading notifications…", "ማሳወቂያዎችን በመጫን ላይ…", "Beeksisawwan fe'aa jira…")}
          </div>
        )}

        {isError && !isLoading && (
          <ErrorState
            title={t("Failed to load notifications", "ማሳወቂያዎችን መጫን አልተሳካም", "Beeksisawwan fe'uu hin milkoofne")}
            description={t("Please try again in a moment.", "እባክዎ ትንሽ ቆይተው እንደገና ይሞክሩ።", "Maaloo daqiiqaa muraasa booda irra deebi'ii yaali.")}
            onRetry={() => refetch()}
            className="py-6"
          />
        )}

        {!isLoading && !isError && notifications.length === 0 && (
          <EmptyState
            icon={<Bell className="w-7 h-7" />}
            title={t("No notifications yet", "እስካሁን ማሳወቂያ የለም", "Ammaaf beeksisni hin jiru")}
            description={t("Paid orders, payment reviews and order updates will appear here.", "የተከፈሉ ትዕዛዞች፣ የክፍያ ግምገማዎች እና የትዕዛዝ ዝማኔዎች እዚህ ይታያሉ።", "Ajajawwan kaffalaman, gamaggamawwan kaffaltii fi haaromsawwan ajajaa asitti mul'atu.")}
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
                      : "bg-info-container/35"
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
                      className="flex min-h-11 shrink-0 items-center gap-1.5 rounded-xl border border-outline-variant/50 px-3 text-[11px] font-semibold text-on-surface-muted transition-colors hover:bg-surface-container-high hover:text-on-surface"
                    >
                      <Mail className="w-3.5 h-3.5" />
                      {t("Mark read", "እንደተነበበ ምልክት አድርግ", "Akka dubbatame mallattoo godhi")}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
        </div>
      )}

      {activeTab === "deliveries" && (
        <div
          role="tabpanel"
          id="notifications-panel-deliveries"
          aria-labelledby="notifications-tab-deliveries"
        >
      {/* ─── Outbox deliveries ────────────────────────────────────── */}
      <section className="bg-surface-container-lowest border border-outline-variant/50 rounded-2xl shadow-xs overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 border-b border-outline-variant/40">
          <div className="flex items-center gap-2 text-sm font-semibold text-on-surface">
            <Send className="w-4 h-4 text-on-surface-faint" />
            {t("Recent deliveries", "የቅርብ ማድረሻዎች", "Ergaawwan dhiyoo")}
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
              aria-label={t("Filter by channel", "በቻናል አጥር", "Chaanaaliin filtari")}
              className="min-h-11 rounded-xl border border-outline-variant/60 bg-surface-container-lowest px-3 text-xs text-on-surface focus:border-primary focus:outline-none"
            >
              <option value="ALL">{t("All channels", "ሁሉም ቻናሎች", "Chaanaalota Hunda")}</option>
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
              aria-label={t("Filter by delivery status", "በማድረሻ ሁኔታ አጥር", "Haala ergaatiin filtari")}
              className="min-h-11 rounded-xl border border-outline-variant/60 bg-surface-container-lowest px-3 text-xs text-on-surface focus:border-primary focus:outline-none"
            >
              <option value="ALL">{t("All statuses", "ሁሉም ሁኔታዎች", "Haalota Hunda")}</option>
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
              className="flex h-11 w-11 items-center justify-center rounded-xl border border-outline-variant/50 text-on-surface-muted transition-colors hover:bg-surface-container hover:text-on-surface"
              aria-label={t("Refresh", "አድስ", "Haaromsi")}
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${eventsQuery.isFetching ? "animate-spin" : ""}`}
              />
            </button>
          </div>
        </div>

        {eventsQuery.isLoading && (
          <div className="flex items-center justify-center gap-2 py-12 text-sm text-on-surface-faint">
            <LoadingSpinner size="sm" label={t("Loading deliveries…", "ማድረሻዎችን በመጫን ላይ…", "Ergaawwan fe'aa jira…")} />
            {t("Loading deliveries…", "ማድረሻዎችን በመጫን ላይ…", "Ergaawwan fe'aa jira…")}
          </div>
        )}

        {eventsQuery.isError && !eventsQuery.isLoading && (
          <ErrorState
            title={t("Failed to load deliveries", "ማድረሻዎችን መጫን አልተሳካም", "Ergaawwan fe'uu hin milkoofne")}
            description={t("Please try again in a moment.", "እባክዎ ትንሽ ቆይተው እንደገና ይሞክሩ።", "Maaloo daqiiqaa muraasa booda irra deebi'ii yaali.")}
            onRetry={() => eventsQuery.refetch()}
            className="py-6"
          />
        )}

        {!eventsQuery.isLoading && !eventsQuery.isError && events.length === 0 && (
          <EmptyState
            icon={<Send className="w-7 h-7" />}
            title={t("No notifications sent yet", "እስካሁን ማሳወቂያ አልተላከም", "Ammaaf beeksisni hin ergamne")}
            description={t("Paid orders, review alerts and tests will show their Telegram, SMS and push delivery status here.", "የተከፈሉ ትዕዛዞች፣ የግምገማ ማሳወቂያዎች እና ሙከራዎች የቴሌግራም፣ SMS እና push ማድረሻ ሁኔታቸውን እዚህ ያሳያሉ።", "Ajajawwan kaffalaman, beeksisawwan gamaggamaa fi qormaanni haala ergaa Telegram, SMS fi push isaanii asitti agarsiisu.")}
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
                              {t("attempts", "ሙከራዎች", "yaaliiwwan")}: {delivery.attempts}
                            </span>
                            {delivery.target && (
                              <span className="font-mono text-[10px] text-on-surface-faint break-all">
                                {delivery.target}
                              </span>
                            )}
                            {delivery.status === "PENDING" && delivery.nextAttemptAt && (
                              <span className="text-on-surface-faint">
                                {t("next try", "ቀጣይ ሙከራ", "yaalii itti aanu")}: {formatDateTime(delivery.nextAttemptAt)}
                              </span>
                            )}
                            {delivery.sentAt && (
                              <span className="text-on-surface-faint">
                                {t("sent", "ተልኳል", "ergameera")}: {formatDateTime(delivery.sentAt)}
                              </span>
                            )}
                            {delivery.deliveredAt && (
                              <span className="text-success">
                                {t("delivered", "ተደርሷል", "ga'eera")}: {formatDateTime(delivery.deliveredAt)}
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
                                className="ml-auto inline-flex min-h-11 items-center gap-1 rounded-lg border border-outline-variant/60 px-3 text-[10px] font-semibold text-on-surface-muted transition-colors hover:bg-surface-container hover:text-on-surface disabled:opacity-50"
                              >
                                <RefreshCw
                                  className={`w-3 h-3 ${busyAction === `retry:${delivery.id}` ? "animate-spin" : ""}`}
                                />
                                {t("Retry", "እንደገና ሞክር", "Irra Deebi'i Yaali")}
                              </button>
                            )}
                          </div>
                          {delivery.lastError && (
                            <p className="mt-1.5 flex items-start gap-1.5 rounded-lg bg-danger-container border border-danger/30 text-on-danger-container px-2 py-1.5 break-words">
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
        </div>
      )}

      {activeTab === "channels" && (
        <div
          role="tabpanel"
          id="notifications-panel-channels"
          aria-labelledby="notifications-tab-channels"
        >
      {/* ─── Channels ─────────────────────────────────────────────── */}
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold text-on-surface">
              {t("Delivery channels", "የማድረሻ ቻናሎች", "Chaanaalota geessuu")}
            </h2>
            <p className="text-[11px] text-on-surface-faint">
              {selectedBranch
                ? `${t("Branch", "ቅርንጫፍ", "Damee")}: ${t(
                    selectedBranch.name,
                    selectedBranch.nameAm,
                    selectedBranch.nameOm,
                  )}`
                : t("Select a branch to send test notifications.", "የሙከራ ማሳወቂያዎችን ለመላክ ቅርንጫፍ ይምረጡ።", "Beeksisawwan qormaataa erguuf damee filadhu.")}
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
                className="min-h-11 rounded-xl border border-outline-variant/60 bg-surface-container-lowest px-3 text-[11px] font-semibold text-on-surface focus:border-primary focus:outline-none"
              >
                <option value="en">{LOCALE_LABELS.en}</option>
                <option value="am">{LOCALE_LABELS.am}</option>
                <option value="om">{LOCALE_LABELS.om}</option>
              </select>
            </div>
          </div>
          {statusQuery.isFetching && (
            <LoadingSpinner size="sm" label={t("Refreshing status", "ሁኔታን በማደስ ላይ", "Haala haaromsaa jira")} />
          )}
        </div>

        {statusQuery.isError && !status && (
          <ErrorState
            title={t("Failed to load channel status", "የቻናል ሁኔታ መጫን አልተሳካም", "Haala chaanaalii fe'uu hin milkoofne")}
            description={t("Please try again in a moment.", "እባክዎ ትንሽ ቆይተው እንደገና ይሞክሩ።", "Maaloo daqiiqaa muraasa booda irra deebi'ii yaali.")}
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
                      {t("Dashboard (live)", "ዳሽቦርድ (ቀጥታ)", "Daashboordii ( kallattiin )")}
                    </p>
                    <p className="text-[11px] text-on-surface-faint">
                      {t("SSE with replay", "SSE ከድጋሚ ማጫወት ጋር", "SSE deebi'ee taphachiisuun waliin")}
                    </p>
                  </div>
                </div>
                <span
                  className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full border ${
                    status.sse.connectedClients > 0
                      ? BADGE_SUCCESS
                      : BADGE_NEUTRAL
                  }`}
                >
                  {status.sse.connectedClients} {t("clients", "ደንበኞች", "maamiltoota")}
                </span>
              </div>
              <p className="text-[11px] text-on-surface-muted leading-relaxed">
                {t("Staff who are logged in see alerts instantly. Missed events replay on reconnect.", "የገቡ ሰራተኞች ማሳወቂያዎችን ወዲያውኑ ያያሉ። ያመለጡ ክስተቶች እንደገና ሲገናኙ ይታደሳሉ።", "Hojjettoonni seenan beeksisawwan battaluma ni ilaalu. Ta'oonni darban yeroo irra deebi'anii wal qunnaman ni irra deebi'amu.")}
              </p>
              <div className="flex items-center gap-2 mt-auto">
                {renderTestButton("SSE", t("Send test", "ሙከራ ላክ", "Qormaata Ergi"))}
              </div>
            </div>

            {/* Telegram owner */}
            <div className={cardClass}>
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2">
                  <MessageCircle className="w-4 h-4 text-on-surface-faint" />
                  <div>
                    <p className="text-xs font-bold text-on-surface">
                      {t("Telegram owner DM", "የቴሌግራም የባለቤት መልእክት", "Ergaa Telegram Abbaa Qabeenyaa")}
                    </p>
                    <p className="text-[11px] text-on-surface-faint">
                      {status.telegram.botUsername
                        ? `@${status.telegram.botUsername}`
                        : t("Owner alerts", "የባለቤት ማሳወቂያዎች", "Beeksisawwan Abbaa Qabeenyaa")}
                    </p>
                  </div>
                </div>
                <span
                  className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full border ${
                    status.telegram.configured && status.telegram.ownerPaired
                      ? BADGE_SUCCESS
                      : status.telegram.configured
                        ? BADGE_WARNING
                        : BADGE_NEUTRAL
                  }`}
                >
                  {!status.telegram.configured
                    ? t("Not configured", "አልተዋቀረም", "Hin qindaa'in")
                    : status.telegram.ownerPaired
                      ? t("Paired", "ተጣምሯል", "Cimtameera")
                      : t("Not paired", "አልተጣመረም", "Hin cimtu")}
                </span>
              </div>
              <div className="text-[11px] text-on-surface-muted space-y-1">
                {!status.telegram.configured && (
                  <p>{t("Set TELEGRAM_BOT_TOKEN and TELEGRAM_WEBHOOK_SECRET on the server.", "በአገልጋዩ TELEGRAM_BOT_TOKEN እና TELEGRAM_WEBHOOK_SECRET ያዘጋጁ።", "Sarvara irratti TELEGRAM_BOT_TOKEN fi TELEGRAM_WEBHOOK_SECRET qindi.")}</p>
                )}
                {status.telegram.configured && !status.telegram.ownerPaired && (
                  <p>{t("Generate an owner pairing code in Settings → Telegram pairing.", "በቅንብሮች → ቴሌግራም ጥምረት ውስጥ የባለቤት ጥንድ ኮድ ፍጠር።", "Qindaa'ina → Telegram cimtuu keessatti koodii cimtuu abbaa qabeenyaa uumi.")}</p>
                )}
                {status.telegram.ownerPaired && (
                  <p>
                    {status.telegram.ownerChatCount} {t("owner chat(s) linked", "የባለቤት ውይይት(ዎች) ተገናኝተዋል", "chat abbaa qabeenyaa(qni) walqunnamaniiru")}
                  </p>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2 mt-auto">
                {renderTestButton("TELEGRAM_OWNER", t("Send test", "ሙከራ ላክ", "Qormaata Ergi"))}
                <Link
                  href="/admin/settings#telegram-pairing"
                  className="inline-flex min-h-11 items-center gap-1 text-[11px] font-semibold text-primary hover:underline"
                >
                  {t("Pairing", "ጥምረት", "Cimtuu")}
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
                      {t("Telegram branch group", "የቴሌግራም ቅርንጫፍ ቡድን", "Garee Telegram Damee")}
                    </p>
                    <p className="text-[11px] text-on-surface-faint">
                      {selectedBranch
                        ? t(
                            selectedBranch.name,
                            selectedBranch.nameAm,
                            selectedBranch.nameOm,
                          )
                        : t("Select a branch", "ቅርንጫፍ ይምረጡ", "Damee filadhu")}
                    </p>
                  </div>
                </div>
                <span
                  className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full border ${
                    status.telegram.configured && status.telegram.branchGroupPaired
                      ? BADGE_SUCCESS
                      : status.telegram.configured
                        ? BADGE_WARNING
                        : BADGE_NEUTRAL
                  }`}
                >
                  {!status.telegram.configured
                    ? t("Not configured", "አልተዋቀረም", "Hin qindaa'in")
                    : status.telegram.branchGroupPaired
                      ? t("Paired", "ተጣምሯል", "Cimtameera")
                      : t("Not paired", "አልተጣመረም", "Hin cimtu")}
                </span>
              </div>
              <div className="text-[11px] text-on-surface-muted space-y-1">
                {status.telegram.branchGroupPaired && status.telegram.branchGroupId ? (
                  <p className="font-mono text-[10px] break-all">
                    {t("Group", "ቡድን", "Garee")}: {status.telegram.branchGroupId}
                  </p>
                ) : (
                  <p>
                    {!selectedBranch
                      ? t("Pick a branch in the header to see or pair its group.", "ቡድኑን ለማየት ወይም ለማጣመር በአርዕስቱ ውስጥ ቅርንጫፍ ይምረጡ።", "Garee isaa ilaaluu ykn cimtuuf mata duree keessatti damee filadhu.")
                      : t("Add the bot to the branch group, then send /start <code> inside the group.", "ቦቱን ወደ ቅርንጫፉ ቡድን ጨምር፣ ከዚያ /start <code> በቡድኑ ውስጥ ላክ።", "Boochii gara garee dameetti dabali, sana booda /start <code> garee keessatti ergi.")}
                  </p>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2 mt-auto">
                {renderTestButton("TELEGRAM_BRANCH", t("Send test", "ሙከራ ላክ", "Qormaata Ergi"))}
                <Link
                  href="/admin/settings#telegram-pairing"
                  className="inline-flex min-h-11 items-center gap-1 text-[11px] font-semibold text-primary hover:underline"
                >
                  {t("Pairing", "ጥምረት", "Cimtuu")}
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
                      {t("Web Push", "የድር ማሳወቂያ", "Web Push")}
                    </p>
                    <p className="text-[11px] text-on-surface-faint">
                      {status.push.activeSubscriptions} {t("device(s)", "መሣሪያ(ዎች)", "meeshaa(wwan)")}
                      {status.push.mySubscriptions > 0
                        ? ` · ${status.push.mySubscriptions} ${t("yours", "የእርስዎ", "keessan")}`
                        : ""}
                    </p>
                  </div>
                </div>
                <span
                  className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full border ${
                    !status.push.configured
                      ? BADGE_NEUTRAL
                      : pushState === "subscribed"
                        ? BADGE_SUCCESS
                        : pushState === "denied"
                          ? BADGE_DANGER
                          : BADGE_WARNING
                  }`}
                >
                  {!status.push.configured
                    ? t("Not configured", "አልተዋቀረም", "Hin qindaa'in")
                    : pushState === "subscribed"
                      ? t("This device on", "ይህ መሣሪያ በርቷል", "Meeshaan kun banaa jira")
                      : pushState === "denied"
                        ? t("Blocked", "ታግዷል", "Dhorkameera")
                        : t("This device off", "ይህ መሣሪያ ጠፍቷል", "Meeshaan kun cufameera")}
                </span>
              </div>
              <div className="text-[11px] text-on-surface-muted space-y-1">
                {!status.push.configured ? (
                  <p>{t("Add VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY on the server.", "በአገልጋዩ ላይ VAPID_PUBLIC_KEY እና VAPID_PRIVATE_KEY ጨምር።", "Sarvara irratti VAPID_PUBLIC_KEY fi VAPID_PRIVATE_KEY dabali.")}</p>
                ) : iosNeedsInstall ? (
                  <p className="rounded-lg bg-warning-container border border-warning/30 text-on-warning-container px-2.5 py-2">
                    {t("On iPhone/iPad, tap Share → Add to Home Screen, then open the installed app to enable push.", "በiPhone/iPad ላይ Share → Add to Home Screen ን ይንኩ፣ ከዚያ ማሳወቂያን ለማንቃት የተጫነውን መተግበሪያ ይክፈቱ።", "iPhone/iPad irratti Share → Add to Home Screen tuqi, sana booda push banuuf appii fe'ame bani.")}
                  </p>
                ) : pushState === "denied" ? (
                  <p>{t("Notifications are blocked in your browser settings for this site.", "ለዚህ ጣቢያ በአሳሽዎ ቅንብሮች ውስጥ ማሳወቂያዎች ታግደዋል።", "Saitii kanaaf qindaa'ina browser kee keessatti beeksisawwan dhorkamaniiru.")}</p>
                ) : (
                  <p>{t("Enable browser push to get paid-order alerts with the dashboard closed.", "ዳሽቦርዱ ተዘግቶ ሳለ የክፍያ ማሳወቂያዎችን ለማግኘት የአሳሽ ማሳወቂያ ያንቁ።", "Daashboordiin cufaa jiraannoo beeksisa ajaja kaffalamee argachuuf push browserii banii.")}</p>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2 mt-auto">
                {status.push.configured && pushState === "subscribed" ? (
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    className="min-h-11"
                    loading={busyAction === "push:unsubscribe"}
                    disabled={Boolean(busyAction)}
                    onClick={() => void disconnectPush()}
                  >
                    {t("Disable on this device", "በዚህ መሣሪያ ላይ አሰናክል", "Meeshaa kana irratti dhaamsi")}
                  </Button>
                ) : (
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    className="min-h-11"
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
                    {t("Enable on this device", "በዚህ መሣሪያ ላይ አንቃ", "Meeshaa kana irratti bani")}
                  </Button>
                )}
                {renderTestButton("PUSH", t("Send test", "ሙከራ ላክ", "Qormaata Ergi"))}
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
                    status.sms.configured ? BADGE_SUCCESS : BADGE_NEUTRAL
                  }`}
                >
                  {status.sms.configured ? t("Configured", "ተዋቅሯል", "Qindaa'eera") : t("Not configured", "አልተዋቀረም", "Hin qindaa'in")}
                </span>
              </div>
              {!status.sms.configured ? (
                <p className="text-[11px] text-on-surface-muted">
                  {t("Set SMS_PROVIDER=afromessage, AFROMESSAGE_API_KEY and AFROMESSAGE_SENDER_ID on the server.", "በአገልጋዩ SMS_PROVIDER=afromessage, AFROMESSAGE_API_KEY እና AFROMESSAGE_SENDER_ID ያዘጋጁ።", "Sarvara irratti SMS_PROVIDER=afromessage, AFROMESSAGE_API_KEY fi AFROMESSAGE_SENDER_ID qindi.")}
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
                  placeholder={t("Phone number", "የስልክ ቁጥር", "Lakkoofsa bilbilaa")}
                  aria-label={t("Test phone number", "የሙከራ ስልክ ቁጥር", "Lakkoofsa Bilbilaa Qormaataa")}
                  className="min-h-11 w-36 rounded-xl border border-outline-variant/60 bg-surface-container-lowest px-3 text-xs text-on-surface focus:border-primary focus:outline-none"
                />
                {renderTestButton("SMS", t("Send test", "ሙከራ ላክ", "Qormaata Ergi"))}
              </div>
            </div>
          </div>
        )}
      </section>
        </div>
      )}
    </div>
  );
}
