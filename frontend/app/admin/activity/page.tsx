"use client";

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Activity,
  ChevronLeft,
  ChevronRight,
  FilePenLine,
  LogIn,
  LogOut,
  Package,
  Plus,
  Search,
  Trash2,
} from "lucide-react";

import { useBranch } from "@/contexts/BranchContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { adminApi } from "@/lib/api/admin";
import { LoadingSpinner } from "@/components/shared/LoadingSpinner";
import EmptyState from "@/components/shared/EmptyState";
import ErrorState from "@/components/shared/ErrorState";
import { formatDateTime } from "@/lib/format";

const PAGE_SIZE = 25;

type ActionValue = "ALL" | "CREATE" | "UPDATE" | "DELETE" | "LOGIN" | "LOGOUT" | "STATUS_CHANGE";
type EntityValue =
  | "ALL"
  | "ORDER"
  | "FOOD"
  | "CATEGORY"
  | "PROMOTION"
  | "EXPENSE"
  | "INVENTORY"
  | "STAFF"
  | "BRANCH"
  | "TABLE"
  | "PURCHASE";

interface ActivityLogRow {
  id: string;
  userId: string | { id?: string; name?: string; role?: string };
  action: string;
  entityType: string;
  description: string;
  branchId?: string | { id?: string; name?: string; nameAm?: string };
  createdAt: string;
}

const ACTIONS: ActionValue[] = [
  "ALL",
  "CREATE",
  "UPDATE",
  "DELETE",
  "LOGIN",
  "LOGOUT",
  "STATUS_CHANGE",
];

const ENTITIES: EntityValue[] = [
  "ALL",
  "ORDER",
  "FOOD",
  "CATEGORY",
  "PROMOTION",
  "EXPENSE",
  "INVENTORY",
  "STAFF",
  "BRANCH",
  "TABLE",
  "PURCHASE",
];

const ENTITY_KEY: Record<string, string> = {
  ORDER: "Order",
  FOOD: "Food",
  CATEGORY: "Category",
  PROMOTION: "Promotion",
  EXPENSE: "Expense",
  INVENTORY: "Inventory",
  STAFF: "Staff",
  BRANCH: "Branch",
  TABLE: "Table",
  PURCHASE: "Purchase",
};

const ACTION_STYLES: Record<string, string> = {
  CREATE: "bg-emerald-50 text-emerald-700 border-emerald-200",
  UPDATE: "bg-sky-50 text-sky-700 border-sky-200",
  DELETE: "bg-rose-50 text-rose-600 border-rose-200",
  LOGIN: "bg-surface-container-high text-on-surface-muted border-outline-variant/50",
  LOGOUT: "bg-surface-container-high text-on-surface-muted border-outline-variant/50",
  STATUS_CHANGE: "bg-amber-50 text-amber-700 border-amber-200",
};

const ACTION_ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  CREATE: Plus,
  UPDATE: FilePenLine,
  DELETE: Trash2,
  LOGIN: LogIn,
  LOGOUT: LogOut,
  STATUS_CHANGE: Package,
};

function actorName(log: ActivityLogRow): string {
  if (typeof log.userId === "string") return "—";
  return log.userId?.name ?? "—";
}

function branchName(log: ActivityLogRow): string {
  if (typeof log.branchId === "string") return "—";
  return log.branchId?.name ?? "—";
}

function formatTime(value: string) {
  return formatDateTime(value) || "—";
}

