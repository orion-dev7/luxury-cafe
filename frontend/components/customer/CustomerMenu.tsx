"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import Image from "next/image";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  Clock,
  Globe,
  Heart,
  MapPin,
  Phone,
  Search,
  ShoppingBag,
  Store,
  WifiOff,
  X,
} from "lucide-react";
import { AnimatePresence, motion } from "framer-motion";

import type {
  Category,
  Food,
  PublicBranch,
  RestaurantSettings,
} from "@/types";
import { useLanguage } from "@/contexts/LanguageContext";
import { useCart } from "@/contexts/CartContext";
import { useOnline } from "@/hooks/useOnline";
import { useFavorites } from "@/hooks/useFavorites";
import {
  saveMenuToCache,
  loadMenuFromCache,
  type MenuCache,
} from "@/lib/menuCache";
import { optimizedImageUrl, shouldOptimizeImage } from "@/lib/cloudinary";
import {
  formatOpenTime,
  getNextOpening,
  isFoodSoldOut,
  parseTimeToMinutes,
} from "@/lib/menu";
import { matchesFoodQuery, normalizeSearch } from "@/lib/search";
import { DAY_NAME_LABELS } from "@/lib/labels";
import { OfflineIndicator } from "@/components/shared/OfflineIndicator";
import InstallPrompt from "@/components/shared/InstallPrompt";

import CustomerHeader from "@/components/customer/Header";
import BranchChooserModal from "@/components/customer/BranchChooserModal";
import { SocialLinks } from "@/components/customer/SocialLinks";
import { getRecentOrder, type RecentOrder } from "@/lib/recentOrder";
import FoodCard from "@/components/customer/FoodCard";
import FeaturedDish from "@/components/customer/FeaturedDish";
import CategoryPills from "@/components/customer/CategoryPills";
import CartBar from "@/components/customer/CartBar";
import { CartToast } from "@/components/customer/CartToast";
const CartSheet = dynamic(() => import("@/components/customer/CartSheet"), {
  ssr: false,
});
const FoodItemSheet = dynamic(
  () => import("@/components/customer/FoodItemSheet"),
  { ssr: false },
);

interface CustomerMenuProps {
  settings: RestaurantSettings;
  categories: Category[];
  foods: Food[];
  branchId?: string;
  updatedAt?: string;
  /** All active branches for the header branch switcher. */
  branches?: PublicBranch[];
  /**
   * True for online visitors who landed on `/` without a branch slug: show the
   * default branch menu first, then prompt them to pick a branch.
   */
  promptForBranch?: boolean;
}

const BRANCH_PROMPT_DELAY_MS = 3000;

interface FlightItem {
  id: number;
  from: { x: number; y: number };
  to: { x: number; y: number };
  image?: string;
}

