"use client";

import { type HTMLAttributes } from "react";
import { useLanguage } from "@/contexts/LanguageContext";

type SkeletonRadius = "sm" | "md" | "lg" | "xl" | "full";

const radiusMap: Record<SkeletonRadius, string> = {
  sm: "rounded-sm",
  md: "rounded-md",
  lg: "rounded-lg",
  xl: "rounded-xl",
  full: "rounded-full",
};

interface SkeletonProps extends HTMLAttributes<HTMLDivElement> {
  radius?: SkeletonRadius;
  width?: string | number;
  height?: string | number;
}

/** Warm, low-contrast placeholder with a gentle shimmer. */
export function Skeleton({
  radius = "md",
  width,
  height,
  className = "",
  style,
  ...rest
}: SkeletonProps) {
  return (
    <div
      aria-hidden="true"
      className={`skeleton-shimmer bg-surface-container-high/80 ${radiusMap[radius]} ${className}`}
      style={{ width, height, ...style }}
      {...rest}
    />
  );
}

export function SkeletonText({
  lines = 3,
  widths,
  className = "",
}: {
  lines?: number;
  widths?: string[];
  className?: string;
}) {
  return (
    <div className={`space-y-2 ${className}`}>
      {Array.from({ length: lines }).map((_, index) => (
        <Skeleton
          key={index}
          radius="sm"
          height={10}
          width={widths?.[index] ?? (index === lines - 1 ? "62%" : "100%")}
        />
      ))}
    </div>
  );
}

export function SkeletonCard({
  className = "",
  media = true,
}: {
  className?: string;
  media?: boolean;
}) {
  return (
    <div
      aria-hidden="true"
      className={`overflow-hidden rounded-xl border border-outline-variant/50 bg-surface-container-lowest p-4 ${className}`}
    >
      {media && <Skeleton radius="lg" height={160} className="mb-4 w-full" />}
      <Skeleton radius="sm" height={14} width="65%" className="mb-2.5" />
      <SkeletonText lines={2} />
      <div className="mt-4 flex items-center justify-between">
        <Skeleton radius="sm" height={18} width={70} />
        <Skeleton radius="full" height={32} width={32} />
      </div>
    </div>
  );
}

export function SkeletonMenuGrid({
  count = 6,
  className = "",
}: {
  count?: number;
  className?: string;
}) {
  const { t } = useLanguage();
  return (
    <div
      role="status"
      aria-label={t("Loading menu", "ምናሌ በመጫን ላይ", "Menyuu fe'aa jira")}
      className={`grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 ${className}`}
    >
      {Array.from({ length: count }).map((_, index) => (
        <SkeletonCard key={index} />
      ))}
    </div>
  );
}

export function SkeletonKpiRow({ count = 4 }: { count?: number }) {
  const { t } = useLanguage();
  return (
    <div
      role="status"
      aria-label={t("Loading metrics", "መለኪያዎችን በመጫን ላይ", "Safartuuwwan fe'aa jira")}
      className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4"
    >
      {Array.from({ length: count }).map((_, index) => (
        <div
          key={index}
          className="rounded-xl border border-outline-variant/50 bg-surface-container-lowest p-5"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex-1 space-y-2.5">
              <Skeleton radius="sm" height={10} width="55%" />
              <Skeleton radius="sm" height={24} width="45%" />
              <Skeleton radius="sm" height={10} width="60%" />
            </div>
            <Skeleton radius="lg" height={38} width={38} />
          </div>
        </div>
      ))}
    </div>
  );
}

export function SkeletonList({
  rows = 5,
  className = "",
}: {
  rows?: number;
  className?: string;
}) {
  const { t } = useLanguage();
  return (
    <div
      role="status"
      aria-label={t("Loading", "በመጫን ላይ", "Fe'aa jira")}
      className={`space-y-3 ${className}`}
    >
      {Array.from({ length: rows }).map((_, index) => (
        <div
          key={index}
          className="flex items-center gap-4 rounded-xl border border-outline-variant/50 bg-surface-container-lowest p-4"
        >
          <Skeleton radius="lg" height={44} width={44} className="shrink-0" />
          <div className="min-w-0 flex-1 space-y-2">
            <Skeleton radius="sm" height={12} width="42%" />
            <Skeleton radius="sm" height={10} width="68%" />
          </div>
          <Skeleton radius="full" height={24} width={74} className="shrink-0" />
        </div>
      ))}
    </div>
  );
}

export function SkeletonTable({
  rows = 6,
  columns = 5,
}: {
  rows?: number;
  columns?: number;
}) {
  const { t } = useLanguage();
  return (
    <div
      role="status"
      aria-label={t("Loading table", "ሰንጠረዥ በመጫን ላይ", "Gabatee fe'aa jira")}
      className="overflow-hidden rounded-xl border border-outline-variant/50 bg-surface-container-lowest"
    >
      <div className="flex gap-4 border-b border-outline-variant/50 bg-surface-container-low px-4 py-3">
        {Array.from({ length: columns }).map((_, index) => (
          <Skeleton key={index} radius="sm" height={10} className="flex-1" />
        ))}
      </div>
      {Array.from({ length: rows }).map((_, rowIndex) => (
        <div
          key={rowIndex}
          className="flex items-center gap-4 border-b border-outline-variant/30 px-4 py-3.5 last:border-b-0"
        >
          {Array.from({ length: columns }).map((_, colIndex) => (
            <Skeleton
              key={colIndex}
              radius="sm"
              height={12}
              className="flex-1"
              width={colIndex === 0 ? "70%" : undefined}
            />
          ))}
        </div>
      ))}
    </div>
  );
}
