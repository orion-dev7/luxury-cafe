"use client";

import {
  Suspense,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  BellRing,
  CheckCircle2,
  ChefHat,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Eye,
  LayoutGrid,
  List,
  Search,
  SlidersHorizontal,
  Store,
} from "lucide-react";

import { useBranch } from "@/contexts/BranchContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { adminApi } from "@/lib/api/admin";
import { adminErrorMessage } from "@/lib/adminErrors";
import type {
  AdminOrder,
  OrderStatus,
  OrderType,
  PaymentStatus,
} from "@/types";
import { formatCurrency, formatDateTime } from "@/lib/format";
import ErrorState from "@/components/shared/ErrorState";
import EmptyState from "@/components/shared/EmptyState";
import Button from "@/components/shared/Button";
import StatusBadge from "@/components/shared/StatusBadge";
import { Skeleton, SkeletonList } from "@/components/shared/Skeleton";
import { useToast } from "@/components/shared/Toast";
import OrderAge from "@/components/admin/OrderAge";
import dynamic from "next/dynamic";
import { nextOrderActions } from "@/lib/orderTransitions";
import { isCancelRequestPending } from "@/lib/cancelRequest";
import { orderUrgency } from "@/lib/orderUrgency";
import { sortLiveOrders } from "@/lib/adminDashboard";
import { itemDisplayName, itemOptionSummary } from "@/lib/orderDisplay";
import {
  ORDER_STATUS_META,
  ORDER_TYPE_LABELS,
  PAYMENT_STATUS_META,
  labelOf,
  statusMetaOf,
  type LocalizedLabel,
} from "@/lib/labels";

const OrderDrawer = dynamic(() => import("@/components/admin/OrderDrawer"), {
  ssr: false,
});

const PAGE_SIZE = 20;

type ViewMode = "board" | "list";

interface BoardColumn {
  key: string;
  label: LocalizedLabel;
  statuses: OrderStatus[];
  emptyLabel: LocalizedLabel;
  iconClass: string;
  icon: ReactNode;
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
    iconClass: "bg-info-container text-info",
    icon: <ClipboardList className="h-3.5 w-3.5" aria-hidden="true" />,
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
    iconClass: "bg-warning-container text-warning",
    icon: <ChefHat className="h-3.5 w-3.5" aria-hidden="true" />,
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
    iconClass: "bg-success-container text-success",
    icon: <BellRing className="h-3.5 w-3.5" aria-hidden="true" />,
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
    iconClass: "bg-surface-container-high text-on-surface-muted",
    icon: <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />,
  },
];

const STATUS_TABS: Array<{ value: OrderStatus | "ALL"; label: LocalizedLabel }> = [
  { value: "ALL", label: ["All", "ሁሉም", "Hunda"] },
  { value: "PAID", label: ["Paid", "ተከፍሏል", "Kaffalameera"] },
  { value: "PREPARING", label: ["Preparing", "በዝግጅት ላይ", "Qophaa'aa Jira"] },
  { value: "READY", label: ["Ready", "ዝግጁ", "Qophaa'eera"] },
  {
    value: "OUT_FOR_DELIVERY",
    label: ["Out for Delivery", "በማድረስ ላይ", "Gara Keessanii Deemaa Jira"],
  },
  { value: "COMPLETED", label: ["Completed", "ተጠናቅቋል", "Xumurameera"] },
  { value: "CANCELLED", label: ["Cancelled", "ተሰርዟል", "Haqameera"] },
];

const PAYMENT_STATUS_OPTIONS: PaymentStatus[] = [
  "UNPAID",
  "SUBMITTED",
  "VERIFYING",
  "NEEDS_REVIEW",
  "NEEDS_PROOF",
  "PAID",
  "FAILED",
  "REFUNDED",
];

