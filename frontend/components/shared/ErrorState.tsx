"use client";

import { useEffect } from "react";
import { AlertTriangle } from "lucide-react";

import { useLanguage } from "@/contexts/LanguageContext";
import Button from "./Button";

interface ErrorStateProps {
  title: string;
  description?: string;
  error?: Error & { digest?: string };
  onRetry?: () => void;
  className?: string;
}

export default function ErrorState({
  title,
  description,
  error,
  onRetry,
  className,
}: ErrorStateProps) {
  const { t } = useLanguage();

  useEffect(() => {
    if (error) console.error(title, error);
  }, [title, error]);

  return (
    <div
      className={`flex flex-col items-center py-12 px-6 text-center ${className ?? ""}`}
    >
      <div className="flex h-16 w-16 items-center justify-center rounded-full bg-danger-container text-on-danger-container mb-4">
        <AlertTriangle className="h-7 w-7" />
      </div>

      <h3 className="text-lg font-semibold text-on-surface">{title}</h3>

      <p className="mt-1 max-w-sm text-center text-sm text-on-surface-muted">
        {description ||
          error?.message ||
          t(
            "Something went wrong. Please try again.",
            "የሆነ ስህተት ተከስቷል። እባክዎ እንደገና ይሞክሩ።",
            "Dogoggorri tokko uumameera. Maaloo irra deebi'aa yaalaa.",
          )}
      </p>

      {onRetry && (
        <Button variant="primary" onClick={onRetry} className="mt-4">
          {t("Try Again", "እንደገና ሞክር", "Irra Deebi'i Yaali")}
        </Button>
      )}
    </div>
  );
}
