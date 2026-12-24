"use client";

import Link from "next/link";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  ArrowRight,
  Banknote,
  ClipboardList,
  Clock,
  FileText,
  Power,
  Settings,
  ShoppingBag,
  Store,
  TrendingUp,
} from "lucide-react";

import { useBranch } from "@/contexts/BranchContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { adminApi } from "@/lib/api/admin";
import type { OrderStatus } from "@/types";
import { formatCurrency, formatDateTime } from "@/lib/format";
import { LoadingSpinner } from "@/components/shared/LoadingSpinner";
import ErrorState from "@/components/shared/ErrorState";
import EmptyState from "@/components/shared/EmptyState";
import { useToast } from "@/components/shared/Toast";
import {
  ORDER_STATUS_LABELS,
  ORDER_TYPE_LABELS,
  labelOf,
} from "@/lib/labels";

const STATUS_STYLES: Record<string, string> = {
  PAID: "bg-sky-50 text-sky-700 border-sky-200",
  PREPARING: "bg-amber-50 text-amber-700 border-amber-200",
  READY: "bg-violet-50 text-violet-700 border-violet-200",
  OUT_FOR_DELIVERY: "bg-indigo-50 text-indigo-700 border-indigo-200",
  COMPLETED: "bg-emerald-50 text-emerald-700 border-emerald-200",
  CANCELLED: "bg-rose-50 text-rose-700 border-rose-200",
};