function BoardSkeleton() {
  const { t } = useLanguage();
  return (
    <div
      role="status"
      aria-label={t("Loading orders", "ትዕዛዞችን በመጫን ላይ", "Ajajawwan fe'aa jira")}
      className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4"
    >
      {Array.from({ length: 4 }).map((_, columnIndex) => (
        <div
          key={columnIndex}
          className="overflow-hidden rounded-2xl border border-outline-variant/40 bg-surface-container-lowest shadow-xs"
        >
          <div className="flex items-center justify-between border-b border-outline-variant/40 px-4 py-3">
            <Skeleton radius="sm" height={12} width={88} />
            <Skeleton radius="full" height={18} width={26} />
          </div>
          <div className="space-y-3 p-3.5">
            {Array.from({ length: columnIndex === 0 ? 2 : 1 }).map(
              (_, cardIndex) => (
                <div
                  key={cardIndex}
                  className="space-y-2.5 rounded-xl border border-outline-variant/40 p-3"
                >
                  <div className="flex items-center justify-between">
                    <Skeleton radius="sm" height={14} width={64} />
                    <Skeleton radius="sm" height={14} width={54} />
                  </div>
                  <Skeleton radius="sm" height={10} width="78%" />
                  <Skeleton radius="sm" height={10} width="55%" />
                  <div className="flex gap-2 pt-1">
                    <Skeleton radius="lg" height={32} className="flex-1" />
                    <Skeleton radius="lg" height={32} width={58} />
                  </div>
                </div>
              ),
            )}
          </div>
        </div>
      ))}
    </div>
  );
}

