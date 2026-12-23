"use client";

import { useState, useSyncExternalStore, useEffect, useRef } from "react";
import Image from "next/image";
import { RestaurantSettings } from "@/types";
import { useLanguage } from "@/contexts/LanguageContext";
import { useCart } from "@/contexts/CartContext";
import { Clock, UtensilsCrossed, QrCode } from "lucide-react";
import LanguageSwitcher from "@/components/shared/LanguageSwitcher";
import { optimizedImageUrl, shouldOptimizeImage } from "@/lib/cloudinary";

const emptySubscribe = () => () => {};

const DEFAULT_BANNER =
  "https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?w=1600&q=80";

export default function CustomerHeader({
  settings,
}: {
  settings: RestaurantSettings;
}) {
  const { language, t } = useLanguage();
  const { tableNumber } = useCart();
  const isMounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  );
  const [scrollY, setScrollY] = useState(0);
  const headerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const onScroll = () => setScrollY(window.scrollY);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const logoUrl =
    settings?.settings?.logoUrl ||
    (settings as unknown as { logoUrl?: string })?.logoUrl;
  const operatingHours =
    settings?.operatingHours ||
    (settings as unknown as { operatingHours?: string })?.operatingHours;
  const bannerImage =
    settings?.settings?.bannerUrl ||
    (settings as unknown as { bannerUrl?: string })?.bannerUrl ||
    DEFAULT_BANNER;
  const bannerSrc = optimizedImageUrl(bannerImage, 1280);
  const logoSrc = optimizedImageUrl(logoUrl, 160);
  const localizedName = t(
    settings?.name || "Luxury Café",
    settings?.nameAm,
    settings?.nameOm,
  );

  // Parallax: image translateY = scrollY * 0.18, content fades/collapses as you scroll.
  // Capped at 18px so the scaled image (≥28px overflow) always covers the top edge — no top-band gap.
  const prefersReducedMotion =
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const parallaxOffset = prefersReducedMotion
    ? 0
    : Math.min(scrollY * 0.18, 18);
  const contentOpacity = prefersReducedMotion
    ? 1
    : Math.max(0, 1 - scrollY / 320);

  return (
    <header ref={headerRef} className="relative w-full overflow-hidden bg-surface">
      <div className="relative h-72 sm:h-80 md:h-90 w-full overflow-hidden">
        <MotionBanner parallaxOffset={parallaxOffset}>
          <Image
            src={bannerImage}
            alt={localizedName}
            fill
            sizes="100vw"
            unoptimized={!shouldOptimizeImage(bannerSrc)}
            className="object-cover filter brightness-[0.7] scale-105"
            priority
          />
        </MotionBanner>
        <div className="absolute inset-0 bg-gradient-to-t from-surface via-surface/40 to-black/30" />

        {/* Top bar — stays pinned while the content fades */}
        <div
          className="absolute top-4 left-4 right-4 z-20 max-w-7xl mx-auto flex items-center justify-between"
          style={{ opacity: contentOpacity }}
        >
          <div className="flex flex-wrap items-center gap-2.5">
            <LanguageSwitcher variant="glass" />

            {isMounted && tableNumber && (
              <span className="flex items-center gap-1.5 text-xs px-3.5 py-1.5 rounded-full font-extrabold bg-primary/20 text-white backdrop-blur-xl border border-primary/30 shadow-md">
                <QrCode className="w-3.5 h-3.5" />
                <span>
                  {t("Table", "ጠረጴዛ", "Minii")} #{tableNumber}
                </span>
              </span>
            )}

            <span
              className={`text-xs px-3.5 py-1.5 rounded-full font-extrabold uppercase tracking-wider backdrop-blur-xl shadow-md border ${
                settings?.isOpen
                  ? "bg-success/25 text-success border-success/40"
                  : "bg-danger/25 text-danger border-danger/40"
              }`}
            >
              {settings?.isOpen
                ? t("Open Now", "አሁን ክፍት", "Amma Banameera")
                : t("Closed", "ተዘግቷል", "Cufameera")}
            </span>
          </div>
        </div>

        <div
          className="absolute bottom-6 left-0 right-0 z-10 px-4 sm:px-6 md:px-8"
          style={{ opacity: contentOpacity, transform: `translateY(${scrollY * 0.12}px)` }}
        >
          <div className="max-w-7xl mx-auto">
            <div className="flex items-end gap-4 sm:gap-6">
              <div className="relative w-20 h-20 sm:w-26 sm:h-26 rounded-3xl overflow-hidden border-2 border-white/30 shadow-2xl flex-none bg-surface-container ring-4 ring-black/20">
                {logoUrl ? (
                  <Image
                    src={logoSrc}
                    alt={localizedName}
                    fill
                    sizes="(max-width: 768px) 5rem, 6.5rem"
                    unoptimized={!shouldOptimizeImage(logoSrc)}
                    className="object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center font-black text-3xl bg-primary text-on-primary">
                    <UtensilsCrossed className="w-8 h-8" />
                  </div>
                )}
              </div>
              <div className="space-y-1 pb-0.5">
                <span className="text-[10px] sm:text-xs font-black uppercase tracking-widest bg-primary/30 backdrop-blur-md px-2.5 py-0.5 rounded-md border border-primary/40 inline-block text-white">
                  {t("Fine Dining & Delicacies", "ጥሩ ምግብ እና ጣዕም", "Nyaata Biyyaa & Mi'aawaa")}
                </span>
                <h1
                  className={`font-black text-2xl sm:text-4xl md:text-5xl text-white tracking-tight drop-shadow-lg leading-tight ${
                    language === "am" ? "font-amharic" : ""
                  }`}
                >
                  {localizedName}
                </h1>
                {operatingHours && (
                  <div className="flex items-center gap-2 text-xs sm:text-sm text-white/90 font-medium pt-0.5 drop-shadow-sm">
                    <Clock className="w-4 h-4 text-primary-container" />
                    <span>{operatingHours}</span>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </header>
  );
}

// Tiny wrapper that applies the parallax translate to the image layer
function MotionBanner({
  children,
  parallaxOffset,
}: {
  children: React.ReactNode;
  parallaxOffset: number;
}) {
  return (
    <div
      className="absolute inset-0 will-change-transform"
      style={{ transform: `translateY(${parallaxOffset}px)`, scale: 1.14 }}
    >
      {children}
    </div>
  );
}