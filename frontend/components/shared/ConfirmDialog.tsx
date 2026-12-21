"use client";

import { AlertTriangle, AlertCircle, Info, Loader2 } from "lucide-react";
import Modal from "@/components/shared/Modal";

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
  { icon: typeof AlertTriangle; container: string; button: string }
> = {
  danger: {
    icon: AlertTriangle,
    container: "bg-danger-container",
    button: "bg-danger",
  },
  warning: {
    icon: AlertCircle,
    container: "bg-warning-container",
    button: "bg-warning",
  },
  info: {
    icon: Info,
    container: "bg-info-container",
    button: "bg-info",
  },
};

export default function ConfirmDialog({
  isOpen,
  onClose,
  onConfirm,
  title,
  description,
  confirmLabel = "Confirm",
  cancelLabel = "Cancel",
  variant = "danger",
  loading = false,
}: ConfirmDialogProps) {
  const { icon: Icon, container, button } = variantConfig[variant];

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
          <Icon className="w-6 h-6" />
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
            {cancelLabel}
          </button>
          <button
            onClick={onConfirm}
            disabled={loading}
            className={`${button} text-white rounded-lg px-4 py-2 text-sm font-semibold transition-colors disabled:opacity-50 inline-flex items-center gap-2`}
          >
            {loading && <Loader2 className="w-4 h-4 animate-spin" />}
            {confirmLabel}
          </button>
        </div>
      </div>
    </Modal>
  );
}
