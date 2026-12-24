"use client";

import { useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Eye,
  EyeOff,
  GripVertical,
  Image as ImageIcon,
  Pencil,
  Plus,
  Store,
  Trash2,
  UtensilsCrossed,
  X,
} from "lucide-react";

import { useBranch } from "@/contexts/BranchContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { adminApi, type FoodInput } from "@/lib/api/admin";
import type { Category, Food } from "@/types";
import { formatCurrency } from "@/lib/format";
import { LoadingSpinner } from "@/components/shared/LoadingSpinner";
import ErrorState from "@/components/shared/ErrorState";
import EmptyState from "@/components/shared/EmptyState";
import Modal from "@/components/shared/Modal";
import ConfirmDialog from "@/components/shared/ConfirmDialog";
import Button from "@/components/shared/Button";
import { useToast } from "@/components/shared/Toast";
import type { LocalizedLabel } from "@/lib/labels";

const MAX_IMAGES = 5;

interface FoodFormState {
  name: string;
  nameAm: string;
  nameOm: string;
  categoryId: string;
  description: string;
  descriptionAm: string;
  descriptionOm: string;
  price: string;
  isAvailable: boolean;
  isSoldOut: boolean;
  isPopular: boolean;
  isChefRecommended: boolean;
  isNewItem: boolean;
  isVegetarian: boolean;
  isVegan: boolean;
  isHalal: boolean;
  isSpicy: boolean;
  containsNuts: boolean;
  isGlutenFree: boolean;
}

const EMPTY_FORM: FoodFormState = {
  name: "",
  nameAm: "",
  nameOm: "",
  categoryId: "",
  description: "",
  descriptionAm: "",
  descriptionOm: "",
  price: "",
  isAvailable: true,
  isSoldOut: false,
  isPopular: false,
  isChefRecommended: false,
  isNewItem: false,
  isVegetarian: false,
  isVegan: false,
  isHalal: false,
  isSpicy: false,
  containsNuts: false,
  isGlutenFree: false,
};

const FLAGS: Array<{ key: keyof FoodFormState; label: LocalizedLabel }> = [
  { key: "isAvailable", label: ["Available", "ይገኛል", "Argama"] },
  { key: "isSoldOut", label: ["Sold out", "አልቀረም", "Lallaafameera"] },
  { key: "isPopular", label: ["Popular", "ተወዳጅ", "Jaallatamaa"] },
  {
    key: "isChefRecommended",
    label: ["Chef recommended", "በሼፍ የተመከረ", "Obbaan Gorfame"],
  },
  { key: "isNewItem", label: ["New item", "አዲስ እቃ", "Meeshaa Haaraa"] },
  { key: "isVegetarian", label: ["Vegetarian", "ጾም ተስማሚ", "Midhaan Nyaatu"] },
  { key: "isVegan", label: ["Vegan", "ሙሉ የእፅዋት", "Vegaan"] },
  { key: "isHalal", label: ["Halal", "ሀላል", "Halaal"] },
  { key: "isSpicy", label: ["Spicy", "ቅመም ያለው", "Qara Aaraa"] },
  {
    key: "containsNuts",
    label: ["Contains nuts", "ዜንጠል ይዟል", "Gosa Midhaan Qabata"],
  },
  { key: "isGlutenFree", label: ["Gluten free", "ግሉተን የሌለው", "Gluten Hin Qabne"] },
];

