"use client";

import { useEffect, useRef, useState } from "react";
import { Download, FileSpreadsheet, FileText, Loader2, Printer } from "lucide-react";

export type ExportAction = "csv" | "pdf" | "print";

interface ExportButtonProps {
  onExport: (action: ExportAction) => void | Promise<void>;
  allowCsv?: boolean;
  allowPdf?: boolean;
  allowPrint?: boolean;
  disabled?: boolean;
  label?: string;
  busyLabel?: string;
  className?: string;
}

export default function ExportButton({
  onExport,
  allowCsv = true,
  allowPdf = true,
  allowPrint = true,
  disabled = false,
  label = "Export",
  busyLabel = "Exporting...",
  className = "",
}: ExportButtonProps) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);

  const run = async (action: ExportAction) => {
    setOpen(false);
    if (busy) return;
    setBusy(true);
    try {
      await onExport(action);
    } catch (err) {
      console.error("Export failed", err);
    } finally {
      setBusy(false);
    }
  };

  const items: { action: ExportAction; label: string; icon: typeof FileText }[] = [];
  if (allowCsv) items.push({ action: "csv", label: "CSV (.csv)", icon: FileSpreadsheet });
  if (allowPdf) items.push({ action: "pdf", label: "PDF (.pdf)", icon: FileText });
  if (allowPrint) items.push({ action: "print", label: "Print", icon: Printer });

  if (items.length === 0) return null;

  return (
    <div className={`relative inline-block ${className}`} ref={menuRef}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        disabled={disabled || busy}
        className="flex items-center gap-1.5 px-3.5 py-2 bg-surface-container-lowest border border-outline-variant/50 text-on-surface-muted rounded-xl text-xs font-semibold hover:bg-surface-container disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
      >
        {busy ? (
          <Loader2 className="w-3.5 h-3.5 animate-spin text-on-surface-muted" />
        ) : (
          <Download className="w-3.5 h-3.5 text-on-surface-muted" />
        )}
        {busy ? busyLabel : label}
      </button>

      {open && (
        <div className="absolute right-0 z-30 mt-1.5 w-48 py-1.5 bg-surface-container-lowest border border-outline-variant/50 rounded-xl shadow-xl shadow-black/5">
          {items.map((item, i) => (
            <button
              key={item.action}
              type="button"
              onClick={() => run(item.action)}
              disabled={busy}
              className={`w-full flex items-center gap-2.5 px-3.5 py-2 text-xs font-semibold text-on-surface-muted hover:bg-surface-container transition-colors ${
                i > 0 ? "mt-0.5" : ""
              }`}
            >
              <item.icon className="w-4 h-4 text-on-surface-faint" />
              {item.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}