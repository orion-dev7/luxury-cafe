import type { ReportSummary } from "@/types";

export const REPORT_TIMEZONE = "Africa/Addis_Ababa";

export type ReportPreset =
  | "today"
  | "yesterday"
  | "last7"
  | "thisMonth"
  | "custom";

export type FixedReportPreset = Exclude<ReportPreset, "custom">;

export const FIXED_REPORT_PRESETS: readonly FixedReportPreset[] = [
  "today",
  "yesterday",
  "last7",
  "thisMonth",
];

export interface ReportDateRange {
  from: string;
  to: string;
}

const DATE_KEY_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

/** Calendar date (YYYY-MM-DD) in Addis Ababa time. */
export function addisDateKey(
  now: Date = new Date(),
  timeZone: string = REPORT_TIMEZONE,
): string {
  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  const parts = formatter.formatToParts(now);
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? "";
  return `${get("year")}-${get("month")}-${get("day")}`;
}

function dateFromKey(dateKey: string): Date | null {
  const match = DATE_KEY_PATTERN.exec(dateKey);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null;
  }
  return date;
}

export function isValidDateKey(value: string): boolean {
  return dateFromKey(value) !== null;
}

export function formatDateKey(date: Date): string {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  const day = String(date.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/** Add/subtract whole calendar days on a YYYY-MM-DD key (timezone-safe). */
export function shiftDateKey(dateKey: string, days: number): string {
  const base = dateFromKey(dateKey);
  if (!base) return dateKey;
  const shifted = new Date(base.getTime() + days * 86_400_000);
  return formatDateKey(shifted);
}

export function monthStartKey(dateKey: string): string {
  return isValidDateKey(dateKey) ? `${dateKey.slice(0, 7)}-01` : dateKey;
}

/** Inclusive Addis Ababa calendar range for a fixed preset. */
export function reportPresetRange(
  preset: FixedReportPreset,
  now: Date = new Date(),
): ReportDateRange {
  const today = addisDateKey(now);
  switch (preset) {
    case "today":
      return { from: today, to: today };
    case "yesterday": {
      const yesterday = shiftDateKey(today, -1);
      return { from: yesterday, to: yesterday };
    }
    case "last7":
      return { from: shiftDateKey(today, -6), to: today };
    case "thisMonth":
      return { from: monthStartKey(today), to: today };
  }
}

export interface ResolvedReportRange extends ReportDateRange {
  valid: boolean;
}

/** Resolve a preset or custom date inputs into a valid inclusive range. */
export function resolveReportRange(input: {
  preset: ReportPreset;
  from?: string;
  to?: string;
  now?: Date;
}): ResolvedReportRange {
  if (input.preset !== "custom") {
    return { ...reportPresetRange(input.preset, input.now), valid: true };
  }
  const from = input.from ?? "";
  const to = input.to ?? "";
  if (!isValidDateKey(from) || !isValidDateKey(to) || from > to) {
    return { from, to, valid: false };
  }
  return { from, to, valid: true };
}

/** Label for a report hour row, e.g. hour 9 → "09:00–10:00". */
export function formatReportHour(hour: number): string {
  const start = ((Math.trunc(hour) % 24) + 24) % 24;
  const end = (start + 1) % 24;
  return `${String(start).padStart(2, "0")}:00–${String(end).padStart(2, "0")}:00`;
}

const round1 = (value: number): number => Math.round(value * 10) / 10;

/** Percent change matching the backend dashboard/report comparison helper. */
export function comparePercent(current: number, previous: number): number | null {
  const cur = Number.isFinite(current) ? current : 0;
  const prev = Number.isFinite(previous) ? previous : 0;
  if (prev === 0) return cur === 0 ? 0 : null;
  return round1(((cur - prev) / prev) * 100);
}

export interface ReportMetricDelta {
  current: number;
  previous: number;
  percent: number | null;
}

export interface ReportSummaryDeltas {
  revenue: ReportMetricDelta;
  orderCount: ReportMetricDelta;
  avgOrder: ReportMetricDelta;
  vat: ReportMetricDelta;
  deliveryFees: ReportMetricDelta;
}

const safeNumber = (value: unknown): number =>
  typeof value === "number" && Number.isFinite(value) ? value : 0;

function metricDelta(current: number, previous: number): ReportMetricDelta {
  const cur = safeNumber(current);
  const prev = safeNumber(previous);
  return { current: cur, previous: prev, percent: comparePercent(cur, prev) };
}

export function reportSummaryDeltas(
  current: ReportSummary,
  previous: ReportSummary,
): ReportSummaryDeltas {
  return {
    revenue: metricDelta(current.revenue, previous.revenue),
    orderCount: metricDelta(current.orderCount, previous.orderCount),
    avgOrder: metricDelta(current.avgOrder, previous.avgOrder),
    vat: metricDelta(current.vat, previous.vat),
    deliveryFees: metricDelta(current.deliveryFees, previous.deliveryFees),
  };
}
