"use client";

import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  BellRing,
  CheckCircle2,
  ChefHat,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Clock,
  Eye,
  LayoutGrid,
  List,
  MapPin,
  Phone,
  RotateCcw,
  Search,
  Store,
  XCircle,
} from "lucide-react";

import { useBranch } from "@/contexts/BranchContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { adminApi } from "@/lib/api/admin";
import type {
  AdminOrder,
  OrderStatus,
  OrderType,
  PaymentStatus,
} from "@/types";
import { formatCurrency, formatDateTime } from "@/lib/format";
import { LoadingSpinner } from "@/components/shared/LoadingSpinner";
import ErrorState from "@/components/shared/ErrorState";
import EmptyState from "@/components/shared/EmptyState";
import Modal from "@/components/shared/Modal";
import Button from "@/components/shared/Button";
import { useToast } from "@/components/shared/Toast";
import { PaymentEvidenceCard } from "@/components/admin/PaymentEvidenceCard";
import {
  ORDER_STATUS_LABELS,
  ORDER_TYPE_LABELS,
  PAYMENT_STATUS_LABELS,
  labelOf,
  type LocalizedLabel,
} from "@/lib/labels";

const PAGE_SIZE = 20;

type ViewMode = "board" | "list";

interface BoardColumn {
  key: string;
  label: LocalizedLabel;
  statuses: OrderStatus[];
  emptyLabel: LocalizedLabel;
}

const BOARD_COLUMNS: BoardColumn[] = [
  {
    key: "new",
    label: ["New", "አዲስ", "Haaraa"],
    statuses: ["PAID"],
    emptyLabel: [
      "No new paid orders",
      "አዲስ የተከፈለ ትዕዛዝ የለም",
      "Ajajni kaffalame haaraan hin jiru",
    ],
  },
  {
    key: "preparing",
    label: ["Preparing", "በዝግጅት ላይ", "Qophaa'aa Jira"],
    statuses: ["PREPARING"],
    emptyLabel: [
      "Nothing is being prepared",
      "በዝግጅት ላይ ያለ ነገር የለም",
      "Wanti qophaa'aa jiru hin jiru",
    ],
  },
  {
    key: "ready",
    label: ["Ready", "ዝግጁ", "Qophaa'eera"],
    statuses: ["READY", "OUT_FOR_DELIVERY"],
    emptyLabel: [
      "No orders ready yet",
      "እስካሁን ዝግጁ ትዕዛዝ የለም",
      "Ammaaf ajajni qophaa'e hin jiru",
    ],
  },
  {
    key: "done",
    label: ["Done", "ተጠናቅቋል", "Xumurameera"],
    statuses: ["COMPLETED"],
    emptyLabel: [
      "Completed orders will appear here",
      "የተጠናቀቁ ትዕዛዞች እዚህ ይታያሉ",
      "Ajajawwan xumuraman asitti mul'atu",
    ],
  },
];

const STATUS_TABS: Array<{ value: OrderStatus | "ALL"; label: LocalizedLabel }> = [
  { value: "ALL", label: ["All", "ሁሉም", "Hunda"] },
  {
    value: "PAID",
    label: ["Paid", "ተከፍሏል", "Kaffalameera"],
  },
  {
    value: "PREPARING",
    label: ["Preparing", "በዝግጅት ላይ", "Qophaa'aa Jira"],
  },
  { value: "READY", label: ["Ready", "ዝግጁ", "Qophaa'eera"] },
  {
    value: "OUT_FOR_DELIVERY",
    label: ["Out for Delivery", "በማድረስ ላይ", "Gara Keessanii Deemaa Jira"],
  },
  {
    value: "COMPLETED",
    label: ["Completed", "ተጠናቅቋል", "Xumurameera"],
  },
  {
    value: "CANCELLED",
    label: ["Cancelled", "ተሰርዟል", "Haqameera"],
  },
];

const STATUS_STYLES: Record<string, string> = {
  PAID: "bg-sky-50 text-sky-700 border-sky-200",
  PREPARING: "bg-amber-50 text-amber-700 border-amber-200",
  READY: "bg-violet-50 text-violet-700 border-violet-200",
  OUT_FOR_DELIVERY: "bg-indigo-50 text-indigo-700 border-indigo-200",
  COMPLETED: "bg-emerald-50 text-emerald-700 border-emerald-200",
  CANCELLED: "bg-rose-50 text-rose-700 border-rose-200",
};

const PAYMENT_STATUS_OPTIONS: PaymentStatus[] = [
  "UNPAID",
  "SUBMITTED",
  "VERIFYING",
  "NEEDS_REVIEW",
  "PAID",
  "FAILED",
  "REFUNDED",
];

const PAYMENT_STYLES: Record<string, string> = {
  PAID: "bg-emerald-50 text-emerald-700 border-emerald-200",
  SUBMITTED: "bg-sky-50 text-sky-700 border-sky-200",
  VERIFYING: "bg-sky-50 text-sky-700 border-sky-200",
  NEEDS_REVIEW: "bg-amber-50 text-amber-700 border-amber-200",
  FAILED: "bg-rose-50 text-rose-700 border-rose-200",
  REFUNDED: "bg-slate-50 text-slate-700 border-slate-200",
  UNPAID: "bg-surface-container text-on-surface-muted border-outline-variant/50",
};

interface TransitionAction {
  status: OrderStatus;
  label: LocalizedLabel;
  primary?: boolean;
}

function nextActions(order: AdminOrder): TransitionAction[] {
  switch (order.status) {
    case "PAID":
      return [
        {
          status: "PREPARING",
          label: ["Start Preparing", "ማዘጋጀት ጀምር", "Qopheessuu Jalqabi"],
          primary: true,
        },
      ];
    case "PREPARING":
      return [
        {
          status: "READY",
          label: ["Mark Ready", "ዝግጁ ብለህ ምልክት አድርግ", "Qophaa'e Jedhii Mallattoo Godhi"],
          primary: true,
        },
      ];
    case "READY":
      return order.orderType === "DELIVERY"
        ? [
            {
              status: "OUT_FOR_DELIVERY",
              label: [
                "Out for Delivery",
                "በማድረስ ላይ",
                "Gara Keessanii Deemaa Jira",
              ],
              primary: true,
            },
          ]
        : [
            {
              status: "COMPLETED",
              label: ["Mark Completed", "ተጠናቅቋል ብለህ ምልክት አድርግ", "Xumurame Jedhii Mallattoo Godhi"],
              primary: true,
            },
          ];
    case "OUT_FOR_DELIVERY":
      return [
        {
          status: "COMPLETED",
          label: ["Mark Delivered", "ተደርሷል ብለህ ምልክት አድርግ", "Ga'e Jedhii Mallattoo Godhi"],
          primary: true,
        },
      ];
    default:
      return [];
  }
}

