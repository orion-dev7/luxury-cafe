"use client";

import { useState, useCallback } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useBranch } from "@/contexts/BranchContext";
import { adminApi, type AdminOrder } from "@/lib/api/admin";
import OrderBuilderModal from "@/components/admin/OrderBuilderModal";
import OrderDetailsModal from "@/components/admin/OrderDetailsModal";
import OrderFilterBar, { type OrderFilters } from "@/components/admin/OrderFilterBar";
import ExportButton, { type ExportAction } from "@/components/admin/ExportButton";
import { toCSV, downloadCSV, downloadCSVFromApi, dateStamp } from "@/lib/export/csv";
import { printSelector } from "@/lib/export/pdf";
import { ClipboardList, Download, ChevronLeft, ChevronRight, CheckCircle2, XCircle, Eye, Utensils, ChefHat } from "lucide-react";
import { LoadingSpinner } from "@/components/shared/LoadingSpinner";
import EmptyState from "@/components/shared/EmptyState";
import {
  cancelOrderQueries,
  snapshotOrderQueries,
  restoreOrderQueries,
  setOrderStatusInCache,
  type OrdersSnapshot,
} from "@/lib/optimisticOrders";
import PullToRefresh from "@/components/shared/PullToRefresh";

const STATUS_STYLES: Record<string, { badge: string; dot: string }> = {
  DRAFT: { badge: "bg-surface-container text-on-surface-muted border-outline-variant/40", dot: "bg-outline" },
  OPEN: { badge: "bg-warning-container text-on-warning-container border-warning/30", dot: "bg-warning" },
  SUBMITTED: { badge: "bg-info-container text-on-info-container border-info/30", dot: "bg-info" },
  IN_PROGRESS: { badge: "bg-accent-container text-on-accent-container border-accent/30", dot: "bg-accent" },
  SERVED: { badge: "bg-primary-container text-primary border-primary/30", dot: "bg-primary" },
  COMPLETED: { badge: "bg-success-container text-on-success-container border-success/30", dot: "bg-success" },
  CANCELLED: { badge: "bg-danger-container text-on-danger-container border-danger/30", dot: "bg-danger" },
};

const keyOf = (o: AdminOrder) => o.id || "";

function formatTimeAgo(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const minutes = Math.max(0, Math.round(diffMs / 60000));
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  return `${hours}h ${minutes % 60}m ago`;
}

