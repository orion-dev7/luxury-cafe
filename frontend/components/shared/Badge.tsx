"use client";

import { type ReactNode } from "react";

type BadgeVariant =
  | "success"
  | "warning"
  | "danger"
  | "info"
  | "primary"
  | "accent"
  | "neutral";

type BadgeSize = "sm" | "md" | "lg";

interface BadgeProps {
  variant?: BadgeVariant;
  size?: BadgeSize;
  dot?: boolean;
  className?: string;
  children: ReactNode;
}

const variantStyles: Record<BadgeVariant, { badge: string; dot: string }> = {
  success: {
    badge: "bg-success-container text-on-success-container",
    dot: "bg-success",
  },
  warning: {
    badge: "bg-warning-container text-on-warning-container",
    dot: "bg-warning",
  },
  danger: {
    badge: "bg-danger-container text-on-danger-container",
    dot: "bg-danger",
  },
  info: {
    badge: "bg-info-container text-on-info-container",
    dot: "bg-info",
  },
  primary: {
    badge: "bg-primary-container text-on-primary-container",
    dot: "bg-primary",
  },
  accent: {
    badge: "bg-accent-container text-on-accent-container",
    dot: "bg-accent",
  },
  neutral: {
    badge: "bg-surface-container-high text-on-surface-muted",
    dot: "bg-on-surface-muted",
  },
};

const sizeStyles: Record<BadgeSize, string> = {
  sm: "px-2 py-0.5 text-[10px]",
  md: "px-2.5 py-1 text-xs",
  lg: "px-3 py-1 text-sm",
};

export function Badge({
  variant = "neutral",
  size = "md",
  dot = false,
  className = "",
  children,
}: BadgeProps) {
  const styles = variantStyles[variant];

  return (
    <span
      className={`rounded-full font-medium inline-flex items-center gap-1.5 ${styles.badge} ${sizeStyles[size]} ${className}`}
    >
      {dot && (
        <span
          className={`shrink-0 rounded-full ${styles.dot}`}
          style={{ width: 6, height: 6 }}
          aria-hidden="true"
        />
      )}
      {children}
    </span>
  );
}
