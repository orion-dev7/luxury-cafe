import type { Allergen, Food, FoodOption, FoodOptionGroup } from "@/types";

export const MAX_OPTION_GROUPS = 8;
export const MAX_OPTIONS_PER_GROUP = 20;
export const MAX_RELATED_FOODS = 4;
export const MAX_PREP_MINUTES = 240;
export const MAX_PRICE_DELTA = 1_000_000;

export const ALLERGEN_ORDER: readonly Allergen[] = [
  "NUTS",
  "GLUTEN",
  "DAIRY",
  "EGGS",
  "SOY",
  "SESAME",
  "FISH",
  "SHELLFISH",
];

let fallbackIdCounter = 0;

/** Stable-enough local id for new option groups/options before the server saves. */
export function createLocalId(prefix: "grp" | "opt"): string {
  const cryptoObj = globalThis.crypto as Crypto | undefined;
  if (cryptoObj && typeof cryptoObj.randomUUID === "function") {
    return `${prefix}-${cryptoObj.randomUUID()}`;
  }
  fallbackIdCounter += 1;
  return `${prefix}-${Date.now().toString(36)}-${fallbackIdCounter}`;
}

export function createEmptyOption(sortOrder = 0): FoodOption {
  return {
    id: createLocalId("opt"),
    name: "",
    nameAm: "",
    nameOm: "",
    priceDelta: 0,
    isDefault: false,
    isAvailable: true,
    sortOrder,
  };
}

export function createEmptyOptionGroup(sortOrder = 0): FoodOptionGroup {
  return {
    id: createLocalId("grp"),
    name: "",
    nameAm: "",
    nameOm: "",
    description: "",
    descriptionAm: "",
    descriptionOm: "",
    required: false,
    minSelections: 0,
    maxSelections: 1,
    sortOrder,
    isActive: true,
    options: [createEmptyOption(0)],
  };
}

/** Deep-clone persisted option groups into editable form state, preserving ids. */
export function optionGroupsFromFood(food: Pick<Food, "optionGroups">): FoodOptionGroup[] {
  const groups = Array.isArray(food.optionGroups) ? food.optionGroups : [];
  return groups.map((group, groupIndex) => ({
    ...group,
    id: group.id || createLocalId("grp"),
    name: group.name ?? "",
    nameAm: group.nameAm ?? "",
    nameOm: group.nameOm ?? "",
    description: group.description ?? "",
    descriptionAm: group.descriptionAm ?? "",
    descriptionOm: group.descriptionOm ?? "",
    required: Boolean(group.required),
    minSelections: Number.isFinite(group.minSelections)
      ? Math.max(0, Math.floor(Number(group.minSelections)))
      : 0,
    maxSelections: Number.isFinite(group.maxSelections)
      ? Math.max(1, Math.floor(Number(group.maxSelections)))
      : 1,
    sortOrder: group.sortOrder ?? groupIndex,
    isActive: group.isActive !== false,
    options: (Array.isArray(group.options) ? group.options : []).map(
      (option, optionIndex) => ({
        ...option,
        id: option.id || createLocalId("opt"),
        name: option.name ?? "",
        nameAm: option.nameAm ?? "",
        nameOm: option.nameOm ?? "",
        priceDelta: Math.max(0, Number(option.priceDelta) || 0),
        isDefault: Boolean(option.isDefault),
        isAvailable: option.isAvailable !== false,
        sortOrder: option.sortOrder ?? optionIndex,
      }),
    ),
  }));
}

export type OptionGroupIssue =
  | { code: "too_many_groups"; count: number }
  | { code: "group_name_required"; groupIndex: number }
  | { code: "group_description_too_long"; groupIndex: number }
  | { code: "group_no_options"; groupIndex: number }
  | { code: "group_too_many_options"; groupIndex: number; count: number }
  | { code: "group_min_out_of_range"; groupIndex: number }
  | { code: "group_max_out_of_range"; groupIndex: number }
  | { code: "group_min_exceeds_max"; groupIndex: number }
  | { code: "group_required_min"; groupIndex: number }
  | { code: "group_required_no_available"; groupIndex: number }
  | { code: "option_name_required"; groupIndex: number; optionIndex: number }
  | { code: "option_name_too_long"; groupIndex: number; optionIndex: number }
  | { code: "option_delta_invalid"; groupIndex: number; optionIndex: number }
  | { code: "option_duplicate_id"; groupIndex: number; optionIndex: number }
  | { code: "group_defaults_exceed_max"; groupIndex: number };

