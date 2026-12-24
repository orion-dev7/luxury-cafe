"use client";

import { useCallback, useSyncExternalStore } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { useLanguage } from "@/contexts/LanguageContext";
import {
  CheckCircle,
  XCircle,
  AlertTriangle,
  Info,
  X,
} from "lucide-react";

type ToastType = "success" | "error" | "warning" | "info";

interface ToastOptions {
  title: string;
  description?: string;
  type?: ToastType;
  duration?: number;
  action?: {
    label: string;
    onAction: () => void;
  };
}

interface Toast extends ToastOptions {
  id: string;
  type: ToastType;
  duration: number;
  createdAt: number;
}

let toasts: Toast[] = [];
let listeners: Array<() => void> = [];

function emitChange() {
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners = [...listeners, listener];
  return () => {
    listeners = listeners.filter((l) => l !== listener);
  };
}

const EMPTY_SNAPSHOT: Toast[] = [];

function getSnapshot() {
  return toasts;
}

function getServerSnapshot() {
  return EMPTY_SNAPSHOT;
}

function addToast(options: ToastOptions): string {
  const id = `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
  const toast: Toast = {
    id,
    title: options.title,
    description: options.description,
    type: options.type ?? "info",
    duration: options.duration ?? (options.action ? 8000 : 5000),
    createdAt: Date.now(),
    action: options.action,
  };
  toasts = [...toasts, toast];
  emitChange();
  return id;
}

function dismissToast(id: string) {
  toasts = toasts.filter((t) => t.id !== id);
  emitChange();
}

export function useToast() {
  const snapshot = useSyncExternalStore(
    subscribe,
    getSnapshot,
    getServerSnapshot,
  );

  const toast = useCallback((options: ToastOptions) => {
    const id = addToast(options);
    const duration = options.duration ?? (options.action ? 8000 : 5000);
    setTimeout(() => dismissToast(id), duration);
  }, []);

  const dismiss = useCallback((id: string) => {
    dismissToast(id);
  }, []);

  return { toast, toasts: snapshot, dismiss };
}

const iconMap: Record<ToastType, React.ComponentType<{ className?: string }>> = {
  success: CheckCircle,
  error: XCircle,
  warning: AlertTriangle,
  info: Info,
};

const colorMap: Record<ToastType, { border: string; icon: string; progress: string }> = {
  success: {
    border: "border-l-4 border-success",
    icon: "text-success",
    progress: "bg-success",
  },
  error: {
    border: "border-l-4 border-danger",
    icon: "text-danger",
    progress: "bg-danger",
  },
  warning: {
    border: "border-l-4 border-warning",
    icon: "text-warning",
    progress: "bg-warning",
  },
  info: {
    border: "border-l-4 border-info",
    icon: "text-info",
    progress: "bg-info",
  },
};

function ToastItem({
  toast: item,
  onDismiss,
}: {
  toast: Toast;
  onDismiss: (id: string) => void;
}) {
  const { t } = useLanguage();
  const Icon = iconMap[item.type];
  const colors = colorMap[item.type];

  return (
    <motion.div
      layout
      role={item.type === "error" ? "alert" : "status"}
      aria-live={item.type === "error" ? "assertive" : "polite"}
      initial={{ opacity: 0, x: 80, scale: 0.95 }}
      animate={{ opacity: 1, x: 0, scale: 1 }}
      exit={{ opacity: 0, x: 80, scale: 0.95 }}
      transition={{ type: "spring", stiffness: 400, damping: 30 }}
      className={`relative max-w-sm p-4 rounded-xl shadow-lg border border-outline-variant/20 bg-surface-container-lowest overflow-hidden ${colors.border}`}
    >
      <button
        type="button"
        onClick={() => onDismiss(item.id)}
        className="absolute top-1 right-1 flex h-11 w-11 items-center justify-center rounded-full text-on-surface-muted transition-colors hover:bg-surface-container-high hover:text-on-surface"
        aria-label={t("Dismiss", "ዝጋ", "Cufi")}
      >
        <X className="h-4 w-4" aria-hidden="true" />
      </button>

      <div className="flex items-start gap-3 pr-12">
        <Icon className={`h-5 w-5 shrink-0 mt-0.5 ${colors.icon}`} aria-hidden="true" />
        <div className="min-w-0 flex-1">
          <p className="font-semibold text-sm text-on-surface">{item.title}</p>
          {item.description && (
            <p className="mt-1 text-xs text-on-surface-muted leading-relaxed">
              {item.description}
            </p>
          )}
          {item.action && (
            <button
              type="button"
              onClick={() => {
                item.action?.onAction();
                onDismiss(item.id);
              }}
              className="mt-2 inline-flex h-11 items-center gap-1 rounded-lg bg-surface-container-high px-3 text-xs font-bold text-primary hover:bg-surface-container-highest transition-colors"
            >
              {item.action.label}
            </button>
          )}
        </div>
      </div>

      <motion.div
        className={`absolute bottom-0 left-0 h-0.5 ${colors.progress}`}
        initial={{ width: "100%" }}
        animate={{ width: "0%" }}
        transition={{ duration: item.duration / 1000, ease: "linear" }}
      />
    </motion.div>
  );
}

export function Toaster() {
  const { toasts, dismiss } = useToast();
  const { t } = useLanguage();

  return (
    <section
      aria-label={t("Notifications", "ማሳወቂያዎች", "Beeksisa")}
      className="fixed bottom-24 right-4 md:bottom-6 md:right-6 z-[100] flex flex-col-reverse gap-3 pointer-events-none"
    >
      <div className="contents" aria-live="polite" aria-relevant="additions">
        <AnimatePresence mode="popLayout">
          {toasts.map((item) => (
            <div key={item.id} className="pointer-events-auto">
              <ToastItem toast={item} onDismiss={dismiss} />
            </div>
          ))}
        </AnimatePresence>
      </div>
    </section>
  );
}
