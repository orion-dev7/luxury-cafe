"use client";

import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Download,
  LayoutGrid,
  Pencil,
  Plus,
  Printer,
  QrCode,
  RefreshCw,
  Store,
  Trash2,
  Users,
} from "lucide-react";

import { useBranch } from "@/contexts/BranchContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { adminApi, type TableInput } from "@/lib/api/admin";
import type { Table, TableQrSheet } from "@/types";
import { LoadingSpinner } from "@/components/shared/LoadingSpinner";
import ErrorState from "@/components/shared/ErrorState";
import EmptyState from "@/components/shared/EmptyState";
import Modal from "@/components/shared/Modal";
import ConfirmDialog from "@/components/shared/ConfirmDialog";
import Button from "@/components/shared/Button";
import { useToast } from "@/components/shared/Toast";

interface TableFormState {
  tableNumber: string;
  label: string;
  capacity: string;
  isActive: boolean;
}

const EMPTY_FORM: TableFormState = {
  tableNumber: "",
  label: "",
  capacity: "4",
  isActive: true,
};

interface BatchFormState {
  startingNumber: string;
  count: string;
  capacity: string;
}

const EMPTY_BATCH: BatchFormState = {
  startingNumber: "1",
  count: "5",
  capacity: "4",
};

export default function AdminTablesPage() {
  const { selectedBranch, branches } = useBranch();
  const { t } = useLanguage();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Table | null>(null);
  const [form, setForm] = useState<TableFormState>(EMPTY_FORM);
  const [batchOpen, setBatchOpen] = useState(false);
  const [batchForm, setBatchForm] = useState<BatchFormState>(EMPTY_BATCH);
  const [batchResult, setBatchResult] = useState<{
    created: number;
    skipped: number[];
  } | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Table | null>(null);
  const [rotateTarget, setRotateTarget] = useState<Table | null>(null);
  const [qrTarget, setQrTarget] = useState<Table | null>(null);
  const [qrUrl, setQrUrl] = useState<string | null>(null);
  const [qrLoading, setQrLoading] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [sheetLoading, setSheetLoading] = useState(false);
  const [sheetData, setSheetData] = useState<TableQrSheet | null>(null);

  const { data: tables = [], isLoading, isError, refetch } = useQuery({
    queryKey: ["adminTables", selectedBranch?.id ?? "all"],
    queryFn: () => adminApi.getTables(),
  });

  const branchName = useMemo(() => {
    const map = new Map(branches.map((b) => [b.id, b]));
    return (branchId: string) => {
      const branch = map.get(branchId);
      return branch ? t(branch.name, branch.nameAm, branch.nameOm) : "";
    };
  }, [branches, t]);

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ["adminTables"] });
  };

  useEffect(() => {
    return () => {
      if (qrUrl) URL.revokeObjectURL(qrUrl);
    };
  }, [qrUrl]);

  const openCreate = () => {
    setEditing(null);
    setForm(EMPTY_FORM);
    setModalOpen(true);
  };

  const openEdit = (table: Table) => {
    setEditing(table);
    setForm({
      tableNumber: String(table.tableNumber),
      label: table.label ?? "",
      capacity: String(table.capacity ?? 4),
      isActive: table.isActive,
    });
    setModalOpen(true);
  };

  const saveMutation = useMutation({
    mutationFn: () => {
      const payload: TableInput = {
        tableNumber: Number(form.tableNumber),
        label: form.label.trim() || undefined,
        capacity: Number(form.capacity) || 4,
        isActive: form.isActive,
      };
      return editing
        ? adminApi.updateTable(editing.id, payload)
        : adminApi.createTable(payload);
    },
    onSuccess: () => {
      invalidate();
      setModalOpen(false);
      toast({
        title: editing ? t("Table updated") : t("Table created"),
        type: "success",
      });
    },
    onError: (err: Error) => {
      toast({
        title: t("Could not save table"),
        description: err.message,
        type: "error",
      });
    },
  });

  const batchMutation = useMutation({
    mutationFn: () =>
      adminApi.createBatchTables({
        startingNumber: Number(batchForm.startingNumber) || 1,
        count: Number(batchForm.count) || 1,
        capacity: Number(batchForm.capacity) || 4,
      }),
    onSuccess: (result) => {
      invalidate();
      setBatchResult({
        created: result.created?.length ?? 0,
        skipped: result.skipped ?? [],
      });
      toast({
        title: t("Tables generated"),
        description: `${result.created?.length ?? 0} ${t("created")}${
          result.skipped?.length
            ? `, ${result.skipped.length} ${t("skipped")}`
            : ""
        }`,
        type: "success",
      });
    },
    onError: (err: Error) => {
      toast({
        title: t("Could not generate tables"),
        description: err.message,
        type: "error",
      });
    },
  });

  const rotateMutation = useMutation({
    mutationFn: (id: string) => adminApi.rotateTableToken(id),
    onSuccess: () => {
      invalidate();
      setRotateTarget(null);
      if (qrTarget) closeQr();
      toast({
        title: t("QR code rotated"),
        description: t(
          "The previous QR code for this table no longer works. Print and place the new one.",
        ),
        type: "success",
      });
    },
    onError: (err: Error) => {
      setRotateTarget(null);
      toast({
        title: t("Could not rotate QR code"),
        description: err.message,
        type: "error",
      });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => adminApi.deleteTable(id),
    onSuccess: () => {
      invalidate();
      setDeleteTarget(null);
      toast({ title: t("Table deleted"), type: "success" });
    },
    onError: (err: Error) => {
      setDeleteTarget(null);
      toast({
        title: t("Could not delete table"),
        description: err.message,
        type: "error",
      });
    },
  });

  const openBatch = () => {
    setBatchForm(EMPTY_BATCH);
    setBatchResult(null);
    setBatchOpen(true);
  };

  function closeQr() {
    setQrTarget(null);
    setQrUrl(null);
    setQrLoading(false);
  }

  const openQr = async (table: Table) => {
    setQrTarget(table);
    setQrUrl(null);
    setQrLoading(true);
    try {
      const blob = await adminApi.getTableQrBlob(table.id);
      setQrUrl(URL.createObjectURL(blob));
    } catch (err) {
      toast({
        title: t("Could not generate QR code"),
        description: err instanceof Error ? err.message : undefined,
        type: "error",
      });
      setQrTarget(null);
    } finally {
      setQrLoading(false);
    }
  };

  const openQrSheet = async () => {
    if (!selectedBranch) return;
    setSheetLoading(true);
    try {
      const data = await adminApi.getTableQrSheet();
      setSheetData(data);
      setSheetOpen(true);
    } catch (err) {
      toast({
        title: t("Could not load QR sheet"),
        description: err instanceof Error ? err.message : undefined,
        type: "error",
      });
    } finally {
      setSheetLoading(false);
    }
  };

  const canCreate = Boolean(selectedBranch);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-on-surface tracking-tight">
            {t("Tables")}
          </h1>
          <p className="text-xs text-on-surface-muted font-medium mt-1">
            {t("Table numbers link QR codes to dine-in orders.")}
          </p>
        </div>
        <div className="flex flex-col items-end gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="secondary"
              onClick={openQrSheet}
              disabled={!canCreate || sheetLoading}
              loading={sheetLoading}
              icon={<Printer className="w-4 h-4" />}
            >
              {t("Print QR Sheet")}
            </Button>
            <Button
              variant="secondary"
              onClick={openBatch}
              disabled={!canCreate}
              icon={<LayoutGrid className="w-4 h-4" />}
            >
              {t("Generate Tables")}
            </Button>
            <Button
              onClick={openCreate}
              disabled={!canCreate}
              icon={<Plus className="w-4 h-4" />}
            >
              {t("New Table")}
            </Button>
          </div>
          {!canCreate && (
            <p className="text-[11px] text-amber-600 font-medium">
              {t("Select a specific branch first.")}
            </p>
          )}
        </div>
      </div>

      <div className="rounded-2xl border border-outline-variant/40 bg-surface-container-lowest shadow-xs overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-outline-variant/40">
          <div className="flex items-center gap-2 text-sm font-semibold text-on-surface">
            <LayoutGrid className="w-4 h-4 text-on-surface-faint" />
            {tables.length}{" "}
            {t(
              tables.length === 1 ? "table" : "tables",
              tables.length === 1 ? "ጠረጴዛ" : "ጠረጴዛዎች",
              tables.length === 1 ? "minja" : "miniiwwan",
            )}
          </div>
        </div>

        {isLoading && (
          <div className="flex items-center justify-center gap-2 py-16 text-sm text-on-surface-faint">
            <LoadingSpinner size="sm" label={t("Loading tables…")} />
            {t("Loading tables…")}
          </div>
        )}

        {isError && !isLoading && (
          <ErrorState
            title={t("Failed to load tables")}
            onRetry={() => refetch()}
            className="py-8"
          />
        )}

        {!isLoading && !isError && tables.length === 0 && (
          <EmptyState
            icon={<LayoutGrid className="w-7 h-7" />}
            title={t("No tables yet")}
            description={t(
              "Add tables one by one or generate them in a batch.",
            )}
            className="py-10"
          />
        )}

        {!isLoading && !isError && tables.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 p-4">
            {[...tables]
              .sort((a, b) => a.tableNumber - b.tableNumber)
              .map((table) => (
                <div
                  key={table.id}
                  className={`rounded-xl border p-4 flex items-start justify-between gap-3 ${
                    table.isActive
                      ? "border-outline-variant/50 bg-surface-container-lowest"
                      : "border-outline-variant/40 bg-surface-container/50 opacity-75"
                  }`}
                >
                  <div className="min-w-0">
                    <p className="text-base font-black text-on-surface">
                      {t("Table")} {table.tableNumber}
                    </p>
                    {table.label && (
                      <p className="text-[11px] font-semibold text-primary mt-0.5">
                        {table.label}
                      </p>
                    )}
                    <p className="text-[11px] text-on-surface-muted mt-1 inline-flex items-center gap-1.5">
                      <Users className="w-3.5 h-3.5" />
                      {t("Seats")}: {table.capacity ?? 4}
                    </p>
                    <p className="text-[11px] text-on-surface-faint mt-0.5 flex items-center gap-1.5">
                      {!table.isActive && (
                        <span className="font-semibold text-amber-600">
                          {t("Inactive")}
                        </span>
                      )}
                      {!selectedBranch && branchName(table.branchId) && (
                        <span className="inline-flex items-center gap-1">
                          <Store className="w-3 h-3" />
                          {branchName(table.branchId)}
                        </span>
                      )}
                    </p>
                  </div>

                  <div className="flex items-center gap-0.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => openQr(table)}
                      className="p-2 rounded-lg text-on-surface-muted hover:bg-surface-container hover:text-on-surface transition-colors"
                      aria-label={t("Show QR code")}
                      title={t("Show QR code")}
                    >
                      <QrCode className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setRotateTarget(table)}
                      className="p-2 rounded-lg text-on-surface-muted hover:bg-surface-container hover:text-on-surface transition-colors"
                      aria-label={t("Rotate QR token")}
                      title={t("Rotate QR token")}
                    >
                      <RefreshCw className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => openEdit(table)}
                      className="p-2 rounded-lg text-on-surface-muted hover:bg-surface-container hover:text-on-surface transition-colors"
                      aria-label={t("Edit")}
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(table)}
                      className="p-2 rounded-lg text-rose-600 hover:bg-rose-50 transition-colors"
                      aria-label={t("Delete")}
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
          </div>
        )}
      </div>

      {/* Create / edit modal */}
      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? t("Edit Table") : t("New Table")}
        size="sm"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!form.tableNumber.trim() || saveMutation.isPending) return;
            saveMutation.mutate();
          }}
          className="space-y-4"
        >
          <div>
            <label htmlFor="table-number" className="block text-xs font-semibold text-on-surface mb-1">
              {t("Table number")} *
            </label>
            <input
              id="table-number"
              type="number"
              min={1}
              required
              value={form.tableNumber}
              onChange={(e) =>
                setForm({ ...form, tableNumber: e.target.value })
              }
              className="w-full rounded-xl border border-outline-variant/60 bg-surface-container-lowest px-3 py-2 text-sm text-on-surface focus:border-primary focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="table-label" className="block text-xs font-semibold text-on-surface mb-1">
              {t("Label (optional)")}
            </label>
            <input
              id="table-label"
              value={form.label}
              maxLength={80}
              placeholder={t("e.g. Window, Terrace, VIP")}
              onChange={(e) => setForm({ ...form, label: e.target.value })}
              className="w-full rounded-xl border border-outline-variant/60 bg-surface-container-lowest px-3 py-2 text-sm text-on-surface focus:border-primary focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="table-capacity" className="block text-xs font-semibold text-on-surface mb-1">
              {t("Seats")}
            </label>
            <input
              id="table-capacity"
              type="number"
              min={1}
              value={form.capacity}
              onChange={(e) =>
                setForm({ ...form, capacity: e.target.value })
              }
              className="w-full rounded-xl border border-outline-variant/60 bg-surface-container-lowest px-3 py-2 text-sm text-on-surface focus:border-primary focus:outline-none"
            />
          </div>
          <label className="flex items-center gap-2 text-xs font-semibold text-on-surface">
            <input
              type="checkbox"
              checked={form.isActive}
              onChange={(e) =>
                setForm({ ...form, isActive: e.target.checked })
              }
              className="rounded border-outline-variant"
            />
            {t("Active — customers can order for this table")}
          </label>

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setModalOpen(false)}
              disabled={saveMutation.isPending}
            >
              {t("Cancel")}
            </Button>
            <Button
              type="submit"
              size="sm"
              loading={saveMutation.isPending}
              disabled={saveMutation.isPending || !form.tableNumber.trim()}
            >
              {editing ? t("Save changes") : t("Create")}
            </Button>
          </div>
        </form>
      </Modal>

      {/* Batch modal */}
      <Modal
        isOpen={batchOpen}
        onClose={() => {
          setBatchOpen(false);
          setBatchResult(null);
        }}
        title={t("Generate Tables")}
        description={t("Create a sequential range of tables for this branch.")}
        size="sm"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (batchMutation.isPending) return;
            setBatchResult(null);
            batchMutation.mutate();
          }}
          className="space-y-4"
        >
          <div className="grid grid-cols-3 gap-2">
            <div>
              <label htmlFor="batch-start" className="block text-xs font-semibold text-on-surface mb-1">
                {t("Start at")}
              </label>
              <input
                id="batch-start"
                type="number"
                min={1}
                value={batchForm.startingNumber}
                onChange={(e) =>
                  setBatchForm({ ...batchForm, startingNumber: e.target.value })
                }
                className="w-full rounded-xl border border-outline-variant/60 bg-surface-container-lowest px-3 py-2 text-sm text-on-surface focus:border-primary focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="batch-count" className="block text-xs font-semibold text-on-surface mb-1">
                {t("Count")}
              </label>
              <input
                id="batch-count"
                type="number"
                min={1}
                max={100}
                value={batchForm.count}
                onChange={(e) =>
                  setBatchForm({ ...batchForm, count: e.target.value })
                }
                className="w-full rounded-xl border border-outline-variant/60 bg-surface-container-lowest px-3 py-2 text-sm text-on-surface focus:border-primary focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="batch-capacity" className="block text-xs font-semibold text-on-surface mb-1">
                {t("Seats")}
              </label>
              <input
                id="batch-capacity"
                type="number"
                min={1}
                value={batchForm.capacity}
                onChange={(e) =>
                  setBatchForm({ ...batchForm, capacity: e.target.value })
                }
                className="w-full rounded-xl border border-outline-variant/60 bg-surface-container-lowest px-3 py-2 text-sm text-on-surface focus:border-primary focus:outline-none"
              />
            </div>
          </div>

          {batchResult && (
            <div className="rounded-xl border border-outline-variant/50 bg-surface-container/50 p-3 text-xs space-y-1">
              <p className="font-bold text-on-surface">
                {batchResult.created} {t("tables created")}
              </p>
              {batchResult.skipped.length > 0 && (
                <p className="text-on-surface-muted">
                  {t("Already existed (skipped)")}:{" "}
                  {batchResult.skipped.join(", ")}
                </p>
              )}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                setBatchOpen(false);
                setBatchResult(null);
              }}
              disabled={batchMutation.isPending}
            >
              {t("Close")}
            </Button>
            <Button
              type="submit"
              size="sm"
              loading={batchMutation.isPending}
              disabled={batchMutation.isPending}
            >
              {t("Generate")}
            </Button>
          </div>
        </form>
      </Modal>

      {/* QR preview modal */}
      <Modal
        isOpen={Boolean(qrTarget)}
        onClose={closeQr}
        title={`${t("Table")} ${qrTarget?.tableNumber ?? ""} ${t("QR code")}`}
        description={
          qrTarget
            ? [qrTarget.label, selectedBranch?.name ?? branchName(qrTarget.branchId)]
                .filter(Boolean)
                .join(" · ")
            : undefined
        }
        size="sm"
      >
        <div className="space-y-4 text-center">
          {qrLoading || !qrUrl ? (
            <div className="flex items-center justify-center gap-2 py-16 text-sm text-on-surface-muted">
              <LoadingSpinner size="sm" label={t("Generating QR code…")} />
              {t("Generating QR code…")}
            </div>
          ) : (
            <div className="mx-auto w-full max-w-xs rounded-2xl border border-outline-variant/50 bg-white p-4">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={qrUrl}
                alt={`${t("Table")} ${qrTarget?.tableNumber ?? ""} QR`}
                className="w-full h-auto"
              />
              <p className="mt-2 text-xs font-bold text-on-surface">
                {t("Scan to view the menu & order")}
              </p>
              <p className="text-[11px] text-on-surface-muted">
                {t("Table")} {qrTarget?.tableNumber}
                {qrTarget?.label ? ` · ${qrTarget.label}` : ""}
              </p>
            </div>
          )}

          <p className="text-[11px] text-on-surface-muted leading-relaxed">
            {t(
              "Customers who scan this code see the branch menu with this table selected. Rotating the token invalidates this QR code.",
            )}
          </p>

          <div className="flex flex-wrap justify-center gap-2">
            {qrUrl && (
              <a
                href={qrUrl}
                download={`table-${qrTarget?.tableNumber ?? ""}-qr.png`}
                className="inline-flex items-center gap-1.5 rounded-xl border border-outline-variant/60 px-3 py-2 text-xs font-semibold text-on-surface hover:bg-surface-container"
              >
                <Download className="w-3.5 h-3.5" />
                {t("Download PNG")}
              </a>
            )}
            {qrTarget && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setRotateTarget(qrTarget)}
                icon={<RefreshCw className="w-3.5 h-3.5" />}
              >
                {t("Rotate token")}
              </Button>
            )}
          </div>
        </div>
      </Modal>

      {/* Printable QR sheet overlay */}
      {sheetOpen && sheetData && (
        <div className="fixed inset-0 z-[100] overflow-y-auto bg-white text-black">
          <div className="no-print sticky top-0 z-10 flex flex-wrap items-center justify-between gap-3 border-b border-neutral-200 bg-white px-4 py-3">
            <div className="text-sm font-bold">
              {t("QR Sheet")} — {sheetData.branch.name}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-3 py-2 text-xs font-bold text-on-primary"
              >
                <Printer className="w-3.5 h-3.5" />
                {t("Print")}
              </button>
              <button
                type="button"
                onClick={() => setSheetOpen(false)}
                className="rounded-xl border border-neutral-300 px-3 py-2 text-xs font-semibold text-neutral-700"
              >
                {t("Close")}
              </button>
            </div>
          </div>

          <div className="print-isolated qr-sheet-print mx-auto max-w-5xl p-6">
            <div className="mb-6 text-center">
              <h1 className="text-2xl font-black">
                {sheetData.branch.name}
              </h1>
              {sheetData.branch.nameAm && (
                <p className="text-sm text-neutral-600">
                  {sheetData.branch.nameAm}
                </p>
              )}
              <p className="mt-1 text-xs text-neutral-500">
                {t("Scan the QR code on your table to view the menu and order.")}
              </p>
            </div>

            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
              {sheetData.tables
                .filter((item) => item.isActive)
                .sort((a, b) => a.tableNumber - b.tableNumber)
                .map((item) => (
                  <div
                    key={item.id}
                    className="qr-sheet-card flex break-inside-avoid flex-col items-center rounded-2xl border border-neutral-300 p-5 text-center"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={item.qrDataUrl}
                      alt={`Table ${item.tableNumber} QR`}
                      className="h-44 w-44"
                    />
                    <p className="mt-3 text-lg font-black">
                      {t("Table")} {item.tableNumber}
                    </p>
                    {item.label && (
                      <p className="text-xs font-semibold text-neutral-600">
                        {item.label}
                      </p>
                    )}
                    <p className="mt-1 text-[11px] text-neutral-500">
                      {t("Scan to view menu & order")}
                    </p>
                  </div>
                ))}
            </div>
          </div>
        </div>
      )}

      <ConfirmDialog
        isOpen={Boolean(rotateTarget)}
        onClose={() => setRotateTarget(null)}
        onConfirm={() => {
          if (rotateTarget) rotateMutation.mutate(rotateTarget.id);
        }}
        title={t("Rotate QR token?")}
        description={
          rotateTarget
            ? `${t("Rotate")} ${t("Table")} ${rotateTarget.tableNumber}? ${t(
                "The table's existing printed QR code will stop working immediately. You will need to print and place the new code.",
              )}`
            : undefined
        }
        confirmLabel={t("Rotate token")}
        variant="danger"
        loading={rotateMutation.isPending}
      />

      <ConfirmDialog
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) deleteMutation.mutate(deleteTarget.id);
        }}
        title={t("Delete table?")}
        description={
          deleteTarget
            ? `${t("Delete")} ${t("Table")} ${deleteTarget.tableNumber}? ${t("This cannot be undone.")}`
            : undefined
        }
        confirmLabel={t("Delete")}
        variant="danger"
        loading={deleteMutation.isPending}
      />
    </div>
  );
}
