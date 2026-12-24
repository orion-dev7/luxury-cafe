"use client";

import React from "react";
import { useLanguage } from "@/contexts/LanguageContext";

interface ColumnDef<T extends Record<string, unknown>> {
  key: string;
  label: string;
  sortable?: boolean;
  render?: (value: unknown, row: T) => React.ReactNode;
  className?: string;
}

interface DataTableProps<T extends Record<string, unknown>> {
  columns: ColumnDef<T>[];
  data: T[];
  pageSize?: number;
  searchable?: boolean;
  searchPlaceholder?: string;
  emptyMessage?: string;
  onRowClick?: (row: T) => void;
  loading?: boolean;
  className?: string;
}

type SortDirection = "asc" | "desc" | null;

function SkeletonRow({ columns }: { columns: number }) {
  return (
    <tr className="border-b border-outline-variant/20">
      {Array.from({ length: columns }).map((_, i) => (
        <td key={i} className="px-4 py-3">
          <div className="h-4 rounded bg-outline-variant/30 animate-pulse" />
        </td>
      ))}
    </tr>
  );
}

function EmptyState({ message }: { message: string }) {
  return (
    <tr>
      <td colSpan={999} className="px-4 py-16 text-center">
        <div className="flex flex-col items-center gap-3">
          <svg
            className="w-12 h-12 text-outline-variant/50"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.5"
            aria-hidden="true"
          >
            <path d="M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4" />
          </svg>
          <p className="text-on-surface-muted text-sm">{message}</p>
        </div>
      </td>
    </tr>
  );
}

