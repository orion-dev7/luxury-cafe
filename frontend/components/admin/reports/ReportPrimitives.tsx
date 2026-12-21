import { TrendingDown, TrendingUp } from "lucide-react";

import { Badge } from "@/components/shared/Badge";
import { Card } from "@/components/shared/Card";

export const CHART_COLORS = ["#0f172a", "#10b981", "#0ea5e9", "#f59e0b", "#f43f5e", "#8b5cf6", "#14b8a6", "#6366f1", "#84cc16", "#eab308"];

export function formatCurrency(value: number | undefined | null): string {
  const amount = Number(value ?? 0);
  return `${amount.toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} ETB`;
}

export function formatNumber(value: number | undefined | null): string {
  return String(Number(value ?? 0).toLocaleString());
}

export function formatCompact(value: number | undefined | null): string {
  const amount = Number(value ?? 0);
  return new Intl.NumberFormat("en", { notation: "compact", maximumFractionDigits: 1 }).format(amount);
}

export function DeltaBadge({ value, suffix = "" }: { value: number; suffix?: string }) {
  if (!value) {
    return (
      <span className="text-[10px] font-semibold text-on-surface-faint">
        No change
      </span>
    );
  }

  const isPositive = value > 0;
  const Icon = isPositive ? TrendingUp : TrendingDown;

  return (
    <Badge variant={isPositive ? "success" : "danger"} size="sm">
      <Icon className="w-3 h-3" />
      {Math.abs(value).toFixed(1)}%{suffix}
    </Badge>
  );
}

export function MetricCard({
  label,
  value,
  sub,
  delta,
  accent = "bg-primary",
}: {
  label: string;
  value: string;
  sub?: string;
  delta?: number;
  accent?: string;
}) {
  return (
    <div className="relative overflow-hidden rounded-2xl border border-outline-variant/50 p-5">
      <span className={`absolute inset-x-0 top-0 h-1 ${accent}`} />
      <p className="text-[11px] font-bold uppercase tracking-wider text-on-surface-faint">
        {label}
      </p>
      <p className="text-2xl font-bold text-on-surface tracking-tight mt-1.5">
        {value}
      </p>
      <div className="mt-1.5 flex items-center gap-2">
        {typeof delta === "number" && <DeltaBadge value={delta} />}
        {sub && <span className="text-[11px] font-medium text-on-surface-faint">{sub}</span>}
      </div>
    </div>
  );
}

export function SectionCard({
  title,
  subtitle,
  children,
  action,
  className = "",
}: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <Card className={`overflow-hidden ${className}`} padding="p-0">
      <div className="flex items-start justify-between px-5 py-4 border-b border-outline-variant/40">
        <div>
          <h3 className="text-sm font-bold text-on-surface">{title}</h3>
          {subtitle && <p className="text-[11px] font-medium text-on-surface-faint mt-0.5">{subtitle}</p>}
        </div>
        {action}
      </div>
      <div className="p-5">{children}</div>
    </Card>
  );
}