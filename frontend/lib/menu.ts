import type { Food, FoodOption, FoodOptionGroup, OpeningHour } from "@/types";

const roundMoney = (value: number) =>
  Math.round((Number.isFinite(value) ? value : 0) * 100) / 100;

export function isFoodSoldOut(food: Food): boolean {
  return !food.isAvailable || Boolean(food.isSoldOut);
}

/** Active option groups in display order (inactive groups are never shown). */
export function getActiveOptionGroups(food: Food): FoodOptionGroup[] {
  const groups = Array.isArray(food.optionGroups) ? food.optionGroups : [];
  return groups
    .filter((group) => group && group.isActive !== false)
    .map((group, index) => ({ group, index }))
    .sort(
      (a, b) =>
        (a.group.sortOrder ?? a.index) - (b.group.sortOrder ?? b.index),
    )
    .map(({ group }) => ({
      ...group,
      options: (Array.isArray(group.options) ? group.options : [])
        .map((option, optionIndex) => ({ option, optionIndex }))
        .sort(
          (a, b) =>
            (a.option.sortOrder ?? a.optionIndex) -
            (b.option.sortOrder ?? b.optionIndex),
        )
        .map(({ option }) => option),
    }));
}

export function foodHasOptions(food: Food): boolean {
  return getActiveOptionGroups(food).some((group) => group.options.length > 0);
}

export function groupMinSelections(group: FoodOptionGroup): number {
  const min = Number(group.minSelections);
  const base = Number.isFinite(min) && min > 0 ? Math.floor(min) : 0;
  return group.required ? Math.max(1, base) : base;
}

export function groupMaxSelections(group: FoodOptionGroup): number {
  const max = Number(group.maxSelections);
  if (Number.isFinite(max) && max > 0) return Math.floor(max);
  const base = group.required ? 1 : Math.max(1, (group.options ?? []).length);
  return Math.max(groupMinSelections(group), base);
}

/** Default selections: available options flagged `isDefault`. */
export function defaultOptionSelection(food: Food): string[] {
  const selected: string[] = [];
  for (const group of getActiveOptionGroups(food)) {
    const max = groupMaxSelections(group);
    const defaults = group.options
      .filter((option) => option.isDefault && option.isAvailable !== false)
      .slice(0, max);
    for (const option of defaults) selected.push(option.id);
  }
  return selected;
}

export type OptionGroupError = "required" | "min" | "max";

export interface OptionValidation {
  valid: boolean;
  errorsByGroup: Record<string, OptionGroupError>;
  unknownIds: string[];
}

/** Validate selected option ids against the food's active groups. */
export function validateOptionSelection(
  food: Food,
  selectedOptionIds: readonly string[],
): OptionValidation {
  const groups = getActiveOptionGroups(food);
  const knownIds = new Set<string>();
  const groupOfOption = new Map<string, FoodOptionGroup>();
  const optionById = new Map<string, FoodOption>();
  for (const group of groups) {
    for (const option of group.options) {
      knownIds.add(option.id);
      groupOfOption.set(option.id, group);
      optionById.set(option.id, option);
    }
  }

  const unknownIds = [...new Set(selectedOptionIds)].filter(
    (id) => !knownIds.has(id),
  );
  const counts = new Map<string, number>();
  for (const id of selectedOptionIds) {
    const group = groupOfOption.get(id);
    if (!group) continue;
    counts.set(group.id, (counts.get(group.id) ?? 0) + 1);
  }

  const errorsByGroup: Record<string, OptionGroupError> = {};
  for (const group of groups) {
    const count = counts.get(group.id) ?? 0;
    const min = groupMinSelections(group);
    const max = groupMaxSelections(group);
    if (group.required && count === 0) {
      errorsByGroup[group.id] = "required";
    } else if (count < min) {
      errorsByGroup[group.id] = "min";
    } else if (count > max) {
      errorsByGroup[group.id] = "max";
    }
    // Unavailable options cannot satisfy a group even if they count as selected.
    if (group.required || min > 0) {
      const availableSelected = (Array.from(new Set(selectedOptionIds)) as string[])
        .filter((id) => groupOfOption.get(id)?.id === group.id)
        .filter((id) => optionById.get(id)?.isAvailable !== false);
      if (availableSelected.length < min) {
        errorsByGroup[group.id] = group.required ? "required" : "min";
      }
    }
  }

  return {
    valid: Object.keys(errorsByGroup).length === 0 && unknownIds.length === 0,
    errorsByGroup,
    unknownIds,
  };
}

