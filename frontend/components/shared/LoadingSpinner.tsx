"use client";

import { useLanguage } from "@/contexts/LanguageContext";

type SpinnerSize = "sm" | "md" | "lg";

interface LoadingSpinnerProps {
  size?: SpinnerSize;
  label?: string;
  className?: string;
}

const sizeStyles: Record<SpinnerSize, string> = {
  sm: "w-4 h-4",
  md: "w-8 h-8",
  lg: "w-12 h-12",
};

export function LoadingSpinner({
  size = "md",
  label,
  className = "",
}: LoadingSpinnerProps) {
  const { t } = useLanguage();
  const ariaLabel = label ?? t("Loading", "በመጫን ላይ", "Fe'aa jira");

  return (
    <div className={`inline-flex items-center justify-center ${className}`}>
      <svg
        className={`text-primary ${sizeStyles[size]}`}
        viewBox="0 0 24 24"
        fill="none"
        role="status"
        aria-label={ariaLabel}
        style={{ animation: "spin 1s linear infinite" }}
      >
        <circle
          cx="12"
          cy="12"
          r="10"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinecap="round"
        />
        <path
          d="M12 2a10 10 0 019.5 6.8"
          stroke="currentColor"
          strokeWidth="2.5"
          strokeLinecap="round"
        />
      </svg>
      {label && <span className="sr-only">{label}</span>}
      <style>{`@keyframes spin { to { transform: rotate(360deg) } }`}</style>
    </div>
  );
}

interface PageLoaderProps {
  label?: string;
  className?: string;
}

export function PageLoader({ label, className = "" }: PageLoaderProps) {
  const { t } = useLanguage();
  const resolvedLabel = label ?? t("Loading…", "በመጫን ላይ…", "Fe'aa jira…");

  return (
    <div
      className={`flex min-h-screen items-center justify-center ${className}`}
    >
      <LoadingSpinner size="lg" label={resolvedLabel} />
    </div>
  );
}

export type { LoadingSpinnerProps, PageLoaderProps, SpinnerSize };
