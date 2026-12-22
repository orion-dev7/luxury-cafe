/**
 * Banks supported by Verify.ET direct reference submission, plus reference
 * normalization helpers. Pure module — safe to import from validations, tests,
 * services and the webhook handler.
 */
export const VERIFY_BANKS = [
  'cbe',
  'telebirr',
  'cbebirr',
  'mpesa',
  'boa',
  'dashen',
  'awash',
  'siinqee',
  'kaafiebirr',
  'coopayebirr',
] as const;

export type VerifyBank = (typeof VERIFY_BANKS)[number];

export const BANK_LABELS: Record<VerifyBank, string> = {
  cbe: 'CBE',
  telebirr: 'Telebirr',
  cbebirr: 'CBE Birr',
  mpesa: 'M-Pesa',
  boa: 'Bank of Abyssinia',
  dashen: 'Dashen Bank',
  awash: 'Awash Bank',
  siinqee: 'Siinqee Bank',
  kaafiebirr: 'Kaafi Birr',
  coopayebirr: 'Coopay Birr',
};

export const isVerifyBank = (value: unknown): value is VerifyBank =>
  typeof value === 'string' && (VERIFY_BANKS as readonly string[]).includes(value);

/**
 * Normalize a transaction reference for comparison and duplicate detection:
 * uppercase, strip whitespace and separators, keep letters and digits only.
 * Bank apps format the same receipt as "FT24 123-ABC" or "ft24123abc".
 */
export const normalizeReference = (raw: unknown): string =>
  String(raw ?? '')
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '');

export const isValidReference = (raw: unknown): boolean => {
  const normalized = normalizeReference(raw);
  return normalized.length >= 4 && normalized.length <= 64;
};

/** Map a Verify.ET bank name to the paymentMethod string stored on orders. */
export const bankToPaymentMethod = (bank: string): string => {
  switch (bank) {
    case 'telebirr':
      return 'TELEBIRR';
    case 'cbe':
    case 'cbebirr':
      return 'CBE';
    case 'mpesa':
      return 'MPESA';
    default:
      return bank ? bank.toUpperCase() : 'OTHER';
  }
};

/**
 * Normalize common Ethiopian mobile formats to +251[79]XXXXXXXX.
 * Falls back to a trimmed string when the value is not a recognized mobile.
 */
export const normalizePhone = (raw: unknown): string | undefined => {
  if (raw === undefined || raw === null) return undefined;
  const trimmed = String(raw).trim();
  if (!trimmed) return undefined;
  const digits = trimmed.replace(/[^\d+]/g, '');
  const bare = digits.startsWith('+') ? digits.slice(1) : digits;
  if (/^0[79]\d{8}$/.test(bare)) return `+251${bare.slice(1)}`;
  if (/^251[79]\d{8}$/.test(bare)) return `+${bare}`;
  if (/^[79]\d{8}$/.test(bare)) return `+251${bare}`;
  return trimmed.slice(0, 30);
};
