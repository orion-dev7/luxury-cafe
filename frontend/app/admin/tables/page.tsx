"use client";

import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { motion, AnimatePresence } from "framer-motion";
import { useBranch } from "@/contexts/BranchContext";
import { adminApi, type AdminOrder, type AdminOrderItem, type AdminServiceRequest } from "@/lib/api/admin";
import { Table, TableStatus, type WaiterOrderItem } from "@/types";
import TableCard from "@/components/admin/TableCard";
import TableDetailModal from "@/components/admin/TableDetailModal";
import TableStatusLegend from "@/components/admin/TableStatusLegend";
import OrderBuilderModal from "@/components/admin/OrderBuilderModal";
import ServiceRequestsPanel from "@/components/admin/ServiceRequestsPanel";
import CreateTableModal from "@/components/admin/CreateTableModal";
import WaiterOrderPanel from "@/components/admin/WaiterOrderPanel";
import { LayoutGrid, Bell, Banknote, CheckCircle2, Plus } from "lucide-react";
import { LoadingSpinner } from "@/components/shared/LoadingSpinner";
import EmptyState from "@/components/shared/EmptyState";
import PullToRefresh from "@/components/shared/PullToRefresh";

const STATUS_FILTERS: { label: string; value: TableStatus | "ALL" }[] = [
  { label: "All", value: "ALL" },
  { label: "Available", value: "AVAILABLE" },
  { label: "Occupied", value: "OCCUPIED" },
  { label: "Reserved", value: "RESERVED" },
  { label: "Cleaning", value: "CLEANING" },
];

const containerVariants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: { staggerChildren: 0.05 },
  },
};

// Resolve a possibly-populated reference (string | { id }) to its id.
const refId = (val: string | { id?: string } | null | undefined): string | undefined => {
  if (typeof val === "object" && val !== null) return val.id;
  return val ?? undefined;
};

