"use client";

import { useState } from "react";
import {
  Building2,
  Check,
  Copy,
  ShieldCheck,
  Smartphone,
} from "lucide-react";

import { useLanguage } from "@/contexts/LanguageContext";
import type { PaymentAccount } from "@/types";
import { formatCurrency } from "@/lib/format";

interface PaymentInstructionsProps {
  orderNumber: string;
  amount: number;
  branchName?: string;
  accounts: PaymentAccount[];
  onPaid: () => void;
}

const PROVIDER_LABELS: Record<string, string> = {
  TELEBIRR: "Telebirr",
  CBE: "CBE",
  OTHER: "Other",
};

async function copyText(value: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(value);
      return true;
    }
  } catch {
    /* fall through to legacy copy */
  }
  try {
    const textarea = document.createElement("textarea");
    textarea.value = value;
    textarea.setAttribute("readonly", "");
    textarea.style.position = "fixed";
    textarea.style.opacity = "0";
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand("copy");
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export default function PaymentInstructions({
  orderNumber,
  amount,
  branchName,
  accounts,
  onPaid,
}: PaymentInstructionsProps) {
  const { t } = useLanguage();
  const [copied, setCopied] = useState<string | null>(null);

  const handleCopy = async (key: string, value: string) => {
    const ok = await copyText(value);
    if (!ok) return;
    setCopied(key);
    window.setTimeout(() => {
      setCopied((current) => (current === key ? null : current));
    }, 1800);
  };

  const sortedAccounts = [...accounts].sort((a, b) => {
    if (a.isDefault && !b.isDefault) return -1;
    if (!a.isDefault && b.isDefault) return 1;
    return 0;
  });

  const copyButton = (key: string, value: string, label: string) => (
    <button
      type="button"
      onClick={() => handleCopy(key, value)}
      aria-label={label}
      title={label}
      className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-outline-variant/60 bg-surface-container-lowest text-on-surface-muted transition-colors hover:border-primary/50 hover:text-primary"
    >
      {copied === key ? (
        <Check className="h-4 w-4 text-emerald-600" />
      ) : (
        <Copy className="h-4 w-4" />
      )}
    </button>
  );

  return (
    <section className="space-y-4 rounded-3xl border border-outline-variant bg-surface-container-low p-5 font-sans shadow-sm sm:p-6">
      <div className="space-y-1">
        <span className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-primary">
          <ShieldCheck className="h-3.5 w-3.5" />
          {t("Secure direct transfer", "ቀጥታ ዝውውር")}
        </span>
        <h2 className="text-base font-black text-on-surface">
          {t("Pay for your order", "ለትዕዛዝዎ ይክፈሉ")}
        </h2>
        <p className="text-xs leading-relaxed text-on-surface-muted">
          {t(
            "Transfer the exact amount to the branch account below, then submit your transaction reference. Your order only goes to the kitchen once payment is verified.",
            "ትክክለኛውን መጠን ወደ ከዚህ በታች ወደሚገኘው የቅርንጫፍ አካውንት ያስተላልፉ፣ ከዚያ የግብይት ማጣቀሻዎን ያስገቡ። ክፍያው ከተረጋገጠ በኋላ ብቻ ትዕዛዝዎ ወደ ኩሽና ይሄዳል።",
          )}
        </p>
      </div>

      {/* Exact amount + order reference */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="rounded-2xl border border-primary/20 bg-primary-container/40 p-4">
          <p className="text-[10px] font-bold uppercase tracking-wider text-on-surface-muted">
            {t("Exact amount", "ትክክለኛ መጠን")}
          </p>
          <div className="mt-1 flex items-center justify-between gap-2">
            <p className="text-2xl font-black tabular-nums text-primary">
              {formatCurrency(amount)}
            </p>
            {copyButton(
              "amount",
              String(amount),
              t("Copy amount", "መጠን ቅዳ"),
            )}
          </div>
          <p className="mt-1 text-[10px] text-on-surface-faint">
            {t("VAT included — no extra fees", "ቫት ተካቷል — ተጨማሪ ክፍያ የለም")}
          </p>
        </div>

        <div className="rounded-2xl border border-outline-variant/60 bg-surface-container-lowest p-4">
          <p className="text-[10px] font-bold uppercase tracking-wider text-on-surface-muted">
            {t("Order reference", "የትዕዛዝ ማጣቀሻ")}
          </p>
          <div className="mt-1 flex items-center justify-between gap-2">
            <p className="font-mono text-lg font-black tracking-tight text-on-surface">
              {orderNumber}
            </p>
            {copyButton(
              "order",
              orderNumber,
              t("Copy order reference", "የትዕዛዝ ማጣቀሻ ቅዳ"),
            )}
          </div>
          <p className="mt-1 text-[10px] text-on-surface-faint">
            {t(
              "Use this as the transfer remark",
              "ይህንን እንደ ዝውውር ማስታወሻ ይጠቀሙ",
            )}
          </p>
        </div>
      </div>

      {/* Branch accounts */}
      <div className="space-y-2">
        <p className="text-[10px] font-bold uppercase tracking-wider text-outline">
          {t("Branch receiving accounts", "የቅርንጫፍ መቀበያ አካውንቶች")}
        </p>
        {sortedAccounts.length === 0 ? (
          <p className="rounded-2xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800">
            {t(
              "No receiving account is configured yet. Please contact the branch.",
              "የመቀበያ አካውንት አልተዘጋጀም። እባክዎ ቅርንጫፉን ያገናኙ።",
            )}
          </p>
        ) : (
          sortedAccounts.map((account, index) => {
            const isTelebirr = account.provider === "TELEBIRR";
            const ProviderIcon = isTelebirr ? Smartphone : Building2;
            const copyKey = `account-${index}-${account.accountNumber}`;
            return (
              <div
                key={copyKey}
                className={`rounded-2xl border p-3.5 ${
                  account.isDefault
                    ? "border-primary/30 bg-surface-container-lowest"
                    : "border-outline-variant/50 bg-surface-container-lowest/60"
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-on-surface">
                        <ProviderIcon className="h-3.5 w-3.5 text-primary" />
                        {account.provider === "OTHER"
                          ? t("Other", "ሌላ", "Kan Biroo")
                          : (PROVIDER_LABELS[account.provider] ??
                            account.provider)}
                      </span>
                      {account.isDefault && (
                        <span className="rounded-full bg-primary-container px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-primary">
                          {t("Recommended", "የሚመከር")}
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-[11px] text-on-surface-muted">
                      {account.accountName}
                    </p>
                    <p className="mt-1 font-mono text-base font-black tracking-wide text-on-surface">
                      {account.accountNumber}
                    </p>
                  </div>
                  {copyButton(
                    copyKey,
                    account.accountNumber,
                    t("Copy account number", "የአካውንት ቁጥር ቅዳ"),
                  )}
                </div>
                {account.instructions && (
                  <p className="mt-2 text-[11px] leading-relaxed text-on-surface-faint">
                    {t(account.instructions)}
                  </p>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Step-by-step instructions */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="rounded-2xl border border-outline-variant/50 bg-surface-container/40 p-3.5">
          <p className="mb-2 flex items-center gap-1.5 text-xs font-bold text-on-surface">
            <Smartphone className="h-3.5 w-3.5 text-primary" />
            {t("Telebirr steps", "የቴሌብር ደረጃዎች")}
          </p>
          <ol className="list-decimal space-y-1.5 pl-4 text-[11px] leading-relaxed text-on-surface-muted">
            <li>
              {t(
                "Open Telebirr and choose Send Money.",
                "ቴሌብርን ይክፈቱና ገንዘብ ላክን ይምረጡ።",
              )}
            </li>
            <li>
              {t(
                "Send the exact amount to the Telebirr number above.",
                "ትክክለኛውን መጠን ከላይ ወደሚገኘው የቴሌብር ቁጥር ይላኩ።",
              )}
            </li>
            <li>
              {t(
                "Copy the transaction number from the confirmation SMS.",
                "የግብይት ቁጥሩን ከማረጋገጫ SMS ይቅዱ።",
              )}
            </li>
            <li>
              {t(
                "Tap “I’ve paid” and enter the reference below.",
                "“ከፍያለሁ”ን ነክተው ማጣቀሻውን ከዚህ በታች ያስገቡ።",
              )}
            </li>
          </ol>
        </div>

        <div className="rounded-2xl border border-outline-variant/50 bg-surface-container/40 p-3.5">
          <p className="mb-2 flex items-center gap-1.5 text-xs font-bold text-on-surface">
            <Building2 className="h-3.5 w-3.5 text-primary" />
            {t("CBE / bank steps", "የCBE / ባንክ ደረጃዎች")}
          </p>
          <ol className="list-decimal space-y-1.5 pl-4 text-[11px] leading-relaxed text-on-surface-muted">
            <li>
              {t(
                "Open your CBE app or visit a branch.",
                "የCBE አፕሊኬሽንዎን ይክፈቱ ወይም ቅርንጫፍ ይጎብኙ።",
              )}
            </li>
            <li>
              {t(
                "Transfer the exact amount to the bank account above.",
                "ትክክለኛውን መጠን ከላይ ወደሚገኘው የባንክ አካውንት ያስተላልፉ።",
              )}
            </li>
            <li>
              {t(
                "Keep the transaction reference from the receipt or SMS.",
                "የግብይት ማጣቀሻውን ከደረሰኙ ወይም SMS ያስቀምጡ።",
              )}
            </li>
            <li>
              {t(
                "Tap “I’ve paid” and enter the reference below.",
                "“ከፍያለሁ”ን ነክተው ማጣቀሻውን ከዚህ በታች ያስገቡ።",
              )}
            </li>
          </ol>
        </div>
      </div>

      <button
        type="button"
        onClick={onPaid}
        className="w-full rounded-2xl bg-primary px-5 py-3.5 text-sm font-bold text-on-primary shadow-sm transition-opacity hover:opacity-90 active:scale-[0.99]"
      >
        {t("I’ve paid — enter transaction reference", "ከፍያለሁ — የግብይት ማጣቀሻ አስገባ")}
      </button>

      {branchName && (
        <p className="text-center text-[10px] text-on-surface-faint">
          {t("Paying", "እየከፈሉ ያለው", "Kaffalaa")} · {branchName}
        </p>
      )}
    </section>
  );
}
