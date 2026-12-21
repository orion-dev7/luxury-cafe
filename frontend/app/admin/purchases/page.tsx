"use client";

import { useCallback, useMemo, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Boxes,
  Loader2,
  PackagePlus,
  Plus,
  Search,
  ShoppingCart,
  Truck,
  X,
} from "lucide-react";

import { useBranch } from "@/contexts/BranchContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { adminApi } from "@/lib/api/admin";
import { Purchase } from "@/types/purchase";
import ExportButton, { type ExportAction } from "@/components/admin/ExportButton";
import { toCSV, downloadCSV, dateStamp } from "@/lib/export/csv";
import { printSelector } from "@/lib/export/pdf";
import { LoadingSpinner } from "@/components/shared/LoadingSpinner";
import EmptyState from "@/components/shared/EmptyState";
import ErrorState from "@/components/shared/ErrorState";
import { formatCurrency, formatDateTime } from "@/lib/format";

type ItemFilter = "ALL" | string;

function formatStock(value: number) {
  return Number.isInteger(value) ? String(value) : value.toFixed(2);
}

function formatDate(value: string) {
  return formatDateTime(value) || "—";
}

export default function PurchasesPage() {
  const { selectedBranch } = useBranch();
  const queryClient = useQueryClient();
  const { t } = useLanguage();

  const [search, setSearch] = useState("");
  const [itemFilter, setItemFilter] = useState<ItemFilter>("ALL");
  const [showForm, setShowForm] = useState(false);

  const [formItemId, setFormItemId] = useState("");
  const [formQuantity, setFormQuantity] = useState("");
  const [formCost, setFormCost] = useState("");
  const [formSupplier, setFormSupplier] = useState("");
  const [formDate, setFormDate] = useState("");

  const { data: purchases = [], isLoading, isError } = useQuery({
    queryKey: ["adminPurchases", selectedBranch?.id],
    queryFn: () => adminApi.getPurchases(selectedBranch?.id),
  });

  const { data: inventoryItems = [] } = useQuery({
    queryKey: ["adminInventory", selectedBranch?.id],
    queryFn: () => adminApi.getInventoryItems(selectedBranch?.id),
  });

  const createMutation = useMutation({
    mutationFn: adminApi.createPurchase,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["adminPurchases"] });
      queryClient.invalidateQueries({ queryKey: ["adminInventory"] });
      queryClient.invalidateQueries({ queryKey: ["adminInventoryItemDetail"] });
      queryClient.invalidateQueries({ queryKey: ["adminActivityLogs"] });
      queryClient.invalidateQueries({ queryKey: ["adminReports"] });
      setShowForm(false);
      setFormItemId("");
      setFormQuantity("");
      setFormCost("");
      setFormSupplier("");
      setFormDate("");
    },
  });

  const itemNames = useMemo(() => {
    const map = new Map<string, { name: string; unit?: string }>();
    for (const item of inventoryItems) {
      map.set(item.id, { name: item.name, unit: item.unit });
    }
    return map;
  }, [inventoryItems]);

  type PurchaseCatalog =
  | string
  | { id?: string; _id?: string; name?: string; unit?: string };

  const normalizeItemId = useCallback(
    (value: PurchaseCatalog | undefined): string => {
      if (!value) return "";
      if (typeof value === "string") return value;
      return value.id ?? value._id ?? "";
    },
    [],
  );

  const resolveItem = useCallback(
    (purchase: Purchase): { name: string; unit?: string } => {
      const catalog = purchase.inventoryItemId as unknown as PurchaseCatalog;
      if (typeof catalog === "object" && catalog !== null) {
        if (catalog.name) return { name: catalog.name, unit: catalog.unit };
        const id = normalizeItemId(catalog);
        const known = id ? itemNames.get(id) : undefined;
        if (known) return known;
      }
      const id = normalizeItemId(purchase.inventoryItemId as unknown as PurchaseCatalog);
      const known = id ? itemNames.get(id) : undefined;
      if (known) return known;
      return { name: purchase.inventoryItemName ?? "Unknown item", unit: purchase.inventoryItemUnit };
    },
    [normalizeItemId, itemNames],
  );

  const branchPurchases = useMemo(() => {
    if (!selectedBranch?.id) return purchases;
    return purchases.filter((purchase) => purchase.branchId === selectedBranch.id);
  }, [purchases, selectedBranch]);

  const filteredPurchases = useMemo(() => {
    const normalized = search.trim().toLowerCase();

    return branchPurchases.filter((purchase) => {
      const item = resolveItem(purchase);

      const matchesSearch =
        !normalized ||
        item.name.toLowerCase().includes(normalized) ||
        (purchase.supplier ?? "").toLowerCase().includes(normalized);

      const matchesItem =
        itemFilter === "ALL" || normalizeItemId(purchase.inventoryItemId) === itemFilter;

      return matchesSearch && matchesItem;
    });
  }, [branchPurchases, search, itemFilter, resolveItem, normalizeItemId]);

  const itemOptions = useMemo(() => {
    const seen = new Map<string, { name: string }>();
    for (const purchase of branchPurchases) {
      const item = resolveItem(purchase);
      const id = normalizeItemId(purchase.inventoryItemId);
      if (id && !seen.has(id)) seen.set(id, { name: item.name });
    }
    for (const item of inventoryItems) {
      if (!seen.has(item.id)) seen.set(item.id, { name: item.name });
    }
    return [...seen.entries()].map(([id, { name }]) => ({ id, name }));
  }, [branchPurchases, inventoryItems, resolveItem, normalizeItemId]);

  const summary = useMemo(() => {
    const totalSpent = branchPurchases.reduce(
      (sum, purchase) => sum + (purchase.cost ?? 0),
      0,
    );
    const unitsStocked = branchPurchases.reduce(
      (sum, purchase) => sum + (purchase.quantity ?? 0),
      0,
    );
    const suppliers = new Set(
      branchPurchases.map((p) => (p.supplier ?? "").trim()).filter(Boolean),
    );
    return {
      totalSpent,
      recordCount: branchPurchases.length,
      unitsStocked,
      supplierCount: suppliers.size,
    };
  }, [branchPurchases]);

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const quantity = parseFloat(formQuantity);
    const cost = parseFloat(formCost);
    if (!formItemId || !(quantity > 0) || !(cost > 0)) return;

    createMutation.mutate({
      inventoryItemId: formItemId,
      quantity,
      cost,
      supplier: formSupplier.trim() || undefined,
      date: formDate || undefined,
    });
  };

  const handleExport = async (action: ExportAction) => {
    const rows = filteredPurchases.map((purchase) => ({
      Item: resolveItem(purchase).name,
      Quantity: formatStock(purchase.quantity),
      Cost: purchase.cost.toFixed(2),
      Total: (purchase.cost ?? 0).toFixed(2),
      Supplier: purchase.supplier ?? "",
      Date: formatDate(purchase.date),
    }));

    if (action === "csv") {
      downloadCSV(`purchases-${dateStamp()}.csv`, toCSV(rows));
    } else if (action === "print") {
      await printSelector("#purchases-table-print", `Purchases · ${filteredPurchases.length} records`);
    }
  };

  const selectedFormItemId = formItemId;
  // Show form-scoped inventory lookup for item selection (all inventory items in branch).
  const formInventoryOptions = useMemo(() => {
    return [...inventoryItems]
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((item) => ({
        id: item.id,
        name: item.name,
        unit: item.unit,
        currentQuantity: item.currentQuantity,
      }));
  }, [inventoryItems]);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-on-surface">
            {t("Purchases")}
          </h1>

          <p className="text-xs text-on-surface-muted mt-1">
            {t("Track stock intake and supplier purchases across the menu.")}
          </p>
        </div>

        <div className="flex items-center gap-2">
          <ExportButton onExport={handleExport} allowPdf={false} label={t("Export")} />
          <button
            type="button"
            onClick={() => setShowForm((value) => !value)}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-primary text-white rounded-xl text-xs font-semibold hover:bg-primary transition-all"
          >
            {showForm ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
            <span>{showForm ? t("Close Form") : t("New Purchase")}</span>
          </button>
        </div>
      </div>

      {showForm && (
        <form
          onSubmit={handleCreate}
          className="bg-surface-container-lowest border border-outline-variant/50 rounded-2xl p-5 space-y-4"
        >
          <div>
            <h2 className="font-bold text-on-surface text-sm">{t("Record a Purchase")}</h2>
            <p className="text-xs text-on-surface-muted mt-0.5">
              {t("Adds stock to the selected inventory item instantly.")}
            </p>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <div className="lg:col-span-2">
              <label className="block text-[10px] uppercase tracking-wider font-bold text-on-surface-faint mb-1.5">
                {t("Inventory Item")}
              </label>
              <select
                value={selectedFormItemId}
                onChange={(event) => setFormItemId(event.target.value)}
                className="w-full px-3 py-2.5 bg-surface-container/40 border border-outline-variant/50 rounded-xl text-xs font-medium text-on-surface focus:outline-none focus:ring-2 focus:ring-primary/10 focus:border-primary"
              >
                <option value="">{t("Select an item…")}</option>
                {formInventoryOptions.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.name} · {formatStock(item.currentQuantity)} {item.unit} in stock
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[10px] uppercase tracking-wider font-bold text-on-surface-faint mb-1.5">
                {t("Quantity")}
              </label>
              <input
                type="number"
                min="0.01"
                step="0.01"
                value={formQuantity}
                onChange={(event) => setFormQuantity(event.target.value)}
                placeholder="e.g. 10"
                className="w-full px-3 py-2.5 bg-surface-container/40 border border-outline-variant/50 rounded-xl text-xs font-medium text-on-surface placeholder:text-on-surface-faint focus:outline-none focus:ring-2 focus:ring-primary/10 focus:border-primary"
              />
            </div>

            <div>
              <label className="block text-[10px] uppercase tracking-wider font-bold text-on-surface-faint mb-1.5">
                {t("Cost (ETB)")}
              </label>
              <input
                type="number"
                min="0.01"
                step="0.01"
                value={formCost}
                onChange={(event) => setFormCost(event.target.value)}
                placeholder="e.g. 1200.00"
                className="w-full px-3 py-2.5 bg-surface-container/40 border border-outline-variant/50 rounded-xl text-xs font-medium text-on-surface placeholder:text-on-surface-faint focus:outline-none focus:ring-2 focus:ring-primary/10 focus:border-primary"
              />
            </div>

            <div>
              <label className="block text-[10px] uppercase tracking-wider font-bold text-on-surface-faint mb-1.5">
                {t("Supplier")}
              </label>
              <input
                type="text"
                value={formSupplier}
                onChange={(event) => setFormSupplier(event.target.value)}
                placeholder="e.g. Meskerem Trading"
                className="w-full px-3 py-2.5 bg-surface-container/40 border border-outline-variant/50 rounded-xl text-xs font-medium text-on-surface placeholder:text-on-surface-faint focus:outline-none focus:ring-2 focus:ring-primary/10 focus:border-primary"
              />
            </div>

            <div>
              <label className="block text-[10px] uppercase tracking-wider font-bold text-on-surface-faint mb-1.5">
                {t("Date")}
              </label>
              <input
                type="date"
                value={formDate}
                onChange={(event) => setFormDate(event.target.value)}
                className="w-full px-3 py-2.5 bg-surface-container/40 border border-outline-variant/50 rounded-xl text-xs font-medium text-on-surface focus:outline-none focus:ring-2 focus:ring-primary/10 focus:border-primary"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-3">
            {createMutation.isError && (
              <p className="text-xs font-semibold text-red-600">
                {t("Failed to record purchase. Please try again.")}
              </p>
            )}

            <button
              type="submit"
              disabled={
                createMutation.isPending ||
                !formItemId ||
                !(parseFloat(formQuantity) > 0) ||
                !(parseFloat(formCost) > 0)
              }
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-primary text-white rounded-xl text-xs font-semibold hover:bg-primary disabled:opacity-50 disabled:cursor-not-allowed transition-all"
            >
              {createMutation.isPending ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <PackagePlus className="w-4 h-4" />
              )}
              <span>{t("Save Purchase")}</span>
            </button>
          </div>
        </form>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-surface-container-lowest border border-outline-variant/50 rounded-2xl p-5">
          <div className="flex items-center justify-between">
            <p className="text-xs text-on-surface-muted">Total Spent</p>

            <div className="w-9 h-9 rounded-xl bg-emerald-50 flex items-center justify-center">
              <ShoppingCart className="w-4 h-4 text-emerald-600" />
            </div>
          </div>

          <p className="text-2xl font-bold text-on-surface mt-3">
            {formatCurrency(summary.totalSpent)}
          </p>
        </div>

        <div className="bg-surface-container-lowest border border-outline-variant/50 rounded-2xl p-5">
          <div className="flex items-center justify-between">
            <p className="text-xs text-on-surface-muted">{t("Purchase Records")}</p>

            <div className="w-9 h-9 rounded-xl bg-surface-container-high flex items-center justify-center">
              <Boxes className="w-4 h-4 text-on-surface-muted" />
            </div>
          </div>

          <p className="text-2xl font-bold text-on-surface mt-3">
            {summary.recordCount}
          </p>
        </div>

        <div className="bg-surface-container-lowest border border-outline-variant/50 rounded-2xl p-5">
          <div className="flex items-center justify-between">
            <p className="text-xs text-on-surface-muted">{t("Units Stocked")}</p>

            <div className="w-9 h-9 rounded-xl bg-sky-50 flex items-center justify-center">
              <PackagePlus className="w-4 h-4 text-sky-600" />
            </div>
          </div>

          <p className="text-2xl font-bold text-on-surface mt-3">
            {formatStock(summary.unitsStocked)}
          </p>
        </div>

        <div className="bg-surface-container-lowest border border-outline-variant/50 rounded-2xl p-5">
          <div className="flex items-center justify-between">
            <p className="text-xs text-on-surface-muted">{t("Suppliers")}</p>

            <div className="w-9 h-9 rounded-xl bg-amber-50 flex items-center justify-center">
              <Truck className="w-4 h-4 text-amber-600" />
            </div>
          </div>

          <p className="text-2xl font-bold text-on-surface mt-3">
            {summary.supplierCount}
          </p>
        </div>
      </div>

      <section id="purchases-table-print" className="bg-surface-container-lowest border border-outline-variant/50 rounded-2xl overflow-hidden">
        <div className="p-5 border-b border-outline-variant/50">
          <div className="flex flex-col lg:flex-row gap-3 lg:items-center lg:justify-between">
            <div>
              <h2 className="font-bold text-on-surface">{t("Purchase History")}</h2>

              <p className="text-xs text-on-surface-muted mt-1">
                {t("Every stock intake across")} {selectedBranch?.name ?? t("the branch")}.
              </p>
            </div>

            <div className="relative w-full lg:w-80">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-on-surface-faint" />

              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder={t("Search item or supplier...")}
                className="w-full pl-9 pr-3 py-2.5 bg-surface-container/40 border border-outline-variant/50 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-primary/10 focus:border-primary"
              />
            </div>
          </div>

          {itemOptions.length > 1 && (
            <div className="flex flex-wrap gap-2 mt-4">
              <button
                type="button"
                onClick={() => setItemFilter("ALL")}
                className={`px-3 py-2 rounded-xl text-xs font-semibold ${
                  itemFilter === "ALL"
                    ? "bg-primary text-white"
                    : "bg-surface-container-lowest border border-outline-variant/50 text-on-surface-muted hover:bg-surface-container"
                }`}
              >
                {t("All Items")}
              </button>

              {itemOptions.slice(0, 20).map((option) => (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => setItemFilter(option.id)}
                  className={`px-3 py-2 rounded-xl text-xs font-semibold ${
                    itemFilter === option.id
                      ? "bg-primary text-white"
                      : "bg-surface-container-lowest border border-outline-variant/50 text-on-surface-muted hover:bg-surface-container"
                  }`}
                >
                  {option.name}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs mobile-cards">
            <thead className="bg-surface-container border-b border-outline-variant/50">
              <tr>
                <th className="p-4 font-semibold text-on-surface-muted">{t("Item")}</th>

                <th className="p-4 font-semibold text-on-surface-muted">{t("Quantity")}</th>

                <th className="p-4 font-semibold text-on-surface-muted">{t("Cost")}</th>

                <th className="p-4 font-semibold text-on-surface-muted">{t("Supplier")}</th>

                <th className="p-4 font-semibold text-on-surface-muted">{t("Date")}</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-outline-variant/40">
              {isLoading && (
                <tr>
                  <td colSpan={5} className="p-12 text-center">
                    <LoadingSpinner size="md" label={t("Loading purchases…")} className="mx-auto" />
                    <p className="text-sm font-semibold text-on-surface-muted mt-3">
                      {t("Loading purchases...")}
                    </p>
                  </td>
                </tr>
              )}

              {isError && !isLoading && (
                <tr>
                  <td colSpan={5} className="p-6">
                    <ErrorState
                      title="Failed to load purchases"
                      description="Please try again in a moment."
                      className="py-6"
                    />
                  </td>
                </tr>
              )}

              {!isLoading &&
                !isError &&
                filteredPurchases.map((purchase) => {
                  const item = resolveItem(purchase);
                  return (
                    <tr
                      key={purchase.id}
                      className="hover:bg-surface-container/50 transition-colors"
                    >
                      <td className="p-4 font-semibold text-on-surface" data-label="Item">
                        {item.name}
                        {item.unit ? (
                          <span className="ml-1.5 text-on-surface-faint font-normal">
                            · {item.unit}
                          </span>
                        ) : null}
                      </td>

                      <td className="p-4 text-on-surface-muted" data-label="Quantity">
                        {formatStock(purchase.quantity)}
                        {item.unit ? ` ${item.unit}` : ""}
                      </td>

                      <td className="p-4 font-bold text-on-surface" data-label="Cost">
                        {formatCurrency(purchase.cost)}
                      </td>

                      <td className="p-4 text-on-surface-muted" data-label="Supplier">
                        {purchase.supplier ?? "—"}
                      </td>

                      <td className="p-4 text-on-surface-muted" data-label="Date">
                        {formatDate(purchase.date)}
                      </td>
                    </tr>
                  );
                })}

              {!isLoading && !isError && filteredPurchases.length === 0 && (
                <tr>
                  <td colSpan={5} className="p-6 text-center">
                    <EmptyState
                      icon={<Truck className="w-7 h-7" />}
                      title={t("No purchases found")}
                      description={t("Try changing your search or filter, or record a new purchase.")}
                    />
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}