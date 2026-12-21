"use client";

import { motion, type Variants } from "framer-motion";
import { AlertTriangle, AlertCircle, CheckCircle, Package } from "lucide-react";

interface LowStockItem {
  name: string;
  currentQuantity: number;
  minQuantity: number;
  unit: string;
}

interface LowStockAlertsProps {
  items: LowStockItem[];
  className?: string;
}

type Severity = "CRITICAL" | "LOW" | "WARNING";

function getSeverity(item: LowStockItem): Severity {
  if (item.currentQuantity === 0) return "CRITICAL";
  if (item.currentQuantity <= item.minQuantity * 0.5) return "LOW";
  return "WARNING";
}

const SEVERITY_STYLES: Record<
  Severity,
  {
    bg: string;
    border: string;
    bar: string;
    dot: string;
    icon: typeof AlertTriangle;
    label: string;
  }
> = {
  CRITICAL: {
    bg: "bg-red-50",
    border: "border-red-200/60",
    bar: "bg-red-500",
    dot: "bg-red-500",
    icon: AlertCircle,
    label: "Critical",
  },
  LOW: {
    bg: "bg-amber-50",
    border: "border-amber-200/60",
    bar: "bg-amber-500",
    dot: "bg-amber-500",
    icon: AlertTriangle,
    label: "Low",
  },
  WARNING: {
    bg: "bg-yellow-50",
    border: "border-yellow-200/60",
    bar: "bg-yellow-500",
    dot: "bg-yellow-500",
    icon: AlertTriangle,
    label: "Warning",
  },
};

const containerVariants: Variants = {
  hidden: {},
  visible: {
    transition: { staggerChildren: 0.08 },
  },
};

const itemVariants: Variants = {
  hidden: { opacity: 0, y: 12 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.35, ease: "easeOut" } },
};

export function LowStockAlerts({ items, className }: LowStockAlertsProps) {
  if (items.length === 0) {
    return (
      <div
        className={`flex flex-col items-center justify-center gap-3 rounded-xl border border-outline-variant/40 bg-surface-container-lowest p-8 text-center ${
          className ?? ""
        }`}
      >
        <CheckCircle className="h-10 w-10 text-emerald-500" />
        <p className="text-sm font-semibold text-on-surface-muted">
          All items are well stocked
        </p>
      </div>
    );
  }

  return (
    <motion.div
      variants={containerVariants}
      initial="hidden"
      animate="visible"
      className={`flex flex-col gap-3 ${className ?? ""}`}
    >
      {items.map((item) => {
        const severity = getSeverity(item);
        const style = SEVERITY_STYLES[severity];
        const Icon = style.icon;
        const percent =
          item.minQuantity > 0
            ? Math.min((item.currentQuantity / item.minQuantity) * 100, 100)
            : 0;

        return (
          <motion.div
            key={item.name}
            variants={itemVariants}
            className={`flex items-start gap-3 rounded-xl border p-3 ${style.bg} ${style.border}`}
          >
            <div className="mt-0.5 shrink-0">
              <Icon className="h-5 w-5 text-on-surface-muted" />
            </div>

            <div className="flex-1 min-w-0 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span className={`w-2 h-2 shrink-0 rounded-full ${style.dot}`} />
                  <span className="text-sm font-semibold text-on-surface truncate">
                    {item.name}
                  </span>
                </div>
                <span className="shrink-0 rounded-full bg-surface-container-lowest/60 px-2 py-0.5 text-[10px] font-semibold text-on-surface-muted">
                  {style.label}
                </span>
              </div>

              <div className="flex items-center justify-between text-xs text-on-surface-muted">
                <div className="flex items-center gap-1">
                  <Package className="h-3.5 w-3.5 text-on-surface-faint" />
                  <span>
                    {item.currentQuantity} / {item.minQuantity} {item.unit}
                  </span>
                </div>
              </div>

              <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-container-lowest/60">
                <motion.div
                  className={`h-full rounded-full ${style.bar}`}
                  initial={{ width: 0 }}
                  animate={{ width: `${percent}%` }}
                  transition={{ duration: 0.6, ease: "easeOut", delay: 0.15 }}
                />
              </div>
            </div>
          </motion.div>
        );
      })}
    </motion.div>
  );
}
