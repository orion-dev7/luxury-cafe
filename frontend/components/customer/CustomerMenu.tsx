"use client";

import {
  useEffect,
  useState,
  CSSProperties,
  useMemo,
  useRef,
  useCallback,
} from "react";
import Image from "next/image";
import { Search, Store, Phone, MapPin, Clock, Globe, WifiOff } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";

import { Category, Food, Promotion, RestaurantSettings } from "@/types";
import { useLanguage } from "@/contexts/LanguageContext";
import { useCart } from "@/contexts/CartContext";
import { useOnline } from "@/hooks/useOnline";
import { publicApi } from "@/lib/api/public";
import { isCategoryAvailableNow } from "@/utils/timeFilter";
import {
  saveMenuToCache,
  loadMenuFromCache,
  type MenuCache,
} from "@/lib/menuCache";

import CustomerHeader from "@/components/customer/Header";
import FoodCard from "@/components/customer/FoodCard";
import PromoCarousel from "@/components/customer/PromoCarousel";
import CategoryPills from "@/components/customer/CategoryPills";
import CartBar from "@/components/customer/CartBar";
import SmartUpsellModal from "@/components/customer/SmartUpsellModal";
import CallWaiterButton from "@/components/customer/CallWaiterButton";
import { ActiveOrderBanner } from "@/components/customer/ActiveOrderBanner";
import { CartToast } from "@/components/customer/CartToast";

function FacebookIcon({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg
      className={className}
      fill="currentColor"
      viewBox="0 0 24 24"
      aria-hidden="true"
    >
      <path
        fillRule="evenodd"
        d="M22 12c0-5.523-4.477-10-10-10S2 6.477 2 12c0 4.991 3.657 9.128 8.438 9.878v-6.987h-2.54V12h2.54V9.797c0-2.506 1.492-3.89 3.777-3.89 1.094 0 2.238.195 2.238.195v2.46h-1.26c-1.243 0-1.63.771-1.63 1.562V12h2.773l-.443 2.89h-2.33v6.988C18.343 21.128 22 16.988 22 12z"
        clipRule="evenodd"
      />
    </svg>
  );
}

function InstagramIcon({ className = "w-4 h-4" }: { className?: string }) {
  return (
    <svg
      className={className}
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      viewBox="0 0 24 24"
      aria-hidden="true"
    >
      <rect width="20" height="20" x="2" y="2" rx="5" ry="5" />
      <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
      <line x1="17.5" x2="17.51" y1="6.5" y2="6.5" />
    </svg>
  );
}

interface CustomerMenuProps {
  settings: RestaurantSettings;
  categories: Category[];
  foods: Food[];
  promotions: Promotion[];
  branchId?: string;
}

interface FlightItem {
  id: number;
  from: { x: number; y: number };
  to: { x: number; y: number };
  image?: string;
}

