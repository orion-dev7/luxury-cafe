"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  Banknote,
  CheckCircle2,
  Clock,
  Minus,
  Power,
  Receipt,
  ShoppingBag,
  Store,
  TrendingUp,
} from "lucide-react";

import { useBranch } from "@/contexts/BranchContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { adminApi } from "@/lib/api/admin";
import { adminErrorMessage } from "@/lib/adminErrors";
import type { OrderStatus } from "@/types";
import { formatCurrency } from "@/lib/format";
import {
  Skeleton,
  SkeletonKpiRow,
  SkeletonList,
} from "@/components/shared/Skeleton";
import ErrorState from "@/components/shared/ErrorState";
import EmptyState from "@/components/shared/EmptyState";
import SectionTitle from "@/components/shared/SectionTitle";
import StatusBadge from "@/components/shared/StatusBadge";
import Button from "@/components/shared/Button";
import { useToast } from "@/components/shared/Toast";
import OrderAge, { formatMinutesLabel } from "@/components/admin/OrderAge";
import {
  buildAttentionQueue,
  sortLiveOrders,
  type AttentionItem,
} from "@/lib/adminDashboard";
import { orderUrgency } from "@/lib/orderUrgency";
import { nextOrderActions } from "@/lib/orderTransitions";
import {
  itemDisplayName,
  itemOptionSummary,
} from "@/lib/orderDisplay";
import {
  ORDER_STATUS_META,
  ORDER_TYPE_LABELS,
  labelOf,
  statusMetaOf,
} from "@/lib/labels";

function ToggleSwitch({
  checked,
  onChange,
  disabled,
  ariaLabel,
}: {
  checked: boolean;
  onChange: () => void;
  disabled: boolean;
  ariaLabel: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      disabled={disabled}
      onClick={onChange}
      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${
        checked ? "bg-success" : "bg-outline-variant"
      }`}
    >
      <span
        className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
          checked ? "translate-x-6" : "translate-x-1"
        }`}
      />
    </button>
  );
}

