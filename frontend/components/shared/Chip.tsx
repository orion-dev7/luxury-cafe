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
  onRemove?: () => void;
  removeLabel?: string;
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
  neutral: "bg-surface-container-high/70 text-on-surface-muted",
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
  onRemove,
  removeLabel = "Remove",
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

  const borderClass =
    variant === "outlined"
      ? "border border-outline-variant bg-surface-container-lowest"
      : "";

  const selectedClass = selected
    ? "ring-2 ring-primary/60 ring-offset-1 ring-offset-surface"
    : "";

  const clickableClass = onClick
    ? "cursor-pointer hover:brightness-[0.97] focus-visible:outline-none"
    : "";

  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full font-semibold transition-all duration-150 ${colorClasses} ${borderClass} ${sizeStyles[size]} ${selectedClass} ${clickableClass} ${className}`}
      onClick={onClick}
      role={onClick ? "button" : undefined}
      aria-pressed={onClick ? selected : undefined}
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
          className="ml-0.5 flex h-4 w-4 items-center justify-center rounded-full hover:bg-black/10"
          onClick={(e) => {
            e.stopPropagation();
            onRemove?.();
          }}
          aria-label={removeLabel}
        >
          <X size={iconSizeStyles[size]} aria-hidden="true" />
        </button>
      )}
    </span>
  );
}
