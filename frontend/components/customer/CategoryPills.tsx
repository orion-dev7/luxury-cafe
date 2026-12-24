"use client";

import { useCallback, useEffect, useRef } from "react";
import { Heart, LayoutGrid } from "lucide-react";
import { Category } from "@/types";
import { useLanguage } from "@/contexts/LanguageContext";
import { getCategoryIcon } from "@/utils/categoryIcons";

interface CategoryPillsProps {
  categories: Category[];
  activeId: string | null;
  mode?: "filter" | "scroll";
  onSelect: (categoryId: string | null) => void;
  onActiveChange?: (categoryId: string | null) => void;
  favoritesCount?: number;
  favoritesActive?: boolean;
  onSelectFavorites?: () => void;
  /** Measured height of the sticky header + category rail stack. */
  stickyOffset?: number;
}

/**
 * Single-row horizontal category rail with scroll-spy support and
 * auto-centering of the active pill. Never wraps to multiple rows.
 */
export default function CategoryPills({
  categories,
  activeId,
  mode = "filter",
  onSelect,
  onActiveChange,
  favoritesCount,
  favoritesActive = false,
  onSelectFavorites,
  stickyOffset = 148,
}: CategoryPillsProps) {
  const { t } = useLanguage();
  const railRef = useRef<HTMLDivElement | null>(null);
  const pillRefs = useRef(new Map<string, HTMLButtonElement>());
  const rafRef = useRef<number | null>(null);

  // Scroll-spy: derive the active category from section positions.
  useEffect(() => {
    if (mode !== "scroll" || typeof window === "undefined") return;
    const compute = () => {
      const sections = Array.from(
        document.querySelectorAll<HTMLElement>("[data-category-section]"),
      );
      const offset = stickyOffset;
      let current: string | null = null;
      for (const section of sections) {
        const top = section.getBoundingClientRect().top;
        if (top - offset <= 0) {
          const id = section.getAttribute("data-category-section");
          current = id ? id : null;
        } else {
          break;
        }
      }
      onActiveChange?.(current);
    };
    const onScroll = () => {
      if (rafRef.current !== null) return;
      rafRef.current = window.requestAnimationFrame(() => {
        rafRef.current = null;
        compute();
      });
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    compute();
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (rafRef.current !== null) window.cancelAnimationFrame(rafRef.current);
    };
  }, [mode, onActiveChange, stickyOffset]);

  const activeKey = favoritesActive ? "__favorites__" : activeId ?? "__all__";

  // Keep the active pill centered within the horizontal rail.
  useEffect(() => {
    const rail = railRef.current;
    const pill = pillRefs.current.get(activeKey);
    if (!rail || !pill) return;
    if (rail.scrollWidth <= rail.clientWidth) return;
    const target =
      pill.offsetLeft - rail.clientWidth / 2 + pill.offsetWidth / 2;
    const reduce =
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    rail.scrollTo({
      left: Math.max(0, target),
      behavior: reduce ? "auto" : "smooth",
    });
  }, [activeKey, categories.length]);

  const setPillRef = useCallback(
    (key: string) => (node: HTMLButtonElement | null) => {
      if (node) pillRefs.current.set(key, node);
      else pillRefs.current.delete(key);
    },
    [],
  );

  const basePill =
    "inline-flex h-11 shrink-0 items-center gap-1.5 rounded-full border px-3 text-xs font-semibold transition-colors duration-150";
  const activePill = "border-primary bg-primary text-on-primary shadow-xs";
  const idlePill =
    "border-outline-variant/70 bg-surface-container-lowest text-on-surface-muted hover:border-outline hover:text-on-surface";

  return (
    <div
      ref={railRef}
      className="no-scrollbar flex flex-nowrap items-center gap-2 overflow-x-auto px-4 py-2.5 md:px-8"
      role="group"
      aria-label={t("Menu categories", "የምናሌ ምድቦች", "Ramaddiiwwan menyuu")}
    >
      <button
        type="button"
        ref={setPillRef("__all__")}
        onClick={() => onSelect(null)}
        aria-pressed={!favoritesActive && activeId === null}
        className={`${basePill} ${
          !favoritesActive && activeId === null ? activePill : idlePill
        }`}
      >
        <LayoutGrid className="h-3.5 w-3.5" aria-hidden="true" />
        <span>{t("All", "ሁሉም", "Hunda")}</span>
      </button>

      {onSelectFavorites && (
        <button
          type="button"
          ref={setPillRef("__favorites__")}
          onClick={onSelectFavorites}
          aria-pressed={favoritesActive}
          className={`${basePill} ${
            favoritesActive ? activePill : idlePill
          }`}
        >
          <Heart
            className={`h-3.5 w-3.5 ${
              favoritesActive ? "fill-current" : "text-accent"
            }`}
            aria-hidden="true"
          />
          <span>{t("Favorites", "ተወዳጆች", "Jaallatamoota")}</span>
          {typeof favoritesCount === "number" && favoritesCount > 0 && (
            <span
              className={`ml-0.5 rounded-full px-1.5 text-[10px] tabular-nums ${
                favoritesActive
                  ? "bg-on-primary/20 text-on-primary"
                  : "bg-surface-container-high text-on-surface-muted"
              }`}
            >
              {favoritesCount}
            </span>
          )}
        </button>
      )}

      {categories.map((category) => {
        const IconComponent = getCategoryIcon(category.name);
        const isActive = !favoritesActive && activeId === category.id;
        return (
          <button
            key={category.id}
            type="button"
            ref={setPillRef(category.id)}
            onClick={() => onSelect(category.id)}
            aria-pressed={isActive}
            className={`${basePill} ${isActive ? activePill : idlePill}`}
          >
            <IconComponent
              className={`h-3.5 w-3.5 ${
                isActive ? "text-on-primary" : "text-primary"
              }`}
              aria-hidden="true"
            />
            <span>{t(category.name, category.nameAm, category.nameOm)}</span>
          </button>
        );
      })}
    </div>
  );
}