export default function AdminFoodsPage() {
  const { selectedBranch, branches } = useBranch();
  const { t } = useLanguage();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [categoryFilter, setCategoryFilter] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Food | null>(null);
  const [form, setForm] = useState<FoodFormState>(EMPTY_FORM);
  const [keptUrls, setKeptUrls] = useState<string[]>([]);
  const [originalUrls, setOriginalUrls] = useState<string[]>([]);
  const [newFiles, setNewFiles] = useState<File[]>([]);
  const [deleteTarget, setDeleteTarget] = useState<Food | null>(null);
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);

  const categoriesQuery = useQuery({
    queryKey: ["adminCategories", selectedBranch?.id ?? "all"],
    queryFn: () => adminApi.getCategories(),
  });

  const foodsQuery = useQuery({
    queryKey: [
      "adminFoods",
      selectedBranch?.id ?? "all",
      categoryFilter,
    ],
    queryFn: () =>
      adminApi.getFoods(categoryFilter ? { categoryId: categoryFilter } : undefined),
  });

  const categories = useMemo<Category[]>(
    () => categoriesQuery.data ?? [],
    [categoriesQuery.data],
  );
  const foods = useMemo<Food[]>(
    () => foodsQuery.data ?? [],
    [foodsQuery.data],
  );

  const categoryById = useMemo(
    () => new Map(categories.map((c) => [c.id, c])),
    [categories],
  );

  const branchName = useMemo(() => {
    const map = new Map(branches.map((b) => [b.id, b]));
    return (branchId: string) => {
      const branch = map.get(branchId);
      return branch ? t(branch.name, branch.nameAm, branch.nameOm) : "";
    };
  }, [branches, t]);

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ["adminFoods"] });
    queryClient.invalidateQueries({ queryKey: ["adminDashboard"] });
  };

  const openCreate = () => {
    setEditing(null);
    setForm({
      ...EMPTY_FORM,
      categoryId: categoryFilter || categories[0]?.id || "",
    });
    setKeptUrls([]);
    setOriginalUrls([]);
    setNewFiles([]);
    setModalOpen(true);
  };

  const openEdit = (food: Food) => {
    setEditing(food);
    setForm({
      name: food.name,
      nameAm: food.nameAm ?? "",
      nameOm: food.nameOm ?? "",
      categoryId: food.categoryId,
      description: food.description ?? "",
      descriptionAm: food.descriptionAm ?? "",
      descriptionOm: food.descriptionOm ?? "",
      price: String(food.price ?? ""),
      isAvailable: food.isAvailable,
      isSoldOut: Boolean(food.isSoldOut),
      isPopular: food.isPopular,
      isChefRecommended: food.isChefRecommended,
      isNewItem: food.isNewItem,
      isVegetarian: food.isVegetarian,
      isVegan: food.isVegan,
      isHalal: food.isHalal,
      isSpicy: food.isSpicy,
      containsNuts: food.containsNuts,
      isGlutenFree: food.isGlutenFree,
    });
    setKeptUrls(food.imageUrls ?? []);
    setOriginalUrls(food.imageUrls ?? []);
    setNewFiles([]);
    setModalOpen(true);
  };

  const closeModal = () => {
    setModalOpen(false);
    setEditing(null);
    setNewFiles([]);
    setKeptUrls([]);
    setOriginalUrls([]);
  };

  const saveMutation = useMutation({
    mutationFn: async () => {
      const price = Number(form.price);
      if (!form.name.trim() || !form.categoryId || !Number.isFinite(price) || price < 0) {
        throw new Error(t("Name, category and a valid price are required.", "ስም፣ ምድብ እና ትክክለኛ ዋጋ ያስፈልጋሉ።", "Maqaa, ramaddii fi gatii sirrii barbaachisa."));
      }

      const payload: FoodInput = {
        name: form.name.trim(),
        nameAm: form.nameAm.trim() || undefined,
        nameOm: form.nameOm.trim() || undefined,
        categoryId: form.categoryId,
        description: form.description.trim() || undefined,
        descriptionAm: form.descriptionAm.trim() || undefined,
        descriptionOm: form.descriptionOm.trim() || undefined,
        price,
        isAvailable: form.isAvailable,
        isSoldOut: form.isSoldOut,
        isPopular: form.isPopular,
        isChefRecommended: form.isChefRecommended,
        isNewItem: form.isNewItem,
        isVegetarian: form.isVegetarian,
        isVegan: form.isVegan,
        isHalal: form.isHalal,
        isSpicy: form.isSpicy,
        containsNuts: form.containsNuts,
        isGlutenFree: form.isGlutenFree,
      };

      let foodId: string;
      if (editing) {
        await adminApi.updateFood(editing.id, payload);
        foodId = editing.id;
      } else {
        const created = await adminApi.createFood(payload);
        foodId = created.id;
      }

      if (newFiles.length > 0) {
        await adminApi.uploadFoodImages(
          foodId,
          newFiles,
          editing ? keptUrls : [],
        );
      } else if (editing) {
        const keptChanged =
          keptUrls.length !== originalUrls.length ||
          keptUrls.some((url, index) => url !== originalUrls[index]);
        if (keptChanged) {
          if (keptUrls.length === 0) {
            if (originalUrls.length > 0) {
              await adminApi.deleteFoodImages(foodId);
            }
          } else {
            await adminApi.uploadFoodImages(foodId, [], keptUrls);
          }
        }
      }

      return foodId;
    },
    onSuccess: () => {
      invalidate();
      closeModal();
      toast({
        title: editing ? t("Food updated", "ምግብ ተሻሽሏል", "Nyaanni haaromfameera") : t("Food created", "ምግብ ተፈጥሯል", "Nyaanni uumameera"),
        type: "success",
      });
    },
    onError: (err: Error) => {
      toast({
        title: t("Could not save food", "ምግቡን ማስቀመጥ አልተቻለም", "Nyaata olkaawuu hin dandeenye"),
        description: err.message,
        type: "error",
      });
    },
  });

  const toggleMutation = useMutation({
    mutationFn: (food: Food) => {
      const orderable = food.isAvailable && !food.isSoldOut;
      return orderable
        ? adminApi.toggleFoodAvailability(food.id, { isSoldOut: true })
        : adminApi.toggleFoodAvailability(food.id, {
            isAvailable: true,
            isSoldOut: false,
          });
    },
    onSuccess: () => {
      invalidate();
    },
    onError: (err: Error) => {
      toast({
        title: t("Could not update availability", "ተገኝነቱን ማዘመን አልተቻለም", "Argama haaromsuu hin dandeenye"),
        description: err.message,
        type: "error",
      });
    },
  });

  const reorderMutation = useMutation({
    mutationFn: (order: Array<{ id: string; sortOrder: number }>) =>
      adminApi.reorderFoods(order),
    onSuccess: () => invalidate(),
    onError: (err: Error) => {
      toast({
        title: t("Could not reorder items", "እቃዎችን እንደገና ማደራጀት አልተቻለም", "Meeshaalee irra deebi'ii tartiibessuu hin dandeenye"),
        description: err.message,
        type: "error",
      });
    },
  });

  const canReorder = Boolean(selectedBranch && categoryFilter);

  const handleDropOnFood = (target: Food) => {
    if (!draggedId || draggedId === target.id) {
      setDraggedId(null);
      setDragOverId(null);
      return;
    }
    const list = [...foods].sort(
      (a, b) =>
        (a.sortOrder ?? 0) - (b.sortOrder ?? 0) ||
        a.name.localeCompare(b.name),
    );
    const from = list.findIndex((food) => food.id === draggedId);
    const to = list.findIndex((food) => food.id === target.id);
    if (from < 0 || to < 0) {
      setDraggedId(null);
      setDragOverId(null);
      return;
    }
    const [moved] = list.splice(from, 1);
    list.splice(to, 0, moved);
    setDraggedId(null);
    setDragOverId(null);
    reorderMutation.mutate(
      list.map((food, i) => ({ id: food.id, sortOrder: i })),
    );
  };

  const deleteMutation = useMutation({
    mutationFn: (id: string) => adminApi.deleteFood(id),
    onSuccess: () => {
      invalidate();
      setDeleteTarget(null);
      toast({ title: t("Food deleted", "ምግብ ተሰርዟል", "Nyaanni haqameera"), type: "success" });
    },
    onError: (err: Error) => {
      setDeleteTarget(null);
      toast({
        title: t("Could not delete food", "ምግቡን መሰረዝ አልተቻለም", "Nyaata haquu hin dandeenye"),
        description: err.message,
        type: "error",
      });
    },
  });

  const handleFilesSelected = (files: FileList | null) => {
    if (!files?.length) return;
    const remaining = MAX_IMAGES - keptUrls.length - newFiles.length;
    if (remaining <= 0) {
      toast({
        title: t("Image limit reached", "የፎቶ ገደብ ደርሷል", "Daangaan suuraa ga'eera"),
        description: `${t("A food item can have up to", "አንድ የምግብ እቃ ቢበዛ", "Meeshaan nyaataa hanga")} ${MAX_IMAGES} ${t("images.", "ፎቶዎች ሊኖሩት ይችላል።", "suuraa qabaachuu danda'a.")}`,
        type: "warning",
      });
      return;
    }
    const picked = Array.from(files).slice(0, remaining);
    setNewFiles((prev) => [...prev, ...picked]);
  };

  const totalImages = keptUrls.length + newFiles.length;
  const canCreate = Boolean(selectedBranch) && categories.length > 0;
  const submitDisabled =
    saveMutation.isPending ||
    !form.name.trim() ||
    !form.categoryId ||
    !form.price.trim() ||
    Number(form.price) < 0;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-on-surface tracking-tight">
            {t("Foods", "ምግቦች", "Nyaatota")}
          </h1>
          <p className="text-xs text-on-surface-muted font-medium mt-1">
            {t("Manage dishes, prices, availability and photos.", "ምግቦችን፣ ዋጋዎችን፣ ተገኝነትን እና ፎቶዎችን ያስተዳድሩ።", "Nyaatota, gatiiwwan, argama fi suuraawwan bulchi.")}
          </p>
        </div>
        <div className="flex flex-col items-end gap-1">
          <Button
            onClick={openCreate}
            disabled={!canCreate}
            icon={<Plus className="w-4 h-4" />}
          >
            {t("New Food", "አዲስ ምግብ", "Nyaata Haaraa")}
          </Button>
          {!selectedBranch ? (
            <p className="text-[11px] text-amber-600 font-medium">
              {t("Select a specific branch first.", "መጀመሪያ የተወሰነ ቅርንጫፍ ይምረጡ።", "Duraan damee murtaa'e filadhu.")}
            </p>
          ) : categories.length === 0 && !categoriesQuery.isLoading ? (
            <p className="text-[11px] text-amber-600 font-medium">
              {t("Create a category first.", "መጀመሪያ ምድብ ፍጠር።", "Duraan ramaddii uumi.")}
            </p>
          ) : null}
        </div>
      </div>

      {/* Category filter */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setCategoryFilter("")}
          className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
            categoryFilter === ""
              ? "bg-primary text-on-primary"
              : "bg-surface-container text-on-surface-muted hover:text-on-surface"
          }`}
        >
          {t("All Categories", "ሁሉም ምድቦች", "Ramaddiiwwan Hunda")}
        </button>
        {categories.map((category) => (
          <button
            key={category.id}
            type="button"
            onClick={() => setCategoryFilter(category.id)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
              categoryFilter === category.id
                ? "bg-primary text-on-primary"
                : "bg-surface-container text-on-surface-muted hover:text-on-surface"
            }`}
          >
            {category.name}
          </button>
        ))}
      </div>

      <div className="rounded-2xl border border-outline-variant/40 bg-surface-container-lowest shadow-xs overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5 border-b border-outline-variant/40">
          <div className="flex items-center gap-2 text-sm font-semibold text-on-surface">
            <UtensilsCrossed className="w-4 h-4 text-on-surface-faint" />
            {foods.length}{" "}
            {t(
              foods.length === 1 ? "item" : "items",
              foods.length === 1 ? "እቃ" : "እቃዎች",
              foods.length === 1 ? "meeshaa" : "meeshaalee",
            )}
          </div>
          {selectedBranch && !categoryFilter && foods.length > 1 && (
            <span className="text-[11px] text-on-surface-faint font-medium">
              {t("Select a category to drag-reorder items.", "እቃዎችን በመጎተት ለማደራጀት ምድብ ይምረጡ።", "Meeshaalee harkisanii tartiibessuuf ramaddii filadhu.")}
            </span>
          )}
        </div>

        {(foodsQuery.isLoading || categoriesQuery.isLoading) && (
          <div className="flex items-center justify-center gap-2 py-16 text-sm text-on-surface-faint">
            <LoadingSpinner size="sm" label={t("Loading foods…", "ምግቦችን በመጫን ላይ…", "Nyaatota fe'aa jira…")} />
            {t("Loading foods…", "ምግቦችን በመጫን ላይ…", "Nyaatota fe'aa jira…")}
          </div>
        )}

        {foodsQuery.isError && !foodsQuery.isLoading && (
          <ErrorState
            title={t("Failed to load foods", "ምግቦችን መጫን አልተሳካም", "Nyaatota fe'uu hin milkoofne")}
            onRetry={() => foodsQuery.refetch()}
            className="py-8"
          />
        )}

        {!foodsQuery.isLoading &&
          !foodsQuery.isError &&
          foods.length === 0 && (
            <EmptyState
              icon={<UtensilsCrossed className="w-7 h-7" />}
              title={t("No food items yet", "እስካሁን የምግብ እቃ የለም", "Ammaaf meeshaan nyaataa hin jiru")}
              description={t("Add dishes to your menu so customers can order them.", "ደንበኞች እንዲያዙ ምግቦችን ወደ ምናሌዎ ጨምሩ።", "Maamiltoonni akka ajajan nyaatota menyuu keessatti dabali.")}
              className="py-10"
            />
          )}

        {!foodsQuery.isLoading &&
          !foodsQuery.isError &&
          foods.length > 0 && (
            <div className="divide-y divide-outline-variant/40">
              {foods.map((food) => {
                const image =
                  food.imageUrls?.[0] || food.thumbnailUrl || undefined;
                const category = categoryById.get(food.categoryId);
                const orderable = food.isAvailable && !food.isSoldOut;
                return (
                  <div
                    key={food.id}
                    draggable={canReorder}
                    onDragStart={(e) => {
                      if (!canReorder) return;
                      setDraggedId(food.id);
                      e.dataTransfer.effectAllowed = "move";
                      e.dataTransfer.setData("text/plain", food.id);
                    }}
                    onDragOver={(e) => {
                      if (!canReorder || !draggedId || draggedId === food.id) return;
                      e.preventDefault();
                      e.dataTransfer.dropEffect = "move";
                      if (dragOverId !== food.id) setDragOverId(food.id);
                    }}
                    onDrop={(e) => {
                      if (!canReorder) return;
                      e.preventDefault();
                      handleDropOnFood(food);
                    }}
                    onDragEnd={() => {
                      setDraggedId(null);
                      setDragOverId(null);
                    }}
                    className={`flex flex-wrap items-center gap-3 px-5 py-3.5 transition-colors ${
                      draggedId === food.id ? "opacity-50" : ""
                    } ${
                      dragOverId === food.id
                        ? "bg-primary/5 ring-1 ring-inset ring-primary/30"
                        : ""
                    }`}
                  >
                    {canReorder && (
                      <span
                        className="cursor-grab active:cursor-grabbing text-on-surface-faint hover:text-on-surface shrink-0"
                        title={t("Drag to reorder", "ለማደራጀት ጎትት", "Tartiibessuuf harkisi")}
                      >
                        <GripVertical className="w-4 h-4" />
                      </span>
                    )}
                    <div className="w-12 h-12 rounded-xl bg-surface-container overflow-hidden shrink-0 flex items-center justify-center text-on-surface-faint">
                      {image ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={image}
                          alt={t(food.name, food.nameAm, food.nameOm)}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <ImageIcon className="w-5 h-5" />
                      )}
                    </div>

                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-bold text-on-surface flex flex-wrap items-center gap-2">
                        {t(food.name, food.nameAm, food.nameOm)}
                        {food.isSoldOut && (
                          <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full border border-rose-200 bg-rose-50 text-rose-700">
                            {t("Sold out", "አልቀረም", "Lallaafameera")}
                          </span>
                        )}
                        {!food.isAvailable && (
                          <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full border border-outline-variant/50 bg-surface-container text-on-surface-muted">
                            {t("Hidden", "የተደበቀ", "Dhokate")}
                          </span>
                        )}
                      </p>
                      <p className="text-[11px] text-on-surface-muted mt-0.5 flex flex-wrap items-center gap-2">
                        <span>
                          {category
                            ? t(category.name, category.nameAm, category.nameOm)
                            : t("Uncategorised", "ያልተመደበ", "Hin Ramaddamne")}
                        </span>
                        <span className="font-bold text-on-surface tabular-nums">
                          {formatCurrency(food.price)}
                        </span>
                        {!selectedBranch && branchName(food.branchId) && (
                          <span className="inline-flex items-center gap-1 text-on-surface-faint">
                            <Store className="w-3 h-3" />
                            {branchName(food.branchId)}
                          </span>
                        )}
                        {food.imageUrls?.length > 0 && (
                          <span className="text-on-surface-faint">
                            {food.imageUrls.length}{" "}
                            {t(
                              food.imageUrls.length === 1 ? "photo" : "photos",
                              food.imageUrls.length === 1 ? "ፎቶ" : "ፎቶዎች",
                              food.imageUrls.length === 1 ? "suuraa" : "suuraawwan",
                            )}
                          </span>
                        )}
                      </p>
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => toggleMutation.mutate(food)}
                        disabled={toggleMutation.isPending}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                          orderable
                            ? "text-emerald-700 bg-emerald-50 hover:bg-emerald-100"
                            : "text-on-surface-muted bg-surface-container hover:bg-surface-container-high"
                        }`}
                        title={
                          orderable
                            ? t("Mark as sold out", "አልቀረም ብለህ ምልክት አድርግ", "Akka lallaafame mallattoo godhi")
                            : t("Mark as available", "ይገኛል ብለህ ምልክት አድርግ", "Akka argamu mallattoo godhi")
                        }
                      >
                        {orderable ? (
                          <Eye className="w-3.5 h-3.5" />
                        ) : (
                          <EyeOff className="w-3.5 h-3.5" />
                        )}
                        {orderable ? t("Available", "ይገኛል", "Argama") : t("Sold out", "አልቀረም", "Lallaafameera")}
                      </button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => openEdit(food)}
                        icon={<Pencil className="w-3.5 h-3.5" />}
                      >
                        {t("Edit", "አርትዕ", "Gulaali")}
                      </Button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(food)}
                        className="p-2 rounded-lg text-rose-600 hover:bg-rose-50 transition-colors"
                        aria-label={t("Delete", "ሰርዝ", "Haqi")}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
      </div>

      {/* Create / edit modal */}
      <Modal
        isOpen={modalOpen}
        onClose={closeModal}
        title={editing ? t("Edit Food", "ምግብ አርትዕ", "Nyaata Gulaali") : t("New Food", "አዲስ ምግብ", "Nyaata Haaraa")}
        size="lg"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!submitDisabled) saveMutation.mutate();
          }}
          className="space-y-4"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="food-name" className="block text-xs font-semibold text-on-surface mb-1">
                {t("Name", "ስም", "Maqaa")} *
              </label>
              <input
                id="food-name"
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="w-full rounded-xl border border-outline-variant/60 bg-surface-container-lowest px-3 py-2 text-sm text-on-surface focus:border-primary focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="food-name-am" className="block text-xs font-semibold text-on-surface mb-1">
                {t("Amharic name", "የአማርኛ ስም", "Maqaa Amaariffaa")}
              </label>
              <input
                id="food-name-am"
                value={form.nameAm}
                onChange={(e) => setForm({ ...form, nameAm: e.target.value })}
                className="w-full rounded-xl border border-outline-variant/60 bg-surface-container-lowest px-3 py-2 text-sm text-on-surface focus:border-primary focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="food-name-om" className="block text-xs font-semibold text-on-surface mb-1">
                {t("Afaan Oromoo name", "የኦሮምኛ ስም", "Maqaa Afaan Oromoo")}
              </label>
              <input
                id="food-name-om"
                value={form.nameOm}
                onChange={(e) => setForm({ ...form, nameOm: e.target.value })}
                className="w-full rounded-xl border border-outline-variant/60 bg-surface-container-lowest px-3 py-2 text-sm text-on-surface focus:border-primary focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="food-category" className="block text-xs font-semibold text-on-surface mb-1">
                {t("Category", "ምድብ", "Ramaddii")} *
              </label>
              <select
                id="food-category"
                required
                value={form.categoryId}
                onChange={(e) => setForm({ ...form, categoryId: e.target.value })}
                className="w-full rounded-xl border border-outline-variant/60 bg-surface-container-lowest px-3 py-2 text-sm text-on-surface focus:border-primary focus:outline-none"
              >
                <option value="">{t("Select a category", "ምድብ ይምረጡ", "Ramaddii filadhu")}</option>
                {categories.map((category) => (
                  <option key={category.id} value={category.id}>
                    {t(category.name, category.nameAm, category.nameOm)}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="food-price" className="block text-xs font-semibold text-on-surface mb-1">
                {t("Price (ETB)", "ዋጋ (ብር)", "Gatii (ETB)")} *
              </label>
              <input
                id="food-price"
                type="number"
                min={0}
                step="0.01"
                required
                value={form.price}
                onChange={(e) => setForm({ ...form, price: e.target.value })}
                className="w-full rounded-xl border border-outline-variant/60 bg-surface-container-lowest px-3 py-2 text-sm text-on-surface focus:border-primary focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label htmlFor="food-desc" className="block text-xs font-semibold text-on-surface mb-1">
                {t("Description", "መግለጫ", "Ibsa")}
              </label>
              <textarea
                id="food-desc"
                rows={2}
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                className="w-full rounded-xl border border-outline-variant/60 bg-surface-container-lowest px-3 py-2 text-sm text-on-surface focus:border-primary focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="food-desc-am" className="block text-xs font-semibold text-on-surface mb-1">
                {t("Amharic description", "የአማርኛ መግለጫ", "Ibsa Amaariffaa")}
              </label>
              <textarea
                id="food-desc-am"
                rows={2}
                value={form.descriptionAm}
                onChange={(e) =>
                  setForm({ ...form, descriptionAm: e.target.value })
                }
                className="w-full rounded-xl border border-outline-variant/60 bg-surface-container-lowest px-3 py-2 text-sm text-on-surface focus:border-primary focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="food-desc-om" className="block text-xs font-semibold text-on-surface mb-1">
                {t("Afaan Oromoo description", "የኦሮምኛ መግለጫ", "Ibsa Afaan Oromoo")}
              </label>
              <textarea
                id="food-desc-om"
                rows={2}
                value={form.descriptionOm}
                onChange={(e) =>
                  setForm({ ...form, descriptionOm: e.target.value })
                }
                className="w-full rounded-xl border border-outline-variant/60 bg-surface-container-lowest px-3 py-2 text-sm text-on-surface focus:border-primary focus:outline-none"
              />
            </div>
          </div>

          {/* Flags */}
          <div className="flex flex-wrap gap-x-4 gap-y-2">
            {FLAGS.map((flag) => (
              <label
                key={flag.key}
                className="flex items-center gap-1.5 text-xs font-semibold text-on-surface"
              >
                <input
                  type="checkbox"
                  checked={Boolean(form[flag.key])}
                  onChange={(e) =>
                    setForm({ ...form, [flag.key]: e.target.checked })
                  }
                  className="rounded border-outline-variant"
                />
                {t(...flag.label)}
              </label>
            ))}
          </div>

          {/* Images */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-on-surface">
                {t("Photos", "ፎቶዎች", "Suuraawwan")}{" "}
                <span className="font-normal text-on-surface-faint">
                  ({totalImages}/{MAX_IMAGES})
                </span>
              </span>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                icon={<ImageIcon className="w-3.5 h-3.5" />}
                disabled={totalImages >= MAX_IMAGES}
                onClick={() => fileInputRef.current?.click()}
              >
                {t("Add photos", "ፎቶዎች ጨምር", "Suuraawwan dabali")}
              </Button>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                multiple
                className="hidden"
                onChange={(e) => {
                  handleFilesSelected(e.target.files);
                  e.target.value = "";
                }}
              />
            </div>

            {totalImages === 0 ? (
              <p className="text-[11px] text-on-surface-faint">
                {t("No photos yet. The first photo is used on the menu card.", "እስካሁን ፎቶ የለም። የመጀመሪያው ፎቶ በምናሌ ካርድ ላይ ይጠቀማል።", "Ammaaf suuraan hin jiru. Suuraan jalqabaa kaardii menyuu irratti fayyadama.")}
              </p>
            ) : (
              <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
                {keptUrls.map((url) => (
                  <div
                    key={url}
                    className="relative aspect-square rounded-lg overflow-hidden border border-outline-variant/50 bg-surface-container"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={url}
                      alt=""
                      className="w-full h-full object-cover"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setKeptUrls((prev) => prev.filter((u) => u !== url))
                      }
                      className="absolute top-1 right-1 w-5 h-5 rounded-full bg-black/70 text-white flex items-center justify-center hover:bg-black"
                      aria-label={t("Remove photo", "ፎቶ አስወግድ", "Suuraa haqi")}
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                ))}
                {newFiles.map((file, index) => (
                  <div
                    key={`${file.name}-${index}`}
                    className="relative aspect-square rounded-lg overflow-hidden border border-dashed border-primary/50 bg-primary-container/30 flex items-center justify-center p-1.5"
                  >
                    <span className="text-[9px] font-semibold text-on-surface-muted text-center line-clamp-3 break-all">
                      {file.name}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setNewFiles((prev) => prev.filter((_, i) => i !== index))
                      }
                      className="absolute top-1 right-1 w-5 h-5 rounded-full bg-black/70 text-white flex items-center justify-center hover:bg-black"
                      aria-label={t("Remove photo", "ፎቶ አስወግድ", "Suuraa haqi")}
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={closeModal}
              disabled={saveMutation.isPending}
            >
              {t("Cancel", "ሰርዝ", "Haqi")}
            </Button>
            <Button
              type="submit"
              size="sm"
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
        title={t("Delete food item?", "የምግብ እቃውን መሰረዝ?", "Meeshaa nyaataa haquu?")}
        description={
          deleteTarget
            ? `${t("Delete", "ሰርዝ", "Haqi")} "${deleteTarget.name}"? ${t("This cannot be undone.", "ይህ መመለስ አይቻልም።", "Kun hin deebi'u.")}`
            : undefined
        }
        confirmLabel={t("Delete", "ሰርዝ", "Haqi")}
        variant="danger"
        loading={deleteMutation.isPending}
      />
    </div>
  );
}
