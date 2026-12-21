"use client";

import { useState } from "react";
import {
  Search,
  SlidersHorizontal,
  X,
  ChevronDown,
  ArrowUpDown,
} from "lucide-react";

export interface OrderFilters {
  branchId: string;
  search: string;
  status: string;
  orderType: string;
  waiterId: string;
  tableNumber: string;
  dateFrom: string;
  dateTo: string;
  sort: string;
}

interface OrderFilterBarProps {
  filters: OrderFilters;
  onChange: (filters: OrderFilters) => void;
  waiters?: { id: string; name: string }[];
  branches?: { id: string; name: string }[];
  totalCount?: number;
}

const STATUS_OPTIONS = [
  { label: "All Statuses", value: "ALL" },
  { label: "Draft", value: "DRAFT" },
  { label: "Open", value: "OPEN" },
  { label: "Submitted", value: "SUBMITTED" },
  { label: "In Progress", value: "IN_PROGRESS" },
  { label: "Served", value: "SERVED" },
  { label: "Completed", value: "COMPLETED" },
  { label: "Cancelled", value: "CANCELLED" },
];

const ORDER_TYPE_OPTIONS = [
  { label: "All Types", value: "ALL" },
  { label: "Dine-In", value: "DINE_IN" },
  { label: "Walk-In", value: "WALK_IN" },
];

const SORT_OPTIONS = [
  { label: "Newest First", value: "newest" },
  { label: "Oldest First", value: "oldest" },
  { label: "Highest Total", value: "highest" },
  { label: "Lowest Total", value: "lowest" },
];

const DATE_PRESETS = [
  { label: "Today", value: "today" },
  { label: "Yesterday", value: "yesterday" },
  { label: "This Week", value: "thisWeek" },
  { label: "This Month", value: "thisMonth" },
  { label: "Custom", value: "custom" },
];

function getDateRange(preset: string): { from: string; to: string } {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());

  switch (preset) {
    case "today": {
      const to = new Date(today);
      to.setHours(23, 59, 59, 999);
      return { from: today.toISOString().slice(0, 10), to: to.toISOString().slice(0, 10) };
    }
    case "yesterday": {
      const yesterday = new Date(today);
      yesterday.setDate(yesterday.getDate() - 1);
      return { from: yesterday.toISOString().slice(0, 10), to: yesterday.toISOString().slice(0, 10) };
    }
    case "thisWeek": {
      const startOfWeek = new Date(today);
      startOfWeek.setDate(today.getDate() - today.getDay());
      return { from: startOfWeek.toISOString().slice(0, 10), to: today.toISOString().slice(0, 10) };
    }
    case "thisMonth": {
      const startOfMonth = new Date(today.getFullYear(), today.getMonth(), 1);
      return { from: startOfMonth.toISOString().slice(0, 10), to: today.toISOString().slice(0, 10) };
    }
    default:
      return { from: "", to: "" };
  }
}