export default function ActivityPage() {
  const { selectedBranch } = useBranch();
  const { t } = useLanguage();

  const [search, setSearch] = useState("");
  const [actionFilter, setActionFilter] = useState<ActionValue>("ALL");
  const [entityFilter, setEntityFilter] = useState<EntityValue>("ALL");
  const [page, setPage] = useState(1);

  const { data, isLoading, isError } = useQuery({
    queryKey: [
      "adminActivityLogs",
      selectedBranch?.id ?? "all",
      actionFilter,
      entityFilter,
      search.trim(),
      page,
    ],
    queryFn: () =>
      adminApi.getActivityLogs({
        branchId: selectedBranch?.id,
        action: actionFilter === "ALL" ? undefined : actionFilter,
        entityType: entityFilter === "ALL" ? undefined : entityFilter,
        search: search.trim() || undefined,
        page,
        limit: PAGE_SIZE,
      }),
  });

  const logs: ActivityLogRow[] = (data?.logs as ActivityLogRow[] | undefined) ?? [];

  const totalCount = data?.pagination?.total ?? 0;
  const totalPages = Math.max(1, data?.pagination?.pages ?? 1);

  const pageNumbers = useMemo(() => {
    const start = Math.max(1, Math.min(page - 2, totalPages - 4));
    const end = Math.min(totalPages, start + 4);
    const nums: number[] = [];
    for (let i = start; i <= end; i += 1) nums.push(i);
    return nums;
  }, [page, totalPages]);

  const resetPage = () => setPage(1);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-on-surface">
          {t("Activity Log")}
        </h1>

        <p className="text-xs text-on-surface-muted mt-1">
          {t("A full audit trail of every action taken across the menu and the business.")}
        </p>
      </div>

      <div className="bg-surface-container-lowest border border-outline-variant/50 rounded-2xl overflow-hidden">
        <div className="p-5 border-b border-outline-variant/50">
          <div className="relative w-full lg:w-80">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-on-surface-faint" />

            <input
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                resetPage();
              }}
              placeholder={t("Search description or staff name...")}
              className="w-full pl-9 pr-3 py-2.5 bg-surface-container/40 border border-outline-variant/50 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-primary/10 focus:border-primary"
            />
          </div>

          <div className="flex flex-wrap gap-2 mt-4">
            {ACTIONS.map((action) => (
              <button
                key={action}
                type="button"
                onClick={() => {
                  setActionFilter(action);
                  resetPage();
                }}
                className={`px-3 py-2 rounded-xl text-xs font-semibold ${
                  actionFilter === action
                    ? "bg-primary text-white"
                    : "bg-surface-container-lowest border border-outline-variant/50 text-on-surface-muted hover:bg-surface-container"
                }`}
              >
                {action === "ALL" ? t("All Actions") : t(action.replace(/_/g, " "))}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap gap-2 mt-3">
            {ENTITIES.map((entity) => (
              <button
                key={entity}
                type="button"
                onClick={() => {
                  setEntityFilter(entity);
                  resetPage();
                }}
                className={`px-3 py-2 rounded-xl text-xs font-semibold ${
                  entityFilter === entity
                    ? "bg-primary text-white"
                    : "bg-surface-container-lowest border border-outline-variant/50 text-on-surface-muted hover:bg-surface-container"
                }`}
              >
                {entity === "ALL" ? t("All Entities") : t(ENTITY_KEY[entity] ?? entity)}
              </button>
            ))}
          </div>
        </div>

        {isLoading && (
          <div className="flex items-center justify-center gap-2 py-16 text-sm text-on-surface-faint">
            <LoadingSpinner size="md" label="Loading activity…" />
          </div>
        )}

        {isError && !isLoading && (
          <ErrorState
            title={t("Failed to load activity")}
            description={t("Please try again in a moment.")}
            className="py-10"
          />
        )}

        {!isLoading && !isError && logs.length === 0 && (
          <EmptyState
            icon={<Activity className="w-7 h-7" />}
            title={t("No activity found")}
            description={t("Actions like creating food items, updating menus and staff changes will appear here.")}
            className="py-10"
          />
        )}

        {!isLoading && !isError && logs.length > 0 && (
          <ul className="divide-y divide-outline-variant/40">
            {logs.map((log) => {
              const Icon = ACTION_ICONS[log.action] ?? Activity;
              const style =
                ACTION_STYLES[log.action] ?? "bg-surface-container text-on-surface-muted border-outline-variant/50";

              return (
                <li key={log.id || (log as { _id?: string })._id} className="flex items-start gap-4 px-5 py-4">
                  <span
                    className={`mt-0.5 flex w-9 h-9 shrink-0 items-center justify-center rounded-xl border ${style}`}
                  >
                    <Icon className="w-4 h-4" />
                  </span>

                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-on-surface">
                      {actorName(log)}{" "}
                      <span className="font-normal text-on-surface-muted">
                        · {t(ENTITY_KEY[log.entityType] ?? log.entityType)}
                      </span>
                    </p>

                    <p className="text-xs text-on-surface-muted leading-relaxed mt-0.5">
                      {log.description}
                    </p>

                    <p className="text-[11px] text-on-surface-faint font-medium mt-1.5">
                      {formatTime(log.createdAt)}
                      <span className="mx-1.5">·</span>
                      {branchName(log)}
                    </p>
                  </div>

                  <span
                    className={`shrink-0 px-2 py-1 rounded-lg border text-[10px] font-bold uppercase tracking-wider ${style}`}
                  >
                    {log.action.replace(/_/g, " ")}
                  </span>
                </li>
              );
            })}
          </ul>
        )}

        {!isLoading && !isError && logs.length > 0 && (
          <div className="flex items-center justify-between px-5 py-3.5 border-t border-outline-variant/40">
            <p className="text-xs text-on-surface-muted">
              Showing {((page - 1) * PAGE_SIZE) + 1}–{Math.min(page * PAGE_SIZE, totalCount)} of{" "}
              {totalCount}
            </p>

            <div className="flex items-center gap-1">
              <button
                type="button"
                disabled={page === 1}
                onClick={() => setPage((value) => Math.max(1, value - 1))}
                className="p-2 rounded-lg border border-outline-variant/50 text-on-surface-muted hover:bg-surface-container disabled:opacity-40 disabled:cursor-not-allowed"
                aria-label="Previous page"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>

              {pageNumbers.map((pageNum) => (
                <button
                  key={pageNum}
                  type="button"
                  onClick={() => setPage(pageNum)}
                  className={`w-8 h-8 rounded-lg text-xs font-semibold ${
                    pageNum === page
                      ? "bg-primary text-white"
                      : "text-on-surface-muted border border-outline-variant/50 hover:bg-surface-container"
                  }`}
                >
                  {pageNum}
                </button>
              ))}

              <button
                type="button"
                disabled={page === totalPages}
                onClick={() => setPage((value) => Math.min(totalPages, value + 1))}
                className="p-2 rounded-lg border border-outline-variant/50 text-on-surface-muted hover:bg-surface-container disabled:opacity-40 disabled:cursor-not-allowed"
                aria-label="Next page"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}