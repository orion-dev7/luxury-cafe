import { motion, AnimatePresence } from "framer-motion";
import { Bell, CheckCircle, Info, X } from "lucide-react";
import type { AdminToastData } from "@/hooks/useAdminSSE";
import { useLanguage } from "@/contexts/LanguageContext";

export function AdminNotificationToast({
  toast,
  onDismiss,
}: {
  toast: AdminToastData | null;
  onDismiss: () => void;
}) {
  const { t } = useLanguage();
  return (
    <AnimatePresence>
      {toast && (
        <motion.div
          role="status"
          aria-live="polite"
          initial={{ opacity: 0, y: 50, scale: 0.9 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 20, scale: 0.95 }}
          className="fixed bottom-24 md:bottom-6 right-4 z-[100] flex w-full max-w-sm overflow-hidden rounded-xl bg-surface-container-lowest shadow-2xl ring-1 ring-outline-variant/50"
        >
          <div
            className={`flex w-1.5 shrink-0 ${
              toast.type === "success"
                ? "bg-success"
                : toast.type === "warning"
                ? "bg-warning"
                : "bg-info"
            }`}
          />
          <div className="flex flex-1 items-start p-4">
            <div className="flex-shrink-0">
              {toast.type === "success" && (
                <CheckCircle className="h-6 w-6 text-success" />
              )}
              {toast.type === "warning" && (
                <Bell className="h-6 w-6 text-warning animate-bounce" />
              )}
              {toast.type === "info" && (
                <Info className="h-6 w-6 text-info" />
              )}
            </div>
            <div className="ml-3 w-0 flex-1 pt-0.5">
              <p className="text-sm font-semibold text-on-surface">
                {toast.title}
              </p>
              <p className="mt-1 text-sm text-on-surface-muted">
                {toast.description}
              </p>
            </div>
            <div className="ml-4 flex shrink-0">
              <button
                type="button"
                onClick={onDismiss}
                className="inline-flex h-11 w-11 items-center justify-center rounded-md bg-surface-container-lowest text-on-surface-faint hover:text-on-surface-muted focus:outline-hidden"
              >
                <span className="sr-only">{t("Close", "ዝጋ", "Cufi")}</span>
                <X className="h-5 w-5" />
              </button>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
