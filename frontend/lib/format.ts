import { getIntlLocale } from "./i18n";

export function formatCurrency(
  value: number,
  currency?: string,
  fractionDigits?: number,
): string {
  const safeValue = Number.isFinite(value) ? value : 0;
  return new Intl.NumberFormat(getIntlLocale(), {
    style: "currency",
    currency: currency || "ETB",
    minimumFractionDigits:
      fractionDigits ?? (Number.isInteger(safeValue) ? 0 : 2),
    maximumFractionDigits: fractionDigits ?? 2,
  }).format(safeValue);
}

export function formatNumber(
  value: number,
  fractionDigits?: number,
): string {
  const safeValue = Number.isFinite(value) ? value : 0;
  return new Intl.NumberFormat(getIntlLocale(), {
    minimumFractionDigits:
      fractionDigits ?? (Number.isInteger(safeValue) ? 0 : 2),
    maximumFractionDigits: fractionDigits ?? 2,
  }).format(safeValue);
}

export function formatDate(
  value: string | number | Date,
  options?: Intl.DateTimeFormatOptions,
): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat(getIntlLocale(), {
    dateStyle: "medium",
    ...options,
  }).format(date);
}

export function formatDateTime(
  value: string | number | Date,
  options?: Intl.DateTimeFormatOptions,
): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat(getIntlLocale(), {
    dateStyle: "medium",
    timeStyle: "short",
    ...options,
  }).format(date);
}