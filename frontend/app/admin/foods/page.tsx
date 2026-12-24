"use client";

import {
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type DragEvent,
} from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  useMutation,
  useQuery,
  useQueryClient,
  type QueryKey,
} from "@tanstack/react-query";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  GripVertical,
  Image as ImageIcon,
  Pencil,
  Plus,
  Star,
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
import {
  countIncompleteFoods,
  filterFoodsByCompleteness,
  foodCompleteness,
  moveArrayItem,
  setPrimaryArrayItem,
} from "@/lib/adminEditor";
import {
  DEFAULT_CROP_TRANSFORM,
  createCroppedImageFile,
  type CropTransform,
} from "@/lib/imageCrop";
import ErrorState from "@/components/shared/ErrorState";
import EmptyState from "@/components/shared/EmptyState";
import Modal from "@/components/shared/Modal";
import ConfirmDialog from "@/components/shared/ConfirmDialog";
import Button from "@/components/shared/Button";
import { Skeleton } from "@/components/shared/Skeleton";
import { useToast } from "@/components/shared/Toast";
import ImageCropModal from "@/components/admin/ImageCropModal";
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

type LanguageCode = "en" | "am" | "om";

const LANGUAGE_SECTIONS: Array<{
  code: LanguageCode;
  title: LocalizedLabel;
  nameKey: "name" | "nameAm" | "nameOm";
  descKey: "description" | "descriptionAm" | "descriptionOm";
  required?: boolean;
}> = [
  {
    code: "en",
    title: ["English", "እንግሊዝኛ", "Ingiliffaa"],
    nameKey: "name",
    descKey: "description",
    required: true,
  },
  {
    code: "am",
    title: ["Amharic", "አማርኛ", "Amaariffaa"],
    nameKey: "nameAm",
    descKey: "descriptionAm",
  },
  {
    code: "om",
    title: ["Afaan Oromoo", "አፋን ኦሮሞ", "Afaan Oromoo"],
    nameKey: "nameOm",
    descKey: "descriptionOm",
  },
];

interface GalleryItem {
  key: string;
  kind: "existing" | "new";
  /** Remote URL for existing photos, object URL preview for new files. */
  url: string;
  file?: File;
}

interface ToggleVariables {
  food: Food;
  next: { isAvailable?: boolean; isSoldOut?: boolean };
}

interface ToggleContext {
  snapshots: Array<[QueryKey, Food[] | undefined]>;
}

function FoodsPageFallback() {
  const { t } = useLanguage();
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="space-y-2">
          <Skeleton radius="md" height={28} width={160} />
          <Skeleton radius="sm" height={11} width={280} />
        </div>
        <Skeleton radius="lg" height={38} width={130} />
      </div>
      <div className="flex gap-2">
        <Skeleton radius="lg" height={32} width={110} />
        <Skeleton radius="lg" height={32} width={90} />
        <Skeleton radius="lg" height={32} width={100} />
      </div>
      <div
        role="status"
        aria-label={t(
          "Loading foods…",
          "ምግቦችን በመጫን ላይ…",
          "Nyaatota fe'aa jira…",
        )}
        className="space-y-3 rounded-2xl border border-outline-variant/40 bg-surface-container-lowest p-4"
      >
        {Array.from({ length: 5 }).map((_, index) => (
          <div key={index} className="flex items-center gap-3 rounded-xl p-2">
            <Skeleton radius="lg" height={48} width={48} className="shrink-0" />
            <div className="flex-1 space-y-2">
              <Skeleton radius="sm" height={12} width="40%" />
              <Skeleton radius="sm" height={10} width="62%" />
            </div>
            <Skeleton radius="full" height={28} width={86} />
          </div>
        ))}
      </div>
    </div>
  );
}

