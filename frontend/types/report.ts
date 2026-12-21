export interface ReportSalesPoint {
  label: string;
  sales: number;
}

export interface ReportDailyPoint {
  date: string;
  label?: string;
  revenue: number;
  orders: number;
}

export interface ReportTopFood {
  foodId?: string;
  name: string;
  orders: number;
  revenue: number;
  quantity?: number;
  category?: string;
}

export interface ReportExpensePoint {
  category: string;
  amount: number;
}

export interface ReportExpenseTrendPoint {
  date: string;
  amount: number;
}

export interface ReportInventoryUsage {
  item: string;
  used: number;
  unit: string;
}

export interface ReportPaymentMethod {
  method: string;
  count: number;
  amount: number;
}

export interface ReportOrderTypeSplit {
  type: string;
  count: number;
  revenue: number;
}

export interface ReportStaffPerformance {
  waiterId?: string;
  name: string;
  role?: string;
  orders: number;
  revenue: number;
  tips?: number;
  avgTicket?: number;
}

export interface ReportCategoryPerformance {
  category: string;
  revenue: number;
  orders: number;
}

export interface ReportZeroSaleItem {
  foodId: string;
  name: string;
  category: string;
}

export interface RestaurantReport {
  periodLabel: string;
  period: "TODAY" | "WEEK" | "MONTH";

  totalSales: number;
  totalOrders: number;
  avgTicket: number;
  avgTicketChange: number;
  totalSalesChange: number;
  totalOrdersChange: number;
  previousPeriodSales: number;
  previousPeriodOrders: number;

  totalExpenses: number;
  foodCost: number;
  wasteCost: number;
  estimatedProfit: number;
  profitMargin: number;

  salesTrend: ReportSalesPoint[];
  dailyRevenue: ReportDailyPoint[];
  topFoods: ReportTopFood[];
  zeroSalesItems: ReportZeroSaleItem[];
  categoryRevenue: ReportCategoryPerformance[];
  paymentBreakdown: ReportPaymentMethod[];
  orderTypeSplit: ReportOrderTypeSplit[];
  staffPerformance: ReportStaffPerformance[];
  expensesByCategory: ReportExpensePoint[];
  expenseTrend: ReportExpenseTrendPoint[];
  inventoryUsage: ReportInventoryUsage[];
}

export interface TodayReport {
  periodLabel: string;
  date: string;
  revenue: number;
  orderCount: number;
  avgTicket: number;
  revenueChange: number;
  orderCountChange: number;
  avgTicketChange: number;
  lastWeekRevenue: number;
  lastWeekOrderCount: number;
  totalExpenses: number;
  estimatedProfit: number;
  hourlyRevenue: ReportSalesPoint[];
  topItems: ReportTopFood[];
  paymentBreakdown: ReportPaymentMethod[];
  orderTypeSplit: ReportOrderTypeSplit[];
  staffPerformance: ReportStaffPerformance[];
  guestsServed: number;
}