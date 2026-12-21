export type ExpenseCategory =
  | "RENT"
  | "UTILITIES"
  | "SALARIES"
  | "MARKETING"
  | "MAINTENANCE"
  | "SUPPLIES"
  | "OTHER";

export interface Expense {
  id: string;
  branchId: string;
  category: ExpenseCategory;
  description: string;
  amount: number;
  date: string;
  recordedBy?: string | { _id: string; name: string };
  receiptUrl?: string;
}

export interface ExpenseSummary {
  thisMonthTotal: number;
  thisMonthCount: number;
  lastMonthTotal: number;
  changePercent: number | null;
  byCategory: {
    category: ExpenseCategory;
    amount: number;
  }[];
}
