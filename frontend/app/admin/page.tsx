"use client";

import { useQuery } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { adminApi } from "@/lib/api/admin";
import { useBranch } from "@/contexts/BranchContext";
import {
  TrendingUp,
  TrendingDown,
  DollarSign,
  ShoppingBag,
  Receipt,
  LayoutGrid,
  Clock,
  AlertTriangle,
  Utensils,
  ArrowRight,
  Users,
  Calendar,
  Sparkles,
  Trophy,
  ThumbsDown,
} from "lucide-react";

import AnimatedCounter from "@/components/admin/AnimatedCounter";
import RevenueChart from "@/components/admin/RevenueChart";
import LiveOrderFeed from "@/components/admin/LiveOrderFeed";
import TopItemsList from "@/components/admin/TopItemsList";
import { LowStockAlerts } from "@/components/admin/LowStockAlerts";
import StaffPerformanceTable from "@/components/admin/StaffPerformanceTable";
import { ConsolidatedStats } from "@/components/admin/ConsolidatedStats";
import { BranchComparisonCard, type BranchComparisonData } from "@/components/admin/BranchComparisonCard";
import { LoadingSpinner } from "@/components/shared/LoadingSpinner";

const containerVariants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: { staggerChildren: 0.08, delayChildren: 0.1 },
  },
};

const itemVariants = {
  hidden: { opacity: 0, y: 20 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { type: "spring" as const, stiffness: 300, damping: 30 },
  },
};

function getGreeting() {
  const h = new Date().getHours();
  if (h < 12) return "Good morning";
  if (h < 17) return "Good afternoon";
  return "Good evening";
}

function formatDate() {
  return new Date().toLocaleDateString("en-US", {
    weekday: "long",
    month: "short",
    day: "numeric",
  });
}

function formatETB(amount: number) {
  return `ETB ${amount.toLocaleString("en-US")}`;
}

interface StatCardProps {
  title: string;
  value: number;
  prefix?: string;
  suffix?: string;
  change?: number;
  changeLabel?: string;
  icon: React.ReactNode;
  iconBg: string;
  decimals?: number;
}

function StatCard({
  title,
  value,
  prefix,
  suffix,
  change,
  changeLabel,
  icon,
  iconBg,
  decimals,
}: StatCardProps) {
  const isPositive = change !== undefined && change >= 0;
  return (
    <motion.div
      variants={itemVariants}
      className="bg-surface-container-lowest rounded-2xl border border-outline-variant/20 p-5 flex flex-col justify-between hover:shadow-md transition-shadow duration-200"
    >
      <div className="flex items-center justify-between">
        <span className="text-xs font-semibold text-on-surface-muted uppercase tracking-wider">
          {title}
        </span>
        <div className={`p-2.5 rounded-xl ${iconBg}`}>{icon}</div>
      </div>

      <div className="mt-4">
        <div
          className="flex items-baseline gap-1.5"
          style={{ fontVariantNumeric: "tabular-nums" }}
        >
          {prefix && (
            <span className="text-sm font-semibold text-on-surface-muted">
              {prefix}
            </span>
          )}
          <AnimatedCounter
            value={value}
            decimals={decimals}
            className="text-3xl font-bold text-on-surface tracking-tight"
          />
          {suffix && (
            <span className="text-sm font-medium text-on-surface-muted">
              {suffix}
            </span>
          )}
        </div>

        {change !== undefined && (
          <div className="flex items-center gap-1 mt-2.5">
            {isPositive ? (
              <TrendingUp className="w-3.5 h-3.5 text-success" />
            ) : (
              <TrendingDown className="w-3.5 h-3.5 text-danger" />
            )}
            <span
              className={`text-xs font-bold ${isPositive ? "text-success" : "text-danger"}`}
            >
              {isPositive ? "+" : ""}
              {change}%
            </span>
            <span className="text-[11px] font-medium text-on-surface-faint">
              {changeLabel || "vs yesterday"}
            </span>
          </div>
        )}
      </div>
    </motion.div>
  );
}