function BoardCard({
  item,
  now,
  branchLabel,
  statusPending,
  statusPendingStatus,
  onAdvance,
  onOpen,
  t,
}: {
  item: AdminOrder;
  now: number;
  branchLabel: string;
  statusPending: boolean;
  statusPendingStatus?: OrderStatus;
  onAdvance: (status: OrderStatus) => void;
  onOpen: () => void;
  t: (en: string, am?: string, om?: string) => string;
}) {
  const actions = nextOrderActions(item);
  const urgency = orderUrgency(item, now);
  const ringClass =
    urgency.level === "overdue"
      ? "ring-1 ring-inset ring-danger/35"
      : urgency.level === "watch"
        ? "ring-1 ring-inset ring-warning/30"
        : "";

  return (
    <article
      className={`new-order-enter space-y-2.5 p-3.5 transition-colors hover:bg-surface-container/40 ${ringClass}`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <button
            type="button"
            onClick={onOpen}
            className="text-left text-sm font-bold text-on-surface transition-colors hover:text-primary"
          >
            #{item.orderNumber}
          </button>
          <p className="mt-0.5 truncate text-[11px] text-on-surface-muted">
            {item.customerName}
            {item.tableNumber
              ? ` · ${t("Table", "ጠረጴዛ", "Minii")} ${item.tableNumber}`
              : item.orderType === "DELIVERY" && item.deliveryZoneName
                ? ` · ${item.deliveryZoneName}`
                : ""}
          </p>
        </div>
        <span className="shrink-0 text-sm font-black tabular-nums text-on-surface">
          {formatCurrency(item.total)}
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        <span className="rounded-full border border-outline-variant/50 bg-surface-container px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-on-surface-muted">
          {t(...labelOf(ORDER_TYPE_LABELS, item.orderType))}
        </span>
        <StatusBadge
          tone={statusMetaOf(PAYMENT_STATUS_META, item.paymentStatus).tone}
          size="sm"
        >
          {t(...statusMetaOf(PAYMENT_STATUS_META, item.paymentStatus).label)}
        </StatusBadge>
        {isCancelRequestPending(item) &&
          item.status !== "CANCELLED" &&
          item.status !== "COMPLETED" && (
            <span className="inline-flex items-center gap-1 rounded-full border border-warning/30 bg-warning-container px-2 py-0.5 text-[10px] font-bold text-on-warning-container">
              <AlertTriangle className="h-3 w-3" aria-hidden="true" />
              {t("Cancel requested", "ስረዛ ተጠይቋል", "Haquu gaafatameera")}
            </span>
          )}
        {branchLabel && (
          <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-on-surface-faint">
            <Store className="h-3 w-3" aria-hidden="true" />
            {branchLabel}
          </span>
        )}
      </div>

      <ul className="space-y-0.5 text-[11px] text-on-surface-muted">
        {item.items.slice(0, 3).map((line) => {
          const opts = itemOptionSummary(line, t);
          return (
            <li key={line.id} className="truncate">
              {line.quantity}× {itemDisplayName(line, t)}
              {opts ? ` · ${opts}` : ""}
              {line.notes ? ` · ${line.notes}` : ""}
            </li>
          );
        })}
        {item.items.length > 3 && (
          <li className="text-on-surface-faint">
            +{item.items.length - 3} {t("more", "ተጨማሪ", "dabalata")}
          </li>
        )}
      </ul>

      <OrderAge order={item} />

      <div className="flex flex-wrap items-center gap-1.5 pt-1">
        {actions.map((action) => (
          <Button
            key={action.status}
            variant={action.primary ? "primary" : "secondary"}
            size="sm"
            className="flex-1"
            loading={statusPending && statusPendingStatus === action.status}
            disabled={statusPending}
            onClick={() => onAdvance(action.status)}
          >
            {t(...action.label)}
          </Button>
        ))}
        <Button
          variant="ghost"
          size="sm"
          onClick={onOpen}
          icon={<Eye className="h-3.5 w-3.5" />}
        >
          {t("View", "ተመልከት", "Ilaali")}
        </Button>
      </div>
    </article>
  );
}

function AdminOrdersPageInner() {
  const { selectedBranch, branches } = useBranch();
  const { t } = useLanguage();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const router = useRouter();
  const searchParams = useSearchParams();
  const orderIdParam = searchParams.get("order");
  const openedFromUiRef = useRef(false);

  const [now, setNow] = useState<number>(() => Date.now());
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
  const [filtersOpen, setFiltersOpen] = useState(false);

  const dateRangeInvalid = Boolean(dateFrom && dateTo && dateFrom > dateTo);

  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!orderIdParam) openedFromUiRef.current = false;
  }, [orderIdParam]);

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
        orders: sortLiveOrders(
          boardOrders.filter((item) => column.statuses.includes(item.status)),
          now,
        ),
      })),
    [boardOrders, now],
  );

  const isLoading =
    viewMode === "list" ? listQuery.isLoading : boardQuery.isLoading;
  const isError = viewMode === "list" ? listQuery.isError : boardQuery.isError;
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

  const initialOrder = useMemo(
    () =>
      orderIdParam
        ? orders.find((item) => item.id === orderIdParam) ?? null
        : null,
    [orders, orderIdParam],
  );

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ["adminOrders"] });
    queryClient.invalidateQueries({ queryKey: ["adminPayments"] });
    queryClient.invalidateQueries({ queryKey: ["adminDashboard"] });
    queryClient.invalidateQueries({ queryKey: ["adminReports"] });
    if (orderIdParam) {
      queryClient.invalidateQueries({
        queryKey: ["adminOrder", orderIdParam],
      });
    }
  };

  const statusMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: OrderStatus }) =>
      adminApi.updateOrderStatus(id, { status }),
    onSuccess: (_result, vars) => {
      invalidate();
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

  const openOrder = (id: string) => {
    openedFromUiRef.current = true;
    router.push(`/admin/orders?order=${encodeURIComponent(id)}`);
  };

  const closeOrder = () => {
    if (openedFromUiRef.current) {
      openedFromUiRef.current = false;
      router.back();
    } else {
      router.replace("/admin/orders");
    }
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

  const activeFilterCount = [
    statusTab !== "ALL",
    orderType !== "ALL",
    paymentStatus !== "ALL",
    Boolean(dateFrom),
    Boolean(dateTo),
    Boolean(searchInput.trim()),
  ].filter(Boolean).length;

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

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-on-surface">
          {t("Orders", "ትዕዛዞች", "Ajajawwan")}
        </h1>
        <p className="mt-1 text-xs font-medium text-on-surface-muted">
          {t(
            "Paid orders only — unpaid orders never reach the kitchen.",
            "የተከፈሉ ትዕዛዞች ብቻ — ያልተከፈሉ ትዕዛዞች ወደ ኩሽና አይደርሱም።",
            "Ajajawwan kaffalaman qofa — ajajawwan hin kaffalamne gonkumaa kushina hin geenyan.",
          )}
        </p>
      </div>

      {/* Filters */}
      <div className="space-y-3 rounded-2xl border border-outline-variant/40 bg-surface-container-lowest p-3 shadow-xs sm:p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="inline-flex rounded-xl bg-surface-container p-0.5">
            <button
              type="button"
              onClick={() => setViewMode("board")}
              className={`inline-flex min-h-11 items-center gap-1.5 rounded-lg px-3.5 text-xs font-semibold transition-colors ${
                viewMode === "board"
                  ? "bg-surface-container-lowest text-primary shadow-xs"
                  : "text-on-surface-muted hover:text-on-surface"
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" />
              {t("Board", "ቦርድ", "Boordii")}
            </button>
            <button
              type="button"
              onClick={() => setViewMode("list")}
              className={`inline-flex min-h-11 items-center gap-1.5 rounded-lg px-3.5 text-xs font-semibold transition-colors ${
                viewMode === "list"
                  ? "bg-surface-container-lowest text-primary shadow-xs"
                  : "text-on-surface-muted hover:text-on-surface"
              }`}
            >
              <List className="h-3.5 w-3.5" aria-hidden="true" />
              {t("List", "ዝርዝር", "Tarree")}
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setFiltersOpen((value) => !value)}
              aria-expanded={filtersOpen}
              aria-controls="orders-filters"
              className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-outline-variant/60 bg-surface-container-lowest px-3 text-xs font-semibold text-on-surface-muted transition-colors hover:bg-surface-container hover:text-on-surface sm:hidden"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
              {t("Filters", "ማጣሪያዎች", "Filtoota")}
              {activeFilterCount > 0 && (
                <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-bold text-on-primary tabular-nums">
                  {activeFilterCount}
                </span>
              )}
              <ChevronDown
                className={`h-3.5 w-3.5 transition-transform ${
                  filtersOpen ? "rotate-180" : ""
                }`}
                aria-hidden="true"
              />
            </button>
            {hasActiveFilters && (
              <Button
                variant="ghost"
                size="sm"
                className="hidden min-h-11 sm:inline-flex"
                onClick={clearFilters}
              >
                {t("Clear filters", "ማጣሪያዎችን አጽዳ", "Filtoota qulqulleessi")}
              </Button>
            )}
          </div>
        </div>

        {viewMode === "list" && (
          <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {STATUS_TABS.map((tab) => (
              <button
                key={tab.value}
                type="button"
                onClick={() => selectTab(tab.value)}
                aria-pressed={statusTab === tab.value}
                className={`inline-flex min-h-11 shrink-0 items-center rounded-xl px-3.5 text-xs font-semibold transition-colors ${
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

        <div
          id="orders-filters"
          className={`${filtersOpen ? "block" : "hidden"} space-y-2 sm:block`}
        >
          <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
            <div className="relative min-w-48 flex-1">
              <Search
                className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-on-surface-faint"
                aria-hidden="true"
              />
              <input
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder={t(
                  "Search order #, name or phone…",
                  "የትዕዛዝ #፣ ስም ወይም ስልክ ይፈልጉ…",
                  "Lakkoofsa ajajaa #, maqaa ykn bilbila barbaadi…",
                )}
                aria-label={t("Search orders", "ትዕዛዞችን ፈልግ", "Ajajawwan barbaadi")}
                className="min-h-11 w-full rounded-xl border border-outline-variant/50 bg-surface-container-lowest py-2 pl-9 pr-3 text-xs text-on-surface placeholder:text-on-surface-faint focus:border-primary focus:outline-none"
              />
            </div>
            <select
              value={orderType}
              onChange={(e) => {
                setOrderType(e.target.value as OrderType | "ALL");
                setPage(1);
              }}
              className="min-h-11 rounded-xl border border-outline-variant/50 bg-surface-container-lowest px-3 py-2 text-xs font-semibold text-on-surface focus:border-primary focus:outline-none"
              aria-label={t("Order type", "የትዕዛዝ ዓይነት", "Gosa ajajaa")}
            >
              <option value="ALL">
                {t("All Types", "ሁሉም ዓይነቶች", "Gosoota Hunda")}
              </option>
              <option value="DINE_IN">
                {t("Dine-in", "በቦታው", "Asitti Nyaachuu")}
              </option>
              <option value="PICKUP">{t("Pickup", "መውሰድ", "Fudhachuu")}</option>
              <option value="DELIVERY">
                {t("Delivery", "ማድረስ", "Geessuu")}
              </option>
            </select>
            <select
              value={paymentStatus}
              onChange={(e) => {
                setPaymentStatus(e.target.value as PaymentStatus | "ALL");
                setPage(1);
              }}
              className="min-h-11 rounded-xl border border-outline-variant/50 bg-surface-container-lowest px-3 py-2 text-xs font-semibold text-on-surface focus:border-primary focus:outline-none"
              aria-label={t("Payment status", "የክፍያ ሁኔታ", "Haala kaffaltii")}
            >
              <option value="ALL">
                {t(
                  "All Payment Statuses",
                  "ሁሉም የክፍያ ሁኔታዎች",
                  "Haalota Kaffaltii Hunda",
                )}
              </option>
              {PAYMENT_STATUS_OPTIONS.map((status) => (
                <option key={status} value={status}>
                  {t(...statusMetaOf(PAYMENT_STATUS_META, status).label)}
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
                className="min-h-11 min-w-0 flex-1 rounded-xl border border-outline-variant/50 bg-surface-container-lowest px-2.5 py-2 text-xs text-on-surface focus:border-primary focus:outline-none sm:flex-none"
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
                className="min-h-11 min-w-0 flex-1 rounded-xl border border-outline-variant/50 bg-surface-container-lowest px-2.5 py-2 text-xs text-on-surface focus:border-primary focus:outline-none sm:flex-none"
              />
            </div>
          </div>
          {hasActiveFilters && (
            <Button
              variant="ghost"
              size="sm"
              className="min-h-11 sm:hidden"
              onClick={clearFilters}
            >
              {t("Clear filters", "ማጣሪያዎችን አጽዳ", "Filtoota qulqulleessi")}
            </Button>
          )}
        </div>

        {dateRangeInvalid && (
          <p className="text-[11px] font-semibold text-danger">
            {t(
              "The start date must be on or before the end date.",
              "የመጀመሪያው ቀን በመጨረሻው ቀን ላይ ወይም ከዚያ በፊት መሆን አለበት።",
              "Guyyaan jalqabaa guyyaa xumuraa irratti ykn dura ta'uu qaba.",
            )}
          </p>
        )}
      </div>

      {/* Board */}
      {viewMode === "board" && (
        <div className="space-y-3">
          <p className="px-1 text-[11px] font-medium text-on-surface-muted">
            {t(
              "Paid orders only. Overdue orders rise to the top; one tap moves each order forward.",
              "የተከፈሉ ትዕዛዞች ብቻ። ዘግይተው የቆሙ ትዕዛዞች ከላይ ይመጣሉ፤ አንድ ጠቅታ እያንዳንዱን ትዕዛዝ ያራምዳል።",
              "Ajajawwan kaffalaman qofa. Ajajawwan turan garagalatti ol seenu; tuquun tokko ajaja tokkoon tokkoon isaa dursa.",
            )}
          </p>

          {isLoading && <BoardSkeleton />}

          {isError && !isLoading && (
            <ErrorState
              title={t(
                "Failed to load orders",
                "ትዕዛዞችን መጫን አልተሳካም",
                "Ajajawwan fe'uu hin milkoofne",
              )}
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
                      <span
                        className={`flex h-6 w-6 items-center justify-center rounded-lg ${column.iconClass}`}
                      >
                        {column.icon}
                      </span>
                      {t(...column.label)}
                    </div>
                    <span className="rounded-full bg-surface-container px-2 py-0.5 text-[11px] font-bold tabular-nums text-on-surface-muted">
                      {column.orders.length}
                    </span>
                  </div>

                  <div className="flex-1 divide-y divide-outline-variant/40">
                    {column.orders.length === 0 ? (
                      <div className="px-4 py-8 text-center text-[11px] text-on-surface-faint">
                        {t(...column.emptyLabel)}
                      </div>
                    ) : (
                      column.orders.map((item) => (
                        <BoardCard
                          key={item.id}
                          item={item}
                          now={now}
                          branchLabel={
                            selectedBranch ? "" : branchName(item.branchId)
                          }
                          statusPending={
                            statusMutation.isPending &&
                            statusMutation.variables?.id === item.id
                          }
                          statusPendingStatus={statusMutation.variables?.status}
                          onAdvance={(status) =>
                            statusMutation.mutate({ id: item.id, status })
                          }
                          onOpen={() => openOrder(item.id)}
                          t={t}
                        />
                      ))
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
        <div className="overflow-hidden rounded-2xl border border-outline-variant/40 bg-surface-container-lowest shadow-xs">
          <div className="flex items-center justify-between border-b border-outline-variant/40 px-5 py-3.5">
            <div className="flex items-center gap-2 text-sm font-semibold text-on-surface">
              <ClipboardList
                className="h-4 w-4 text-on-surface-faint"
                aria-hidden="true"
              />
              {shownTotal}{" "}
              {t(
                shownTotal === 1 ? "order" : "orders",
                shownTotal === 1 ? "ትዕዛዝ" : "ትዕዛዞች",
                shownTotal === 1 ? "ajaja" : "ajajawwan",
              )}
            </div>
          </div>

          {isLoading && (
            <div className="p-4">
              <SkeletonList rows={6} />
            </div>
          )}

          {isError && !isLoading && (
            <ErrorState
              title={t(
                "Failed to load orders",
                "ትዕዛዞችን መጫን አልተሳካም",
                "Ajajawwan fe'uu hin milkoofne",
              )}
              onRetry={() => refetch()}
              className="py-8"
            />
          )}

          {!isLoading && !isError && orders.length === 0 && (
            <EmptyState
              icon={<ClipboardList className="h-7 w-7" />}
              title={t("No orders found", "ትዕዛዝ አልተገኘም", "Ajajni hin argamne")}
              description={t(
                "Verified, paid orders will appear here. Try another filter or wait for the next payment.",
                "የተረጋገጡ የተከፈሉ ትዕዛዞች እዚህ ይታያሉ። ሌላ ማጣሪያ ይሞክሩ ወይም የሚቀጥለውን ክፍያ ይጠብቁ።",
                "Ajajawwan mirkaneeffamanii kaffalaman asitti mul'atu. Filtara biraa yaali ykn kaffaltii itti aanu eegi.",
              )}
              className="py-10"
            />
          )}

          {!isLoading && !isError && orders.length > 0 && (
            <div className="divide-y divide-outline-variant/40">
              {orders.map((item) => (
                <div
                  key={item.id}
                  className="flex flex-wrap items-center gap-3 px-5 py-3.5 transition-colors hover:bg-surface-container/60"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => openOrder(item.id)}
                        className="text-sm font-bold text-on-surface transition-colors hover:text-primary"
                      >
                        #{item.orderNumber}
                      </button>
                      <StatusBadge
                        tone={statusMetaOf(ORDER_STATUS_META, item.status).tone}
                        size="sm"
                      >
                        {t(...statusMetaOf(ORDER_STATUS_META, item.status).label)}
                      </StatusBadge>
                      <span className="rounded-full border border-outline-variant/50 bg-surface-container px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-on-surface-muted">
                        {t(...labelOf(ORDER_TYPE_LABELS, item.orderType))}
                      </span>
                      {isCancelRequestPending(item) &&
                        item.status !== "CANCELLED" &&
                        item.status !== "COMPLETED" && (
                          <span className="inline-flex items-center gap-1 rounded-full border border-warning/30 bg-warning-container px-2 py-0.5 text-[10px] font-bold text-on-warning-container">
                            <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                            {t(
                              "Cancel requested",
                              "ስረዛ ተጠይቋል",
                              "Haquu gaafatameera",
                            )}
                          </span>
                        )}
                      {!selectedBranch && branchName(item.branchId) && (
                        <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-on-surface-faint">
                          <Store className="h-3 w-3" aria-hidden="true" />
                          {branchName(item.branchId)}
                        </span>
                      )}
                    </div>
                    <p className="mt-1 truncate text-[11px] text-on-surface-muted">
                      {item.customerName}
                      {item.tableNumber
                        ? ` · ${t("Table", "ጠረጴዛ", "Minii")} ${item.tableNumber}`
                        : ""}
                      {item.customerPhone ? ` · ${item.customerPhone}` : ""}
                      {" · "}
                      {formatDateTime(item.createdAt)}
                    </p>
                    <div className="mt-1">
                      <OrderAge order={item} />
                    </div>
                  </div>

                  <div className="shrink-0 text-right">
                    <p className="text-sm font-black tabular-nums text-on-surface">
                      {formatCurrency(item.total)}
                    </p>
                    <p className="text-[10px] font-semibold text-on-surface-faint">
                      {t(...statusMetaOf(PAYMENT_STATUS_META, item.paymentStatus).label)}
                    </p>
                  </div>

                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => openOrder(item.id)}
                    icon={<Eye className="h-3.5 w-3.5" />}
                  >
                    {t("View", "ተመልከት", "Ilaali")}
                  </Button>
                </div>
              ))}
            </div>
          )}

          {totalPages > 1 && (
            <div className="flex items-center justify-between border-t border-outline-variant/40 px-5 py-3">
              <span className="text-[11px] font-medium text-on-surface-muted">
                {t("Page", "ገጽ", "Fuula")} {page} / {totalPages}
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="rounded-lg border border-outline-variant/50 p-1.5 text-on-surface-muted hover:bg-surface-container disabled:cursor-not-allowed disabled:opacity-40"
                  aria-label={t("Previous page", "ቀዳሚ ገጽ", "Fuula duraa")}
                >
                  <ChevronLeft className="h-4 w-4" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="rounded-lg border border-outline-variant/50 p-1.5 text-on-surface-muted hover:bg-surface-container disabled:cursor-not-allowed disabled:opacity-40"
                  aria-label={t("Next page", "ቀጣይ ገጽ", "Fuula itti aanu")}
                >
                  <ChevronRight className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {orderIdParam && (
        <OrderDrawer
          orderId={orderIdParam}
          onClose={closeOrder}
          initialOrder={initialOrder}
        />
      )}
    </div>
  );
}

function OrdersPageFallback() {
  return (
    <div className="space-y-5">
      <div className="space-y-2">
        <Skeleton radius="md" height={28} width={140} />
        <Skeleton radius="sm" height={12} width={280} />
      </div>
      <BoardSkeleton />
    </div>
  );
}

export default function AdminOrdersPage() {
  return (
    <Suspense fallback={<OrdersPageFallback />}>
      <AdminOrdersPageInner />
    </Suspense>
  );
}