export default function AdminTablesPage() {
  const queryClient = useQueryClient();
  const { selectedBranch } = useBranch();
  const branchId = selectedBranch?.id;

  const { data: userProfile } = useQuery({
    queryKey: ["adminUser"],
    queryFn: adminApi.getMe,
  });

  const isWaiter = userProfile?.role === "WAITER";

  const [statusFilter, setStatusFilter] = useState<TableStatus | "ALL">("ALL");
  const [viewMode, setViewMode] = useState<"ALL" | "MY">(isWaiter ? "MY" : "ALL");
  const [selectedTableId, setSelectedTableId] = useState<string | null>(null);
  const [isServiceRequestsOpen, setIsServiceRequestsOpen] = useState(false);
  const [isCreateTableOpen, setIsCreateTableOpen] = useState(false);
  const [orderBuilderTable, setOrderBuilderTable] = useState<{
    id: string;
    tableNumber: number;
    branchId: string;
  } | null>(null);

  const { data: tables, isLoading: isLoadingTables } = useQuery({
    queryKey: ["adminTables", branchId],
    queryFn: () => adminApi.getTables(branchId),
    enabled: !!branchId,
  });

  const { data: orders } = useQuery({
    queryKey: ["adminOrders", branchId],
    queryFn: () => adminApi.getOrders({ branchId, limit: 100 }).then((r) => r.data),
    enabled: !!branchId,
  });

  const { data: activeRequests } = useQuery({
    queryKey: ["adminServiceRequests", branchId],
    queryFn: () => adminApi.getServiceRequests(branchId),
    enabled: !!branchId,
  });

  const pendingCount = (activeRequests || []).filter(
    (r: AdminServiceRequest) => r.status === "PENDING" || r.status === "ACCEPTED"
  ).length;

  const invalidate = () =>
    queryClient.invalidateQueries({ queryKey: ["adminTables", branchId] });

  const handlePullRefresh = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["adminTables", branchId] }),
      queryClient.invalidateQueries({ queryKey: ["adminOrders", branchId] }),
      queryClient.invalidateQueries({ queryKey: ["adminServiceRequests", branchId] }),
    ]);
    return undefined;
  };

  const updateStatusMutation = useMutation({
    mutationFn: ({ id, status }: { id: string; status: TableStatus }) =>
      adminApi.updateTableStatus(id, status),
    onSuccess: invalidate,
  });

  // Floor overview counts
  const stats = (["AVAILABLE", "OCCUPIED", "RESERVED", "CLEANING"] as TableStatus[]).map(
    (status) => ({
      status,
      count: (tables || []).filter((t) => t.status === status).length,
    }),
  );

  const floorOccupancy = !tables || tables.length === 0 ? 0 :
    Math.round(
      ((tables as Table[]).filter((t) => t.status === "OCCUPIED").length / tables.length) * 100,
    );

  // Build the enriched table shape shared by card + detail modal
  const buildActiveOrder = (raw: AdminOrder | null | undefined) => {
    if (!raw) return null;
    return {
      id: raw.id,
      itemCount: (raw.items || []).reduce((s: number, i: AdminOrderItem) => s + i.quantity, 0),
      total: raw.total || 0,
      subtotal: raw.subtotal ?? undefined,
      taxAmount: raw.tax ?? undefined,
      openedAt: raw.createdAt,
      items: (raw.items || []) as WaiterOrderItem[],
      status: raw.status,
      billRequested: raw.billRequested,
      waiterName: typeof raw.waiterId === "object" ? raw.waiterId?.name : undefined,
    };
  };

  const buildTable = (t: Table) => {
    const tableRequests =
      activeRequests?.filter(
        (r) =>
          ((r.tableId as unknown as { id?: string })?.id) === t.id &&
          (r.status === "PENDING" || r.status === "ACCEPTED"),
      ) || [];

    const activeOrderRaw = orders?.find(
      (o) =>
        (refId(o.tableId) === t.id || o.tableId === t.id) &&
        ["DRAFT", "OPEN", "SUBMITTED", "IN_PROGRESS", "SERVED"].includes(o.status),
    );

    const waiterRef = t.assignedWaiterId as unknown as
      | string
      | { id?: string; name?: string }
      | undefined;

    return {
      id: t.id,
      tableNumber: t.tableNumber,
      capacity: t.capacity,
      status: t.status as TableStatus,
      branchId: t.branchId,
      assignedWaiter: typeof waiterRef === "object" ? waiterRef?.name : undefined,
      assignedWaiterId: typeof waiterRef === "object" ? waiterRef?.id || t.assignedWaiterId : waiterRef,
      reservedForName: t.reservedForName,
      reservedAt: t.reservedAt,
      hasPendingServiceRequest: tableRequests.length > 0,
      activeOrder: buildActiveOrder(activeOrderRaw),
    };
  };

  // Calculate filtered tables
  const filteredTables = (tables || []).filter((t) => {
    const waiterRef = t.assignedWaiterId as unknown as string | { id?: string } | undefined;
    if (viewMode === "MY" &&
      (typeof waiterRef === "object" ? waiterRef?.id : waiterRef) !== userProfile?.id &&
      t.assignedWaiterId !== userProfile?.id) {
      return false;
    }
    if (statusFilter !== "ALL" && t.status !== statusFilter) {
      return false;
    }
    return true;
  });

  const selectedTable = tables?.find((t) => t.id === selectedTableId) || null;

  const openOrderBuilder = (table: {
    id: string;
    tableNumber: number;
    branchId: string;
  }) => {
    setOrderBuilderTable(table);
    setSelectedTableId(null);
  };

  // Waiter Shift Summary Calculations
  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);

  const waiterCashHeld = (orders || [])
    .filter((o) =>
      (refId(o.waiterId) === userProfile?.id || o.waiterId === userProfile?.id) &&
      o.cashRemittanceStatus === "PENDING"
    )
    .reduce((sum: number, o) => sum + (o.total || 0), 0);

  const waiterCashRemittedToday = (orders || [])
    .filter((o) =>
      (refId(o.waiterId) === userProfile?.id || o.waiterId === userProfile?.id) &&
      o.cashRemittanceStatus === "REMITTED" &&
      new Date(o.createdAt) >= todayStart
    )
    .reduce((sum: number, o) => sum + (o.total || 0), 0);

  return (
    <PullToRefresh onRefresh={handlePullRefresh}>
      <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-on-surface tracking-tight">
            Tables
          </h1>
          <p className="text-xs text-on-surface-muted mt-1">
            Monitor and manage the restaurant floor in real time.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {(userProfile?.role === "OWNER" || userProfile?.role === "MANAGER") && (
            <button
              onClick={() => setIsCreateTableOpen(true)}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 bg-primary text-on-primary rounded-xl text-xs font-bold hover:opacity-90 transition-colors shadow-sm"
            >
              <Plus className="w-4 h-4" />
              <span>Add Table</span>
            </button>
          )}
          <button
            onClick={() => setIsServiceRequestsOpen(true)}
            className="relative inline-flex items-center gap-2 px-4 py-2.5 bg-surface-container-lowest border border-outline-variant/30 text-on-surface rounded-xl text-xs font-bold hover:bg-surface-container transition-colors shadow-sm"
          >
            <Bell className="w-4 h-4 text-on-surface-muted" />
            <span>Service Requests</span>
            {pendingCount > 0 && (
              <span className="absolute -top-1.5 -right-1.5 flex h-4 w-4">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-danger opacity-75" />
                <span className="relative inline-flex rounded-full h-4 w-4 bg-danger text-[9px] text-on-danger font-bold items-center justify-center">
                  {pendingCount}
                </span>
              </span>
            )}
          </button>
        </div>
      </div>

      {/* Floor status strip */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        <div className="bg-surface-container-lowest rounded-2xl border border-outline-variant/20 shadow-sm p-3.5 grid grid-cols-2 items-center gap-3">
          <div>
            <p className="text-[10px] font-bold text-on-surface-muted uppercase tracking-wider">Tables</p>
            <p className="text-xl font-bold">{tables?.length || 0}</p>
          </div>
          <div className="text-right">
            <p className="text-[10px] font-bold text-on-surface-muted uppercase tracking-wider">Occupancy</p>
            <p className="text-xl font-bold text-primary flex items-baseline justify-end gap-0.5">
              {floorOccupancy}
              <span className="text-[10px] text-on-surface-muted">%</span>
            </p>
          </div>
        </div>
        {stats.map(({ status, count }) => {
          const color =
            status === "AVAILABLE"
              ? "text-success bg-success-container/60 border-success/20"
              : status === "OCCUPIED"
                ? "text-accent bg-accent-container/60 border-accent/20"
                : status === "RESERVED"
                  ? "text-info bg-info-container/60 border-info/20"
                  : "text-on-surface-muted bg-surface-container/60 border-outline-variant/20";
          return (
            <div
              key={status}
              className={`rounded-2xl border shadow-sm p-3.5 ${color}`}
            >
              <p className="text-[10px] font-bold uppercase tracking-wider opacity-80">
                {STATUS_FILTERS.find((f) => f.value === status)?.label ||
                  status[0] + status.slice(1).toLowerCase()}
              </p>
              <p className="text-xl font-bold mt-0.5">{count}</p>
            </div>
          );
        })}
      </div>

      {isWaiter && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="bg-surface-container-lowest p-4 rounded-2xl border border-outline-variant/20 shadow-sm flex items-center justify-between">
            <div>
              <p className="text-xs text-on-surface-muted font-semibold mb-1 flex items-center gap-1.5">
                <Banknote className="w-3.5 h-3.5" />
                Cash Held (Pending Remittance)
              </p>
              <p className="text-2xl font-bold text-danger">
                {(waiterCashHeld || 0).toLocaleString()} ETB
              </p>
            </div>
          </div>
          <div className="bg-surface-container-lowest p-4 rounded-2xl border border-outline-variant/20 shadow-sm flex items-center justify-between">
            <div>
              <p className="text-xs text-on-surface-muted font-semibold mb-1 flex items-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5" />
                Total Cash Remitted Today
              </p>
              <p className="text-2xl font-bold text-success">
                {(waiterCashRemittedToday || 0).toLocaleString()} ETB
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Waiter's active orders panel */}
      {isWaiter && (
        <WaiterOrderPanel
          onOpenOrder={(order) => {
            if (order.tableId?.id && branchId) {
              openOrderBuilder({
                id: order.tableId.id,
                tableNumber: order.tableId.tableNumber,
                branchId,
              });
            }
          }}
        />
      )}

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2">
          {STATUS_FILTERS.map((f) => (
            <button
              key={f.value}
              onClick={() => setStatusFilter(f.value)}
              className={`px-3.5 py-2 rounded-xl text-xs font-semibold border transition-all ${
                statusFilter === f.value
                  ? "bg-primary text-on-primary border-primary shadow-xs"
                  : "bg-surface-container-lowest text-on-surface-muted border-outline-variant/40 hover:bg-surface-container"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        <TableStatusLegend />

        <div className="flex items-center p-1 bg-surface-container rounded-xl border border-outline-variant/30 w-fit">
          <button
            onClick={() => setViewMode("ALL")}
            className={`px-4 py-1.5 rounded-lg text-[11px] font-bold transition-all ${
              viewMode === "ALL"
                ? "bg-surface-container-lowest text-on-surface shadow-sm"
                : "text-on-surface-muted hover:text-on-surface"
            }`}
          >
            All Tables
          </button>
          <button
            onClick={() => setViewMode("MY")}
            className={`px-4 py-1.5 rounded-lg text-[11px] font-bold transition-all ${
              viewMode === "MY"
                ? "bg-surface-container-lowest text-on-surface shadow-sm"
                : "text-on-surface-muted hover:text-on-surface"
            }`}
          >
            My Tables
          </button>
        </div>
      </div>

      {isLoadingTables ? (
        <div className="bg-surface-container-lowest rounded-2xl border border-outline-variant/20 p-12 flex items-center justify-center text-center shadow-xs">
          <LoadingSpinner size="md" label="Loading tables…" />
        </div>
      ) : filteredTables.length === 0 ? (
        <EmptyState
          icon={<LayoutGrid className="w-7 h-7" />}
          title="No tables found"
          description={
            viewMode === "MY"
              ? "You are not assigned to any tables matching this filter."
              : "No tables match this filter for the selected branch."
          }
          illustration
          className="bg-surface-container-lowest rounded-2xl border border-outline-variant/20 shadow-xs"
        />
      ) : (
        <motion.div
          variants={containerVariants}
          initial="hidden"
          animate="visible"
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4"
        >
          <AnimatePresence mode="popLayout">
            {filteredTables.map((table) => {
              const built = buildTable(table);

              return (
                <TableCard
                  key={table.id}
                  table={built}
                  onView={() => setSelectedTableId(table.id)}
                  onOpenTable={() => updateStatusMutation.mutate({ id: table.id, status: "OCCUPIED" })}
                  onReserve={() => updateStatusMutation.mutate({ id: table.id, status: "RESERVED" })}
                  onCancelReservation={() =>
                    updateStatusMutation.mutate({ id: table.id, status: "AVAILABLE" })
                  }
                  onMarkAvailable={() => updateStatusMutation.mutate({ id: table.id, status: "AVAILABLE" })}
                />
              )
            })}
          </AnimatePresence>
        </motion.div>
      )}

      {selectedTable && (() => {
        const built = buildTable(selectedTable);

        return (
          <TableDetailModal
            table={built}
            onClose={() => setSelectedTableId(null)}
            onOpenTable={() => updateStatusMutation.mutate({ id: selectedTable.id, status: "OCCUPIED" })}
            onCancelReservation={() =>
              updateStatusMutation.mutate({ id: selectedTable.id, status: "AVAILABLE" })
            }
            onMarkAvailable={() => updateStatusMutation.mutate({ id: selectedTable.id, status: "AVAILABLE" })}
            onManageOrder={() =>
              openOrderBuilder({
                id: selectedTable.id,
                tableNumber: selectedTable.tableNumber,
                branchId: selectedTable.branchId,
              })
            }
            userRole={userProfile?.role || ""}
          />
        );
      })()}

      {orderBuilderTable && (
        <OrderBuilderModal
          tableId={orderBuilderTable.id}
          tableNumber={orderBuilderTable.tableNumber}
          branchId={orderBuilderTable.branchId}
          onClose={() => setOrderBuilderTable(null)}
        />
      )}

      {isServiceRequestsOpen && branchId && (
        <ServiceRequestsPanel
          branchId={branchId}
          onClose={() => setIsServiceRequestsOpen(false)}
          userRole={userProfile?.role || ""}
        />
      )}

      {isCreateTableOpen && branchId && (
        <CreateTableModal
          branchId={branchId}
          onClose={() => setIsCreateTableOpen(false)}
        />
      )}
      </div>
    </PullToRefresh>
  );
}