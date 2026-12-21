"use client";

import { useMemo, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  Box,
  Eye,
  Loader2,
  PackageCheck,
  Plus,
  Search,
  Trash2,
  TrendingDown,
  XCircle,
} from "lucide-react";

import { useBranch } from "@/contexts/BranchContext";
import { adminApi } from "@/lib/api/admin";
import { LoadingSpinner } from "@/components/shared/LoadingSpinner";
import {
  InventoryItem,
  InventoryStockStatus,
  InventoryUnit,
  deriveStockStatus,
} from "@/types/inventory";
import { Purchase } from "@/types/purchase";
import ExportButton, { type ExportAction } from "@/components/admin/ExportButton";
import { toCSV, downloadCSV, dateStamp } from "@/lib/export/csv";
import { printSelector } from "@/lib/export/pdf";

type StockFilter = "ALL" | InventoryStockStatus;

const UNITS: InventoryUnit[] = ["kg", "g", "L", "ml", "piece", "box", "pack"];

function formatCurrency(value: number) {
  return `${value.toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} ETB`;
}

function formatStock(value: number) {
  return Number.isInteger(value) ? String(value) : value.toFixed(2);
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat("en", {
    dateStyle: "medium",
  }).format(new Date(value));
}

function getStatusLabel(status: InventoryStockStatus) {
  switch (status) {
    case "IN_STOCK":
      return "In Stock";
    case "LOW_STOCK":
      return "Low Stock";
    case "OUT_OF_STOCK":
      return "Out of Stock";
  }
}

function getStatusClasses(status: InventoryStockStatus) {
  switch (status) {
    case "IN_STOCK":
      return "bg-success-container text-on-success-container border-success/30";

    case "LOW_STOCK":
      return "bg-warning-container text-on-warning-container border-warning/30";

    case "OUT_OF_STOCK":
      return "bg-danger-container text-on-danger-container border-danger/30";
  }
}

function getStatusIcon(status: InventoryStockStatus) {
  switch (status) {
    case "IN_STOCK":
      return PackageCheck;

    case "LOW_STOCK":
      return AlertTriangle;

    case "OUT_OF_STOCK":
      return XCircle;
  }
}

