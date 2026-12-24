"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { RefreshCw, Store } from "lucide-react";
import { useLanguage } from "@/contexts/LanguageContext";
import LanguageSwitcher from "@/components/shared/LanguageSwitcher";

interface UnavailableNoticeProps {
  messageEn: string;
  messageAm: string;
  messageOm: string;
}

export default function UnavailableNotice({
  messageEn,
  messageAm,
  messageOm,
}: UnavailableNoticeProps) {
  const { t } = useLanguage();
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  return (
    <div className="flex min-h-screen items-center justify-center bg-surface p-6 font-sans">
      <div className="w-full max-w-sm space-y-4 rounded-2xl border border-outline-variant/70 bg-surface-container-lowest p-8 text-center shadow-sm">
        <div className="flex justify-end">
          <LanguageSwitcher variant="admin" />
        </div>
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-surface-container text-on-surface-muted">
          <Store className="h-6 w-6" aria-hidden="true" />
        </div>
        <div className="space-y-1.5">
          <h1 className="font-display text-lg font-semibold text-on-surface">
            {t("Menu unavailable", "ምናሌው አይገኝም", "Menyuun Hin Argamu")}
          </h1>
          <p className="text-xs leading-relaxed text-on-surface-muted">
            {t(messageEn, messageAm, messageOm)}
          </p>
        </div>
        <button
          type="button"
          onClick={() => startTransition(() => router.refresh())}
          disabled={pending}
          className="inline-flex h-10 items-center justify-center gap-2 rounded-xl bg-primary px-4 text-xs font-semibold text-on-primary shadow-xs transition-colors hover:bg-primary-light disabled:opacity-60"
        >
          <RefreshCw
            className={`h-4 w-4 ${pending ? "animate-spin" : ""}`}
            aria-hidden="true"
          />
          {pending
            ? t("Trying again…", "እንደገና በመሞከር ላይ…", "Irra deebiin yaalamaa jira…")
            : t("Try again", "እንደገና ይሞክሩ", "Irra deebi'ii yaali")}
        </button>
      </div>
    </div>
  );
}
