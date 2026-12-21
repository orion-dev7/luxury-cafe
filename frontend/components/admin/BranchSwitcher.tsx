"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Building2, ChevronDown, CheckCircle2, Layers } from "lucide-react";
import { useBranch } from "@/contexts/BranchContext";
import { useQuery } from "@tanstack/react-query";
import { adminApi } from "@/lib/api/admin";

function formatCurrency(value: number) {
  return `${value.toLocaleString(undefined, { maximumFractionDigits: 0 })} ETB`;
}

interface BranchSwitcherProps {
  /** Where to render the switcher. "sidebar" is desktop, "mobile" is the top bar. */
  variant?: "sidebar" | "mobile";
}

export function BranchSwitcher({ variant = "sidebar" }: BranchSwitcherProps) {
  const { branches, selectedBranch, setSelectedBranch, canSwitchBranch, showAllBranchesOption } = useBranch();
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const { data: branchStats } = useQuery({
    queryKey: ["branchStats"],
    queryFn: adminApi.getBranchStats,
    refetchInterval: 60000,
  });

  const revenueById = useMemo(() => {
    const map = new Map<string, number>();
    for (const b of branchStats?.branches ?? []) {
      map.set(b.id, b.revenue);
    }
    return map;
  }, [branchStats]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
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
      <div className="flex items-center gap-2 px-3 py-2 bg-surface-container border border-outline-variant rounded-xl text-xs font-semibold text-on-surface">
        <Building2 className="w-4 h-4 text-on-surface-faint" />
        <span className="truncate">{selectedBranch?.name || "Branch"}</span>
      </div>
    );
  }

  const currentLabel = selectedBranch?.name || "All Branches";
  const currentRevenue = selectedBranch ? (revenueById.get(selectedBranch.id) ?? null) : null;
  const totalRevenue = branchStats?.today?.revenue ?? null;

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((current) => !current)}
        aria-haspopup="listbox"
        aria-expanded={open}
        className={`flex items-center justify-between gap-2 w-full border border-outline-variant rounded-xl text-xs font-semibold text-on-surface hover:bg-surface-container-lowest hover:border-outline focus:outline-none focus:ring-2 focus:ring-primary/10 transition-all ${
          variant === "mobile"
            ? "bg-surface-container px-2.5 py-1.5"
            : "bg-surface-container px-3 py-2"
        }`}
      >
        {selectedBranch ? (
          <Building2 className="w-4 h-4 text-on-surface-faint shrink-0" />
        ) : (
          <Layers className="w-4 h-4 text-on-surface-faint shrink-0" />
        )}
        <span className="truncate flex-1 text-left">{currentLabel}</span>
        {currentRevenue !== null && (
          <span className="text-[10px] font-bold text-success shrink-0">
            {formatCurrency(currentRevenue)}
          </span>
        )}
        <ChevronDown className={`w-3.5 h-3.5 text-on-surface-faint shrink-0 transition-transform ${open ? "rotate-180" : ""}`} />
      </button>

      {open && (
        <div
          role="listbox"
          className={`absolute z-50 mt-2 w-72 rounded-2xl bg-surface-container-lowest border border-outline-variant shadow-xl shadow-black/10 overflow-hidden ${
            variant === "mobile" ? "right-0" : "left-0"
          }`}
        >
          <div className="px-4 py-3 border-b border-outline-variant/40 flex items-center justify-between">
            <span className="text-[10px] font-bold uppercase tracking-wider text-on-surface-faint">
              {showAllBranchesOption ? "Branches" : "Active Branch"}
            </span>
            {branchStats && (
              <span className="text-[11px] font-bold text-on-surface-muted">
                Today: {formatCurrency(totalRevenue ?? 0)}
              </span>
            )}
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
                  <span className="block text-sm font-bold text-on-surface truncate">All Branches</span>
                  <span className="block text-[11px] text-on-surface-faint">
                    Consolidated {totalRevenue !== null ? `· ${formatCurrency(totalRevenue)}` : ""}
                  </span>
                </span>
                {!selectedBranch && <CheckCircle2 className="w-4 h-4 text-primary shrink-0" />}
              </button>
            )}

            <div className={`border-t border-outline-variant/40 ${showAllBranchesOption ? "" : ""}`}>
              {branches.map((branch) => {
                const revenue = revenueById.get(branch.id) ?? null;
                const isSelected = selectedBranch?.id === branch.id;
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
                        <span className="block text-sm font-bold text-on-surface truncate">{branch.name}</span>
                        <span
                          className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                            branch.isActive === false ? "bg-outline-variant" : "bg-success"
                          }`}
                          title={branch.isActive === false ? "inactive" : "active"}
                        />
                      </span>
                      <span className="block text-[11px] text-on-surface-faint truncate">
                        {revenue !== null
                          ? `${formatCurrency(revenue)} today`
                          : branch.address || "Branch"}
                      </span>
                    </span>
                    {isSelected && <CheckCircle2 className="w-4 h-4 text-success shrink-0" />}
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