"use client";

import Link from "next/link";
import { ArrowRight, SearchX } from "lucide-react";

import { useLanguage } from "@/contexts/LanguageContext";

export default function NotFound() {
  const { t } = useLanguage();

  return (
    <main className="flex min-h-screen flex-col items-center justify-center bg-surface px-6 py-12 font-sans text-center">
      <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-accent">
        {t("404", "404", "404")}
      </p>
      <div className="mt-5 flex h-14 w-14 items-center justify-center rounded-2xl bg-primary-container text-primary">
        <SearchX className="h-7 w-7" aria-hidden="true" />
      </div>

      <h1 className="mt-5 font-display text-2xl font-semibold leading-tight text-on-surface sm:text-3xl">
        {t("Page not found", "ገጹ አልተገኘም", "Fuulaan hin argamne")}
      </h1>
      <p className="mt-2 max-w-sm text-sm leading-relaxed text-on-surface-muted">
        {t(
          "The page you are looking for does not exist or has been moved. Head back to the menu to keep ordering.",
          "የሚፈልጉት ገጽ የለም ወይም ተቀይሯል። ማዘዝን ለመቀጠል ወደ ምናሌው ይመለሱ።",
          "Fuulli barbaaddan hin jiru yookaan bakka bu'eera. Ajajuu itti fufuuf gara menyuutti deebi'aa.",
        )}
      </p>

      <Link
        href="/"
        className="mt-6 inline-flex h-11 items-center gap-2 rounded-xl bg-primary px-5 text-sm font-semibold text-on-primary shadow-xs transition-colors hover:bg-primary-light"
      >
        {t("Go to Menu", "ወደ ምናሌ ሂድ", "Gara Menyuu Deemi")}
        <ArrowRight className="h-4 w-4" aria-hidden="true" />
      </Link>
    </main>
  );
}
