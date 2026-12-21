"use client";

import { motion, type Variants } from "framer-motion";
import { Utensils, Plus, Minus, PackageX } from "lucide-react";
import Image from "next/image";

interface FoodQuickGridProps {
  foods: Array<{
    id: string;
    name: string;
    price: number;
    imageUrl?: string;
    isAvailable: boolean;
    categoryId: string;
  }>;
  quantities: Record<string, number>;
  onAdd: (foodId: string) => void;
  onRemove: (foodId: string) => void;
  className?: string;
}

const containerVariants: Variants = {
  hidden: {},
  visible: {
    transition: { staggerChildren: 0.04 },
  },
};

const cardVariants: Variants = {
  hidden: { opacity: 0, y: 16 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.25, ease: [0.25, 0.1, 0.25, 1] } },
};

export default function FoodQuickGrid({
  foods,
  quantities,
  onAdd,
  onRemove,
  className,
}: FoodQuickGridProps) {
  return (
    <div className={`flex-1 overflow-y-auto ${className ?? ""}`}>
      <motion.div
        className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3"
        variants={containerVariants}
        initial="hidden"
        animate="visible"
      >
        {foods.map((food) => {
          const qty = quantities[food.id] ?? 0;
          const unavailable = !food.isAvailable;

          return (
            <motion.div
              key={food.id}
              variants={cardVariants}
              whileTap={!unavailable ? { scale: 0.96 } : undefined}
              onClick={() => {
                if (!unavailable) onAdd(food.id);
              }}
              className={`relative bg-surface-container-lowest rounded-xl border border-outline-variant/20 overflow-hidden cursor-pointer select-none hover:border-primary/40 hover:shadow-md transition-all ${
                unavailable ? "opacity-50" : ""
              }`}
            >
              {/* Quantity badge */}
              {qty > 0 && (
                <div className="absolute top-2 right-2 z-10 w-6 h-6 rounded-full bg-red-500 text-white flex items-center justify-center text-[11px] font-black shadow-md">
                  {qty}
                </div>
              )}

              {/* Unavailable badge */}
              {unavailable && (
                <div className="absolute top-2 left-2 z-10 flex items-center gap-1 bg-red-600/90 text-white px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider backdrop-blur-md">
                  <PackageX className="w-3 h-3" />
                  Unavailable
                </div>
              )}

              {/* Image */}
              {food.imageUrl ? (
                <div className="relative h-24 w-full bg-surface-container-low">
                  <Image
                    src={food.imageUrl}
                    alt={food.name}
                    fill
                    sizes="(max-width: 768px) 50vw, 25vw"
                    className="object-cover"
                  />
                </div>
              ) : (
                <div className="h-24 w-full bg-surface-container-low flex items-center justify-center">
                  <Utensils className="w-8 h-8 text-outline/40" />
                </div>
              )}

              {/* Info */}
              <div className="p-3 space-y-1">
                <h3 className="font-bold text-sm text-on-surface leading-snug line-clamp-2">
                  {food.name}
                </h3>
                <p className="text-on-surface font-black text-sm">
                  {food.price.toLocaleString()}{" "}
                  <span className="text-xs font-bold text-outline">ETB</span>
                </p>
              </div>

              {/* Stepper overlay */}
              {qty > 0 && (
                <div className="absolute bottom-3 right-3 z-10 flex gap-1 items-center bg-surface-container-lowest/90 backdrop-blur-md rounded-lg p-1 shadow-md">
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      onRemove(food.id);
                    }}
                    className="w-6 h-6 rounded-lg bg-primary text-on-primary flex items-center justify-center hover:bg-primary/80 transition-colors"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <span className="w-5 text-center text-xs font-black text-on-surface">
                    {qty}
                  </span>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      onAdd(food.id);
                    }}
                    className="w-6 h-6 rounded-lg bg-primary text-on-primary flex items-center justify-center hover:bg-primary/80 transition-colors"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </motion.div>
          );
        })}
      </motion.div>
    </div>
  );
}
