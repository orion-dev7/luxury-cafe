import type { PaymentProvider } from "@/types";

export interface PaymentBankOption {
  value: string;
  provider: PaymentProvider;
  label: string;
}

export interface ConfiguredPaymentAccount {
  provider: PaymentProvider | string;
  accountName?: string;
  accountNumber: string;
  isDefault?: boolean;
  instructions?: string;
}

/** Every bank/wallet value accepted by the public payment endpoint. */
export const VERIFICATION_BANK_OPTIONS: readonly PaymentBankOption[] = [
  { value: "telebirr", provider: "TELEBIRR", label: "Telebirr" },
  { value: "cbe", provider: "CBE", label: "CBE" },
  { value: "cbebirr", provider: "CBE", label: "CBE Birr" },
  { value: "mpesa", provider: "OTHER", label: "M-Pesa" },
  { value: "boa", provider: "OTHER", label: "Bank of Abyssinia (BOA)" },
  { value: "dashen", provider: "OTHER", label: "Dashen Bank" },
  { value: "awash", provider: "OTHER", label: "Awash Bank" },
  { value: "siinqee", provider: "OTHER", label: "Siinqee Bank" },
  { value: "kaafiebirr", provider: "OTHER", label: "Kaafi Birr" },
  { value: "coopayebirr", provider: "OTHER", label: "Coopay Birr" },
];

/** Default-first ordering for configured receiving accounts. */
export function sortPaymentAccounts<T extends { isDefault?: boolean }>(
  accounts: readonly T[],
): T[] {
  return [...accounts].sort((a, b) => {
    if (a.isDefault && !b.isDefault) return -1;
    if (!a.isDefault && b.isDefault) return 1;
    return 0;
  });
}

export function normalizeProvider(
  provider: string | undefined | null,
): PaymentProvider {
  const value = String(provider ?? "").trim().toUpperCase();
  if (value === "TELEBIRR") return "TELEBIRR";
  if (value === "CBE") return "CBE";
  return "OTHER";
}

export function verificationBankForProvider(
  provider: string | undefined | null,
): string {
  const normalized = normalizeProvider(provider);
  if (normalized === "TELEBIRR") return "telebirr";
  if (normalized === "CBE") return "cbe";
  return "";
}

/**
 * Restrict the verification bank selector to providers the branch actually
 * configured. Only when no accounts exist (legacy/edge branches) do we fall
 * back to the full list so a customer can still submit a late reference.
 */
export function bankOptionsForAccounts(
  accounts: readonly ConfiguredPaymentAccount[] | undefined | null,
): PaymentBankOption[] {
  const list = Array.isArray(accounts) ? accounts : [];
  if (list.length === 0) return [...VERIFICATION_BANK_OPTIONS];

  const sorted = sortPaymentAccounts(list);
  const seen = new Set<string>();
  const options: PaymentBankOption[] = [];
  let hasGenericProvider = false;

  for (const account of sorted) {
    if (normalizeProvider(account.provider) === "OTHER") {
      hasGenericProvider = true;
      continue;
    }
    const value = verificationBankForProvider(account.provider);
    if (!value || seen.has(value)) continue;
    seen.add(value);
    const option = VERIFICATION_BANK_OPTIONS.find(
      (entry) => entry.value === value,
    );
    if (option) options.push(option);
  }

  // An "Other" account may be any Ethiopian bank/wallet accepted by Verify.ET,
  // so let the customer pick the actual provider they paid from.
  if (hasGenericProvider) {
    for (const option of VERIFICATION_BANK_OPTIONS) {
      if (seen.has(option.value)) continue;
      seen.add(option.value);
      options.push(option);
    }
  }

  return options.length > 0 ? options : [...VERIFICATION_BANK_OPTIONS];
}

export function defaultVerificationBank(
  accounts: readonly ConfiguredPaymentAccount[] | undefined | null,
  fallback = "telebirr",
): string {
  const options = bankOptionsForAccounts(accounts);
  if (options.some((option) => option.value === fallback)) return fallback;
  return options[0]?.value ?? fallback;
}

export function normalizePaymentReference(raw: unknown): string {
  return String(raw ?? "")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "");
}

export function isValidPaymentReference(raw: unknown): boolean {
  const normalized = normalizePaymentReference(raw);
  return normalized.length >= 4 && normalized.length <= 64;
}