export default function CustomerMenu({
  settings,
  categories,
  foods,
  promotions,
  branchId,
}: CustomerMenuProps) {
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const { t, language } = useLanguage();
  const { addToCart, draftOrderId, clearDraftOrder } = useCart();
  const [lastAddedItem, setLastAddedItem] = useState<Food | null>(null);

  const online = useOnline();
  const [cachedMenu] = useState<MenuCache | null>(() => {
    if (typeof window === "undefined") return null;
    const cache = loadMenuFromCache();
    return cache.foods.length > 0 ? cache : null;
  });

  // Persist the last good menu payload for offline fallback.
  useEffect(() => {
    if (foods.length > 0) {
      saveMenuToCache({ settings, categories, foods, promotions });
    }
  }, [settings, categories, foods, promotions]);

  const usingCachedMenu =
    !online && foods.length === 0 && !!cachedMenu && cachedMenu.foods.length > 0;

  // Effective data: live server payload when online, otherwise the cached menu.
  const effectiveSettings = foods.length > 0 ? settings : cachedMenu?.settings ?? settings;
  const effectiveCategories =
    categories.length > 0 ? categories : cachedMenu?.categories ?? categories;
  const effectiveFoods = foods.length > 0 ? foods : cachedMenu?.foods ?? foods;
  const effectivePromotions =
    promotions.length > 0 ? promotions : cachedMenu?.promotions ?? promotions;

  const [upsellModalOpen, setUpsellModalOpen] = useState(false);
  const [activeCrossSells, setActiveCrossSells] = useState<Food[]>([]);

  // Fly-to-cart animation
  const [flight, setFlight] = useState<FlightItem | null>(null);
  const flightCounter = useRef(0);
  const flightTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const draftVerifiedRef = useRef(false);

  useEffect(() => {
    if (branchId) {
      publicApi.trackMenuView(branchId).catch(() => {});
    }

    if (draftVerifiedRef.current) return;
    draftVerifiedRef.current = true;

    if (typeof window !== "undefined" && draftOrderId) {
      publicApi
        .getOrderById(draftOrderId)
        .catch((err) => {
          if (err?.status === 404 || err?.response?.status === 404) {
            clearDraftOrder();
          }
        });
    }
  }, [branchId, draftOrderId, clearDraftOrder]);

  const availableCategories = useMemo(() => {
    return effectiveCategories.filter((category) => isCategoryAvailableNow(category));
  }, [effectiveCategories]);

  const filteredFoods = useMemo(() => {
    const normalizedSearch = searchQuery.toLowerCase().trim();

    return effectiveFoods.filter((food) => {
      const parentCat = effectiveCategories.find((c) => c.id === food.categoryId);
      if (parentCat && !isCategoryAvailableNow(parentCat)) return false;

      const matchesCategory =
        selectedCategory === null || food.categoryId === selectedCategory;

      const matchesSearch =
        !normalizedSearch ||
        (food.name || "").toLowerCase().includes(normalizedSearch) ||
        (food.nameAm || "").toLowerCase().includes(normalizedSearch) ||
        (food.description || "").toLowerCase().includes(normalizedSearch) ||
        (food.descriptionAm || "").toLowerCase().includes(normalizedSearch);

      return matchesCategory && matchesSearch;
    });
  }, [effectiveFoods, effectiveCategories, selectedCategory, searchQuery]);

  const promotionByFoodId = useMemo(() => {
    const map = new Map<string, Promotion>();
    for (const promotion of effectivePromotions) {
      if (!promotion.foodId) continue;
      if (!map.has(promotion.foodId)) {
        map.set(promotion.foodId, promotion);
      }
    }
    return map;
  }, [effectivePromotions]);

  // Search mode: pills behave as filters
  const handleFilterCategory = useCallback((categoryId: string | null) => {
    setSelectedCategory(categoryId);
  }, []);

  // Promo tap → scroll to the promoted food's card
  const handleScrollToFood = useCallback((foodId: string) => {
    setSearchQuery("");
    setSelectedCategory(null);
    setTimeout(() => {
      const el = document.querySelector(`[data-food-id="${foodId}"]`);
      el?.scrollIntoView({ behavior: "smooth", block: "center" });
    }, 120);
  }, []);

  const handleAddToCartWithUpsell = (food: Food) => {
    addToCart(food, 1);

    if (food.crossSellItemIds && food.crossSellItemIds.length > 0) {
      const crossSellFoods = effectiveFoods.filter((f) =>
        food.crossSellItemIds?.includes(f.id),
      );
      if (crossSellFoods.length > 0) {
        setLastAddedItem(food);
        setActiveCrossSells(crossSellFoods);
        setUpsellModalOpen(true);
      }
    }
  };

  // Capture "Add" clicks from food cards to launch the fly-to-cart animation
  const handleAddCapture = (e: React.MouseEvent<HTMLDivElement>) => {
    const btn = (e.target as HTMLElement).closest("[data-add-cart]");
    if (!btn) return;

    const card = (e.target as HTMLElement).closest("[data-food-id]");
    const image = card?.querySelector("img") as HTMLImageElement | null;

    const from = {
      x: btn.getBoundingClientRect().left + btn.getBoundingClientRect().width / 2,
      y: btn.getBoundingClientRect().top,
    };

    // Resolve the cart bar position after it mounts (post-add render)
    if (flightTimer.current) clearTimeout(flightTimer.current);
    flightTimer.current = setTimeout(() => {
      const bar = document.querySelector('a[href="/checkout"]');
      let to = { x: window.innerWidth - 40, y: window.innerHeight - 40 };
      if (bar) {
        const rect = bar.getBoundingClientRect();
        to = { x: rect.right - 18, y: rect.top + 18 };
      }

      flightCounter.current += 1;
      setFlight({
        id: flightCounter.current,
        from,
        to,
        image: image?.src || undefined,
      });
    }, 40);
  };

  const dynamicThemeStyle: CSSProperties = {
    ...(effectiveSettings?.settings?.primaryColor
      ? { "--color-primary": effectiveSettings.settings.primaryColor }
      : {}),
    ...(effectiveSettings?.settings?.secondaryColor
      ? { "--color-secondary": effectiveSettings.settings.secondaryColor }
      : {}),
  } as CSSProperties;

  const phone =
    effectiveSettings?.phone ||
    (effectiveSettings as unknown as { phone?: string })?.phone;
  const address =
    effectiveSettings?.address ||
    (effectiveSettings as unknown as { address?: string })?.address;
  const operatingHours =
    effectiveSettings?.operatingHours ||
    (effectiveSettings as unknown as { operatingHours?: string })?.operatingHours;
  const websiteUrl =
    effectiveSettings?.websiteUrl ||
    (effectiveSettings as unknown as { websiteUrl?: string })?.websiteUrl;
  const instagramUrl =
    effectiveSettings?.instagramUrl ||
    (effectiveSettings as unknown as { instagramUrl?: string })?.instagramUrl;
  const facebookUrl =
    effectiveSettings?.facebookUrl ||
    (effectiveSettings as unknown as { facebookUrl?: string })?.facebookUrl;

  const renderFoods = (foodList: Food[]) =>
    foodList.map((food, i) => (
      <div key={food.id} data-food-id={food.id}>
        <motion.div
          layout
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: Math.min(i * 0.04, 0.5), duration: 0.3 }}
        >
          <FoodCard
            food={food}
            promotion={promotionByFoodId.get(food.id)}
            onAddToCart={handleAddToCartWithUpsell}
            priority={i < 4}
          />
        </motion.div>
      </div>
    ));

  return (
    <div
      style={dynamicThemeStyle}
      className="min-h-screen shadow-2xl pb-28 relative bg-surface font-sans"
    >
      <CustomerHeader settings={effectiveSettings} />

      {/* Cached-menu notice when serving saved data offline */}
      {usingCachedMenu && (
        <div className="bg-surface-container-high border-b border-outline-variant/40 py-2.5 px-4 text-center">
          <p className="text-xs font-semibold text-on-surface-muted flex items-center justify-center gap-2">
            <WifiOff className="w-3.5 h-3.5 shrink-0" />
            <span>
              {t(
                "You're offline — showing the saved menu.",
                "ከመስመር ውጭ ነዎት — የተቀመጠውን ምናሌ እያሳየን ነው።",
              )}
            </span>
          </p>
        </div>
      )}

      {/* Active Order Banner */}
      {draftOrderId && <ActiveOrderBanner />}

      {/* Closed Banner */}
      {effectiveSettings && effectiveSettings.isOpen === false && (
        <div className="bg-warning/10 border-b border-warning/20 py-3 px-4 text-center">
          <p className="text-xs md:text-sm font-semibold text-warning flex items-center justify-center gap-2">
            <Store className="w-4 h-4 shrink-0" />
            <span>
              {t("We are currently closed for orders.", "ለጊዜው ትእዛዝ አንቀበልም::")}
            </span>
          </p>
        </div>
      )}

      {/* Promotions Carousel */}
      <PromoCarousel promotions={effectivePromotions} onSelectFood={handleScrollToFood} />

      {/* Sticky Navigation & Search */}
      <div className="sticky top-0 z-20 backdrop-blur-xl bg-surface/85 pt-4 pb-3 space-y-4 px-4 md:px-8 border-b border-black/5 mt-4">
        <div className="max-w-7xl mx-auto space-y-3">
          {/* Search */}
          <div className="relative max-w-xl">
            <input
              type="text"
              placeholder={t("Search delicacies...", "ምግብ ይፈልጉ...")}
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              className={`w-full px-4 py-3 pl-11 rounded-full text-sm md:text-base border-0 transition-all shadow-inner focus:outline-none focus:ring-2 bg-surface-container-low text-on-surface focus:ring-primary ${
                language === "am" ? "font-amharic" : ""
              }`}
            />
            <Search className="w-5 h-5 absolute left-4 top-1/2 -translate-y-1/2 opacity-50 text-outline" />
          </div>

          {/* Category pills — always act as filters */}
          <CategoryPills
            categories={availableCategories}
            activeId={selectedCategory}
            mode="filter"
            onSelect={handleFilterCategory}
          />
        </div>
      </div>

      {/* Food grid */}
      <div onClickCapture={handleAddCapture} className="p-4 md:p-8 max-w-7xl mx-auto">
        {filteredFoods.length === 0 ? (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="text-center py-20 px-4 rounded-2xl border border-dashed border-outline-variant"
          >
            <p
              className={`text-base font-medium text-outline ${
                language === "am" ? "font-amharic" : ""
              }`}
            >
              {t(
                "No delicious items match your search.",
                "ምንም የሚዛመድ የምግብ አይነት አልተገኘም።",
              )}
            </p>
          </motion.div>
        ) : (
          <motion.div
            layout
            className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 md:gap-6"
          >
            <AnimatePresence mode="popLayout">
              {renderFoods(filteredFoods)}
            </AnimatePresence>
          </motion.div>
        )}
      </div>

      {/* Floating Waiter Call Button */}
      <CallWaiterButton />

      {/* Floating Checkout Cart Bar */}
      <CartBar />

      {/* Fly-to-cart animation */}
      <AnimatePresence>
        {flight && (
          <motion.div
            key={flight.id}
            initial={{ opacity: 1, scale: 0.6, x: flight.from.x - 12, y: flight.from.y - 12 }}
            animate={{ opacity: [1, 1, 0.6], scale: 0.4, x: flight.to.x - 12, y: flight.to.y - 12 }}
            exit={{ opacity: 0, scale: 0.2 }}
            transition={{ duration: 0.55, ease: [0.3, 0.9, 0.4, 1] }}
            onAnimationComplete={() => setFlight(null)}
            className="fixed top-0 left-0 z-[70] pointer-events-none"
          >
            <div className="w-6 h-6 rounded-full bg-accent shadow-lg flex items-center justify-center">
              {flight.image ? (
                <Image
                  src={flight.image}
                  alt=""
                  width={24}
                  height={24}
                  unoptimized={true}
                  className="w-6 h-6 rounded-full object-cover"
                />
              ) : (
                <span className="w-6 h-6 rounded-full bg-accent" />
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Smart Upsell Modal */}
      <SmartUpsellModal
        isOpen={upsellModalOpen}
        onClose={() => setUpsellModalOpen(false)}
        addedItem={lastAddedItem}
        items={activeCrossSells}
        onAddUpsell={(food) => addToCart(food, 1)}
      />

      {/* Footer */}
      <footer className="mt-12 border-t border-outline-variant/30 pt-8 px-4 md:px-8 max-w-7xl mx-auto text-on-surface-muted">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 text-xs md:text-sm">
          <div className="space-y-2">
            <h4
              className={`font-bold text-base text-on-surface ${
                language === "am" ? "font-amharic" : ""
              }`}
            >
              {t(effectiveSettings?.name, effectiveSettings?.nameAm)}
            </h4>
          </div>

          <div className="space-y-2">
            <h4 className="font-semibold text-on-surface">
              {t("Contact & Location", "አድራሻ እና ስልክ")}
            </h4>
            {phone && (
              <div className="flex items-center gap-2 opacity-80">
                <Phone className="w-4 h-4 text-primary" />
                <a href={`tel:${phone}`} className="hover:underline">
                  {phone}
                </a>
              </div>
            )}
            {address && (
              <div className="flex items-center gap-2 opacity-80">
                <MapPin className="w-4 h-4 text-primary shrink-0" />
                <span>{address}</span>
              </div>
            )}
            {operatingHours && (
              <div className="flex items-center gap-2 opacity-80">
                <Clock className="w-4 h-4 text-primary shrink-0" />
                <span>{operatingHours}</span>
              </div>
            )}
          </div>

          <div className="space-y-2">
            <h4 className="font-semibold text-on-surface">
              {t("Follow Us", "ተከተሉን")}
            </h4>
            <div className="flex items-center space-x-3 pt-1">
              {websiteUrl && (
                <a
                  href={websiteUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="p-2 rounded-full bg-surface-container-low hover:bg-surface-container transition-colors text-primary"
                  aria-label="Website"
                >
                  <Globe className="w-4 h-4" />
                </a>
              )}
              {instagramUrl && (
                <a
                  href={instagramUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="p-2 rounded-full bg-surface-container-low hover:bg-surface-container transition-colors text-primary"
                  aria-label="Instagram"
                >
                  <InstagramIcon className="w-4 h-4" />
                </a>
              )}
              {facebookUrl && (
                <a
                  href={facebookUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="p-2 rounded-full bg-surface-container-low hover:bg-surface-container transition-colors text-primary"
                  aria-label="Facebook"
                >
                  <FacebookIcon className="w-4 h-4" />
                </a>
              )}
            </div>
          </div>
        </div>
      </footer>

      {/* Cart Toast Notification */}
      <CartToast />
    </div>
  );
}