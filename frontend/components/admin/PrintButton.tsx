"use client";

import { useState } from "react";
import { Loader2, Printer } from "lucide-react";
import { printSelector } from "@/lib/export/pdf";

interface PrintButtonProps {
  selector: string;
  title?: string;
  label?: string;
  disabled?: boolean;
  className?: string;
}

export default function PrintButton({
  selector,
  title,
  label = "Print",
  disabled = false,
  className = "",
}: PrintButtonProps) {
  const [busy, setBusy] = useState(false);

  const handlePrint = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await printSelector(selector, title);
    } catch (err) {
      console.error("Print failed", err);
    } finally {
      setBusy(false);
    }
  };

  return (
    <button
      type="button"
      onClick={handlePrint}
      disabled={disabled || busy}
      className={`flex items-center gap-1.5 px-3.5 py-2 bg-surface-container-lowest border border-outline-variant/50 text-on-surface-muted rounded-xl text-xs font-semibold hover:bg-surface-container disabled:opacity-50 disabled:cursor-not-allowed transition-colors ${className}`}
    >
      {busy ? (
        <Loader2 className="w-3.5 h-3.5 animate-spin text-on-surface-muted" />
      ) : (
        <Printer className="w-3.5 h-3.5 text-on-surface-muted" />
      )}
      {label}
    </button>
  );
}