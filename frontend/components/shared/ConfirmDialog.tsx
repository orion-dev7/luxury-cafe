"use client";

import { AlertTriangle, AlertCircle, Info, Loader2 } from "lucide-react";
import Modal from "@/components/shared/Modal";
import { useLanguage } from "@/contexts/LanguageContext";

type ConfirmVariant = "danger" | "warning" | "info";

interface ConfirmDialogProps {
  isOpen: boolean;
  onClose: () => void;
  onConfirm: () => void;
  title: string;
  description?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: ConfirmVariant;
  loading?: boolean;
}

const variantConfig: Record<
  ConfirmVariant,
  { icon: typeof AlertTriangle; container: string; button: string; text: string }
> = {
  danger: {
    icon: AlertTriangle,
    container: "bg-danger-container text-on-danger-container",
    button: "bg-danger",
    text: "text-on-danger",
  },
  warning: {
    icon: AlertCircle,
    container: "bg-warning-container text-on-warning-container",
    button: "bg-warning",
    text: "text-on-warning",
  },
  info: {
    icon: Info,
    container: "bg-info-container text-on-info-container",
    button: "bg-info",
    text: "text-on-info",
  },
};

export default function ConfirmDialog({
  isOpen,
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel,
  cancelLabel,
  variant = "danger",
  loading = false,
}: ConfirmDialogProps) {
  const { t } = useLanguage();
  const resolvedConfirmLabel = confirmLabel ?? t("Confirm", "አረጋግጥ", "Mirkaneessi");
  const resolvedCancelLabel = cancelLabel ?? t("Cancel", "ሰርዝ", "Haqi");
  const { icon: Icon, container, button, text } = variantConfig[variant];

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title=""
      size="sm"
      className="max-w-sm"
    >
      <div className="flex flex-col items-center gap-4 -mt-2">
        <div
          className={`flex items-center justify-center w-12 h-12 rounded-full ${container}`}
        >
          <Icon className="w-6 h-6" aria-hidden="true" />
        </div>

        <div className="text-center">
          <h2 className="text-lg font-semibold text-on-surface">{title}</h2>
          {description && (
            <p className="mt-1 text-sm text-on-surface-muted">{description}</p>
          )}
        </div>

        <div className="flex w-full gap-3 justify-end">
          <button
            onClick={onClose}
            disabled={loading}
            className="bg-surface-container-high text-on-surface rounded-lg px-4 py-2 text-sm hover:bg-surface-container-highest transition-colors disabled:opacity-50"
          >
            {resolvedCancelLabel}
          </button>
          <button
            onClick={onConfirm}
            disabled={loading}
            className={`${button} ${text} rounded-lg px-4 py-2 text-sm font-semibold transition-colors disabled:opacity-50 inline-flex items-center gap-2`}
          >
            {loading && <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />}
            {resolvedConfirmLabel}
          </button>
        </div>
      </div>
    </Modal>
  );
}
