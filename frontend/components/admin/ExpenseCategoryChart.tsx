"use client";

import { useQuery } from "@tanstack/react-query";
import { adminApi } from "@/lib/api/admin";
import {
  EXPENSE_CATEGORY_COLORS,
  getExpenseCategoryLabel,
} from "@/lib/expense";
import type { ExpenseCategory } from "@/types/expense";

// Local formatting helpers (no shared format module exists on this repo).
function formatCurrency(value: number) {
  return `${value.toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} ETB`;
}

interface ExpenseCategoryChartProps {
  branchId?: string;
  limit?: number;
}

export function ExpenseCategoryChart({
  branchId,
  limit = 6,
}: ExpenseCategoryChartProps) {
  const { data: summary, isLoading } = useQuery({
    queryKey: ["adminExpenseSummary", branchId],
    queryFn: () => adminApi.getExpenseSummary(branchId),
    enabled: true,
  });

  if (isLoading || !summary) {
    return (
      <div className="bg-surface-container-lowest border border-outline-variant/50 rounded-2xl p-5 animate-pulse">
        <div className="flex flex-col gap-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-6 rounded bg-surface-container-high" />
          ))}
        </div>
      </div>
    );
  }

  const rows = summary.byCategory.slice(0, limit);
  const maxAmount = Math.max(...rows.map((row) => row.amount), 1);

  return (
    <div className="bg-surface-container-lowest border border-outline-variant/50 rounded-2xl p-5">
      <p className="text-[10px] uppercase tracking-wider font-bold text-on-surface-faint">
        Expenses by Category
      </p>

      <div className="flex flex-col gap-3.5 mt-4">
        {rows.map((row) => {
          const category = row.category as ExpenseCategory;

          return (
            <div key={category}>
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-on-surface">
                  {getExpenseCategoryLabel(category)}
                </p>

                <p className="text-xs font-bold text-on-surface">
                  {formatCurrency(row.amount)}
                </p>
              </div>

              <div className="mt-1.5 h-2.5 bg-surface-container-high rounded-full overflow-hidden">
                <div
                  className="h-full rounded-full"
                  style={{
                    width: `${(row.amount / maxAmount) * 100}%`,
                    backgroundColor: EXPENSE_CATEGORY_COLORS[category],
                  }}
                />
              </div>
            </div>
          );
        })}

        {rows.length === 0 && (
          <p className="text-sm text-on-surface-muted font-semibold">
            No expenses recorded this month yet.
          </p>
        )}
      </div>
    </div>
  );
}