export default function AdminOrdersPage() {
  const { selectedBranch, branches } = useBranch();
  const { t } = useLanguage();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const [viewMode, setViewMode] = useState<ViewMode>("board");
  const [page, setPage] = useState(1);
  const [statusTab, setStatusTab] = useState<OrderStatus | "ALL">("ALL");
  const [orderType, setOrderType] = useState<OrderType | "ALL">("ALL");
  const [paymentStatus, setPaymentStatus] = useState<PaymentStatus | "ALL">(
    "ALL",
  );
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");

  const [selectedOrderId, setSelectedOrderId] = useState<string | null>(null);
  const [showCancel, setShowCancel] = useState(false);
  const [cancelReason, setCancelReason] = useState("");
  const [showRefund, setShowRefund] = useState(false);
  const [refundNote, setRefundNote] = useState("");
  const [refundAmount, setRefundAmount] = useState("");
  const [refundMethod, setRefundMethod] = useState("");
  const [refundReference, setRefundReference] = useState("");

  const dateRangeInvalid = Boolean(dateFrom && dateTo && dateFrom > dateTo);

  useEffect(() => {
    const timer = setTimeout(() => {
      setSearch(searchInput.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const listQuery = useQuery({
    queryKey: [
      "adminOrders",
      selectedBranch?.id ?? "all",
      page,
      statusTab,
      paymentStatus,
      orderType,
      dateFrom,
      dateTo,
      search,
    ],
    queryFn: () =>
      adminApi.getOrders({
        page,
        limit: PAGE_SIZE,
        status: statusTab === "ALL" ? undefined : statusTab,
        paymentStatus: paymentStatus === "ALL" ? undefined : paymentStatus,
        orderType: orderType === "ALL" ? undefined : orderType,
        from: dateFrom || undefined,
        to: dateTo || undefined,
        search: search || undefined,
      }),
    enabled: viewMode === "list" && !dateRangeInvalid,
    placeholderData: (prev) => prev,
  });

  const boardQuery = useQuery({
    queryKey: [
      "adminOrders",
      "board",
      selectedBranch?.id ?? "all",
      paymentStatus,
      orderType,
      dateFrom,
      dateTo,
      search,
    ],
    queryFn: () =>
      adminApi.getOrders({
        page: 1,
        limit: 100,
        paymentStatus: paymentStatus === "ALL" ? undefined : paymentStatus,
        orderType: orderType === "ALL" ? undefined : orderType,
        from: dateFrom || undefined,
        to: dateTo || undefined,
        search: search || undefined,
      }),
    enabled: viewMode === "board" && !dateRangeInvalid,
    placeholderData: (prev) => prev,
    refetchInterval: 15_000,
  });

  const { data: detail, isLoading: detailLoading } = useQuery({
    queryKey: ["adminOrder", selectedOrderId],
    queryFn: () => adminApi.getOrder(selectedOrderId as string),
    enabled: Boolean(selectedOrderId),
  });

  const listOrders = listQuery.data?.orders ?? [];
  const total = listQuery.data?.total ?? 0;
  const totalPages = Math.max(
    1,
    Math.ceil(total / (listQuery.data?.pageSize ?? PAGE_SIZE)),
  );

  const boardOrders = useMemo(
    () =>
      (boardQuery.data?.orders ?? []).filter(
        (item) => item.status !== "CANCELLED",
      ),
    [boardQuery.data],
  );

  const boardColumns = useMemo(
    () =>
      BOARD_COLUMNS.map((column) => ({
        ...column,
        orders: boardOrders.filter((item) =>
          column.statuses.includes(item.status),
        ),
      })),
    [boardOrders],
  );

  const boardIcons: Record<string, ReactNode> = {
    new: <ClipboardList className="w-3.5 h-3.5 text-sky-600" />,
    preparing: <ChefHat className="w-3.5 h-3.5 text-amber-600" />,
    ready: <BellRing className="w-3.5 h-3.5 text-violet-600" />,
    done: <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />,
  };

  const isLoading =
    viewMode === "list" ? listQuery.isLoading : boardQuery.isLoading;
  const isError = viewMode === "list" ? listQuery.isError : boardQuery.isError;
  const isFetching =
    viewMode === "list" ? listQuery.isFetching : boardQuery.isFetching;
  const refetch = () =>
    viewMode === "list" ? listQuery.refetch() : boardQuery.refetch();

  const orders = viewMode === "list" ? listOrders : boardOrders;
  const shownTotal = viewMode === "list" ? total : boardOrders.length;

  const branchName = useMemo(() => {
    const map = new Map(branches.map((b) => [b.id, b]));
    return (branchId: string) => {
      const branch = map.get(branchId);
      if (!branch) return "";
      return t(branch.name, branch.nameAm, branch.nameOm);
    };
  }, [branches, t]);

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ["adminOrders"] });
    queryClient.invalidateQueries({ queryKey: ["adminPayments"] });
    queryClient.invalidateQueries({ queryKey: ["adminDashboard"] });
    if (selectedOrderId) {
      queryClient.invalidateQueries({ queryKey: ["adminOrder", selectedOrderId] });
    }
  };

  const statusMutation = useMutation({
    mutationFn: ({
      id,
      status,
    }: {
      id: string;
      status: OrderStatus;
    }) => adminApi.updateOrderStatus(id, { status }),
    onSuccess: (_result, vars) => {
      invalidate();
      toast({
        title: t("Order updated", "ትዕዛዝ ተሻሽሏል", "Ajajni haaromfameera"),
        description: `${t("Status changed to", "ሁኔታ ተቀይሯል ወደ", "Haalli jijjiirame gara")} ${t(...labelOf(ORDER_STATUS_LABELS, vars.status))}.`,
        type: "success",
      });
    },
    onError: (err: Error) => {
      toast({
        title: t("Could not update order", "ትዕዛዙን ማዘመን አልተቻለም", "Ajaja haaromsuu hin dandeenye"),
        description: err.message,
        type: "error",
      });
    },
  });

  const cancelMutation = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason?: string }) =>
      adminApi.cancelOrder(id, reason),
    onSuccess: () => {
      invalidate();
      setShowCancel(false);
      setCancelReason("");
      toast({
        title: t("Order cancelled", "ትዕዛዝ ተሰርዟል", "Ajajni haqameera"),
        description: t("The customer will see this order as cancelled.", "ደንበኛው ይህን ትዕዛዝ እንደተሰረዘ ያያል።", "Maamilli ajaja kana akka haqameetti ni ilaata."),
        type: "success",
      });
    },
    onError: (err: Error) => {
      toast({
        title: t("Could not cancel order", "ትዕዛዙን መሰረዝ አልተቻለም", "Ajaja haquu hin dandeenye"),
        description: err.message,
        type: "error",
      });
    },
  });

  const resetRefundForm = () => {
    setShowRefund(false);
    setRefundNote("");
    setRefundAmount("");
    setRefundMethod("");
    setRefundReference("");
  };

  const refundMutation = useMutation({
    mutationFn: ({
      id,
      data,
    }: {
      id: string;
      data: {
        note: string;
        amount?: number;
        method?: string;
        reference?: string;
      };
    }) => adminApi.refundPayment(id, data),
    onSuccess: () => {
      invalidate();
      resetRefundForm();
      toast({
        title: t("Refund recorded", "መመላሽ ተመዝግቧል", "Deebisuun galmeeffameera"),
        description: t("The order was cancelled and marked as refunded.", "ትዕዛዙ ተሰርዟል እና ተመላሽ ሆኗል ተብሎ ተምልክቷል።", "Ajajni haqameera fi akka deebi'etti mallattoo godhameera."),
        type: "success",
      });
    },
    onError: (err: Error) => {
      toast({
        title: t("Could not record refund", "መመላሽን መመዝገብ አልተቻለም", "Deebisuu galmeessuu hin dandeenye"),
        description: err.message,
        type: "error",
      });
    },
  });

  const order = detail ?? orders.find((o) => o.id === selectedOrderId) ?? null;
  const actions = order ? nextActions(order) : [];
  const canCancel =
    order &&
    !["CANCELLED", "COMPLETED"].includes(order.status) &&
    order.paymentStatus !== "REFUNDED";
  const canRefund = Boolean(order && order.paymentStatus === "PAID");
  const paymentAttempts =
    order?.paymentAttempts && order.paymentAttempts.length > 0
      ? order.paymentAttempts
      : order?.latestAttempt
        ? [order.latestAttempt]
        : [];

  const parsedRefundAmount = Number(refundAmount);
  const refundAmountValid =
    refundAmount.trim() === "" ||
    (Number.isFinite(parsedRefundAmount) && parsedRefundAmount > 0);

  const openOrder = (id: string) => {
    setSelectedOrderId(id);
    setShowCancel(false);
    setCancelReason("");
    resetRefundForm();
  };

  const closeOrder = () => {
    setSelectedOrderId(null);
    setShowCancel(false);
    setCancelReason("");
    resetRefundForm();
  };

  const selectTab = (tab: OrderStatus | "ALL") => {
    setStatusTab(tab);
    setPage(1);
  };

  const hasActiveFilters =
    statusTab !== "ALL" ||
    orderType !== "ALL" ||
    paymentStatus !== "ALL" ||
    Boolean(dateFrom) ||
    Boolean(dateTo) ||
    Boolean(searchInput);

  const clearFilters = () => {
    setStatusTab("ALL");
    setOrderType("ALL");
    setPaymentStatus("ALL");
    setDateFrom("");
    setDateTo("");
    setSearchInput("");
    setSearch("");
    setPage(1);
  };

  const openRefund = () => {
    if (!order) return;
    setShowCancel(false);
    setShowRefund(true);
    setRefundAmount(String(order.paidAmount ?? order.total));
    setRefundMethod(order.paymentMethod ?? "");
    setRefundNote("");
    setRefundReference("");
  };

  const handleRefund = () => {
    if (!order || !refundNote.trim() || !refundAmountValid) return;
    refundMutation.mutate({
      id: order.id,
      data: {
        note: refundNote.trim(),
        amount: refundAmount.trim() ? parsedRefundAmount : undefined,
        method: refundMethod.trim() || undefined,
        reference: refundReference.trim() || undefined,
      },
    });
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-on-surface tracking-tight">
          {t("Orders", "ትዕዛዞች", "Ajajawwan")}
        </h1>
        <p className="text-xs text-on-surface-muted font-medium mt-1">
          {t("Paid orders only — unpaid orders never reach the kitchen.", "የተከፈሉ ትዕዛዞች ብቻ — ያልተከፈሉ ትዕዛዞች ወደ ኩሽና አይደርሱም።", "Ajajawwan kaffalaman qofa — ajajawwan hin kaffalamne gonkumaa kushina hin geenyan.")}
        </p>
      </div>

      {/* Filters */}
      <div className="rounded-2xl border border-outline-variant/40 bg-surface-container-lowest p-4 space-y-3 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex rounded-xl bg-surface-container p-0.5">
            <button
              type="button"
              onClick={() => setViewMode("board")}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                viewMode === "board"
                  ? "bg-surface-container-lowest text-primary shadow-xs"
                  : "text-on-surface-muted hover:text-on-surface"
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              {t("Board", "ቦርድ", "Boordii")}
            </button>
            <button
              type="button"
              onClick={() => setViewMode("list")}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                viewMode === "list"
                  ? "bg-surface-container-lowest text-primary shadow-xs"
                  : "text-on-surface-muted hover:text-on-surface"
              }`}
            >
              <List className="w-3.5 h-3.5" />
              {t("List", "ዝርዝር", "Tarree")}
            </button>
          </div>

          {viewMode === "list" && (
            <div className="flex flex-wrap gap-1.5">
              {STATUS_TABS.map((tab) => (
                <button
                  key={tab.value}
                  type="button"
                  onClick={() => selectTab(tab.value)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                    statusTab === tab.value
                      ? "bg-primary text-on-primary"
                      : "bg-surface-container text-on-surface-muted hover:text-on-surface"
                  }`}
                >
                  {t(...tab.label)}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="flex flex-col sm:flex-row sm:flex-wrap gap-2">
          <div className="relative flex-1 min-w-48">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-on-surface-faint" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder={t("Search order #, name or phone…", "የትዕዛዝ #፣ ስም ወይም ስልክ ይፈልጉ…", "Lakkoofsa ajajaa #, maqaa ykn bilbila barbaadi…")}
              className="w-full pl-9 pr-3 py-2 bg-surface-container-lowest border border-outline-variant/50 rounded-xl text-xs text-on-surface placeholder:text-on-surface-faint focus:border-primary focus:outline-none"
            />
          </div>
          <select
            value={orderType}
            onChange={(e) => {
              setOrderType(e.target.value as OrderType | "ALL");
              setPage(1);
            }}
            className="px-3 py-2 bg-surface-container-lowest border border-outline-variant/50 rounded-xl text-xs font-semibold text-on-surface focus:border-primary focus:outline-none"
            aria-label={t("Order type", "የትዕዛዝ ዓይነት", "Gosa ajajaa")}
          >
            <option value="ALL">{t("All Types", "ሁሉም ዓይነቶች", "Gosoota Hunda")}</option>
            <option value="DINE_IN">{t("Dine-in", "በቦታው", "Asitti Nyaachuu")}</option>
            <option value="PICKUP">{t("Pickup", "መውሰድ", "Fudhachuu")}</option>
            <option value="DELIVERY">{t("Delivery", "ማድረስ", "Geessuu")}</option>
          </select>
          <select
            value={paymentStatus}
            onChange={(e) => {
              setPaymentStatus(e.target.value as PaymentStatus | "ALL");
              setPage(1);
            }}
            className="px-3 py-2 bg-surface-container-lowest border border-outline-variant/50 rounded-xl text-xs font-semibold text-on-surface focus:border-primary focus:outline-none"
            aria-label={t("Payment status", "የክፍያ ሁኔታ", "Haala kaffaltii")}
          >
            <option value="ALL">{t("All Payment Statuses", "ሁሉም የክፍያ ሁኔታዎች", "Haalota Kaffaltii Hunda")}</option>
            {PAYMENT_STATUS_OPTIONS.map((status) => (
              <option key={status} value={status}>
                {t(...labelOf(PAYMENT_STATUS_LABELS, status))}
              </option>
            ))}
          </select>
          <div className="flex items-center gap-1.5">
            <label htmlFor="orders-from" className="sr-only">
              {t("From", "ከ", "Irraa")}
            </label>
            <input
              id="orders-from"
              type="date"
              value={dateFrom}
              max={dateTo || undefined}
              onChange={(e) => {
                setDateFrom(e.target.value);
                setPage(1);
              }}
              aria-label={t("From date", "ከቀን", "Guyyaa irraa")}
              title={t("From date", "ከቀን", "Guyyaa irraa")}
              className="px-2.5 py-2 bg-surface-container-lowest border border-outline-variant/50 rounded-xl text-xs text-on-surface focus:border-primary focus:outline-none"
            />
            <span className="text-[11px] text-on-surface-faint">–</span>
            <label htmlFor="orders-to" className="sr-only">
              {t("To", "እስከ", "Hanga")}
            </label>
            <input
              id="orders-to"
              type="date"
              value={dateTo}
              min={dateFrom || undefined}
              onChange={(e) => {
                setDateTo(e.target.value);
                setPage(1);
              }}
              aria-label={t("To date", "እስከ ቀን", "Guyyaa hanga")}
              title={t("To date", "እስከ ቀን", "Guyyaa hanga")}
              className="px-2.5 py-2 bg-surface-container-lowest border border-outline-variant/50 rounded-xl text-xs text-on-surface focus:border-primary focus:outline-none"
            />
          </div>
          {hasActiveFilters && (
            <Button variant="ghost" size="sm" onClick={clearFilters}>
              {t("Clear filters", "ማጣሪያዎችን አጽዳ", "Filtoota qulqulleessi")}
            </Button>
          )}
        </div>
        {dateRangeInvalid && (
          <p className="text-[11px] font-semibold text-rose-600">
            {t("The start date must be on or before the end date.", "የመጀመሪያው ቀን በመጨረሻው ቀን ላይ ወይም ከዚያ በፊት መሆን አለበት።", "Guyyaan jalqabaa guyyaa xumuraa irratti ykn dura ta'uu qaba.")}
          </p>
        )}
      </div>

      {/* Board */}
      {viewMode === "board" && (
        <div className="space-y-3">
          <div className="flex items-center justify-between px-1">
            <p className="text-[11px] font-medium text-on-surface-muted">
              {t("Paid orders only. Move each order forward with its action button.", "የተከፈሉ ትዕዛዞች ብቻ። እያንዳንዱን ትዕዛዝ በተግባር አዝራሩ ያራምዱ።", "Ajajawwan kaffalaman qofa. Ajaja tokkoon tokkoon isaa tuqaa hojii isaatiin dursi.")}
            </p>
            {isFetching && !isLoading && (
              <LoadingSpinner size="sm" label={t("Refreshing…", "በማደስ ላይ…", "Haaromsaa jira…")} />
            )}
          </div>

          {isLoading && (
            <div className="flex items-center justify-center gap-2 rounded-2xl border border-outline-variant/40 bg-surface-container-lowest py-16 text-sm text-on-surface-faint">
              <LoadingSpinner size="sm" label={t("Loading orders…", "ትዕዛዞችን በመጫን ላይ…", "Ajajawwan fe'aa jira…")} />
              {t("Loading orders…", "ትዕዛዞችን በመጫን ላይ…", "Ajajawwan fe'aa jira…")}
            </div>
          )}

          {isError && !isLoading && (
            <ErrorState
              title={t("Failed to load orders", "ትዕዛዞችን መጫን አልተሳካም", "Ajajawwan fe'uu hin milkoofne")}
              onRetry={() => refetch()}
              className="py-8"
            />
          )}

          {!isLoading && !isError && (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
              {boardColumns.map((column) => (
                <section
                  key={column.key}
                  className="flex min-h-40 flex-col overflow-hidden rounded-2xl border border-outline-variant/40 bg-surface-container-lowest shadow-xs"
                >
                  <div className="flex items-center justify-between gap-2 border-b border-outline-variant/40 px-4 py-3">
                    <div className="flex items-center gap-2 text-xs font-bold text-on-surface">
                      {boardIcons[column.key]}
                      {t(...column.label)}
                    </div>
                    <span className="rounded-full bg-surface-container px-2 py-0.5 text-[11px] font-bold text-on-surface-muted">
                      {column.orders.length}
                    </span>
                  </div>

                  <div className="flex-1 divide-y divide-outline-variant/40">
                    {column.orders.length === 0 ? (
                      <div className="px-4 py-8 text-center text-[11px] text-on-surface-faint">
                        {t(...column.emptyLabel)}
                      </div>
                    ) : (
                      column.orders.map((item) => {
                        const actions = nextActions(item);
                        return (
                          <article
                            key={item.id}
                            className="space-y-2.5 p-3.5 transition-colors hover:bg-surface-container/40"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0">
                                <p className="text-sm font-bold text-on-surface">
                                  #{item.orderNumber}
                                </p>
                                <p className="mt-0.5 truncate text-[11px] text-on-surface-muted">
                                  {item.customerName}
                                  {item.tableNumber
                                    ? ` · ${t("Table", "ጠረጴዛ", "Minii")} ${item.tableNumber}`
                                    : item.orderType === "DELIVERY" &&
                                        item.deliveryZoneName
                                      ? ` · ${item.deliveryZoneName}`
                                      : ""}
                                </p>
                              </div>
                              <span className="shrink-0 text-sm font-black text-on-surface tabular-nums">
                                {formatCurrency(item.total)}
                              </span>
                            </div>

                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="rounded-full border border-outline-variant/50 bg-surface-container px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-on-surface-muted">
                                {t(...labelOf(ORDER_TYPE_LABELS, item.orderType))}
                              </span>
                              {item.status === "OUT_FOR_DELIVERY" && (
                                <span className="rounded-full border border-indigo-200 bg-indigo-50 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-indigo-700">
                                  {t("Out for delivery", "በማድረስ ላይ", "Gara Keessanii Deemaa Jira")}
                                </span>
                              )}
                              {!selectedBranch && branchName(item.branchId) && (
                                <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-on-surface-faint">
                                  <Store className="w-3 h-3" />
                                  {branchName(item.branchId)}
                                </span>
                              )}
                            </div>

                            <ul className="space-y-0.5 text-[11px] text-on-surface-muted">
                              {item.items.slice(0, 3).map((line) => (
                                <li key={line.id} className="truncate">
                                  {line.quantity}× {line.name}
                                  {line.notes ? ` · ${line.notes}` : ""}
                                </li>
                              ))}
                              {item.items.length > 3 && (
                                <li className="text-on-surface-faint">
                                  +{item.items.length - 3} {t("more", "ተጨማሪ", "dabalata")}
                                </li>
                              )}
                            </ul>

                            <p className="flex items-center gap-1 text-[10px] text-on-surface-faint">
                              <Clock className="w-3 h-3" />
                              {formatDateTime(item.createdAt)}
                            </p>

                            <div className="flex flex-wrap items-center gap-1.5 pt-1">
                              {actions.map((action) => (
                                <Button
                                  key={action.status}
                                  variant={action.primary ? "primary" : "secondary"}
                                  size="sm"
                                  className="flex-1"
                                  loading={
                                    statusMutation.isPending &&
                                    statusMutation.variables?.id === item.id &&
                                    statusMutation.variables?.status === action.status
                                  }
                                  disabled={statusMutation.isPending}
                                  onClick={() =>
                                    statusMutation.mutate({
                                      id: item.id,
                                      status: action.status,
                                    })
                                  }
                                >
                                  {t(...action.label)}
                                </Button>
                              ))}
                              <Button
                                variant="ghost"
                                size="sm"
                                onClick={() => openOrder(item.id)}
                                icon={<Eye className="w-3.5 h-3.5" />}
                              >
                                {t("View", "ተመልከት", "Ilaali")}
                              </Button>
                            </div>
                          </article>
                        );
                      })
                    )}
                  </div>
                </section>
              ))}
            </div>
          )}
        </div>
      )}

      {/* List */}
      {viewMode === "list" && (
      <div className="rounded-2xl border border-outline-variant/40 bg-surface-container-lowest shadow-xs overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-outline-variant/40">
          <div className="flex items-center gap-2 text-sm font-semibold text-on-surface">
            <ClipboardList className="w-4 h-4 text-on-surface-faint" />
            {shownTotal}{" "}
            {t(
              shownTotal === 1 ? "order" : "orders",
              shownTotal === 1 ? "ትዕዛዝ" : "ትዕዛዞች",
              shownTotal === 1 ? "ajaja" : "ajajawwan",
            )}
          </div>
          {isFetching && !isLoading && (
            <LoadingSpinner size="sm" label={t("Refreshing…", "በማደስ ላይ…", "Haaromsaa jira…")} />
          )}
        </div>

        {isLoading && (
          <div className="flex items-center justify-center gap-2 py-16 text-sm text-on-surface-faint">
            <LoadingSpinner size="sm" label={t("Loading orders…", "ትዕዛዞችን በመጫን ላይ…", "Ajajawwan fe'aa jira…")} />
            {t("Loading orders…", "ትዕዛዞችን በመጫን ላይ…", "Ajajawwan fe'aa jira…")}
          </div>
        )}

        {isError && !isLoading && (
          <ErrorState
            title={t("Failed to load orders", "ትዕዛዞችን መጫን አልተሳካም", "Ajajawwan fe'uu hin milkoofne")}
            onRetry={() => refetch()}
            className="py-8"
          />
        )}

        {!isLoading && !isError && orders.length === 0 && (
          <EmptyState
            icon={<ClipboardList className="w-7 h-7" />}
            title={t("No orders found", "ትዕዛዝ አልተገኘም", "Ajajni hin argamne")}
            description={t("Verified, paid orders will appear here. Try another filter or wait for the next payment.", "የተረጋገጡ የተከፈሉ ትዕዛዞች እዚህ ይታያሉ። ሌላ ማጣሪያ ይሞክሩ ወይም የሚቀጥለውን ክፍያ ይጠብቁ።", "Ajajawwan mirkaneeffamanii kaffalaman asitti mul'atu. Filtara biraa yaali ykn kaffaltii itti aanu eegi.")}
            className="py-10"
          />
        )}

        {!isLoading && !isError && orders.length > 0 && (
          <div className="divide-y divide-outline-variant/40">
            {orders.map((item) => (
              <div
                key={item.id}
                className="flex flex-wrap items-center gap-3 px-5 py-3.5 hover:bg-surface-container/60 transition-colors"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-bold text-on-surface">
                      #{item.orderNumber}
                    </span>
                    <span
                      className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full border ${
                        STATUS_STYLES[item.status] ??
                        "bg-surface-container text-on-surface-muted border-outline-variant/50"
                      }`}
                    >
                      {t(...labelOf(ORDER_STATUS_LABELS, item.status))}
                    </span>
                    <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full border border-outline-variant/50 text-on-surface-muted bg-surface-container">
                      {t(...labelOf(ORDER_TYPE_LABELS, item.orderType))}
                    </span>
                    {!selectedBranch && branchName(item.branchId) && (
                      <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-on-surface-faint">
                        <Store className="w-3 h-3" />
                        {branchName(item.branchId)}
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-on-surface-muted mt-1 truncate">
                    {item.customerName}
                    {item.tableNumber ? ` · ${t("Table", "ጠረጴዛ", "Minii")} ${item.tableNumber}` : ""}
                    {item.customerPhone ? ` · ${item.customerPhone}` : ""}
                    {" · "}
                    {formatDateTime(item.createdAt)}
                  </p>
                </div>

                <div className="text-right shrink-0">
                  <p className="text-sm font-black text-on-surface tabular-nums">
                    {formatCurrency(item.total)}
                  </p>
                  <p className="text-[10px] font-semibold text-on-surface-faint">
                    {t(...labelOf(PAYMENT_STATUS_LABELS, item.paymentStatus))}
                  </p>
                </div>

                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => openOrder(item.id)}
                  icon={<Eye className="w-3.5 h-3.5" />}
                >
                  {t("View", "ተመልከት", "Ilaali")}
                </Button>
              </div>
            ))}
          </div>
        )}

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="flex items-center justify-between px-5 py-3 border-t border-outline-variant/40">
            <span className="text-[11px] font-medium text-on-surface-muted">
              {t("Page", "ገጽ", "Fuula")} {page} / {totalPages}
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="p-1.5 rounded-lg border border-outline-variant/50 text-on-surface-muted hover:bg-surface-container disabled:opacity-40 disabled:cursor-not-allowed"
                aria-label={t("Previous page", "ቀዳሚ ገጽ", "Fuula duraa")}
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                className="p-1.5 rounded-lg border border-outline-variant/50 text-on-surface-muted hover:bg-surface-container disabled:opacity-40 disabled:cursor-not-allowed"
                aria-label={t("Next page", "ቀጣይ ገጽ", "Fuula itti aanu")}
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>

      )}

      {/* Detail modal */}
      <Modal
        isOpen={Boolean(selectedOrderId)}
        onClose={closeOrder}
        title={order ? `#${order.orderNumber}` : t("Order", "ትዕዛዝ", "Ajaja")}
        description={order ? formatDateTime(order.createdAt) : undefined}
        size="lg"
      >
        {detailLoading && !order ? (
          <div className="flex items-center justify-center py-12">
            <LoadingSpinner size="md" label={t("Loading order…", "ትዕዛዙን በመጫን ላይ…", "Ajaja fe'aa jira…")} />
          </div>
        ) : !order ? (
          <p className="text-sm text-on-surface-muted py-8 text-center">
            {t("Order not found.", "ትዕዛዝ አልተገኘም።", "Ajajni hin argamne.")}
          </p>
        ) : (
          <div className="space-y-5">
            {/* Status row */}
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`text-[11px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full border ${
                  STATUS_STYLES[order.status] ??
                  "bg-surface-container text-on-surface-muted border-outline-variant/50"
                }`}
              >
                {t(...labelOf(ORDER_STATUS_LABELS, order.status))}
              </span>
              <span
                className={`text-[11px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-full border ${
                  PAYMENT_STYLES[order.paymentStatus] ??
                  "bg-surface-container text-on-surface-muted border-outline-variant/50"
                }`}
              >
                {t("Payment", "ክፍያ", "Kaffaltii")}:{" "}
                {t(...labelOf(PAYMENT_STATUS_LABELS, order.paymentStatus))}
              </span>
              <span className="text-[11px] font-semibold text-on-surface-muted">
                {t(...labelOf(ORDER_TYPE_LABELS, order.orderType))}
              </span>
            </div>

            {/* Customer / delivery */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="rounded-xl border border-outline-variant/40 bg-surface-container/40 p-3 space-y-1">
                <p className="font-bold text-on-surface">{order.customerName}</p>
                {order.customerPhone && (
                  <p className="flex items-center gap-1.5 text-on-surface-muted">
                    <Phone className="w-3.5 h-3.5" />
                    {order.customerPhone}
                  </p>
                )}
                {order.tableNumber ? (
                  <p className="text-on-surface-muted">
                    {t("Table", "ጠረጴዛ", "Minii")} {order.tableNumber}
                  </p>
                ) : null}
              </div>

              <div className="rounded-xl border border-outline-variant/40 bg-surface-container/40 p-3 space-y-1">
                {order.orderType === "DELIVERY" ? (
                  <>
                    <p className="font-bold text-on-surface flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5" />
                      {order.deliveryZoneName || t("Delivery", "ማድረስ", "Geessuu")}
                    </p>
                    <p className="text-on-surface-muted leading-relaxed">
                      {order.deliveryAddress?.line1}
                      {order.deliveryAddress?.landmark
                        ? ` — ${order.deliveryAddress.landmark}`
                        : ""}
                    </p>
                    {order.deliveryAddress?.phone && (
                      <p className="text-on-surface-muted">
                        {order.deliveryAddress.phone}
                      </p>
                    )}
                  </>
                ) : (
                  <p className="text-on-surface-muted">
                    {order.orderType === "PICKUP"
                      ? t("Customer will pick up at the counter.", "ደንበኛው ከቆጣሪው ይወስዳል።", "Maamilli kawaa irraa fudhata.")
                      : t("Served at the table.", "በጠረጴዛው ላይ ይቀርባል።", "Minjaa irratti dhiyaata.")}
                  </p>
                )}
              </div>
            </div>

            {/* Notes */}
            {order.notes && (
              <div className="rounded-xl border border-outline-variant/40 bg-surface-container/40 p-3 text-xs">
                <p className="font-bold text-on-surface mb-1">{t("Order notes", "የትዕዛዝ ማስታወሻ", "Yaada Ajajaa")}</p>
                <p className="text-on-surface-muted">{order.notes}</p>
              </div>
            )}

            {/* Items */}
            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-on-surface-faint mb-2">
                {t("Items", "እቃዎች", "Meeshaalee")}
              </h3>
              <div className="rounded-xl border border-outline-variant/40 overflow-hidden">
                <div className="divide-y divide-outline-variant/40">
                  {order.items.map((item) => (
                    <div
                      key={item.id}
                      className="flex items-start justify-between gap-3 px-3.5 py-2.5 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-on-surface">
                          {item.quantity} × {item.name}
                        </p>
                        {item.notes && (
                          <p className="text-on-surface-faint mt-0.5">
                            {item.notes}
                          </p>
                        )}
                      </div>
                      <span className="font-bold text-on-surface shrink-0 tabular-nums">
                        {formatCurrency(item.subtotal)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <dl className="mt-3 space-y-1 text-xs px-1">
                <div className="flex justify-between">
                  <dt className="text-on-surface-muted">{t("Subtotal", "ድምር", "Ida'ama")}</dt>
                  <dd className="font-semibold text-on-surface tabular-nums">
                    {formatCurrency(order.subtotal)}
                  </dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-on-surface-muted">
                    {t("VAT (included)", "ቫት (ተካቷል)", "VAT (dabalameera)")}
                  </dt>
                  <dd className="font-semibold text-on-surface tabular-nums">
                    {formatCurrency(order.vat)}
                  </dd>
                </div>
                {order.deliveryFee > 0 && (
                  <div className="flex justify-between">
                    <dt className="text-on-surface-muted">{t("Delivery fee", "የማድረሻ ክፍያ", "Kaffaltii Geessuu")}</dt>
                    <dd className="font-semibold text-on-surface tabular-nums">
                      {formatCurrency(order.deliveryFee)}
                    </dd>
                  </div>
                )}
                <div className="flex justify-between pt-2 border-t border-outline-variant/40 text-sm">
                  <dt className="font-bold text-on-surface">{t("Total", "ጠቅላላ", "Waliigala")}</dt>
                  <dd className="font-black text-on-surface tabular-nums">
                    {formatCurrency(order.total)}
                  </dd>
                </div>
              </dl>
            </div>

            {/* Payment info */}
            {(order.paymentReference ||
              order.paymentMethod ||
              order.paymentAccount ||
              order.paidAmount !== undefined ||
              order.reviewNote ||
              order.refundedAmount !== undefined) && (
              <div className="rounded-xl border border-outline-variant/40 bg-surface-container/40 p-3 text-xs space-y-1">
                <p className="font-bold text-on-surface">{t("Payment details", "የክፍያ ዝርዝሮች", "Bal'ina kaffaltii")}</p>
                {order.paymentReference && (
                  <p className="text-on-surface-muted">
                    {t("Reference", "ማጣቀሻ", "Wabii")}:{" "}
                    <span className="font-mono font-semibold text-on-surface">
                      {order.paymentReference}
                    </span>
                  </p>
                )}
                {(order.paymentMethod || order.paymentAccount) && (
                  <p className="text-on-surface-muted">
                    {t("Method", "ዘዴ", "Mala")}:{" "}
                    <span className="font-semibold text-on-surface">
                      {[order.paymentMethod, order.paymentAccount]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  </p>
                )}
                {order.paidAmount !== undefined && (
                  <p className="text-on-surface-muted">
                    {t("Paid amount", "የተከፈለ መጠን", "Hangii kaffalame")}:{" "}
                    <span className="font-semibold text-on-surface tabular-nums">
                      {formatCurrency(order.paidAmount)}
                    </span>
                  </p>
                )}
                {order.paidAt && (
                  <p className="text-on-surface-faint">
                    {t("Paid at", "የተከፈለበት", "Yeroo kaffalame")}: {formatDateTime(order.paidAt)}
                  </p>
                )}
                {order.reviewNote && (
                  <p className="text-on-surface-muted">
                    {t("Review note", "የግምገማ ማስታወሻ", "Yaadannoo gamaggamaa")}: {order.reviewNote}
                  </p>
                )}
                {order.refundedAmount !== undefined && (
                  <div className="pt-1.5 mt-1.5 border-t border-outline-variant/40 space-y-1">
                    <p className="font-bold text-rose-700">
                      <span className="tabular-nums">{t("Refund", "መመላሽ", "Deebisuu")}: {formatCurrency(order.refundedAmount)}</span>
                      {order.refundMethod ? ` · ${order.refundMethod}` : ""}
                    </p>
                    {order.refundReference && (
                      <p className="text-on-surface-muted">
                        {t("Refund reference", "የመመላሽ ማጣቀሻ", "Wabii deebisuu")}:{" "}
                        <span className="font-mono font-semibold text-on-surface">
                          {order.refundReference}
                        </span>
                      </p>
                    )}
                    {order.refundNote && (
                      <p className="text-on-surface-muted">
                        {t("Refund note", "የመመላሽ ማስታወሻ", "Yaadannoo deebisuu")}: {order.refundNote}
                      </p>
                    )}
                    {order.refundedAt && (
                      <p className="text-on-surface-faint">
                        {t("Refunded at", "የተመለሰበት", "Yeroo deebi'e")}: {formatDateTime(order.refundedAt)}
                      </p>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Payment evidence */}
            {paymentAttempts.length > 0 && (
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-on-surface-faint mb-2">
                  {t("Payment evidence", "የክፍያ ማስረጃ", "Ragaa kaffaltii")}
                </h3>
                <div className="space-y-2.5">
                  {paymentAttempts.map((attempt) => (
                    <PaymentEvidenceCard
                      key={attempt.id}
                      attempt={attempt}
                      orderTotal={order.total}
                    />
                  ))}
                </div>
              </div>
            )}

            {/* Cancel reason */}
            {order.cancelReason && (
              <p className="text-xs text-rose-600 font-medium">
                {t("Cancellation reason", "የስረዛ ምክንያት", "Sababa Haquu")}: {order.cancelReason}
              </p>
            )}

            {/* Status history */}
            {order.statusHistory && order.statusHistory.length > 0 && (
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-on-surface-faint mb-2">
                  {t("Status history", "የሁኔታ ታሪክ", "Seenaa haalaa")}
                </h3>
                <ol className="space-y-2">
                  {order.statusHistory.map((event, index) => (
                    <li
                      key={`${event.status}-${event.at}-${index}`}
                      className="flex items-start gap-2.5 text-xs"
                    >
                      <Clock className="w-3.5 h-3.5 text-on-surface-faint mt-0.5 shrink-0" />
                      <div>
                        <p className="font-semibold text-on-surface">
                          {t(...labelOf(ORDER_STATUS_LABELS, event.status))}
                          <span className="ml-2 font-normal text-on-surface-faint">
                            {formatDateTime(event.at)}
                          </span>
                        </p>
                        {event.note && (
                          <p className="text-on-surface-muted">{event.note}</p>
                        )}
                      </div>
                    </li>
                  ))}
                </ol>
              </div>
            )}

            {/* Cancel panel */}
            {showCancel && (
              <div className="rounded-xl border border-rose-200 bg-rose-50/60 p-3.5 space-y-2.5">
                <label
                  htmlFor="cancel-reason"
                  className="block text-xs font-bold text-on-surface"
                >
                  {t("Reason for cancelling", "የመሰረዝ ምክንያት", "Sababa haquu")}
                </label>
                <textarea
                  id="cancel-reason"
                  rows={2}
                  value={cancelReason}
                  onChange={(e) => setCancelReason(e.target.value)}
                  placeholder={t("e.g. Customer requested cancellation", "ለምሳሌ ደንበኛው ስረዛ ጠይቋል", "fkn maamilli haquu gaafateera")}
                  className="w-full rounded-lg border border-outline-variant/60 bg-surface-container-lowest px-3 py-2 text-xs text-on-surface focus:border-primary focus:outline-none"
                />
                <div className="flex justify-end gap-2">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setShowCancel(false);
                      setCancelReason("");
                    }}
                    disabled={cancelMutation.isPending}
                  >
                    {t("Keep order", "ትዕዛዙን አቆይ", "Ajaja tursi")}
                  </Button>
                  <Button
                    variant="danger"
                    size="sm"
                    loading={cancelMutation.isPending}
                    onClick={() =>
                      cancelMutation.mutate({
                        id: order.id,
                        reason: cancelReason.trim() || undefined,
                      })
                    }
                  >
                    {t("Confirm cancel", "ስረዛውን አረጋግጥ", "Haquu mirkaneessi")}
                  </Button>
                </div>
              </div>
            )}

            {/* Refund panel */}
            {showRefund && canRefund && (
              <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-3.5 space-y-2.5">
                <p className="text-xs font-bold text-on-surface">
                  {t("Record a refund", "መመላሽ መዝግብ", "Deebisuu galmeessi")}
                </p>
                <p className="text-[11px] leading-relaxed text-on-surface-muted">
                  {t("Recording a refund cancels the order and marks the payment as refunded.", "መመላሽ መመዝገብ ትዕዛዙን ይሰርዛል እና ክፍያውን ተመላሽ ሆኗል ብሎ ይምልከታል።", "Deebisuu galmeessuun ajaja haqee kaffaltii deebi'eera jedhee mallattoo godha.")}
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label
                      htmlFor="order-refund-amount"
                      className="block text-[11px] font-semibold text-on-surface-muted mb-1"
                    >
                      {t("Refund amount (ETB)", "የመመላሽ መጠን (ብር)", "Hangii deebisuu (ETB)")}
                    </label>
                    <input
                      id="order-refund-amount"
                      type="number"
                      min="0"
                      step="0.01"
                      value={refundAmount}
                      onChange={(e) => setRefundAmount(e.target.value)}
                      placeholder={String(order.paidAmount ?? order.total)}
                      className={`w-full rounded-lg border bg-surface-container-lowest px-3 py-2 text-xs text-on-surface focus:outline-none ${
                        refundAmountValid
                          ? "border-outline-variant/60 focus:border-primary"
                          : "border-rose-400 focus:border-rose-500"
                      }`}
                    />
                    {!refundAmountValid && (
                      <p className="mt-1 text-[10px] font-semibold text-rose-600">
                        {t("Refund amount must be greater than 0.", "የመመላሽ መጠን ከ0 በላይ መሆን አለበት።", "Hangiin deebisuu 0 ol ta'uu qaba.")}
                      </p>
                    )}
                  </div>
                  <div>
                    <label
                      htmlFor="order-refund-method"
                      className="block text-[11px] font-semibold text-on-surface-muted mb-1"
                    >
                      {t("Refund method (optional)", "የመመላሽ ዘዴ (አማራጭ)", "Mala deebisuu (filannoo)")}
                    </label>
                    <input
                      id="order-refund-method"
                      type="text"
                      value={refundMethod}
                      onChange={(e) => setRefundMethod(e.target.value)}
                      placeholder={t("e.g. Telebirr, cash", "ለምሳሌ ቴሌብር፣ ጥሬ ገንዘብ", "fkn Telebirr, maallaqa harkaa")}
                      className="w-full rounded-lg border border-outline-variant/60 bg-surface-container-lowest px-3 py-2 text-xs text-on-surface focus:border-primary focus:outline-none"
                    />
                  </div>
                </div>
                <div>
                  <label
                    htmlFor="order-refund-reference"
                    className="block text-[11px] font-semibold text-on-surface-muted mb-1"
                  >
                    {t("Refund reference (optional)", "የመመላሽ ማጣቀሻ (አማራጭ)", "Wabii deebisuu (filannoo)")}
                  </label>
                  <input
                    id="order-refund-reference"
                    type="text"
                    value={refundReference}
                    onChange={(e) => setRefundReference(e.target.value)}
                    placeholder={t("e.g. Bank transfer reference", "ለምሳሌ የባንክ ዝውውር ማጣቀሻ", "fkn wabii dabarsa baankii")}
                    className="w-full rounded-lg border border-outline-variant/60 bg-surface-container-lowest px-3 py-2 text-xs text-on-surface focus:border-primary focus:outline-none"
                  />
                </div>
                <div>
                  <label
                    htmlFor="order-refund-note"
                    className="block text-[11px] font-semibold text-on-surface-muted mb-1"
                  >
                    {t("Refund note", "የመመላሽ ማስታወሻ", "Yaadannoo deebisuu")}
                  </label>
                  <textarea
                    id="order-refund-note"
                    rows={2}
                    value={refundNote}
                    onChange={(e) => setRefundNote(e.target.value)}
                    placeholder={t("e.g. Customer requested a refund", "ለምሳሌ ደንበኛው መመላሽ ጠይቋል", "fkn maamilli deebisuu gaafateera")}
                    className="w-full rounded-lg border border-outline-variant/60 bg-surface-container-lowest px-3 py-2 text-xs text-on-surface focus:border-primary focus:outline-none"
                  />
                </div>
                <div className="flex justify-end gap-2">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={resetRefundForm}
                    disabled={refundMutation.isPending}
                  >
                    {t("Cancel", "ሰርዝ", "Haqi")}
                  </Button>
                  <Button
                    variant="danger"
                    size="sm"
                    loading={refundMutation.isPending}
                    disabled={
                      refundMutation.isPending ||
                      !refundNote.trim() ||
                      !refundAmountValid
                    }
                    onClick={handleRefund}
                  >
                    {t("Confirm refund", "መመላሽን አረጋግጥ", "Deebisuu mirkaneessi")}
                  </Button>
                </div>
              </div>
            )}

            {/* Actions */}
            {(actions.length > 0 || canCancel || canRefund) && (
              <div className="flex flex-wrap justify-end gap-2 pt-3 border-t border-outline-variant/40">
                {canRefund && !showRefund && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={openRefund}
                    icon={<RotateCcw className="w-4 h-4" />}
                  >
                    {t("Refund Payment", "ክፍያ መላሽ አድርግ", "Kaffaltii Deebisi")}
                  </Button>
                )}
                {canCancel && !showCancel && !showRefund && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      resetRefundForm();
                      setShowCancel(true);
                    }}
                    icon={<XCircle className="w-4 h-4" />}
                  >
                    {t("Cancel Order", "ትዕዛዝ ሰርዝ", "Ajaja Haqi")}
                  </Button>
                )}
                {actions.map((action) => (
                  <Button
                    key={action.status}
                    variant={action.primary ? "primary" : "secondary"}
                    size="sm"
                    loading={
                      statusMutation.isPending &&
                      statusMutation.variables?.status === action.status
                    }
                    disabled={statusMutation.isPending}
                    onClick={() =>
                      statusMutation.mutate({
                        id: order.id,
                        status: action.status,
                      })
                    }
                  >
                    {t(...action.label)}
                  </Button>
                ))}
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
