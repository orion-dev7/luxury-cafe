"use client";

import { useMemo, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  BadgeDollarSign,
  Plus,
  Receipt,
  Search,
  Trash2,
  Wallet,
  Loader2,
} from "lucide-react";

import { useBranch } from "@/contexts/BranchContext";
import { adminApi } from "@/lib/api/admin";
import { Expense, ExpenseCategory } from "@/types/expense";
import { EXPENSE_CATEGORIES, getExpenseCategoryLabel } from "@/lib/expense";
import ExportButton, { type ExportAction } from "@/components/admin/ExportButton";
import { toCSV, downloadCSV, dateStamp } from "@/lib/export/csv";
import { printSelector } from "@/lib/export/pdf";
import { LoadingSpinner } from "@/components/shared/LoadingSpinner";
import EmptyState from "@/components/shared/EmptyState";

type CategoryFilter = "ALL" | ExpenseCategory;

function formatCurrency(value: number) {
  return `${value.toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} ETB`;
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat("en", {
    dateStyle: "medium",
  }).format(new Date(value));
}

function recordedByName(expense: Expense) {
  const recordedBy = expense.recordedBy;
  if (!recordedBy) return "—";
  if (typeof recordedBy === "string") return recordedBy;
  return recordedBy.name ?? "—";
}

