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
import { adminErrorMessage } from "@/lib/adminErrors";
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
        title: editing ? t("Table updated", "ጠረጴዛ ተሻሽሏል", "Minjaan haaromfameera") : t("Table created", "ጠረጴዛ ተፈጥሯል", "Minjaan uumameera"),
        type: "success",
      });
    },
    onError: (err: Error) => {
      toast({
        title: t("Could not save table", "ጠረጴዛውን ማስቀመጥ አልተቻለም", "Minjaa olkaawuu hin dandeenye"),
        description: adminErrorMessage(err, t),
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
        title: t("Tables generated", "ጠረጴዛዎች ተፈጥረዋል", "Miniiwwan uumamaniiru"),
        description: `${result.created?.length ?? 0} ${t("created", "ተፈጠረ", "uumame")}${
          result.skipped?.length
            ? `, ${result.skipped.length} ${t("skipped", "ተዘሏል", "darbameera")}`
            : ""
        }`,
        type: "success",
      });
    },
    onError: (err: Error) => {
      toast({
        title: t("Could not generate tables", "ጠረጴዛዎችን መፍጠር አልተቻለም", "Miniiwwan uumuu hin dandeenye"),
        description: adminErrorMessage(err, t),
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
        title: t("QR code rotated", "QR ኮዱ ተቀይሯል", "QR koodiin jijjiirameera"),
        description: t("The previous QR code for this table no longer works. Print and place the new one.", "ለዚህ ጠረጴዛ የነበረው QR ኮድ ከእንግዲህ አይሰራም። አዲሱን አትመው ያስቀምጡ።", "QR koodiin minjaa kanaaf duraa ture amma hin hojjetu. Haaraa maxxansiitii dhiyeessi."),
        type: "success",
      });
    },
    onError: (err: Error) => {
      setRotateTarget(null);
      toast({
        title: t("Could not rotate QR code", "QR ኮዱን መቀየር አልተቻለም", "QR koodii jijjiiruu hin dandeenye"),
        description: adminErrorMessage(err, t),
        type: "error",
      });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => adminApi.deleteTable(id),
    onSuccess: () => {
      invalidate();
      setDeleteTarget(null);
      toast({ title: t("Table deleted", "ጠረጴዛ ተሰርዟል", "Minjaan haqameera"), type: "success" });
    },
    onError: (err: Error) => {
      setDeleteTarget(null);
      toast({
        title: t("Could not delete table", "ጠረጴዛውን መሰረዝ አልተቻለም", "Minjaa haquu hin dandeenye"),
        description: adminErrorMessage(err, t),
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
        title: t("Could not generate QR code", "QR ኮድ መፍጠር አልተቻለም", "QR koodii uumuu hin dandeenye"),
        description: adminErrorMessage(err, t),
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
        title: t("Could not load QR sheet", "የQR ሉህ መጫን አልተቻለም", "Waraqaa QR fe'uu hin dandeenye"),
        description: adminErrorMessage(err, t),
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
            {t("Tables", "ጠረጴዛዎች", "Miniiwwan")}
          </h1>
          <p className="text-xs text-on-surface-muted font-medium mt-1">
            {t("Table numbers link QR codes to dine-in orders.", "የጠረጴዛ ቁጥሮች QR ኮዶችን ከበቦታው ትዕዛዞች ጋር ያገናኛሉ።", "Lakkoofsawwan minjaa QR koodota ajajawwan asitti nyaatamaniin wal qunnamsiisu.")}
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
              {t("Print QR Sheet", "የQR ሉህ አትም", "Waraqaa QR Maxxansi")}
            </Button>
            <Button
              variant="secondary"
              onClick={openBatch}
              disabled={!canCreate}
              icon={<LayoutGrid className="w-4 h-4" />}
            >
              {t("Generate Tables", "ጠረጴዛዎችን ፍጠር", "Miniiwwan Uumi")}
            </Button>
            <Button
              onClick={openCreate}
              disabled={!canCreate}
              icon={<Plus className="w-4 h-4" />}
            >
              {t("New Table", "አዲስ ጠረጴዛ", "Minjaa Haaraa")}
            </Button>
          </div>
          {!canCreate && (
            <p className="text-[11px] text-warning font-medium">
              {t("Select a specific branch first.", "መጀመሪያ የተወሰነ ቅርንጫፍ ይምረጡ።", "Duraan damee murtaa'e filadhu.")}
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
            <LoadingSpinner size="sm" label={t("Loading tables…", "ጠረጴዛዎችን በመጫን ላይ…", "Miniiwwan fe'aa jira…")} />
            {t("Loading tables…", "ጠረጴዛዎችን በመጫን ላይ…", "Miniiwwan fe'aa jira…")}
          </div>
        )}

        {isError && !isLoading && (
          <ErrorState
            title={t("Failed to load tables", "ጠረጴዛዎችን መጫን አልተሳካም", "Miniiwwan fe'uu hin milkoofne")}
            onRetry={() => refetch()}
            className="py-8"
          />
        )}

        {!isLoading && !isError && tables.length === 0 && (
          <EmptyState
            icon={<LayoutGrid className="w-7 h-7" />}
            title={t("No tables yet", "እስካሁን ጠረጴዛ የለም", "Ammaaf minjaan hin jiru")}
            description={t("Add tables one by one or generate them in a batch.", "ጠረጴዛዎችን አንድ በአንድ ጨምር ወይም በቡድን ፍጠር።", "Miniiwwan tokko tokkoon dabali ykn gareen uumi.")}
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
                      {t("Table", "ጠረጴዛ", "Minii")} {table.tableNumber}
                    </p>
                    {table.label && (
                      <p className="text-[11px] font-semibold text-primary mt-0.5">
                        {table.label}
                      </p>
                    )}
                    <p className="text-[11px] text-on-surface-muted mt-1 inline-flex items-center gap-1.5">
                      <Users className="w-3.5 h-3.5" />
                      {t("Seats", "መቀመጫዎች", "Teessuma")}: {table.capacity ?? 4}
                    </p>
                    <p className="text-[11px] text-on-surface-faint mt-0.5 flex items-center gap-1.5">
                      {!table.isActive && (
                        <span className="font-semibold text-warning">
                          {t("Inactive", "የቦረቀ", "Dhaabate")}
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

                  <div className="flex shrink-0 flex-wrap items-center justify-end gap-0.5">
                    <button
                      type="button"
                      onClick={() => openQr(table)}
                      className="flex h-11 w-11 items-center justify-center rounded-xl text-on-surface-muted transition-colors hover:bg-surface-container hover:text-on-surface"
                      aria-label={t("Show QR code", "QR ኮድ አሳይ", "QR koodii agarsiisi")}
                      title={t("Show QR code", "QR ኮድ አሳይ", "QR koodii agarsiisi")}
                    >
                      <QrCode className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setRotateTarget(table)}
                      className="flex h-11 w-11 items-center justify-center rounded-xl text-on-surface-muted transition-colors hover:bg-surface-container hover:text-on-surface"
                      aria-label={t("Rotate QR token", "የQR ቶከን ቀይር", "Token QR jijjiiri")}
                      title={t("Rotate QR token", "የQR ቶከን ቀይር", "Token QR jijjiiri")}
                    >
                      <RefreshCw className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => openEdit(table)}
                      className="flex h-11 w-11 items-center justify-center rounded-xl text-on-surface-muted transition-colors hover:bg-surface-container hover:text-on-surface"
                      aria-label={t("Edit", "አርትዕ", "Gulaali")}
                    >
                      <Pencil className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(table)}
                      className="flex h-11 w-11 items-center justify-center rounded-xl text-danger transition-colors hover:bg-danger-container"
                      aria-label={t("Delete", "ሰርዝ", "Haqi")}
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
        title={editing ? t("Edit Table", "ጠረጴዛ አርትዕ", "Minjaa Gulaali") : t("New Table", "አዲስ ጠረጴዛ", "Minjaa Haaraa")}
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
              {t("Table number", "የጠረጴዛ ቁጥር", "Lakkoofsa Minjaa")} *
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
              className="min-h-11 w-full rounded-xl border border-outline-variant/60 bg-surface-container-lowest px-3 py-2 text-sm text-on-surface focus:border-primary focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="table-label" className="block text-xs font-semibold text-on-surface mb-1">
              {t("Label (optional)", "ምልክት (አማራጭ)", "Mallattoo (filannoo)")}
            </label>
            <input
              id="table-label"
              value={form.label}
              maxLength={80}
              placeholder={t("e.g. Window, Terrace, VIP", "ለምሳሌ መስኮት፣ በረንዳ፣ VIP", "fkn Window, Terrace, VIP")}
              onChange={(e) => setForm({ ...form, label: e.target.value })}
              className="min-h-11 w-full rounded-xl border border-outline-variant/60 bg-surface-container-lowest px-3 py-2 text-sm text-on-surface focus:border-primary focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="table-capacity" className="block text-xs font-semibold text-on-surface mb-1">
              {t("Seats", "መቀመጫዎች", "Teessuma")}
            </label>
            <input
              id="table-capacity"
              type="number"
              min={1}
              value={form.capacity}
              onChange={(e) =>
                setForm({ ...form, capacity: e.target.value })
              }
              className="min-h-11 w-full rounded-xl border border-outline-variant/60 bg-surface-container-lowest px-3 py-2 text-sm text-on-surface focus:border-primary focus:outline-none"
            />
          </div>
          <label className="inline-flex min-h-11 items-center gap-2 text-xs font-semibold text-on-surface">
            <input
              type="checkbox"
              checked={form.isActive}
              onChange={(e) =>
                setForm({ ...form, isActive: e.target.checked })
              }
              className="rounded border-outline-variant"
            />
            {t("Active — customers can order for this table", "ንቁ — ደንበኞች ለዚህ ጠረጴዛ ማዘዝ ይችላሉ", "Socho'aa — maamiltoonni minjaa kanaaf ajajuu danda'u")}
          </label>

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="ghost"
              size="sm" className="min-h-11"
              onClick={() => setModalOpen(false)}
              disabled={saveMutation.isPending}
            >
              {t("Cancel", "ሰርዝ", "Haqi")}
            </Button>
            <Button
              type="submit"
              size="sm" className="min-h-11"
              loading={saveMutation.isPending}
              disabled={saveMutation.isPending || !form.tableNumber.trim()}
            >
              {editing ? t("Save changes", "ለውጦችን አስቀምጥ", "Jijjiirama olkaa'i") : t("Create", "ፍጠር", "Uumi")}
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
        title={t("Generate Tables", "ጠረጴዛዎችን ፍጠር", "Miniiwwan Uumi")}
        description={t("Create a sequential range of tables for this branch.", "ለዚህ ቅርንጫፍ ተከታታይ የጠረጴዛ ቁጥሮች ፍጠር።", "Damee kanaaf miniiwwan lakkoofsa itti aanu uumi.")}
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
                {t("Start at", "ጀምር ከ", "Jalqaba irraa")}
              </label>
              <input
                id="batch-start"
                type="number"
                min={1}
                value={batchForm.startingNumber}
                onChange={(e) =>
                  setBatchForm({ ...batchForm, startingNumber: e.target.value })
                }
                className="min-h-11 w-full rounded-xl border border-outline-variant/60 bg-surface-container-lowest px-3 py-2 text-sm text-on-surface focus:border-primary focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="batch-count" className="block text-xs font-semibold text-on-surface mb-1">
                {t("Count", "ብዛት", "Baay'ina")}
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
                className="min-h-11 w-full rounded-xl border border-outline-variant/60 bg-surface-container-lowest px-3 py-2 text-sm text-on-surface focus:border-primary focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="batch-capacity" className="block text-xs font-semibold text-on-surface mb-1">
                {t("Seats", "መቀመጫዎች", "Teessuma")}
              </label>
              <input
                id="batch-capacity"
                type="number"
                min={1}
                value={batchForm.capacity}
                onChange={(e) =>
                  setBatchForm({ ...batchForm, capacity: e.target.value })
                }
                className="min-h-11 w-full rounded-xl border border-outline-variant/60 bg-surface-container-lowest px-3 py-2 text-sm text-on-surface focus:border-primary focus:outline-none"
              />
            </div>
          </div>

          {batchResult && (
            <div className="rounded-xl border border-outline-variant/50 bg-surface-container/50 p-3 text-xs space-y-1">
              <p className="font-bold text-on-surface">
                {batchResult.created} {t("tables created", "ጠረጴዛዎች ተፈጥረዋል", "miniiwwan uumamaniiru")}
              </p>
              {batchResult.skipped.length > 0 && (
                <p className="text-on-surface-muted">
                  {t("Already existed (skipped)", "አስቀድሞ ነበር (ተዘሏል)", "Dursee jira (darbameera)")}:{" "}
                  {batchResult.skipped.join(", ")}
                </p>
              )}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="ghost"
              size="sm" className="min-h-11"
              onClick={() => {
                setBatchOpen(false);
                setBatchResult(null);
              }}
              disabled={batchMutation.isPending}
            >
              {t("Close", "ዝጋ", "Cufi")}
            </Button>
            <Button
              type="submit"
              size="sm" className="min-h-11"
              loading={batchMutation.isPending}
              disabled={batchMutation.isPending}
            >
              {t("Generate", "ፍጠር", "Uumi")}
            </Button>
          </div>
        </form>
      </Modal>

      {/* QR preview modal */}
      <Modal
        isOpen={Boolean(qrTarget)}
        onClose={closeQr}
        title={`${t("Table", "ጠረጴዛ", "Minii")} ${qrTarget?.tableNumber ?? ""} ${t("QR code", "QR ኮድ", "QR koodii")}`}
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
              <LoadingSpinner size="sm" label={t("Generating QR code…", "QR ኮድ በመፍጠር ላይ…", "QR koodii uumaa jira…")} />
              {t("Generating QR code…", "QR ኮድ በመፍጠር ላይ…", "QR koodii uumaa jira…")}
            </div>
          ) : (
            <div className="mx-auto w-full max-w-xs rounded-2xl border border-outline-variant/50 bg-white p-4">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={qrUrl}
                alt={`${t("Table", "ጠረጴዛ", "Minii")} ${qrTarget?.tableNumber ?? ""} QR`}
                className="w-full h-auto"
              />
              <p className="mt-2 text-xs font-bold text-on-surface">
                {t("Scan to view the menu & order", "ምናሌውን ለማየት እና ለማዘዝ ይቃኙ", "Menyuu ilaaluuf fi ajajuuf scan godhi")}
              </p>
              <p className="text-[11px] text-on-surface-muted">
                {t("Table", "ጠረጴዛ", "Minii")} {qrTarget?.tableNumber}
                {qrTarget?.label ? ` · ${qrTarget.label}` : ""}
              </p>
            </div>
          )}

          <p className="text-[11px] text-on-surface-muted leading-relaxed">
            {t("Customers who scan this code see the branch menu with this table selected. Rotating the token invalidates this QR code.", "ይህን ኮድ የሚቃኙ ደንበኞች ይህ ጠረጴዛ ተመርጦ የቅርንጫፉን ምናሌ ያያሉ። ቶከኑን መቀየር ይህን QR ኮድ ዋጋ ቢስ ያደርገዋል።", "Maamiltoonni koodii kana scan goonan menyuu damee minjaa kana filatameen waliin ilaalu. Token jijjiiruun QR koodii kana hin fayyadamu gocha.")}
          </p>

          <div className="flex flex-wrap justify-center gap-2">
            {qrUrl && (
              <a
                href={qrUrl}
                download={`table-${qrTarget?.tableNumber ?? ""}-qr.png`}
                className="inline-flex h-11 items-center gap-1.5 rounded-xl border border-outline-variant/60 px-3 text-xs font-semibold text-on-surface hover:bg-surface-container"
              >
                <Download className="w-3.5 h-3.5" />
                {t("Download PNG", "PNG አውርድ", "PNG Buusi")}
              </a>
            )}
            {qrTarget && (
              <Button
                type="button"
                variant="ghost"
                size="sm" className="min-h-11"
                onClick={() => setRotateTarget(qrTarget)}
                icon={<RefreshCw className="w-3.5 h-3.5" />}
              >
                {t("Rotate token", "ቶከኑን ቀይር", "Token jijjiiri")}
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
              {t("QR Sheet", "የQR ሉህ", "Waraqaa QR")} — {sheetData.branch.name}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex h-11 items-center gap-1.5 rounded-xl bg-primary px-3 text-xs font-bold text-on-primary"
              >
                <Printer className="w-3.5 h-3.5" />
                {t("Print", "አትም", "Maxxansi")}
              </button>
              <button
                type="button"
                onClick={() => setSheetOpen(false)}
                className="inline-flex h-11 items-center rounded-xl border border-neutral-300 px-3 text-xs font-semibold text-neutral-700"
              >
                {t("Close", "ዝጋ", "Cufi")}
              </button>
            </div>
          </div>

          <div className="print-isolated qr-sheet-print mx-auto max-w-5xl p-6">
            <div className="mb-6 text-center">
              <p className="text-2xl font-black">
                {sheetData.branch.name}
              </p>
              {sheetData.branch.nameAm && (
                <p className="text-sm text-neutral-600">
                  {sheetData.branch.nameAm}
                </p>
              )}
              <p className="mt-1 text-xs text-neutral-500">
                {t("Scan the QR code on your table to view the menu and order.", "ምናሌውን ለማየት እና ለማዘዝ በጠረጴዛዎ ላይ ያለውን QR ኮድ ይቃኙ።", "Menyuu ilaaluuf fi ajajuu minjaa kee irra jiru QR koodii scan godhi.")}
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
                      alt={`${t("Table", "ጠረጴዛ", "Minii")} ${item.tableNumber} ${t("QR code", "QR ኮድ", "QR koodii")}`}
                      className="h-44 w-44"
                    />
                    <p className="mt-3 text-lg font-black">
                      {t("Table", "ጠረጴዛ", "Minii")} {item.tableNumber}
                    </p>
                    {item.label && (
                      <p className="text-xs font-semibold text-neutral-600">
                        {item.label}
                      </p>
                    )}
                    <p className="mt-1 text-[11px] text-neutral-500">
                      {t("Scan to view menu & order", "ምናሌ ለማየት እና ለማዘዝ ይቃኙ", "Menyuu ilaaluuf fi ajajuuf scan godhi")}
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
        title={t("Rotate QR token?", "የQR ቶከኑን መቀየር?", "Token QR jijjiiruu?")}
        description={
          rotateTarget
            ? `${t("Rotate", "ቀይር", "Naanna'i")} ${t("Table", "ጠረጴዛ", "Minii")} ${rotateTarget.tableNumber}? ${t("The table's existing printed QR code will stop working immediately. You will need to print and place the new code.", "የጠረጴዛው ነባር የታተመ QR ኮድ ወዲያውኑ መስራት ያቆማል። አዲሱን ኮድ አትመው ማስቀመጥ ያስፈልግዎታል።", "QR koodiin maxxanfamee jiru minjaa kanaa battaluma hojii dhaaba. Koodii haaraa maxxansii dhiyeessuu qabda.")}`
            : undefined
        }
        confirmLabel={t("Rotate token", "ቶከኑን ቀይር", "Token jijjiiri")}
        variant="danger"
        loading={rotateMutation.isPending}
      />

      <ConfirmDialog
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) deleteMutation.mutate(deleteTarget.id);
        }}
        title={t("Delete table?", "ጠረጴዛውን መሰረዝ?", "Minjaa haquu?")}
        description={
          deleteTarget
            ? `${t("Delete", "ሰርዝ", "Haqi")} ${t("Table", "ጠረጴዛ", "Minii")} ${deleteTarget.tableNumber}? ${t("This cannot be undone.", "ይህ መመለስ አይቻልም።", "Kun hin deebi'u.")}`
            : undefined
        }
        confirmLabel={t("Delete", "ሰርዝ", "Haqi")}
        variant="danger"
        loading={deleteMutation.isPending}
      />
    </div>
  );
}