function DeltaChip({
  value,
  unit = "%",
  invert = false,
}: {
  value: number | null | undefined;
  unit?: string;
  invert?: boolean;
}) {
  const { t } = useLanguage();
  if (value === null || value === undefined) {
    return (
      <span className="text-[11px] font-medium text-on-surface-faint">
        {t("No prior-day data yet", "የትናንት መረጃ የለም", "Ragaan duraa hin jiru")}
      </span>
    );
  }
  const isUp = value > 0.05;
  const isDown = value < -0.05;
  const good = invert ? isDown : isUp;
  const tone = !isUp && !isDown
    ? "text-on-surface-muted bg-surface-container"
    : good
      ? "text-success bg-success-container"
      : "text-danger bg-danger-container";
  const displayValue = Number.isInteger(value)
    ? Math.abs(value)
    : Math.abs(value).toFixed(1);
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[11px] font-bold tabular-nums ${tone}`}
    >
      {isUp ? (
        <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
      ) : isDown ? (
        <ArrowDownRight className="h-3 w-3" aria-hidden="true" />
      ) : (
        <Minus className="h-3 w-3" aria-hidden="true" />
      )}
      {isUp ? "+" : isDown ? "−" : ""}
      {displayValue}
      {unit}
      <span className="font-medium text-on-surface-faint">
        {t("vs yesterday", "ከትናንት ጋር", "kan duraa waliin")}
      </span>
    </span>
  );
}

export default function AdminDashboardPage() {
  const { selectedBranch, branches, refreshBranches, userRole } = useBranch();
  const { t } = useLanguage();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const isOwner = userRole === "OWNER";
  const [now, setNow] = useState<number>(() => Date.now());

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, []);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ["adminDashboard", selectedBranch?.id],
    queryFn: () => adminApi.getDashboard(),
  });

  const paymentsQuery = useQuery({
    queryKey: ["adminPayments", selectedBranch?.id ?? "all"],
    queryFn: () => adminApi.getPayments(),
    staleTime: 10_000,
  });

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: ["adminDashboard"] });
    queryClient.invalidateQueries({ queryKey: ["adminOrders"] });
    queryClient.invalidateQueries({ queryKey: ["adminOrder"] });
    queryClient.invalidateQueries({ queryKey: ["adminPayments"] });
    queryClient.invalidateQueries({ queryKey: ["adminReports"] });
  };

  const branchMutation = useMutation({
    mutationFn: ({
      id,
      field,
      value,
    }: {
      id: string;
      field: "isOpen" | "isAcceptingOrders";
      value: boolean;
    }) =>
      adminApi.updateBranch(
        id,
        field === "isOpen" ? { isOpen: value } : { isAcceptingOrders: value },
      ),
    onSuccess: async (updated, vars) => {
      await refreshBranches();
      queryClient.invalidateQueries({ queryKey: ["adminDashboard"] });
      queryClient.invalidateQueries({ queryKey: ["adminBranches"] });
      queryClient.invalidateQueries({ queryKey: ["adminSettings"] });
      const tr = t;
      const name = tr(
        updated.name,
        updated.nameAm || updated.name,
        updated.nameOm || updated.name,
      );
      const title =
        vars.field === "isOpen"
          ? vars.value
            ? tr("Branch opened", "ቅርንጫፍ ተከፍቷል", "Dameen banameera")
            : tr("Branch closed", "ቅርንጫፍ ተዘግቷል", "Dameen cufameera")
          : vars.value
            ? tr("Orders are open", "ትዕዛዞች ክፍት ናቸው", "Ajajawwan banaa jiru")
            : tr("Orders paused", "ትዕዛዞች ቆመዋል", "Ajajawwan dhaabatanii jiru");
      const description =
        vars.field === "isOpen"
          ? vars.value
            ? tr(
                `${name} is now visible to customers.`,
                `${name} አሁን ለደንበኞች ይታያል።`,
                `${name} amma maamiltootaaf mul'ata.`,
              )
            : tr(
                `${name} now shows as closed.`,
                `${name} አሁን እንደተዘጋ ይታያል።`,
                `${name} amma cufaa jira jedhee mul'ata.`,
              )
          : vars.value
            ? tr(
                `Customers can place new orders at ${name}.`,
                `ደንበኞች በ${name} አዲስ ትዕዛዝ ማዘዝ ይችላሉ።`,
                `Maamiltoonni ${name} irratti ajaja haaraa kennuu danda'u.`,
              )
            : tr(
                `New orders are paused at ${name}.`,
                `በ${name} አዲስ ትዕዛዞች ቆመዋል።`,
                `${name} irratti ajajawwan haaraan dhaabatanii jiru.`,
              );
      toast({ title, description, type: "success" });
    },
    onError: (err: Error) => {
      toast({
        title: t(
          "Could not update branch",
          "ቅርንጫፉን ማዘመን አልተቻለም",
          "Damee haaromsuu hin dandeenye",
        ),
        description: adminErrorMessage(err, t),
        type: "error",
      });
    },
  });

  const statusMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: OrderStatus }) =>
      adminApi.updateOrderStatus(id, { status }),
    onSuccess: (_result, vars) => {
      invalidateAll();
      toast({
        title: t("Order updated", "ትዕዛዝ ተሻሽሏል", "Ajajni haaromfameera"),
        description: `${t("Status changed to", "ሁኔታ ተቀይሯል ወደ", "Haalli jijjiirame gara")} ${t(...statusMetaOf(ORDER_STATUS_META, vars.status).label)}.`,
        type: "success",
      });
    },
    onError: (err: Error) => {
      toast({
        title: t(
          "Could not update order",
          "ትዕዛዙን ማዘመን አልተቻለም",
          "Ajaja haaromsuu hin dandeenye",
        ),
        description: adminErrorMessage(err, t),
        type: "error",
      });
    },
  });

  const branchName = useMemo(() => {
    const map = new Map(branches.map((b) => [b.id, b]));
    return (branchId: string) => {
      const branch = map.get(branchId);
      if (!branch) return "";
      return t(
        branch.name,
        branch.nameAm || branch.name,
        branch.nameOm || branch.name,
      );
    };
  }, [branches, t]);

  if (isLoading) {
    return (
      <div className="space-y-6">
        <div className="space-y-2">
          <Skeleton radius="md" height={28} width={180} />
          <Skeleton radius="sm" height={12} width={280} />
        </div>
        <SkeletonKpiRow />
        <SkeletonList rows={5} />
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

  const liveOrders = (data.liveOrders ?? data.recentOrders).filter(
    (order) => order.status !== "CANCELLED",
  );
  const sortedLive = sortLiveOrders(liveOrders, now);
  const attention = buildAttentionQueue(
    data.liveOrders ?? data.recentOrders,
    paymentsQuery.data,
    now,
  );

  const orderAttentionCount = attention.filter(
    (item) => item.kind === "stalled_order",
  ).length;
  const paymentAttentionCount = attention.length - orderAttentionCount;

  const comparison = data.comparison;
  const reviewDelta = comparison
    ? data.needsReview - comparison.previous.needsReview
    : undefined;

  const stats = [
    {
      key: "revenue",
      label: t("Today's revenue", "የዛሬ ገቢ", "Galii har'aa"),
      value: formatCurrency(data.todayRevenue),
      icon: <Banknote className="w-5 h-5" />,
      iconClass: "bg-primary-container/60 text-primary",
      delta: comparison?.delta.revenuePct,
      deltaUnit: "%",
      invert: false,
      hint: t("Paid orders only", "የተከፈሉ ትዕዛዞች ብቻ", "Ajajawwan kaffalaman qofa"),
    },
    {
      key: "orders",
      label: t("Today's paid orders", "የዛሬ የተከፈሉ ትዕዛዞች", "Ajajawwan har'aa kaffalaman"),
      value: String(data.todayOrders),
      icon: <ShoppingBag className="w-5 h-5" />,
      iconClass: "bg-info-container/60 text-info",
      delta: comparison?.delta.orderCountPct,
      deltaUnit: "%",
      invert: false,
      hint: t("Paid & in-progress", "የተከፈሉ እና በሂደት ላይ", "Kaffalamanii fi adeemsa keessa jiru"),
    },
    {
      key: "avg",
      label: t("Average ticket", "አማካይ ትዕዛዝ", "Ajaja giddugaleessaa"),
      value: formatCurrency(data.avgOrder),
      icon: <TrendingUp className="w-5 h-5" />,
      iconClass: "bg-success-container/60 text-success",
      delta: comparison?.delta.avgOrderPct,
      deltaUnit: "%",
      invert: false,
      hint: t("Today", "ዛሬ", "Har'a"),
    },
    {
      key: "review",
      label: t("Payments to review", "የሚገመገሙ ክፍያዎች", "Kaffaltiiwwan gamaggamuu qaban"),
      value: String(data.needsReview),
      icon: <Receipt className="w-5 h-5" />,
      iconClass: "bg-warning-container/70 text-warning",
      delta: comparison ? reviewDelta : undefined,
      deltaUnit: "",
      invert: true,
      hint: t("Approve or reject before the kitchen", "ኩሽና ከመድረሳቸው በፊት አጽድቅ ወይም አትቀበል", "Osoon gara kushinaa hin geenye mirkaneessi ykn kufi"),
    },
  ];

  const attentionItemCopy = (item: AttentionItem) => {
    if (item.kind === "stalled_order") {
      const meta = statusMetaOf(ORDER_STATUS_META, item.order.status);
      return {
        label: `${t("Stalled in", "ተቆምዷል በ", "Keessatti dhaabateera")} ${t(...meta.label)} · ${formatMinutesLabel(item.stageMinutes, t)}`,
        detail: t("Order needs to move to the next stage.", "ትዕዛዙ ወደ ቀጣዩ ደረጃ መሄድ አለበት።", "Ajajni sadarka itti aanutti darbuu qaba."),
      };
    }
    if (item.kind === "payment_review") {
      return {
        label: `${t("Payment waiting for review", "ክፍያ በግምገማ በመጠበቅ ላይ", "Kaffaltiin gamaggama eegaa jira")} · ${formatMinutesLabel(item.stageMinutes, t)}`,
        detail:
          item.attempt?.reason ||
          t("Check the transfer against the expected account.", "ዝውውሩን ከተጠበቀው መለያ ጋር ያመሳስሉ።", "Dabarsa herrega eegame waliin madaali."),
      };
    }
    return {
      label:
        item.order.paymentStatus === "NEEDS_PROOF"
          ? `${t("Waiting for new payment proof", "አዲስ የክፍያ ማስረጃ በመጠበቅ ላይ", "Ragaa kaffaltii haaraa eegaa jira")} · ${formatMinutesLabel(item.stageMinutes, t)}`
          : `${t("Verify.ET could not confirm this payment", "Verify.ET ይህን ክፍያ ማረጋገጥ አልቻለም", "Verify.ET kaffaltii kana mirkaneessuu hin dandeenye")} · ${formatMinutesLabel(item.stageMinutes, t)}`,
      detail:
        item.attempt?.reason ||
        t("The customer may need to submit a new reference.", "ደንበኛው አዲስ ማጣቀሻ ማስገባት ሊያስፈልገው ይችላል።", "Maamilli wabii haaraa galchuu barbaachisuu danda'a."),
    };
  };

  return (
    <div className="space-y-6">
      <SectionTitle
        as="h1"
        eyebrow={t("Today", "ዛሬ", "Har'a")}
        title={t("Command center", "የትዕዛዝ ማዕከል", "Giddu-gala Ajajaa")}
        subtitle={
          branch
            ? `${t(
                branch.name,
                branch.nameAm || branch.name,
                branch.nameOm || branch.name,
              )} · ${t(
                "Live overview of orders, payments and the branch",
                "የትዕዛዞች፣ የክፍያዎች እና የቅርንጫፉ ቀጥታ እይታ",
                "Ilaalcha kallattii ajajawwan, kaffaltiiwwan fi damee",
              )}`
            : `${t("All branches", "ሁሉም ቅርንጫፎች", "Dameewwan hunda")} · ${data.branchCount} ${t(
                "branches",
                "ቅርንጫፎች",
                "dameewwan",
              )}`
        }
      />

      {/* Branch open / accepting-orders switches (owners) */}
      {isOwner && toggleBranches.length > 0 && (
        <section className="rounded-2xl border border-outline-variant/40 bg-surface-container-lowest p-4 shadow-xs sm:p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Power className="h-4 w-4 text-on-surface-faint" aria-hidden="true" />
              <div>
                <h2 className="text-sm font-bold text-on-surface">
                  {t("Branch status", "የቅርንጫፍ ሁኔታ", "Haala Damee")}
                </h2>
                <p className="text-[11px] text-on-surface-muted">
                  {t(
                    "Two switches: whether the branch is open, and whether it accepts new orders.",
                    "ሁለት መቀየሪያዎች፦ ቅርንጫፉ ክፍት መሆኑ እና አዲስ ትዕዛዞችን መቀበሉ።",
                    "Jijjiirtoonni lama: dameen banaa ta'uu isaa fi ajaja haaraa fudhachuu isaa.",
                  )}
                </p>
              </div>
            </div>
            {branchClosed && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-warning-container px-2.5 py-1 text-[11px] font-bold text-on-warning-container">
                <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                {t("Orders blocked", "ትዕዛዞች ታግደዋል", "Ajajawwan dhorkamaniiru")}
              </span>
            )}
          </div>

          <div className="grid gap-3 lg:grid-cols-2">
            {toggleBranches.map((b) => {
              const pendingField =
                branchMutation.isPending && branchMutation.variables?.id === b.id
                  ? branchMutation.variables?.field
                  : null;
              const name = t(
                b.name,
                b.nameAm || b.name,
                b.nameOm || b.name,
              );
              return (
                <div
                  key={b.id}
                  className="rounded-xl border border-outline-variant/50 bg-surface-container/30 p-3.5 space-y-3"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <Store className="h-4 w-4 shrink-0 text-on-surface-faint" aria-hidden="true" />
                    <p className="truncate text-xs font-bold text-on-surface">
                      {name}
                    </p>
                  </div>

                  <div className="grid gap-2 sm:grid-cols-2">
                    <div
                      className={`flex items-start justify-between gap-2 rounded-xl border p-3 ${
                        b.isOpen
                          ? "border-success/25 bg-success-container/30"
                          : "border-warning/30 bg-warning-container/30"
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-on-surface">
                          {b.isOpen
                            ? t("Branch open", "ቅርንጫፍ ክፍት", "Dameen banaa")
                            : t("Branch closed", "ቅርንጫፍ ዝግ", "Dameen cufaa")}
                        </p>
                        <p className="mt-0.5 text-[11px] leading-snug text-on-surface-muted">
                          {b.isOpen
                            ? t(
                                "Customers can browse the menu.",
                                "ደንበኞች ምናሌውን ማየት ይችላሉ።",
                                "Maamiltoonni menyuu ilaaluu danda'u.",
                              )
                            : t(
                                "The menu shows as closed to customers.",
                                "ምናሌው ለደንበኞች ዝግ ሆኖ ይታያል።",
                                "Menyuun maamiltootaaf cufaa jira jedhee mul'ata.",
                              )}
                        </p>
                      </div>
                      <ToggleSwitch
                        checked={b.isOpen}
                        disabled={branchMutation.isPending}
                        ariaLabel={`${t("Branch open", "ቅርንጫፍ ክፍት", "Dameen banaa")} — ${name}`}
                        onChange={() =>
                          branchMutation.mutate({
                            id: b.id,
                            field: "isOpen",
                            value: !b.isOpen,
                          })
                        }
                      />
                    </div>

                    <div
                      className={`flex items-start justify-between gap-2 rounded-xl border p-3 ${
                        b.isAcceptingOrders
                          ? "border-success/25 bg-success-container/30"
                          : "border-warning/30 bg-warning-container/30"
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-on-surface">
                          {b.isAcceptingOrders
                            ? t("Accepting orders", "ትዕዛዞችን ይቀበላል", "Ajaja fudhataa jira")
                            : t("Orders paused", "ትዕዛዞች ቆመዋል", "Ajajawwan dhaabatanii jiru")}
                        </p>
                        <p className="mt-0.5 text-[11px] leading-snug text-on-surface-muted">
                          {!b.isOpen
                            ? t(
                                "Open the branch to accept orders.",
                                "ትዕዛዞችን ለመቀበል ቅርንጫፉን ይክፈቱ።",
                                "Ajaja fudhachuuf damee bani.",
                              )
                            : b.isAcceptingOrders
                              ? t(
                                  "New orders are coming in.",
                                  "አዲስ ትዕዛዞች እየመጡ ነው።",
                                  "Ajajawwan haaraan dhufaa jiru.",
                                )
                              : t(
                                  "Customers cannot place new orders.",
                                  "ደንበኞች አዲስ ትዕዛዝ ማዘዝ አይችሉም።",
                                  "Maamiltoonni ajaja haaraa kennuu hin danda'an.",
                                )}
                        </p>
                      </div>
                      <ToggleSwitch
                        checked={b.isAcceptingOrders}
                        disabled={branchMutation.isPending}
                        ariaLabel={`${t("Accepting orders", "ትዕዛዞችን ይቀበላል", "Ajaja fudhataa jira")} — ${name}`}
                        onChange={() =>
                          branchMutation.mutate({
                            id: b.id,
                            field: "isAcceptingOrders",
                            value: !b.isAcceptingOrders,
                          })
                        }
                      />
                    </div>
                  </div>
                  {pendingField && (
                    <p className="text-[11px] font-medium text-on-surface-faint">
                      {t("Saving…", "በማስቀመጥ ላይ…", "Olkaa'aa jira…")}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Needs attention */}
      <section className="rounded-2xl border border-outline-variant/40 bg-surface-container-lowest shadow-xs overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-outline-variant/40 px-5 py-4">
          <div className="flex items-center gap-2">
            <span
              className={`flex h-8 w-8 items-center justify-center rounded-xl ${
                attention.length > 0
                  ? "bg-danger-container text-danger"
                  : "bg-success-container text-success"
              }`}
            >
              {attention.length > 0 ? (
                <AlertTriangle className="h-4 w-4" aria-hidden="true" />
              ) : (
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              )}
            </span>
            <div>
              <h2 className="text-sm font-bold text-on-surface">
                {t("Needs attention", "ትኩረት ይፈልጋል", "Xiyyeeffannaa barbaada")}
              </h2>
              <p className="text-[11px] text-on-surface-muted">
                {attention.length > 0
                  ? `${attention.length} ${t(
                      attention.length === 1 ? "item needs action now" : "items need action now",
                      attention.length === 1 ? "ነገር አሁን እርምጃ ይፈልጋል" : "ነገሮች አሁን እርምጃ ይፈልጋሉ",
                      attention.length === 1 ? "wanti tokko amma tarkaanfii barbaada" : "wantoota amma tarkaanfii barbaadan",
                    )}`
                  : t(
                      "All clear — no stalled orders or payments waiting.",
                      "ሁሉም ጥሩ ነው — የቆሙ ትዕዛዞች ወይም የሚጠበቁ ክፍያዎች የለም።",
                      "Hundi gaariidha — ajajawwan dhaabatan ykn kaffaltiiwwan eegaa jiran hin jiru.",
                    )}
              </p>
            </div>
          </div>
          {attention.length > 0 && (
            <div className="flex flex-wrap items-center gap-2">
              {orderAttentionCount > 0 && (
                <Link
                  href="/admin/orders"
                  className="inline-flex min-h-11 items-center rounded-lg px-3 text-xs font-semibold text-primary transition-colors hover:bg-primary-container/50"
                >
                  {t("Open orders", "ትዕዛዞችን ክፈት", "Ajajawwan Bani")}
                </Link>
              )}
              {paymentAttentionCount > 0 && (
                <Link
                  href="/admin/payments"
                  className="inline-flex min-h-11 items-center rounded-lg px-3 text-xs font-semibold text-primary transition-colors hover:bg-primary-container/50"
                >
                  {t("Open payments", "ክፍያዎችን ክፈት", "Kaffaltiiwwan Bani")}
                </Link>
              )}
            </div>
          )}
        </div>

        {attention.length === 0 ? (
          <div className="flex items-center gap-2.5 px-5 py-5 text-xs text-on-surface-muted">
            <span className="h-1.5 w-1.5 rounded-full bg-success" aria-hidden="true" />
            {t(
              "Overdue orders, review payments and Verify.ET failures will appear here first.",
              "ዘግይተው የቆሙ ትዕዛዞች፣ የግምገማ ክፍያዎች እና የVerify.ET አለመሳካቶች በመጀመሪያ እዚህ ይታያሉ።",
              "Ajajawwan turan, kaffaltiiwwan gamaggamaa fi kufaatii Verify.ET duraanuu asitti mul'atu.",
            )}
          </div>
        ) : (
          <div className="space-y-2 p-3 sm:p-4">
            {attention.slice(0, 8).map((item) => {
              const copy = attentionItemCopy(item);
              const danger = item.severity === "danger";
              return (
                <Link
                  key={item.id}
                  href={item.href}
                  className={`group flex items-center gap-3 rounded-xl border px-3.5 py-3 transition-colors ${
                    danger
                      ? "border-danger/30 bg-danger-container/25 hover:border-danger/50"
                      : "border-warning/30 bg-warning-container/25 hover:border-warning/50"
                  }`}
                >
                  <span
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                      danger
                        ? "bg-danger-container text-danger"
                        : "bg-warning-container text-warning"
                    }`}
                  >
                    {item.kind === "stalled_order" ? (
                      <Clock className="h-4 w-4" aria-hidden="true" />
                    ) : item.kind === "payment_review" ? (
                      <Receipt className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <AlertTriangle className="h-4 w-4" aria-hidden="true" />
                    )}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <span className="text-xs font-bold text-on-surface">
                        #{item.order.orderNumber}
                      </span>
                      <span className="truncate text-[11px] font-medium text-on-surface-muted">
                        {item.order.customerName}
                      </span>
                      <span className="ml-auto text-xs font-black tabular-nums text-on-surface">
                        {formatCurrency(item.order.total)}
                      </span>
                    </span>
                    <span className="mt-0.5 block text-[11px] font-semibold text-on-surface">
                      {copy.label}
                    </span>
                    <span className="block truncate text-[11px] text-on-surface-muted">
                      {copy.detail}
                    </span>
                  </span>
                  <ArrowRight
                    className="h-4 w-4 shrink-0 text-on-surface-faint transition-transform group-hover:translate-x-0.5 group-hover:text-primary"
                    aria-hidden="true"
                  />
                </Link>
              );
            })}
            {attention.length > 8 && (
              <p className="px-1 pt-1 text-[11px] font-medium text-on-surface-faint">
                +{attention.length - 8}{" "}
                {t("more items", "ተጨማሪ ነገሮች", "wantoota dabalataa")}
              </p>
            )}
          </div>
        )}
      </section>

      {/* KPI cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {stats.map((stat) => (
          <div
            key={stat.key}
            className="rounded-2xl border border-outline-variant/40 bg-surface-container-lowest p-5 shadow-xs"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-on-surface-muted">
                  {stat.label}
                </p>
                <p className="mt-2 font-display text-[26px] font-semibold leading-none tracking-tight text-on-surface tabular-nums">
                  {stat.value}
                </p>
              </div>
              <span
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${stat.iconClass}`}
              >
                {stat.icon}
              </span>
            </div>
            <div className="mt-3 min-h-5">
              {comparison ? (
                <DeltaChip
                  value={stat.delta}
                  unit={stat.deltaUnit}
                  invert={stat.invert}
                />
              ) : (
                <p className="text-[11px] font-medium text-on-surface-faint">
                  {stat.hint}
                </p>
              )}
            </div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Live orders */}
        <section className="overflow-hidden rounded-2xl border border-outline-variant/40 bg-surface-container-lowest shadow-xs lg:col-span-2">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-outline-variant/40 px-5 py-4">
            <div>
              <h2 className="flex items-center gap-2 text-sm font-bold text-on-surface">
                {t("Live orders", "የቀጥታ ትዕዛዞች", "Ajajawwan kallattii")}
                <span className="inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wider text-success">
                  <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-success" aria-hidden="true" />
                  {t("Live", "ቀጥታ", "Kallattii")}
                </span>
              </h2>
              <p className="mt-0.5 text-[11px] text-on-surface-muted">
                {t(
                  "Paid orders only — one tap moves each order to the next stage.",
                  "የተከፈሉ ትዕዛዞች ብቻ — አንድ ጠቅታ እያንዳንዱን ትዕዛዝ ወደ ቀጣዩ ደረጃ ያሸጋግራል።",
                  "Ajajawwan kaffalaman qofa — tuquun tokko ajaja tokkoon tokkoon isaa sadarka itti aanutti geessa.",
                )}
              </p>
            </div>
            <Link
              href="/admin/orders"
              className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
            >
              {t("View all", "ሁሉንም ተመልከት", "Hunda Ilaali")}
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>

          {sortedLive.length === 0 ? (
            <EmptyState
              icon={<ShoppingBag className="w-7 h-7" />}
              title={t("No active paid orders", "ንቁ የተከፈሉ ትዕዛዞች የለም", "Ajajawwan kaffalaman socho'oo hin jiru")}
              description={t(
                "New verified orders will show up here automatically.",
                "አዲስ የተረጋገጡ ትዕዛዞች በራስ-ሰር እዚህ ይታያሉ።",
                "Ajajawwan mirkaneeffaman haaraan ofumaan asitti mul'atu.",
              )}
              className="py-10"
            />
          ) : (
            <div className="divide-y divide-outline-variant/40">
              {sortedLive.map((order) => {
                const actions = nextOrderActions(order);
                const urgency = orderUrgency(order, now);
                const accent =
                  urgency.level === "overdue"
                    ? "border-l-danger"
                    : urgency.level === "watch"
                      ? "border-l-warning"
                      : "border-l-transparent";
                const itemsSummary = order.items
                  .slice(0, 2)
                  .map((line) => {
                    const opts = itemOptionSummary(line, t);
                    return `${line.quantity}× ${itemDisplayName(line, t)}${opts ? ` (${opts})` : ""}`;
                  })
                  .join(", ");
                return (
                  <div
                    key={order.id}
                    className={`new-order-enter flex flex-wrap items-center gap-3 border-l-2 px-5 py-3.5 transition-colors hover:bg-surface-container/40 ${accent}`}
                  >
                    <Link
                      href={`/admin/orders?order=${order.id}`}
                      className="group min-w-0 flex-1"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold text-on-surface transition-colors group-hover:text-primary">
                          #{order.orderNumber}
                        </span>
                        <StatusBadge
                          tone={statusMetaOf(ORDER_STATUS_META, order.status).tone}
                          size="sm"
                        >
                          {t(...statusMetaOf(ORDER_STATUS_META, order.status).label)}
                        </StatusBadge>
                        <span className="text-[10px] font-bold uppercase tracking-wider text-on-surface-faint">
                          {t(...labelOf(ORDER_TYPE_LABELS, order.orderType))}
                        </span>
                        {!selectedBranch && branchName(order.branchId) && (
                          <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-on-surface-faint">
                            <Store className="h-3 w-3" aria-hidden="true" />
                            {branchName(order.branchId)}
                          </span>
                        )}
                      </div>
                      <p className="mt-1 truncate text-[11px] text-on-surface-muted">
                        {order.customerName}
                        {order.tableNumber
                          ? ` · ${t("Table", "ጠረጴዛ", "Minii")} ${order.tableNumber}`
                          : order.orderType === "DELIVERY" && order.deliveryZoneName
                            ? ` · ${order.deliveryZoneName}`
                            : ""}
                      </p>
                      {itemsSummary && (
                        <p className="mt-0.5 truncate text-[11px] text-on-surface-faint">
                          {itemsSummary}
                          {order.items.length > 2
                            ? ` · +${order.items.length - 2} ${t("more", "ተጨማሪ", "dabalata")}`
                            : ""}
                        </p>
                      )}
                      <div className="mt-1.5">
                        <OrderAge order={order} />
                      </div>
                    </Link>

                    <div className="ml-auto flex shrink-0 items-center gap-2">
                      <span className="text-sm font-black tabular-nums text-on-surface">
                        {formatCurrency(order.total)}
                      </span>
                      {actions[0] && (
                        <Button
                          size="sm" className="min-h-11"
                          variant={actions[0].primary ? "primary" : "secondary"}
                          loading={
                            statusMutation.isPending &&
                            statusMutation.variables?.id === order.id &&
                            statusMutation.variables?.status === actions[0].status
                          }
                          disabled={statusMutation.isPending}
                          onClick={() =>
                            statusMutation.mutate({
                              id: order.id,
                              status: actions[0].status,
                            })
                          }
                        >
                          {t(...actions[0].label)}
                        </Button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Top items */}
        <section className="h-fit overflow-hidden rounded-2xl border border-outline-variant/40 bg-surface-container-lowest shadow-xs">
          <div className="border-b border-outline-variant/40 px-5 py-4">
            <h2 className="text-sm font-bold text-on-surface">
              {t("Top items today", "የዛሬ ከፍተኛ እቃዎች", "Meeshaalee Olii Har'aa")}
            </h2>
            <p className="mt-0.5 text-[11px] text-on-surface-muted">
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
                <li key={item.name} className="flex items-center gap-3 px-5 py-3">
                  <span className="w-5 text-xs font-black text-on-surface-faint tabular-nums">
                    {index + 1}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-xs font-semibold text-on-surface">
                      {t(item.name, item.nameAm, item.nameOm)}
                    </span>
                    <span className="block text-[11px] text-on-surface-faint tabular-nums">
                      {item.quantity} × · {formatCurrency(item.revenue)}
                    </span>
                  </span>
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>
    </div>
  );
}