export default function InventoryPage() {
  const { selectedBranch } = useBranch();
  const queryClient = useQueryClient();

  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<StockFilter>("ALL");
  const [showCreateForm, setShowCreateForm] = useState(false);

  const [newName, setNewName] = useState("");
  const [newUnit, setNewUnit] = useState<InventoryUnit>("piece");
  const [newQuantity, setNewQuantity] = useState("0");
  const [newMinQuantity, setNewMinQuantity] = useState("0");

  const [restockItem, setRestockItem] = useState<InventoryItem | null>(null);
  const [restockQty, setRestockQty] = useState("");
  const [restockCost, setRestockCost] = useState("");
  const [restockSupplier, setRestockSupplier] = useState("");

  const [detailItem, setDetailItem] = useState<InventoryItem | null>(null);

  const { data: inventoryItems = [], isLoading: inventoryLoading } = useQuery({
    queryKey: ["adminInventory", selectedBranch?.id],
    queryFn: () => adminApi.getInventoryItems(selectedBranch?.id),
  });

  const { data: purchases = [] } = useQuery({
    queryKey: ["adminPurchases", selectedBranch?.id],
    queryFn: () => adminApi.getPurchases(selectedBranch?.id),
  });

  const { data: itemDetail, isLoading: detailLoading } = useQuery({
    queryKey: ["adminInventoryItemDetail", detailItem?.id],
    queryFn: () => adminApi.getInventoryItemDetail(detailItem!.id),
    enabled: Boolean(detailItem),
  });

  const createItemMutation = useMutation({
    mutationFn: adminApi.createInventoryItem,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["adminInventory"] });
      setShowCreateForm(false);
      setNewName("");
      setNewQuantity("0");
      setNewMinQuantity("0");
    },
  });

  const deleteItemMutation = useMutation({
    mutationFn: adminApi.deleteInventoryItem,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["adminInventory"] });
    },
  });

  const restockMutation = useMutation({
    mutationFn: (data: {
      inventoryItemId: string;
      quantity: number;
      cost: number;
      supplier?: string;
    }) => adminApi.createPurchase(data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["adminInventory"] });
      queryClient.invalidateQueries({ queryKey: ["adminPurchases"] });
      queryClient.invalidateQueries({ queryKey: ["adminReports"] });
      setRestockItem(null);
      setRestockQty("");
      setRestockCost("");
      setRestockSupplier("");
    },
  });

  const itemsWithStatus = useMemo(
    () => inventoryItems.map((item) => ({ ...item, status: deriveStockStatus(item) })),
    [inventoryItems],
  );

  const branchItems = useMemo(() => {
    if (!selectedBranch?.id) {
      return itemsWithStatus;
    }

    return itemsWithStatus.filter((item) => item.branchId === selectedBranch.id);
  }, [selectedBranch, itemsWithStatus]);

  const filteredItems = useMemo(() => {
    const normalizedSearch = searchQuery.trim().toLowerCase();

    return branchItems.filter((item) => {
      const matchesSearch =
        !normalizedSearch ||
        item.name.toLowerCase().includes(normalizedSearch) ||
        item.unit.toLowerCase().includes(normalizedSearch);

      const matchesStatus =
        statusFilter === "ALL" || item.status === statusFilter;

      return matchesSearch && matchesStatus;
    });
  }, [branchItems, searchQuery, statusFilter]);

  const summary = useMemo(() => {
    const lowStockItems = branchItems.filter(
      (item) => item.status === "LOW_STOCK",
    ).length;

    const outOfStockItems = branchItems.filter(
      (item) => item.status === "OUT_OF_STOCK",
    ).length;

    const unitsInStock = branchItems.reduce(
      (sum, item) => sum + item.currentQuantity,
      0,
    );

    return {
      totalItems: branchItems.length,
      lowStockItems,
      outOfStockItems,
      unitsInStock,
    };
  }, [branchItems]);

  const purchaseRows: (Purchase & { inventoryItemName?: string })[] =
    useMemo(() => {
      return purchases.map((purchase) => {
        const catalog = purchase.inventoryItemId as
          | string
          | { _id?: string; name?: string; unit?: string };
        return {
          ...purchase,
          inventoryItemId:
            typeof catalog === "string" ? catalog : (catalog?._id as string),
          inventoryItemName:
            typeof catalog === "string" ? undefined : catalog?.name,
          inventoryItemUnit:
            typeof catalog === "string" ? undefined : catalog?.unit,
        };
      });
    }, [purchases]);

  const handleCreateItem = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;

    createItemMutation.mutate({
      name: newName.trim(),
      unit: newUnit,
      currentQuantity: parseFloat(newQuantity) || 0,
      minQuantity: parseFloat(newMinQuantity) || 0,
    });
  };

  const handleRestock = (e: React.FormEvent) => {
    e.preventDefault();
    if (!restockItem) return;
    const quantity = parseFloat(restockQty);
    const cost = parseFloat(restockCost);
    if (!(quantity > 0)) return;

    restockMutation.mutate({
      inventoryItemId: restockItem.id,
      quantity,
      cost: cost || 0,
      supplier: restockSupplier.trim() || undefined,
    });
  };

  const handleExport = async (action: ExportAction) => {
    const rows = filteredItems.map((item) => ({
      Item: item.name,
      Unit: item.unit,
      "In Stock": formatStock(item.currentQuantity),
      "Reorder At": item.minQuantity > 0 ? `${formatStock(item.minQuantity)} ${item.unit}` : "",
      Status: getStatusLabel(item.status),
    }));

    if (action === "csv") {
      downloadCSV(`inventory-${dateStamp()}.csv`, toCSV(rows));
    } else if (action === "print") {
      await printSelector("#inventory-table-print", `Inventory · ${filteredItems.length} items`);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-on-surface">
            Inventory
          </h1>

          <p className="text-xs text-on-surface-muted mt-1">
            Monitor ingredients and supplies so you know what is available and
            what needs attention.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <ExportButton onExport={handleExport} allowPdf={false} label="Export" />
          <button
            type="button"
            onClick={() => setShowCreateForm((value) => !value)}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-primary text-white rounded-xl text-xs font-semibold hover:bg-primary transition-all"
          >
            {showCreateForm ? <Box className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
            <span>{showCreateForm ? "Close Form" : "New Item"}</span>
          </button>
        </div>
      </div>

      {/* Create item form */}
      {showCreateForm && (
        <form
          onSubmit={handleCreateItem}
          className="bg-surface-container-lowest border border-outline-variant/50 rounded-2xl p-5 space-y-4"
        >
          <div>
            <h2 className="font-bold text-on-surface text-sm">
              New Inventory Item
            </h2>
            <p className="text-xs text-on-surface-muted mt-0.5">
              Add an ingredient or supply to track stock for{" "}
              {selectedBranch?.name ?? "the branch"}.
            </p>
          </div>

          <div className="grid gap-4 lg:grid-cols-4">
            <div className="lg:col-span-2">
              <label className="block text-[10px] uppercase tracking-wider font-bold text-on-surface-faint mb-1.5">
                Name
              </label>
              <input
                type="text"
                value={newName}
                onChange={(event) => setNewName(event.target.value)}
                placeholder="e.g. Beef, Cooking Oil, Tomato"
                className="w-full px-3 py-2.5 bg-surface-container/40 border border-outline-variant/50 rounded-xl text-xs font-medium text-on-surface placeholder:text-on-surface-faint focus:outline-none focus:ring-2 focus:ring-primary/10 focus:border-primary"
              />
            </div>

            <div>
              <label className="block text-[10px] uppercase tracking-wider font-bold text-on-surface-faint mb-1.5">
                Unit
              </label>
              <select
                value={newUnit}
                onChange={(event) => setNewUnit(event.target.value as InventoryUnit)}
                className="w-full px-3 py-2.5 bg-surface-container/40 border border-outline-variant/50 rounded-xl text-xs font-medium text-on-surface focus:outline-none focus:ring-2 focus:ring-primary/10 focus:border-primary"
              >
                {UNITS.map((unit) => (
                  <option key={unit} value={unit}>
                    {unit}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[10px] uppercase tracking-wider font-bold text-on-surface-faint mb-1.5">
                Initial Qty
              </label>
              <input
                type="number"
                min="0"
                step="any"
                value={newQuantity}
                onChange={(event) => setNewQuantity(event.target.value)}
                className="w-full px-3 py-2.5 bg-surface-container/40 border border-outline-variant/50 rounded-xl text-xs font-medium text-on-surface focus:outline-none focus:ring-2 focus:ring-primary/10 focus:border-primary"
              />
            </div>

            <div>
              <label className="block text-[10px] uppercase tracking-wider font-bold text-on-surface-faint mb-1.5">
                Reorder At
              </label>
              <input
                type="number"
                min="0"
                step="any"
                value={newMinQuantity}
                onChange={(event) => setNewMinQuantity(event.target.value)}
                className="w-full px-3 py-2.5 bg-surface-container/40 border border-outline-variant/50 rounded-xl text-xs font-medium text-on-surface focus:outline-none focus:ring-2 focus:ring-primary/10 focus:border-primary"
              />
            </div>
          </div>

          <div className="flex items-center justify-end">
            <button
              type="submit"
              disabled={createItemMutation.isPending || !newName.trim()}
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-primary text-white rounded-xl text-xs font-semibold hover:bg-primary disabled:opacity-50 disabled:cursor-not-allowed transition-all"
            >
              {createItemMutation.isPending ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Plus className="w-4 h-4" />
              )}
              <span>Save Item</span>
            </button>
          </div>
        </form>
      )}

      {/* Active branch */}
      <div className="bg-surface-container-lowest border border-outline-variant/50 rounded-2xl px-5 py-4">
        <p className="text-[10px] uppercase tracking-wider font-bold text-on-surface-faint">
          Viewing
        </p>

        <p className="text-sm font-semibold text-on-surface mt-1">
          {selectedBranch?.name ?? "All Branches"}
        </p>
      </div>

      {/* Summary */}
      <div className="grid grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-surface-container-lowest border border-outline-variant/50 rounded-2xl p-5">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-on-surface-muted">
              Inventory Items
            </p>

            <div className="w-9 h-9 rounded-xl bg-surface-container-high flex items-center justify-center">
              <Box className="w-4 h-4 text-on-surface-muted" />
            </div>
          </div>

          <p className="text-2xl font-bold text-on-surface mt-3">
            {summary.totalItems}
          </p>
        </div>

        <div className="bg-surface-container-lowest border border-outline-variant/50 rounded-2xl p-5">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-on-surface-muted">Low Stock</p>

            <div className="w-9 h-9 rounded-xl bg-warning-container flex items-center justify-center">
              <TrendingDown className="w-4 h-4 text-warning" />
            </div>
          </div>

          <p className="text-2xl font-bold text-warning mt-3">
            {summary.lowStockItems}
          </p>
        </div>

        <div className="bg-surface-container-lowest border border-outline-variant/50 rounded-2xl p-5">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-on-surface-muted">Out of Stock</p>

            <div className="w-9 h-9 rounded-xl bg-danger-container flex items-center justify-center">
              <XCircle className="w-4 h-4 text-danger" />
            </div>
          </div>

          <p className="text-2xl font-bold text-danger mt-3">
            {summary.outOfStockItems}
          </p>
        </div>

        <div className="bg-surface-container-lowest border border-outline-variant/50 rounded-2xl p-5">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-on-surface-muted">Units In Stock</p>

            <div className="w-9 h-9 rounded-xl bg-success-container flex items-center justify-center">
              <PackageCheck className="w-4 h-4 text-success" />
            </div>
          </div>

          <p className="text-2xl font-bold text-on-surface mt-3">
            {formatStock(summary.unitsInStock)}
          </p>
        </div>
      </div>

      {/* Attention */}
      {summary.lowStockItems > 0 || summary.outOfStockItems > 0 ? (
        <section className="bg-surface-container-lowest border border-outline-variant/50 rounded-2xl p-5">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-xl bg-warning-container flex items-center justify-center shrink-0">
              <AlertTriangle className="w-4 h-4 text-warning" />
            </div>

            <div>
              <h2 className="text-sm font-bold text-on-surface">
                Needs Attention
              </h2>

              <p className="text-xs text-on-surface-muted mt-1">
                Some inventory items are below their reorder threshold or
                completely out of stock. Use &quot;Restock&quot; on a row to record a
                purchase.
              </p>
            </div>
          </div>
        </section>
      ) : null}

      {/* Filters */}
      <section id="inventory-table-print" className="bg-surface-container-lowest border border-outline-variant/50 rounded-2xl overflow-hidden">
        <div className="p-5 border-b border-outline-variant/50">
          <div className="flex flex-col lg:flex-row gap-3 lg:items-center lg:justify-between">
            <div>
              <h2 className="font-bold text-on-surface">Stock</h2>

              <p className="text-xs text-on-surface-muted mt-1">
                Search and filter your inventory.
              </p>
            </div>

            <div className="relative w-full lg:w-80">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-on-surface-faint" />

              <input
                type="text"
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                placeholder="Search ingredient or unit..."
                className="w-full pl-9 pr-3 py-2.5 bg-surface-container/40 border border-outline-variant/50 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-primary/10 focus:border-primary"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-2 mt-4">
            {(
              [
                ["ALL", "All"],
                ["IN_STOCK", "In Stock"],
                ["LOW_STOCK", "Low Stock"],
                ["OUT_OF_STOCK", "Out of Stock"],
              ] as const
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                onClick={() => setStatusFilter(value)}
                className={`px-3 py-2 rounded-xl text-xs font-semibold transition ${
                  statusFilter === value
                    ? "bg-primary text-white"
                    : "bg-surface-container-lowest text-on-surface-muted border border-outline-variant/50 hover:bg-surface-container"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* Inventory table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs mobile-cards">
            <thead className="bg-surface-container border-b border-outline-variant/50">
              <tr>
                <th className="p-4 font-semibold text-on-surface-muted">Item</th>
                <th className="p-4 font-semibold text-on-surface-muted">In Stock</th>
                <th className="p-4 font-semibold text-on-surface-muted">Reorder At</th>
                <th className="p-4 font-semibold text-on-surface-muted">Status</th>
                <th className="p-4 font-semibold text-on-surface-muted">Actions</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-outline-variant/40">
              {inventoryLoading && (
                <tr>
                  <td colSpan={5} className="p-12 text-center">
                    <LoadingSpinner size="md" label="Loading inventory…" className="mx-auto" />
                    <p className="text-sm font-semibold text-on-surface-muted mt-3">
                      Loading inventory...
                    </p>
                  </td>
                </tr>
              )}

              {!inventoryLoading &&
                filteredItems.map((item) => {
                  const StatusIcon = getStatusIcon(item.status);

                  return (
                    <tr
                      key={item.id}
                      className="hover:bg-surface-container/50 transition-colors"
                    >
                      <td className="p-4" data-label="Item">
                        <div>
                          <p className="font-semibold text-on-surface">
                            {item.name}
                          </p>

                          <p className="text-[11px] text-on-surface-faint mt-1">
                            {item.unit}
                          </p>
                        </div>
                      </td>

                      <td className="p-4" data-label="In Stock">
                        <span
                          className={`font-bold ${
                            item.status === "OUT_OF_STOCK"
                              ? "text-danger"
                              : item.status === "LOW_STOCK"
                                ? "text-warning"
                                : "text-on-surface"
                          }`}
                        >
                          {formatStock(item.currentQuantity)}
                        </span>
                      </td>

                      <td className="p-4 text-on-surface-muted" data-label="Reorder At">
                        {item.minQuantity > 0
                          ? `${formatStock(item.minQuantity)} ${item.unit}`
                          : "—"}
                      </td>

                      <td className="p-4" data-label="Status">
                        <span
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[10px] font-bold ${getStatusClasses(
                            item.status,
                          )}`}
                        >
                          <StatusIcon className="w-3 h-3" />
                          {getStatusLabel(item.status)}
                        </span>
                      </td>

                      <td className="p-4 mobile-card-actions">
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            title="View details"
                            onClick={() => setDetailItem(item)}
                            className="p-1.5 rounded-lg text-on-surface-faint hover:text-on-surface hover:bg-surface-container-high transition-all"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </button>

                          <button
                            type="button"
                            onClick={() => setRestockItem(item)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-primary text-white text-[10px] font-bold hover:bg-primary transition-all"
                          >
                            <Plus className="w-3 h-3" />
                            Restock
                          </button>

                          <button
                            type="button"
                            title="Delete item"
                            onClick={() => deleteItemMutation.mutate(item.id)}
                            className="p-1.5 rounded-lg text-on-surface-faint hover:text-danger hover:bg-danger-container transition-all"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}

              {!inventoryLoading && filteredItems.length === 0 && (
                <tr>
                  <td colSpan={5} className="p-12 text-center">
                    <Box className="w-8 h-8 text-on-surface-faint mx-auto" />

                    <p className="text-sm font-semibold text-on-surface-muted mt-3">
                      No inventory items found
                    </p>

                    <p className="text-xs text-on-surface-muted mt-1">
                      Try changing your search or filters, or add a new item.
                    </p>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Purchase history */}
      <section className="bg-surface-container-lowest border border-outline-variant/50 rounded-2xl overflow-hidden">
        <div className="p-5 border-b border-outline-variant/50">
          <div>
            <h2 className="font-bold text-on-surface">Purchase History</h2>

            <p className="text-xs text-on-surface-muted mt-1">
              Recent stock purchases for {selectedBranch?.name ?? "the branch"}.
              Recording a purchase automatically increases stock.
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs mobile-cards">
            <thead className="bg-surface-container border-b border-outline-variant/50">
              <tr>
                <th className="p-4 font-semibold text-on-surface-muted">Item</th>
                <th className="p-4 font-semibold text-on-surface-muted">Quantity</th>
                <th className="p-4 font-semibold text-on-surface-muted">Total Cost</th>
                <th className="p-4 font-semibold text-on-surface-muted">Supplier</th>
                <th className="p-4 font-semibold text-on-surface-muted">Date</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-outline-variant/40">
              {purchaseRows.slice(0, 20).map((purchase) => (
                <tr key={purchase.id} className="hover:bg-surface-container/50">
                  <td className="p-4 font-semibold text-on-surface" data-label="Item">
                    {purchase.inventoryItemName ?? "Unknown item"}
                  </td>

                  <td className="p-4 text-on-surface-muted" data-label="Quantity">
                    {formatStock(purchase.quantity)}{" "}
                    {purchase.inventoryItemUnit ?? ""}
                  </td>

                  <td className="p-4 font-bold text-on-surface" data-label="Total Cost">
                    {formatCurrency(purchase.cost)}
                  </td>

                  <td className="p-4 text-on-surface-muted" data-label="Supplier">
                    {purchase.supplier || "—"}
                  </td>

                  <td className="p-4 text-on-surface-muted" data-label="Date">
                    {formatDate(purchase.date)}
                  </td>
                </tr>
              ))}

              {purchaseRows.length === 0 && (
                <tr>
                  <td colSpan={5} className="p-12 text-center">
                    <PackageCheck className="w-8 h-8 text-on-surface-faint mx-auto" />

                    <p className="text-sm font-semibold text-on-surface-muted mt-3">
                      No purchases recorded yet
                    </p>

                    <p className="text-xs text-on-surface-muted mt-1">
                      Use the &quot;Restock&quot; button on an inventory row to record
                    your first purchase.
                    </p>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Restock modal */}
      {restockItem && (
        <div className="modal-backdrop fixed inset-0 z-50 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="modal-card bg-surface-container-lowest rounded-2xl border border-outline-variant/50 shadow-xl max-w-md w-full p-6">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-[10px] uppercase tracking-wider text-on-surface-faint font-bold">
                  Restock
                </p>

                <h2 className="text-lg font-bold text-on-surface mt-1">
                  {restockItem.name}
                </h2>

                <p className="text-xs text-on-surface-muted mt-1">
                  Current stock: {formatStock(restockItem.currentQuantity)}{" "}
                  {restockItem.unit}
                </p>
              </div>

              <button
                type="button"
                onClick={() => setRestockItem(null)}
                className="text-on-surface-faint hover:text-on-surface text-xl"
              >
                ×
              </button>
            </div>

            <form onSubmit={handleRestock} className="mt-5 space-y-4">
              <div className="grid gap-4 grid-cols-2">
                <div>
                  <label className="block text-[10px] uppercase tracking-wider font-bold text-on-surface-faint mb-1.5">
                    Quantity ({restockItem.unit})
                  </label>
                  <input
                    type="number"
                    min="0.01"
                    step="any"
                    value={restockQty}
                    onChange={(event) => setRestockQty(event.target.value)}
                    placeholder="e.g. 10"
                    className="w-full px-3 py-2.5 bg-surface-container/40 border border-outline-variant/50 rounded-xl text-xs font-medium text-on-surface placeholder:text-on-surface-faint focus:outline-none focus:ring-2 focus:ring-primary/10 focus:border-primary"
                  />
                </div>

                <div>
                  <label className="block text-[10px] uppercase tracking-wider font-bold text-on-surface-faint mb-1.5">
                    Total Cost (ETB)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={restockCost}
                    onChange={(event) => setRestockCost(event.target.value)}
                    placeholder="e.g. 4500"
                    className="w-full px-3 py-2.5 bg-surface-container/40 border border-outline-variant/50 rounded-xl text-xs font-medium text-on-surface placeholder:text-on-surface-faint focus:outline-none focus:ring-2 focus:ring-primary/10 focus:border-primary"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[10px] uppercase tracking-wider font-bold text-on-surface-faint mb-1.5">
                  Supplier (optional)
                </label>
                <input
                  type="text"
                  value={restockSupplier}
                  onChange={(event) => setRestockSupplier(event.target.value)}
                  placeholder="e.g. Addis Wholesale"
                  className="w-full px-3 py-2.5 bg-surface-container/40 border border-outline-variant/50 rounded-xl text-xs font-medium text-on-surface placeholder:text-on-surface-faint focus:outline-none focus:ring-2 focus:ring-primary/10 focus:border-primary"
                />
              </div>

              {restockMutation.isError && (
                <p className="text-xs font-semibold text-danger">
                  Failed to record the purchase. Please try again.
                </p>
              )}

              <button
                type="submit"
                disabled={restockMutation.isPending || !(parseFloat(restockQty) > 0)}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-primary text-white rounded-xl text-xs font-semibold hover:bg-primary disabled:opacity-50 disabled:cursor-not-allowed transition-all"
              >
                {restockMutation.isPending ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <PackageCheck className="w-4 h-4" />
                )}
                <span>Restock Item</span>
              </button>
            </form>
          </div>
        </div>
      )}
      {/* Item detail modal */}
      {detailItem && (
        <div className="modal-backdrop fixed inset-0 z-50 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="modal-card bg-surface-container-lowest rounded-2xl border border-outline-variant/50 shadow-xl max-w-2xl w-full p-6">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-[10px] uppercase tracking-wider font-bold text-on-surface-faint">
                  Inventory Detail
                </p>

                <h2 className="text-lg font-bold text-on-surface mt-1">
                  {detailItem.name}
                </h2>

                <div className="inline-flex items-center gap-1.5 mt-2">
                  <span
                    className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full border text-[10px] font-bold ${getStatusClasses(
                      itemDetail?.status ?? "IN_STOCK",
                    )}`}
                  >
                    {itemDetail?.status === "LOW_STOCK"
                      ? "Low Stock"
                      : itemDetail?.status === "OUT_OF_STOCK"
                        ? "Out of Stock"
                        : "In Stock"}
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setDetailItem(null)}
                className="text-on-surface-faint hover:text-on-surface text-xl"
              >
                ×
              </button>
            </div>

            {detailLoading && (
              <div className="p-12 text-center">
                <LoadingSpinner size="md" label="Loading item details…" className="mx-auto" />
                <p className="text-sm font-semibold text-on-surface-muted mt-3">
                  Loading item details...
                </p>
              </div>
            )}

            {!detailLoading && itemDetail && (
              <>
                {/* Levels */}
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mt-5">
                  <div className="bg-surface-container/40 border border-outline-variant/50 rounded-xl p-4">
                    <p className="text-[10px] uppercase tracking-wider font-bold text-on-surface-faint">
                      In Stock
                    </p>
                    <p className="text-lg font-bold text-on-surface mt-1.5">
                      {formatStock(itemDetail.currentQuantity)}{" "}
                      <span className="text-[10px] font-semibold text-on-surface-faint">
                        {itemDetail.unit}
                      </span>
                    </p>
                  </div>

                  <div className="bg-surface-container/40 border border-outline-variant/50 rounded-xl p-4">
                    <p className="text-[10px] uppercase tracking-wider font-bold text-on-surface-faint">
                      Reorder At
                    </p>
                    <p className="text-lg font-bold text-on-surface mt-1.5">
                      {formatStock(itemDetail.minQuantity)}{" "}
                      <span className="text-[10px] font-semibold text-on-surface-faint">
                        {itemDetail.unit}
                      </span>
                    </p>
                  </div>

                  <div className="bg-surface-container/40 border border-outline-variant/50 rounded-xl p-4">
                    <p className="text-[10px] uppercase tracking-wider font-bold text-on-surface-faint">
                      Unit Cost
                    </p>
                    <p className="text-lg font-bold text-on-surface mt-1.5">
                      {formatCurrency(itemDetail.unitCost)}
                    </p>
                  </div>

                  <div className="bg-surface-container/40 border border-outline-variant/50 rounded-xl p-4">
                    <p className="text-[10px] uppercase tracking-wider font-bold text-on-surface-faint">
                      Stock Value
                    </p>
                    <p className="text-lg font-bold text-on-surface mt-1.5">
                      {formatCurrency(itemDetail.stockValue)}
                    </p>
                  </div>
                </div>

                {/* Purchase history */}
                <div className="mt-6">
                  <h3 className="text-xs font-bold text-on-surface uppercase tracking-wider">
                    Purchase History
                  </h3>

                  <div className="mt-3 overflow-hidden border border-outline-variant/50 rounded-xl">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-surface-container border-b border-outline-variant/50">
                        <tr>
                          <th className="p-3 font-semibold text-on-surface-muted">Date</th>
                          <th className="p-3 font-semibold text-on-surface-muted">Qty</th>
                          <th className="p-3 font-semibold text-on-surface-muted">Cost</th>
                          <th className="p-3 font-semibold text-on-surface-muted">Supplier</th>
                        </tr>
                      </thead>

                      <tbody className="divide-y divide-outline-variant/40">
                        {itemDetail.purchases?.length === 0 && (
                          <tr>
                            <td colSpan={4} className="p-8 text-center text-xs text-on-surface-muted">
                              No purchases for this item yet.
                            </td>
                          </tr>
                        )}

                        {itemDetail.purchases?.map((purchase) => (
                          <tr key={purchase.id}>
                            <td className="p-3 text-on-surface-muted">
                              {formatDate(purchase.date)}
                            </td>
                            <td className="p-3 font-semibold text-on-surface">
                              {formatStock(purchase.quantity)} {itemDetail.unit}
                            </td>
                            <td className="p-3 font-semibold text-on-surface">
                              {formatCurrency(
                                (purchase.cost ?? 0) * 1,
                              )}
                            </td>
                            <td className="p-3 text-on-surface-muted">
                              {purchase.supplier || "—"}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Recipes using item */}
                <div className="mt-6">
                  <h3 className="text-xs font-bold text-on-surface uppercase tracking-wider">
                    Recipes Using This Item
                  </h3>

                  <div className="mt-3 overflow-hidden border border-outline-variant/50 rounded-xl">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-surface-container border-b border-outline-variant/50">
                        <tr>
                          <th className="p-3 font-semibold text-on-surface-muted">Food</th>
                          <th className="p-3 font-semibold text-on-surface-muted">Ingredients</th>
                          <th className="p-3 font-semibold text-on-surface-muted">Recipe Cost</th>
                          <th className="p-3 font-semibold text-on-surface-muted">Margin</th>
                        </tr>
                      </thead>

                      <tbody className="divide-y divide-outline-variant/40">
                        {itemDetail.recipes?.length === 0 && (
                          <tr>
                            <td colSpan={4} className="p-8 text-center text-xs text-on-surface-muted">
                              No recipes use this item yet.
                            </td>
                          </tr>
                        )}

                        {itemDetail.recipes?.map((recipe) => (
                          <tr key={recipe.recipeId ?? recipe.foodId}>
                            <td className="p-3 font-semibold text-on-surface">
                              {recipe.foodName}
                            </td>
                            <td className="p-3 text-on-surface-muted">
                              {recipe.ingredientCount}
                            </td>
                            <td className="p-3 font-semibold text-on-surface">
                              {formatCurrency(recipe.cost)}
                            </td>
                            <td
                              className={`p-3 font-bold ${
                                recipe.margin != null && recipe.margin >= 0
                                  ? "text-success"
                                  : "text-danger"
                              }`}
                            >
                              {recipe.margin != null
                                ? formatCurrency(recipe.margin)
                                : "—"}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}