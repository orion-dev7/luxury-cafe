"use client";

import { useState } from "react";
import dynamic from "next/dynamic";
import {
  BadgeDollarSign,
  BarChart3,
  CreditCard,
  LineChart,
  Pizza,
  Users,
} from "lucide-react";

import { Tabs, Tab } from "@/components/shared/Tabs";
import { PageLoader } from "@/components/shared/LoadingSpinner";

const TodaySummary = dynamic(
  () =>
    import("@/components/admin/reports/TodaySummary").then(
      (mod) => mod.TodaySummary,
    ),
  {
    loading: () => <PageLoader label="Loading report…" className="min-h-64" />,
  },
);
const SalesReport = dynamic(
  () =>
    import("@/components/admin/reports/SalesReport").then(
      (mod) => mod.SalesReport,
    ),
  {
    loading: () => <PageLoader label="Loading report…" className="min-h-64" />,
  },
);
const MenuPerformance = dynamic(
  () =>
    import("@/components/admin/reports/MenuPerformance").then(
      (mod) => mod.MenuPerformance,
    ),
  {
    loading: () => <PageLoader label="Loading report…" className="min-h-64" />,
  },
);
const WaiterPerformanceTable = dynamic(
  () =>
    import("@/components/admin/reports/WaiterPerformanceTable").then(
      (mod) => mod.WaiterPerformanceTable,
    ),
  {
    loading: () => <PageLoader label="Loading report…" className="min-h-64" />,
  },
);
const CashierReport = dynamic(
  () =>
    import("@/components/admin/reports/CashierReport").then(
      (mod) => mod.CashierReport,
    ),
  {
    loading: () => <PageLoader label="Loading report…" className="min-h-64" />,
  },
);
const ExpenseReport = dynamic(
  () =>
    import("@/components/admin/reports/ExpenseReport").then(
      (mod) => mod.ExpenseReport,
    ),
  {
    loading: () => <PageLoader label="Loading report…" className="min-h-64" />,
  },
);

type TabKey =
  | "today"
  | "sales"
  | "menu"
  | "waiters"
  | "cashier"
  | "expenses";

export default function ReportsPage() {
  const [activeTab, setActiveTab] = useState<TabKey>("today");

  return (
    <div className="space-y-5">
      {/* Hub header */}
      <div>
        <h1 className="text-2xl font-bold text-on-surface tracking-tight">
          Reports & Analytics
        </h1>
        <p className="text-xs text-on-surface-muted font-medium mt-1">
          Transform raw data into actionable insights.
        </p>
      </div>

      {/* Report type tabs */}
      <Tabs value={activeTab} onChange={(v) => setActiveTab(v as TabKey)}>
        <Tab value="today" label="Today's Summary" icon={<LineChart className="w-3.5 h-3.5" />} />
        <Tab value="sales" label="Sales" icon={<BarChart3 className="w-3.5 h-3.5" />} />
        <Tab value="menu" label="Menu" icon={<Pizza className="w-3.5 h-3.5" />} />
        <Tab value="waiters" label="Waiters" icon={<Users className="w-3.5 h-3.5" />} />
        <Tab value="cashier" label="Cashier" icon={<CreditCard className="w-3.5 h-3.5" />} />
        <Tab value="expenses" label="Expenses" icon={<BadgeDollarSign className="w-3.5 h-3.5" />} />
      </Tabs>

      {/* Active report */}
      <div key={activeTab} className="page-enter">
        {activeTab === "today" ? (
          <TodaySummary />
        ) : activeTab === "sales" ? (
          <SalesReport />
        ) : activeTab === "menu" ? (
          <MenuPerformance />
        ) : activeTab === "waiters" ? (
          <WaiterPerformanceTable />
        ) : activeTab === "cashier" ? (
          <CashierReport />
        ) : (
          <ExpenseReport />
        )}
      </div>
    </div>
  );
}