"use client";

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import {
  Building2,
  ClipboardList,
  CornerDownLeft,
  Layers,
  Loader2,
  Search,
  UtensilsCrossed,
  X,
} from "lucide-react";

import { useBranch } from "@/contexts/BranchContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { adminApi } from "@/lib/api/admin";
import type { Category, Food } from "@/types";
import {
  clampPaletteIndex,
  filterPaletteBranches,
  filterPaletteFoods,
  filterPaletteNav,
  filterPaletteOrders,
  nextPaletteIndex,
  type PaletteBranchItem,
  type PaletteFoodItem,
  type PaletteOrderItem,
} from "@/lib/adminPalette";
import { formatCurrency } from "@/lib/format";
import { ADMIN_NAV_ITEMS } from "./adminNav";

interface CommandPaletteProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

interface PaletteResult {
  key: string;
  label: string;
  sublabel?: string;
  icon: ReactNode;
  action: () => void;
}

interface PaletteGroup {
  key: string;
  label: string;
  items: PaletteResult[];
}

const debounceDelay = 250;

function PaletteDialog({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const { t } = useLanguage();
  const {
    branches,
    selectedBranch,
    setSelectedBranch,
    canSwitchBranch,
    showAllBranchesOption,
  } = useBranch();

  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const trimmedQuery = query.trim();

  // Debounce order search only; pages/menu/branches filter instantly.
  useEffect(() => {
    if (trimmedQuery.length < 2) return;
    const timer = window.setTimeout(() => {
      setDebouncedQuery(trimmedQuery);
    }, debounceDelay);
    return () => window.clearTimeout(timer);
  }, [trimmedQuery]);

  const orderTerm =
    trimmedQuery.length >= 2 && debouncedQuery === trimmedQuery
      ? trimmedQuery
      : "";

  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    inputRef.current?.focus();
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, []);

  const categoriesQuery = useQuery({
    queryKey: ["adminCategories", selectedBranch?.id ?? "all"],
    queryFn: () => adminApi.getCategories(),
    staleTime: 30_000,
  });

  const foodsQuery = useQuery({
    queryKey: ["adminFoods", selectedBranch?.id ?? "all", ""],
    queryFn: () => adminApi.getFoods(),
    staleTime: 30_000,
  });

  const ordersQuery = useQuery({
    queryKey: [
      "adminOrders",
      "palette",
      selectedBranch?.id ?? "all",
      orderTerm,
    ],
    queryFn: () => adminApi.getOrders({ search: orderTerm, limit: 8 }),
    enabled: orderTerm.length >= 2,
    staleTime: 10_000,
  });

  const categoriesById = useMemo(() => {
    const map = new Map<string, Category>();
    for (const category of categoriesQuery.data ?? []) {
      map.set(category.id, category);
    }
    return map;
  }, [categoriesQuery.data]);

  const branchById = useMemo(() => {
    const map = new Map(branches.map((branch) => [branch.id, branch]));
    return map;
  }, [branches]);

  const paletteBranches = useMemo<PaletteBranchItem[]>(() => {
    const list: PaletteBranchItem[] = [];
    if (showAllBranchesOption) {
      list.push({
        id: "",
        isAll: true,
        name: ["All Branches", "ሁሉም ቅርንጫፎች", "Dameewwan Hunda"],
      });
    }
    for (const branch of branches) {
      list.push({
        id: branch.id,
        name: [
          branch.name,
          branch.nameAm || branch.name,
          branch.nameOm || branch.name,
        ],
      });
    }
    return list;
  }, [branches, showAllBranchesOption]);

  const paletteFoods = useMemo<PaletteFoodItem[]>(
    () =>
      (foodsQuery.data ?? []).map((food: Food) => {
        const category = categoriesById.get(food.categoryId);
        return {
          id: food.id,
          branchId: food.branchId,
          categoryId: food.categoryId,
          name: food.name,
          nameAm: food.nameAm,
          nameOm: food.nameOm,
          categoryName: category
            ? [category.name, category.nameAm, category.nameOm]
                .filter(Boolean)
                .join(" ")
            : undefined,
        };
      }),
    [categoriesById, foodsQuery.data],
  );

  const paletteOrders = useMemo<PaletteOrderItem[]>(
    () =>
      (ordersQuery.data?.orders ?? []).map((order) => ({
        id: order.id,
        branchId: order.branchId,
        orderNumber: order.orderNumber,
        customerName: order.customerName,
        customerPhone: order.customerPhone,
      })),
    [ordersQuery.data],
  );

  const navResults = filterPaletteNav(trimmedQuery, ADMIN_NAV_ITEMS);
  const branchResults = canSwitchBranch
    ? filterPaletteBranches(trimmedQuery, paletteBranches)
    : [];
  const foodResults = trimmedQuery
    ? filterPaletteFoods(trimmedQuery, paletteFoods).slice(0, 8)
    : [];
  const orderResults = orderTerm
    ? filterPaletteOrders(orderTerm, paletteOrders).slice(0, 8)
    : [];

  const closeAndNavigate = (href: string) => {
    onClose();
    router.push(href);
  };

  const selectBranch = (branchId: string) => {
    setSelectedBranch(branchId);
    onClose();
  };

  const selectFood = (foodId: string) => {
    const food = (foodsQuery.data ?? []).find((item) => item.id === foodId);
    if (food && food.branchId !== selectedBranch?.id) {
      setSelectedBranch(food.branchId);
    }
    onClose();
    router.push(`/admin/foods?edit=${encodeURIComponent(foodId)}`);
  };

  const selectOrder = (order: PaletteOrderItem) => {
    if (order.branchId !== selectedBranch?.id) {
      setSelectedBranch(order.branchId);
    }
    onClose();
    router.push(`/admin/orders?order=${encodeURIComponent(order.id)}`);
  };

  const groups: PaletteGroup[] = [];

  if (navResults.length > 0) {
    groups.push({
      key: "pages",
      label: t("Pages", "ገጾች", "Fuulota"),
      items: navResults.map((item) => ({
        key: `nav:${item.id}`,
        label: t(...item.label),
        sublabel: item.href,
        icon: <item.icon className="h-4 w-4" aria-hidden="true" />,
        action: () => closeAndNavigate(item.href),
      })),
    });
  }

  if (branchResults.length > 0) {
    groups.push({
      key: "branches",
      label: t("Branches", "ቅርንጫፎች", "Dameewwan"),
      items: branchResults.map((branch) => ({
        key: `branch:${branch.id || "all"}`,
        label: t(...branch.name),
        sublabel: branch.isAll
          ? t("Consolidated view", "የተዋሃደ እይታ", "Ilaalcha walitti qabame")
          : t("Switch branch", "ቅርንጫፍ ቀይር", "Damee jijjiiri"),
        icon: branch.isAll ? (
          <Layers className="h-4 w-4" aria-hidden="true" />
        ) : (
          <Building2 className="h-4 w-4" aria-hidden="true" />
        ),
        action: () => selectBranch(branch.id),
      })),
    });
  }

  if (trimmedQuery && (foodResults.length > 0 || foodsQuery.isLoading)) {
    groups.push({
      key: "foods",
      label: t("Foods", "ምግቦች", "Nyaatota"),
      items: foodResults.map((food) => {
        const category = food.categoryId
          ? categoriesById.get(food.categoryId)
          : undefined;
        const branch = branchById.get(food.branchId);
        const parts = [
          category ? t(category.name, category.nameAm, category.nameOm) : null,
          branch ? t(branch.name, branch.nameAm, branch.nameOm) : null,
        ].filter(Boolean);
        return {
          key: `food:${food.id}`,
          label: t(food.name, food.nameAm, food.nameOm),
          sublabel:
            parts.join(" · ") ||
            t("Edit item", "እቃ አርትዕ", "Meeshaa gulaali"),
          icon: <UtensilsCrossed className="h-4 w-4" aria-hidden="true" />,
          action: () => selectFood(food.id),
        };
      }),
    });
  }

  if (orderResults.length > 0) {
    groups.push({
      key: "orders",
      label: t("Orders", "ትዕዛዞች", "Ajajawwan"),
      items: orderResults.map((order) => {
        const fullOrder = (ordersQuery.data?.orders ?? []).find(
          (item) => item.id === order.id,
        );
        return {
          key: `order:${order.id}`,
          label: `#${order.orderNumber}`,
          sublabel: [
            order.customerName,
            order.customerPhone,
            fullOrder ? formatCurrency(fullOrder.total) : null,
          ]
            .filter(Boolean)
            .join(" · "),
          icon: <ClipboardList className="h-4 w-4" aria-hidden="true" />,
          action: () => selectOrder(order),
        };
      }),
    });
  }

  const flatResults = groups.flatMap((group) => group.items);
  const activeSafe = clampPaletteIndex(activeIndex, flatResults.length);
  const showOrderSearching =
    trimmedQuery.length >= 2 && !orderTerm && ordersQuery.isFetching;
  const showOrderPending =
    orderTerm.length >= 2 && ordersQuery.isLoading;
  const ordersBusy = showOrderSearching || showOrderPending;
  const showNoOrders =
    orderTerm.length >= 2 &&
    !ordersBusy &&
    !ordersQuery.isError &&
    orderResults.length === 0;
  const showNoFoods =
    trimmedQuery.length > 0 &&
    !foodsQuery.isLoading &&
    foodResults.length === 0;
  const nothingAtAll = flatResults.length === 0;

  useEffect(() => {
    if (activeSafe < 0 || !listRef.current) return;
    const active = listRef.current.querySelector<HTMLElement>(
      `[data-palette-index="${activeSafe}"]`,
    );
    active?.scrollIntoView({ block: "nearest" });
  }, [activeSafe, flatResults.length]);

  const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      onClose();
      return;
    }
    if (event.key === "Tab") {
      event.preventDefault();
      inputRef.current?.focus();
      return;
    }
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveIndex(
        nextPaletteIndex(activeSafe, 1, flatResults.length),
      );
      return;
    }
    if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex(
        nextPaletteIndex(activeSafe, -1, flatResults.length),
      );
      return;
    }
    if (event.key === "Enter") {
      if (flatResults.length === 0) return;
      event.preventDefault();
      flatResults[activeSafe]?.action();
    }
  };

  let runningIndex = 0;

  return (
    <div
      className="fixed inset-0 z-[80] flex items-start justify-center p-4 pt-[10vh]"
      onKeyDown={handleKeyDown}
    >
      <div
        className="absolute inset-0 bg-black/45 backdrop-blur-xs"
        onClick={onClose}
        aria-hidden="true"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t("Command palette", "የትዕዛዝ ፓሌት", "Paaleettii ajajaa")}
        className="relative z-10 flex w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-outline-variant/70 bg-surface-container-lowest shadow-2xl"
      >
        <div className="flex items-center gap-2.5 border-b border-outline-variant/50 px-4">
          <Search
            className="h-4 w-4 shrink-0 text-on-surface-faint"
            aria-hidden="true"
          />
          <input
            ref={inputRef}
            type="text"
            role="combobox"
            aria-expanded="true"
            aria-controls="admin-palette-results"
            aria-autocomplete="list"
            aria-activedescendant={
              activeSafe >= 0 ? `admin-palette-${activeSafe}` : undefined
            }
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setActiveIndex(0);
            }}
            placeholder={t(
              "Search pages, menu items, orders…",
              "ገጾችን፣ ምግቦችን፣ ትዕዛዞችን ይፈልጉ…",
              "Fuulota, nyaatota, ajajawwan barbaadi…",
            )}
            className="h-12 flex-1 bg-transparent text-sm text-on-surface placeholder:text-on-surface-faint focus:outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => {
                setQuery("");
                setActiveIndex(0);
                inputRef.current?.focus();
              }}
              aria-label={t("Clear search", "ፍለጋን አጽዳ", "Barbaansa haqi")}
              className="rounded-full p-1 text-on-surface-faint transition-colors hover:bg-surface-container hover:text-on-surface"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label={t("Close", "ዝጋ", "Cufi")}
            className="rounded-lg border border-outline-variant/60 px-1.5 py-0.5 text-[10px] font-bold text-on-surface-faint hover:bg-surface-container hover:text-on-surface"
          >
            Esc
          </button>
        </div>

        <div
          ref={listRef}
          id="admin-palette-results"
          role="listbox"
          aria-label={t("Results", "ውጤቶች", "Bu'aa")}
          className="max-h-[min(60vh,420px)] overflow-y-auto p-2"
        >
          {nothingAtAll && !foodsQuery.isLoading && !ordersBusy ? (
            <div className="px-3 py-8 text-center">
              <p className="text-sm font-semibold text-on-surface">
                {t("No results found", "ምንም ውጤት አልተገኘም", "Bu'aan hin argamne")}
              </p>
              <p className="mt-1 text-xs text-on-surface-muted">
                {t(
                  "Try a page name, dish, order number or phone.",
                  "የገጽ ስም፣ ምግብ፣ የትዕዛዝ ቁጥር ወይም ስልክ ይሞክሩ።",
                  "Maqaa fuulaa, nyaata, lakkoofsa ajajaa yookiin bilbila yaali.",
                )}
              </p>
            </div>
          ) : (
            <>
              {groups.map((group) => (
                <div key={group.key} className="mb-1.5 last:mb-0">
                  <div className="px-2.5 pb-1 pt-2">
                    <p className="text-[10px] font-black uppercase tracking-widest text-on-surface-faint">
                      {group.label}
                    </p>
                  </div>
                  {group.items.map((item) => {
                    const index = runningIndex;
                    runningIndex += 1;
                    const active = index === activeSafe;
                    return (
                      <button
                        key={item.key}
                        id={`admin-palette-${index}`}
                        data-palette-index={index}
                        type="button"
                        role="option"
                        aria-selected={active}
                        tabIndex={-1}
                        onMouseEnter={() => setActiveIndex(index)}
                        onClick={item.action}
                        className={`flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left transition-colors ${
                          active
                            ? "bg-primary-container text-on-primary-container"
                            : "text-on-surface hover:bg-surface-container"
                        }`}
                      >
                        <span
                          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                            active
                              ? "bg-surface-container-lowest text-primary"
                              : "bg-surface-container text-on-surface-muted"
                          }`}
                        >
                          {item.icon}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-semibold">
                            {item.label}
                          </span>
                          {item.sublabel && (
                            <span
                              className={`block truncate text-[11px] ${
                                active
                                  ? "text-on-primary-container/75"
                                  : "text-on-surface-muted"
                              }`}
                            >
                              {item.sublabel}
                            </span>
                          )}
                        </span>
                        {active && (
                          <CornerDownLeft
                            className="h-3.5 w-3.5 shrink-0 opacity-70"
                            aria-hidden="true"
                          />
                        )}
                      </button>
                    );
                  })}
                </div>
              ))}

              {trimmedQuery && foodsQuery.isLoading && (
                <div className="flex items-center gap-2 px-3 py-2 text-xs text-on-surface-muted">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  {t("Loading menu…", "ምናሌ በመጫን ላይ…", "Menyuu fe'aa jira…")}
                </div>
              )}
              {ordersBusy && (
                <div className="flex items-center gap-2 px-3 py-2 text-xs text-on-surface-muted">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  {t("Searching orders…", "ትዕዛዞችን በመፈለግ ላይ…", "Ajajawwan barbaadaa jira…")}
                </div>
              )}
              {showNoOrders && (
                <p className="px-3 py-2 text-xs text-on-surface-muted">
                  {t("No matching orders", "ተመሳሳይ ትዕዛዞች አልተገኙም", "Ajajni walfakkaatu hin argamne")}
                </p>
              )}
              {ordersQuery.isError && orderTerm.length >= 2 && (
                <p className="px-3 py-2 text-xs text-danger">
                  {t("Could not search orders", "ትዕዛዞችን መፈለግ አልተቻለም", "Ajajawwan barbaaduu hin dandeenye")}
                </p>
              )}
              {showNoFoods && !ordersBusy && !ordersQuery.isError && (
                <p className="px-3 py-2 text-xs text-on-surface-muted">
                  {t("No matching menu items", "ተመሳሳይ ምግቦች አልተገኙም", "Nyaanni walfakkaatu hin argamne")}
                </p>
              )}
            </>
          )}
        </div>

        <div className="flex items-center justify-between gap-2 border-t border-outline-variant/50 bg-surface-container-low/60 px-4 py-2 text-[10px] font-medium text-on-surface-muted">
          <span className="inline-flex items-center gap-1.5">
            <kbd className="rounded border border-outline-variant/70 bg-surface-container-lowest px-1.5 py-0.5 font-sans text-[10px]">
              ↑
            </kbd>
            <kbd className="rounded border border-outline-variant/70 bg-surface-container-lowest px-1.5 py-0.5 font-sans text-[10px]">
              ↓
            </kbd>
            {t("to navigate", "ለመንቀሳቀስ", "naanna'uuf")}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <kbd className="rounded border border-outline-variant/70 bg-surface-container-lowest px-1.5 py-0.5 font-sans text-[10px]">
              Enter
            </kbd>
            {t("to open", "ለመክፈት", "banuuf")}
          </span>
        </div>
      </div>
    </div>
  );
}

/** Global Ctrl/Cmd+K command palette; the dialog resets each time it opens. */
export default function CommandPalette({
  open,
  onOpenChange,
}: CommandPaletteProps) {
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (
        (event.metaKey || event.ctrlKey) &&
        !event.altKey &&
        event.key.toLowerCase() === "k"
      ) {
        event.preventDefault();
        onOpenChange(!open);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [open, onOpenChange]);

  if (!open) return null;
  return <PaletteDialog onClose={() => onOpenChange(false)} />;
}
