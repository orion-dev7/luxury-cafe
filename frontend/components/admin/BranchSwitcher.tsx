"use client";

import { useEffect, useRef, useState } from "react";
import { Building2, ChevronDown, CheckCircle2, Layers } from "lucide-react";
import { useBranch } from "@/contexts/BranchContext";
import { useLanguage } from "@/contexts/LanguageContext";

interface BranchSwitcherProps {
  /** Where to render the switcher. "sidebar" is desktop, "mobile" is the top bar. */
  variant?: "sidebar" | "mobile";
}

export function BranchSwitcher({ variant = "sidebar" }: BranchSwitcherProps) {
  const {
    branches,
    selectedBranch,
    setSelectedBranch,
    canSwitchBranch,
    showAllBranchesOption,
  } = useBranch();
  const { t } = useLanguage();
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    };
    if (open) {
      document.addEventListener("mousedown", handleClickOutside);
      return () => document.removeEventListener("mousedown", handleClickOutside);
    }
  }, [open]);

  useEffect(() => {
    const handleEsc = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", handleEsc);
    return () => window.removeEventListener("keydown", handleEsc);
  }, []);

  if (!canSwitchBranch) {
    return (
      <div className="flex min-h-11 items-center gap-2 rounded-xl border border-outline-variant bg-surface-container px-3 py-2 text-xs font-semibold text-on-surface">
        <Building2 className="w-4 h-4 text-on-surface-faint" />
        <span className="truncate">
          {selectedBranch
            ? t(
                selectedBranch.name,
                selectedBranch.nameAm,
                selectedBranch.nameOm,
              )
            : t("Branch", "ቅርንጫፍ", "Damee")}
        </span>
      </div>
    );
  }

  const currentLabel = selectedBranch
    ? t(selectedBranch.name, selectedBranch.nameAm, selectedBranch.nameOm)
    : t("All Branches", "ሁሉም ቅርንጫፎች", "Dameewwan Hunda");

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((current) => !current)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`${t("Switch branch", "ቅርንጫፍ ቀይር", "Damee Jijjiiri")}: ${currentLabel}`}
        className={`flex w-full items-center justify-between gap-2 rounded-xl border border-outline-variant text-xs font-semibold text-on-surface transition-all hover:border-outline hover:bg-surface-container-lowest focus:outline-none focus:ring-2 focus:ring-primary/10 ${
          variant === "mobile"
            ? "h-11 w-11 justify-center bg-surface-container px-0 min-[400px]:w-auto min-[400px]:max-w-[9.5rem] min-[400px]:justify-between min-[400px]:px-2.5"
            : "min-h-11 bg-surface-container px-3 py-2"
        }`}
      >
        {selectedBranch ? (
          <Building2 className="w-4 h-4 text-on-surface-faint shrink-0" />
        ) : (
          <Layers className="w-4 h-4 text-on-surface-faint shrink-0" />
        )}
        <span
          className={`truncate text-left ${
            variant === "mobile"
              ? "hidden min-[400px]:block min-[400px]:flex-1"
              : "flex-1"
          }`}
        >
          {currentLabel}
        </span>
        <ChevronDown
          className={`h-3.5 w-3.5 shrink-0 text-on-surface-faint transition-transform ${
            open ? "rotate-180" : ""
          } ${variant === "mobile" ? "hidden min-[400px]:block" : ""}`}
        />
      </button>

      {open && (
        <div
          role="listbox"
          className={`z-50 overflow-hidden rounded-2xl border border-outline-variant bg-surface-container-lowest shadow-xl shadow-black/10 ${
            variant === "mobile"
              ? "fixed left-3 right-3 top-[4.5rem] w-auto md:absolute md:left-0 md:right-auto md:top-full md:mt-2 md:w-72"
              : "absolute left-0 mt-2 w-72"
          }`}
        >
          <div className="px-4 py-3 border-b border-outline-variant/40">
            <span className="text-[11px] font-bold uppercase tracking-wider text-on-surface-faint">
              {showAllBranchesOption ? t("Branches", "ቅርንጫፎች", "Dameewwan") : t("Active Branch", "ንቁ ቅርንጫፍ", "Damee Socho'aa")}
            </span>
          </div>

          <div className="max-h-72 overflow-y-auto">
            {showAllBranchesOption && (
              <button
                type="button"
                role="option"
                aria-selected={!selectedBranch}
                onClick={() => {
                  setSelectedBranch("");
                  setOpen(false);
                }}
                className={`w-full text-left px-4 py-3 flex items-center gap-3 hover:bg-surface-container transition-colors ${
                  !selectedBranch ? "bg-primary-container/40" : ""
                }`}
              >
                <span className="w-8 h-8 rounded-lg bg-primary text-on-primary flex items-center justify-center shrink-0">
                  <Layers className="w-4 h-4" />
                </span>
                <span className="flex-1 min-w-0">
                  <span className="block text-sm font-bold text-on-surface truncate">
                    {t("All Branches", "ሁሉም ቅርንጫፎች", "Dameewwan Hunda")}
                  </span>
                  <span className="block text-[11px] text-on-surface-faint">
                    {t("Consolidated view", "የተዋሃደ እይታ", "Ilaalcha walitti qabame")}
                  </span>
                </span>
                {!selectedBranch && (
                  <CheckCircle2 className="w-4 h-4 text-primary shrink-0" />
                )}
              </button>
            )}

            <div className="border-t border-outline-variant/40">
              {branches.map((branch) => {
                const isSelected = selectedBranch?.id === branch.id;
                const statusColor =
                  !branch.isActive
                    ? "bg-outline-variant"
                    : branch.isOpen
                      ? "bg-success"
                      : "bg-warning";
                const statusLabel = !branch.isActive
                  ? t("Inactive", "የቦረቀ", "Dhaabate")
                  : branch.isOpen
                    ? t("Open", "ክፍት", "Banameera")
                    : t("Closed", "ተዘግቷል", "Cufameera");
                return (
                  <button
                    key={branch.id}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onClick={() => {
                      setSelectedBranch(branch.id);
                      setOpen(false);
                    }}
                    className={`w-full text-left px-4 py-3 flex items-center gap-3 hover:bg-surface-container transition-colors ${
                      isSelected ? "bg-primary-container/40" : ""
                    }`}
                  >
                    <span className="w-8 h-8 rounded-lg bg-surface-container text-on-surface-muted flex items-center justify-center shrink-0">
                      <Building2 className="w-4 h-4" />
                    </span>
                    <span className="flex-1 min-w-0">
                      <span className="flex items-center gap-1.5">
                        <span className="block text-sm font-bold text-on-surface truncate">
                          {t(branch.name, branch.nameAm, branch.nameOm)}
                        </span>
                        <span
                          className={`w-1.5 h-1.5 rounded-full shrink-0 ${statusColor}`}
                          title={statusLabel}
                        />
                      </span>
                      <span className="block text-[11px] text-on-surface-faint truncate">
                        {branch.address || statusLabel}
                      </span>
                    </span>
                    {isSelected && (
                      <CheckCircle2 className="w-4 h-4 text-success shrink-0" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
