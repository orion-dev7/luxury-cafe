"use client";

import { type ReactNode } from "react";
import { X } from "lucide-react";

type ChipVariant = "filled" | "outlined" | "soft";

type ChipColor =
  | "primary"
  | "success"
  | "warning"
  | "danger"
  | "info"
  | "neutral";

type ChipSize = "sm" | "md" | "lg";

interface ChipProps {
  variant?: ChipVariant;
  color?: ChipColor;
  size?: ChipSize;
  icon?: ReactNode;
  removable?: boolean;
  selected?: boolean;
  onClick?: () => void;
  className?: string;
  children: ReactNode;
}

const filledStyles: Record<ChipColor, string> = {
  primary: "bg-primary text-on-primary",
  success: "bg-success text-on-success",
  warning: "bg-warning text-on-warning",
  danger: "bg-danger text-on-danger",
  info: "bg-info text-on-info",
  neutral: "bg-surface-container-high text-on-surface",
};

const outlinedStyles: Record<ChipColor, string> = {
  primary: "border-primary/30 text-primary",
  success: "border-success/30 text-success",
  warning: "border-warning/30 text-warning",
  danger: "border-danger/30 text-danger",
  info: "border-info/30 text-info",
  neutral: "border-outline/30 text-on-surface-muted",
};

const softStyles: Record<ChipColor, string> = {
  primary: "bg-primary-container text-on-primary-container",
  success: "bg-success-container text-on-success-container",
  warning: "bg-warning-container text-on-warning-container",
  danger: "bg-danger-container text-on-danger-container",
  info: "bg-info-container text-on-info-container",
  neutral: "bg-surface-container text-on-surface-muted",
};

const sizeStyles: Record<ChipSize, string> = {
  sm: "h-6 text-[10px] px-2",
  md: "h-7 text-xs px-2.5",
  lg: "h-8 text-sm px-3",
};

const iconSizeStyles: Record<ChipSize, number> = {
  sm: 12,
  md: 14,
  lg: 14,
};

export function Chip({
  variant = "soft",
  color = "neutral",
  size = "md",
  icon,
  removable = false,
  selected = false,
  onClick,
  className = "",
  children,
}: ChipProps) {
  const variantMap: Record<ChipVariant, Record<ChipColor, string>> = {
    filled: filledStyles,
    outlined: outlinedStyles,
    soft: softStyles,
  };

  const colorClasses = variantMap[variant][color];

  const borderClass = variant === "outlined" ? "border border-current/30 bg-transparent" : "";

  const selectedClass = selected ? "ring-2 ring-primary/50" : "";

  const clickableClass = onClick ? "cursor-pointer hover:opacity-80" : "";

  return (
    <span
      className={`rounded-full font-medium inline-flex items-center gap-1 transition-all ${colorClasses} ${borderClass} ${sizeStyles[size]} ${selectedClass} ${clickableClass} ${className}`}
      onClick={onClick}
      role={onClick ? "button" : undefined}
      tabIndex={onClick ? 0 : undefined}
      onKeyDown={
        onClick
          ? (e) => {
              if (e.key === "Enter" || e.key === " ") {
                e.preventDefault();
                onClick();
              }
            }
          : undefined
      }
    >
      {icon && (
        <span className="shrink-0" aria-hidden="true">
          {icon}
        </span>
      )}
      {children}
      {removable && (
        <button
          type="button"
          className="ml-0.5 hover:bg-black/10 rounded-full w-4 h-4 flex items-center justify-center"
          onClick={(e) => {
            e.stopPropagation();
          }}
          aria-label="Remove"
        >
          <X size={iconSizeStyles[size]} />
        </button>
      )}
    </span>
  );
}