/** Cheapest valid configuration (base + required/minimum deltas). */
export function getMinimumUnitPrice(food: Food): number {
  let total = Number.isFinite(food.price) ? food.price : 0;
  for (const group of getActiveOptionGroups(food)) {
    const min = groupMinSelections(group);
    if (min <= 0) continue;
    const deltas = group.options
      .filter((option) => option.isAvailable !== false)
      .map((option) => Math.max(0, Number(option.priceDelta) || 0))
      .sort((a, b) => a - b)
      .slice(0, min);
    total += deltas.reduce((sum, delta) => sum + delta, 0);
  }
  return roundMoney(total);
}

/** True when any active option can raise the displayed price. */
export function hasVariablePrice(food: Food): boolean {
  return getActiveOptionGroups(food).some((group) =>
    group.options.some(
      (option) =>
        option.isAvailable !== false && Math.max(0, Number(option.priceDelta) || 0) > 0,
    ),
  );
}

/**
 * "Goes well with": curated related dishes first (same branch), then popular /
 * chef picks in the same category, then popular picks across the menu.
 */
export function getRelatedFoods(
  food: Food,
  allFoods: readonly Food[],
  limit = 4,
): Food[] {
  const byId = new Map(allFoods.map((item) => [item.id, item]));
  const picked: Food[] = [];
  const seen = new Set<string>([food.id]);

  for (const id of food.relatedFoodIds ?? []) {
    if (seen.has(id)) continue;
    const item = byId.get(id);
    if (item && !isFoodSoldOut(item)) {
      picked.push(item);
      seen.add(id);
    }
    if (picked.length >= limit) return picked;
  }

  const rank = (item: Food) =>
    (item.isChefRecommended ? 0 : 0) +
    (item.isChefRecommended ? 0 : item.isPopular ? 1 : 2);

  const sameCategory = allFoods
    .filter(
      (item) =>
        !seen.has(item.id) &&
        item.categoryId === food.categoryId &&
        !isFoodSoldOut(item),
    )
    .sort((a, b) => rank(a) - rank(b));
  for (const item of sameCategory) {
    if (picked.length >= limit) break;
    picked.push(item);
    seen.add(item.id);
  }

  if (picked.length < limit) {
    const popular = allFoods
      .filter(
        (item) =>
          !seen.has(item.id) &&
          !isFoodSoldOut(item) &&
          (item.isPopular || item.isChefRecommended),
      )
      .sort((a, b) => rank(a) - rank(b));
    for (const item of popular) {
      if (picked.length >= limit) break;
      picked.push(item);
      seen.add(item.id);
    }
  }

  return picked.slice(0, limit);
}

/* ─── Opening hours ─────────────────────────────────────────────────── */

export interface NextOpening {
  dayOfWeek: number;
  dayOffset: number;
  openTime: string;
}

function zonedClock(now: Date, timeZone: string) {
  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone,
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  });
  const parts: Record<string, string> = {};
  for (const part of formatter.formatToParts(now)) {
    if (part.type !== "literal") parts[part.type] = part.value;
  }
  const weekdayMap: Record<string, number> = {
    Sun: 0,
    Mon: 1,
    Tue: 2,
    Wed: 3,
    Thu: 4,
    Fri: 5,
    Sat: 6,
  };
  return {
    dayOfWeek: weekdayMap[parts.weekday] ?? now.getDay(),
    minutes: Number(parts.hour) * 60 + Number(parts.minute),
  };
}

