import { describe, expect, it } from "vitest";
import {
  bankOptionsForAccounts,
  defaultVerificationBank,
  isValidPaymentReference,
  normalizePaymentReference,
  normalizeProvider,
  sortPaymentAccounts,
  verificationBankForProvider,
  VERIFICATION_BANK_OPTIONS,
} from "@/lib/payment";

describe("configured payment providers", () => {
  it("sorts default accounts first without mutating input", () => {
    const accounts = [
      { provider: "CBE", accountNumber: "1000" },
      { provider: "TELEBIRR", accountNumber: "0911", isDefault: true },
      { provider: "CBE", accountNumber: "2000" },
    ];
    const sorted = sortPaymentAccounts(accounts);
    expect(sorted.map((a) => a.accountNumber)).toEqual([
      "0911",
      "1000",
      "2000",
    ]);
    expect(accounts[0].accountNumber).toBe("1000");
  });

  it("normalizes providers and maps them to verification bank values", () => {
    expect(normalizeProvider("telebirr")).toBe("TELEBIRR");
    expect(normalizeProvider("cbe")).toBe("CBE");
    expect(normalizeProvider("mystery")).toBe("OTHER");
    expect(verificationBankForProvider("TELEBIRR")).toBe("telebirr");
    expect(verificationBankForProvider("CBE")).toBe("cbe");
    expect(verificationBankForProvider("OTHER")).toBe("");
  });

  it("shows only provider options configured on the branch", () => {
    expect(
      bankOptionsForAccounts([
        { provider: "CBE", accountNumber: "1000" },
        { provider: "TELEBIRR", accountNumber: "0911", isDefault: true },
        { provider: "CBE", accountNumber: "2000" },
      ]).map((option) => option.value),
    ).toEqual(["telebirr", "cbe"]);

    expect(
      bankOptionsForAccounts([{ provider: "TELEBIRR", accountNumber: "0911" }]).map(
        (option) => option.value,
      ),
    ).toEqual(["telebirr"]);

    const other = bankOptionsForAccounts([
      { provider: "OTHER", accountNumber: "999" },
    ]);
    expect(other.length).toBe(VERIFICATION_BANK_OPTIONS.length);
    expect(other.some((option) => option.value === "other")).toBe(false);
  });

  it("falls back to the full list only when no account is configured", () => {
    expect(bankOptionsForAccounts([])).toHaveLength(
      VERIFICATION_BANK_OPTIONS.length,
    );
    expect(bankOptionsForAccounts(undefined)).toHaveLength(
      VERIFICATION_BANK_OPTIONS.length,
    );
  });

  it("picks the default account's provider as the default bank", () => {
    expect(
      defaultVerificationBank([
        { provider: "CBE", accountNumber: "1000" },
        { provider: "TELEBIRR", accountNumber: "0911", isDefault: true },
      ]),
    ).toBe("telebirr");
    expect(
      defaultVerificationBank([{ provider: "CBE", accountNumber: "1000" }], "telebirr"),
    ).toBe("cbe");
    expect(defaultVerificationBank([], "cbe")).toBe("cbe");
  });
});

describe("payment references", () => {
  it("normalizes and validates transaction references", () => {
    expect(normalizePaymentReference(" ft-24 ab/12 ")).toBe("FT24AB12");
    expect(normalizePaymentReference(null)).toBe("");
    expect(isValidPaymentReference("FT-2412 ABCD")).toBe(true);
    expect(isValidPaymentReference("abc")).toBe(false);
    expect(isValidPaymentReference("!".repeat(10))).toBe(false);
    expect(isValidPaymentReference("A".repeat(65))).toBe(false);
  });
});
