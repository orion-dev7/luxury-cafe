"use client";

import { forwardRef, type ButtonHTMLAttributes, type ReactNode } from "react";

type IconButtonVariant = "ghost" | "soft" | "outline" | "primary" | "accent" | "danger";
type IconButtonSize = "sm" | "md" | "lg";

interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  /** Required for accessibility — icon-only controls need an accessible name. */
  label: string;
  icon: ReactNode;
  variant?: IconButtonVariant;
  size?: IconButtonSize;
  badge?: ReactNode;
}

const variantStyles: Record<IconButtonVariant, string> = {
  ghost:
    "bg-transparent text-on-surface-muted hover:bg-surface-container hover:text-on-surface",
  soft: "bg-surface-container text-on-surface hover:bg-surface-container-high",
  outline:
    "border border-outline-variant bg-surface-container-lowest text-on-surface hover:bg-surface-container-low",
  primary: "bg-primary text-on-primary hover:bg-primary-light shadow-xs",
  accent: "bg-accent text-on-accent hover:bg-accent-light shadow-xs",
  danger: "bg-danger text-on-danger hover:opacity-90 shadow-xs",
};

const sizeStyles: Record<IconButtonSize, string> = {
  sm: "h-8 w-8 [&>svg]:h-4 [&>svg]:w-4",
  md: "h-10 w-10 [&>svg]:h-[18px] [&>svg]:w-[18px]",
  lg: "h-11 w-11 [&>svg]:h-5 [&>svg]:w-5",
};

const IconButton = forwardRef<HTMLButtonElement, IconButtonProps>(
  function IconButton(
    {
      label,
      icon,
      variant = "ghost",
      size = "md",
      badge,
      className = "",
      type = "button",
      ...props
    },
    ref,
  ) {
    return (
      <button
        ref={ref}
        type={type}
        aria-label={label}
        title={label}
        className={`relative inline-flex shrink-0 items-center justify-center rounded-full transition-all duration-150 active:scale-95 disabled:pointer-events-none disabled:opacity-45 ${variantStyles[variant]} ${sizeStyles[size]} ${className}`}
        {...props}
      >
        <span aria-hidden="true" className="inline-flex">
          {icon}
        </span>
        {badge}
      </button>
    );
  },
);

export default IconButton;
export type { IconButtonProps, IconButtonVariant, IconButtonSize };