export function parseTimeToMinutes(value: string | undefined): number | null {
  if (!value) return null;
  const match = /^(\d{1,2}):(\d{2})$/.exec(value.trim());
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours > 23 || minutes > 59) return null;
  return hours * 60 + minutes;
}

/**
 * Whether the weekly schedule is open at the given instant (Addis time by
 * default). Returns null when no usable schedule exists so callers can fall
 * back to the branch's manual open/closed toggle.
 */
export function isWithinOpeningHours(
  hours: OpeningHour[] | undefined,
  now: Date = new Date(),
  timeZone = "Africa/Addis_Ababa",
): boolean | null {
  if (!Array.isArray(hours) || hours.length === 0) return null;
  const entries = hours.filter(
    (entry) =>
      entry && (entry.isClosed || parseTimeToMinutes(entry.openTime) !== null),
  );
  if (entries.length === 0) return null;

  const { dayOfWeek, minutes } = zonedClock(now, timeZone);
  const today = entries.find((entry) => entry.dayOfWeek === dayOfWeek);
  if (today && !today.isClosed) {
    const open = parseTimeToMinutes(today.openTime);
    if (open !== null) {
      const close = parseTimeToMinutes(today.closeTime);
      if (close === null) {
        if (minutes >= open) return true;
      } else if (close > open) {
        if (minutes >= open && minutes < close) return true;
      } else if (close < open) {
        // Overnight window, e.g. 18:00–02:00: today's evening portion only.
        // The post-midnight portion belongs to yesterday's entry below.
        if (minutes >= open) return true;
      } else if (minutes >= open) {
        // openTime === closeTime is treated as a 24-hour schedule.
        return true;
      }
    }
  }

  // An overnight window from yesterday may still be open after midnight.
  const previousDay = (dayOfWeek + 6) % 7;
  const previous = entries.find((entry) => entry.dayOfWeek === previousDay);
  if (previous && !previous.isClosed) {
    const open = parseTimeToMinutes(previous.openTime);
    const close = parseTimeToMinutes(previous.closeTime);
    if (open !== null && close !== null && close < open && minutes < close) {
      return true;
    }
  }

  return false;
}

/** Next scheduled opening (today if later today, else next open day). */
export function getNextOpening(
  hours: OpeningHour[] | undefined,
  now: Date = new Date(),
  timeZone = "Africa/Addis_Ababa",
): NextOpening | null {
  if (!Array.isArray(hours) || hours.length === 0) return null;
  const byDay = new Map<number, OpeningHour>();
  for (const entry of hours) {
    if (!entry || entry.isClosed) continue;
    if (parseTimeToMinutes(entry.openTime) === null) continue;
    byDay.set(entry.dayOfWeek, entry);
  }
  if (byDay.size === 0) return null;
  const { dayOfWeek, minutes } = zonedClock(now, timeZone);
  for (let offset = 0; offset <= 7; offset++) {
    const day = (dayOfWeek + offset) % 7;
    const entry = byDay.get(day);
    if (!entry?.openTime) continue;
    const openMinutes = parseTimeToMinutes(entry.openTime);
    if (openMinutes === null) continue;
    if (offset === 0 && openMinutes <= minutes) continue;
    return { dayOfWeek: day, dayOffset: offset, openTime: entry.openTime };
  }
  return null;
}

/** Format "09:00" into a locale-friendly time label. */
export function formatOpenTime(openTime: string, locale?: string): string {
  const minutes = parseTimeToMinutes(openTime);
  if (minutes === null) return openTime;
  const date = new Date(Date.UTC(2020, 0, 1, Math.floor(minutes / 60), minutes % 60));
  try {
    return new Intl.DateTimeFormat(locale || undefined, {
      hour: "numeric",
      minute: "2-digit",
      timeZone: "UTC",
    }).format(date);
  } catch {
    return openTime;
  }
}