const intValue = (value: unknown, fallback: number): number => {
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.floor(num);
};

/**
 * Live validation matching backend food write limits (8 groups, 20 options,
 * min/max coherence, unique option ids, non-negative deltas).
 */
export function validateOptionGroups(
  groups: readonly FoodOptionGroup[],
): OptionGroupIssue[] {
  const issues: OptionGroupIssue[] = [];
  if (groups.length > MAX_OPTION_GROUPS) {
    issues.push({ code: "too_many_groups", count: groups.length });
  }

  groups.forEach((group, groupIndex) => {
    const name = String(group.name ?? "").trim();
    if (!name) {
      issues.push({ code: "group_name_required", groupIndex });
    }
    const descriptions = [
      group.description,
      group.descriptionAm,
      group.descriptionOm,
    ];
    if (descriptions.some((value) => String(value ?? "").trim().length > 300)) {
      issues.push({ code: "group_description_too_long", groupIndex });
    }

    const options = Array.isArray(group.options) ? group.options : [];
    if (options.length === 0) {
      issues.push({ code: "group_no_options", groupIndex });
    }
    if (options.length > MAX_OPTIONS_PER_GROUP) {
      issues.push({
        code: "group_too_many_options",
        groupIndex,
        count: options.length,
      });
    }

    const min = intValue(group.minSelections, 0);
    const max = intValue(group.maxSelections, 1);
    if (min < 0 || min > MAX_OPTIONS_PER_GROUP) {
      issues.push({ code: "group_min_out_of_range", groupIndex });
    }
    if (max < 1 || max > MAX_OPTIONS_PER_GROUP) {
      issues.push({ code: "group_max_out_of_range", groupIndex });
    }
    if (min > max) {
      issues.push({ code: "group_min_exceeds_max", groupIndex });
    }
    if (group.required && min < 1) {
      issues.push({ code: "group_required_min", groupIndex });
    }

    const availableCount = options.filter(
      (option) => option.isAvailable !== false,
    ).length;
    if ((group.required || min > 0) && availableCount === 0) {
      issues.push({ code: "group_required_no_available", groupIndex });
    }

    const seenIds = new Set<string>();
    options.forEach((option, optionIndex) => {
      const optionName = String(option.name ?? "").trim();
      if (!optionName) {
        issues.push({ code: "option_name_required", groupIndex, optionIndex });
      }
      if (
        optionName.length > 120 ||
        String(option.nameAm ?? "").trim().length > 120 ||
        String(option.nameOm ?? "").trim().length > 120
      ) {
        issues.push({ code: "option_name_too_long", groupIndex, optionIndex });
      }
      const delta = Number(option.priceDelta);
      if (!Number.isFinite(delta) || delta < 0 || delta > MAX_PRICE_DELTA) {
        issues.push({ code: "option_delta_invalid", groupIndex, optionIndex });
      }
      const id = String(option.id ?? "").trim();
      if (!id || seenIds.has(id)) {
        issues.push({ code: "option_duplicate_id", groupIndex, optionIndex });
      }
      if (id) seenIds.add(id);
    });

    const defaults = options.filter(
      (option) => option.isDefault && option.isAvailable !== false,
    ).length;
    if (defaults > Math.max(1, max)) {
      issues.push({ code: "group_defaults_exceed_max", groupIndex });
    }
  });

  return issues;
}

