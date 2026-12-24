import type { Food } from "@/types";

/** Fields that must be filled for a menu item to be complete in all languages. */
export type CompletenessField =
  | "nameAm"
  | "nameOm"
  | "descriptionAm"
  | "descriptionOm";

export type CompletenessLanguage = "am" | "om";

export interface FoodCompleteness {
  complete: boolean;
  missing: CompletenessField[];
  missingCount: number;
  missingLanguages: CompletenessLanguage[];
  missingByLanguage: Record<CompletenessLanguage, CompletenessField[]>;
}

type CompletenessSource = Pick<
  Partial<Food>,
  "nameAm" | "nameOm" | "descriptionAm" | "descriptionOm"
>;

const LANGUAGE_FIELDS: Record<CompletenessLanguage, CompletenessField[]> = {
  am: ["nameAm", "descriptionAm"],
  om: ["nameOm", "descriptionOm"],
};

const ALL_FIELDS: CompletenessField[] = [
  "nameAm",
  "descriptionAm",
  "nameOm",
  "descriptionOm",
];

const hasText = (value: unknown): boolean =>
  typeof value === "string" && value.trim().length > 0;

/**
 * Per-item trilingual completeness: Amharic/Oromo name and description must be
 * non-empty. Returns the missing fields overall and grouped by language so the
 * menu list can show a compact, non-blocking indicator.
 */
export function foodCompleteness(food: CompletenessSource): FoodCompleteness {
  const missing = ALL_FIELDS.filter((field) => !hasText(food[field]));
  const missingByLanguage: Record<CompletenessLanguage, CompletenessField[]> = {
    am: LANGUAGE_FIELDS.am.filter((field) => missing.includes(field)),
    om: LANGUAGE_FIELDS.om.filter((field) => missing.includes(field)),
  };
  const missingLanguages = (Object.keys(missingByLanguage) as CompletenessLanguage[]).filter(
    (language) => missingByLanguage[language].length > 0,
  );
  return {
    complete: missing.length === 0,
    missing,
    missingCount: missing.length,
    missingLanguages,
    missingByLanguage,
  };
}

export function countIncompleteFoods(foods: readonly CompletenessSource[]): number {
  let count = 0;
  for (const food of foods) {
    if (!foodCompleteness(food).complete) count += 1;
  }
  return count;
}

export function filterFoodsByCompleteness<T extends CompletenessSource>(
  foods: readonly T[],
  onlyIncomplete: boolean,
): T[] {
  if (!onlyIncomplete) return [...foods];
  return foods.filter((food) => !foodCompleteness(food).complete);
}

/** Immutable array move with index validation; invalid ranges return a copy. */
export function moveArrayItem<T>(
  items: readonly T[],
  from: number,
  to: number,
): T[] {
  const copy = [...items];
  if (
    !Number.isInteger(from) ||
    !Number.isInteger(to) ||
    from < 0 ||
    to < 0 ||
    from >= copy.length ||
    to >= copy.length ||
    from === to
  ) {
    return copy;
  }
  const [moved] = copy.splice(from, 1);
  copy.splice(to, 0, moved);
  return copy;
}

/** Move the chosen gallery item to the first position (primary image). */
export function setPrimaryArrayItem<T>(
  items: readonly T[],
  index: number,
): T[] {
  if (!Number.isInteger(index) || index <= 0 || index >= items.length) {
    return [...items];
  }
  return moveArrayItem(items, index, 0);
}
