"use client";

import Link from "next/link";
import Image from "next/image";
import {
  ArrowRight,
  Clock,
  MapPin,
  Phone,
  Store,
  UtensilsCrossed,
} from "lucide-react";
import { useLanguage } from "@/contexts/LanguageContext";
import type { PublicBranch } from "@/types";
import { optimizedImageUrl, shouldOptimizeImage } from "@/lib/cloudinary";
import LanguageSwitcher from "@/components/shared/LanguageSwitcher";
import { OfflineIndicator } from "@/components/shared/OfflineIndicator";

export default function BranchPicker({
  branches,
}: {
  branches: PublicBranch[];
}) {
  const { t } = useLanguage();

  return (
    <div className="min-h-screen bg-surface font-sans text-on-surface">
      <OfflineIndicator />

      <header className="border-b border-outline-variant/60 bg-surface-container-low/60">
        <div className="mx-auto max-w-3xl px-4 pb-8 pt-4 sm:px-6 sm:pb-10">
          <div className="flex items-center justify-between gap-3">
            <span className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-accent">
              <UtensilsCrossed className="h-3.5 w-3.5" aria-hidden="true" />
              {t("Luxury Café", "ላክሸሪ ካፌ", "Luxury Café")}
            </span>
            <LanguageSwitcher variant="admin" />
          </div>

          <div className="mt-8 max-w-xl space-y-2">
            <h1 className="font-display text-3xl font-semibold leading-tight tracking-[-0.01em] text-on-surface sm:text-4xl">
              {t(
                "Which branch are you visiting?",
                "የትኛውን ቅርንጫፍ ነው የሚጎበኙት?",
                "Damee kam dhaqxaa?",
              )}
            </h1>
            <p className="text-sm leading-relaxed text-on-surface-muted sm:text-[15px]">
              {t(
                "Choose a branch to browse its menu and order from its kitchen.",
                "ምናሌውን ለማየትና ከኩሽኑ ለማዘዝ ቅርንጫፍ ይምረጡ።",
                "Menyuu ilaaluuf fi kushinaa isaa irraa ajaja kennuuf damee filadhaa.",
              )}
            </p>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-3xl space-y-3 px-4 py-6 sm:px-6 sm:py-8">
        {branches.map((branch) => {
          const rawImage = branch.bannerUrl || branch.logoUrl || "";
          const image = optimizedImageUrl(rawImage, 320);
          const isClosed = branch.isOpen === false;
          const notAccepting = !isClosed && branch.isAcceptingOrders === false;
          const statusLabel = isClosed
            ? t("Closed", "ተዘግቷል", "Cufameera")
            : notAccepting
              ? t("Not accepting orders", "ትዕዛዝ አይቀበልም", "Ajaja Hin Fudhatu")
              : t("Open now", "አሁን ክፍት", "Amma Banameera");

          return (
            <Link
              key={branch.id}
              href={`/b/${branch.slug}`}
              className="group flex items-center gap-4 rounded-2xl border border-outline-variant/70 bg-surface-container-lowest p-3.5 shadow-xs transition-all hover:border-primary/40 hover:shadow-md sm:p-4"
            >
              <div className="relative flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-surface-container sm:h-24 sm:w-28">
                {rawImage ? (
                  <Image
                    src={image}
                    alt={t(branch.name, branch.nameAm, branch.nameOm)}
                    fill
                    sizes="112px"
                    unoptimized={!shouldOptimizeImage(image)}
                    className="object-cover transition-transform duration-500 group-hover:scale-105"
                  />
                ) : (
                  <Store className="h-6 w-6 text-on-surface-faint" />
                )}
              </div>

              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <h2 className="truncate font-display text-lg font-semibold leading-tight text-on-surface">
                    {t(branch.name, branch.nameAm, branch.nameOm)}
                  </h2>
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                      isClosed
                        ? "bg-danger-container text-on-danger-container"
                        : notAccepting
                          ? "bg-warning-container text-on-warning-container"
                          : "bg-success-container text-on-success-container"
                    }`}
                  >
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        isClosed
                          ? "bg-danger"
                          : notAccepting
                            ? "bg-warning"
                            : "bg-success"
                      }`}
                      aria-hidden="true"
                    />
                    {statusLabel}
                  </span>
                  {branch.deliveryEnabled && (
                    <span className="rounded-full border border-outline-variant/70 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-on-surface-muted">
                      {t("Delivery", "ማድረስ", "Geessuu")}
                    </span>
                  )}
                </div>

                <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-on-surface-muted">
                  {branch.address && (
                    <span className="inline-flex items-center gap-1 truncate">
                      <MapPin
                        className="h-3.5 w-3.5 shrink-0 text-primary"
                        aria-hidden="true"
                      />
                      <span className="truncate">{branch.address}</span>
                    </span>
                  )}
                  {branch.phone && (
                    <span className="inline-flex items-center gap-1">
                      <Phone
                        className="h-3.5 w-3.5 shrink-0 text-primary"
                        aria-hidden="true"
                      />
                      {branch.phone}
                    </span>
                  )}
                </div>
              </div>

              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary text-on-primary transition-transform group-hover:translate-x-0.5">
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
                <span className="sr-only">
                  {t("View menu", "ምናሌ ይመልከቱ", "Menyuu Ilaali")}
                </span>
              </span>
            </Link>
          );
        })}
      </main>

      <footer className="pb-10 pt-2 text-center text-[11px] text-on-surface-faint">
        <Clock className="mr-1.5 inline-block h-3.5 w-3.5 -mt-0.5" aria-hidden="true" />
        {t("Digital menu", "ዲጂታል ምናሌ", "Menyuu dijitaalaa")}
      </footer>
    </div>
  );
}