export default function ExpensesPage() {
  const { selectedBranch } = useBranch();
  const queryClient = useQueryClient();

  const [search, setSearch] = useState("");
  const [category, setCategory] = useState<CategoryFilter>("ALL");
  const [selectedExpense, setSelectedExpense] = useState<Expense | null>(null);

  const [showForm, setShowForm] = useState(false);
  const [formCategory, setFormCategory] = useState<ExpenseCategory>("OTHER");
  const [formAmount, setFormAmount] = useState("");
  const [formDescription, setFormDescription] = useState("");
  const [formDate, setFormDate] = useState("");

  const { data: expenses = [], isLoading } = useQuery({
    queryKey: ["adminExpenses", selectedBranch?.id],
    queryFn: () => adminApi.getExpenses(selectedBranch?.id),
  });

  const createMutation = useMutation({
    mutationFn: adminApi.createExpense,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["adminExpenses"] });
      queryClient.invalidateQueries({ queryKey: ["adminReports"] });
      setShowForm(false);
      setFormAmount("");
      setFormDescription("");
      setFormDate("");
    },
  });

  const deleteMutation = useMutation({
    mutationFn: adminApi.deleteExpense,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["adminExpenses"] });
      queryClient.invalidateQueries({ queryKey: ["adminReports"] });
      setSelectedExpense(null);
    },
  });

  const branchExpenses = useMemo(() => {
    if (!selectedBranch?.id) {
      return expenses;
    }

    return expenses.filter((expense) => expense.branchId === selectedBranch.id);
  }, [expenses, selectedBranch]);

  const filteredExpenses = useMemo(() => {
    const normalized = search.trim().toLowerCase();

    return branchExpenses.filter((expense) => {
      const matchesSearch =
        !normalized ||
        expense.description?.toLowerCase().includes(normalized) ||
        recordedByName(expense).toLowerCase().includes(normalized) ||
        getExpenseCategoryLabel(expense.category)
          .toLowerCase()
          .includes(normalized);

      const matchesCategory =
        category === "ALL" || expense.category === category;

      return matchesSearch && matchesCategory;
    });
  }, [branchExpenses, search, category]);

  const summary = useMemo(() => {
    const total = branchExpenses.reduce(
      (sum, expense) => sum + expense.amount,
      0,
    );

    const byCategory = branchExpenses.reduce<Record<string, number>>(
      (accumulator, expense) => {
        accumulator[expense.category] =
          (accumulator[expense.category] || 0) + expense.amount;

        return accumulator;
      },
      {},
    );

    return {
      total,
      categories: Object.entries(byCategory)
        .map(([key, amount]) => ({
          category: key as ExpenseCategory,
          amount,
        }))
        .sort((a, b) => b.amount - a.amount),
    };
  }, [branchExpenses]);

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const amount = parseFloat(formAmount);
    if (!formDescription.trim() || Number.isNaN(amount) || amount <= 0) return;

    createMutation.mutate({
      category: formCategory,
      amount,
      description: formDescription.trim(),
      date: formDate || undefined,
    });
  };

  const handleExport = async (action: ExportAction) => {
    const rows = filteredExpenses.map((expense) => ({
      Description: expense.description,
      Category: getExpenseCategoryLabel(expense.category),
      "Amount (ETB)": expense.amount.toFixed(2),
      Date: formatDate(expense.date),
      "Recorded By": recordedByName(expense),
    }));

    if (action === "csv") {
      downloadCSV(`expenses-${dateStamp()}.csv`, toCSV(rows));
    } else if (action === "print") {
      await printSelector("#expenses-table-print", `Expenses · ${filteredExpenses.length} records`);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-on-surface">
            Expenses
          </h1>

          <p className="text-xs text-on-surface-muted mt-1">
            Record and monitor the money spent on running the restaurant.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <ExportButton onExport={handleExport} allowPdf={false} label="Export" />
          <button
            type="button"
            onClick={() => setShowForm((value) => !value)}
            className="inline-flex items-center gap-2 px-4 py-2.5 bg-primary text-white rounded-xl text-xs font-semibold hover:bg-primary transition-all"
          >
            {showForm ? <Receipt className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
            <span>{showForm ? "Close Form" : "New Expense"}</span>
          </button>
        </div>
      </div>

      {showForm && (
        <form
          onSubmit={handleCreate}
          className="bg-surface-container-lowest border border-outline-variant/50 rounded-2xl p-5 space-y-4"
        >
          <div>
            <h2 className="font-bold text-on-surface text-sm">New Expense</h2>
            <p className="text-xs text-on-surface-muted mt-0.5">
              Record a new operating expense for {selectedBranch?.name ?? "the branch"}.
            </p>
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <div>
              <label className="block text-[10px] uppercase tracking-wider font-bold text-on-surface-faint mb-1.5">
                Category
              </label>
              <select
                value={formCategory}
                onChange={(event) => setFormCategory(event.target.value as ExpenseCategory)}
                className="w-full px-3 py-2.5 bg-surface-container/40 border border-outline-variant/50 rounded-xl text-xs font-medium text-on-surface focus:outline-none focus:ring-2 focus:ring-primary/10 focus:border-primary"
              >
                {EXPENSE_CATEGORIES.map((value) => (
                  <option key={value} value={value}>
                    {getExpenseCategoryLabel(value)}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[10px] uppercase tracking-wider font-bold text-on-surface-faint mb-1.5">
                Amount (ETB)
              </label>
              <input
                type="number"
                min="0.01"
                step="0.01"
                value={formAmount}
                onChange={(event) => setFormAmount(event.target.value)}
                placeholder="e.g. 1500.00"
                className="w-full px-3 py-2.5 bg-surface-container/40 border border-outline-variant/50 rounded-xl text-xs font-medium text-on-surface placeholder:text-on-surface-faint focus:outline-none focus:ring-2 focus:ring-primary/10 focus:border-primary"
              />
            </div>

            <div>
              <label className="block text-[10px] uppercase tracking-wider font-bold text-on-surface-faint mb-1.5">
                Description
              </label>
              <input
                type="text"
                value={formDescription}
                onChange={(event) => setFormDescription(event.target.value)}
                placeholder="e.g. Electricity bill for June"
                className="w-full px-3 py-2.5 bg-surface-container/40 border border-outline-variant/50 rounded-xl text-xs font-medium text-on-surface placeholder:text-on-surface-faint focus:outline-none focus:ring-2 focus:ring-primary/10 focus:border-primary"
              />
            </div>

            <div>
              <label className="block text-[10px] uppercase tracking-wider font-bold text-on-surface-faint mb-1.5">
                Date
              </label>
              <input
                type="date"
                value={formDate}
                onChange={(event) => setFormDate(event.target.value)}
                className="w-full px-3 py-2.5 bg-surface-container/40 border border-outline-variant/50 rounded-xl text-xs font-medium text-on-surface focus:outline-none focus:ring-2 focus:ring-primary/10 focus:border-primary"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-3">
            {createMutation.isError && (
              <p className="text-xs font-semibold text-red-600">
                Failed to create expense. Please try again.
              </p>
            )}

            <button
              type="submit"
              disabled={
                createMutation.isPending ||
                !formDescription.trim() ||
                !(parseFloat(formAmount) > 0)
              }
              className="inline-flex items-center gap-2 px-4 py-2.5 bg-primary text-white rounded-xl text-xs font-semibold hover:bg-primary disabled:opacity-50 disabled:cursor-not-allowed transition-all"
            >
              {createMutation.isPending ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Plus className="w-4 h-4" />
              )}
              <span>Save Expense</span>
            </button>
          </div>
        </form>
      )}

      <div className="bg-surface-container-lowest border border-outline-variant/50 rounded-2xl px-5 py-4">
        <p className="text-[10px] uppercase tracking-wider font-bold text-on-surface-faint">
          Viewing
        </p>

        <p className="text-sm font-semibold text-on-surface mt-1">
          {selectedBranch?.name ?? "All Branches"}
        </p>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-3 gap-4">
        <div className="bg-surface-container-lowest border border-outline-variant/50 rounded-2xl p-5">
          <div className="flex items-center justify-between">
            <p className="text-xs text-on-surface-muted">Total Expenses</p>

            <div className="w-9 h-9 rounded-xl bg-red-50 flex items-center justify-center">
              <BadgeDollarSign className="w-4 h-4 text-red-600" />
            </div>
          </div>

          <p className="text-2xl font-bold text-on-surface mt-3">
            {formatCurrency(summary.total)}
          </p>
        </div>

        <div className="bg-surface-container-lowest border border-outline-variant/50 rounded-2xl p-5">
          <div className="flex items-center justify-between">
            <p className="text-xs text-on-surface-muted">Expense Records</p>

            <div className="w-9 h-9 rounded-xl bg-surface-container-high flex items-center justify-center">
              <Receipt className="w-4 h-4 text-on-surface-muted" />
            </div>
          </div>

          <p className="text-2xl font-bold text-on-surface mt-3">
            {branchExpenses.length}
          </p>
        </div>

        <div className="bg-surface-container-lowest border border-outline-variant/50 rounded-2xl p-5">
          <div className="flex items-center justify-between">
            <p className="text-xs text-on-surface-muted">Highest Category</p>

            <div className="w-9 h-9 rounded-xl bg-amber-50 flex items-center justify-center">
              <Wallet className="w-4 h-4 text-amber-600" />
            </div>
          </div>

          <p className="text-sm font-bold text-on-surface mt-3">
            {summary.categories[0]
              ? getExpenseCategoryLabel(summary.categories[0].category)
              : "—"}
          </p>

          <p className="text-xs text-on-surface-muted mt-1">
            {summary.categories[0]
              ? formatCurrency(summary.categories[0].amount)
              : ""}
          </p>
        </div>
      </div>

      <section id="expenses-table-print" className="bg-surface-container-lowest border border-outline-variant/50 rounded-2xl overflow-hidden">
        <div className="p-5 border-b border-outline-variant/50">
          <div className="flex flex-col lg:flex-row gap-3 lg:items-center lg:justify-between">
            <div>
              <h2 className="font-bold text-on-surface">Expense Records</h2>

              <p className="text-xs text-on-surface-muted mt-1">
                Review restaurant operating expenses.
              </p>
            </div>

            <div className="relative w-full lg:w-80">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-on-surface-faint" />

              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Search expenses..."
                className="w-full pl-9 pr-3 py-2.5 bg-surface-container/40 border border-outline-variant/50 rounded-xl text-xs focus:outline-none focus:ring-2 focus:ring-primary/10 focus:border-primary"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-2 mt-4">
            <button
              type="button"
              onClick={() => setCategory("ALL")}
              className={`px-3 py-2 rounded-xl text-xs font-semibold ${
                category === "ALL"
                  ? "bg-primary text-white"
                  : "bg-surface-container-lowest border border-outline-variant/50 text-on-surface-muted hover:bg-surface-container"
              }`}
            >
              All
            </button>

            {EXPENSE_CATEGORIES.map((value) => (
              <button
                key={value}
                type="button"
                onClick={() => setCategory(value)}
                className={`px-3 py-2 rounded-xl text-xs font-semibold ${
                  category === value
                    ? "bg-primary text-white"
                    : "bg-surface-container-lowest border border-outline-variant/50 text-on-surface-muted hover:bg-surface-container"
                }`}
              >
                {getExpenseCategoryLabel(value)}
              </button>
            ))}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs mobile-cards">
            <thead className="bg-surface-container border-b border-outline-variant/50">
              <tr>
                <th className="p-4 font-semibold text-on-surface-muted">
                  Description
                </th>

                <th className="p-4 font-semibold text-on-surface-muted">Category</th>

                <th className="p-4 font-semibold text-on-surface-muted">Amount</th>

                <th className="p-4 font-semibold text-on-surface-muted">Date</th>

                <th className="p-4 font-semibold text-on-surface-muted">
                  Recorded By
                </th>
              </tr>
            </thead>

            <tbody className="divide-y divide-outline-variant/40">
              {isLoading && (
                <tr>
                  <td colSpan={5} className="p-12 text-center">
                    <LoadingSpinner size="md" label="Loading expenses…" className="mx-auto" />
                    <p className="text-sm font-semibold text-on-surface-muted mt-3">
                      Loading expenses...
                    </p>
                  </td>
                </tr>
              )}

              {!isLoading &&
                filteredExpenses.map((expense) => (
                  <tr
                    key={expense.id}
                    onClick={() => setSelectedExpense(expense)}
                    className="hover:bg-surface-container/50 transition-colors cursor-pointer"
                  >
                    <td className="p-4 font-semibold text-on-surface" data-label="Description">
                      {expense.description}
                    </td>

                    <td className="p-4 text-on-surface-muted" data-label="Category">
                      {getExpenseCategoryLabel(expense.category)}
                    </td>

                    <td className="p-4 font-bold text-on-surface" data-label="Amount">
                      {formatCurrency(expense.amount)}
                    </td>

                    <td className="p-4 text-on-surface-muted" data-label="Date">
                      {formatDate(expense.date)}
                    </td>

                    <td className="p-4 text-on-surface-muted" data-label="Recorded By">
                      {recordedByName(expense)}
                    </td>
                  </tr>
                ))}

              {!isLoading && filteredExpenses.length === 0 && (
                <tr>
                  <td colSpan={5} className="p-6 text-center">
                    <EmptyState
                      icon={<Receipt className="w-7 h-7" />}
                      title="No expenses found"
                      description="Try changing your search or category, or record a new expense."
                    />
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {selectedExpense && (
        <div className="modal-backdrop fixed inset-0 z-50 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="modal-card bg-surface-container-lowest rounded-2xl border border-outline-variant/50 shadow-xl max-w-md w-full p-6">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-[10px] uppercase tracking-wider text-on-surface-faint font-bold">
                  Expense
                </p>

                <h2 className="text-lg font-bold text-on-surface mt-1">
                  {selectedExpense.description}
                </h2>
              </div>

              <button
                type="button"
                onClick={() => setSelectedExpense(null)}
                className="text-on-surface-faint hover:text-on-surface text-xl"
              >
                ×
              </button>
            </div>

            <div className="mt-5 space-y-3 text-sm">
              <div className="flex justify-between">
                <span className="text-on-surface-muted">Category</span>
                <span className="font-semibold">
                  {getExpenseCategoryLabel(selectedExpense.category)}
                </span>
              </div>

              <div className="flex justify-between">
                <span className="text-on-surface-muted">Amount</span>
                <span className="font-bold">
                  {formatCurrency(selectedExpense.amount)}
                </span>
              </div>

              <div className="flex justify-between">
                <span className="text-on-surface-muted">Date</span>
                <span className="font-semibold">
                  {formatDate(selectedExpense.date)}
                </span>
              </div>

              <div className="flex justify-between">
                <span className="text-on-surface-muted">Recorded By</span>
                <span className="font-semibold">
                  {recordedByName(selectedExpense)}
                </span>
              </div>
            </div>

            <button
              type="button"
              disabled={deleteMutation.isPending}
              onClick={() => deleteMutation.mutate(selectedExpense.id)}
              className="mt-6 w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-red-50 text-red-700 rounded-xl text-xs font-semibold hover:bg-red-100 disabled:opacity-50 transition-all"
            >
              {deleteMutation.isPending ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Trash2 className="w-4 h-4" />
              )}
              <span>Delete Expense</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}