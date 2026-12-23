"use client";

import Link from "next/link";
import Image from "next/image";
import { Clock, MapPin, Phone, Store, UtensilsCrossed } from "lucide-react";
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
    <div className="min-h-screen bg-surface text-on-surface font-sans">
      <OfflineIndicator />
      <header className="relative overflow-hidden bg-primary text-on-primary">
        <div className="absolute inset-0 opacity-10">
          <div className="absolute top-0 left-0 w-96 h-96 bg-surface-container-lowest rounded-full -translate-x-1/2 -translate-y-1/2" />
          <div className="absolute bottom-0 right-0 w-[500px] h-[500px] bg-surface-container-lowest rounded-full translate-x-1/3 translate-y-1/3" />
        </div>
        <div className="relative max-w-3xl mx-auto px-6 py-12 sm:py-16 text-center space-y-3">
          <div className="flex justify-end">
            <LanguageSwitcher variant="glass" />
          </div>
          <div className="inline-flex items-center justify-center w-12 h-12 rounded-2xl bg-surface-container-lowest/20">
            <UtensilsCrossed className="w-6 h-6" />
          </div>
          <h1 className="text-3xl sm:text-4xl font-black tracking-tight">
            {t("Luxury Café", "ላክሸሪ ካፌ", "Luxury Café")}
          </h1>
          <p className="text-sm sm:text-base text-white/80 max-w-lg mx-auto">
            {t(
              "Choose the branch you're ordering from to see its menu.",
              "ምናሌውን ለማየት የሚያዝዙበትን ቅርንጫፍ ይምረጡ።",
              "Menyuu isaa ilaaluuf damee ajaja itti gochaa jirtan filadhaa.",
            )}
          </p>
        </div>
      </header>

      <main className="max-w-3xl mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-4">
        {branches.map((branch) => {
          const rawImage = branch.bannerUrl || branch.logoUrl || "";
          const image = optimizedImageUrl(rawImage, 400);
          const statusLabel =
            branch.isOpen && branch.isAcceptingOrders
              ? t("Open", "ክፍት", "Banameera")
              : branch.isOpen
                ? t("Not accepting orders", "ትዕዛዝ አይቀበልም", "Ajaja Hin Fudhatu")
                : t("Closed", "ተዘግቷል", "Cufameera");
          return (
            <Link
              key={branch.id}
              href={`/b/${branch.slug}`}
              className="group flex flex-col sm:flex-row sm:items-center gap-4 rounded-3xl border border-outline-variant/50 bg-surface-container-lowest p-5 shadow-xs transition-all hover:border-primary/40 hover:shadow-md"
            >
              <div className="relative w-full sm:w-36 h-32 sm:h-24 rounded-2xl overflow-hidden bg-surface-container shrink-0 flex items-center justify-center">
                {rawImage ? (
                  <Image
                    src={image}
                    alt={t(branch.name, branch.nameAm, branch.nameOm)}
                    fill
                    sizes="(max-width: 640px) 100vw, 144px"
                    unoptimized={!shouldOptimizeImage(image)}
                    className="object-cover"
                  />
                ) : (
                  <Store className="w-7 h-7 text-on-surface-faint" />
                )}
              </div>

              <div className="min-w-0 flex-1 space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-base font-bold text-on-surface truncate">
                    {t(branch.name, branch.nameAm, branch.nameOm)}
                  </h2>
                  <span
                    className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full border ${
                      branch.isOpen && branch.isAcceptingOrders
                        ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                        : "border-amber-200 bg-amber-50 text-amber-700"
                    }`}
                  >
                    {statusLabel}
                  </span>
                  {branch.deliveryEnabled && (
                    <span className="text-[10px] font-semibold uppercase tracking-wider px-2 py-0.5 rounded-full border border-outline-variant/50 bg-surface-container text-on-surface-muted">
                      {t("Delivery", "ማድረስ", "Geessuu")}
                    </span>
                  )}
                </div>

                {branch.nameAm && (
                  <p className="text-xs text-on-surface-muted font-amharic">
                    {branch.nameAm}
                  </p>
                )}
                {branch.nameOm && (
                  <p className="text-xs text-on-surface-muted">{branch.nameOm}</p>
                )}

                <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-on-surface-muted">
                  {branch.address && (
                    <span className="inline-flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-primary shrink-0" />
                      {branch.address}
                    </span>
                  )}
                  {branch.phone && (
                    <span className="inline-flex items-center gap-1.5">
                      <Phone className="w-3.5 h-3.5 text-primary shrink-0" />
                      {branch.phone}
                    </span>
                  )}
                </div>
              </div>

              <span className="inline-flex items-center justify-center gap-1.5 rounded-full bg-primary px-4 py-2 text-xs font-bold text-on-primary group-hover:opacity-95 shrink-0">
                {t("View menu", "ምናሌ ይመልከቱ", "Menyuu Ilaali")}
              </span>
            </Link>
          );
        })}
      </main>

      <footer className="pb-10 pt-2 text-center text-[11px] text-on-surface-faint">
        <Clock className="w-3.5 h-3.5 inline-block mr-1.5 -mt-0.5" />
        Luxury Café · {t("Digital Menu", "ዲጂታል ምናሌ", "Menyuu Dijitaalaa")}
      </footer>
    </div>
  );
}
