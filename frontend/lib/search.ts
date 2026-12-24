import type { Category, Food } from "@/types";

/**
 * Fold Ethiopic syllables to their base consonant (first vowel order) so a
 * root such as "ምግብ" also matches inflected forms such as "ምግቦች".
 */
function foldEthiopic(value: string): string {
  let out = "";
  for (const char of value) {
    const code = char.codePointAt(0) ?? 0;
    if (code >= 0x1200 && code <= 0x1357) {
      out += String.fromCodePoint(code - (code % 8));
    } else {
      out += char;
    }
  }
  return out;
}

/** Case/diacritic-insensitive search normalization. */
export function normalizeSearch(value: unknown): string {
  if (typeof value !== "string") return "";
  return foldEthiopic(
    value
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase(),
  )
    .replace(/\s+/g, " ")
    .trim();
}

const searchableFields = (
  food: Food,
  categoriesById?: Map<string, Category>,
): string[] => {
  const category = categoriesById?.get(food.categoryId);
  return [
    food.name,
    food.nameAm ?? "",
    food.nameOm ?? "",
    food.description ?? "",
    food.descriptionAm ?? "",
    food.descriptionOm ?? "",
    category?.name ?? "",
    category?.nameAm ?? "",
    category?.nameOm ?? "",
  ];
};

/**
 * Trilingual menu search: every query token must appear in the food's name,
 * description or category name in any of the three languages.
 */
export function matchesFoodQuery(
  food: Food,
  query: string,
  categoriesById?: Map<string, Category>,
): boolean {
  const normalizedQuery = normalizeSearch(query);
  if (!normalizedQuery) return true;
  const haystack = searchableFields(food, categoriesById)
    .map(normalizeSearch)
    .join(" ");
  return normalizedQuery
    .split(" ")
    .every((token) => haystack.includes(token));
}

export interface HighlightPart {
  text: string;
  match: boolean;
}

/** Map each normalized char back to its source index (handles NFD stripping). */
function normalizedWithMap(source: string): { text: string; map: number[] } {
  let text = "";
  const map: number[] = [];
  for (let i = 0; i < source.length; i++) {
    const normalized = foldEthiopic(
      source[i]
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase(),
    );
    for (const ch of normalized) {
      text += ch;
      map.push(i);
    }
  }
  return { text, map };
}

const escapeRegExp = (value: string) =>
  value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Split text into plain/matched parts for highlighting search matches. */
export function highlightParts(text: string, query: string): HighlightPart[] {
  if (!text) return [];
  const normalizedQuery = normalizeSearch(query);
  if (!normalizedQuery) return [{ text, match: false }];
  const tokens = [...new Set(normalizedQuery.split(" ").filter(Boolean))].sort(
    (a, b) => b.length - a.length,
  );
  if (tokens.length === 0) return [{ text, match: false }];

  const { text: normalizedText, map } = normalizedWithMap(text);
  const matched = new Array<boolean>(text.length).fill(false);
  const pattern = new RegExp(tokens.map(escapeRegExp).join("|"), "g");
  let found: RegExpExecArray | null;
  while ((found = pattern.exec(normalizedText)) !== null) {
    const start = found.index;
    const end = start + found[0].length;
    for (let n = start; n < end; n++) {
      const originalIndex = map[n];
      if (originalIndex !== undefined) matched[originalIndex] = true;
    }
    if (found[0].length === 0) pattern.lastIndex++;
  }

  const parts: HighlightPart[] = [];
  let buffer = "";
  let bufferMatch = matched[0] ?? false;
  for (let i = 0; i < text.length; i++) {
    const isMatch = matched[i];
    if (isMatch !== bufferMatch && buffer.length > 0) {
      parts.push({ text: buffer, match: bufferMatch });
      buffer = "";
      bufferMatch = isMatch;
    }
    buffer += text[i];
  }
  if (buffer) parts.push({ text: buffer, match: bufferMatch });
  return parts;
}
