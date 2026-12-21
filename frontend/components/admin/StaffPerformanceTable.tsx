"use client";

import { useState, useMemo } from "react";
import { motion } from "framer-motion";
import { ArrowUpDown, ArrowUp, ArrowDown, Trophy } from "lucide-react";

interface StaffEntry {
  name: string;
  orders: number;
  revenue: number;
  tables: number;
}

interface StaffPerformanceTableProps {
  data: StaffEntry[];
  className?: string;
}

type SortKey = "orders" | "revenue" | "tables";

const formatETB = new Intl.NumberFormat("en-ET", {
  style: "currency",
  currency: "ETB",
  minimumFractionDigits: 2,
});

const medalColors: Record<number, string> = {
  1: "text-yellow-500",
  2: "text-gray-400",
  3: "text-amber-600",
};

function SortIcon({
  active,
  ascending,
}: {
  active: boolean;
  ascending: boolean;
}) {
  if (!active) return <ArrowUpDown className="ml-1 h-3 w-3 opacity-40" />;
  return ascending ? (
    <ArrowUp className="ml-1 h-3 w-3" />
  ) : (
    <ArrowDown className="ml-1 h-3 w-3" />
  );
}

export default function StaffPerformanceTable({
  data,
  className,
}: StaffPerformanceTableProps) {
  const [sortKey, setSortKey] = useState<SortKey>("revenue");
  const [sortAsc, setSortAsc] = useState(false);

  const handleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortAsc((prev) => !prev);
    } else {
      setSortKey(key);
      setSortAsc(false);
    }
  };

  const sorted = useMemo(() => {
    return [...data].sort((a, b) => {
      const diff = a[sortKey] - b[sortKey];
      return sortAsc ? diff : -diff;
    });
  }, [data, sortKey, sortAsc]);

  const ranked = useMemo(() => {
    return [...data].sort((a, b) => b.revenue - a.revenue);
  }, [data]);

  const rankMap = useMemo(() => {
    const map = new Map<string, number>();
    ranked.forEach((entry, i) => map.set(entry.name, i + 1));
    return map;
  }, [ranked]);

  const maxValues = useMemo(() => {
    if (data.length === 0) return { orders: 0, revenue: 0, tables: 0 };
    return {
      orders: Math.max(...data.map((d) => d.orders)),
      revenue: Math.max(...data.map((d) => d.revenue)),
      tables: Math.max(...data.map((d) => d.tables)),
    };
  }, [data]);

  if (data.length === 0) {
    return (
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        className={`flex items-center justify-center rounded-xl border border-outline-variant/20 bg-surface-container-low py-12 text-on-surface-muted text-sm ${className ?? ""}`}
      >
        No staff performance data yet
      </motion.div>
    );
  }

  return (
    <div className={`overflow-x-auto rounded-xl ${className ?? ""}`}>
      <table className="w-full text-sm">
        <thead>
          <tr className="bg-surface-container-low text-on-surface-muted text-xs font-semibold uppercase tracking-wider">
            <th className="px-4 py-3 text-left">Rank</th>
            <th className="px-4 py-3 text-left">Name</th>
            <th className="px-4 py-3 text-right">
              <button
                type="button"
                onClick={() => handleSort("orders")}
                className="inline-flex items-center hover:text-on-surface transition-colors"
              >
                Orders
                <SortIcon active={sortKey === "orders"} ascending={sortAsc} />
              </button>
            </th>
            <th className="px-4 py-3 text-right">
              <button
                type="button"
                onClick={() => handleSort("revenue")}
                className="inline-flex items-center hover:text-on-surface transition-colors"
              >
                Revenue
                <SortIcon active={sortKey === "revenue"} ascending={sortAsc} />
              </button>
            </th>
            <th className="px-4 py-3 text-right">
              <button
                type="button"
                onClick={() => handleSort("tables")}
                className="inline-flex items-center hover:text-on-surface transition-colors"
              >
                Tables
                <SortIcon active={sortKey === "tables"} ascending={sortAsc} />
              </button>
            </th>
          </tr>
        </thead>
        <tbody>
          {sorted.map((row, i) => {
            const rank = rankMap.get(row.name) ?? i + 1;
            const isTop = rank <= 3;
            return (
              <motion.tr
                key={row.name}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.05, duration: 0.3 }}
                className="border-b border-outline-variant/20 hover:bg-surface-container-low/50 transition-colors"
              >
                <td className="px-4 py-3">
                  <span className="inline-flex items-center gap-1.5">
                    {isTop ? (
                      <Trophy
                        className={`h-4 w-4 ${medalColors[rank] ?? ""}`}
                      />
                    ) : (
                      <span className="pl-[22px]" />
                    )}
                    <span
                      className={`font-medium ${isTop ? "text-on-surface" : "text-on-surface-muted"}`}
                    >
                      {rank}
                    </span>
                  </span>
                </td>
                <td className="px-4 py-3 font-medium text-on-surface">
                  {row.name}
                </td>
                <td
                  className={`px-4 py-3 text-right tabular-nums ${
                    row.orders === maxValues.orders
                      ? "text-primary font-semibold"
                      : "text-on-surface-muted"
                  }`}
                >
                  {row.orders}
                </td>
                <td
                  className={`px-4 py-3 text-right tabular-nums ${
                    row.revenue === maxValues.revenue
                      ? "text-primary font-semibold"
                      : "text-on-surface-muted"
                  }`}
                >
                  {formatETB.format(row.revenue)}
                </td>
                <td
                  className={`px-4 py-3 text-right tabular-nums ${
                    row.tables === maxValues.tables
                      ? "text-primary font-semibold"
                      : "text-on-surface-muted"
                  }`}
                >
                  {row.tables}
                </td>
              </motion.tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
