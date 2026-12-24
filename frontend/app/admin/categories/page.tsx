"use client";

import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowDown,
  ArrowUp,
  FolderTree,
  GripVertical,
  Pencil,
  Plus,
  Store,
  Trash2,
} from "lucide-react";

import { useBranch } from "@/contexts/BranchContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { adminApi, type CategoryInput } from "@/lib/api/admin";
import { adminErrorMessage } from "@/lib/adminErrors";
import type { Category } from "@/types";
import { LoadingSpinner } from "@/components/shared/LoadingSpinner";
import ErrorState from "@/components/shared/ErrorState";
import EmptyState from "@/components/shared/EmptyState";
import Modal from "@/components/shared/Modal";
import ConfirmDialog from "@/components/shared/ConfirmDialog";
import Button from "@/components/shared/Button";
import { useToast } from "@/components/shared/Toast";

interface CategoryFormState {
  name: string;
  nameAm: string;
  nameOm: string;
  displayOrder: string;
  isActive: boolean;
}

const EMPTY_FORM: CategoryFormState = {
  name: "",
  nameAm: "",
  nameOm: "",
  displayOrder: "0",
  isActive: true,
};

export default function AdminCategoriesPage() {
  const { selectedBranch, branches } = useBranch();
  const { t } = useLanguage();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Category | null>(null);
  const [form, setForm] = useState<CategoryFormState>(EMPTY_FORM);
  const [deleteTarget, setDeleteTarget] = useState<Category | null>(null);
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);

  const { data: categories = [], isLoading, isError, refetch } = useQuery({
    queryKey: ["adminCategories", selectedBranch?.id ?? "all"],
    queryFn: () => adminApi.getCategories(),
  });

  const branchName = useMemo(() => {
    const map = new Map(branches.map((b) => [b.id, b]));
    return (branchId: string) => {
      const branch = map.get(branchId);
      return branch ? t(branch.name, branch.nameAm, branch.nameOm) : "";
    };
  }, [branches, t]);

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ["adminCategories"] });
    queryClient.invalidateQueries({ queryKey: ["adminFoods"] });
  };

  const openCreate = () => {
    setEditing(null);
    setForm(EMPTY_FORM);
    setModalOpen(true);
  };

  const openEdit = (category: Category) => {
    setEditing(category);
    setForm({
      name: category.name,
      nameAm: category.nameAm ?? "",
      nameOm: category.nameOm ?? "",
      displayOrder: String(category.displayOrder ?? 0),
      isActive: category.isActive,
    });
    setModalOpen(true);
  };

  const saveMutation = useMutation({
    mutationFn: () => {
      const payload: CategoryInput = {
        name: form.name.trim(),
        nameAm: form.nameAm.trim() || undefined,
        nameOm: form.nameOm.trim() || undefined,
        displayOrder: Number(form.displayOrder) || 0,
        isActive: form.isActive,
      };
      return editing
        ? adminApi.updateCategory(editing.id, payload)
        : adminApi.createCategory(payload);
    },
    onSuccess: () => {
      invalidate();
      setModalOpen(false);
      toast({
        title: editing ? t("Category updated", "ምድብ ተሻሽሏል", "Ramaddiin haaromfameera") : t("Category created", "ምድብ ተፈጥሯል", "Ramaddiin uumameera"),
        type: "success",
      });
    },
    onError: (err: Error) => {
      toast({
        title: t("Could not save category", "ምድቡን ማስቀመጥ አልተቻለም", "Ramaddii olkaawuu hin dandeenye"),
        description: adminErrorMessage(err, t),
        type: "error",
      });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => adminApi.deleteCategory(id),
    onSuccess: () => {
      invalidate();
      setDeleteTarget(null);
      toast({ title: t("Category deleted", "ምድብ ተሰርዟል", "Ramaddiin haqameera"), type: "success" });
    },
    onError: (err: Error) => {
      setDeleteTarget(null);
      toast({
        title: t("Could not delete category", "ምድቡን መሰረዝ አልተቻለም", "Ramaddii haquu hin dandeenye"),
        description: adminErrorMessage(err, t),
        type: "error",
      });
    },
  });

  const reorderMutation = useMutation({
    mutationFn: (order: Array<{ id: string; displayOrder: number }>) =>
      adminApi.reorderCategories(order),
    onSuccess: () => invalidate(),
    onError: (err: Error) => {
      toast({
        title: t("Could not reorder categories", "ምድቦችን እንደገና ማደራጀት አልተቻለም", "Ramaddiiwwan irra deebi'ii tartiibessuu hin dandeenye"),
        description: adminErrorMessage(err, t),
        type: "error",
      });
    },
  });

  const orderedForBranch = (branchId: string) =>
    categories
      .filter((c) => c.branchId === branchId)
      .sort(
        (a, b) =>
          (a.displayOrder ?? 0) - (b.displayOrder ?? 0) ||
          a.name.localeCompare(b.name),
      );

  const saveOrder = (list: Category[]) => {
    reorderMutation.mutate(
      list.map((item, i) => ({ id: item.id, displayOrder: i })),
    );
  };

  const moveCategory = (category: Category, direction: -1 | 1) => {
    const list = orderedForBranch(category.branchId);
    const index = list.findIndex((c) => c.id === category.id);
    const swapIndex = index + direction;
    if (index < 0 || swapIndex < 0 || swapIndex >= list.length) return;

    const reordered = [...list];
    [reordered[index], reordered[swapIndex]] = [
      reordered[swapIndex],
      reordered[index],
    ];
    saveOrder(reordered);
  };

  const handleDropOnCategory = (target: Category) => {
    if (!draggedId || draggedId === target.id) {
      setDraggedId(null);
      setDragOverId(null);
      return;
    }
    const list = orderedForBranch(target.branchId);
    const from = list.findIndex((c) => c.id === draggedId);
    const to = list.findIndex((c) => c.id === target.id);
    if (from < 0 || to < 0) {
      setDraggedId(null);
      setDragOverId(null);
      return;
    }
    const [moved] = list.splice(from, 1);
    list.splice(to, 0, moved);
    setDraggedId(null);
    setDragOverId(null);
    saveOrder(list);
  };

  const canDrag = Boolean(selectedBranch);

  const canCreate = Boolean(selectedBranch);
  const submitDisabled = !form.name.trim() || saveMutation.isPending;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-on-surface tracking-tight">
            {t("Categories", "ምድቦች", "Ramaddiiwwan")}
          </h1>
          <p className="text-xs text-on-surface-muted font-medium mt-1">
            {t("Organise each branch's menu into sections.", "የእያንዳንዱን ቅርንጫፍ ምናሌ ወደ ክፍሎች ያደራጁ።", "Menyuu damee tokkoon tokkoon isaa gara kutaa-addaatti qindeessi.")}
          </p>
        </div>
        <div className="flex flex-col items-end gap-1">
          <Button
            onClick={openCreate}
            disabled={!canCreate}
            icon={<Plus className="w-4 h-4" />}
          >
            {t("New Category", "አዲስ ምድብ", "Ramaddii Haaraa")}
          </Button>
          {!canCreate && (
            <p className="text-[11px] text-warning font-medium">
              {t("Select a specific branch first.", "መጀመሪያ የተወሰነ ቅርንጫፍ ይምረጡ።", "Duraan damee murtaa'e filadhu.")}
            </p>
          )}
        </div>
      </div>

      {!selectedBranch && (
        <div className="rounded-xl border border-warning/30 bg-warning/10 px-4 py-3 text-xs text-on-surface-muted">
          {t("You are viewing All Branches. Select one branch in the switcher to add, edit or reorder its categories.", "ሁሉንም ቅርንጫፎች እያዩ ነው። ምድቦችን ለመጨመር፣ ለማርትዕ ወይም ለማደራጀት በመቀየሪያው ውስጥ አንድ ቅርንጫፍ ይምረጡ።", "Dameewwan Hunda ilaalaa jirta. Ramaddiiwwan dabaluu, gulaaluu ykn tartiibessuuf jijjiirraa keessatti damee tokko filadhu.")}
        </div>
      )}

      <div className="rounded-2xl border border-outline-variant/40 bg-surface-container-lowest shadow-xs overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-outline-variant/40">
          <div className="flex items-center gap-2 text-sm font-semibold text-on-surface">
            <FolderTree className="w-4 h-4 text-on-surface-faint" />
            {categories.length}{" "}
            {t(
              categories.length === 1 ? "category" : "categories",
              categories.length === 1 ? "ምድብ" : "ምድቦች",
              categories.length === 1 ? "ramaddii" : "ramaddiiwwan",
            )}
          </div>
        </div>

        {isLoading && (
          <div className="flex items-center justify-center gap-2 py-16 text-sm text-on-surface-faint">
            <LoadingSpinner size="sm" label={t("Loading categories…", "ምድቦችን በመጫን ላይ…", "Ramaddiiwwan fe'aa jira…")} />
            {t("Loading categories…", "ምድቦችን በመጫን ላይ…", "Ramaddiiwwan fe'aa jira…")}
          </div>
        )}

        {isError && !isLoading && (
          <ErrorState
            title={t("Failed to load categories", "ምድቦችን መጫን አልተሳካም", "Ramaddiiwwan fe'uu hin milkoofne")}
            onRetry={() => refetch()}
            className="py-8"
          />
        )}

        {!isLoading && !isError && categories.length === 0 && (
          <EmptyState
            icon={<FolderTree className="w-7 h-7" />}
            title={t("No categories yet", "እስካሁን ምድብ የለም", "Ammaaf ramaddiin hin jiru")}
            description={t("Create your first menu section.", "የመጀመሪያ የምናሌ ክፍልዎን ፍጠሩ።", "Kutaa menyuu kee jalqabaa uumi.")}
            className="py-10"
          />
        )}

        {!isLoading && !isError && categories.length > 0 && (
          <div className="divide-y divide-outline-variant/40">
            {categories.map((category) => (
              <div
                key={category.id}
                draggable={canDrag}
                onDragStart={(e) => {
                  if (!canDrag) return;
                  setDraggedId(category.id);
                  e.dataTransfer.effectAllowed = "move";
                  e.dataTransfer.setData("text/plain", category.id);
                }}
                onDragOver={(e) => {
                  if (!canDrag || !draggedId || draggedId === category.id) return;
                  e.preventDefault();
                  e.dataTransfer.dropEffect = "move";
                  if (dragOverId !== category.id) setDragOverId(category.id);
                }}
                onDrop={(e) => {
                  if (!canDrag) return;
                  e.preventDefault();
                  handleDropOnCategory(category);
                }}
                onDragEnd={() => {
                  setDraggedId(null);
                  setDragOverId(null);
                }}
                className={`flex flex-wrap items-center gap-3 px-5 py-3.5 transition-colors ${
                  draggedId === category.id ? "opacity-50" : ""
                } ${
                  dragOverId === category.id
                    ? "bg-primary/5 ring-1 ring-inset ring-primary/30"
                    : ""
                }`}
              >
                {selectedBranch && (
                  <span
                    className="cursor-grab active:cursor-grabbing text-on-surface-faint hover:text-on-surface"
                    title={t("Drag to reorder", "ለማደራጀት ጎትት", "Tartiibessuuf harkisi")}
                  >
                    <GripVertical className="w-4 h-4" />
                  </span>
                )}
                {selectedBranch && (
                  <div className="flex items-center gap-0.5">
                    <button
                      type="button"
                      onClick={() => moveCategory(category, -1)}
                      disabled={reorderMutation.isPending}
                      className="flex h-11 w-11 items-center justify-center rounded-xl text-on-surface-faint transition-colors hover:bg-surface-container hover:text-on-surface disabled:opacity-40"
                      aria-label={t("Move up", "ወደ ላይ አንቀሳቅስ", "Ol sochi")}
                    >
                      <ArrowUp className="w-4 h-4" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => moveCategory(category, 1)}
                      disabled={reorderMutation.isPending}
                      className="flex h-11 w-11 items-center justify-center rounded-xl text-on-surface-faint transition-colors hover:bg-surface-container hover:text-on-surface disabled:opacity-40"
                      aria-label={t("Move down", "ወደ ታች አንቀሳቅስ", "Gadii sochi")}
                    >
                      <ArrowDown className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>
                )}

                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold text-on-surface flex flex-wrap items-center gap-2">
                    {category.name}
                    {category.nameAm && (
                      <span className="text-xs font-medium text-on-surface-muted">
                        {category.nameAm}
                      </span>
                    )}
                    {category.nameOm && (
                      <span className="text-xs font-medium text-on-surface-faint">
                        {category.nameOm}
                      </span>
                    )}
                    {!category.isActive && (
                      <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full border border-outline-variant/50 bg-surface-container text-on-surface-muted">
                        {t("Hidden", "የተደበቀ", "Dhokate")}
                      </span>
                    )}
                  </p>
                  <p className="text-[11px] text-on-surface-faint mt-0.5 flex flex-wrap items-center gap-2">
                    <span>
                      {t("Order", "ትዕዛዝ", "Ajaja")}: {category.displayOrder}
                    </span>
                    {!selectedBranch && branchName(category.branchId) && (
                      <span className="inline-flex items-center gap-1">
                        <Store className="w-3 h-3" />
                        {branchName(category.branchId)}
                      </span>
                    )}
                  </p>
                </div>

                <div className="flex items-center gap-1">
                  <Button
                    variant="ghost"
                    size="sm" className="min-h-11"
                    onClick={() => openEdit(category)}
                    icon={<Pencil className="w-3.5 h-3.5" />}
                  >
                    {t("Edit", "አርትዕ", "Gulaali")}
                  </Button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(category)}
                    className="flex h-11 w-11 items-center justify-center rounded-xl text-danger transition-colors hover:bg-danger-container"
                    aria-label={t("Delete", "ሰርዝ", "Haqi")}
                  >
                    <Trash2 className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <Modal
        isOpen={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? t("Edit Category", "ምድብ አርትዕ", "Ramaddii Gulaali") : t("New Category", "አዲስ ምድብ", "Ramaddii Haaraa")}
        size="sm"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!submitDisabled) saveMutation.mutate();
          }}
          className="space-y-4"
        >
          <div>
            <label htmlFor="cat-name" className="block text-xs font-semibold text-on-surface mb-1">
              {t("Name", "ስም", "Maqaa")} *
            </label>
            <input
              id="cat-name"
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className="min-h-11 w-full rounded-xl border border-outline-variant/60 bg-surface-container-lowest px-3 py-2 text-sm text-on-surface focus:border-primary focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="cat-name-am" className="block text-xs font-semibold text-on-surface mb-1">
              {t("Amharic name", "የአማርኛ ስም", "Maqaa Amaariffaa")}
            </label>
            <input
              id="cat-name-am"
              value={form.nameAm}
              onChange={(e) => setForm({ ...form, nameAm: e.target.value })}
              className="min-h-11 w-full rounded-xl border border-outline-variant/60 bg-surface-container-lowest px-3 py-2 text-sm text-on-surface focus:border-primary focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="cat-name-om" className="block text-xs font-semibold text-on-surface mb-1">
              {t("Afaan Oromoo name", "የኦሮምኛ ስም", "Maqaa Afaan Oromoo")}
            </label>
            <input
              id="cat-name-om"
              value={form.nameOm}
              onChange={(e) => setForm({ ...form, nameOm: e.target.value })}
              className="min-h-11 w-full rounded-xl border border-outline-variant/60 bg-surface-container-lowest px-3 py-2 text-sm text-on-surface focus:border-primary focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="cat-order" className="block text-xs font-semibold text-on-surface mb-1">
              {t("Display order", "የማሳያ ቅደም ተከተል", "Tartiiba agarsiisaa")}
            </label>
            <input
              id="cat-order"
              type="number"
              min={0}
              value={form.displayOrder}
              onChange={(e) =>
                setForm({ ...form, displayOrder: e.target.value })
              }
              className="min-h-11 w-full rounded-xl border border-outline-variant/60 bg-surface-container-lowest px-3 py-2 text-sm text-on-surface focus:border-primary focus:outline-none"
            />
          </div>
          <label className="inline-flex min-h-11 items-center gap-2 text-xs font-semibold text-on-surface">
            <input
              type="checkbox"
              checked={form.isActive}
              onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
              className="rounded border-outline-variant"
            />
            {t("Visible on the public menu", "በህዝባዊ ምናሌው ላይ ይታያል", "Menyuu uummataa irratti mul'ata")}
          </label>

          <div className="flex justify-end gap-2 pt-2">
            <Button
              variant="ghost"
              size="sm" className="min-h-11"
              type="button"
              onClick={() => setModalOpen(false)}
              disabled={saveMutation.isPending}
            >
              {t("Cancel", "ሰርዝ", "Haqi")}
            </Button>
            <Button
              type="submit"
              size="sm" className="min-h-11"
              loading={saveMutation.isPending}
              disabled={submitDisabled}
            >
              {editing ? t("Save changes", "ለውጦችን አስቀምጥ", "Jijjiirama olkaa'i") : t("Create", "ፍጠር", "Uumi")}
            </Button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) deleteMutation.mutate(deleteTarget.id);
        }}
        title={t("Delete category?", "ምድቡን መሰረዝ?", "Ramaddii haquu?")}
        description={
          deleteTarget
            ? `${t("Delete", "ሰርዝ", "Haqi")} "${deleteTarget.name}"? ${t("This cannot be undone. Categories with items cannot be deleted.", "ይህ መመለስ አይቻልም። እቃ ያላቸው ምድቦች ሊሰረዙ አይችሉም።", "Kun hin deebi'u. Ramaddiiwwan meeshaa qaban hin haqamu.")}`
            : undefined
        }
        confirmLabel={t("Delete", "ሰርዝ", "Haqi")}
        variant="danger"
        loading={deleteMutation.isPending}
      />
    </div>
  );
}
