"use client";

import { Check, MapPin, Store } from "lucide-react";

import type { PublicBranch } from "@/types";
import { useLanguage } from "@/contexts/LanguageContext";
import Modal from "@/components/shared/Modal";
import Button from "@/components/shared/Button";

interface BranchChooserModalProps {
  isOpen: boolean;
  onClose: () => void;
  branches: PublicBranch[];
  currentBranchId?: string;
  title: string;
  description?: string;
  cancelLabel: string;
  onSelect: (branch: PublicBranch) => void;
}

/**
 * Centered branch chooser used when an online visitor opens the root menu
 * (after a short delay) and when they change branch at checkout.
 */
export default function BranchChooserModal({
  isOpen,
  onClose,
  branches,
  currentBranchId,
  title,
  description,
  cancelLabel,
  onSelect,
}: BranchChooserModalProps) {
  const { t } = useLanguage();

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={title}
      description={description}
      size="sm"
      closeLabel={t("Close", "ዝጋ", "Cufi")}
    >
      {branches.length === 0 ? (
        <p className="py-4 text-center text-sm text-on-surface-muted" role="status">
          {t("Loading branches…", "ቅርንጫፎችን በመጫን ላይ…", "Dameewwan fe'aa jira…")}
        </p>
      ) : (
        <div className="space-y-2">
          {branches.map((branch) => {
            const isCurrent = branch.id === currentBranchId;
            const isClosed = branch.isOpen === false;
            const notAccepting =
              !isClosed && branch.isAcceptingOrders === false;
            const statusLabel = isClosed
              ? t("Closed", "ተዘግቷል", "Cufameera")
              : notAccepting
                ? t(
                    "Not accepting orders",
                    "ትዕዛዝ አይቀበልም",
                    "Ajaja Hin Fudhatu",
                  )
                : t("Open now", "አሁን ክፍት", "Amma Banameera");

            return (
              <button
                key={branch.id}
                type="button"
                onClick={() => onSelect(branch)}
                aria-current={isCurrent ? "true" : undefined}
                className={`flex min-h-11 w-full items-start gap-3 rounded-xl border px-3.5 py-3 text-left transition-colors ${
                  isCurrent
                    ? "border-primary bg-primary-container/50"
                    : "border-outline-variant/70 bg-surface-container-lowest hover:border-primary/50 hover:bg-surface-container-low"
                }`}
              >
                <span
                  className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${
                    isClosed
                      ? "bg-danger"
                      : notAccepting
                        ? "bg-warning"
                        : "bg-success"
                  }`}
                  aria-hidden="true"
                />
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span className="truncate font-display text-base font-semibold text-on-surface">
                      {t(branch.name, branch.nameAm, branch.nameOm)}
                    </span>
                    {isCurrent && (
                      <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-semibold text-primary">
                        {t("Selected", "ተመርጧል", "Filatameera")}
                      </span>
                    )}
                  </span>
                  {branch.address && (
                    <span className="mt-0.5 flex items-center gap-1 truncate text-xs text-on-surface-muted">
                      <MapPin
                        className="h-3 w-3 shrink-0"
                        aria-hidden="true"
                      />
                      <span className="truncate">{branch.address}</span>
                    </span>
                  )}
                  <span className="mt-0.5 block text-[11px] text-on-surface-muted">
                    {statusLabel}
                    {branch.deliveryEnabled
                      ? ` · ${t("Delivery", "ማድረስ", "Geessuu")}`
                      : ""}
                  </span>
                </span>
                {isCurrent ? (
                  <Check
                    className="mt-0.5 h-4 w-4 shrink-0 text-primary"
                    aria-hidden="true"
                  />
                ) : (
                  <Store
                    className="mt-0.5 h-4 w-4 shrink-0 text-on-surface-faint"
                    aria-hidden="true"
                  />
                )}
              </button>
            );
          })}
        </div>
      )}

      <div className="mt-4">
        <Button
          variant="outline"
          fullWidth
          className="min-h-11"
          onClick={onClose}
        >
          {cancelLabel}
        </Button>
      </div>
    </Modal>
  );
}
