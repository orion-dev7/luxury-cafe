"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Flame,
  Leaf,
  ShieldAlert,
  Utensils,
  Share2,
  Heart,
  Plus,
  Minus,
  ShoppingBag,
  CheckCircle2,
  XCircle,
} from "lucide-react";

import { Food } from "@/types";
import { useLanguage } from "@/contexts/LanguageContext";
import { formatCurrency } from "@/lib/format";
import { optimizedImageUrl, shouldOptimizeImage } from "@/lib/cloudinary";
import { useCart } from "@/contexts/CartContext";
import FoodCard from "@/components/customer/FoodCard";
import { FoodBadges } from "@/components/customer/DietaryBadge";

interface FoodDetailProps {
  food: Food;
  relatedFoods?: Food[];
}

export default function FoodDetail({
  food,
  relatedFoods = [],
}: FoodDetailProps) {
  const { t, language } = useLanguage();
  const { addToCart, totalItems, totalAmount } = useCart();
  const [currentImageIndex, setCurrentImageIndex] = useState(0);
  const [isLiked, setIsLiked] = useState(false);
  const [quantity, setQuantity] = useState(1);

  const images = food.imageUrls?.length
    ? food.imageUrls
    : food.thumbnailUrl
      ? [food.thumbnailUrl]
      : [];
  const heroImage = images[currentImageIndex]
    ? optimizedImageUrl(images[currentImageIndex], 1280)
    : "";
  const nextImage = () =>
    setCurrentImageIndex((prev) => (prev + 1) % images.length);
  const prevImage = () =>
    setCurrentImageIndex((prev) => (prev - 1 + images.length) % images.length);

  const suggestions = relatedFoods.filter((item) => item.id !== food.id);
  const soldOut = !food.isAvailable || Boolean(food.isSoldOut);
  const backHref = food.branchId ? `/?branchId=${food.branchId}` : "/";

  const handleShare = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: t(food.name, food.nameAm, food.nameOm),
          text: t(food.description || "", food.descriptionAm, food.descriptionOm),
          url: window.location.href,
        });
      } catch {
        // Fallback silently
      }
    }
  };

  const handleAddToCart = () => {
    if (!soldOut) {
      addToCart(food, quantity);
    }
  };

  return (
    <div className="min-h-screen w-full bg-surface pb-36 font-sans relative">
      {/* Floating Action Bar */}
      <div className="fixed top-4 left-4 right-4 z-40 max-w-7xl mx-auto flex items-center justify-between pointer-events-none">
        <Link
          href={backHref}
          className="pointer-events-auto p-3.5 rounded-full bg-surface/80 hover:bg-surface text-on-surface backdrop-blur-xl shadow-md border border-outline-variant/30 transition-transform active:scale-95"
        >
          <ArrowLeft className="w-5 h-5" />
        </Link>

        <div className="flex items-center gap-2.5 pointer-events-auto">
          <button
            onClick={handleShare}
            aria-label={t("Share", "አጋራ", "Qoodi")}
            className="p-3.5 rounded-full bg-surface/80 hover:bg-surface text-on-surface backdrop-blur-xl shadow-md border border-outline-variant/30 transition-transform active:scale-95 cursor-pointer"
          >
            <Share2 className="w-5 h-5" />
          </button>
          <button
            onClick={() => setIsLiked(!isLiked)}
            aria-label={t("Favorite", "ተወዳጅ", "Jaallatamaa")}
            aria-pressed={isLiked}
            className="p-3.5 rounded-full bg-surface/80 hover:bg-surface text-on-surface backdrop-blur-xl shadow-md border border-outline-variant/30 transition-transform active:scale-95 cursor-pointer"
          >
            <Heart
              className={`w-5 h-5 transition-colors ${
                isLiked ? "fill-danger text-danger" : "text-on-surface"
              }`}
            />
          </button>
        </div>
      </div>

      {/* Hero Gallery Banner */}
      <section className="relative w-full h-[50vh] sm:h-[60vh] min-h-[360px] max-h-[650px] bg-surface-container-low group/img">
        {images.length > 0 ? (
          <>
            <Image
              src={heroImage}
              alt={t(food.name, food.nameAm, food.nameOm)}
              fill
              sizes="100vw"
              unoptimized={!shouldOptimizeImage(heroImage)}
              className="object-cover"
              priority
            />
            <div className="absolute inset-0 bg-gradient-to-t from-surface via-surface/20 to-black/30" />

            {images.length > 1 && (
              <>
                <button
                  onClick={prevImage}
                  className="absolute left-4 top-1/2 -translate-y-1/2 w-11 h-11 rounded-full bg-black/40 text-white flex items-center justify-center backdrop-blur-md hover:bg-black/60 transition-all cursor-pointer z-10"
                >
                  <ChevronLeft className="w-6 h-6" />
                </button>
                <button
                  onClick={nextImage}
                  className="absolute right-4 top-1/2 -translate-y-1/2 w-11 h-11 rounded-full bg-black/40 text-white flex items-center justify-center backdrop-blur-md hover:bg-black/60 transition-all cursor-pointer z-10"
                >
                  <ChevronRight className="w-6 h-6" />
                </button>
              </>
            )}

            {images.length > 1 && (
              <div className="absolute bottom-6 left-1/2 -translate-x-1/2 flex items-center gap-2 p-2 rounded-full bg-black/40 backdrop-blur-md z-10">
                {images.map((img, idx) => (
                  <button
                    key={idx}
                    onClick={() => setCurrentImageIndex(idx)}
                    className={`relative w-10 h-10 rounded-xl overflow-hidden border-2 transition-all cursor-pointer ${
                      idx === currentImageIndex
                        ? "border-white scale-110"
                        : "border-transparent opacity-60"
                    }`}
                  >
                    <Image
                      src={optimizedImageUrl(img, 160)}
                      alt=""
                      fill
                      sizes="80px"
                      unoptimized={!shouldOptimizeImage(img)}
                      className="object-cover"
                    />
                  </button>
                ))}
              </div>
            )}
          </>
        ) : (
          <div className="w-full h-full flex items-center justify-center font-bold text-outline">
            {t("No Image Available")}
          </div>
        )}
      </section>

      {/* Main Page Content */}
      <main className="max-w-7xl mx-auto px-4 sm:px-6 md:px-8 mt-6 space-y-10">
        {/* Title & Header */}
        <div className="space-y-4 border-b border-outline-variant/30 pb-8">
          <div className="flex flex-wrap items-center gap-2">
            <FoodBadges food={food} size="md" />
            <span
              className={`px-3.5 py-1 rounded-full text-xs font-bold uppercase tracking-wider border ${
                !soldOut
                  ? "bg-success/10 text-success border-success/20"
                  : "bg-danger/10 text-danger border-danger/20"
              }`}
            >
              {!soldOut
                ? t("In Stock", "አለ", "Jira")
                : t("Sold Out", "አልቋል", "Gabaabaa")}
            </span>
          </div>

          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div>
              <h1
                className={`text-3xl sm:text-4xl md:text-5xl font-black text-on-surface tracking-tight ${
                  language === "am" ? "font-amharic" : ""
                }`}
              >
                {t(food.name, food.nameAm, food.nameOm)}
              </h1>
              {food.nameAm && language !== "am" && (
                <p className="text-base font-amharic text-outline mt-1">
                  {food.nameAm}
                </p>
              )}
              {food.nameOm && language === "en" && (
                <p className="text-sm text-outline mt-1">{food.nameOm}</p>
              )}
            </div>

            <div className="self-start md:self-auto flex items-baseline gap-1 bg-primary/10 border border-primary/20 px-6 py-3 rounded-2xl">
              <span className="text-sm font-bold text-primary mr-1">
                {t("Price", "ዋጋ", "Gatii")}:
              </span>
              <span className="text-3xl sm:text-4xl font-black tabular-nums text-primary">
                {formatCurrency(food.price)}
              </span>
            </div>
          </div>
        </div>

        {/* Dietary and Features Strip */}
        {(() => {
          const tiles = [];
          if (food.isSpicy) {
            tiles.push({
              Icon: Flame,
              bg: "bg-danger/10 border-danger/20 text-danger",
              title: t("Spice Level", "ቃሪያ", "Sadarkaa Qaraa'aa"),
              value: t("Spicy", "ቅመም", "Qaraa'a"),
            });
          }
          if (food.isVegan) {
            tiles.push({
              Icon: Leaf,
              bg: "bg-success/10 border-success/20 text-success",
              title: t("Diet", "አመጋገብ", "Nyaata"),
              value: t("Vegan", "ቪጋን", "Vegaanii"),
            });
          }
          if (food.isGlutenFree) {
            tiles.push({
              Icon: ShieldAlert,
              bg: "bg-warning/10 border-warning/20 text-warning",
              title: t("Allergens", "አለርጂዎች", "Allerjii"),
              value: t("Gluten Free", "ግሉተን የለውም", "Glutan Hin Qabne"),
            });
          }

          if (tiles.length === 0) {
            return (
              <div className="flex flex-wrap gap-2">
                <span
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full border text-xs font-bold ${
                    !soldOut
                      ? "bg-success-container text-on-success-container border-success/30"
                      : "bg-danger-container text-on-danger-container border-danger/30"
                  }`}
                >
                  {!soldOut ? (
                    <CheckCircle2 className="w-3.5 h-3.5" />
                  ) : (
                    <XCircle className="w-3.5 h-3.5" />
                  )}
                  {!soldOut
                    ? t("Ready to order", "አሁን ማዘዝ ይቻላል", "Ajajaaf Qophaa'e")
                    : t("Out of stock", "አልተገኘም", "Hin Argamu")}
                </span>
              </div>
            );
          }

          return (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              <div className="p-5 rounded-2xl bg-surface-container-low border border-outline-variant/30 flex flex-col items-center text-center">
                <Utensils className="w-6 h-6 text-primary mb-1.5" />
                <span className="text-[10px] uppercase font-bold text-outline">
                  {t("Availability", "ሁኔታ", "Argamuu")}
                </span>
                <span className="text-sm font-bold text-on-surface mt-0.5">
                  {!soldOut
                    ? t("Ready to order", "አሁን ማዘዝ ይቻላል", "Ajajaaf Qophaa'e")
                    : t("Out of stock", "አልተገኘም", "Hin Argamu")}
                </span>
              </div>

              {tiles.map(({ Icon, bg, title, value }) => (
                <div
                  key={title}
                  className={`p-5 rounded-2xl border ${bg} flex flex-col items-center text-center`}
                >
                  <Icon className="w-6 h-6 mb-1.5" />
                  <span className="text-[10px] uppercase font-bold">
                    {title}
                  </span>
                  <span className="text-sm font-bold mt-0.5">{value}</span>
                </div>
              ))}
            </div>
          );
        })()}

        {/* Description Section */}
        <div className="space-y-3">
          <h2 className="text-xl font-bold text-on-surface">
            {t("Description", "መግለጫ", "Ibsa")}
          </h2>
          <p
            className={`text-base text-on-surface-muted leading-relaxed ${
              language === "am" ? "font-amharic" : ""
            }`}
          >
            {t(food.description || "", food.descriptionAm, food.descriptionOm)}
          </p>
        </div>

        {/* Suggestions Section */}
        {suggestions.length > 0 && (
          <div className="space-y-6 pt-6 border-t border-outline-variant/30">
            <h2 className="text-2xl font-bold text-on-surface">
              {t("You Might Also Like", "ተዛማጅ ምግቦች", "Nyaatota Walfakkaatan")}
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {suggestions.slice(0, 3).map((item) => (
                <FoodCard key={item.id} food={item} onAddToCart={addToCart} />
              ))}
            </div>
          </div>
        )}
      </main>

      {/* Floating Checkout Cart Bar (Matching CustomerMenu UI) */}
      {totalItems > 0 && (
        <div className="fixed bottom-24 left-4 right-4 z-40 max-w-xl mx-auto">
          <Link
            href="/checkout"
            className="flex items-center justify-between px-6 py-3.5 bg-primary text-on-primary rounded-full shadow-2xl hover:opacity-95 transition-transform active:scale-98"
          >
            <div className="flex items-center gap-3">
              <div className="relative">
                <ShoppingBag className="w-6 h-6" />
                <span className="absolute -top-2 -right-2 bg-accent text-white text-[10px] font-bold w-5 h-5 rounded-full flex items-center justify-center border-2 border-primary">
                  {totalItems}
                </span>
              </div>
              <span className="font-bold text-sm">
                {t("View Cart", "ትዕዛዝ ተመልከት", "Gaarii Ilaali")}
              </span>
            </div>
            <span className="font-extrabold text-base tabular-nums">
              {formatCurrency(totalAmount)}
            </span>
          </Link>
        </div>
      )}

      {/* Sticky Bottom Order Bar */}
      <div className="fixed bottom-0 left-0 right-0 z-40 bg-surface/95 backdrop-blur-xl border-t border-outline-variant/40 p-4 shadow-2xl">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-4">
          {/* Quantity Controls */}
          <div className="flex items-center gap-3 bg-surface-container-low border border-outline-variant/50 rounded-full p-1.5">
            <button
              onClick={() => setQuantity((q) => Math.max(1, q - 1))}
              className="w-10 h-10 rounded-full bg-surface hover:bg-surface-container flex items-center justify-center font-bold text-on-surface transition-colors active:scale-90 cursor-pointer"
              aria-label={t("Decrease quantity", "ቁጥር ቀንስ", "Baay'ina Hir'isi")}
            >
              <Minus className="w-4 h-4" />
            </button>
            <span className="font-bold text-lg px-2 min-w-[1.5rem] text-center text-on-surface">
              {quantity}
            </span>
            <button
              onClick={() => setQuantity((q) => q + 1)}
              className="w-10 h-10 rounded-full bg-surface hover:bg-surface-container flex items-center justify-center font-bold text-on-surface transition-colors active:scale-90 cursor-pointer"
              aria-label={t("Increase quantity", "ቁጥር ጨምር", "Baay'ina Dabali")}
            >
              <Plus className="w-4 h-4" />
            </button>
          </div>

          {/* Add to Cart CTA Button */}
          <button
            onClick={handleAddToCart}
            disabled={soldOut}
            className="flex-1 max-w-md py-4 px-6 bg-primary text-on-primary rounded-full font-bold text-base shadow-lg flex items-center justify-between disabled:opacity-50 active:scale-98 transition-transform cursor-pointer"
          >
            <div className="flex items-center gap-2">
              <ShoppingBag className="w-5 h-5" />
              <span>{t("Add to Order", "ወደ ትዕዛዝ ጨምር", "Gara Ajajaatti Dabali")}</span>
            </div>
            <span className="font-extrabold tabular-nums">
              {formatCurrency(food.price * quantity)}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
