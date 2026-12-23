"use client";

import { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { LayoutGrid } from "lucide-react";
import { Category } from "@/types";
import { useLanguage } from "@/contexts/LanguageContext";
import { getCategoryIcon } from "@/utils/categoryIcons";

interface CategoryPillsProps {
  categories: Category[];
  activeId: string | null;
  mode?: "filter" | "scroll";
  onSelect: (categoryId: string | null) => void;
  onActiveChange?: (categoryId: string | null) => void;
}

export default function CategoryPills({
  categories,
  activeId,
  mode = "filter",
  onSelect,
  onActiveChange,
}: CategoryPillsProps) {
  const { t, language } = useLanguage();
  const [scrolledId, setScrolledId] = useState<string | null>(null);
  const observerRef = useRef<IntersectionObserver | null>(null);

  // Scroll-spy: highlight the category section currently in view.
  useEffect(() => {
    if (mode !== "scroll") return;
    if (typeof IntersectionObserver === "undefined") return;

    observerRef.current = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
        if (visible.length > 0) {
          const id = visible[0].target.getAttribute("data-category-id");
          setScrolledId(id);
          onActiveChange?.(id);
        }
      },
      { rootMargin: "-100px 0px -55% 0px", threshold: 0 },
    );

    const sections = document.querySelectorAll<HTMLElement>("[data-category-id]");
    sections.forEach((s) => observerRef.current!.observe(s));

    return () => observerRef.current?.disconnect();
  }, [mode, onActiveChange]);

  const handleClick = (id: string | null) => {
    onSelect(id);
    setScrolledId(id);
  };

  return (
    <div className="flex flex-wrap gap-2 md:gap-2.5 py-1">
      <motion.button
        whileTap={{ scale: 0.95 }}
        onClick={() => handleClick(null)}
        className={`flex items-center gap-2 px-4 py-2 md:px-5 md:py-2.5 rounded-2xl text-xs md:text-sm font-bold transition-all duration-200 cursor-pointer ${
          (mode === "filter" ? activeId === null : scrolledId === null)
            ? "bg-primary text-on-primary shadow-md scale-105"
            : "bg-surface-container-lowest text-outline border border-outline-variant hover:border-outline"
        } ${language === "am" ? "font-amharic" : ""}`}
      >
        <LayoutGrid className="w-4 h-4" />
        <span>{t("All Items", "ሁሉንም", "Meeshaalee Hunda")}</span>
      </motion.button>

      {categories.map((category) => {
        const IconComponent = getCategoryIcon(category.name);
        const isActive =
          mode === "filter" ? activeId === category.id : scrolledId === category.id;

        return (
          <motion.button
            whileTap={{ scale: 0.95 }}
            key={category.id}
            onClick={() => handleClick(category.id)}
            className={`flex items-center gap-2 px-4 py-2 md:px-5 md:py-2.5 rounded-2xl text-xs md:text-sm font-bold transition-all duration-200 cursor-pointer ${
              isActive
                ? "bg-primary text-on-primary shadow-md scale-105"
                : "bg-surface-container-lowest text-outline border border-outline-variant hover:border-outline"
            } ${language === "am" ? "font-amharic" : ""}`}
          >
            <IconComponent
              className={`w-4 h-4 ${isActive ? "text-on-primary" : "text-primary"}`}
            />
            <span>{t(category.name, category.nameAm, category.nameOm)}</span>
          </motion.button>
        );
      })}
    </div>
  );
}