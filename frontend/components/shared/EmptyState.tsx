"use client";

import { ReactNode } from "react";

interface EmptyStateAction {
  label: string;
  onClick: () => void;
}

interface EmptyStateProps {
  icon: ReactNode;
  title: string;
  description?: string;
  action?: EmptyStateAction;
  /** Optional secondary action (e.g. Clear filters). */
  secondaryAction?: EmptyStateAction;
  /** Optional retry handler — shows a Retry button when provided. */
  onRetry?: () => void;
  retryLabel?: string;
  className?: string;
  illustration?: boolean;
  compact?: boolean;
}

export default function EmptyState({
  icon,
  title,
  description,
  action,
  secondaryAction,
  onRetry,
  retryLabel = "Try again",
  className,
  illustration = false,
  compact = false,
}: EmptyStateProps) {
  return (
    <div
      className={`flex flex-col items-center px-6 ${
        compact ? "py-8" : "py-14"
      } ${className ?? ""}`}
    >
      <div
        className={`relative mb-5 flex items-center justify-center ${
          illustration
            ? "h-32 w-32"
            : compact
              ? "h-14 w-14 rounded-full bg-surface-container-high"
              : "h-16 w-16 rounded-full bg-surface-container-high"
        }`}
      >
        {illustration && (
          <>
            <div className="absolute inset-0 -rotate-6 rounded-[1.75rem] bg-gradient-to-br from-primary/15 to-accent/5" />
            <div className="absolute inset-3 rotate-3 rounded-[1.25rem] border border-dashed border-primary/25" />
          </>
        )}
        <div
          className={`relative flex items-center justify-center text-on-surface-muted ${
            illustration ? "text-primary" : ""
          }`}
        >
          {icon}
        </div>
      </div>

      <h3 className="font-display text-lg font-semibold text-on-surface">
        {title}
      </h3>

      {description && (
        <p className="mt-1.5 max-w-sm text-center text-sm leading-relaxed text-on-surface-muted">
          {description}
        </p>
      )}

      {(action || secondaryAction || onRetry) && (
        <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
          {action && (
            <button
              type="button"
              onClick={action.onClick}
              className="h-10 rounded-xl bg-primary px-4 text-sm font-semibold text-on-primary shadow-xs transition hover:bg-primary-light active:scale-[0.985]"
            >
              {action.label}
            </button>
          )}
          {onRetry && (
            <button
              type="button"
              onClick={onRetry}
              className="h-10 rounded-xl border border-outline-variant bg-surface-container-lowest px-4 text-sm font-semibold text-on-surface transition hover:bg-surface-container-low"
            >
              {retryLabel}
            </button>
          )}
          {secondaryAction && (
            <button
              type="button"
              onClick={secondaryAction.onClick}
              className="h-10 rounded-xl px-4 text-sm font-semibold text-on-surface-muted transition hover:bg-surface-container hover:text-on-surface"
            >
              {secondaryAction.label}
            </button>
          )}
        </div>
      )}
    </div>
  );
}