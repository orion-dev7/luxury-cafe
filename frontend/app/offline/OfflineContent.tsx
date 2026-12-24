"use client";

import Link from "next/link";
import { Home, RefreshCw, WifiOff } from "lucide-react";
import { useLanguage } from "@/contexts/LanguageContext";

export default function OfflineContent() {
  const { t } = useLanguage();

  return (
    <main id="main-content" className="min-h-screen bg-surface font-sans flex items-center justify-center p-6">
      <div className="w-full max-w-sm rounded-2xl border border-outline-variant/40 bg-surface-container-lowest p-7 text-center shadow-sm">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-warning/10 text-warning">
          <WifiOff className="h-7 w-7" aria-hidden="true" />
        </div>

        <h1 className="mt-5 text-lg font-bold text-on-surface">
          {t(
            "You're offline",
            "ከመስመር ውጭ ነዎት",
            "Interneetii irra hin jirtu",
          )}
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-on-surface-muted">
          {t(
            "Check your connection and try again. If you visited the menu before, it may still be available from your saved copy.",
            "ግንኙነትዎን ያረጋግጡ እና እንደገና ይሞክሩ። ከዚህ በፊት ምናሌውን የጎበኙ ከሆነ፣ ከተቀመጠው ቅጂዎ ሊገኝ ይችላል።",
            "Wal qunnamtii kee ilaaliitii irra deebi'ii yaali. Yoo duraan menyuu daawwatte, kuufama kee irraa argamuu danda'a.",
          )}
        </p>

        <div className="mt-6 flex flex-col gap-2">
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="inline-flex h-11 items-center justify-center gap-2 rounded-xl bg-primary px-4 text-sm font-bold text-on-primary transition-colors hover:opacity-90"
          >
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            {t("Try again", "እንደገና ይሞክሩ", "Irra Deebi'i Yaali")}
          </button>
          <Link
            href="/"
            className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-outline-variant/60 px-4 text-sm font-semibold text-on-surface transition-colors hover:bg-surface-container"
          >
            <Home className="h-4 w-4" aria-hidden="true" />
            {t("Back to Menu", "ወደ ምናሌ ተመለስ", "Gara Menyuu Deebi'i")}
          </Link>
        </div>
      </div>
    </main>
  );
}
