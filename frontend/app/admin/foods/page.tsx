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
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Check,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  GripVertical,
  Image as ImageIcon,
  Pencil,
  Plus,
  Search,
  Star,
  Store,
  Trash2,
  UtensilsCrossed,
  X,
} from "lucide-react";

import { useBranch } from "@/contexts/BranchContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { adminApi, type FoodInput } from "@/lib/api/admin";
import { adminErrorMessage } from "@/lib/adminErrors";
import type {
  Allergen,
  Category,
  Food,
  FoodOption,
  FoodOptionGroup,
} from "@/types";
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
import {
  ALLERGEN_LABELS,
  labelOf,
  type LocalizedLabel,
} from "@/lib/labels";
import {
  ALLERGEN_ORDER,
  MAX_OPTION_GROUPS,
  MAX_OPTIONS_PER_GROUP,
  MAX_PREP_MINUTES,
  MAX_RELATED_FOODS,
  createEmptyOption,
  createEmptyOptionGroup,
  normalizeAllergens,
  optionGroupsFromFood,
  optionGroupsPayload,
  optionTranslationCompleteness,
  parsePrepMinutes,
  relatedFoodCandidates,
  toggleRelatedFoodId,
  validateOptionGroups,
  type OptionGroupIssue,
} from "@/lib/foodOptions";

const MAX_IMAGES = 5;

type FoodFlagKey =
  | "isAvailable"
  | "isSoldOut"
  | "isPopular"
  | "isChefRecommended"
  | "isNewItem"
  | "isVegetarian"
  | "isVegan"
  | "isHalal"
  | "isSpicy"
  | "containsNuts"
  | "isGlutenFree";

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
  optionGroups: FoodOptionGroup[];
  allergens: Allergen[];
  prepMinutes: string;
  relatedFoodIds: string[];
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
  optionGroups: [],
  allergens: [],
  prepMinutes: "",
  relatedFoodIds: [],
};

