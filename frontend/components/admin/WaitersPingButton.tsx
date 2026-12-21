"use client";

import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { adminApi } from "@/lib/api/admin";
import { MessageSquare, Send, X, Loader2, AlertCircle } from "lucide-react";
import { useLanguage } from "@/contexts/LanguageContext";

export function WaitersPingButton() {
  const { t } = useLanguage();
  const [isOpen, setIsOpen] = useState(false);
  const [message, setMessage] = useState("");
  const [isUrgent, setIsUrgent] = useState(false);

  const pingMutation = useMutation({
    mutationFn: () => adminApi.pingCashier(message, isUrgent ? "URGENT" : "GENERAL"),
    onSuccess: () => {
      setIsOpen(false);
      setMessage("");
      setIsUrgent(false);
    },
  });

  return (
    <>
      {/* Floating Action Button */}
      <button
        onClick={() => setIsOpen(true)}
        className="fixed bottom-20 right-4 md:bottom-6 md:right-6 p-4 bg-primary text-white rounded-full shadow-lg shadow-black/20 hover:bg-primary hover:scale-105 active:scale-95 transition-all z-40 group"
        aria-label={t("Ping Cashier")}
      >
        <MessageSquare className="w-6 h-6" />
        <span className="absolute right-full mr-4 top-1/2 -translate-y-1/2 px-3 py-1.5 bg-primary text-white text-xs font-semibold rounded-lg opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap pointer-events-none">
          {t("Ping Cashier")}
        </span>
      </button>

      {/* Ping Modal */}
      {isOpen && (
        <div
          className="modal-backdrop fixed inset-0 bg-primary/40 backdrop-blur-sm z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label={t("Ping Cashier")}
        >
          <div className="modal-card bg-surface-container-lowest rounded-3xl w-full max-w-sm shadow-2xl overflow-y-auto flex flex-col transform transition-all max-h-[90vh]">
            <div className="px-6 py-4 border-b border-outline-variant/40 flex items-center justify-between bg-surface-container">
              <div className="flex items-center gap-2">
                <MessageSquare className="w-5 h-5 text-on-surface-muted" />
                <h3 className="font-bold text-on-surface">{t("Message Cashier")}</h3>
              </div>
              <button
                onClick={() => setIsOpen(false)}
                className="p-1.5 text-on-surface-faint hover:text-on-surface-muted hover:bg-surface-container-high rounded-lg transition-colors"
                aria-label={t("Close")}
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-4">
              <textarea
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder={t("Type your message here (e.g. Need change for table 4)...")}
                className="w-full h-24 p-3 bg-surface-container border border-outline-variant/50 rounded-xl text-sm text-on-surface placeholder:text-on-surface-faint focus:outline-none focus:ring-2 focus:ring-primary/10 focus:border-primary resize-none transition-all"
                autoFocus
                aria-label={t("Message Cashier")}
              />

              <label className="flex items-center gap-2 cursor-pointer group">
                <input
                  type="checkbox"
                  checked={isUrgent}
                  onChange={(e) => setIsUrgent(e.target.checked)}
                  className="w-4 h-4 rounded text-rose-500 focus:ring-rose-500/20 bg-surface-container-high border-outline-variant/50 transition-colors cursor-pointer"
                />
                <span className="text-sm font-semibold text-on-surface-muted group-hover:text-on-surface flex items-center gap-1.5">
                  <AlertCircle className={`w-4 h-4 ${isUrgent ? 'text-rose-500' : 'text-on-surface-faint'}`} />
                  {t("Mark as Urgent")}
                </span>
              </label>
            </div>

            <div className="p-4 border-t border-outline-variant/40 bg-surface-container">
              <button
                onClick={() => pingMutation.mutate()}
                disabled={!message.trim() || pingMutation.isPending}
                className={`w-full py-2.5 flex items-center justify-center gap-2 rounded-xl text-sm font-bold text-white transition-all ${
                  isUrgent
                    ? "bg-rose-600 hover:bg-rose-700 shadow-lg shadow-rose-600/20"
                    : "bg-primary hover:bg-primary"
                } disabled:opacity-50 disabled:shadow-none`}
              >
                {pingMutation.isPending ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Send className="w-4 h-4" />
                )}
                {t("Send Message")}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