export default function OrderFilterBar({
  filters,
  onChange,
  waiters = [],
  branches = [],
  totalCount,
}: OrderFilterBarProps) {
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [datePreset, setDatePreset] = useState("custom");

  const activeFilterCount = [
    filters.branchId !== "",
    filters.status !== "ALL",
    filters.orderType !== "ALL",
    filters.waiterId !== "ALL",
    filters.tableNumber !== "",
    filters.dateFrom !== "" || filters.dateTo !== "",
  ].filter(Boolean).length;

  const update = (patch: Partial<OrderFilters>) => {
    onChange({ ...filters, ...patch });
  };

  const clearAll = () => {
    setDatePreset("custom");
    onChange({
      branchId: "",
      search: "",
      status: "ALL",
      orderType: "ALL",
      waiterId: "ALL",
      tableNumber: "",
      dateFrom: "",
      dateTo: "",
      sort: "newest",
    });
  };

  const handleDatePreset = (preset: string) => {
    setDatePreset(preset);
    if (preset === "custom") {
      update({ dateFrom: "", dateTo: "" });
    } else {
      const range = getDateRange(preset);
      update({ dateFrom: range.from, dateTo: range.to });
    }
  };

  return (
    <div className="space-y-3">
      {/* Main search + quick filters */}
      <div className="flex flex-col sm:flex-row gap-3">
        {/* Search */}
        <div className="relative flex-1">
          <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-on-surface-faint" />
          <input
            type="text"
            value={filters.search}
            onChange={(e) => update({ search: e.target.value })}
            placeholder="Search order #, customer, food..."
            className="w-full bg-surface-container-lowest border border-outline-variant/50 rounded-xl pl-10 pr-10 py-2.5 text-xs text-on-surface placeholder:text-on-surface-faint focus:outline-none focus:ring-2 focus:ring-primary/10 focus:border-primary transition-colors"
          />
          {filters.search && (
            <button
              onClick={() => update({ search: "" })}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-on-surface-faint hover:text-on-surface-muted"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Table number quick filter */}
        <div className="relative w-full sm:w-32">
          <input
            type="text"
            value={filters.tableNumber}
            onChange={(e) => update({ tableNumber: e.target.value })}
            placeholder="Table #"
            className="w-full bg-surface-container-lowest border border-outline-variant/50 rounded-xl px-3 py-2.5 text-xs text-on-surface placeholder:text-on-surface-faint focus:outline-none focus:ring-2 focus:ring-primary/10 focus:border-primary transition-colors"
          />
        </div>

        {/* Sort */}
        <div className="relative w-full sm:w-44">
          <ArrowUpDown className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-faint pointer-events-none" />
          <select
            value={filters.sort}
            onChange={(e) => update({ sort: e.target.value })}
            className="w-full appearance-none bg-surface-container-lowest border border-outline-variant/50 rounded-xl pl-9 pr-8 py-2.5 text-xs text-on-surface-muted focus:outline-none focus:ring-2 focus:ring-primary/10 focus:border-primary transition-colors cursor-pointer"
          >
            {SORT_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>{o.label}</option>
            ))}
          </select>
          <ChevronDown className="w-3.5 h-3.5 absolute right-3 top-1/2 -translate-y-1/2 text-on-surface-faint pointer-events-none" />
        </div>

        {/* Advanced toggle */}
        <button
          onClick={() => setShowAdvanced(!showAdvanced)}
          className={`flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs font-semibold border transition-all ${
            showAdvanced || activeFilterCount > 0
              ? "bg-primary text-white border-primary"
              : "bg-surface-container-lowest text-on-surface-muted border-outline-variant/50 hover:bg-surface-container"
          }`}
        >
          <SlidersHorizontal className="w-3.5 h-3.5" />
          <span>Filters</span>
          {activeFilterCount > 0 && (
            <span className="ml-0.5 w-4 h-4 rounded-full bg-surface-container-lowest/20 text-[10px] flex items-center justify-center font-bold">
              {activeFilterCount}
            </span>
          )}
        </button>
      </div>

      {/* Advanced filters panel */}
      {showAdvanced && (
        <div className="bg-surface-container/60 border border-outline-variant/40 rounded-xl p-4 space-y-4">
          <div className="flex flex-col sm:flex-row gap-3">
            {/* Branch */}
            {branches.length > 0 && (
              <div className="flex-1">
                <label className="block text-[10px] font-bold uppercase tracking-wider text-on-surface-faint mb-1.5">
                  Branch
                </label>
                <div className="relative">
                  <select
                    value={filters.branchId}
                    onChange={(e) => update({ branchId: e.target.value })}
                    className="w-full appearance-none bg-surface-container-lowest border border-outline-variant/50 rounded-lg px-3 py-2 text-xs text-on-surface-muted focus:outline-none focus:ring-2 focus:ring-primary/10 cursor-pointer"
                  >
                    <option value="">All Branches</option>
                    {branches.map((b) => (
                      <option key={b.id} value={b.id}>{b.name}</option>
                    ))}
                  </select>
                  <ChevronDown className="w-3.5 h-3.5 absolute right-2.5 top-1/2 -translate-y-1/2 text-on-surface-faint pointer-events-none" />
                </div>
              </div>
            )}

            {/* Status */}
            <div className="flex-1">
              <label className="block text-[10px] font-bold uppercase tracking-wider text-on-surface-faint mb-1.5">
                Status
              </label>
              <div className="relative">
                <select
                  value={filters.status}
                  onChange={(e) => update({ status: e.target.value })}
                  className="w-full appearance-none bg-surface-container-lowest border border-outline-variant/50 rounded-lg px-3 py-2 text-xs text-on-surface-muted focus:outline-none focus:ring-2 focus:ring-primary/10 cursor-pointer"
                >
                  {STATUS_OPTIONS.map((o) => (
                    <option key={o.value} value={o.value}>{o.label}</option>
                  ))}
                </select>
                <ChevronDown className="w-3.5 h-3.5 absolute right-2.5 top-1/2 -translate-y-1/2 text-on-surface-faint pointer-events-none" />
              </div>
            </div>

            {/* Order Type */}
            <div className="flex-1">
              <label className="block text-[10px] font-bold uppercase tracking-wider text-on-surface-faint mb-1.5">
                Order Type
              </label>
              <div className="relative">
                <select
                  value={filters.orderType}
                  onChange={(e) => update({ orderType: e.target.value })}
                  className="w-full appearance-none bg-surface-container-lowest border border-outline-variant/50 rounded-lg px-3 py-2 text-xs text-on-surface-muted focus:outline-none focus:ring-2 focus:ring-primary/10 cursor-pointer"
                >
                  {ORDER_TYPE_OPTIONS.map((o) => (
                    <option key={o.value} value={o.value}>{o.label}</option>
                  ))}
                </select>
                <ChevronDown className="w-3.5 h-3.5 absolute right-2.5 top-1/2 -translate-y-1/2 text-on-surface-faint pointer-events-none" />
              </div>
            </div>

            {/* Waiter */}
            {waiters.length > 0 && (
              <div className="flex-1">
                <label className="block text-[10px] font-bold uppercase tracking-wider text-on-surface-faint mb-1.5">
                  Waiter
                </label>
                <div className="relative">
                  <select
                    value={filters.waiterId}
                    onChange={(e) => update({ waiterId: e.target.value })}
                    className="w-full appearance-none bg-surface-container-lowest border border-outline-variant/50 rounded-lg px-3 py-2 text-xs text-on-surface-muted focus:outline-none focus:ring-2 focus:ring-primary/10 cursor-pointer"
                  >
                    <option value="ALL">All Waiters</option>
                    {waiters.map((w) => (
                      <option key={w.id} value={w.id}>{w.name}</option>
                    ))}
                  </select>
                  <ChevronDown className="w-3.5 h-3.5 absolute right-2.5 top-1/2 -translate-y-1/2 text-on-surface-faint pointer-events-none" />
                </div>
              </div>
            )}
          </div>

          {/* Date range */}
          <div>
            <label className="block text-[10px] font-bold uppercase tracking-wider text-on-surface-faint mb-1.5">
              Date Range
            </label>
            <div className="flex flex-wrap items-center gap-2">
              {DATE_PRESETS.map((p) => (
                <button
                  key={p.value}
                  onClick={() => handleDatePreset(p.value)}
                  className={`px-3 py-1.5 rounded-lg text-[11px] font-semibold border transition-all ${
                    datePreset === p.value
                      ? "bg-primary text-white border-primary"
                      : "bg-surface-container-lowest text-on-surface-muted border-outline-variant/50 hover:bg-surface-container-high"
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
            {datePreset === "custom" && (
              <div className="flex gap-2 mt-2">
                <input
                  type="date"
                  value={filters.dateFrom}
                  onChange={(e) => update({ dateFrom: e.target.value })}
                  className="bg-surface-container-lowest border border-outline-variant/50 rounded-lg px-3 py-1.5 text-xs text-on-surface-muted focus:outline-none focus:ring-2 focus:ring-primary/10"
                />
                <span className="text-xs text-on-surface-faint self-center">to</span>
                <input
                  type="date"
                  value={filters.dateTo}
                  onChange={(e) => update({ dateTo: e.target.value })}
                  className="bg-surface-container-lowest border border-outline-variant/50 rounded-lg px-3 py-1.5 text-xs text-on-surface-muted focus:outline-none focus:ring-2 focus:ring-primary/10"
                />
              </div>
            )}
          </div>

          {/* Active filter summary + clear */}
          {activeFilterCount > 0 && (
            <div className="flex items-center justify-between pt-1 border-t border-outline-variant/40">
              <p className="text-[11px] text-on-surface-muted">
                {totalCount ?? 0} result{totalCount !== 1 ? "s" : ""} with {activeFilterCount} filter{activeFilterCount > 1 ? "s" : ""} active
              </p>
              <button
                onClick={clearAll}
                className="text-[11px] font-semibold text-on-surface-muted hover:text-on-surface transition-colors"
              >
                Clear all
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