function AdminFoodsPageContent() {
  const { selectedBranch, branches } = useBranch();
  const { t } = useLanguage();
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const galleryKeyRef = useRef(0);
  const handledEditRef = useRef<string | null>(null);
  const editParam = searchParams.get("edit");

  const [categoryFilter, setCategoryFilter] = useState("");
  const [onlyIncomplete, setOnlyIncomplete] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Food | null>(null);
  const [form, setForm] = useState<FoodFormState>(EMPTY_FORM);
  const [gallery, setGallery] = useState<GalleryItem[]>([]);
  const [originalUrls, setOriginalUrls] = useState<string[]>([]);
  const [cropQueue, setCropQueue] = useState<File[]>([]);
  const [cropIndex, setCropIndex] = useState(0);
  const [cropTransform, setCropTransform] = useState<CropTransform>(
    DEFAULT_CROP_TRANSFORM,
  );
  const [cropProcessing, setCropProcessing] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Food | null>(null);
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);
  const [imageDragIndex, setImageDragIndex] = useState<number | null>(null);
  const [imageDragOverIndex, setImageDragOverIndex] = useState<number | null>(
    null,
  );

  const categoriesQuery = useQuery({
    queryKey: ["adminCategories", selectedBranch?.id ?? "all"],
    queryFn: () => adminApi.getCategories(),
  });

  const foodsQuery = useQuery({
    queryKey: ["adminFoods", selectedBranch?.id ?? "all", categoryFilter],
    queryFn: () =>
      adminApi.getFoods(
        categoryFilter ? { categoryId: categoryFilter } : undefined,
      ),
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

  const invalidate = useCallback(() => {
    queryClient.invalidateQueries({ queryKey: ["adminFoods"] });
    queryClient.invalidateQueries({ queryKey: ["adminDashboard"] });
  }, [queryClient]);

  const revokeGalleryPreviews = useCallback((items: GalleryItem[]) => {
    for (const item of items) {
      if (item.kind === "new" && item.url.startsWith("blob:")) {
        URL.revokeObjectURL(item.url);
      }
    }
  }, []);

  const clearCropQueue = useCallback(() => {
    setCropQueue([]);
    setCropIndex(0);
    setCropTransform(DEFAULT_CROP_TRANSFORM);
    setCropProcessing(false);
  }, []);

  const openCreate = () => {
    setEditing(null);
    setForm({
      ...EMPTY_FORM,
      categoryId: categoryFilter || categories[0]?.id || "",
    });
    setGallery([]);
    setOriginalUrls([]);
    clearCropQueue();
    setModalOpen(true);
  };

  const openEdit = useCallback(
    (food: Food) => {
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
      const urls = food.imageUrls ?? [];
      setGallery(
        urls.map((url) => ({
          key: `existing-${galleryKeyRef.current++}`,
          kind: "existing" as const,
          url,
        })),
      );
      setOriginalUrls(urls);
      setCropQueue([]);
      setCropIndex(0);
      setCropTransform(DEFAULT_CROP_TRANSFORM);
      setCropProcessing(false);
      setModalOpen(true);
    },
    [],
  );

  const closeModal = () => {
    revokeGalleryPreviews(gallery);
    setModalOpen(false);
    setEditing(null);
    setGallery([]);
    setOriginalUrls([]);
    clearCropQueue();
  };

  // Deep link from the command palette: /admin/foods?edit=<foodId>.
  useEffect(() => {
    if (!editParam || handledEditRef.current === editParam) return;
    if (foodsQuery.isLoading) return;
    const target = foods.find((food) => food.id === editParam);
    if (!target) {
      handledEditRef.current = editParam;
      toast({
        title: t("Food not found", "ምግቡ አልተገኘም", "Nyaanni hin argamne"),
        type: "error",
      });
      router.replace("/admin/foods", { scroll: false });
      return;
    }
    handledEditRef.current = editParam;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- deep link opens the editor once foods load
    openEdit(target);
    router.replace("/admin/foods", { scroll: false });
  }, [
    editParam,
    foodsQuery.isLoading,
    foods,
    openEdit,
    router,
    t,
    toast,
  ]);

  const syncImages = async (foodId: string, wasEditing: boolean) => {
    const existingOrderedUrls = gallery
      .filter((item) => item.kind === "existing")
      .map((item) => item.url);
    const newFiles = gallery
      .filter((item) => item.kind === "new" && item.file)
      .map((item) => item.file as File);

    if (newFiles.length > 0) {
      const result = await adminApi.uploadFoodImages(
        foodId,
        newFiles,
        existingOrderedUrls,
      );
      const uploadedUrls = result.imageUrls.slice(existingOrderedUrls.length);
      let uploadedIndex = 0;
      const desiredOrder = gallery
        .map((item) =>
          item.kind === "existing"
            ? item.url
            : uploadedUrls[uploadedIndex++] ?? "",
        )
        .filter(Boolean);
      const alreadyOrdered =
        desiredOrder.length === result.imageUrls.length &&
        desiredOrder.every((url, index) => url === result.imageUrls[index]);
      if (!alreadyOrdered) {
        await adminApi.uploadFoodImages(foodId, [], desiredOrder);
      }
      return;
    }

    if (!wasEditing) return;
    const keptChanged =
      existingOrderedUrls.length !== originalUrls.length ||
      existingOrderedUrls.some((url, index) => url !== originalUrls[index]);
    if (!keptChanged) return;

    if (existingOrderedUrls.length === 0) {
      if (originalUrls.length > 0) {
        await adminApi.deleteFoodImages(foodId);
      }
      return;
    }
    await adminApi.uploadFoodImages(foodId, [], existingOrderedUrls);
  };

  const saveMutation = useMutation({
    mutationFn: async () => {
      const price = Number(form.price);
      if (
        !form.name.trim() ||
        !form.categoryId ||
        !Number.isFinite(price) ||
        price < 0
      ) {
        throw new Error(
          t(
            "Name, category and a valid price are required.",
            "ስም፣ ምድብ እና ትክክለኛ ዋጋ ያስፈልጋሉ።",
            "Maqaa, ramaddii fi gatii sirrii barbaachisa.",
          ),
        );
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

      const wasEditing = Boolean(editing);
      let foodId: string;
      if (editing) {
        await adminApi.updateFood(editing.id, payload);
        foodId = editing.id;
      } else {
        const created = await adminApi.createFood(payload);
        foodId = created.id;
      }

      await syncImages(foodId, wasEditing);
      return { foodId, wasEditing };
    },
    onSuccess: ({ wasEditing }) => {
      invalidate();
      closeModal();
      toast({
        title: wasEditing
          ? t("Food updated", "ምግብ ተሻሽሏል", "Nyaanni haaromfameera")
          : t("Food created", "ምግብ ተፈጥሯል", "Nyaanni uumameera"),
        type: "success",
      });
    },
    onError: (err: Error) => {
      toast({
        title: t(
          "Could not save food",
          "ምግቡን ማስቀመጥ አልተቻለም",
          "Nyaata olkaawuu hin dandeenye",
        ),
        description: err.message,
        type: "error",
      });
    },
  });

  const toggleMutation = useMutation<
    { id: string; isAvailable: boolean; isSoldOut: boolean },
    Error,
    ToggleVariables,
    ToggleContext
  >({
    mutationFn: ({ food, next }) =>
      adminApi.toggleFoodAvailability(food.id, next),
    onMutate: async ({ food, next }) => {
      await queryClient.cancelQueries({ queryKey: ["adminFoods"] });
      const snapshots = queryClient.getQueriesData<Food[]>({
        queryKey: ["adminFoods"],
      });
      for (const [key, data] of snapshots) {
        if (!data) continue;
        queryClient.setQueryData<Food[]>(
          key,
          data.map((item) =>
            item.id === food.id ? { ...item, ...next } : item,
          ),
        );
      }
      return { snapshots };
    },
    onError: (err: Error, _variables, context) => {
      if (context?.snapshots) {
        for (const [key, data] of context.snapshots) {
          queryClient.setQueryData(key, data);
        }
      }
      toast({
        title: t(
          "Could not update availability",
          "ተገኝነቱን ማዘመን አልተቻለም",
          "Argama haaromsuu hin dandeenye",
        ),
        description: err.message,
        type: "error",
      });
    },
    onSuccess: () => {
      invalidate();
    },
  });

  const duplicateMutation = useMutation({
    mutationFn: (id: string) => adminApi.duplicateFood(id),
    onSuccess: (copy) => {
      invalidate();
      toast({
        title: t("Food duplicated", "ምግብ ተቀድቷል", "Nyaanni koppii ta'eera"),
        description: t(
          `Created an inactive copy: ${copy.name}`,
          `የተዘጋ ቅጂ ተፈጥሯል፡ ${copy.name}`,
          `Koppii dhaabbataa uumameera: ${copy.name}`,
        ),
        type: "success",
      });
    },
    onError: (err: Error) => {
      toast({
        title: t(
          "Could not duplicate food",
          "ምግቡን መቅዳት አልተቻለም",
          "Nyaata koppii gochuu hin dandeenye",
        ),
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
        title: t(
          "Could not reorder items",
          "እቃዎችን እንደገና ማደራጀት አልተቻለም",
          "Meeshaalee irra deebi'ii tartiibessuu hin dandeenye",
        ),
        description: err.message,
        type: "error",
      });
    },
  });

  const canReorder = Boolean(
    selectedBranch && categoryFilter && !onlyIncomplete,
  );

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
      toast({
        title: t("Food deleted", "ምግብ ተሰርዟል", "Nyaanni haqameera"),
        type: "success",
      });
    },
    onError: (err: Error) => {
      setDeleteTarget(null);
      toast({
        title: t(
          "Could not delete food",
          "ምግቡን መሰረዝ አልተቻለም",
          "Nyaata haquu hin dandeenye",
        ),
        description: err.message,
        type: "error",
      });
    },
  });

  const handleFilesSelected = (files: FileList | null) => {
    if (!files?.length) return;
    const remaining = MAX_IMAGES - gallery.length;
    if (remaining <= 0) {
      toast({
        title: t(
          "Image limit reached",
          "የፎቶ ገደብ ደርሷል",
          "Daangaan suuraa ga'eera",
        ),
        description: `${t("A food item can have up to", "አንድ የምግብ እቃ ቢበዛ", "Meeshaan nyaataa hanga")} ${MAX_IMAGES} ${t("images.", "ፎቶዎች ሊኖሩት ይችላል።", "suuraa qabaachuu danda'a.")}`,
        type: "warning",
      });
      return;
    }
    const picked = Array.from(files).slice(0, remaining);
    setCropQueue(picked);
    setCropIndex(0);
    setCropTransform(DEFAULT_CROP_TRANSFORM);
  };

  const handleCropConfirm = async () => {
    const currentFile = cropQueue[cropIndex];
    if (!currentFile) return;
    setCropProcessing(true);
    try {
      const cropped = await createCroppedImageFile(
        currentFile,
        cropTransform,
      );
      const previewUrl = URL.createObjectURL(cropped);
      setGallery((previous) => [
        ...previous,
        {
          key: `new-${galleryKeyRef.current++}`,
          kind: "new",
          url: previewUrl,
          file: cropped,
        },
      ]);
      if (cropIndex + 1 < cropQueue.length) {
        setCropIndex((index) => index + 1);
        setCropTransform(DEFAULT_CROP_TRANSFORM);
      } else {
        setCropQueue([]);
        setCropIndex(0);
        setCropTransform(DEFAULT_CROP_TRANSFORM);
      }
    } catch (err: unknown) {
      toast({
        title: t(
          "Could not crop photo",
          "ፎቶውን መቁረጥ አልተቻለም",
          "Suuraa kutuun hin dandeenye",
        ),
        description: err instanceof Error ? err.message : undefined,
        type: "error",
      });
    } finally {
      setCropProcessing(false);
    }
  };

  const cancelCropQueue = () => {
    clearCropQueue();
  };

  const removeGalleryItem = (key: string) => {
    setGallery((previous) => {
      const target = previous.find((item) => item.key === key);
      if (target?.kind === "new" && target.url.startsWith("blob:")) {
        URL.revokeObjectURL(target.url);
      }
      return previous.filter((item) => item.key !== key);
    });
  };

  const moveGalleryItem = (from: number, to: number) => {
    setGallery((previous) => moveArrayItem(previous, from, to));
  };

  const setPrimaryGalleryItem = (index: number) => {
    setGallery((previous) => setPrimaryArrayItem(previous, index));
  };

  const handleImageDragStart = (
    event: DragEvent<HTMLDivElement>,
    index: number,
  ) => {
    setImageDragIndex(index);
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("text/plain", String(index));
  };

  const handleImageDrop = (
    event: DragEvent<HTMLDivElement>,
    targetIndex: number,
  ) => {
    event.preventDefault();
    if (imageDragIndex === null || imageDragIndex === targetIndex) {
      setImageDragIndex(null);
      setImageDragOverIndex(null);
      return;
    }
    moveGalleryItem(imageDragIndex, targetIndex);
    setImageDragIndex(null);
    setImageDragOverIndex(null);
  };

  const incompleteCount = useMemo(() => countIncompleteFoods(foods), [foods]);
  const visibleFoods = useMemo(
    () => filterFoodsByCompleteness(foods, onlyIncomplete),
    [foods, onlyIncomplete],
  );

  const formCompleteness = foodCompleteness({
    nameAm: form.nameAm,
    nameOm: form.nameOm,
    descriptionAm: form.descriptionAm,
    descriptionOm: form.descriptionOm,
  });

  const totalImages = gallery.length;
  const canCreate = Boolean(selectedBranch) && categories.length > 0;
  const submitDisabled =
    saveMutation.isPending ||
    !form.name.trim() ||
    !form.categoryId ||
    !form.price.trim() ||
    Number(form.price) < 0;
  const pendingToggleFoodId = toggleMutation.isPending
    ? toggleMutation.variables?.food.id
    : undefined;
  const pendingDuplicateId = duplicateMutation.isPending
    ? duplicateMutation.variables
    : undefined;
  const currentCropFile = cropQueue[cropIndex];

  const missingFieldLabel = (food: Food) => {
    const completeness = foodCompleteness(food);
    const labels = completeness.missing.map((field) => {
      switch (field) {
        case "nameAm":
          return t("Amharic name", "የአማርኛ ስም", "Maqaa Amaariffaa");
        case "descriptionAm":
          return t("Amharic description", "የአማርኛ መግለጫ", "Ibsa Amaariffaa");
        case "nameOm":
          return t("Afaan Oromoo name", "የኦሮምኛ ስም", "Maqaa Afaan Oromoo");
        default:
          return t(
            "Afaan Oromoo description",
            "የኦሮምኛ መግለጫ",
            "Ibsa Afaan Oromoo",
          );
      }
    });
    return `${t("Missing", "የለም", "Hin jiru")}: ${labels.join(", ")}`;
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-display font-semibold text-on-surface tracking-tight">
            {t("Foods", "ምግቦች", "Nyaatota")}
          </h1>
          <p className="text-xs text-on-surface-muted font-medium mt-1">
            {t(
              "Manage dishes, prices, availability and photos.",
              "ምግቦችን፣ ዋጋዎችን፣ ተገኝነትን እና ፎቶዎችን ያስተዳድሩ።",
              "Nyaatota, gatiiwwan, argama fi suuraawwan bulchi.",
            )}
          </p>
        </div>
        <div className="flex flex-col items-end gap-1">
          <div className="flex flex-wrap items-center justify-end gap-2">
            {selectedBranch?.slug && (
              <Link
                href={`/b/${selectedBranch.slug}`}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 rounded-lg border border-outline-variant bg-surface-container-lowest px-3 py-2 text-xs font-semibold text-on-surface transition-colors hover:bg-surface-container"
              >
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                {t("Preview menu", "ምናሌን ቅድመ-ይሁንታ", "Menyuu dursee ilaali")}
              </Link>
            )}
            <Button
              onClick={openCreate}
              disabled={!canCreate}
              icon={<Plus className="w-4 h-4" />}
            >
              {t("New Food", "አዲስ ምግብ", "Nyaata Haaraa")}
            </Button>
          </div>
          {!selectedBranch ? (
            <p className="text-[11px] text-warning font-medium">
              {t(
                "Select a specific branch first.",
                "መጀመሪያ የተወሰነ ቅርንጫፍ ይምረጡ።",
                "Duraan damee murtaa'e filadhu.",
              )}
            </p>
          ) : categories.length === 0 && !categoriesQuery.isLoading ? (
            <p className="text-[11px] text-warning font-medium">
              {t(
                "Create a category first.",
                "መጀመሪያ ምድብ ፍጠር።",
                "Duraan ramaddii uumi.",
              )}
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
            {t(category.name, category.nameAm, category.nameOm)}
          </button>
        ))}
      </div>

      <div className="rounded-2xl border border-outline-variant/40 bg-surface-container-lowest shadow-xs overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-3.5 border-b border-outline-variant/40">
          <div className="flex flex-wrap items-center gap-2 text-sm font-semibold text-on-surface">
            <UtensilsCrossed className="w-4 h-4 text-on-surface-faint" />
            {visibleFoods.length}{" "}
            {t(
              visibleFoods.length === 1 ? "item" : "items",
              visibleFoods.length === 1 ? "እቃ" : "እቃዎች",
              visibleFoods.length === 1 ? "meeshaa" : "meeshaalee",
            )}
            {selectedBranch && !categoryFilter && foods.length > 1 && !onlyIncomplete && (
              <span className="text-[11px] text-on-surface-faint font-medium">
                {t(
                  "Select a category to drag-reorder items.",
                  "እቃዎችን በመጎተት ለማደራጀት ምድብ ይምረጡ።",
                  "Meeshaalee harkisanii tartiibessuuf ramaddii filadhu.",
                )}
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={() => setOnlyIncomplete((value) => !value)}
            aria-pressed={onlyIncomplete}
            disabled={incompleteCount === 0 && !onlyIncomplete}
            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors disabled:cursor-default disabled:opacity-60 ${
              onlyIncomplete
                ? "border-warning/50 bg-warning-container text-on-warning-container"
                : "border-outline-variant/60 bg-surface-container-lowest text-on-surface-muted hover:bg-surface-container hover:text-on-surface"
            }`}
          >
            <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
            {t(
              "Incomplete translations",
              "ያልተሟሉ ትርጉሞች",
              "Hiikaawwan hin guutamne",
            )}
            <span className="tabular-nums">({incompleteCount})</span>
          </button>
        </div>

        {(foodsQuery.isLoading || categoriesQuery.isLoading) && (
          <div
            role="status"
            aria-label={t(
              "Loading foods…",
              "ምግቦችን በመጫን ላይ…",
              "Nyaatota fe'aa jira…",
            )}
            className="space-y-3 p-4"
          >
            {Array.from({ length: 5 }).map((_, index) => (
              <div
                key={index}
                className="flex items-center gap-3 rounded-xl p-2"
              >
                <Skeleton
                  radius="lg"
                  height={48}
                  width={48}
                  className="shrink-0"
                />
                <div className="flex-1 space-y-2">
                  <Skeleton radius="sm" height={12} width="40%" />
                  <Skeleton radius="sm" height={10} width="62%" />
                </div>
                <Skeleton radius="full" height={28} width={86} />
              </div>
            ))}
          </div>
        )}

        {foodsQuery.isError && !foodsQuery.isLoading && (
          <ErrorState
            title={t(
              "Failed to load foods",
              "ምግቦችን መጫን አልተሳካም",
              "Nyaatota fe'uu hin milkoofne",
            )}
            onRetry={() => foodsQuery.refetch()}
            className="py-8"
          />
        )}

        {!foodsQuery.isLoading &&
          !foodsQuery.isError &&
          foods.length === 0 && (
            <EmptyState
              icon={<UtensilsCrossed className="w-7 h-7" />}
              title={t(
                "No food items yet",
                "እስካሁን የምግብ እቃ የለም",
                "Ammaaf meeshaan nyaataa hin jiru",
              )}
              description={t(
                "Add dishes to your menu so customers can order them.",
                "ደንበኞች እንዲያዙ ምግቦችን ወደ ምናሌዎ ጨምሩ።",
                "Maamiltoonni akka ajajan nyaatota menyuu keessatti dabali.",
              )}
              className="py-10"
            />
          )}

        {!foodsQuery.isLoading &&
          !foodsQuery.isError &&
          foods.length > 0 &&
          visibleFoods.length === 0 && (
            <div className="flex flex-col items-center gap-2 px-4 py-12 text-center">
              <div className="flex h-12 w-12 items-center justify-center rounded-full bg-success-container text-success">
                <Check className="h-6 w-6" aria-hidden="true" />
              </div>
              <p className="text-sm font-semibold text-on-surface">
                {t(
                  "All items have Amharic and Afaan Oromoo translations.",
                  "ሁሉም እቃዎች የአማርኛ እና የኦሮምኛ ትርጉሞች አላቸው።",
                  "Meeshaaleen hundi hiika Amaariffaa fi Afaan Oromoo qabu.",
                )}
              </p>
              <button
                type="button"
                onClick={() => setOnlyIncomplete(false)}
                className="text-xs font-semibold text-primary hover:underline"
              >
                {t("Show all items", "ሁሉንም እቃዎች አሳይ", "Meeshaalee hunda agarsiisi")}
              </button>
            </div>
          )}

        {!foodsQuery.isLoading &&
          !foodsQuery.isError &&
          visibleFoods.length > 0 && (
            <div className="divide-y divide-outline-variant/40">
              {visibleFoods.map((food) => {
                const image =
                  food.imageUrls?.[0] || food.thumbnailUrl || undefined;
                const category = categoryById.get(food.categoryId);
                const orderable = food.isAvailable && !food.isSoldOut;
                const completeness = foodCompleteness(food);
                const togglePending = pendingToggleFoodId === food.id;
                const duplicatePending = pendingDuplicateId === food.id;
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
                      if (!canReorder || !draggedId || draggedId === food.id)
                        return;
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
                        title={t(
                          "Drag to reorder",
                          "ለማደራጀት ጎትት",
                          "Tartiibessuuf harkisi",
                        )}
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
                          <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full border border-danger/30 bg-danger-container text-on-danger-container">
                            {t("Sold out", "አልቀረም", "Lallaafameera")}
                          </span>
                        )}
                        {!food.isAvailable && (
                          <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full border border-outline-variant/50 bg-surface-container text-on-surface-muted">
                            {t("Hidden", "የተደበቀ", "Dhokate")}
                          </span>
                        )}
                        {completeness.missingLanguages.map((language) => (
                          <span
                            key={language}
                            title={missingFieldLabel(food)}
                            className="inline-flex items-center gap-1 rounded-full border border-warning/30 bg-warning-container px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-on-warning-container"
                          >
                            <AlertTriangle
                              className="h-2.5 w-2.5"
                              aria-hidden="true"
                            />
                            {language.toUpperCase()}
                          </span>
                        ))}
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

                    <div className="flex flex-wrap items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          const next = orderable
                            ? { isSoldOut: true }
                            : { isAvailable: true, isSoldOut: false };
                          toggleMutation.mutate({ food, next });
                        }}
                        disabled={togglePending}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors disabled:opacity-60 ${
                          orderable
                            ? "bg-success-container text-success hover:bg-success-container/80"
                            : "bg-surface-container text-on-surface-muted hover:bg-surface-container-high"
                        }`}
                        title={
                          orderable
                            ? t(
                                "Mark as sold out",
                                "አልቀረም ብለህ ምልክት አድርግ",
                                "Akka lallaafame mallattoo godhi",
                              )
                            : t(
                                "Mark as available",
                                "ይገኛል ብለህ ምልክት አድርግ",
                                "Akka argamu mallattoo godhi",
                              )
                        }
                      >
                        {orderable ? (
                          <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                        ) : (
                          <EyeOff className="w-3.5 h-3.5" aria-hidden="true" />
                        )}
                        {orderable
                          ? t("Available", "ይገኛል", "Argama")
                          : food.isSoldOut
                            ? t("Sold out", "አልቀረም", "Lallaafameera")
                            : t("Hidden", "የተደበቀ", "Dhokate")}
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
                        onClick={() => duplicateMutation.mutate(food.id)}
                        disabled={duplicatePending}
                        className="p-2 rounded-lg text-on-surface-muted hover:bg-surface-container hover:text-on-surface transition-colors disabled:opacity-50"
                        title={t("Duplicate", "ቅጂ ፍጠር", "Koppii uumi")}
                        aria-label={`${t("Duplicate", "ቅጂ ፍጠር", "Koppii uumi")} ${t(food.name, food.nameAm, food.nameOm)}`}
                      >
                        <Copy className="w-4 h-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(food)}
                        className="p-2 rounded-lg text-danger hover:bg-danger-container transition-colors"
                        aria-label={`${t("Delete", "ሰርዝ", "Haqi")} ${t(food.name, food.nameAm, food.nameOm)}`}
                      >
                        <Trash2 className="w-4 h-4" aria-hidden="true" />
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
        title={
          editing
            ? t("Edit Food", "ምግብ አርትዕ", "Nyaata Gulaali")
            : t("New Food", "አዲስ ምግብ", "Nyaata Haaraa")
        }
        size="lg"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!submitDisabled) saveMutation.mutate();
          }}
          className="space-y-4"
        >
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label
                htmlFor="food-category"
                className="block text-xs font-semibold text-on-surface mb-1"
              >
                {t("Category", "ምድብ", "Ramaddii")} *
              </label>
              <select
                id="food-category"
                required
                value={form.categoryId}
                onChange={(e) =>
                  setForm({ ...form, categoryId: e.target.value })
                }
                className="w-full rounded-xl border border-outline-variant/60 bg-surface-container-lowest px-3 py-2 text-sm text-on-surface focus:border-primary focus:outline-none"
              >
                <option value="">
                  {t("Select a category", "ምድብ ይምረጡ", "Ramaddii filadhu")}
                </option>
                {categories.map((category) => (
                  <option key={category.id} value={category.id}>
                    {t(category.name, category.nameAm, category.nameOm)}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label
                htmlFor="food-price"
                className="block text-xs font-semibold text-on-surface mb-1"
              >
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
            <div className="flex items-end pb-1">
              {formCompleteness.complete ? (
                <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-success">
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  {t(
                    "All translations complete",
                    "ሁሉም ትርጉሞች ተሟልተዋል",
                    "Hiikni hundi guutameera",
                  )}
                </p>
              ) : (
                <p className="inline-flex items-start gap-1.5 text-[11px] font-medium text-warning">
                  <AlertTriangle
                    className="mt-0.5 h-3.5 w-3.5 shrink-0"
                    aria-hidden="true"
                  />
                  {t(
                    "Some translations are missing — customers see English for those fields.",
                    "አንዳንድ ትርጉሞች ጎድተዋል — ደንበኞች ለእነዚያ መስኮች እንግሊዝኛ ያያሉ።",
                    "Hiikni tokko tokko hafeera — maamiltoonni dirreewwan sanaaf Ingiliffaa ilaalu.",
                  )}
                </p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
            {LANGUAGE_SECTIONS.map((section) => {
              const isEnglish = section.code === "en";
              const sectionComplete =
                section.code === "en"
                  ? Boolean(form.name.trim())
                  : foodCompleteness({
                      nameAm: form.nameAm,
                      nameOm: form.nameOm,
                      descriptionAm: form.descriptionAm,
                      descriptionOm: form.descriptionOm,
                    }).missingByLanguage[section.code].length === 0;
              return (
                <section
                  key={section.code}
                  className="space-y-2.5 rounded-xl border border-outline-variant/50 bg-surface-container-low/50 p-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-xs font-bold uppercase tracking-wider text-on-surface-muted">
                      {t(...section.title)}
                      {section.required ? " *" : ""}
                    </h3>
                    {!isEnglish && (
                      <span
                        className={`inline-flex items-center gap-1 text-[10px] font-semibold ${
                          sectionComplete ? "text-success" : "text-warning"
                        }`}
                      >
                        {sectionComplete ? (
                          <Check className="h-3 w-3" aria-hidden="true" />
                        ) : (
                          <AlertTriangle
                            className="h-3 w-3"
                            aria-hidden="true"
                          />
                        )}
                        {sectionComplete
                          ? t("Complete", "ተሟልቷል", "Guutameera")
                          : t("Incomplete", "ያልተሟላ", "Hin guutamne")}
                      </span>
                    )}
                  </div>
                  <div>
                    <label
                      htmlFor={`food-${section.nameKey}`}
                      className="block text-[11px] font-semibold text-on-surface mb-1"
                    >
                      {t("Name", "ስም", "Maqaa")}
                    </label>
                    <input
                      id={`food-${section.nameKey}`}
                      required={section.required}
                      value={form[section.nameKey]}
                      onChange={(e) =>
                        setForm({ ...form, [section.nameKey]: e.target.value })
                      }
                      className="w-full rounded-xl border border-outline-variant/60 bg-surface-container-lowest px-3 py-2 text-sm text-on-surface focus:border-primary focus:outline-none"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor={`food-${section.descKey}`}
                      className="block text-[11px] font-semibold text-on-surface mb-1"
                    >
                      {t("Description", "መግለጫ", "Ibsa")}
                    </label>
                    <textarea
                      id={`food-${section.descKey}`}
                      rows={3}
                      value={form[section.descKey]}
                      onChange={(e) =>
                        setForm({ ...form, [section.descKey]: e.target.value })
                      }
                      className="w-full rounded-xl border border-outline-variant/60 bg-surface-container-lowest px-3 py-2 text-sm text-on-surface focus:border-primary focus:outline-none"
                    />
                  </div>
                </section>
              );
            })}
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
                  className="rounded border-outline-variant accent-primary"
                />
                {t(...flag.label)}
              </label>
            ))}
          </div>

          {/* Images */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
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
                {t(
                  "No photos yet. The first photo is used on the menu card.",
                  "እስካሁን ፎቶ የለም። የመጀመሪያው ፎቶ በምናሌ ካርድ ላይ ይጠቀማል።",
                  "Ammaaf suuraan hin jiru. Suuraan jalqabaa kaardii menyuu irratti fayyadama.",
                )}
              </p>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                {gallery.map((item, index) => {
                  const isPrimary = index === 0;
                  return (
                    <div
                      key={item.key}
                      draggable
                      onDragStart={(event) =>
                        handleImageDragStart(event, index)
                      }
                      onDragOver={(event) => {
                        if (imageDragIndex === null) return;
                        event.preventDefault();
                        event.dataTransfer.dropEffect = "move";
                        if (imageDragOverIndex !== index) {
                          setImageDragOverIndex(index);
                        }
                      }}
                      onDrop={(event) => handleImageDrop(event, index)}
                      onDragEnd={() => {
                        setImageDragIndex(null);
                        setImageDragOverIndex(null);
                      }}
                      className={`group relative aspect-[4/3] overflow-hidden rounded-xl border bg-surface-container ${
                        imageDragIndex === index ? "opacity-50" : ""
                      } ${
                        imageDragOverIndex === index
                          ? "border-primary ring-2 ring-primary/30"
                          : "border-outline-variant/50"
                      }`}
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={item.url}
                        alt=""
                        className="h-full w-full object-cover"
                      />
                      {isPrimary && (
                        <span className="absolute left-1.5 top-1.5 inline-flex items-center gap-1 rounded-full bg-primary px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-on-primary shadow-sm">
                          <Star
                            className="h-2.5 w-2.5 fill-current"
                            aria-hidden="true"
                          />
                          {t("Primary", "ዋና", "Jalqabaa")}
                        </span>
                      )}
                      <div className="absolute inset-x-0 bottom-0 flex items-center justify-between gap-0.5 bg-black/65 p-1 backdrop-blur-xs">
                        <div className="flex items-center gap-0.5">
                          <button
                            type="button"
                            disabled={index === 0}
                            onClick={() => moveGalleryItem(index, index - 1)}
                            aria-label={t(
                              "Move photo left",
                              "ፎቶውን ወደ ግራ አንቀሳቅስ",
                              "Suuraa gara bitaatti sochoosi",
                            )}
                            className="flex h-6 w-6 items-center justify-center rounded text-white/90 transition-colors hover:bg-white/20 disabled:opacity-30"
                          >
                            <ArrowLeft
                              className="h-3.5 w-3.5"
                              aria-hidden="true"
                            />
                          </button>
                          <button
                            type="button"
                            disabled={isPrimary}
                            onClick={() => setPrimaryGalleryItem(index)}
                            aria-label={t(
                              "Set as primary photo",
                              "እንደ ዋና ፎቶ አድርግ",
                              "Akka suuraa jalqabaatti godhi",
                            )}
                            title={t(
                              "Set as primary photo",
                              "እንደ ዋና ፎቶ አድርግ",
                              "Akka suuraa jalqabaatti godhi",
                            )}
                            className="flex h-6 w-6 items-center justify-center rounded text-white/90 transition-colors hover:bg-white/20 disabled:opacity-30"
                          >
                            <Star
                              className={`h-3.5 w-3.5 ${isPrimary ? "fill-current" : ""}`}
                              aria-hidden="true"
                            />
                          </button>
                          <button
                            type="button"
                            disabled={index === gallery.length - 1}
                            onClick={() => moveGalleryItem(index, index + 1)}
                            aria-label={t(
                              "Move photo right",
                              "ፎቶውን ወደ ቀኝ አንቀሳቅስ",
                              "Suuraa gara mirgaatti sochoosi",
                            )}
                            className="flex h-6 w-6 items-center justify-center rounded text-white/90 transition-colors hover:bg-white/20 disabled:opacity-30"
                          >
                            <ArrowRight
                              className="h-3.5 w-3.5"
                              aria-hidden="true"
                            />
                          </button>
                        </div>
                        <div className="flex items-center gap-0.5">
                          <GripVertical
                            className="h-3.5 w-3.5 cursor-grab text-white/60"
                            aria-hidden="true"
                          />
                          <button
                            type="button"
                            onClick={() => removeGalleryItem(item.key)}
                            aria-label={t(
                              "Remove photo",
                              "ፎቶ አስወግድ",
                              "Suuraa haqi",
                            )}
                            className="flex h-6 w-6 items-center justify-center rounded text-white/90 transition-colors hover:bg-danger"
                          >
                            <X className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
            {totalImages > 0 && (
              <p className="text-[11px] text-on-surface-faint">
                {t(
                  "Drag to reorder, or use the arrows. The first photo is the card cover.",
                  "ለማደራጀት ይጎትቱ ወይም ቀስቶችን ይጠቀሙ። የመጀመሪያው ፎቶ የካርድ ሽፋን ነው።",
                  "Tartiibessuuf harkisi yookiin xiyyaara fayyadami. Suuraan jalqabaa qaama kaardii ti.",
                )}
              </p>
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
              {editing
                ? t("Save changes", "ለውጦችን አስቀምጥ", "Jijjiirama olkaa'i")
                : t("Create", "ፍጠር", "Uumi")}
            </Button>
          </div>
        </form>
      </Modal>

      {currentCropFile && (
        <ImageCropModal
          file={currentCropFile}
          transform={cropTransform}
          onChange={setCropTransform}
          onConfirm={() => void handleCropConfirm()}
          onCancel={cancelCropQueue}
          processing={cropProcessing}
          queuePosition={{ index: cropIndex, total: cropQueue.length }}
        />
      )}

      <ConfirmDialog
        isOpen={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) deleteMutation.mutate(deleteTarget.id);
        }}
        title={t(
          "Delete food item?",
          "የምግብ እቃውን መሰረዝ?",
          "Meeshaa nyaataa haquu?",
        )}
        description={
          deleteTarget
            ? `${t("Delete", "ሰርዝ", "Haqi")} "${t(deleteTarget.name, deleteTarget.nameAm, deleteTarget.nameOm)}"? ${t("This cannot be undone.", "ይህ መመለስ አይቻልም።", "Kun hin deebi'u.")}`
            : undefined
        }
        confirmLabel={t("Delete", "ሰርዝ", "Haqi")}
        cancelLabel={t("Cancel", "ሰርዝ", "Haqi")}
        variant="danger"
        loading={deleteMutation.isPending}
      />
    </div>
  );
}

export default function AdminFoodsPage() {
  return (
    <Suspense fallback={<FoodsPageFallback />}>
      <AdminFoodsPageContent />
    </Suspense>
  );
}
