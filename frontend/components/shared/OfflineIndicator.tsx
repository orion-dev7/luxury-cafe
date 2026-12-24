"use client";

import { AnimatePresence, motion } from "framer-motion";
import { WifiOff } from "lucide-react";
import { useOnline } from "@/hooks/useOnline";
import { useLanguage } from "@/contexts/LanguageContext";

export function OfflineIndicator() {
  const online = useOnline();
  const { t } = useLanguage();

  if (online) return null;

  return (
    <AnimatePresence>
      <motion.div
        role="status"
        aria-live="polite"
        initial={{ y: -48, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        exit={{ y: -48, opacity: 0 }}
        transition={{ duration: 0.2, ease: "easeOut" }}
        className="fixed inset-x-0 top-0 z-[120] bg-warning text-white text-center text-xs font-bold px-4 py-2.5 shadow-lg"
      >
        <span className="inline-flex items-center gap-2">
          <WifiOff className="w-4 h-4 shrink-0" />
          {t("You're offline. Changes will sync when connected.", "ከመስመር ውጭ ነዎት። ሲገናኙ ለውጦች ይመሳሰላሉ።", "Offline jirta. Yeroo wal qunnamtu jijjiiramni ni walsimsiifama.")}
        </span>
      </motion.div>
    </AnimatePresence>
  );
}