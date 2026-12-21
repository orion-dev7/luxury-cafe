import { ExpenseCategory } from "@/types/expense";

const EXPENSE_CATEGORY_LABELS: Record<ExpenseCategory, string> = {
  RENT: "Rent",
  UTILITIES: "Utilities",
  SALARIES: "Salaries",
  MARKETING: "Marketing",
  MAINTENANCE: "Maintenance",
  SUPPLIES: "Supplies",
  OTHER: "Other",
};

export function getExpenseCategoryLabel(category: ExpenseCategory | string) {
  return EXPENSE_CATEGORY_LABELS[category as ExpenseCategory] ?? category;
}

export const EXPENSE_CATEGORIES: ExpenseCategory[] = [
  "RENT",
  "UTILITIES",
  "SALARIES",
  "MARKETING",
  "MAINTENANCE",
  "SUPPLIES",
  "OTHER",
];

export const EXPENSE_CATEGORY_COLORS: Record<ExpenseCategory, string> = {
  RENT: "#f43f5e",
  UTILITIES: "#0ea5e9",
  SALARIES: "#8b5cf6",
  MARKETING: "#f59e0b",
  MAINTENANCE: "#10b981",
  SUPPLIES: "#6366f1",
  OTHER: "#64748b",
};
