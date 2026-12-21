"use client";

import { useState } from "react";
import { Copy, Check, ExternalLink, Share2 } from "lucide-react";
import { useWindowOrigin } from "@/lib/useWindowOrigin";

interface MenuUrlSettingsProps {
  branchId?: string;
}

export function MenuUrlSettings({ branchId }: MenuUrlSettingsProps) {
  const origin = useWindowOrigin();
  const [copied, setCopied] = useState(false);

  const menuUrl = (() => {
    if (!origin) return "";
    const url = new URL(origin);
    if (branchId) url.searchParams.set("branchId", branchId);
    return url.toString();
  })();

  const handleCopy = async () => {
    if (!menuUrl) return;
    try {
      await navigator.clipboard.writeText(menuUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      // Clipboard may be unavailable in some contexts
    }
  };

  return (
    <div className="space-y-4">
      <section className="bg-surface-container-lowest p-6 rounded-xl border border-outline-variant/50 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="font-bold text-on-surface text-sm">
              Public Menu URL
            </h2>
            <p className="text-[11px] text-on-surface-faint mt-0.5">
              Share this link with customers to view your digital menu.
            </p>
          </div>
          <Share2 className="w-4 h-4 text-on-surface-faint" />
        </div>

        {menuUrl ? (
          <div className="flex items-center gap-2">
            <div className="flex-1 px-3 py-2 bg-surface-container border border-outline-variant/50 rounded-lg">
              <p className="text-xs font-mono text-on-surface-muted truncate">
                {menuUrl}
              </p>
            </div>
            <button
              onClick={handleCopy}
              className="flex items-center gap-1 px-3 py-2 rounded-lg text-[11px] font-bold bg-primary text-white hover:bg-primary transition-colors cursor-pointer"
            >
              {copied ? (
                <Check className="w-3.5 h-3.5" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              {copied ? "Copied!" : "Copy"}
            </button>
            <a
              href={menuUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-1 px-3 py-2 rounded-lg text-[11px] font-bold border border-outline-variant/50 text-on-surface-muted hover:border-outline hover:text-on-surface transition-colors cursor-pointer"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              Open
            </a>
          </div>
        ) : (
          <p className="text-xs text-on-surface-muted">Resolving menu URL...</p>
        )}
      </section>
    </div>
  );
}