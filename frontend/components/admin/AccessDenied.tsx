"use client";

import Link from "next/link";
import { ShieldAlert, LayoutDashboard } from "lucide-react";
import { useLanguage } from "@/contexts/LanguageContext";
import type { UserRole } from "@/types";
import { USER_ROLE_LABELS, labelOf } from "@/lib/labels";

interface AccessDeniedProps {
  role: UserRole | null;
  /** Roles that are allowed to use this section (for the copy). */
  roles?: UserRole[];
  /** Server-provided reason (e.g. "Not authorized for this branch"). */
  message?: string;
}

export default function AccessDenied({
  role,
  roles = [],
  message,
}: AccessDeniedProps) {
  const { t } = useLanguage();

  const required =
    roles.length > 0
      ? roles.map((role) => t(...labelOf(USER_ROLE_LABELS, role))).join(" / ")
      : t("an administrator role", "የአስተዳዳሪ ሚና", "gahee bulchaa");
  const homeRoute = role ? "/admin" : "/admin/login";

  return (
    <div className="min-h-[70vh] flex items-center justify-center">
      <div className="max-w-sm w-full bg-surface-container-lowest border border-outline-variant/40 rounded-2xl p-8 text-center shadow-sm">
        <div className="w-12 h-12 rounded-2xl bg-danger-container text-on-danger-container flex items-center justify-center mx-auto">
          <ShieldAlert className="w-6 h-6" aria-hidden="true" />
        </div>

        <h1 className="text-base font-bold text-on-surface mt-5">
          {t("You don't have access to this section", "ይህን ክፍል መዳረሻ የለዎትም", "Kutaa kanaaf access hin qabdu")}
        </h1>

        <p className="text-xs text-on-surface-muted mt-2 leading-relaxed">
          {message ||
            t("Your current role doesn't include permission for this area.", "የአሁኑ ሚናዎ ለዚህ አካባቢ ፈቃድ አያካትትም።", "Gaheen kee ammaa iddoo kanaaf hayyama hin dabalatu.")}
        </p>

        {roles.length > 0 && (
          <p className="text-[11px] text-on-surface-faint mt-3">
            <span className="font-semibold text-on-surface-muted">
              {t("Required role", "የሚያስፈልግ ሚና", "Gahee Barbaachisu")}:
            </span>{" "}
            {required}
          </p>
        )}

        <Link
          href={homeRoute}
          className="mt-6 inline-flex items-center space-x-2 px-4 py-2 rounded-xl bg-primary text-on-primary text-xs font-semibold hover:bg-primary/90 transition-colors"
        >
          <LayoutDashboard className="w-3.5 h-3.5" aria-hidden="true" />
          <span>{t("Go to Dashboard", "ወደ ዳሽቦርድ ሂድ", "Gara Daashboordiitti Deemi")}</span>
        </Link>

        <p className="text-[10px] text-on-surface-faint mt-4">
          {t("If you believe this is a mistake, ask an owner to update your access.", "ይህ ስህተት ነው ብለው ካሰቡ ባለቤቱ መዳረሻዎን እንዲያዘምን ይጠይቁ።", "Kun dogoggora jedhee yoo yaadde abbaa qabeenyaa fooyya'ii access kee akka haaromsu gaafadhu.")}
        </p>
      </div>
    </div>
  );
}