export default function AdminDashboardPage() {
  const { selectedBranch, branches, refreshBranches, userRole } = useBranch();
  const { t } = useLanguage();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const isOwner = userRole === "OWNER";

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["adminDashboard", selectedBranch?.id],
    queryFn: () => adminApi.getDashboard(),
    refetchInterval: 30_000,
  });

  const acceptingMutation = useMutation({
    mutationFn: ({
      id,
      isAcceptingOrders,
    }: {
      id: string;
      isAcceptingOrders: boolean;
    }) => adminApi.updateBranch(id, { isAcceptingOrders }),
    onSuccess: async (updated) => {
      await refreshBranches();
      queryClient.invalidateQueries({ queryKey: ["adminDashboard"] });
      queryClient.invalidateQueries({ queryKey: ["adminBranches"] });
      queryClient.invalidateQueries({ queryKey: ["adminSettings"] });
      toast({
        title: updated.isAcceptingOrders
          ? t("Orders are open", "ትዕዛዞች ክፍት ናቸው", "Ajajawwan banaa jiru")
          : t("Orders paused", "ትዕዛዞች ቆመዋል", "Ajajawwan dhaabatanii jiru"),
        description: updated.name
          ? `${t(updated.name, updated.nameAm, updated.nameOm)} — ${
              updated.isAcceptingOrders
                ? t("Customers can place new orders.", "ደንበኞች አዲስ ትዕዛዝ ማዘዝ ይችላሉ።", "Maamiltoonni ajaja haaraa kennuu danda'u.")
                : t("Customers cannot place new orders.", "ደንበኞች አዲስ ትዕዛዝ ማዘዝ አይችሉም።", "Maamiltoonni ajaja haaraa kennuu hin danda'an.")
            }`
          : undefined,
        type: "success",
      });
    },
    onError: (err: Error) => {
      toast({
        title: t("Could not update branch", "ቅርንጫፉን ማዘመን አልተቻለም", "Damee haaromsuu hin dandeenye"),
        description: err.message,
        type: "error",
      });
    },
  });

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-24">
        <LoadingSpinner size="lg" label={t("Loading dashboard…", "ዳሽቦርድን በመጫን ላይ…", "Daashboordii fe'aa jira…")} />
      </div>
    );
  }

  if (isError || !data) {
    return (
      <ErrorState
        title={t("Failed to load dashboard", "ዳሽቦርድ መጫን አልተሳካም", "Daashboordii fe'uu hin milkoofne")}
        description={t("Could not fetch today's overview.", "የዛሬውን አጠቃላይ እይታ ማውጣት አልተቻለም።", "Ilaalcha waliigalaa har'aa fiduu hin dandeenye.")}
        onRetry={() => refetch()}
      />
    );
  }

  const branch = data.branch;
  const branchClosed = Boolean(
    branch && (!branch.isOpen || !branch.isAcceptingOrders),
  );
  const toggleBranches = isOwner
    ? branch
      ? [
          {
            id: branch.id,
            name: branch.name,
            nameAm: branch.nameAm,
            nameOm: branch.nameOm,
            isOpen: branch.isOpen,
            isAcceptingOrders: branch.isAcceptingOrders,
          },
        ]
      : branches.map((b) => ({
          id: b.id,
          name: b.name,
          nameAm: b.nameAm,
          nameOm: b.nameOm,
          isOpen: b.isOpen,
          isAcceptingOrders: b.isAcceptingOrders,
        }))
    : [];

  const stats = [
    {
      label: t("Today's Revenue", "የዛሬ ገቢ", "Galii Har'aa"),
      value: formatCurrency(data.todayRevenue),
      icon: <Banknote className="w-5 h-5" />,
      hint: t("Paid orders only", "የተከፈሉ ትዕዛዞች ብቻ", "Ajajawwan kaffalaman qofa"),
    },
    {
      label: t("Today's Orders", "የዛሬ ትዕዛዞች", "Ajajawwan Har'aa"),
      value: String(data.todayOrders),
      icon: <ShoppingBag className="w-5 h-5" />,
      hint: t("Paid & in-progress", "የተከፈሉ እና በሂደት ላይ", "Kaffalamanii fi adeemsa keessa jiru"),
    },
    {
      label: t("Average Order", "አማካይ ትዕዛዝ", "Ajaja Giddugaleessaa"),
      value: formatCurrency(data.avgOrder),
      icon: <TrendingUp className="w-5 h-5" />,
      hint: t("Today", "ዛሬ", "Har'a"),
    },
    {
      label: t("Active Orders", "ንቁ ትዕዛዞች", "Ajajawwan Socho'oo"),
      value: String(data.activeOrders),
      icon: <ClipboardList className="w-5 h-5" />,
      hint: t("In the kitchen or on the way", "በኩሽና ውስጥ ወይም በመንገድ ላይ", "Kushina keessatti ykn karaa irratti"),
    },
  ];

  const quickLinks = [
    { href: "/admin/orders", label: t("Orders", "ትዕዛዞች", "Ajajawwan"), icon: ClipboardList },
    { href: "/admin/payments", label: t("Payments", "ክፍያዎች", "Kaffaltiiwwan"), icon: Banknote },
    { href: "/admin/reports", label: t("Reports", "ሪፖርቶች", "Gabaasawwan"), icon: FileText },
    { href: "/admin/settings", label: t("Settings", "ቅንብሮች", "Qindaa'ina"), icon: Settings },
  ];

  return (
    <div className="space-y-6">
      {/* Page heading */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-on-surface tracking-tight">
            {t("Dashboard", "ዳሽቦርድ", "Daashboordii")}
          </h1>
          <p className="text-xs text-on-surface-muted font-medium mt-1">
            {branch
              ? `${t(branch.name, branch.nameAm, branch.nameOm)} · ${t("Today's overview", "የዛሬ አጠቃላይ እይታ", "Ilaalcha Waliigalaa Har'aa")}`
              : `${t("All Branches", "ሁሉም ቅርንጫፎች", "Dameewwan Hunda")} · ${data.branchCount} ${t(
                  "branches",
                  "ቅርንጫፎች",
                  "dameewwan",
                )}`}
          </p>
        </div>
        <span className="text-[11px] font-semibold text-on-surface-faint inline-flex items-center gap-1.5">
          <Clock className="w-3.5 h-3.5" />
          {t("Auto-refreshes every 30s", "በየ30 ሰከንዱ በራስ-ሰር ይታደሳል", "Sekondii 30 hunda ofumaan haaromsa")}
        </span>
      </div>

      {/* Branch state warnings */}
      {branchClosed && branch && (
        <div className="flex items-start gap-3 rounded-2xl border border-warning/30 bg-warning/10 px-4 py-3">
          <AlertTriangle className="w-4.5 h-4.5 text-warning shrink-0 mt-0.5" />
          <div className="min-w-0 flex-1 text-xs leading-relaxed">
            <p className="font-bold text-on-surface">
              {!branch.isOpen
                ? t("This branch is marked closed.", "ይህ ቅርንጫፍ ዝግ ተብሎ ተምልክቷል።", "Dameen kun cufaa jira jedhamee mallattoo godhameera.")
                : t("This branch is not accepting orders.", "ይህ ቅርንጫፍ ትዕዛዞችን አይቀበልም።", "Dameen kun ajajawwan hin fudhatu.")}
            </p>
            <p className="text-on-surface-muted mt-0.5">
              {!branch.isOpen
                ? t("Open the branch in Settings before customers can order.", "ደንበኞች ከማዘዛቸው በፊት ቅርንጫፉን በቅንብሮች ውስጥ ይክፈቱ።", "Maamiltoonni osoo hin ajajan dura damee qindaa'ina keessatti bani.")
                : t("Toggle accepting orders below to reopen ordering for this branch.", "ለዚህ ቅርንጫፍ ትዕዛዝ እንደገና ለመክፈት ከታች ትዕዛዞችን መቀበል ይቀያይሩ።", "Damee kanaaf ajaja irra deebi'ii banuuf jalaa ajaja fudhachuu jijjiiri.")}
            </p>
          </div>
          <Link
            href="/admin/settings"
            className="shrink-0 text-xs font-semibold text-warning hover:underline"
          >
            {t("Open Settings", "ቅንብሮችን ክፈት", "Qindaa'ina Bani")}
          </Link>
        </div>
      )}

      {/* Accepting-orders toggle (owners) */}
      {isOwner && toggleBranches.length > 0 && (
        <div className="rounded-2xl border border-outline-variant/40 bg-surface-container-lowest p-4 shadow-xs space-y-3">
          <div className="flex items-center gap-2">
            <Power className="w-4 h-4 text-on-surface-faint" />
            <h2 className="text-sm font-bold text-on-surface">
              {t("Accepting orders", "ትዕዛዞችን መቀበል", "Ajaja fudhachuu")}
            </h2>
          </div>
          <div className="divide-y divide-outline-variant/40">
            {toggleBranches.map((b) => {
              const isPending =
                acceptingMutation.isPending &&
                acceptingMutation.variables?.id === b.id;
              const nextValue = !b.isAcceptingOrders;
              return (
                <div
                  key={b.id}
                  className="flex flex-wrap items-center justify-between gap-2 py-2.5 first:pt-0 last:pb-0"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-on-surface">
                      {t(b.name, b.nameAm, b.nameOm)}
                    </p>
                    <p className="text-[11px] text-on-surface-muted mt-0.5">
                      {b.isAcceptingOrders
                        ? t("Customers can place new orders.", "ደንበኞች አዲስ ትዕዛዝ ማዘዝ ይችላሉ።", "Maamiltoonni ajaja haaraa kennuu danda'u.")
                        : t("New orders are paused.", "አዲስ ትዕዛዞች �ቆመዋል።", "Ajajawwan haaraan dhaabatanii jiru.")}
                      {!b.isOpen ? ` · ${t("Branch marked closed", "ቅርንጫፍ ዝግ ተብሎ ተምልክቷል", "Dameen cufaa jira jedhamee mallattoo godhameera")}` : ""}
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={b.isAcceptingOrders}
                    aria-label={`${t("Accepting orders", "ትዕዛዞችን መቀበል", "Ajaja fudhachuu")} — ${t(b.name, b.nameAm, b.nameOm)}`}
                    disabled={isPending}
                    onClick={() =>
                      acceptingMutation.mutate({
                        id: b.id,
                        isAcceptingOrders: nextValue,
                      })
                    }
                    className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${
                      b.isAcceptingOrders ? "bg-success" : "bg-outline-variant"
                    }`}
                  >
                    <span
                      className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                        b.isAcceptingOrders ? "translate-x-6" : "translate-x-1"
                      }`}
                    />
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Action needed */}
      {(data.awaitingPayment > 0 || data.needsReview > 0) && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Link
            href="/admin/payments"
            className="group flex items-center gap-3 rounded-2xl border border-outline-variant/50 bg-surface-container-lowest px-4 py-3.5 hover:border-primary/40 transition-colors"
          >
            <span className="w-9 h-9 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center shrink-0">
              <Clock className="w-4.5 h-4.5" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-bold text-on-surface">
                {data.awaitingPayment}{" "}
                {t(
                  data.awaitingPayment === 1
                    ? "order awaiting payment"
                    : "orders awaiting payment",
                  data.awaitingPayment === 1
                    ? "ትዕዛዝ ክፍያ በመጠበቅ ላይ"
                    : "ትዕዛዞች ክፍያ በመጠበቅ ላይ",
                  data.awaitingPayment === 1
                    ? "ajaja kaffaltii eegaa jira"
                    : "ajajawwan kaffaltii eegaa jiru",
                )}
              </span>
              <span className="block text-[11px] text-on-surface-muted">
                {t("Customers still need to transfer and submit a reference", "ደንበኞች አሁንም ማስተላለፍ እና ማጣቀሻ ማስገባት ይኖርባቸዋል", "Maamiltoonni ammallee dabarsuu fi wabii galchuu qabu")}
              </span>
            </span>
            <ArrowRight className="w-4 h-4 text-on-surface-faint group-hover:text-primary transition-colors shrink-0" />
          </Link>

          <Link
            href="/admin/payments"
            className="group flex items-center gap-3 rounded-2xl border border-outline-variant/50 bg-surface-container-lowest px-4 py-3.5 hover:border-primary/40 transition-colors"
          >
            <span className="w-9 h-9 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center shrink-0">
              <AlertTriangle className="w-4.5 h-4.5" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-bold text-on-surface">
                {data.needsReview}{" "}
                {t(
                  data.needsReview === 1
                    ? "payment needs review"
                    : "payments need review",
                  data.needsReview === 1
                    ? "ክፍያ መመርመር ይፈልጋል"
                    : "ክፍያዎች መመርመር ይፈልጋሉ",
                  data.needsReview === 1
                    ? "kaffaltiin gamaggama barbaada"
                    : "kaffaltiiwwan gamaggama barbaadu",
                )}
              </span>
              <span className="block text-[11px] text-on-surface-muted">
                {t("Approve or reject before they reach the kitchen", "ኩሽና ከመድረሳቸው በፊት አጽድቅ ወይም አትቀበል", "Osoon gara kushinaa hin geenye mirkaneessi ykn kufi")}
              </span>
            </span>
            <ArrowRight className="w-4 h-4 text-on-surface-faint group-hover:text-primary transition-colors shrink-0" />
          </Link>
        </div>
      )}

      {/* Stat cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {stats.map((stat) => (
          <div
            key={stat.label}
            className="rounded-2xl border border-outline-variant/40 bg-surface-container-lowest p-5 shadow-xs"
          >
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold text-on-surface-muted">
                {stat.label}
              </p>
              <span className="w-8 h-8 rounded-xl bg-primary-container/60 text-primary flex items-center justify-center">
                {stat.icon}
              </span>
            </div>
            <p className="text-2xl font-black text-on-surface mt-3 tracking-tight tabular-nums">
              {stat.value}
            </p>
            <p className="text-[11px] text-on-surface-faint font-medium mt-1">
              {stat.hint}
            </p>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Recent paid orders */}
        <div className="lg:col-span-2 rounded-2xl border border-outline-variant/40 bg-surface-container-lowest shadow-xs overflow-hidden">
          <div className="flex items-center justify-between px-5 py-4 border-b border-outline-variant/40">
            <div>
              <h2 className="text-sm font-bold text-on-surface flex items-center gap-2">
                {t("Live Order Feed", "የቀጥታ ትዕዛዝ ፍሰት", "Maddi Ajaja Kallattii")}
                <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-success">
                  <span className="w-1.5 h-1.5 rounded-full bg-success animate-pulse" />
                  {t("Live", "ቀጥታ", "Kallattii")}
                </span>
              </h2>
              <p className="text-[11px] text-on-surface-muted mt-0.5">
                {t("Paid orders only — unpaid drafts never reach the kitchen", "የተከፈሉ ትዕዛዞች ብቻ — ያልተከፈሉ ረቂቆች ወደ ኩሽና አይደርሱም", "Ajajawwan kaffalaman qofa — qorqorroonni hin kaffalamne gonkumaa kushina hin geenyan")}
              </p>
            </div>
            <Link
              href="/admin/orders"
              className="text-xs font-semibold text-primary hover:underline inline-flex items-center gap-1"
            >
              {t("View all", "ሁሉንም ተመልከት", "Hunda Ilaali")}
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          {data.recentOrders.length === 0 ? (
            <EmptyState
              icon={<ShoppingBag className="w-7 h-7" />}
              title={t("No paid orders yet", "እስካሁን የተከፈለ ትዕዛዝ የለም", "Ammaaf ajajni kaffalame hin jiru")}
              description={t("New verified orders will show up here.", "አዲስ የተረጋገጡ ትዕዛዞች እዚህ ይታያሉ።", "Ajajawwan mirkaneeffaman haaraan asitti mul'atu.")}
              className="py-10"
            />
          ) : (
            <div className="divide-y divide-outline-variant/40">
              {data.recentOrders.map((order) => (
                <Link
                  key={order.id}
                  href="/admin/orders"
                  className="flex items-center gap-3 px-5 py-3.5 hover:bg-surface-container transition-colors"
                >
                  <div className="w-9 h-9 rounded-xl bg-surface-container flex items-center justify-center text-on-surface-muted shrink-0">
                    <Store className="w-4 h-4" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-bold text-on-surface truncate">
                      #{order.orderNumber}
                      <span className="ml-2 text-xs font-medium text-on-surface-muted">
                        {order.customerName}
                      </span>
                    </p>
                    <p className="text-[11px] text-on-surface-faint truncate mt-0.5">
                      {t(...labelOf(ORDER_TYPE_LABELS, order.orderType))} ·{" "}
                      {formatDateTime(order.createdAt)}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-sm font-bold text-on-surface tabular-nums">
                      {formatCurrency(order.total)}
                    </p>
                    <span
                      className={`inline-block mt-1 text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full border ${
                        STATUS_STYLES[order.status] ??
                        "bg-surface-container text-on-surface-muted border-outline-variant/50"
                      }`}
                    >
                      {t(
                        ...labelOf(
                          ORDER_STATUS_LABELS,
                          order.status as OrderStatus,
                        ),
                      )}
                    </span>
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>

        {/* Top items + quick links */}
        <div className="space-y-6">
          <div className="rounded-2xl border border-outline-variant/40 bg-surface-container-lowest shadow-xs overflow-hidden">
            <div className="px-5 py-4 border-b border-outline-variant/40">
              <h2 className="text-sm font-bold text-on-surface">
                {t("Top Items Today", "የዛሬ ከፍተኛ እቃዎች", "Meeshaalee Olii Har'aa")}
              </h2>
              <p className="text-[11px] text-on-surface-muted mt-0.5">
                {t("By quantity sold", "በተሸጠ ብዛት", "Baay'ina gurgurameen")}
              </p>
            </div>

            {data.topItems.length === 0 ? (
              <p className="px-5 py-8 text-center text-xs text-on-surface-faint">
                {t("No items sold yet today.", "ዛሬ እስካሁን የተሸጠ እቃ የለም።", "Har'a ammaaf meeshaan gurgurame hin jiru.")}
              </p>
            ) : (
              <ol className="divide-y divide-outline-variant/40">
                {data.topItems.map((item, index) => (
                  <li
                    key={item.name}
                    className="flex items-center gap-3 px-5 py-3"
                  >
                    <span className="w-5 text-xs font-black text-on-surface-faint">
                      {index + 1}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-xs font-semibold text-on-surface truncate">
                        {item.name}
                      </span>
                      <span className="block text-[11px] text-on-surface-faint">
                        <span className="tabular-nums">{item.quantity} × · {formatCurrency(item.revenue)}</span>
                      </span>
                    </span>
                  </li>
                ))}
              </ol>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3">
            {quickLinks.map((link) => {
              const Icon = link.icon;
              return (
                <Link
                  key={link.href}
                  href={link.href}
                  className="flex items-center gap-2.5 rounded-xl border border-outline-variant/50 bg-surface-container-lowest px-3.5 py-3 text-xs font-semibold text-on-surface hover:border-primary/40 hover:bg-surface-container transition-colors"
                >
                  <Icon className="w-4 h-4 text-primary shrink-0" />
                  {link.label}
                </Link>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