export default function AdminDashboardPage() {
  const router = useRouter();
  const { selectedBranch } =
    useBranch();

  const branchId = selectedBranch?.id;

  const { data: dashboard } = useQuery({
    queryKey: ["adminDashboard", branchId],
    queryFn: () => adminApi.getDashboard(branchId),
    refetchInterval: 30000, // refresh every 30s
    staleTime: 15000,
  });

  const { data: consolidated, isLoading: consolidatedLoading } = useQuery({
    queryKey: ["branchStats"],
    queryFn: adminApi.getBranchStats,
    refetchInterval: 30000,
    staleTime: 15000,
    enabled: !branchId,
  });

  const d = dashboard?.data;

  const occupiedPct =
    d && d.tables.total > 0
      ? Math.round((d.tables.occupied / d.tables.total) * 100)
      : 0;

  const branchName = selectedBranch?.name || "All Branches";

  return (
    <div className="space-y-6">
      {/* ─── Header ─── */}
      <motion.div
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4 }}
        className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4"
      >
        <div>
          <div className="flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-accent" />
            <h1 className="text-2xl font-bold text-on-surface">
              {getGreeting()}
            </h1>
          </div>
          <p className="text-sm text-on-surface-muted mt-0.5 flex items-center gap-2">
            <Calendar className="w-3.5 h-3.5" />
            {formatDate()}
            <span className="text-outline-variant">·</span>
            <span className="font-medium text-on-surface">
              {branchName}
            </span>
          </p>
        </div>
      </motion.div>

      {!branchId ? (
        /* ─── CONSOLIDATED "ALL BRANCHES" VIEW (OWNER) ─── */
        <>
          {consolidatedLoading && !consolidated ? (
            <div className="flex items-center justify-center py-20 text-on-surface-faint">
              <LoadingSpinner size="md" label="Gathering branch data…" className="mr-2" />
              <span className="text-sm font-medium">Gathering branch data…</span>
            </div>
          ) : consolidated ? (
            <>
              <ConsolidatedStats
                branchCount={consolidated.branchCount}
                todayRevenue={consolidated.today.revenue}
                todayOrders={consolidated.today.orderCount}
                best={consolidated.best}
                worst={consolidated.worst}
                totalLowStock={consolidated.totalLowStock}
              />

              {/* Best / Worst banner */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {consolidated.best && (
                  <div className="bg-gradient-to-br from-success to-success/90 rounded-2xl p-5 text-white flex items-center gap-4">
                    <Trophy className="w-8 h-8 shrink-0" />
                    <div>
                      <p className="text-[11px] font-bold uppercase tracking-wider text-white/75">
                        Top Branch Today
                      </p>
                      <p className="text-lg font-black">{consolidated.best.name}</p>
                      <p className="text-sm text-white/85">
                        {`ETB ${consolidated.best.revenue.toLocaleString()}`} · {consolidated.best.orderCount} orders
                      </p>
                    </div>
                  </div>
                )}
                {consolidated.worst && (
                  <div className="bg-gradient-to-br from-warning to-warning/90 rounded-2xl p-5 text-white flex items-center gap-4">
                    <ThumbsDown className="w-8 h-8 shrink-0" />
                    <div>
                      <p className="text-[11px] font-bold uppercase tracking-wider text-white/75">
                        Needs Attention
                      </p>
                      <p className="text-lg font-black">{consolidated.worst.name}</p>
                      <p className="text-sm text-white/85">
                        {`ETB ${consolidated.worst.revenue.toLocaleString()}`} today
                      </p>
                    </div>
                  </div>
                )}
              </div>

              {/* Branch comparison cards */}
              <div>
                <h2 className="text-sm font-bold text-on-surface mb-3">
                  Branch Performance Today
                </h2>
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                  {consolidated.branches
                    .slice()
                    .sort((a, b) => b.revenue - a.revenue)
                    .map((branch: BranchComparisonData) => (
                      <BranchComparisonCard
                        key={branch.id}
                        branch={branch}
                        isBest={consolidated.best?.id === branch.id}
                        isWorst={
                          consolidated.branches.length > 1 &&
                          consolidated.best?.id !== branch.id &&
                          consolidated.worst?.id === branch.id
                        }
                      />
                    ))}
                </div>
              </div>
            </>
          ) : null}
        </>
      ) : (
        <> 
      {/* ─── Top Stats Row ─── */}
      <motion.div
        variants={containerVariants}
        initial="hidden"
        animate="visible"
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4"
      >
        <StatCard
          title="Today's Revenue"
          value={d?.today?.revenue || 0}
          prefix="ETB"
          change={d?.today?.revenueChange}
          icon={<DollarSign className="w-5 h-5 text-primary" />}
          iconBg="bg-primary-container/50"
        />
        <StatCard
          title="Orders Today"
          value={d?.today?.orderCount || 0}
          change={
            d?.today?.orderCountChange !== undefined
              ? d.today.orderCountChange
              : undefined
          }
          changeLabel={
            d?.today?.orderCountChange !== undefined
              ? `${d.today.orderCountChange >= 0 ? "+" : ""}${d.today.orderCountChange} vs yesterday`
              : "vs yesterday"
          }
          icon={<ShoppingBag className="w-5 h-5 text-accent" />}
          iconBg="bg-accent-container/50"
        />
        <StatCard
          title="Avg Ticket"
          value={d?.today?.avgTicket || 0}
          prefix="ETB"
          change={d?.today?.avgTicketChange}
          icon={<Receipt className="w-5 h-5 text-info" />}
          iconBg="bg-info-container/50"
        />
        <StatCard
          title="Tables Occupied"
          value={d?.tables?.occupied || 0}
          suffix={`/ ${d?.tables?.total || 0}`}
          icon={<LayoutGrid className="w-5 h-5 text-warning" />}
          iconBg="bg-warning-container/50"
        />
      </motion.div>

      {/* ─── Table Occupancy Bar ─── */}
      <motion.div
        initial={{ opacity: 0, scaleX: 0 }}
        animate={{ opacity: 1, scaleX: 1 }}
        transition={{ delay: 0.4, duration: 0.5, ease: "easeOut" }}
        style={{ transformOrigin: "left" }}
        className="bg-surface-container-lowest rounded-2xl border border-outline-variant/20 p-4"
      >
        <div className="flex items-center justify-between mb-2">
          <span className="text-xs font-semibold text-on-surface-muted uppercase tracking-wider">
            Table Occupancy
          </span>
          <span className="text-xs font-bold text-primary">
            {occupiedPct}%
          </span>
        </div>
        <div className="w-full h-3 bg-surface-container-high rounded-full overflow-hidden">
          <motion.div
            initial={{ width: 0 }}
            animate={{ width: `${occupiedPct}%` }}
            transition={{ delay: 0.6, duration: 0.8, ease: "easeOut" }}
            className="h-full rounded-full bg-gradient-to-r from-primary to-accent"
          />
        </div>
        <div className="flex items-center gap-4 mt-2 text-[11px] text-on-surface-faint">
          <span className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-success" /> Available:{" "}
            {d?.tables?.available || 0}
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-primary" /> Occupied:{" "}
            {d?.tables?.occupied || 0}
          </span>
          <span className="flex items-center gap-1.5">
            <span className="w-2 h-2 rounded-full bg-accent" /> Reserved:{" "}
            {d?.tables?.reserved || 0}
          </span>
        </div>
      </motion.div>

      {/* ─── Revenue Chart + Live Orders ─── */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.3 }}
          className="lg:col-span-2 bg-surface-container-lowest rounded-2xl border border-outline-variant/20 p-6"
        >
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-sm font-bold text-on-surface">
                Revenue Today
              </h2>
              <p className="text-xs text-on-surface-muted mt-0.5">
                Hourly breakdown · {d?.today?.orderCount || 0} orders
              </p>
            </div>
            <div className="text-right">
              <p className="text-lg font-bold text-on-surface">
                {formatETB(d?.today?.revenue || 0)}
              </p>
              <p className="text-[11px] text-on-surface-faint">
                Week: {formatETB(d?.week?.revenue || 0)}
              </p>
            </div>
          </div>
          <RevenueChart data={d?.hourlyRevenue || []} />
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.4 }}
          className="bg-surface-container-lowest rounded-2xl border border-outline-variant/20 p-6 flex flex-col"
        >
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-sm font-bold text-on-surface">
                Live Orders
              </h2>
              <p className="text-xs text-on-surface-muted mt-0.5">
                {d?.openOrders || 0} active
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              <span className="relative flex h-2.5 w-2.5">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-success opacity-75" />
                <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-success" />
              </span>
              <span className="text-[11px] font-semibold text-success">
                LIVE
              </span>
            </div>
          </div>
          <div className="flex-1 min-h-0">
            <LiveOrderFeed orders={d?.activeOrders || []} />
          </div>
        </motion.div>
      </div>

      {/* ─── Top Items + Staff Performance ─── */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.5 }}
          className="bg-surface-container-lowest rounded-2xl border border-outline-variant/20 p-6"
        >
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-sm font-bold text-on-surface">
                Top Selling Items
              </h2>
              <p className="text-xs text-on-surface-muted mt-0.5">
                Today&apos;s best performers
              </p>
            </div>
            <Utensils className="w-4 h-4 text-on-surface-faint" />
          </div>
          <TopItemsList items={d?.topItems || []} />
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.6 }}
          className="bg-surface-container-lowest rounded-2xl border border-outline-variant/20 p-6"
        >
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-sm font-bold text-on-surface">
                Staff Performance
              </h2>
              <p className="text-xs text-on-surface-muted mt-0.5">
                Today&apos;s leaderboard
              </p>
            </div>
            <Users className="w-4 h-4 text-on-surface-faint" />
          </div>
          <StaffPerformanceTable data={d?.waiterPerformance || []} />
        </motion.div>
      </div>

      {/* ─── Low Stock + Quick Actions ─── */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.7 }}
          className="lg:col-span-2 bg-surface-container-lowest rounded-2xl border border-outline-variant/20 p-6"
        >
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-warning" />
              <h2 className="text-sm font-bold text-on-surface">
                Low Stock Alerts
              </h2>
            </div>
            <button
              onClick={() => router.push("/admin/inventory")}
              className="text-xs font-semibold text-primary hover:underline flex items-center gap-1"
            >
              View Inventory
              <ArrowRight className="w-3 h-3" />
            </button>
          </div>
          <LowStockAlerts items={d?.lowStock || []} />
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.8 }}
          className="bg-gradient-to-br from-primary to-primary-light rounded-2xl p-6 text-white flex flex-col justify-between"
        >
          <div className="space-y-3">
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-surface-container-lowest/15 text-[10px] font-semibold">
              <Clock className="w-3 h-3" />
              Pending Requests
            </div>
            <p className="text-5xl font-bold">
              {d?.pendingRequests || 0}
            </p>
            <p className="text-white/70 text-sm">
              {d?.pendingRequestSummary
                ?.map((r) => `${r.count}× ${r.type.replace("_", " ").toLowerCase()}`)
                .join(", ") || "No pending requests"}
            </p>
          </div>

          <button
            onClick={() => router.push("/admin/tables")}
            className="w-full mt-6 inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-surface-container-lowest text-primary text-sm font-bold hover:bg-surface-container-lowest/90 transition-colors"
          >
            Manage Tables
            <ArrowRight className="w-4 h-4" />
          </button>
        </motion.div>
      </div>
      </>
      )}
    </div>
  );
}