export default function AdminOrdersPage() {
  const queryClient = useQueryClient();
  const { selectedBranch, branches } = useBranch();

  const [filters, setFilters] = useState<OrderFilters>({
    branchId: "",
    search: "",
    status: "ALL",
    orderType: "ALL",
    waiterId: "ALL",
    tableNumber: "",
    dateFrom: "",
    dateTo: "",
    sort: "newest",
  });

  // The effective branch for the orders query:
  // explicit per-page filter → app-wide selected branch → All Branches
  const effectiveBranchId = filters.branchId || selectedBranch?.id;
  const branchFilter = effectiveBranchId || undefined;

  const [page, setPage] = useState(1);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [activeOrderTable, setActiveOrderTable] = useState<{
    id: string;
    tableNumber: number;
    branchId: string;
  } | null>(null);
  const [viewingOrder, setViewingOrder] = useState<AdminOrder | null>(null);

  const PAGE_SIZE = 20;

  // Reset page + selection when filters change
  const handleFiltersChange = useCallback((next: OrderFilters) => {
    setFilters(next);
    setPage(1);
    setSelectedIds(new Set());
  }, []);

  const { data: userProfile } = useQuery({
    queryKey: ["adminUser"],
    queryFn: adminApi.getMe,
  });

  const isManagerOrOwner = userProfile?.role === "OWNER" || userProfile?.role === "MANAGER";

  // Fetch waiters list for filter dropdown
  const { data: waiters = [] } = useQuery({
    queryKey: ["staff", effectiveBranchId || "all"],
    queryFn: async () => {
      const all = await adminApi.getStaff(effectiveBranchId);
      return (all || [])
        .filter((s) => s.role === "WAITER")
        .map((s) => ({ id: s.id || (s as { _id?: string })._id || "", name: s.name }));
    },
    enabled: !!effectiveBranchId && isManagerOrOwner,
  });

  // Fetch orders with server-side filtering
  const { data: orderResult, isLoading } = useQuery({
    queryKey: ["adminOrders", effectiveBranchId || "all", filters, page],
    queryFn: () =>
      adminApi.getOrders({
        branchId: branchFilter,
        status: filters.status,
        orderType: filters.orderType,
        waiterId: filters.waiterId,
        tableNumber: filters.tableNumber,
        search: filters.search,
        dateFrom: filters.dateFrom,
        dateTo: filters.dateTo,
        sort: filters.sort,
        page,
        limit: PAGE_SIZE,
      }),
  });

  const orders = orderResult?.data || [];
  const totalCount = orderResult?.totalCount || 0;
  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ["adminOrders"] });
    queryClient.invalidateQueries({ queryKey: ["adminTables"] });
  };

  const handlePullRefresh = async () => {
    await invalidate();
    return undefined;
  };

  const makeOptimistic = (
    toStatus: (vars: string) => string,
  ): {
    onMutate: (vars: string) => Promise<OrdersSnapshot[]>;
    onError: (err: unknown, vars: string, previous?: OrdersSnapshot[]) => void;
    onSettled: () => void;
  } => ({
    onMutate: async (vars: string): Promise<OrdersSnapshot[]> => {
      await cancelOrderQueries(queryClient);
      const previous = snapshotOrderQueries(queryClient);
      setOrderStatusInCache(queryClient, vars, toStatus(vars));
      return previous;
    },
    onError: (_err: unknown, _vars: string, previous?: OrdersSnapshot[]) => {
      if (previous) restoreOrderQueries(queryClient, previous);
    },
    onSettled: invalidate,
  });

  const confirmDraftMutation = useMutation({
    mutationFn: (id: string) => adminApi.confirmDraftOrder(id),
    ...makeOptimistic(() => "SUBMITTED"),
  });

  const markServedMutation = useMutation({
    mutationFn: (id: string) => adminApi.markOrderServed(id),
    ...makeOptimistic(() => "SERVED"),
  });

  const markCookingMutation = useMutation({
    mutationFn: (id: string) => adminApi.markCooking(id),
    ...makeOptimistic(() => "IN_PROGRESS"),
  });

  const completeMutation = useMutation({
    mutationFn: (orderId: string) => adminApi.completeOrder(orderId),
    ...makeOptimistic(() => "COMPLETED"),
  });

  const cancelMutation = useMutation({
    mutationFn: (orderId: string) => adminApi.cancelOrder(orderId),
    ...makeOptimistic(() => "CANCELLED"),
  });

  const bulkCancelMutation = useMutation({
    mutationFn: (orderIds: string[]) => adminApi.bulkCancelOrders(orderIds),
    onMutate: async (orderIds) => {
      await cancelOrderQueries(queryClient);
      const previous = snapshotOrderQueries(queryClient);
      orderIds.forEach((id) => setOrderStatusInCache(queryClient, id, "CANCELLED"));
      return previous;
    },
    onError: (_err: unknown, _vars: string[], previous?: OrdersSnapshot[]) => {
      if (previous) restoreOrderQueries(queryClient, previous);
    },
    onSettled: () => {
      setSelectedIds(new Set());
      invalidate();
    },
  });

  // CSV export — respects all current filters server-side (not just the visible page)
  const exportFilteredCSV = async () => {
    const params = new URLSearchParams();
    if (branchFilter) params.set("branchId", branchFilter);
    if (filters.status && filters.status !== "ALL") params.set("status", filters.status);
    if (filters.orderType && filters.orderType !== "ALL") params.set("orderType", filters.orderType);
    if (filters.waiterId && filters.waiterId !== "ALL") params.set("waiterId", filters.waiterId);
    if (filters.tableNumber) params.set("tableNumber", filters.tableNumber);
    if (filters.search) params.set("search", filters.search);
    if (filters.dateFrom) params.set("dateFrom", filters.dateFrom);
    if (filters.dateTo) params.set("dateTo", filters.dateTo);
    const qs = params.toString();
    await downloadCSVFromApi(
      `/api/admin/orders/export${qs ? `?${qs}` : ""}`,
      `orders-${dateStamp()}.csv`
    );
  };

  // CSV of only the currently selected rows (from the visible page)
  const exportSelectedCSV = () => {
    const selected = orders.filter(
      (o) => selectedIds.has(keyOf(o))
    );
    if (selected.length === 0) return;
    const rows = selected.map((o) => {
      const itemCount = (o.items || []).reduce((s: number, i: { quantity: number }) => s + i.quantity, 0);
      const branchName = typeof o.branchId === "string" ? branches.find((b) => b.id === o.branchId)?.name : o.branchId?.name;
      return {
        Section: "Selected orders",
        "Order #": o.orderNumber || `#${keyOf(o).slice(-5).toUpperCase()}`,
        Tracking: o.trackingCode || "",
        Branch: branchName || "",
        Table: typeof o.tableId === "string" ? o.tableNumber : o.tableId?.tableNumber,
        Type: o.orderType || "DINE_IN",
        Items: itemCount,
        "Total (ETB)": (o.total || 0).toFixed(2),
        Status: o.status,
        Waiter: typeof o.waiterId === "string" ? "" : o.waiterId?.name || "",
        Customer: o.customerName || "",
        Date: new Date(o.createdAt || "").toLocaleString(),
      };
    });
    downloadCSV(`orders-selected-${dateStamp()}.csv`, toCSV(rows));
  };

  const handleExport = async (action: ExportAction) => {
    if (action === "csv") {
      await exportFilteredCSV();
    } else if (action === "print") {
      await printSelector("#orders-table-print", `Orders · ${totalCount} found`);
    }
  };

  // Bulk selection
  const toggleSelectAll = () => {
    if (selectedIds.size === orders.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(orders.map(keyOf)));
    }
  };

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  return (
    <PullToRefresh onRefresh={handlePullRefresh}>
      <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-on-surface tracking-tight">Order History</h1>
          <p className="text-xs text-on-surface-muted mt-1">
            {totalCount} order{totalCount !== 1 ? "s" : ""} found
          </p>
        </div>
        <div className="flex items-center gap-2">
          {orders.length > 0 && (
            <ExportButton onExport={handleExport} label="Export" allowPdf={false} />
          )}
        </div>
      </div>

      {/* Filter Bar */}
      <OrderFilterBar
        filters={filters}
        onChange={handleFiltersChange}
        waiters={waiters}
        branches={branches.map((b) => ({ id: b.id, name: b.name }))}
        totalCount={totalCount}
      />

      {/* Bulk actions */}
      {selectedIds.size > 0 && (
        <div className="flex items-center gap-3 bg-primary text-white rounded-xl px-4 py-2.5 text-xs">
          <span className="font-semibold">{selectedIds.size} selected</span>
          <button
            onClick={exportSelectedCSV}
            className="flex items-center gap-1 px-3 py-1.5 bg-surface-container-lowest/10 hover:bg-surface-container-lowest/20 rounded-lg font-semibold transition-colors"
            title="Export selected rows as CSV"
          >
            <Download className="w-3.5 h-3.5" />
            Export CSV
          </button>
          <button
            onClick={() => bulkCancelMutation.mutate([...selectedIds])}
            disabled={bulkCancelMutation.isPending}
            className="flex items-center gap-1 px-3 py-1.5 bg-danger hover:bg-danger/90 disabled:opacity-50 rounded-lg font-semibold transition-colors ml-auto"
          >
            <XCircle className="w-3.5 h-3.5" />
            {bulkCancelMutation.isPending ? "Cancelling..." : `Cancel (${selectedIds.size})`}
          </button>
          <button
            onClick={() => setSelectedIds(new Set())}
            className="text-on-surface-faint hover:text-white transition-colors"
          >
            Clear
          </button>
        </div>
      )}

      {/* Table */}
      {isLoading ? (
        <div className="bg-surface-container-lowest rounded-2xl border border-outline-variant/40 p-12 flex flex-col items-center justify-center shadow-xs">
          <LoadingSpinner size="md" label="Loading orders…" className="mb-3" />
        </div>
      ) : orders.length === 0 ? (
        <EmptyState
          icon={<ClipboardList className="w-7 h-7" />}
          title="No orders found"
          description={
            filters.search || filters.status !== "ALL" || filters.orderType !== "ALL"
              ? "Try adjusting your filters to see more results."
              : "Orders will appear here as they are placed."
          }
          illustration
          className="bg-surface-container-lowest rounded-2xl border border-outline-variant/40 shadow-xs"
        />
      ) : (
        <>
          <div id="orders-table-print" className="bg-surface-container-lowest rounded-2xl border border-outline-variant/40 shadow-xs overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="bg-surface-container/60 border-b border-outline-variant/40">
                    <th className="px-4 py-3 text-left w-10">
                      <input
                        type="checkbox"
                        checked={selectedIds.size === orders.length && orders.length > 0}
                        onChange={toggleSelectAll}
                        className="w-4 h-4 rounded border-outline text-on-surface focus:ring-primary/10 cursor-pointer"
                      />
                    </th>
                    <th className="px-4 py-3 text-left text-[10px] font-bold uppercase tracking-wider text-on-surface-faint">
                      Order
                    </th>
                    {!effectiveBranchId && (
                      <th className="px-4 py-3 text-left text-[10px] font-bold uppercase tracking-wider text-on-surface-faint">
                        Branch
                      </th>
                    )}
                    <th className="px-4 py-3 text-left text-[10px] font-bold uppercase tracking-wider text-on-surface-faint hidden sm:table-cell">
                      Table
                    </th>
                    <th className="px-4 py-3 text-center text-[10px] font-bold uppercase tracking-wider text-on-surface-faint hidden md:table-cell">
                      Type
                    </th>
                    <th className="px-4 py-3 text-left text-[10px] font-bold uppercase tracking-wider text-on-surface-faint hidden md:table-cell">
                      Items
                    </th>
                    <th className="px-4 py-3 text-right text-[10px] font-bold uppercase tracking-wider text-on-surface-faint">
                      Total
                    </th>
                    <th className="px-4 py-3 text-left text-[10px] font-bold uppercase tracking-wider text-on-surface-faint">
                      Status
                    </th>
                    <th className="px-4 py-3 text-left text-[10px] font-bold uppercase tracking-wider text-on-surface-faint hidden lg:table-cell">
                      Waiter
                    </th>
                    <th className="px-4 py-3 text-left text-[10px] font-bold uppercase tracking-wider text-on-surface-faint hidden lg:table-cell">
                      Time
                    </th>
                    <th className="px-4 py-3 text-right text-[10px] font-bold uppercase tracking-wider text-on-surface-faint">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {orders.map((order) => {
                    const style = STATUS_STYLES[order.status || ""] || STATUS_STYLES["OPEN"];
                    const itemCount = (order.items || []).reduce((s: number, i: { quantity: number }) => s + i.quantity, 0);
                    const tableNum = order.tableNumber || "—";
                    const waiterName = "";
                    const isSelected = selectedIds.has(keyOf(order));

                    return (
                      <tr
                        key={keyOf(order)}
                        className={`border-b border-outline-variant/40 transition-colors hover:bg-surface-container/40 ${
                          isSelected ? "bg-surface-container" : ""
                        }`}
                      >
                        <td className="px-4 py-3">
                          <input
                            type="checkbox"
                            checked={isSelected}
                            onChange={() => toggleSelect(keyOf(order))}
                            className="w-4 h-4 rounded border-outline text-on-surface focus:ring-primary/10 cursor-pointer"
                          />
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex flex-col">
                            <span className="text-xs font-bold text-on-surface">
                              {order.orderNumber || `#${keyOf(order).slice(-5).toUpperCase()}`}
                            </span>
                            {order.trackingCode && (
                              <span className="font-mono text-[10px] text-on-surface-faint mt-0.5">
                                #{order.trackingCode}
                              </span>
                            )}
                            {order.customerName && (
                              <span className="text-[11px] text-on-surface-muted mt-0.5 truncate max-w-[120px]">
                                {order.customerName}
                              </span>
                            )}
                          </div>
                        </td>
                        {!effectiveBranchId && (
                          <td className="px-4 py-3">
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-surface-container-high text-on-surface-muted text-[10px] font-semibold">
                              {typeof order.branchId === "string"
                                ? branches.find((b) => b.id === order.branchId)?.name
                                : order.branchId?.name || "—"}
                            </span>
                          </td>
                        )}
                        <td className="px-4 py-3 hidden sm:table-cell">
                          <span className="text-xs font-semibold text-on-surface-muted">{tableNum}</span>
                        </td>
                        <td className="px-4 py-3 text-center hidden md:table-cell">
                          <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold ${
                            order.orderType === "WALK_IN"
                              ? "bg-surface-container-high text-on-surface-muted"
                              : "bg-info-container text-on-info-container"
                          }`}>
                            {order.orderType === "WALK_IN" ? "Walk-in" : "Dine-in"}
                          </span>
                        </td>
                        <td className="px-4 py-3 hidden md:table-cell">
                          <span className="text-xs text-on-surface-muted">{itemCount} item{itemCount !== 1 ? "s" : ""}</span>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <span className="text-xs font-bold text-on-surface">
                            {(order.total || 0).toLocaleString()} ETB
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <span className={`inline-flex items-center space-x-1 px-2.5 py-0.5 rounded-full text-[10px] font-semibold border ${style.badge}`}>
                            <span className={`w-1.5 h-1.5 rounded-full ${style.dot}`} />
                            <span>{order.status}</span>
                          </span>
                        </td>
                        <td className="px-4 py-3 hidden lg:table-cell">
                          <span className="text-xs text-on-surface-muted truncate max-w-[80px] block">
                            {waiterName || "—"}
                          </span>
                        </td>
                        <td className="px-4 py-3 hidden lg:table-cell">
                          <span className="text-[11px] text-on-surface-faint whitespace-nowrap">
                            {formatTimeAgo(order.createdAt || "")}
                          </span>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex items-center justify-end gap-1">
                            {/* View details */}
                            <button
                              onClick={() => setViewingOrder(order)}
                              className="p-1.5 text-on-surface-faint hover:text-on-surface-muted hover:bg-surface-container-high rounded-lg transition-colors"
                              title="View details"
                            >
                              <Eye className="w-3.5 h-3.5" />
                            </button>

                            {/* Quick actions by status */}
                            {order.status === "OPEN" && (
                              <button
                                onClick={() => confirmDraftMutation.mutate(keyOf(order))}
                                className="p-1.5 text-on-surface-faint hover:text-info hover:bg-info-container rounded-lg transition-colors"
                                title="Confirm & send to kitchen"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                            {order.status === "SUBMITTED" && (
                              <button
                                onClick={() => markCookingMutation.mutate(keyOf(order))}
                                className="p-1.5 text-on-surface-faint hover:text-accent hover:bg-accent-container rounded-lg transition-colors"
                                title="Mark cooking"
                              >
                                <ChefHat className="w-3.5 h-3.5" />
                              </button>
                            )}
                            {order.status === "IN_PROGRESS" && (
                              <button
                                onClick={() => markServedMutation.mutate(keyOf(order))}
                                className="p-1.5 text-on-surface-faint hover:text-primary hover:bg-primary-container rounded-lg transition-colors"
                                title="Mark served"
                              >
                                <Utensils className="w-3.5 h-3.5" />
                              </button>
                            )}
                            {order.status === "SERVED" && (
                              <button
                                onClick={() => completeMutation.mutate(keyOf(order))}
                                className="p-1.5 text-on-surface-faint hover:text-success hover:bg-success-container rounded-lg transition-colors"
                                title="Complete"
                              >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                            {!(["COMPLETED", "CANCELLED"] as string[]).includes(order.status || "") && (
                              <button
                                onClick={() => cancelMutation.mutate(keyOf(order))}
                                className="p-1.5 text-on-surface-faint hover:text-danger hover:bg-danger-container rounded-lg transition-colors"
                                title="Cancel"
                              >
                                <XCircle className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="flex items-center justify-between">
              <p className="text-xs text-on-surface-muted">
                Showing {((page - 1) * PAGE_SIZE) + 1}–{Math.min(page * PAGE_SIZE, totalCount)} of {totalCount}
              </p>
              <div className="flex items-center gap-1">
                <button
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  disabled={page === 1}
                  className="p-2 rounded-lg text-on-surface-muted hover:bg-surface-container-high disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                {Array.from({ length: Math.min(totalPages, 5) }, (_, i) => {
                  let pageNum: number;
                  if (totalPages <= 5) {
                    pageNum = i + 1;
                  } else if (page <= 3) {
                    pageNum = i + 1;
                  } else if (page >= totalPages - 2) {
                    pageNum = totalPages - 4 + i;
                  } else {
                    pageNum = page - 2 + i;
                  }
                  return (
                    <button
                      key={pageNum}
                      onClick={() => setPage(pageNum)}
                      className={`w-8 h-8 rounded-lg text-xs font-semibold transition-colors ${
                        page === pageNum
                          ? "bg-primary text-white"
                          : "text-on-surface-muted hover:bg-surface-container-high"
                      }`}
                    >
                      {pageNum}
                    </button>
                  );
                })}
                <button
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  disabled={page === totalPages}
                  className="p-2 rounded-lg text-on-surface-muted hover:bg-surface-container-high disabled:opacity-30 disabled:cursor-not-allowed transition-colors"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
        </>
      )}

      {/* Modals */}
      {activeOrderTable && (
        <OrderBuilderModal
          tableId={activeOrderTable.id}
          tableNumber={activeOrderTable.tableNumber}
          branchId={activeOrderTable.branchId}
          onClose={() => setActiveOrderTable(null)}
        />
      )}

      {viewingOrder && (
        <OrderDetailsModal
          order={viewingOrder}
          onClose={() => setViewingOrder(null)}
        />
      )}
      </div>
    </PullToRefresh>
  );
}
