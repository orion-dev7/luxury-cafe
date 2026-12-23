"use client";

import { Store } from "lucide-react";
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
  return (
    <div className="min-h-screen bg-surface flex items-center justify-center p-6 font-sans">
      <div className="max-w-sm w-full rounded-3xl border border-outline-variant/50 bg-surface-container-lowest p-8 text-center space-y-3 shadow-sm">
        <div className="flex justify-end">
          <LanguageSwitcher variant="admin" />
        </div>
        <div className="w-12 h-12 mx-auto rounded-2xl bg-surface-container text-on-surface-muted flex items-center justify-center">
          <Store className="w-6 h-6" />
        </div>
        <h1 className="text-base font-bold text-on-surface">
          {t("Menu unavailable", "ምናሌው አይገኝም", "Menyuun Hin Argamu")}
        </h1>
        <p className="text-xs text-on-surface-muted leading-relaxed">
          {t(messageEn, messageAm, messageOm)}
        </p>
      </div>
    </div>
  );
}
