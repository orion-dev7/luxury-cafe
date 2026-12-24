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
import type { PaymentAccount, PaymentProvider } from "@/types";
import { formatCurrency } from "@/lib/format";
import { normalizeProvider, sortPaymentAccounts } from "@/lib/payment";

interface PaymentInstructionsProps {
  orderNumber: string;
  amount: number;
  branchName?: string;
  accounts: PaymentAccount[];
  onPaid: () => void;
}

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

function providerIcon(provider: PaymentProvider) {
  return provider === "TELEBIRR" ? Smartphone : Building2;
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

  const sortedAccounts = sortPaymentAccounts(accounts ?? []);

  const providerLabels: Record<PaymentProvider, readonly [string, string, string]> = {
    TELEBIRR: ["Telebirr", "ቴሌብር", "Telebirr"],
    CBE: ["CBE", "ሲቢኢ", "CBE"],
    OTHER: ["Other bank / wallet", "ሌላ ባንክ / ዋሌት", "Baankii / wallet biraa"],
  };

  const providerLabel = (provider: PaymentProvider) => {
    const label = providerLabels[provider] ?? providerLabels.OTHER;
    return t(label[0], label[1], label[2]);
  };

  // Only show instructions/steps for providers that are actually configured
  // on this branch — default account's provider first.
  const configuredProviders: PaymentProvider[] = [];
  for (const account of sortedAccounts) {
    const provider = normalizeProvider(account.provider);
    if (!configuredProviders.includes(provider)) {
      configuredProviders.push(provider);
    }
  }

  const providerSteps: Record<
    PaymentProvider,
    {
      title: readonly [string, string, string];
      steps: ReadonlyArray<readonly [string, string, string]>;
    }
  > = {
    TELEBIRR: {
      title: ["Telebirr steps", "የቴሌብር ደረጃዎች", "Tarkaanfiiwwan Telebirr"],
      steps: [
        [
          "Open Telebirr and choose Send Money.",
          "ቴሌብርን ይክፈቱና ገንዘብ ላክን ይምረጡ።",
          "Telebirr baniitii Send Money filadhu.",
        ],
        [
          "Send the exact amount to the Telebirr number above.",
          "ትክክለኛውን መጠን ከላይ ወደሚገኘው የቴሌብር ቁጥር ይላኩ።",
          "Hangii sirrii lakkoofsa Telebirr olii irratti ergi.",
        ],
        [
          "Copy the transaction number from the confirmation SMS.",
          "የግብይት ቁጥሩን ከማረጋገጫ SMS ይቅዱ።",
          "Lakkoofsa daldalaa SMS mirkaneessaa irraa garagalchi.",
        ],
        [
          "Tap “I’ve paid” and enter the reference below.",
          "“ከፍያለሁ”ን ነክተው ማጣቀሻውን ከዚህ በታች ያስገቡ።",
          "“Kaffaleera” tuqiitii wabii jalaa galchi.",
        ],
      ],
    },
    CBE: {
      title: ["CBE / bank steps", "የCBE / ባንክ ደረጃዎች", "Tarkaanfiiwwan CBE / baankii"],
      steps: [
        [
          "Open your CBE app or visit a branch.",
          "የCBE አፕሊኬሽንዎን ይክፈቱ ወይም ቅርንጫፍ ይጎብኙ።",
          "Appii CBE kee bani ykn damee daawwadhu.",
        ],
        [
          "Transfer the exact amount to the bank account above.",
          "ትክክለኛውን መጠን ከላይ ወደሚገኘው የባንክ አካውንት ያስተላልፉ።",
          "Hangii sirrii herrega baankii olii irratti dabarsi.",
        ],
        [
          "Keep the transaction reference from the receipt or SMS.",
          "የግብይት ማጣቀሻውን ከደረሰኙ ወይም SMS ያስቀምጡ።",
          "Wabii daldalaa nagahee ykn SMS irraa tursi.",
        ],
        [
          "Tap “I’ve paid” and enter the reference below.",
          "“ከፍያለሁ”ን ነክተው ማጣቀሻውን ከዚህ በታች ያስገቡ።",
          "“Kaffaleera” tuqiitii wabii jalaa galchi.",
        ],
      ],
    },
    OTHER: {
      title: ["Bank / wallet steps", "የባንክ / ዋሌት ደረጃዎች", "Tarkaanfiiwwan baankii / wallet"],
      steps: [
        [
          "Open the banking or wallet app you used to pay.",
          "ለክፍያ የተጠቀሙበትን የባንክ ወይም የዋሌት አፕሊኬሽን ይክፈቱ።",
          "Appii baankii ykn wallet kaffaltiif fayyadame bani.",
        ],
        [
          "Transfer the exact amount to the account above.",
          "ትክክለኛውን መጠን ከላይ ወደሚገኘው አካውንት ያስተላልፉ።",
          "Hangii sirrii herrega olii irratti dabarsi.",
        ],
        [
          "Keep the transaction reference from the receipt or SMS.",
          "የግብይት ማጣቀሻውን ከደረሰኙ ወይም SMS ያስቀምጡ።",
          "Wabii daldalaa nagahee ykn SMS irraa tursi.",
        ],
        [
          "Tap “I’ve paid” and enter the reference below.",
          "“ከፍያለሁ”ን ነክተው ማጣቀሻውን ከዚህ በታች ያስገቡ።",
          "“Kaffaleera” tuqiitii wabii jalaa galchi.",
        ],
      ],
    },
  };

  const copyButton = (key: string, value: string, label: string) => (
    <button
      type="button"
      onClick={() => handleCopy(key, value)}
      aria-label={label}
      title={label}
      className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-outline-variant/70 bg-surface-container-lowest text-on-surface-muted transition-colors hover:border-primary/50 hover:text-primary"
    >
      {copied === key ? (
        <Check className="h-4 w-4 text-success" aria-hidden="true" />
      ) : (
        <Copy className="h-4 w-4" aria-hidden="true" />
      )}
    </button>
  );

  return (
    <section className="space-y-4 rounded-2xl border border-outline-variant/70 bg-surface-container-lowest p-5 font-sans shadow-xs sm:p-6">
      <div className="space-y-1.5">
        <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-accent">
          <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
          {t(
            "Secure direct transfer",
            "ቀጥታ ዝውውር",
            "Dabarsa Kallattii Nageenya Qabu",
          )}
        </span>
        <h2 className="font-display text-xl font-semibold text-on-surface">
          {t("Pay for your order", "ለትዕዛዝዎ ይክፈሉ", "Ajaja kee kaffali")}
        </h2>
        <p className="text-xs leading-relaxed text-on-surface-muted">
          {t(
            "Transfer the exact amount to the branch account shown below, then submit your transaction reference. Your order only goes to the kitchen once payment is verified.",
            "ትክክለኛውን መጠን ከዚህ በታች ወደሚገኘው የቅርንጫፍ አካውንት ያስተላልፉ፣ ከዚያ የግብይት ማጣቀሻዎን ያስገቡ። ክፍያው ከተረጋገጠ በኋላ ብቻ ትዕዛዝዎ ወደ ኩሽና ይሄዳል።",
            "Hangii sirrii herrega damee jala jiru irratti dabarsiitii wabii daldalaa kee galchi. Ajajni kee kaffaltiin mirkanaa'e booda qofa kushinaatti deema.",
          )}
        </p>
      </div>

      {/* Exact amount + order reference */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="rounded-xl border border-primary/25 bg-primary-container/40 p-4">
          <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-on-surface-muted">
            {t("Exact amount", "ትክክለኛ መጠን", "Hangii sirrii")}
          </p>
          <div className="mt-1 flex items-center justify-between gap-2">
            <p className="font-display text-2xl font-semibold tabular-nums text-primary">
              {formatCurrency(amount)}
            </p>
            {copyButton(
              "amount",
              String(amount),
              t("Copy amount", "መጠን ቅዳ", "Hangii garagalchi"),
            )}
          </div>
          <p className="mt-1 text-[10px] text-on-surface-muted">
            {t(
              "VAT included — no extra fees",
              "ቫት ተካቷል — ተጨማሪ ክፍያ የለም",
              "VAT dabaleera — kaffaltiin dabalataa hin jiru",
            )}
          </p>
        </div>

        <div className="rounded-xl border border-outline-variant/70 bg-surface-container-low p-4">
          <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-on-surface-muted">
            {t("Order reference", "የትዕዛዝ ማጣቀሻ", "Wabii ajajaa")}
          </p>
          <div className="mt-1 flex items-center justify-between gap-2">
            <p className="font-mono text-lg font-bold tracking-tight text-on-surface">
              #{orderNumber}
            </p>
            {copyButton(
              "order",
              orderNumber,
              t(
                "Copy order reference",
                "የትዕዛዝ ማጣቀሻ ቅዳ",
                "Wabii ajajaa garagalchi",
              ),
            )}
          </div>
          <p className="mt-1 text-[10px] text-on-surface-muted">
            {t(
              "Use this as the transfer remark",
              "ይህንን እንደ ዝውውር ማስታወሻ ይጠቀሙ",
              "Kana akka yaadannoo dabarsaatti fayyadami",
            )}
          </p>
        </div>
      </div>

      {/* Branch receiving accounts */}
      <div className="space-y-2">
        <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-on-surface-muted">
          {t(
            "Branch receiving accounts",
            "የቅርንጫፍ መቀበያ አካውንቶች",
            "Herrega fudhattoota damee",
          )}
        </p>
        {sortedAccounts.length === 0 ? (
          <p className="rounded-xl border border-warning/35 bg-warning-container px-3.5 py-3 text-xs leading-relaxed text-on-warning-container">
            {t(
              "No receiving account is configured yet. Please contact the branch before sending money.",
              "የመቀበያ አካውንት አልተዘጋጀም። እባክዎ ገንዘብ ከመላክዎ በፊት ቅርንጫፉን ያገናኙ።",
              "Ammaaf herregni fudhattootaa hin qindaa'in. Maaloo osoo maallaqa hin ergin dura damee qunnami.",
            )}
          </p>
        ) : (
          sortedAccounts.map((account, index) => {
            const provider = normalizeProvider(account.provider);
            const ProviderIcon = providerIcon(provider);
            const copyKey = `account-${index}-${account.accountNumber}`;
            return (
              <div
                key={copyKey}
                className={`rounded-xl border p-3.5 ${
                  account.isDefault
                    ? "border-primary/35 bg-surface-container-lowest"
                    : "border-outline-variant/60 bg-surface-container-low/60"
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-on-surface">
                        <ProviderIcon
                          className="h-3.5 w-3.5 text-primary"
                          aria-hidden="true"
                        />
                        {providerLabel(provider)}
                      </span>
                      {account.isDefault && (
                        <span className="rounded-full bg-primary-container px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-on-primary-container">
                          {t("Recommended", "የሚመከር", "Gorfame")}
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-[11px] text-on-surface-muted">
                      {account.accountName}
                    </p>
                    <p className="mt-1 font-mono text-base font-bold tracking-wide text-on-surface">
                      {account.accountNumber}
                    </p>
                  </div>
                  {copyButton(
                    copyKey,
                    account.accountNumber,
                    t(
                      "Copy account number",
                      "የአካውንት ቁጥር ቅዳ",
                      "Lakkoofsa herregaa garagalchi",
                    ),
                  )}
                </div>
                {account.instructions && (
                  <p className="mt-2 text-[11px] leading-relaxed text-on-surface-muted">
                    {account.instructions}
                  </p>
                )}
              </div>
            );
          })
        )}
        <span
          role="status"
          aria-live="polite"
          className="sr-only"
        >
          {copied
            ? t("Copied to clipboard", "ወደ ክሊፕቦርድ ተቀድቷል", "Garagalatti irratti kuufameera")
            : ""}
        </span>
      </div>

      {/* Provider-specific steps — only for configured providers */}
      {configuredProviders.length > 0 && (
        <div
          className={`grid grid-cols-1 gap-3 ${
            configuredProviders.length > 1 ? "sm:grid-cols-2" : ""
          }`}
        >
          {configuredProviders.map((provider) => {
            const Icon = providerIcon(provider);
            const details = providerSteps[provider] ?? providerSteps.OTHER;
            return (
              <div
                key={provider}
                className="rounded-xl border border-outline-variant/60 bg-surface-container/40 p-3.5"
              >
                <p className="mb-2 flex items-center gap-1.5 text-xs font-bold text-on-surface">
                  <Icon className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                  {t(details.title[0], details.title[1], details.title[2])}
                </p>
                <ol className="list-decimal space-y-1.5 pl-4 text-[11px] leading-relaxed text-on-surface-muted marker:font-bold marker:text-primary">
                  {details.steps.map((step) => (
                    <li key={step[0]}>{t(step[0], step[1], step[2])}</li>
                  ))}
                </ol>
              </div>
            );
          })}
        </div>
      )}

      <button
        type="button"
        onClick={onPaid}
        className="w-full rounded-xl bg-primary px-5 py-3.5 text-sm font-bold text-on-primary shadow-xs transition-all hover:bg-primary-light active:scale-[0.99]"
      >
        {t(
          "I’ve paid — enter transaction reference",
          "ከፍያለሁ — የግብይት ማጣቀሻ አስገባ",
          "Kaffaleera — wabii daldalaa galchi",
        )}
      </button>

      {branchName && (
        <p className="text-center text-[10px] text-on-surface-faint">
          {t("Paying", "እየከፈሉ ያለው", "Kaffalaa")} · {branchName}
        </p>
      )}
    </section>
  );
}
