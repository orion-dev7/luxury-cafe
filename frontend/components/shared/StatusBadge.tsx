"use client";

import { type ReactNode } from "react";
import type { StatusTone } from "@/lib/labels";

type StatusBadgeSize = "sm" | "md" | "lg";

interface StatusBadgeProps {
  tone: StatusTone;
  children: ReactNode;
  size?: StatusBadgeSize;
  dot?: boolean;
  pulse?: boolean;
  icon?: ReactNode;
  className?: string;
}

const toneStyles: Record<StatusTone, { badge: string; dot: string }> = {
  neutral: {
    badge: "bg-surface-container-high text-on-surface-muted ring-outline-variant",
    dot: "bg-on-surface-faint",
  },
  info: {
    badge: "bg-info-container text-on-info-container ring-info/20",
    dot: "bg-info",
  },
  warning: {
    badge: "bg-warning-container text-on-warning-container ring-warning/25",
    dot: "bg-warning",
  },
  success: {
    badge: "bg-success-container text-on-success-container ring-success/20",
    dot: "bg-success",
  },
  danger: {
    badge: "bg-danger-container text-on-danger-container ring-danger/20",
    dot: "bg-danger",
  },
};

const sizeStyles: Record<StatusBadgeSize, string> = {
  sm: "h-5 px-2 text-[11px] gap-1",
  md: "h-6 px-2.5 text-xs gap-1.5",
  lg: "h-7 px-3 text-[13px] gap-1.5",
};

/**
 * Unified status pill for order, payment and Verify.ET states.
 * Colors come exclusively from semantic tones (see lib/labels.ts).
 */
export default function StatusBadge({
  tone,
  children,
  size = "md",
  dot = true,
  pulse = false,
  icon,
  className = "",
}: StatusBadgeProps) {
  const styles = toneStyles[tone];
  return (
    <span
      className={`inline-flex shrink-0 items-center rounded-full font-semibold whitespace-nowrap ring-1 ring-inset ${styles.badge} ${sizeStyles[size]} ${className}`}
    >
      {icon ? (
        <span className="shrink-0" aria-hidden="true">
          {icon}
        </span>
      ) : (
        dot && (
          <span
            className={`h-1.5 w-1.5 shrink-0 rounded-full ${styles.dot} ${
              pulse ? "animate-pulse" : ""
            }`}
            aria-hidden="true"
          />
        )
      )}
      {children}
    </span>
  );
}

export type { StatusBadgeProps, StatusBadgeSize };