const FLAGS: Array<{ key: FoodFlagKey; label: LocalizedLabel }> = [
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
  const [searchTerm, setSearchTerm] = useState("");
  const [availabilityFilter, setAvailabilityFilter] = useState<
    "ALL" | "AVAILABLE" | "UNAVAILABLE"
  >("ALL");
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

  const optionIssues = useMemo(
    () => validateOptionGroups(form.optionGroups),
    [form.optionGroups],
  );
  const optionIssuesByGroup = useMemo(() => {
    const map = new Map<number, OptionGroupIssue[]>();
    for (const issue of optionIssues) {
      if (!("groupIndex" in issue)) continue;
      const list = map.get(issue.groupIndex) ?? [];
      list.push(issue);
      map.set(issue.groupIndex, list);
    }
    return map;
  }, [optionIssues]);
  const optionTranslation = useMemo(
    () => optionTranslationCompleteness(form.optionGroups),
    [form.optionGroups],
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

  // Same-branch menu pool for the "Goes well with" picker; shares the cache
  // with the unfiltered list and only loads when the editor is open.
  const allFoodsQuery = useQuery({
    queryKey: ["adminFoods", selectedBranch?.id ?? "all", ""],
    queryFn: () => adminApi.getFoods(),
    enabled: modalOpen,
  });

  const categories = useMemo<Category[]>(
    () => categoriesQuery.data ?? [],
    [categoriesQuery.data],
  );
  const foods = useMemo<Food[]>(
    () => foodsQuery.data ?? [],
    [foodsQuery.data],
  );
  const allFoods = useMemo<Food[]>(
    () => allFoodsQuery.data ?? foods,
    [allFoodsQuery.data, foods],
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
      optionGroups: [],
      allergens: [],
      prepMinutes: "",
      relatedFoodIds: [],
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
        optionGroups: optionGroupsFromFood(food),
        allergens: normalizeAllergens(food.allergens),
        prepMinutes:
          food.prepMinutes !== undefined && food.prepMinutes !== null
            ? String(food.prepMinutes)
            : "",
        relatedFoodIds: Array.isArray(food.relatedFoodIds)
          ? food.relatedFoodIds.slice(0, MAX_RELATED_FOODS)
          : [],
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

  const updateOptionGroup = (
    groupIndex: number,
    patch: Partial<FoodOptionGroup>,
  ) => {
    setForm((previous) => ({
      ...previous,
      optionGroups: previous.optionGroups.map((group, index) =>
        index === groupIndex ? { ...group, ...patch } : group,
      ),
    }));
  };

  const addOptionGroup = () => {
    setForm((previous) => {
      if (previous.optionGroups.length >= MAX_OPTION_GROUPS) return previous;
      return {
        ...previous,
        optionGroups: [
          ...previous.optionGroups,
          createEmptyOptionGroup(previous.optionGroups.length),
        ],
      };
    });
  };

  const removeOptionGroup = (groupIndex: number) => {
    setForm((previous) => ({
      ...previous,
      optionGroups: previous.optionGroups.filter((_, index) => index !== groupIndex),
    }));
  };

  const moveOptionGroup = (groupIndex: number, direction: -1 | 1) => {
    setForm((previous) => ({
      ...previous,
      optionGroups: moveArrayItem(
        previous.optionGroups,
        groupIndex,
        groupIndex + direction,
      ),
    }));
  };

  const addGroupOption = (groupIndex: number) => {
    setForm((previous) => ({
      ...previous,
      optionGroups: previous.optionGroups.map((group, index) => {
        if (index !== groupIndex) return group;
        if (group.options.length >= MAX_OPTIONS_PER_GROUP) return group;
        return {
          ...group,
          options: [...group.options, createEmptyOption(group.options.length)],
        };
      }),
    }));
  };

  const removeGroupOption = (groupIndex: number, optionIndex: number) => {
    setForm((previous) => ({
      ...previous,
      optionGroups: previous.optionGroups.map((group, index) =>
        index === groupIndex
          ? {
              ...group,
              options: group.options.filter(
                (_, currentOptionIndex) => currentOptionIndex !== optionIndex,
              ),
            }
          : group,
      ),
    }));
  };

  const moveGroupOption = (
    groupIndex: number,
    optionIndex: number,
    direction: -1 | 1,
  ) => {
    setForm((previous) => ({
      ...previous,
      optionGroups: previous.optionGroups.map((group, index) =>
        index === groupIndex
          ? {
              ...group,
              options: moveArrayItem(
                group.options,
                optionIndex,
                optionIndex + direction,
              ),
            }
          : group,
      ),
    }));
  };

  const updateGroupOption = (
    groupIndex: number,
    optionIndex: number,
    patch: Partial<FoodOption>,
  ) => {
    setForm((previous) => ({
      ...previous,
      optionGroups: previous.optionGroups.map((group, index) =>
        index === groupIndex
          ? {
              ...group,
              options: group.options.map((option, currentOptionIndex) =>
                currentOptionIndex === optionIndex
                  ? { ...option, ...patch }
                  : option,
              ),
            }
          : group,
      ),
    }));
  };

  const setGroupOptionDefault = (
    groupIndex: number,
    optionIndex: number,
    checked: boolean,
  ) => {
    setForm((previous) => ({
      ...previous,
      optionGroups: previous.optionGroups.map((group, index) => {
        if (index !== groupIndex) return group;
        const single = Math.max(1, Number(group.maxSelections) || 1) === 1;
        return {
          ...group,
          options: group.options.map((option, currentOptionIndex) => {
            if (currentOptionIndex === optionIndex) {
              return { ...option, isDefault: checked };
            }
            return checked && single
              ? { ...option, isDefault: false }
              : option;
          }),
        };
      }),
    }));
  };

  const toggleAllergen = (allergen: Allergen) => {
    setForm((previous) => ({
      ...previous,
      allergens: previous.allergens.includes(allergen)
        ? previous.allergens.filter((entry) => entry !== allergen)
        : [...previous.allergens, allergen],
    }));
  };

  const addRelatedFood = (foodId: string) => {
    if (!foodId) return;
    setForm((previous) => ({
      ...previous,
      relatedFoodIds: toggleRelatedFoodId(
        previous.relatedFoodIds,
        foodId,
        MAX_RELATED_FOODS,
      ),
    }));
  };

  const removeRelatedFood = (foodId: string) => {
    setForm((previous) => ({
      ...previous,
      relatedFoodIds: previous.relatedFoodIds.filter((id) => id !== foodId),
    }));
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
      if (optionIssues.length > 0) {
        throw new Error(
          t(
            "Fix the option group errors before saving.",
            "ከማስቀመጥዎ በፊት የአማራጭ ቡድን ስህተቶችን ያስተካክሉ።",
            "Yeroo olkaawuu dura dogoggora garee filannoo sirreessi.",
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
        optionGroups: optionGroupsPayload(form.optionGroups),
        allergens: normalizeAllergens(form.allergens),
        prepMinutes: parsePrepMinutes(form.prepMinutes) ?? 0,
        relatedFoodIds: form.relatedFoodIds.slice(0, MAX_RELATED_FOODS),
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
        description: adminErrorMessage(err, t),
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
        description: adminErrorMessage(err, t),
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
        description: adminErrorMessage(err, t),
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
        description: adminErrorMessage(err, t),
        type: "error",
      });
    },
  });

  const normalizedSearch = searchTerm.trim().toLowerCase();
  const hasListFilters =
    Boolean(normalizedSearch) ||
    availabilityFilter !== "ALL" ||
    onlyIncomplete;

  const canReorder = Boolean(
    selectedBranch &&
      categoryFilter &&
      !onlyIncomplete &&
      !normalizedSearch &&
      availabilityFilter === "ALL",
  );

  const sortedFoods = useMemo(
    () =>
      [...foods].sort(
        (a, b) =>
          (a.sortOrder ?? 0) - (b.sortOrder ?? 0) ||
          a.name.localeCompare(b.name),
      ),
    [foods],
  );

  const commitReorder = (list: Food[]) => {
    reorderMutation.mutate(
      list.map((food, i) => ({ id: food.id, sortOrder: i })),
    );
  };

  const handleDropOnFood = (target: Food) => {
    if (!draggedId || draggedId === target.id) {
      setDraggedId(null);
      setDragOverId(null);
      return;
    }
    const list = [...sortedFoods];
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
    commitReorder(list);
  };

  const moveFood = (food: Food, direction: -1 | 1) => {
    if (!canReorder || reorderMutation.isPending) return;
    const list = [...sortedFoods];
    const index = list.findIndex((item) => item.id === food.id);
    const target = index + direction;
    if (index < 0 || target < 0 || target >= list.length) return;
    const [moved] = list.splice(index, 1);
    list.splice(target, 0, moved);
    commitReorder(list);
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
        description: adminErrorMessage(err, t),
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
        description: adminErrorMessage(err, t),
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
  const visibleFoods = useMemo(() => {
    const byCompleteness = filterFoodsByCompleteness(foods, onlyIncomplete);
    return byCompleteness.filter((food) => {
      const orderable = food.isAvailable && !food.isSoldOut;
      if (availabilityFilter === "AVAILABLE" && !orderable) return false;
      if (availabilityFilter === "UNAVAILABLE" && orderable) return false;
      if (!normalizedSearch) return true;
      const category = categoryById.get(food.categoryId);
      const haystack = [
        food.name,
        food.nameAm,
        food.nameOm,
        food.description,
        food.descriptionAm,
        food.descriptionOm,
        category?.name,
        category?.nameAm,
        category?.nameOm,
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      return haystack.includes(normalizedSearch);
    });
  }, [
    foods,
    onlyIncomplete,
    availabilityFilter,
    normalizedSearch,
    categoryById,
  ]);

  const clearListFilters = () => {
    setSearchTerm("");
    setAvailabilityFilter("ALL");
    setOnlyIncomplete(false);
  };

  const formCompleteness = foodCompleteness({
    nameAm: form.nameAm,
    nameOm: form.nameOm,
    descriptionAm: form.descriptionAm,
    descriptionOm: form.descriptionOm,
  });

  const relatedBranchId = editing?.branchId ?? selectedBranch?.id ?? "";
  const pairingCandidates = useMemo(
    () => relatedFoodCandidates(allFoods, relatedBranchId, editing?.id),
    [allFoods, relatedBranchId, editing?.id],
  );
  const selectedPairings = form.relatedFoodIds.map((id) => ({
    id,
    food: allFoods.find((food) => food.id === id),
  }));

  const totalImages = gallery.length;
  const canCreate = Boolean(selectedBranch) && categories.length > 0;
  const submitDisabled =
    saveMutation.isPending ||
    !form.name.trim() ||
    !form.categoryId ||
    !form.price.trim() ||
    Number(form.price) < 0 ||
    optionIssues.length > 0;
  const pendingToggleFoodId = toggleMutation.isPending
    ? toggleMutation.variables?.food.id
    : undefined;
  const pendingDuplicateId = duplicateMutation.isPending
    ? duplicateMutation.variables
    : undefined;
  const currentCropFile = cropQueue[cropIndex];

  const describeOptionIssue = (issue: OptionGroupIssue): string => {
    switch (issue.code) {
      case "too_many_groups":
        return t(
          `Up to ${MAX_OPTION_GROUPS} option groups are allowed.`,
          `እስከ ${MAX_OPTION_GROUPS} የአማራጭ ቡድኖች ይፈቀዳሉ።`,
          `Hanga ${MAX_OPTION_GROUPS} gareewwan filannoo hayyamamu.`,
        );
      case "group_name_required":
        return t(
          "Give each option group an English name.",
          "ለእያንዳንዱ የአማራጭ ቡድን የእንግሊዝኛ ስም ይስጡ።",
          "Garee filannoo tokkoon tokkoon isaa maqaa Ingiliffaa kenni.",
        );
      case "group_description_too_long":
        return t(
          "Group descriptions must be 300 characters or fewer.",
          "የቡድን መግለጫዎች ከ300 ፊደላት መብለጥ የለባቸውም።",
          "Ibsi garee hanga arfaa 300 caaluu hin qabu.",
        );
      case "group_no_options":
        return t(
          "Add at least one option to this group.",
          "ወደዚህ ቡድን ቢያንስ አንድ አማራጭ ይጨምሩ።",
          "Garee kanaaf yoo xiqqaate filannoo tokko dabali.",
        );
      case "group_too_many_options":
        return t(
          `A group can have up to ${MAX_OPTIONS_PER_GROUP} options.`,
          `አንድ ቡድን ቢበዛ ${MAX_OPTIONS_PER_GROUP} አማራጮች ሊኖሩት ይችላል።`,
          `Gareen tokko hanga ${MAX_OPTIONS_PER_GROUP} filannoo qabaachuu danda'a.`,
        );
      case "group_min_out_of_range":
        return t(
          "Minimum selections must be between 0 and 20.",
          "አነስተኛ ምርጫ ከ0 እስከ 20 መሆን አለበት።",
          "Filannoon xiqqaan 0 fi 20 gidduu ta'uu qaba.",
        );
      case "group_max_out_of_range":
        return t(
          "Maximum selections must be between 1 and 20.",
          "ከፍተኛ ምርጫ ከ1 እስከ 20 መሆን አለበት።",
          "Filannoon guddaan 1 fi 20 gidduu ta'uu qaba.",
        );
      case "group_min_exceeds_max":
        return t(
          "Minimum selections cannot exceed maximum selections.",
          "አነስተኛ ምርጫ ከከፍተኛ ምርጫ መብለጥ አይችልም።",
          "Filannoon xiqqaan filannoo guddaa caaluu hin danda'u.",
        );
      case "group_required_min":
        return t(
          "Required groups must allow at least 1 selection.",
          "አስፈላጊ ቡድኖች ቢያንስ 1 ምርጫ መፍቀድ አለባቸው።",
          "Gareewwan barbaachisan yoo xiqqaate filannoo 1 hayyamuu qabu.",
        );
      case "group_required_no_available":
        return t(
          "Required groups need at least one available option.",
          "አስፈላጊ ቡድኖች ቢያንስ አንድ የሚገኝ አማራጭ ያስፈልጋቸዋል።",
          "Gareewwan barbaachisan yoo xiqqaate filannoo argamu tokko barbaadu.",
        );
      case "option_name_required":
        return t(
          "Give each option an English name.",
          "ለእያንዳንዱ አማራጭ የእንግሊዝኛ ስም ይስጡ።",
          "Filannoo tokkoon tokkoon isaa maqaa Ingiliffaa kenni.",
        );
      case "option_name_too_long":
        return t(
          "Option names must be 120 characters or fewer.",
          "የአማራጭ ስሞች ከ120 ፊደላት መብለጥ የለባቸውም።",
          "Maqaan filannoo hanga arfaa 120 caaluu hin qabu.",
        );
      case "option_delta_invalid":
        return t(
          "Price change must be between 0 and 1,000,000 ETB.",
          "የዋጋ ለውጥ ከ0 እስከ 1,000,000 ብር መሆን አለበት።",
          "Jijjiiramni gatii 0 fi 1,000,000 ETB gidduu ta'uu qaba.",
        );
      case "option_duplicate_id":
        return t(
          "Option ids must be unique within a group.",
          "የአማራጭ መለያዎች በአንድ ቡድን ውስጥ ልዩ መሆን አለባቸው።",
          "Eenyummanni filannoo garee tokko keessatti adda ta'uu qaba.",
        );
      case "group_defaults_exceed_max":
        return t(
          "Default options cannot exceed the maximum selections.",
          "ነባሪ አማራጮች ከከፍተኛ ምርጫ መብለጥ አይችሉም።",
          "Filannoonni durtii filannoo guddaa caaluu hin danda'an.",
        );
      default:
        return t(
          "Check the option group settings.",
          "የአማራጭ ቡድን ቅንብሮችን ያረጋግጡ።",
          "Qindaa'ina garee filannoo ilaali.",
        );
    }
  };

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
                className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-outline-variant bg-surface-container-lowest px-3 py-2 text-xs font-semibold text-on-surface transition-colors hover:bg-surface-container"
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
          className={`inline-flex min-h-11 items-center rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors ${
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
            className={`inline-flex min-h-11 items-center rounded-xl px-3.5 py-2 text-xs font-semibold transition-colors ${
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
        <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3.5 border-b border-outline-variant/40 sm:px-5">
          <div className="flex flex-wrap items-center gap-2 text-sm font-semibold text-on-surface">
            <UtensilsCrossed className="w-4 h-4 text-on-surface-faint" />
            {visibleFoods.length}
            {hasListFilters ? ` / ${foods.length}` : ""}{" "}
            {t(
              visibleFoods.length === 1 ? "item" : "items",
              visibleFoods.length === 1 ? "እቃ" : "እቃዎች",
              visibleFoods.length === 1 ? "meeshaa" : "meeshaalee",
            )}
            {selectedBranch &&
              !categoryFilter &&
              foods.length > 1 &&
              !onlyIncomplete &&
              !normalizedSearch &&
              availabilityFilter === "ALL" && (
              <span className="text-[11px] text-on-surface-faint font-medium">
                {t(
                  "Select a category to drag-reorder items.",
                  "እቃዎችን በመጎተት ለማደራጀት ምድብ ይምረጡ።",
                  "Meeshaalee harkisanii tartiibessuuf ramaddii filadhu.",
                )}
              </span>
            )}
            {selectedBranch && categoryFilter && foods.length > 1 && hasListFilters && (
              <span className="text-[11px] text-on-surface-faint font-medium">
                {t(
                  "Clear filters to reorder items.",
                  "እቃዎችን ለማደራጀት ማጣሪያዎችን አጽዳ።",
                  "Meeshaalee tartiibessuuf filtoota qulqulleessi.",
                )}
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={() => setOnlyIncomplete((value) => !value)}
            aria-pressed={onlyIncomplete}
            disabled={incompleteCount === 0 && !onlyIncomplete}
            className={`inline-flex min-h-11 items-center gap-1.5 rounded-full border px-3 text-[11px] font-semibold transition-colors disabled:cursor-default disabled:opacity-60 ${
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

        <div className="flex flex-col gap-2 border-b border-outline-variant/40 bg-surface-container/30 p-3 sm:flex-row sm:items-center">
          <div className="relative min-w-0 flex-1">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-on-surface-faint"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder={t(
                "Search dishes in any language…",
                "ምግቦችን በማንኛውም ቋንቋ ይፈልጉ…",
                "Nyaatota afaan kamiyyuun barbaadi…",
              )}
              aria-label={t("Search foods", "ምግቦችን ፈልግ", "Nyaatota barbaadi")}
              className="min-h-11 w-full rounded-xl border border-outline-variant/50 bg-surface-container-lowest pl-9 pr-3 text-xs text-on-surface placeholder:text-on-surface-faint focus:border-primary focus:outline-none"
            />
          </div>
          <div className="flex items-center gap-2">
            <select
              value={availabilityFilter}
              onChange={(e) =>
                setAvailabilityFilter(
                  e.target.value as "ALL" | "AVAILABLE" | "UNAVAILABLE",
                )
              }
              aria-label={t(
                "Filter by availability",
                "በተገኝነት አጥር",
                "Argamaan filtari",
              )}
              className="min-h-11 flex-1 rounded-xl border border-outline-variant/50 bg-surface-container-lowest px-3 text-xs font-semibold text-on-surface focus:border-primary focus:outline-none sm:flex-none"
            >
              <option value="ALL">
                {t("All availability", "ሁሉም ተገኝነት", "Argamni hundi")}
              </option>
              <option value="AVAILABLE">
                {t("Available", "ይገኛል", "Argama")}
              </option>
              <option value="UNAVAILABLE">
                {t("Sold out / hidden", "አልቀረም / የተደበቀ", "Lallaafame / dhokate")}
              </option>
            </select>
            {hasListFilters && (
              <Button
                variant="ghost"
                size="sm"
                className="min-h-11"
                onClick={clearListFilters}
                icon={<X className="h-3.5 w-3.5" />}
              >
                {t("Clear", "አጽዳ", "Qulqulleessi")}
              </Button>
            )}
          </div>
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
              {onlyIncomplete &&
              !normalizedSearch &&
              availabilityFilter === "ALL" ? (
                <>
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
                    className="min-h-11 text-xs font-semibold text-primary hover:underline"
                  >
                    {t("Show all items", "ሁሉንም እቃዎች አሳይ", "Meeshaalee hunda agarsiisi")}
                  </button>
                </>
              ) : (
                <>
                  <div className="flex h-12 w-12 items-center justify-center rounded-full bg-surface-container text-on-surface-muted">
                    <Search className="h-6 w-6" aria-hidden="true" />
                  </div>
                  <p className="text-sm font-semibold text-on-surface">
                    {t(
                      "No items match your filters.",
                      "ከማጣሪያዎችዎ ጋር የሚመሳሰል እቃ የለም።",
                      "Meeshaan filtaroota keessan waliin wal simu hin jiru.",
                    )}
                  </p>
                  <button
                    type="button"
                    onClick={clearListFilters}
                    className="min-h-11 text-xs font-semibold text-primary hover:underline"
                  >
                    {t("Clear filters", "ማጣሪያዎችን አጽዳ", "Filtoota qulqulleessi")}
                  </button>
                </>
              )}
            </div>
          )}

        {!foodsQuery.isLoading &&
          !foodsQuery.isError &&
          visibleFoods.length > 0 && (
            <div className="divide-y divide-outline-variant/40">
              {visibleFoods.map((food, index) => {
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
                        aria-hidden="true"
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
                      {canReorder && (
                        <>
                          <button
                            type="button"
                            onClick={() => moveFood(food, -1)}
                            disabled={reorderMutation.isPending || index === 0}
                            className="flex h-11 w-11 items-center justify-center rounded-xl text-on-surface-muted transition-colors hover:bg-surface-container hover:text-on-surface disabled:opacity-40"
                            aria-label={`${t("Move up", "ወደ ላይ አንቀሳቅስ", "Gara oliutti sochi")} ${t(food.name, food.nameAm, food.nameOm)}`}
                          >
                            <ArrowUp className="h-4 w-4" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => moveFood(food, 1)}
                            disabled={
                              reorderMutation.isPending ||
                              index === visibleFoods.length - 1
                            }
                            className="flex h-11 w-11 items-center justify-center rounded-xl text-on-surface-muted transition-colors hover:bg-surface-container hover:text-on-surface disabled:opacity-40"
                            aria-label={`${t("Move down", "ወደ ታች አንቀሳቅስ", "Gara jalaatti sochi")} ${t(food.name, food.nameAm, food.nameOm)}`}
                          >
                            <ArrowDown className="h-4 w-4" aria-hidden="true" />
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          const next = orderable
                            ? { isSoldOut: true }
                            : { isAvailable: true, isSoldOut: false };
                          toggleMutation.mutate({ food, next });
                        }}
                        disabled={togglePending}
                        className={`inline-flex min-h-11 items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition-colors disabled:opacity-60 ${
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
                        className="min-h-11"
                        onClick={() => openEdit(food)}
                        icon={<Pencil className="w-3.5 h-3.5" />}
                      >
                        {t("Edit", "አርትዕ", "Gulaali")}
                      </Button>
                      <button
                        type="button"
                        onClick={() => duplicateMutation.mutate(food.id)}
                        disabled={duplicatePending}
                        className="flex h-11 w-11 items-center justify-center rounded-xl text-on-surface-muted transition-colors hover:bg-surface-container hover:text-on-surface disabled:opacity-50"
                        title={t("Duplicate", "ቅጂ ፍጠር", "Koppii uumi")}
                        aria-label={`${t("Duplicate", "ቅጂ ፍጠር", "Koppii uumi")} ${t(food.name, food.nameAm, food.nameOm)}`}
                      >
                        <Copy className="w-4 h-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteTarget(food)}
                        className="flex h-11 w-11 items-center justify-center rounded-xl text-danger transition-colors hover:bg-danger-container"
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

          {/* Allergens + prep time */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_190px]">
            <fieldset className="rounded-xl border border-outline-variant/50 bg-surface-container-low/50 p-3">
              <legend className="px-1 text-xs font-bold uppercase tracking-wider text-on-surface-muted">
                {t("Allergens", "አለርጂዎች", "Allerjiiwwan")}
              </legend>
              <div className="flex flex-wrap gap-x-4 gap-y-2">
                {ALLERGEN_ORDER.map((allergen) => (
                  <label
                    key={allergen}
                    className="flex items-center gap-1.5 text-xs font-semibold text-on-surface"
                  >
                    <input
                      type="checkbox"
                      checked={form.allergens.includes(allergen)}
                      onChange={() => toggleAllergen(allergen)}
                      className="rounded border-outline-variant accent-primary"
                    />
                    {t(...labelOf(ALLERGEN_LABELS, allergen))}
                  </label>
                ))}
              </div>
              <p className="mt-2 text-[11px] text-on-surface-faint">
                {t(
                  "Shown to customers with a cross-contact note on the item sheet.",
                  "በእቃው ዝርዝር ላይ ከመስቀለኛ ተጽዕኖ ማስታወሻ ጋር ለደንበኞች ይታያል።",
                  "Waraabbii tuqaa dabarsaa waliin fuula meeshaa irratti maamiltootaaf agarsiifama.",
                )}
              </p>
            </fieldset>
            <div>
              <label
                htmlFor="food-prep-minutes"
                className="mb-1 block text-xs font-semibold text-on-surface"
              >
                {t("Prep time (minutes)", "የዝግጅት ጊዜ (ደቂቃ)", "Yeroo Qophii (daqiiqaa)")}
              </label>
              <input
                id="food-prep-minutes"
                type="number"
                min={0}
                max={MAX_PREP_MINUTES}
                step={1}
                value={form.prepMinutes}
                onChange={(event) =>
                  setForm({ ...form, prepMinutes: event.target.value })
                }
                placeholder={t("e.g. 15", "ለምሳሌ 15", "fkn. 15")}
                className="w-full rounded-xl border border-outline-variant/60 bg-surface-container-lowest px-3 py-2 text-sm text-on-surface focus:border-primary focus:outline-none"
              />
              <p className="mt-1.5 text-[11px] leading-relaxed text-on-surface-faint">
                {t(
                  "0–240 minutes. Leave blank or 0 to hide the prep chip.",
                  "ከ0–240 ደቂቃ። የዝግጅት ምልክቱን ለመደበቅ ባዶ ወይም 0 ይሁን።",
                  "Daqiiqaa 0–240. Mallattoo qophii dhoksuuf duwwaa ykn 0 ta'i.",
                )}
              </p>
            </div>
          </div>

          {/* Option groups */}
          <div className="space-y-3 rounded-xl border border-outline-variant/50 bg-surface-container-low/40 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-on-surface-muted">
                  {t("Options & modifiers", "አማራጮች እና ማሻሻያዎች", "Filannoo fi Jijjiirama")}{" "}
                  <span className="font-normal text-on-surface-faint tabular-nums">
                    ({form.optionGroups.length}/{MAX_OPTION_GROUPS})
                  </span>
                </h3>
                <p className="mt-0.5 text-[11px] leading-relaxed text-on-surface-faint">
                  {t(
                    "Add groups (e.g. Size, Spice level) and the options customers can choose.",
                    "ቡድኖችን (ለምሳሌ መጠን፣ የቅመም ደረጃ) እና ደንበኞች ሊመርጡት የሚችሉ አማራጮችን ይጨምሩ።",
                    "Gareewwan (fkn. Hanga, Sadarkaa Qaraa) fi filannoo maamiltoonni filachuu danda'an dabali.",
                  )}
                </p>
              </div>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                icon={<Plus className="h-3.5 w-3.5" />}
                disabled={form.optionGroups.length >= MAX_OPTION_GROUPS}
                onClick={addOptionGroup}
              >
                {t("Add option group", "የአማራጭ ቡድን ጨምር", "Garee filannoo dabali")}
              </Button>
            </div>

            {form.optionGroups.length > 0 && !optionTranslation.complete && (
              <p
                role="status"
                className="flex items-start gap-1.5 rounded-lg border border-warning/30 bg-warning-container/60 px-2.5 py-2 text-[11px] font-medium leading-relaxed text-on-warning-container"
              >
                <AlertTriangle
                  className="mt-0.5 h-3.5 w-3.5 shrink-0"
                  aria-hidden="true"
                />
                {t(
                  `Option translation hint: ${optionTranslation.groupsMissingAm + optionTranslation.optionsMissingAm} missing Amharic and ${optionTranslation.groupsMissingOm + optionTranslation.optionsMissingOm} missing Afaan Oromoo names.`,
                  `የአማራጭ ትርጉም ማስታወሻ፦ ${optionTranslation.groupsMissingAm + optionTranslation.optionsMissingAm} የአማርኛ እና ${optionTranslation.groupsMissingOm + optionTranslation.optionsMissingOm} የአፋን ኦሮሞ ስሞች ጎድተዋል።`,
                  `Yaadannoo hiikaa filannoo: maqaa Amaariffaa ${optionTranslation.groupsMissingAm + optionTranslation.optionsMissingAm} fi maqaa Afaan Oromoo ${optionTranslation.groupsMissingOm + optionTranslation.optionsMissingOm} hafan.`,
                )}
              </p>
            )}

            {optionIssues
              .filter((issue) => issue.code === "too_many_groups")
              .map((issue) => (
                <p
                  key={issue.code}
                  role="alert"
                  className="text-xs font-semibold text-danger"
                >
                  {describeOptionIssue(issue)}
                </p>
              ))}

            {form.optionGroups.length === 0 && (
              <p className="rounded-lg border border-dashed border-outline-variant/60 px-3 py-4 text-center text-[11px] text-on-surface-faint">
                {t(
                  "No options yet. Customers can add this dish directly from the menu.",
                  "እስካሁን አማራጮች የለም። ደንበኞች ይህን ምግብ ከምናሌው ላይ በቀጥታ ማከል ይችላሉ።",
                  "Ammaaf filannoon hin jiru. Maamiltoonni nyaata kana menyuu irraa kallattiin dabaluu danda'u.",
                )}
              </p>
            )}

            {form.optionGroups.map((group, groupIndex) => {
              const groupIssues = optionIssuesByGroup.get(groupIndex) ?? [];
              const missingGroupAm =
                (!group.nameAm || !group.nameAm.trim() ? 1 : 0) +
                group.options.filter(
                  (option) => !option.nameAm || !option.nameAm.trim(),
                ).length;
              const missingGroupOm =
                (!group.nameOm || !group.nameOm.trim() ? 1 : 0) +
                group.options.filter(
                  (option) => !option.nameOm || !option.nameOm.trim(),
                ).length;
              return (
                <div
                  key={group.id}
                  className="space-y-3 rounded-xl border border-outline-variant/60 bg-surface-container-lowest p-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-on-surface">
                        <span className="mr-1.5 tabular-nums text-on-surface-faint">
                          {groupIndex + 1}.
                        </span>
                        {group.name.trim() ||
                          t("Untitled group", "ርዕስ የሌለው ቡድን", "Garee mataa hin qabne")}
                      </p>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5">
                        <label className="inline-flex items-center gap-1 text-[11px] font-semibold text-on-surface-muted">
                          <input
                            type="checkbox"
                            checked={group.isActive !== false}
                            onChange={(event) =>
                              updateOptionGroup(groupIndex, {
                                isActive: event.target.checked,
                              })
                            }
                            className="rounded border-outline-variant accent-primary"
                          />
                          {t("Active", "ንቁ", "Sochii jira")}
                        </label>
                        <label className="inline-flex items-center gap-1 text-[11px] font-semibold text-on-surface-muted">
                          <input
                            type="checkbox"
                            checked={Boolean(group.required)}
                            onChange={(event) => {
                              const required = event.target.checked;
                              updateOptionGroup(groupIndex, {
                                required,
                                ...(required
                                  ? {
                                      minSelections: Math.max(
                                        1,
                                        Number(group.minSelections) || 0,
                                      ),
                                    }
                                  : {}),
                              });
                            }}
                            className="rounded border-outline-variant accent-primary"
                          />
                          {t("Required", "ያስፈልጋል", "Barbaachisa")}
                        </label>
                        {missingGroupAm > 0 || missingGroupOm > 0 ? (
                          <span className="inline-flex items-center gap-1 rounded-full border border-warning/30 bg-warning-container px-2 py-0.5 text-[10px] font-semibold text-on-warning-container">
                            <AlertTriangle
                              className="h-2.5 w-2.5"
                              aria-hidden="true"
                            />
                            {t(
                              `Missing AM: ${missingGroupAm}, OM: ${missingGroupOm}`,
                              `የጎደለ አማ: ${missingGroupAm}፣ ኦሮ: ${missingGroupOm}`,
                              `Hafe AM: ${missingGroupAm}, OM: ${missingGroupOm}`,
                            )}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-success">
                            <Check className="h-3 w-3" aria-hidden="true" />
                            {t("Translations complete", "ትርጉሞች ተሟልተዋል", "Hiikni guutameera")}
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={groupIndex === 0}
                        onClick={() => moveOptionGroup(groupIndex, -1)}
                        aria-label={t(
                          "Move group up",
                          "ቡድኑን ወደ ላይ አንቀሳቅስ",
                          "Garee ol sochoosi",
                        )}
                        className="flex h-8 w-8 items-center justify-center rounded-lg border border-outline-variant/60 text-on-surface-muted hover:bg-surface-container disabled:opacity-35"
                      >
                        <ArrowUp className="h-4 w-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        disabled={groupIndex === form.optionGroups.length - 1}
                        onClick={() => moveOptionGroup(groupIndex, 1)}
                        aria-label={t(
                          "Move group down",
                          "ቡድኑን ወደ ታች አንቀሳቅስ",
                          "Garee gadi sochoosi",
                        )}
                        className="flex h-8 w-8 items-center justify-center rounded-lg border border-outline-variant/60 text-on-surface-muted hover:bg-surface-container disabled:opacity-35"
                      >
                        <ArrowDown className="h-4 w-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => removeOptionGroup(groupIndex)}
                        aria-label={t(
                          "Remove option group",
                          "የአማራጭ ቡድን አስወግድ",
                          "Garee filannoo haqi",
                        )}
                        className="flex h-8 w-8 items-center justify-center rounded-lg text-danger hover:bg-danger-container"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                    {(
                      [
                        {
                          key: "name",
                          label: t("Group name (EN)", "የቡድን ስም (EN)", "Maqaa garee (EN)"),
                        },
                        {
                          key: "nameAm",
                          label: t("Group name (AM)", "የቡድን ስም (AM)", "Maqaa garee (AM)"),
                        },
                        {
                          key: "nameOm",
                          label: t("Group name (OM)", "የቡድን ስም (OM)", "Maqaa garee (OM)"),
                        },
                      ] as const
                    ).map((field) => (
                      <div key={field.key}>
                        <label
                          htmlFor={`option-group-${groupIndex}-${field.key}`}
                          className="mb-1 block text-[11px] font-semibold text-on-surface"
                        >
                          {field.label}
                        </label>
                        <input
                          id={`option-group-${groupIndex}-${field.key}`}
                          value={group[field.key] ?? ""}
                          maxLength={120}
                          onChange={(event) =>
                            updateOptionGroup(groupIndex, {
                              [field.key]: event.target.value,
                            })
                          }
                          className="w-full rounded-lg border border-outline-variant/60 bg-surface-container-lowest px-2.5 py-1.5 text-sm text-on-surface focus:border-primary focus:outline-none"
                        />
                      </div>
                    ))}
                  </div>

                  <details className="rounded-lg border border-outline-variant/40 bg-surface-container-low/40 px-2.5 py-2">
                    <summary className="cursor-pointer text-[11px] font-semibold text-on-surface-muted">
                      {t(
                        "Group description (optional)",
                        "የቡድን መግለጫ (አማራጭ)",
                        "Ibsa garee (filannoo)",
                      )}
                    </summary>
                    <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-3">
                      {(
                        [
                          {
                            key: "description",
                            label: t("Description (EN)", "መግለጫ (EN)", "Ibsa (EN)"),
                          },
                          {
                            key: "descriptionAm",
                            label: t("Description (AM)", "መግለጫ (AM)", "Ibsa (AM)"),
                          },
                          {
                            key: "descriptionOm",
                            label: t("Description (OM)", "መግለጫ (OM)", "Ibsa (OM)"),
                          },
                        ] as const
                      ).map((field) => (
                        <div key={field.key}>
                          <label
                            htmlFor={`option-group-${groupIndex}-${field.key}`}
                            className="mb-1 block text-[11px] font-semibold text-on-surface"
                          >
                            {field.label}
                          </label>
                          <input
                            id={`option-group-${groupIndex}-${field.key}`}
                            value={group[field.key] ?? ""}
                            maxLength={300}
                            onChange={(event) =>
                              updateOptionGroup(groupIndex, {
                                [field.key]: event.target.value,
                              })
                            }
                            className="w-full rounded-lg border border-outline-variant/60 bg-surface-container-lowest px-2.5 py-1.5 text-sm text-on-surface focus:border-primary focus:outline-none"
                          />
                        </div>
                      ))}
                    </div>
                  </details>

                  <div className="grid grid-cols-2 gap-2 sm:max-w-md">
                    <div>
                      <label
                        htmlFor={`option-group-${groupIndex}-min`}
                        className="mb-1 block text-[11px] font-semibold text-on-surface"
                      >
                        {t("Minimum selections", "አነስተኛ ምርጫ", "Filannoo xiqqaa")}
                      </label>
                      <input
                        id={`option-group-${groupIndex}-min`}
                        type="number"
                        min={group.required ? 1 : 0}
                        max={MAX_OPTIONS_PER_GROUP}
                        value={group.minSelections ?? 0}
                        onChange={(event) => {
                          const next = Math.max(
                            0,
                            Math.min(
                              MAX_OPTIONS_PER_GROUP,
                              Math.floor(Number(event.target.value) || 0),
                            ),
                          );
                          updateOptionGroup(groupIndex, {
                            minSelections: group.required
                              ? Math.max(1, next)
                              : next,
                          });
                        }}
                        className="w-full rounded-lg border border-outline-variant/60 bg-surface-container-lowest px-2.5 py-1.5 text-sm tabular-nums text-on-surface focus:border-primary focus:outline-none"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor={`option-group-${groupIndex}-max`}
                        className="mb-1 block text-[11px] font-semibold text-on-surface"
                      >
                        {t("Maximum selections", "ከፍተኛ ምርጫ", "Filannoo guddaa")}
                      </label>
                      <input
                        id={`option-group-${groupIndex}-max`}
                        type="number"
                        min={1}
                        max={MAX_OPTIONS_PER_GROUP}
                        value={group.maxSelections ?? 1}
                        onChange={(event) =>
                          updateOptionGroup(groupIndex, {
                            maxSelections: Math.max(
                              1,
                              Math.min(
                                MAX_OPTIONS_PER_GROUP,
                                Math.floor(Number(event.target.value) || 1),
                              ),
                            ),
                          })
                        }
                        className="w-full rounded-lg border border-outline-variant/60 bg-surface-container-lowest px-2.5 py-1.5 text-sm tabular-nums text-on-surface focus:border-primary focus:outline-none"
                      />
                    </div>
                  </div>
                  <p className="text-[11px] text-on-surface-faint">
                    {t(
                      "Max 1 shows radio buttons; max above 1 shows checkboxes.",
                      "ከፍተኛ 1 የራዲዮ አዝራሮችን ያሳያል፤ ከ1 በላይ ደግሞ ምልክት ሳጥኖችን ያሳያል።",
                      "Guddaan 1 unka raadiyoo agarsiisa; 1 ol immoo saanduqa filannoo agarsiisa.",
                    )}
                  </p>

                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-on-surface-muted">
                        {t("Options", "አማራጮች", "Filannoo")}{" "}
                        <span className="font-normal tabular-nums">
                          ({group.options.length}/{MAX_OPTIONS_PER_GROUP})
                        </span>
                      </span>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        icon={<Plus className="h-3.5 w-3.5" />}
                        disabled={group.options.length >= MAX_OPTIONS_PER_GROUP}
                        onClick={() => addGroupOption(groupIndex)}
                      >
                        {t("Add option", "አማራጭ ጨምር", "Filannoo dabali")}
                      </Button>
                    </div>

                    {group.options.map((option, optionIndex) => (
                      <div
                        key={option.id}
                        className="space-y-2 rounded-lg border border-outline-variant/50 bg-surface-container-low/50 p-2.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-semibold text-on-surface-muted">
                            {t(
                              `Option ${optionIndex + 1}`,
                              `አማራጭ ${optionIndex + 1}`,
                              `Filannoo ${optionIndex + 1}`,
                            )}
                          </span>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              disabled={optionIndex === 0}
                              onClick={() =>
                                moveGroupOption(groupIndex, optionIndex, -1)
                              }
                              aria-label={t(
                                "Move option up",
                                "አማራጩን ወደ ላይ አንቀሳቅስ",
                                "Filannoo ol sochoosi",
                              )}
                              className="flex h-7 w-7 items-center justify-center rounded-md border border-outline-variant/50 text-on-surface-muted hover:bg-surface-container disabled:opacity-35"
                            >
                              <ArrowUp className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              disabled={optionIndex === group.options.length - 1}
                              onClick={() =>
                                moveGroupOption(groupIndex, optionIndex, 1)
                              }
                              aria-label={t(
                                "Move option down",
                                "አማራጩን ወደ ታች አንቀሳቅስ",
                                "Filannoo gadi sochoosi",
                              )}
                              className="flex h-7 w-7 items-center justify-center rounded-md border border-outline-variant/50 text-on-surface-muted hover:bg-surface-container disabled:opacity-35"
                            >
                              <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              disabled={group.options.length <= 1}
                              onClick={() =>
                                removeGroupOption(groupIndex, optionIndex)
                              }
                              aria-label={t(
                                "Remove option",
                                "አማራጭ አስወግድ",
                                "Filannoo haqi",
                              )}
                              className="flex h-7 w-7 items-center justify-center rounded-md text-danger hover:bg-danger-container disabled:opacity-30"
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                          {(
                            [
                              {
                                key: "name",
                                label: t("Option name (EN)", "የአማራጭ ስም (EN)", "Maqaa filannoo (EN)"),
                              },
                              {
                                key: "nameAm",
                                label: t("Option name (AM)", "የአማራጭ ስም (AM)", "Maqaa filannoo (AM)"),
                              },
                              {
                                key: "nameOm",
                                label: t("Option name (OM)", "የአማራጭ ስም (OM)", "Maqaa filannoo (OM)"),
                              },
                            ] as const
                          ).map((field) => (
                            <div key={field.key}>
                              <label
                                htmlFor={`option-${groupIndex}-${optionIndex}-${field.key}`}
                                className="mb-1 block text-[11px] font-semibold text-on-surface"
                              >
                                {field.label}
                              </label>
                              <input
                                id={`option-${groupIndex}-${optionIndex}-${field.key}`}
                                value={option[field.key] ?? ""}
                                maxLength={120}
                                onChange={(event) =>
                                  updateGroupOption(groupIndex, optionIndex, {
                                    [field.key]: event.target.value,
                                  })
                                }
                                className="w-full rounded-lg border border-outline-variant/60 bg-surface-container-lowest px-2.5 py-1.5 text-sm text-on-surface focus:border-primary focus:outline-none"
                              />
                            </div>
                          ))}
                        </div>

                        <div className="flex flex-wrap items-end gap-x-4 gap-y-2">
                          <div className="w-32">
                            <label
                              htmlFor={`option-${groupIndex}-${optionIndex}-delta`}
                              className="mb-1 block text-[11px] font-semibold text-on-surface"
                            >
                              {t("Extra price (ETB)", "ተጨማሪ ዋጋ (ብር)", "Gatii dabalataa (ETB)")}
                            </label>
                            <input
                              id={`option-${groupIndex}-${optionIndex}-delta`}
                              type="number"
                              min={0}
                              max={1_000_000}
                              step="0.01"
                              value={option.priceDelta ?? 0}
                              onChange={(event) =>
                                updateGroupOption(groupIndex, optionIndex, {
                                  priceDelta: Math.max(
                                    0,
                                    Number(event.target.value) || 0,
                                  ),
                                })
                              }
                              className="w-full rounded-lg border border-outline-variant/60 bg-surface-container-lowest px-2.5 py-1.5 text-sm tabular-nums text-on-surface focus:border-primary focus:outline-none"
                            />
                          </div>
                          <label className="inline-flex items-center gap-1.5 pb-1.5 text-xs font-semibold text-on-surface">
                            <input
                              type="checkbox"
                              checked={Boolean(option.isDefault)}
                              onChange={(event) =>
                                setGroupOptionDefault(
                                  groupIndex,
                                  optionIndex,
                                  event.target.checked,
                                )
                              }
                              className="rounded border-outline-variant accent-primary"
                            />
                            {t("Default", "ነባሪ", "Durtii")}
                          </label>
                          <label className="inline-flex items-center gap-1.5 pb-1.5 text-xs font-semibold text-on-surface">
                            <input
                              type="checkbox"
                              checked={option.isAvailable !== false}
                              onChange={(event) =>
                                updateGroupOption(groupIndex, optionIndex, {
                                  isAvailable: event.target.checked,
                                })
                              }
                              className="rounded border-outline-variant accent-primary"
                            />
                            {t("Available", "ይገኛል", "Argama")}
                          </label>
                          {((!option.nameAm || !option.nameAm.trim()) ||
                            (!option.nameOm || !option.nameOm.trim())) && (
                            <span className="pb-1.5 text-[10px] font-semibold text-warning">
                              {t(
                                "AM/OM name missing",
                                "የአማ/ኦሮ ስም የለም",
                                "Maqaan AM/OM hin jiru",
                              )}
                            </span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>

                  {groupIssues.length > 0 && (
                    <ul
                      aria-live="polite"
                      className="space-y-1 rounded-lg border border-danger/30 bg-danger-container/50 px-2.5 py-2 text-[11px] font-medium text-on-danger-container"
                    >
                      {groupIssues.map((issue, issueIndex) => (
                        <li
                          key={`${issue.code}-${issueIndex}`}
                          className="flex items-start gap-1.5"
                        >
                          <AlertTriangle
                            className="mt-0.5 h-3 w-3 shrink-0"
                            aria-hidden="true"
                          />
                          {describeOptionIssue(issue)}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              );
            })}
          </div>

          {/* Related dishes */}
          <div className="space-y-2 rounded-xl border border-outline-variant/50 bg-surface-container-low/40 p-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-bold uppercase tracking-wider text-on-surface-muted">
                {t("Goes well with", "ከዚህ ጋር ይስማማል", "Wajjin ni walsima")}{" "}
                <span className="font-normal text-on-surface-faint tabular-nums">
                  ({form.relatedFoodIds.length}/{MAX_RELATED_FOODS})
                </span>
              </h3>
              <p className="text-[11px] text-on-surface-faint">
                {t(
                  "Curated pairings from this branch. Empty falls back to popular picks.",
                  "ከዚህ ቅርንጫፍ የተመረጡ ጥምሮች። ባዶ ከሆነ ተወዳጅ ምርጦች ይታያሉ።",
                  "Cimoonni damee kanaa irraa filataman. Duwwaa ta'ee durtii filannoo jaallatamoo agarsiisa.",
                )}
              </p>
            </div>

            {form.relatedFoodIds.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {selectedPairings.map(({ id, food }) => (
                  <span
                    key={id}
                    className="inline-flex items-center gap-1 rounded-full border border-outline-variant/60 bg-surface-container-lowest px-2.5 py-1 text-xs font-semibold text-on-surface"
                  >
                    {food
                      ? t(food.name, food.nameAm, food.nameOm)
                      : t("Unavailable item", "የማይገኝ እቃ", "Meeshaa hin argamne")}
                    <button
                      type="button"
                      onClick={() => removeRelatedFood(id)}
                      aria-label={t(
                        "Remove paired dish",
                        "የተጣመረውን ምግብ አስወግድ",
                        "Nyaata walsimsiise haqi",
                      )}
                      className="ml-0.5 rounded-full p-0.5 text-on-surface-muted hover:bg-surface-container hover:text-danger"
                    >
                      <X className="h-3 w-3" aria-hidden="true" />
                    </button>
                  </span>
                ))}
              </div>
            )}

            <div>
              <label
                htmlFor="food-related-picker"
                className="mb-1 block text-[11px] font-semibold text-on-surface"
              >
                {t("Add a paired dish", "የተጣመረ ምግብ ጨምር", "Nyaata walsimsiisu dabali")}
              </label>
              <select
                id="food-related-picker"
                value=""
                disabled={
                  form.relatedFoodIds.length >= MAX_RELATED_FOODS ||
                  pairingCandidates.length === 0
                }
                onChange={(event) => addRelatedFood(event.target.value)}
                className="w-full rounded-lg border border-outline-variant/60 bg-surface-container-lowest px-2.5 py-2 text-sm text-on-surface focus:border-primary focus:outline-none disabled:opacity-55"
              >
                <option value="">
                  {allFoodsQuery.isLoading
                    ? t("Loading dishes…", "ምግቦችን በመጫን ላይ…", "Nyaatota fe'aa jira…")
                    : form.relatedFoodIds.length >= MAX_RELATED_FOODS
                      ? t(
                          "Maximum pairings selected",
                          "ከፍተኛው የጥምሮች ብዛት ተመርጧል",
                          "Baay'inni cimaa filatame ga'eera",
                        )
                      : pairingCandidates.length === 0
                        ? t(
                            "No other dishes on this branch",
                            "በዚህ ቅርንጫፍ ሌላ ምግብ የለም",
                            "Damee kana irratti nyaanni biraa hin jiru",
                          )
                        : t(
                            "Choose a dish…",
                            "ምግብ ይምረጡ…",
                            "Nyaata filadhu…",
                          )}
                </option>
                {pairingCandidates
                  .filter((food) => !form.relatedFoodIds.includes(food.id))
                  .map((food) => (
                    <option key={food.id} value={food.id}>
                      {t(food.name, food.nameAm, food.nameOm)}
                    </option>
                  ))}
              </select>
            </div>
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