export default function CustomerMenu({
  settings,
  categories,
  foods,
  branchId,
  updatedAt,
  branches = [],
  promptForBranch = false,
}: CustomerMenuProps) {
  const { t, language } = useLanguage();
  const router = useRouter();
  const {
    addToCart,
    cart,
    hydrated,
    branchId: cartBranchId,
    setBranchId,
    clearCart,
  } = useCart();
  const online = useOnline();

  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [searchQuery, setSearchQuery] = useState(() => {
    if (typeof window === "undefined") return "";
    return new URLSearchParams(window.location.search).get("q") ?? "";
  });
  const [cartOpen, setCartOpen] = useState(false);
  const [activeFoodId, setActiveFoodId] = useState<string | null>(() => {
    if (typeof window === "undefined") return null;
    return new URLSearchParams(window.location.search).get("item");
  });
  const [crossBranchNotice, setCrossBranchNotice] = useState<string | null>(null);
  const [recentOrder, setRecentOrder] = useState<RecentOrder | null>(null);
  const [branchPromptOpen, setBranchPromptOpen] = useState(false);
  const [headerHeight, setHeaderHeight] = useState(56);
  const [stickyOffset, setStickyOffset] = useState(148);
  const categoryRailRef = useRef<HTMLDivElement | null>(null);

  const sheetPushedRef = useRef(false);

  useEffect(() => {
    // localStorage is client-only; hydrate the stored order after mount.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setRecentOrder(getRecentOrder());
  }, []);

  // Online visitors landing on `/` see the default menu first, then a centered
  // branch chooser after a short delay. QR visitors (`/b/<slug>`) never see it.
  useEffect(() => {
    if (!promptForBranch || branches.length <= 1 || !branchId) return;
    const timer = window.setTimeout(() => {
      setBranchPromptOpen(true);
    }, BRANCH_PROMPT_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [promptForBranch, branches.length, branchId]);

  const handlePromptBranchSelect = (branch: PublicBranch) => {
    setBranchPromptOpen(false);
    if (branch.id === branchId) return;
    router.push(`/b/${branch.slug}`);
  };

  // Measure the sticky header + category rail so scroll-spy and anchor
  // offsets stay accurate when fonts load, text wraps or breakpoints change.
  useEffect(() => {
    const measure = () => {
      const header = document.querySelector<HTMLElement>(
        "[data-customer-header]",
      );
      const rail = categoryRailRef.current;
      if (!header || !rail) return;
      const nextHeader = Math.round(header.getBoundingClientRect().height);
      const railHeight = Math.round(rail.getBoundingClientRect().height);
      if (nextHeader > 0) setHeaderHeight(nextHeader);
      if (nextHeader + railHeight > 0) setStickyOffset(nextHeader + railHeight);
    };
    measure();
    const header = document.querySelector<HTMLElement>(
      "[data-customer-header]",
    );
    const rail = categoryRailRef.current;
    const observer =
      typeof ResizeObserver !== "undefined" ? new ResizeObserver(measure) : null;
    if (header) observer?.observe(header);
    if (rail) observer?.observe(rail);
    window.addEventListener("resize", measure);
    window.addEventListener("orientationchange", measure);
    if (typeof document !== "undefined" && document.fonts?.ready) {
      void document.fonts.ready.then(measure).catch(() => {});
    }
    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", measure);
      window.removeEventListener("orientationchange", measure);
    };
  }, []);

  const [cachedMenu] = useState<MenuCache | null>(() => {
    if (typeof window === "undefined" || !branchId) return null;
    const cache = loadMenuFromCache(branchId, updatedAt);
    return cache.foods.length > 0 ? cache : null;
  });

  const usingCachedMenu =
    !online && foods.length === 0 && !!cachedMenu && cachedMenu.foods.length > 0;

  // Effective data: live server payload when available, otherwise the cached menu.
  const effectiveSettings =
    foods.length > 0 ? settings : cachedMenu?.settings ?? settings;
  const effectiveCategories =
    categories.length > 0 ? categories : cachedMenu?.categories ?? categories;
  const effectiveFoods = foods.length > 0 ? foods : cachedMenu?.foods ?? foods;

  const effectiveBranchId =
    branchId || effectiveSettings.id || cartBranchId || "";

  // Keep cart context aligned with the branch being viewed.
  useEffect(() => {
    if (!branchId || !hydrated) return;
    if (branchId !== cartBranchId) {
      if (cart.length > 0 && cartBranchId) {
        const previous = branches.find((branch) => branch.id === cartBranchId);
        // The cart belongs to another branch; replacing the external cart state
        // is the intended effect here (deep link / branch switch).
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setCrossBranchNotice(
          previous
            ? t(previous.name, previous.nameAm, previous.nameOm)
            : t(
                "another branch",
                "ሌላ ቅርንጫፍ",
                "damee biraa",
              ),
        );
        clearCart();
      }
      setBranchId(branchId);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [branchId, cartBranchId, hydrated]);

  // Persist the last good menu payload for offline fallback.
  useEffect(() => {
    if (foods.length > 0 && branchId) {
      saveMenuToCache({ branchId, updatedAt, settings, categories, foods });
    }
  }, [branchId, updatedAt, settings, categories, foods]);

  const effectiveFoodsRef = useRef(effectiveFoods);
  useEffect(() => {
    effectiveFoodsRef.current = effectiveFoods;
  }, [effectiveFoods]);

  // Browser back/forward resyncs the search and open item sheet from the URL.
  useEffect(() => {
    if (typeof window === "undefined") return;
    const onPopState = () => {
      const params = new URLSearchParams(window.location.search);
      setSearchQuery(params.get("q") ?? "");
      const item = params.get("item");
      setActiveFoodId(
        item && effectiveFoodsRef.current.some((food) => food.id === item)
          ? item
          : null,
      );
      sheetPushedRef.current = false;
      setCartOpen(false);
    };
    window.addEventListener("popstate", onPopState);
    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  const updateUrl = useCallback(
    (
      updates: { q?: string | null; item?: string | null },
      mode: "replace" | "push" = "replace",
    ) => {
      if (typeof window === "undefined") return;
      const url = new URL(window.location.href);
      if (updates.q !== undefined) {
        if (updates.q) url.searchParams.set("q", updates.q);
        else url.searchParams.delete("q");
      }
      if (updates.item !== undefined) {
        if (updates.item) url.searchParams.set("item", updates.item);
        else url.searchParams.delete("item");
      }
      const next = `${url.pathname}${url.search}${url.hash}`;
      if (mode === "push") {
        window.history.pushState(
          { ...window.history.state, itemSheet: true },
          "",
          next,
        );
      } else {
        window.history.replaceState(window.history.state, "", next);
      }
    },
    [],
  );

  const openItem = useCallback(
    (food: Food, options: { replace?: boolean } = {}) => {
      setActiveFoodId(food.id);
      if (options.replace) {
        updateUrl({ item: food.id }, "replace");
      } else {
        updateUrl({ item: food.id }, "push");
        sheetPushedRef.current = true;
      }
    },
    [updateUrl],
  );

  const closeItem = useCallback(() => {
    if (typeof window !== "undefined" && sheetPushedRef.current) {
      sheetPushedRef.current = false;
      window.history.back();
      return;
    }
    setActiveFoodId(null);
    updateUrl({ item: null }, "replace");
  }, [updateUrl]);

  const switchItem = useCallback(
    (food: Food) => {
      openItem(food, { replace: true });
    },
    [openItem],
  );

  const handleSearchChange = (value: string) => {
    setSearchQuery(value);
    updateUrl({ q: value.trim() ? value : null }, "replace");
    if (value.trim()) {
      setFavoritesOnly(false);
      setSelectedCategory(null);
    }
  };

  const clearSearch = () => {
    setSearchQuery("");
    updateUrl({ q: null }, "replace");
  };

  const normalizedQuery = normalizeSearch(searchQuery);
  const isSearching = normalizedQuery.length > 0;

  const categoriesById = useMemo(
    () => new Map(effectiveCategories.map((category) => [category.id, category])),
    [effectiveCategories],
  );

  const { favorites, count: favoritesCount, isFavorite, toggleFavorite } =
    useFavorites(effectiveBranchId);

  const favoriteSet = useMemo(() => new Set(favorites), [favorites]);
  const favoriteFoods = useMemo(
    () => effectiveFoods.filter((food) => favoriteSet.has(food.id)),
    [effectiveFoods, favoriteSet],
  );

  const menuCategories = useMemo(() => {
    return [...effectiveCategories]
      .filter((category) => category.isActive !== false)
      .sort((a, b) => (a.displayOrder ?? 0) - (b.displayOrder ?? 0))
      .map((category, orderIndex) => ({ category, orderIndex }))
      .filter(({ category }) =>
        effectiveFoods.some((food) => food.categoryId === category.id),
      )
      .sort(
        (a, b) =>
          (a.category.displayOrder ?? a.orderIndex) -
          (b.category.displayOrder ?? b.orderIndex),
      )
      .map(({ category }) => category);
  }, [effectiveCategories, effectiveFoods]);

  const foodsByCategory = useMemo(() => {
    const knownIds = new Set(menuCategories.map((category) => category.id));
    const groups = new Map<string, Food[]>();
    const ordered = [...effectiveFoods]
      .map((food, index) => ({ food, index }))
      .sort(
        (a, b) =>
          (a.food.sortOrder ?? a.index) - (b.food.sortOrder ?? b.index),
      );
    for (const { food } of ordered) {
      const key = knownIds.has(food.categoryId)
        ? food.categoryId
        : "__more__";
      const list = groups.get(key) ?? [];
      list.push(food);
      groups.set(key, list);
    }
    return groups;
  }, [effectiveFoods, menuCategories]);

  const featuredFoods = useMemo(() => {
    const candidates = effectiveFoods.filter(
      (food) =>
        !isFoodSoldOut(food) && (food.isChefRecommended || food.isPopular),
    );
    candidates.sort(
      (a, b) =>
        Number(Boolean(b.isChefRecommended)) -
          Number(Boolean(a.isChefRecommended)) ||
        Number(Boolean(b.isPopular)) - Number(Boolean(a.isPopular)),
    );
    if (candidates.length >= 2) return candidates.slice(0, 3);
    const fallback = effectiveFoods.filter((food) => !isFoodSoldOut(food));
    const combined = [...candidates];
    for (const food of fallback) {
      if (combined.length >= 3) break;
      if (!combined.some((item) => item.id === food.id)) combined.push(food);
    }
    return combined.slice(0, 3);
  }, [effectiveFoods]);

  const searchResults = useMemo(() => {
    if (!isSearching) return [];
    return effectiveFoods.filter((food) => {
      if (!matchesFoodQuery(food, searchQuery, categoriesById)) return false;
      if (favoritesOnly && !favoriteSet.has(food.id)) return false;
      if (selectedCategory && food.categoryId !== selectedCategory) return false;
      return true;
    });
  }, [
    isSearching,
    effectiveFoods,
    searchQuery,
    categoriesById,
    favoritesOnly,
    favoriteSet,
    selectedCategory,
  ]);

  const isClosed =
    effectiveSettings.isOpen === false ||
    effectiveSettings.isAcceptingOrders === false;
  const isFullyClosed = effectiveSettings.isOpen === false;

  const nextOpeningLabel = useMemo(() => {
    const next = getNextOpening(effectiveSettings.openingHours);
    if (!next) return null;
    const locale =
      language === "am" ? "am-ET" : language === "om" ? "om-ET" : "en-US";
    const time = formatOpenTime(next.openTime, locale);
    if (next.dayOffset === 0) {
      return t(
        `Opens today at ${time}`,
        `ዛሬ በ${time} ይከፈታል`,
        `Har'a sa'aatii ${time} bana`,
      );
    }
    if (next.dayOffset === 1) {
      return t(
        `Opens tomorrow at ${time}`,
        `ነገ በ${time} ይከፈታል`,
        `Boru sa'aatii ${time} bana`,
      );
    }
    const dayLabel = t(...DAY_NAME_LABELS[next.dayOfWeek]);
    return t(
      `Opens ${dayLabel} at ${time}`,
      `በ${dayLabel} ${time} ይከፈታል`,
      `${dayLabel} sa'aatii ${time} bana`,
    );
  }, [effectiveSettings.openingHours, language, t]);

  const scrollToCategory = (id: string | null) => {
    if (typeof window === "undefined") return;
    if (!id) {
      window.scrollTo({ top: 0, behavior: "smooth" });
      return;
    }
    const selector =
      id === "__more__"
        ? '[data-category-section="__more__"]'
        : `#category-${id.replace(/[^a-zA-Z0-9_-]/g, "")}`;
    const target =
      id === "__more__"
        ? document.querySelector<HTMLElement>(selector)
        : document.getElementById(`category-${id}`) ??
          document.querySelector<HTMLElement>(selector);
    target?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const handleSelectCategory = (id: string | null) => {
    if (isSearching) {
      setSelectedCategory(id);
      if (typeof window !== "undefined") {
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
      return;
    }
    if (favoritesOnly) {
      setFavoritesOnly(false);
      setSelectedCategory(id);
      if (typeof window !== "undefined") {
        window.setTimeout(() => scrollToCategory(id), 60);
      }
      return;
    }
    setSelectedCategory(id);
    scrollToCategory(id);
  };

  const handleScrollSpy = useCallback(
    (id: string | null) => {
      if (isSearching || favoritesOnly) return;
      setSelectedCategory(id === "__more__" ? null : id);
    },
    [isSearching, favoritesOnly],
  );

  const handleToggleFavorites = () => {
    const next = !favoritesOnly;
    setFavoritesOnly(next);
    setSelectedCategory(null);
    if (next && typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  const activeFood = activeFoodId
    ? effectiveFoods.find((food) => food.id === activeFoodId) ?? null
    : null;

  const upsellFoods = useMemo(() => {
    const inCart = new Set(cart.map((item) => item.food.id));
    const picks = effectiveFoods.filter(
      (food) =>
        !isFoodSoldOut(food) &&
        !inCart.has(food.id) &&
        (food.isPopular || food.isChefRecommended),
    );
    if (picks.length > 0) return picks;
    return effectiveFoods.filter(
      (food) => !isFoodSoldOut(food) && !inCart.has(food.id),
    );
  }, [effectiveFoods, cart]);

  // Fly-to-cart animation
  const [flight, setFlight] = useState<FlightItem | null>(null);
  const flightCounter = useRef(0);
  const flightTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (flightTimer.current) clearTimeout(flightTimer.current);
    },
    [],
  );

  const handleAddCapture = (event: React.MouseEvent<HTMLDivElement>) => {
    const target = event.target as HTMLElement;
    const btn = target.closest("[data-add-cart]") as HTMLElement | null;
    if (!btn || btn.getAttribute("data-has-options") === "true") return;

    const card = target.closest("[data-food-id]");
    const image = card?.querySelector("img") as HTMLImageElement | null;
    const rect = btn.getBoundingClientRect();
    const from = {
      x: rect.left + rect.width / 2,
      y: rect.top,
    };

    if (flightTimer.current) clearTimeout(flightTimer.current);
    flightTimer.current = setTimeout(() => {
      const bar = document.querySelector("[data-cart-bar]");
      let to = { x: window.innerWidth - 40, y: window.innerHeight - 40 };
      if (bar) {
        const barRect = bar.getBoundingClientRect();
        to = { x: barRect.right - 28, y: barRect.top + 18 };
      }
      flightCounter.current += 1;
      setFlight({
        id: flightCounter.current,
        from,
        to,
        image:
          image?.getAttribute("data-src") ||
          image?.getAttribute("src") ||
          undefined,
      });
    }, 40);
  };

  const dynamicThemeStyle: CSSProperties = {
    ...(effectiveSettings?.settings?.primaryColor
      ? { "--color-primary": effectiveSettings.settings.primaryColor }
      : {}),
    ...(effectiveSettings?.settings?.secondaryColor
      ? { "--color-secondary": effectiveSettings.settings.secondaryColor }
      : {}),
  } as CSSProperties;

  const rootStyle = {
    ...dynamicThemeStyle,
    "--menu-sticky-offset": `${stickyOffset}px`,
  } as CSSProperties;

  const phone = effectiveSettings?.phone;
  const address = effectiveSettings?.address;
  const operatingHours = effectiveSettings?.operatingHours;
  const hasOpeningHours =
    Array.isArray(effectiveSettings.openingHours) &&
    effectiveSettings.openingHours.some(
      (entry) => !entry.isClosed && parseTimeToMinutes(entry.openTime) !== null,
    );
  const hoursText =
    operatingHours ||
    (hasOpeningHours
      ? effectiveSettings
          .openingHours!.filter((entry) => !entry.isClosed && entry.openTime)
          .map(
            (entry) =>
              `${t(...DAY_NAME_LABELS[entry.dayOfWeek])} ${entry.openTime}${
                entry.closeTime ? `–${entry.closeTime}` : ""
              }`,
          )
          .join(" · ")
      : "");
  const websiteUrl = effectiveSettings?.websiteUrl;

  const renderFoodCard = (food: Food, priority = false) => (
    <div key={food.id} data-food-id={food.id}>
      <FoodCard
        food={food}
        priority={priority}
        favorite={isFavorite(food.id)}
        onToggleFavorite={(item) => toggleFavorite(item.id)}
        onAddToCart={(item) => addToCart(item, { quantity: 1 })}
        onOpenItem={(item) => openItem(item)}
        highlightQuery={isSearching ? searchQuery : ""}
        closed={isClosed}
      />
    </div>
  );

  const renderGrid = (list: Food[], priorityCount = 0) => (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {list.map((food, index) => renderFoodCard(food, index < priorityCount))}
    </div>
  );

  const resultSuggestions = featuredFoods.length > 0 ? featuredFoods : effectiveFoods.filter((food) => !isFoodSoldOut(food)).slice(0, 3);

  return (
    <div
      style={rootStyle}
      className="relative min-h-screen bg-surface pb-28 font-sans shadow-2xl"
    >
      <a href="#main-content" className="skip-link">
        {t("Skip to content", "ወደ ይዘት ዝለል", "Gara Qabiyyee Darbi")}
      </a>
      <OfflineIndicator />
      <CustomerHeader
        settings={effectiveSettings}
        branchId={branchId}
        branches={branches}
      />

      {/* Cached-menu notice when serving saved data offline */}
      {usingCachedMenu && (
        <div className="border-b border-outline-variant/50 bg-surface-container-low px-4 py-2 text-center">
          <p className="flex items-center justify-center gap-2 text-xs font-medium text-on-surface-muted">
            <WifiOff className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>
              {t(
                "You're offline — showing the saved menu.",
                "ከመስመር ውጭ ነዎት — የተቀመጠውን ምናሌ እያሳየን ነው።",
                "Interneetii hin jirtu — menyuu kuufame agarsiisaa jirra.",
              )}
            </span>
          </p>
        </div>
      )}

      {/* Cross-branch cart notice */}
      {crossBranchNotice && (
        <div className="border-b border-info/25 bg-info-container/60 px-4 py-2.5">
          <div className="mx-auto flex max-w-7xl items-center justify-between gap-3">
            <p className="flex items-start gap-2 text-xs leading-relaxed text-on-info-container">
              <AlertTriangle
                className="mt-0.5 h-3.5 w-3.5 shrink-0"
                aria-hidden="true"
              />
              <span>
                {t(
                  `Your cart from ${crossBranchNotice} was cleared because you switched branches.`,
                  `ቅርንጫፍ ስለቀየሩ ከ${crossBranchNotice} የነበረው ቅርጫትዎ ተጸድቷል።`,
                  `Damee jijjiirtuuf gaariin kee ${crossBranchNotice} irraa turu haqameera.`,
                )}
              </span>
            </p>
            <button
              type="button"
              onClick={() => setCrossBranchNotice(null)}
              aria-label={t("Dismiss", "ዝጋ", "Cufi")}
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-on-info-container/80 hover:bg-surface-container-lowest/60"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      {/* Closed / not accepting orders banner */}
      {isClosed && (
        <div className="border-b border-warning/25 bg-warning-container/50 px-4 py-3">
          <div className="mx-auto flex max-w-7xl flex-col gap-1 text-center sm:flex-row sm:items-center sm:justify-center sm:gap-4 sm:text-left">
            <p className="flex items-center justify-center gap-2 text-xs font-semibold text-on-warning-container sm:text-sm">
              <Store className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                {isFullyClosed
                  ? t(
                      "We are currently closed for orders.",
                      "ለጊዜው ትእዛዝ አንቀበልም።",
                      "Yeroo ammaa ajajaaf cufanee jirra.",
                    )
                  : t(
                      "We are not accepting new orders right now.",
                      "በአሁኑ ጊዜ አዲስ ትዕዛዞችን አንቀበልም።",
                      "Yeroo ammaa ajaja haaraa hin fudhannu.",
                    )}
              </span>
            </p>
            <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-[11px] text-on-warning-container/90">
              {hoursText && (
                <span className="inline-flex items-center gap-1">
                  <Clock className="h-3 w-3" aria-hidden="true" />
                  {hoursText}
                </span>
              )}
              {nextOpeningLabel && (
                <span className="font-semibold">{nextOpeningLabel}</span>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Search */}
      <div className="mx-auto max-w-7xl px-4 pb-3 pt-4 md:px-8">
        <div className="relative max-w-xl">
          <Search
            className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-on-surface-faint"
            aria-hidden="true"
          />
          <input
            type="search"
            inputMode="search"
            enterKeyHint="search"
            value={searchQuery}
            onChange={(event) => handleSearchChange(event.target.value)}
            placeholder={t(
              "Search dishes, drinks or categories…",
              "ምግቦችን፣ መጠጦችን ወይም ምድቦችን ይፈልጉ…",
              "Nyaatota, dhugaatiwwan ykn ramaddiiwwan barbaadi…",
            )}
            aria-label={t(
              "Search the menu",
              "ምናሌውን ይፈልጉ",
              "Menyuu barbaadi",
            )}
            className="h-11 w-full rounded-xl border border-outline-variant/70 bg-surface-container-lowest pl-10 pr-10 text-sm text-on-surface shadow-xs placeholder:text-on-surface-faint focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/25 [&::-webkit-search-cancel-button]:hidden"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={clearSearch}
              aria-label={t("Clear search", "ፍለጋን አጽዳ", "Barbaacha haqi")}
              className="absolute right-0.5 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full text-on-surface-muted transition-colors hover:bg-surface-container hover:text-on-surface"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {/* Sticky category rail */}
      <div
        ref={categoryRailRef}
        style={{ top: headerHeight }}
        className="sticky z-20 border-y border-outline-variant/50 bg-surface/92 backdrop-blur-xl"
      >
        <div className="mx-auto max-w-7xl">
          <CategoryPills
            categories={menuCategories}
            activeId={selectedCategory}
            mode={isSearching ? "filter" : "scroll"}
            onSelect={handleSelectCategory}
            onActiveChange={handleScrollSpy}
            favoritesCount={favoritesCount}
            favoritesActive={favoritesOnly}
            onSelectFavorites={handleToggleFavorites}
            stickyOffset={stickyOffset}
          />
        </div>
      </div>

      {/* Main content */}
      <div
        id="main-content"
        tabIndex={-1}
        onClickCapture={handleAddCapture}
        className="mx-auto max-w-7xl outline-none"
      >
        {isSearching ? (
          <section className="page-enter px-4 py-5 md:px-8">
            <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
              <div className="min-w-0">
                <p className="mb-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-accent">
                  {t("Search", "ፍለጋ", "Barbaacha")}
                </p>
                <h1 className="font-display text-xl font-semibold leading-tight text-on-surface sm:text-2xl">
                  {t(
                    `Results for “${searchQuery.trim()}”`,
                    `የ“${searchQuery.trim()}” ውጤቶች`,
                    `Bu'aa “${searchQuery.trim()}”`,
                  )}
                </h1>
                <p className="mt-1 text-xs text-on-surface-muted">
                  {t(
                    `${searchResults.length} dish${searchResults.length === 1 ? "" : "es"} found`,
                    `${searchResults.length} ምግብ${searchResults.length === 1 ? "" : "ዎች"} ተገኝተዋል`,
                    `Nyaatota ${searchResults.length} argamaniiru`,
                  )}
                </p>
              </div>
              <button
                type="button"
                onClick={clearSearch}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-outline-variant/70 bg-surface-container-lowest px-3 text-xs font-semibold text-on-surface-muted transition-colors hover:text-on-surface"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
                {t("Clear search", "ፍለጋን አጽዳ", "Barbaacha haqi")}
              </button>
            </div>

            {searchResults.length > 0 ? (
              renderGrid(searchResults, 4)
            ) : (
              <div className="space-y-6">
                <div className="rounded-2xl border border-dashed border-outline-variant bg-surface-container-lowest px-5 py-10 text-center">
                  <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-surface-container text-on-surface-muted">
                    <Search className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <h2 className="font-display text-lg font-semibold text-on-surface">
                    {t(
                      "No dishes match your search",
                      "ከፍለጋዎ ጋር የሚዛመድ ምግብ አልተገኘም",
                      "Barbaacha kee wajjin kan walsimu nyaata hin argamne",
                    )}
                  </h2>
                  <p className="mx-auto mt-1 max-w-sm text-xs leading-relaxed text-on-surface-muted">
                    {t(
                      `We couldn't find anything for “${searchQuery.trim()}”. Try a different word or browse a category.`,
                      `ለ“${searchQuery.trim()}” ምንም አልተገኘም። ሌላ ቃል ይሞክሩ ወይም ምድብ ይመልከቱ።`,
                      `“${searchQuery.trim()}” irratti homaa hin argamne. Jecha biraa yaali ykn ramaddii ilaali.`,
                    )}
                  </p>
                  <button
                    type="button"
                    onClick={clearSearch}
                    className="mt-4 inline-flex h-11 items-center gap-1.5 rounded-lg bg-primary px-4 text-xs font-semibold text-on-primary"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                    {t("Clear search", "ፍለጋን አጽዳ", "Barbaacha haqi")}
                  </button>
                </div>

                {menuCategories.length > 0 && (
                  <div className="space-y-2">
                    <p className="text-xs font-semibold text-on-surface">
                      {t("Browse a category", "ምድብ ይመልከቱ", "Ramaddii ilaali")}
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {menuCategories.map((category) => (
                        <button
                          key={category.id}
                          type="button"
                          onClick={() => {
                            clearSearch();
                            setSelectedCategory(category.id);
                            window.setTimeout(
                              () => scrollToCategory(category.id),
                              60,
                            );
                          }}
                          className="inline-flex h-11 items-center rounded-full border border-outline-variant/70 bg-surface-container-lowest px-3 text-xs font-semibold text-on-surface-muted transition-colors hover:border-primary/40 hover:text-on-surface"
                        >
                          {t(category.name, category.nameAm, category.nameOm)}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {resultSuggestions.length > 0 && (
                  <div className="space-y-3">
                    <h2 className="font-display text-lg font-semibold text-on-surface">
                      {t(
                        "You might enjoy",
                        "እነዚህን ልትወዱ ይችላሉ",
                        "Kana jaallachuu dandeessa",
                      )}
                    </h2>
                    {renderGrid(resultSuggestions.slice(0, 4))}
                  </div>
                )}
              </div>
            )}
          </section>
        ) : favoritesOnly ? (
          <section className="page-enter px-4 py-5 md:px-8">
            <div className="mb-4">
              <p className="mb-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-accent">
                {t("Saved for later", "ለበኋላ የተቀመጡ", "Boodaaf kuufaman")}
              </p>
              <h1 className="flex items-center gap-2 font-display text-2xl font-semibold text-on-surface">
                <Heart className="h-5 w-5 fill-accent text-accent" aria-hidden="true" />
                {t("Your favorites", "ተወዳጆችዎ", "Jaallatamoota Kee")}
              </h1>
              <p className="mt-1 text-xs text-on-surface-muted">
                {t(
                  `${favoriteFoods.length} saved dish${favoriteFoods.length === 1 ? "" : "es"} at this branch`,
                  `በዚህ ቅርንጫፍ ${favoriteFoods.length} የተቀመጡ ምግቦች`,
                  `Damee kana-irratti nyaatota ${favoriteFoods.length} kuufaman`,
                )}
              </p>
            </div>

            {favoriteFoods.length > 0 ? (
              renderGrid(favoriteFoods, 4)
            ) : (
              <div className="rounded-2xl border border-dashed border-outline-variant bg-surface-container-lowest px-5 py-12 text-center">
                <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-accent-container text-accent">
                  <Heart className="h-5 w-5" aria-hidden="true" />
                </div>
                <h2 className="font-display text-lg font-semibold text-on-surface">
                  {t("No favorites yet", "ገና ተወዳጆች የሉም", "Amma jaallatamoonni hin jiran")}
                </h2>
                <p className="mx-auto mt-1 max-w-sm text-xs leading-relaxed text-on-surface-muted">
                  {t(
                    "Tap the heart on any dish to save it here for your next visit.",
                    "ለሚቀጥለው ጉብኝትዎ እዚህ ለማስቀመጥ በማንኛውም ምግብ ላይ ልቡን ይንኩ።",
                    "Daawwannaa itti aanuuf asitti kuufuuf nyaata kamiyyuu irratti onnee tuqi.",
                  )}
                </p>
                <button
                  type="button"
                  onClick={() => setFavoritesOnly(false)}
                  className="mt-4 inline-flex h-11 items-center gap-1.5 rounded-lg bg-primary px-4 text-xs font-semibold text-on-primary"
                >
                  {t("Explore the menu", "ምናሌውን ያስሱ", "Menyuu ilaali")}
                </button>
              </div>
            )}
          </section>
        ) : (
          <>
            <h1 className="sr-only">
              {t("Menu", "ምናሌ", "Menyuu")} —{" "}
              {t(
                effectiveSettings.name || "Luxury Café",
                effectiveSettings.nameAm,
                effectiveSettings.nameOm,
              )}
            </h1>
            {/* Top sentinel resets scroll-spy to "All" */}
            <div data-category-section="" className="scroll-anchor">
              {featuredFoods.length > 0 && (
                <section className="px-4 pt-5 md:px-8">
                  <div className="mb-3 flex items-end justify-between gap-3">
                    <div>
                      <p className="mb-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-accent">
                        {t("From our kitchen", "ከኩሽናችን", "Kushinaa keenya irraa")}
                      </p>
                      <h2 className="font-display text-2xl font-semibold leading-tight text-on-surface">
                        {t("Chef's picks", "የሼፍ ምርጫዎች", "Filannoo Sheefii")}
                      </h2>
                    </div>
                    <span className="hidden text-xs text-on-surface-muted sm:block">
                      {t(
                        "Guest favorites and seasonal highlights",
                        "የእንግዶች ተወዳጆች እና የወቅት ምርጫዎች",
                        "Jaallatamoota keessummootaa fi filannoo yeroo",
                      )}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
                    {featuredFoods.map((food, index) => (
                      <div
                        key={food.id}
                        data-food-id={food.id}
                        className={index === 2 ? "hidden lg:block" : ""}
                      >
                        <FeaturedDish
                          food={food}
                          priority={index < 2}
                          favorite={isFavorite(food.id)}
                          onToggleFavorite={(item) => toggleFavorite(item.id)}
                          onAddToCart={(item) => addToCart(item, { quantity: 1 })}
                          onOpenItem={(item) => openItem(item)}
                          closed={isClosed}
                        />
                      </div>
                    ))}
                  </div>
                </section>
              )}
            </div>

            {menuCategories.map((category) => {
              const items = foodsByCategory.get(category.id) ?? [];
              if (items.length === 0) return null;
              return (
                <section
                  key={category.id}
                  id={`category-${category.id}`}
                  data-category-section={category.id}
                  className="scroll-anchor mt-8 px-4 md:px-8"
                >
                  <div className="mb-3 flex items-baseline justify-between gap-3 border-b border-outline-variant/50 pb-2">
                    <h2 className="font-display text-xl font-semibold leading-tight text-on-surface sm:text-2xl">
                      {t(category.name, category.nameAm, category.nameOm)}
                    </h2>
                    <span className="shrink-0 text-[11px] font-medium text-on-surface-muted">
                      {t(
                        `${items.length} dish${items.length === 1 ? "" : "es"}`,
                        `${items.length} ምግብ${items.length === 1 ? "" : "ዎች"}`,
                        `Nyaata ${items.length}`,
                      )}
                    </span>
                  </div>
                  {renderGrid(items)}
                </section>
              );
            })}

            {(foodsByCategory.get("__more__")?.length ?? 0) > 0 && (
              <section
                data-category-section="__more__"
                className="scroll-anchor mt-8 px-4 md:px-8"
              >
                <div className="mb-3 border-b border-outline-variant/50 pb-2">
                  <h2 className="font-display text-xl font-semibold text-on-surface sm:text-2xl">
                    {t("More dishes", "ተጨማሪ ምግቦች", "Nyaatota dabalataa")}
                  </h2>
                </div>
                {renderGrid(foodsByCategory.get("__more__") ?? [])}
              </section>
            )}

            {effectiveFoods.length === 0 && (
              <div className="px-4 py-16 text-center md:px-8">
                <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-surface-container text-on-surface-muted">
                  <Store className="h-5 w-5" aria-hidden="true" />
                </div>
                <p className="text-sm font-medium text-on-surface-muted">
                  {t(
                    "No dishes are available on this menu yet.",
                    "በዚህ ምናሌ ላይ ገና ምግቦች የሉም።",
                    "Menyuu kana irratti amma nyaatni hin jiru.",
                  )}
                </p>
              </div>
            )}
          </>
        )}
      </div>

      {/* Single floating cart bar + sheet */}
      <CartBar
        onOpenCart={() => setCartOpen(true)}
        closed={isClosed}
      />
      {cartOpen && (
        <CartSheet
          isOpen
          onClose={() => setCartOpen(false)}
          upsellFoods={upsellFoods}
          closed={isClosed}
          taxRate={effectiveSettings.taxRate}
          onOpenFood={(food) => openItem(food)}
        />
      )}

      {activeFood && (
        <FoodItemSheet
          food={activeFood}
          allFoods={effectiveFoods}
          closed={isClosed}
          highlightQuery={isSearching ? searchQuery : ""}
          onClose={closeItem}
          onSelectFood={switchItem}
        />
      )}

      {/* Fly-to-cart animation */}
      <AnimatePresence>
        {flight && (
          <motion.div
            key={flight.id}
            initial={{
              opacity: 1,
              scale: 0.6,
              x: flight.from.x - 12,
              y: flight.from.y - 12,
            }}
            animate={{
              opacity: [1, 1, 0.6],
              scale: 0.4,
              x: flight.to.x - 12,
              y: flight.to.y - 12,
            }}
            exit={{ opacity: 0, scale: 0.2 }}
            transition={{ duration: 0.55, ease: [0.3, 0.9, 0.4, 1] }}
            onAnimationComplete={() => setFlight(null)}
            className="pointer-events-none fixed left-0 top-0 z-[70]"
          >
            <div className="flex h-6 w-6 items-center justify-center rounded-full bg-accent shadow-lg">
              {flight.image ? (
                <Image
                  src={optimizedImageUrl(flight.image, 64)}
                  alt=""
                  width={24}
                  height={24}
                  unoptimized={!shouldOptimizeImage(flight.image)}
                  className="h-6 w-6 rounded-full object-cover"
                />
              ) : (
                <span className="h-6 w-6 rounded-full bg-accent" />
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Minimal footer — contact, hours, socials */}
      <footer className="mt-12 border-t border-outline-variant/50">
        <div className="mx-auto flex max-w-7xl flex-col gap-3 px-4 py-6 text-xs text-on-surface-muted md:flex-row md:items-center md:justify-between md:px-8">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
            {phone && (
              <a
                href={`tel:${phone}`}
                className="inline-flex items-center gap-1.5 hover:text-on-surface"
              >
                <Phone className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                {phone}
              </a>
            )}
            {address && (
              <span className="inline-flex items-center gap-1.5">
                <MapPin className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                {address}
              </span>
            )}
            {websiteUrl && (
              <a
                href={websiteUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 hover:text-on-surface"
              >
                <Globe className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                {t("Website", "ድረ-ገጽ", "Marsariitii")}
              </a>
            )}
            {recentOrder && (
              <a
                href={`/order/${recentOrder.token}`}
                className="inline-flex h-11 items-center gap-1.5 rounded-full border border-primary/30 bg-primary-container/50 px-3 text-xs font-semibold text-on-primary-container transition-colors hover:bg-primary-container"
              >
                <ShoppingBag className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                {t("Track current order", "የአሁኑን ትዕዛዝ ይከታተሉ", "Ajaja ammaa hordofi")}
              </a>
            )}
          </div>

          {hoursText && (
            <span className="inline-flex items-center gap-1.5">
              <Clock className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
              {hoursText}
            </span>
          )}

          <SocialLinks settings={effectiveSettings} />
        </div>
      </footer>

      <BranchChooserModal
        isOpen={branchPromptOpen}
        onClose={() => setBranchPromptOpen(false)}
        branches={branches}
        currentBranchId={branchId}
        title={t(
          "Which branch are you ordering from?",
          "ከየትኛው ቅርንጫፍ ነው የሚያዙት?",
          "Damee kam irraa ajaja kennuu barbaaddu?",
        )}
        description={t(
          "Choose your branch so we send your order to the right kitchen. You can still browse the menu.",
          "ትዕዛዝዎ ወደ ትክክለኛው ኩሽና እንዲሄድ ቅርንጫፍዎን ይምረጡ። ምናሌውን ማየት መቀጠል ይችላሉ።",
          "Ajajni kee gara kushinaa sirrii akka deemuuf damee kee filadhu. Menyuu ilaaluu itti fufuu dandeessa.",
        )}
        cancelLabel={t(
          "Keep browsing",
          "ማየት ቀጥል",
          "Ilaaluu Itti Fufi",
        )}
        onSelect={handlePromptBranchSelect}
      />

      {/* Cart confirmation toast */}
      <CartToast />
      <InstallPrompt />
    </div>
  );
}