/** Convert form state into a clean API payload, assigning sort orders and trimming text. */
export function optionGroupsPayload(
  groups: readonly FoodOptionGroup[],
): FoodOptionGroup[] {
  return groups.map((group, groupIndex) => {
    const options = (Array.isArray(group.options) ? group.options : []).map(
      (option, optionIndex) => {
        const nameAm = String(option.nameAm ?? "").trim();
        const nameOm = String(option.nameOm ?? "").trim();
        return {
          id: String(option.id || createLocalId("opt")).trim(),
          name: String(option.name ?? "").trim(),
          ...(nameAm ? { nameAm } : {}),
          ...(nameOm ? { nameOm } : {}),
          priceDelta: Math.max(0, Number(option.priceDelta) || 0),
          isDefault: Boolean(option.isDefault),
          isAvailable: option.isAvailable !== false,
          sortOrder: optionIndex,
        };
      },
    );
    const nameAm = String(group.nameAm ?? "").trim();
    const nameOm = String(group.nameOm ?? "").trim();
    const description = String(group.description ?? "").trim();
    const descriptionAm = String(group.descriptionAm ?? "").trim();
    const descriptionOm = String(group.descriptionOm ?? "").trim();
    const required = Boolean(group.required);
    const minSelections = Math.max(
      required ? 1 : 0,
      Math.min(MAX_OPTIONS_PER_GROUP, intValue(group.minSelections, 0)),
    );
    const maxSelections = Math.max(
      minSelections,
      Math.min(MAX_OPTIONS_PER_GROUP, Math.max(1, intValue(group.maxSelections, 1))),
    );
    return {
      id: String(group.id || createLocalId("grp")).trim(),
      name: String(group.name ?? "").trim(),
      ...(nameAm ? { nameAm } : {}),
      ...(nameOm ? { nameOm } : {}),
      ...(description ? { description } : {}),
      ...(descriptionAm ? { descriptionAm } : {}),
      ...(descriptionOm ? { descriptionOm } : {}),
      required,
      minSelections,
      maxSelections,
      sortOrder: groupIndex,
      isActive: group.isActive !== false,
      options,
    };
  });
}

export interface OptionTranslationCompleteness {
  groupsMissingAm: number;
  groupsMissingOm: number;
  optionsMissingAm: number;
  optionsMissingOm: number;
  missingCount: number;
  complete: boolean;
}

/** Count missing Amharic/Afaan Oromoo names among groups and options. */
export function optionTranslationCompleteness(
  groups: readonly FoodOptionGroup[],
): OptionTranslationCompleteness {
  const hasText = (value: unknown) =>
    typeof value === "string" && value.trim().length > 0;
  let groupsMissingAm = 0;
  let groupsMissingOm = 0;
  let optionsMissingAm = 0;
  let optionsMissingOm = 0;
  for (const group of groups) {
    if (!hasText(group.nameAm)) groupsMissingAm += 1;
    if (!hasText(group.nameOm)) groupsMissingOm += 1;
    for (const option of group.options ?? []) {
      if (!hasText(option.nameAm)) optionsMissingAm += 1;
      if (!hasText(option.nameOm)) optionsMissingOm += 1;
    }
  }
  const missingCount =
    groupsMissingAm + groupsMissingOm + optionsMissingAm + optionsMissingOm;
  return {
    groupsMissingAm,
    groupsMissingOm,
    optionsMissingAm,
    optionsMissingOm,
    missingCount,
    complete: missingCount === 0,
  };
}

/** Same-branch pairing candidates excluding the dish itself. */
export function relatedFoodCandidates(
  foods: readonly Food[],
  branchId: string,
  selfId?: string,
): Food[] {
  if (!branchId) return [];
  return foods
    .filter((food) => food.branchId === branchId && food.id !== selfId)
    .sort((a, b) => a.name.localeCompare(b.name));
}

/** Add/remove a paired dish while enforcing the same-branch 4-item cap. */
export function toggleRelatedFoodId(
  current: readonly string[],
  id: string,
  max = MAX_RELATED_FOODS,
): string[] {
  if (current.includes(id)) {
    return current.filter((entry) => entry !== id);
  }
  if (current.length >= max) return [...current];
  return [...current, id];
}

export function normalizeAllergens(value: unknown): Allergen[] {
  if (!Array.isArray(value)) return [];
  const allowed = new Set<string>(ALLERGEN_ORDER);
  return value.filter(
    (item, index, list): item is Allergen =>
      typeof item === "string" &&
      allowed.has(item) &&
      list.indexOf(item) === index,
  );
}

/** Empty/blank prep time -> undefined; otherwise a whole number clamped to 0..240. */
export function parsePrepMinutes(value: string | number | undefined): number | undefined {
  if (value === undefined || value === null) return undefined;
  const raw = String(value).trim();
  if (!raw) return undefined;
  const num = Number(raw);
  if (!Number.isFinite(num)) return undefined;
  return Math.min(MAX_PREP_MINUTES, Math.max(0, Math.round(num)));
}