export default function DataTable<T extends Record<string, unknown>>({
  columns,
  data,
  pageSize = 10,
  searchable = false,
  searchPlaceholder,
  emptyMessage,
  onRowClick,
  loading = false,
  className,
}: DataTableProps<T>) {
  const { t } = useLanguage();
  const resolvedSearchPlaceholder =
    searchPlaceholder ?? t("Search...", "ፍለጋ...", "Barbaacha...");
  const resolvedEmptyMessage =
    emptyMessage ?? t("No data found", "መረጃ አልተገኘም", "Ragaan hin argamne");
  const [search, setSearch] = React.useState("");
  const [sortKey, setSortKey] = React.useState<string | null>(null);
  const [sortDir, setSortDir] = React.useState<SortDirection>(null);
  const [pagination, setPagination] = React.useState<{ resetKey: string; page: number }>({
    resetKey: "",
    page: 0,
  });

  const filteredData = React.useMemo(() => {
    if (!searchable || !search.trim()) return data;

    const query = search.toLowerCase().trim();
    return data.filter((row) =>
      columns.some((col) => {
        const val = row[col.key];
        return val != null && String(val).toLowerCase().includes(query);
      })
    );
  }, [data, search, searchable, columns]);

  const sortedData = React.useMemo(() => {
    if (!sortKey || !sortDir) return filteredData;

    return [...filteredData].sort((a, b) => {
      const aVal = a[sortKey];
      const bVal = b[sortKey];

      if (aVal == null && bVal == null) return 0;
      if (aVal == null) return sortDir === "asc" ? -1 : 1;
      if (bVal == null) return sortDir === "asc" ? 1 : -1;

      let comparison = 0;
      if (typeof aVal === "number" && typeof bVal === "number") {
        comparison = aVal - bVal;
      } else {
        comparison = String(aVal).localeCompare(String(bVal));
      }

      return sortDir === "asc" ? comparison : -comparison;
    });
  }, [filteredData, sortKey, sortDir]);

  const totalPages = Math.max(1, Math.ceil(sortedData.length / pageSize));
  // A change to the search term or page size invalidates the result scope, so
  // the visible page derives from a reset key instead of a clearing effect.
  const paginationResetKey = `${search}|${pageSize}`;
  const currentPage = Math.min(
    pagination.resetKey === paginationResetKey ? pagination.page : 0,
    totalPages - 1,
  );

  const pagedData = React.useMemo(() => {
    const start = currentPage * pageSize;
    return sortedData.slice(start, start + pageSize);
  }, [sortedData, currentPage, pageSize]);

  const startRow = sortedData.length === 0 ? 0 : currentPage * pageSize + 1;
  const endRow = Math.min((currentPage + 1) * pageSize, sortedData.length);

  function handleSort(key: string) {
    if (sortKey === key) {
      if (sortDir === "asc") {
        setSortDir("desc");
      } else if (sortDir === "desc") {
        setSortKey(null);
        setSortDir(null);
      }
    } else {
      setSortKey(key);
      setSortDir("asc");
    }
  }

  function renderSortIndicator(col: ColumnDef<T>) {
    if (!col.sortable) return null;

    const isActive = sortKey === col.key;
    return (
      <span className="ml-1 inline-flex flex-col leading-none">
        <svg
          className={`w-3 h-3 ${isActive && sortDir === "asc" ? "text-on-surface" : "text-outline-variant/40"}`}
          viewBox="0 0 12 12"
          fill="currentColor"
          aria-hidden="true"
        >
          <path d="M6 3l4 5H2z" />
        </svg>
        <svg
          className={`w-3 h-3 -mt-1 ${isActive && sortDir === "desc" ? "text-on-surface" : "text-outline-variant/40"}`}
          viewBox="0 0 12 12"
          fill="currentColor"
          aria-hidden="true"
        >
          <path d="M6 9l4-5H2z" />
        </svg>
      </span>
    );
  }

  function renderPageNumbers() {
    const pages: (number | "...")[] = [];
    const maxVisible = 5;

    if (totalPages <= maxVisible) {
      for (let i = 0; i < totalPages; i++) pages.push(i);
    } else {
      pages.push(0);

      const rangeStart = Math.max(1, currentPage - 1);
      const rangeEnd = Math.min(totalPages - 2, currentPage + 1);

      if (rangeStart > 1) pages.push("...");
      for (let i = rangeStart; i <= rangeEnd; i++) pages.push(i);
      if (rangeEnd < totalPages - 2) pages.push("...");

      pages.push(totalPages - 1);
    }

    return pages.map((p, i) =>
      p === "..." ? (
        <span key={`ellipsis-${i}`} className="px-2 py-1 text-on-surface-muted text-xs">
          ...
        </span>
      ) : (
        <button
          key={p}
          onClick={() => setPagination({ resetKey: paginationResetKey, page: p })}
          className={`px-3 py-1 text-xs rounded-lg transition-colors ${
            p === currentPage
              ? "bg-primary text-on-primary font-semibold"
              : "text-on-surface-muted hover:bg-surface-container-low"
          }`}
        >
          {p + 1}
        </button>
      )
    );
  }

  return (
    <div className={`flex flex-col gap-3 ${className ?? ""}`}>
      {searchable && (
        <div className="relative">
          <svg
            className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-on-surface-muted pointer-events-none"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            aria-hidden="true"
          >
            <circle cx="11" cy="11" r="8" />
            <path d="M21 21l-4.35-4.35" />
          </svg>
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={resolvedSearchPlaceholder}
            aria-label={resolvedSearchPlaceholder}
            className="min-h-11 w-full pl-10 pr-4 py-2.5 text-sm rounded-xl border border-outline-variant/30 bg-surface-container-lowest text-on-surface placeholder:text-on-surface-muted/50 focus:outline-none focus:ring-2 focus:ring-primary/40 focus:border-primary transition-colors"
          />
        </div>
      )}

      <div className="overflow-x-auto rounded-xl border border-outline-variant/30">
        <table className="w-full text-sm">
          <thead>
            <tr className="bg-surface-container-low text-on-surface-muted font-semibold text-xs uppercase tracking-wider">
              {columns.map((col) => (
                <th
                  key={col.key}
                  className={`px-4 py-3 text-left whitespace-nowrap ${col.sortable ? "cursor-pointer select-none hover:text-on-surface transition-colors" : ""} ${col.className ?? ""}`}
                  onClick={col.sortable ? () => handleSort(col.key) : undefined}
                >
                  <span className="inline-flex items-center">
                    {col.label}
                    {renderSortIndicator(col)}
                  </span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {loading
              ? Array.from({ length: pageSize }).map((_, i) => (
                  <SkeletonRow key={i} columns={columns.length} />
                ))
              : pagedData.length === 0
                ? <EmptyState message={resolvedEmptyMessage} />
                : pagedData.map((row, rowIdx) => (
                    <tr
                      key={rowIdx}
                      className={`border-b border-outline-variant/20 transition-colors ${
                        onRowClick ? "cursor-pointer" : ""
                      } hover:bg-surface-container-low/50`}
                      onClick={onRowClick ? () => onRowClick(row) : undefined}
                    >
                      {columns.map((col) => (
                        <td key={col.key} className={`px-4 py-3 whitespace-nowrap ${col.className ?? ""}`}>
                          {col.render
                            ? col.render(row[col.key], row)
                            : row[col.key] != null
                              ? String(row[col.key])
                              : "—"}
                        </td>
                      ))}
                    </tr>
                  ))}
          </tbody>
        </table>
      </div>

      {!loading && sortedData.length > 0 && (
        <div className="flex items-center justify-between">
          <p className="text-xs text-on-surface-muted">
            {t(
              `Showing ${startRow}–${endRow} of ${sortedData.length}`,
              `${startRow}–${endRow} ከ${sortedData.length} በማሳየት ላይ`,
              `${startRow}–${endRow} kan ${sortedData.length} agarsiisaa jira`,
            )}
          </p>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setPagination({ resetKey: paginationResetKey, page: Math.max(0, currentPage - 1) })}
              disabled={currentPage === 0}
              className="min-h-11 px-3 text-xs rounded-lg text-on-surface-muted hover:bg-surface-container-low disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              {t("Previous", "ቀዳሚ", "Duraa")}
            </button>
            {renderPageNumbers()}
            <button
              type="button"
              onClick={() => setPagination({ resetKey: paginationResetKey, page: Math.min(totalPages - 1, currentPage + 1) })}
              disabled={currentPage >= totalPages - 1}
              className="min-h-11 px-3 text-xs rounded-lg text-on-surface-muted hover:bg-surface-container-low disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              {t("Next", "ቀጣይ", "Itti aanu")}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export type { ColumnDef, DataTableProps };
