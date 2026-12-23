export type ReceiptItemLanguage = "en" | "am" | "om";

export interface ReceiptNamedItem {
  name: string;
  nameAm?: string;
  nameOm?: string;
}

/** Net amount excluding VAT, derived from the VAT-inclusive total. */
export function receiptNetTotal(total: number, vat: number): number {
  const safeTotal = Number.isFinite(total) ? total : 0;
  const safeVat = Number.isFinite(vat) ? vat : 0;
  return Math.max(0, Math.round((safeTotal - safeVat) * 100) / 100);
}

/** Pick an item name in the branch's configured receipt language. */
export function selectReceiptItemName(
  item: ReceiptNamedItem,
  language: ReceiptItemLanguage,
): string {
  if (language === "am") return item.nameAm || item.name;
  if (language === "om") return item.nameOm || item.name;
  return item.name;
}
