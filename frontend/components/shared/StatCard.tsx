"use client";

import { type ReactNode } from "react";
import { TrendingUp, TrendingDown } from "lucide-react";

interface StatCardProps {
  title: string;
  value: string | number;
  icon: ReactNode;
  trend: number;
  trendLabel?: string;
  className?: string;
  loading?: boolean;
}

function StatCardSkeleton({ className }: { className?: string }) {
  return (
    <div
      className={`bg-surface-container-lowest rounded-xl border border-outline-variant/20 p-5 ${className ?? ""}`}
    >
      <div className="flex items-center gap-4">
        <div className="h-12 w-12 rounded-xl bg-primary-container/50 animate-pulse" />
        <div className="flex-1 space-y-2">
          <div className="h-3 w-24 rounded bg-outline-variant/30 animate-pulse" />
          <div className="h-7 w-16 rounded bg-outline-variant/30 animate-pulse" />
          <div className="h-3 w-20 rounded bg-outline-variant/30 animate-pulse" />
        </div>
      </div>
    </div>
  );
}

export function StatCard({
  title,
  value,
  icon,
  trend,
  trendLabel,
  className,
  loading,
}: StatCardProps) {
  if (loading) {
    return <StatCardSkeleton className={className} />;
  }

  const isPositive = trend > 0;
  const isNegative = trend < 0;

  return (
    <div
      className={`bg-surface-container-lowest rounded-xl border border-outline-variant/20 p-5 ${className ?? ""}`}
    >
      <div className="flex items-center gap-4">
        <div className="h-12 w-12 shrink-0 rounded-xl bg-primary-container/50 flex items-center justify-center text-primary">
          {icon}
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-sm text-on-surface-muted truncate">{title}</p>
          <p className="text-2xl font-bold text-on-surface">{value}</p>
          <span
            className={`inline-flex items-center gap-1 text-xs font-medium ${
              isPositive
                ? "text-success"
                : isNegative
                  ? "text-danger"
                  : "text-on-surface-muted"
            }`}
          >
            {isPositive && <TrendingUp className="h-3 w-3" />}
            {isNegative && <TrendingDown className="h-3 w-3" />}
            <span>{Math.abs(trend)}%</span>
            {trendLabel && (
              <span className="text-on-surface-muted font-normal ml-1">
                {trendLabel}
              </span>
            )}
          </span>
        </div>
      </div>
    </div>
  );
}
