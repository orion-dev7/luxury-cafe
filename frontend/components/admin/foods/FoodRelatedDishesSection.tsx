"use client";

import { X } from "lucide-react";

import { useLanguage } from "@/contexts/LanguageContext";
import { MAX_RELATED_FOODS } from "@/lib/foodOptions";
import type { Food } from "@/types";

interface FoodRelatedDishesSectionProps {
  relatedFoodIds: string[];
  selectedPairings: Array<{ id: string; food?: Food }>;
  pairingCandidates: Food[];
  loading: boolean;
  onAdd: (foodId: string) => void;
  onRemove: (foodId: string) => void;
}

export default function FoodRelatedDishesSection({
  relatedFoodIds,
  selectedPairings,
  pairingCandidates,
  loading,
  onAdd,
  onRemove,
}: FoodRelatedDishesSectionProps) {
  const { t } = useLanguage();

  return (
    <div className="space-y-2 rounded-xl border border-outline-variant/50 bg-surface-container-low/40 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-xs font-bold uppercase tracking-wider text-on-surface-muted">
          {t("Goes well with", "ከዚህ ጋር ይስማማል", "Wajjin ni walsima")}{" "}
          <span className="font-normal text-on-surface-faint tabular-nums">
            ({relatedFoodIds.length}/{MAX_RELATED_FOODS})
          </span>
        </h3>
        <p className="text-[11px] text-on-surface-faint">
          {t(
            "Curated pairings from this branch. Empty falls back to popular picks.",
            "ከዚህ ቅርንጫፍ የተመረጡ ጥምሮች። ባዶ ከሆነ ተወዳጅ ምርጦች ይታያሉ።",
            "Cimoonni damee kanaa irraa filataman. Duwwaa ta'ee durtii filannoo jaallatamoo agarsiisa.",
          )}
        </p>
      </div>

      {relatedFoodIds.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {selectedPairings.map(({ id, food }) => (
            <span
              key={id}
              className="inline-flex items-center gap-1 rounded-full border border-outline-variant/60 bg-surface-container-lowest px-2.5 py-1 text-xs font-semibold text-on-surface"
            >
              {food
                ? t(food.name, food.nameAm, food.nameOm)
                : t("Unavailable item", "የማይገኝ እቃ", "Meeshaa hin argamne")}
              <button
                type="button"
                onClick={() => onRemove(id)}
                aria-label={t(
                  "Remove paired dish",
                  "የተጣመረውን ምግብ አስወግድ",
                  "Nyaata walsimsiise haqi",
                )}
                className="ml-0.5 rounded-full p-0.5 text-on-surface-muted hover:bg-surface-container hover:text-danger"
              >
                <X className="h-3 w-3" aria-hidden="true" />
              </button>
            </span>
          ))}
        </div>
      )}

      <div>
        <label
          htmlFor="food-related-picker"
          className="mb-1 block text-[11px] font-semibold text-on-surface"
        >
          {t("Add a paired dish", "የተጣመረ ምግብ ጨምር", "Nyaata walsimsiisu dabali")}
        </label>
        <select
          id="food-related-picker"
          value=""
          disabled={
            relatedFoodIds.length >= MAX_RELATED_FOODS ||
            pairingCandidates.length === 0
          }
          onChange={(event) => onAdd(event.target.value)}
          className="w-full rounded-lg border border-outline-variant/60 bg-surface-container-lowest px-2.5 py-2 text-sm text-on-surface focus:border-primary focus:outline-none disabled:opacity-55"
        >
          <option value="">
            {loading
              ? t("Loading dishes…", "ምግቦችን በመጫን ላይ…", "Nyaatota fe'aa jira…")
              : relatedFoodIds.length >= MAX_RELATED_FOODS
                ? t(
                    "Maximum pairings selected",
                    "ከፍተኛው የጥምሮች ብዛት ተመርጧል",
                    "Baay'inni cimaa filatame ga'eera",
                  )
                : pairingCandidates.length === 0
                  ? t(
                      "No other dishes on this branch",
                      "በዚህ ቅርንጫፍ ሌላ ምግብ የለም",
                      "Damee kana irratti nyaanni biraa hin jiru",
                    )
                  : t(
                      "Choose a dish…",
                      "ምግብ ይምረጡ…",
                      "Nyaata filadhu…",
                    )}
          </option>
          {pairingCandidates
            .filter((food) => !relatedFoodIds.includes(food.id))
            .map((food) => (
              <option key={food.id} value={food.id}>
                {t(food.name, food.nameAm, food.nameOm)}
              </option>
            ))}
        </select>
      </div>
    </div>
  );
}
