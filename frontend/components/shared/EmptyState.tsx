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
  className?: string;
  illustration?: boolean;
}

export default function EmptyState({
  icon,
  title,
  description,
  action,
  className,
  illustration = false,
}: EmptyStateProps) {
  return (
    <div
      className={`flex flex-col items-center py-12 px-6 ${className ?? ""}`}
    >
      <div
        className={`relative mb-6 flex items-center justify-center ${
          illustration ? "h-36 w-36" : "rounded-full bg-surface-container-high"
        }`}
      >
        {illustration && (
          <>
            <div className="absolute inset-0 -rotate-6 rounded-[2rem] bg-gradient-to-br from-primary/15 to-primary/5" />
            <div className="absolute inset-3 rotate-3 rounded-[1.5rem] border-2 border-dashed border-primary/20" />
            <div className="absolute inset-6 rounded-full bg-gradient-to-br from-primary/20 to-primary/10" />
          </>
        )}
        <div
          className={`relative flex h-16 w-16 items-center justify-center text-on-surface-muted ${
            illustration ? "text-primary" : ""
          }`}
        >
          {icon}
        </div>
      </div>

      <h3 className="text-lg font-semibold text-on-surface">{title}</h3>

      {description && (
        <p className="mt-1 max-w-sm text-center text-sm text-on-surface-muted">
          {description}
        </p>
      )}

      {action && (
        <button
          type="button"
          onClick={action.onClick}
          className="mt-4 rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-on-primary transition hover:opacity-90"
        >
          {action.label}
        </button>
      )}
    </div>
  );
}