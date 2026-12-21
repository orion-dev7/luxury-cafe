"use client";

import { Trophy } from "lucide-react";
import { motion } from "framer-motion";

interface TopItem {
  name: string;
  revenue: number;
  quantity: number;
  orders: number;
}

interface TopItemsListProps {
  items: TopItem[];
  className?: string;
}

function formatETB(amount: number): string {
  return new Intl.NumberFormat("en-ET", {
    style: "currency",
    currency: "ETB",
    minimumFractionDigits: 2,
  }).format(amount);
}

const containerVariants = {
  hidden: {},
  visible: {
    transition: {
      staggerChildren: 0.08,
    },
  },
};

const itemVariants = {
  hidden: { opacity: 0, x: -16 },
  visible: {
    opacity: 1,
    x: 0,
    transition: { duration: 0.35, ease: "easeOut" as const },
  },
};

function RankBadge({ rank }: { rank: number }) {
  if (rank === 1) {
    return (
      <div className="w-8 h-8 rounded-full bg-yellow-100 flex items-center justify-center shrink-0">
        <Trophy className="w-4 h-4 text-yellow-500" />
      </div>
    );
  }

  const colorMap: Record<number, string> = {
    2: "text-gray-400 bg-gray-100",
    3: "text-amber-600 bg-amber-50",
  };

  const color = colorMap[rank] ?? "text-on-surface-muted bg-surface-container-high";

  return (
    <div
      className={`w-8 h-8 rounded-full flex items-center justify-center text-sm font-bold shrink-0 bg-surface-container-high ${color}`}
    >
      {rank}
    </div>
  );
}

export default function TopItemsList({ items, className }: TopItemsListProps) {
  if (items.length === 0) {
    return (
      <div className="flex items-center justify-center py-12 text-on-surface-muted text-sm">
        No items sold today yet
      </div>
    );
  }

  const maxRevenue = Math.max(...items.map((i) => i.revenue));

  return (
    <motion.div
      variants={containerVariants}
      initial="hidden"
      animate="visible"
      className={className}
    >
      {items.map((item, index) => {
        const rank = index + 1;
        const pct = maxRevenue > 0 ? (item.revenue / maxRevenue) * 100 : 0;
        const isTop = rank === 1;

        return (
          <motion.div
            key={item.name}
            variants={itemVariants}
            whileHover={{ x: 4 }}
            className="flex items-center gap-3 py-3 border-b border-on-surface/5 last:border-b-0"
          >
            <RankBadge rank={rank} />

            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold text-on-surface truncate">
                {item.name}
              </p>
              <div className="mt-1.5 h-2 rounded-full bg-primary/10 overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-500 ${
                    isTop
                      ? "bg-gradient-to-r from-primary to-accent"
                      : "bg-primary"
                  }`}
                  style={{ width: `${pct}%` }}
                />
              </div>
            </div>

            <div className="text-right shrink-0">
              <p className="text-sm font-medium text-on-surface">
                {formatETB(item.revenue)}
              </p>
              <p className="text-xs text-on-surface-muted mt-0.5">
                {item.quantity} sold &middot; {item.orders} orders
              </p>
            </div>
          </motion.div>
        );
      })}
    </motion.div>
  );
}
