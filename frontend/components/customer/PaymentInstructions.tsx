"use client";

import { useEffect, useRef, useState } from "react";
import {
  Building2,
  Check,
  ChevronDown,
  Copy,
  ShieldCheck,
  Smartphone,
} from "lucide-react";

import { useLanguage } from "@/contexts/LanguageContext";
import type { PaymentAccount, PaymentProvider } from "@/types";
import { formatCurrency } from "@/lib/format";
import {
  normalizeProvider,
  sortPaymentAccounts,
  verificationBankForProvider,
} from "@/lib/payment";

interface PaymentInstructionsProps {
  orderNumber: string;
  amount: number;
  branchName?: string;
  accounts: PaymentAccount[];
  /** Currently selected verification bank value (e.g. "telebirr", "cbe"). */
  selectedBank?: string;
  /** Called when the customer selects an account card. */
  onSelectAccount?: (account: PaymentAccount, bankValue: string) => void;
  /** Renders the verification form right below in the same card. */
  children?: React.ReactNode;
}

const accountKey = (account: PaymentAccount, index: number) =>
  `account-${index}-${normalizeProvider(account.provider)}-${account.accountNumber}`;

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
  selectedBank,
  onSelectAccount,
  children,
}: PaymentInstructionsProps) {
  const { t } = useLanguage();
  const [copied, setCopied] = useState<string | null>(null);
  const [copyFailed, setCopyFailed] = useState(false);
  const [stepsOpen, setStepsOpen] = useState(false);
  const [selectedAccountKey, setSelectedAccountKey] = useState<string | null>(
    null,
  );
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current) window.clearTimeout(copyTimerRef.current);
    };
  }, []);

  const handleCopy = async (key: string, value: string) => {
    if (copyTimerRef.current) window.clearTimeout(copyTimerRef.current);
    const ok = await copyText(value);
    if (!ok) {
      setCopied(null);
      setCopyFailed(true);
      copyTimerRef.current = window.setTimeout(
        () => setCopyFailed(false),
        3000,
      );
      return;
    }
    setCopyFailed(false);
    setCopied(key);
    copyTimerRef.current = window.setTimeout(() => {
      setCopied((current) => (current === key ? null : current));
    }, 1800);
  };

  const sortedAccounts = sortPaymentAccounts(accounts ?? []);
  const tappedAccount = selectedAccountKey
    ? sortedAccounts.find(
        (account, index) => accountKey(account, index) === selectedAccountKey,
      )
    : undefined;
  const tappedBank = tappedAccount
    ? verificationBankForProvider(tappedAccount.provider)
    : "";
  const firstBankMatch = sortedAccounts.find((account) => {
    if (!selectedBank) return false;
    return verificationBankForProvider(account.provider) === selectedBank;
  });
  const firstBankMatchKey = firstBankMatch
    ? accountKey(
        firstBankMatch,
        sortedAccounts.findIndex((account) => account === firstBankMatch),
      )
    : null;
  const activeAccountKey =
    selectedAccountKey &&
    tappedAccount &&
    (!tappedBank || !selectedBank || tappedBank === selectedBank)
      ? selectedAccountKey
      : firstBankMatchKey;

  const providerLabels: Record<PaymentProvider, readonly [string, string, string]> = {
    TELEBIRR: ["Telebirr", "ቴሌብር", "Telebirr"],
    CBE: ["CBE", "ሲቢኢ", "CBE"],
    OTHER: ["Other bank / wallet", "ሌላ ባንክ / ዋሌት", "Baankii / wallet biraa"],
  };

  const providerLabel = (provider: PaymentProvider) => {
    const label = providerLabels[provider] ?? providerLabels.OTHER;
    return t(label[0], label[1], label[2]);
  };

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
          "Paste it in the box below and tap Confirm payment.",
          "ከታች ባለው ሳጥን ላይ ለጥፈው ክፍያ አረጋግጥን ይንኩ።",
          "Saanduqa jalaa irratti maxxansiitii Kaffaltii mirkaneessi tuqi.",
        ],
      ],
    },
    CBE: {
      title: ["CBE / bank steps", "የCBE / ባንክ ደረጃዎች", "Tarkaanfiiwwan CBE / baankii"],
      steps: [
        [
          "Open your CBE app or transfer from your bank.",
          "የCBE አፕሊኬሽንዎን ይክፈቱ ወይም ከባንክዎ ያስተላልፉ።",
          "Appii CBE kee bani ykn baankii kee irraa dabarsi.",
        ],
        [
          "Transfer the exact amount to the account above.",
          "ትክክለኛውን መጠን ከላይ ወደሚገኘው አካውንት ያስተላልፉ።",
          "Hangii sirrii herrega olii irratti dabarsi.",
        ],
        [
          "Copy the FT transaction reference from your receipt or SMS.",
          "የFT ግብይት ማጣቀሻውን ከደረሰኙ ወይም SMS ይቅዱ።",
          "Wabii FT nagahee ykn SMS irraa garagalchi.",
        ],
        [
          "Paste it in the box below and tap Confirm payment.",
          "ከታች ባለው ሳጥን ላይ ለጥፈው ክፍያ አረጋግጥን ይንኩ።",
          "Saanduqa jalaa irratti maxxansiitii Kaffaltii mirkaneessi tuqi.",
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
          "Copy the transaction reference from your receipt or SMS.",
          "የግብይት ማጣቀሻውን ከደረሰኙ ወይም SMS ይቅዱ።",
          "Wabii daldalaa nagahee ykn SMS irraa garagalchi.",
        ],
        [
          "Paste it in the box below and tap Confirm payment.",
          "ከታች ባለው ሳጥን ላይ ለጥፈው ክፍያ አረጋግጥን ይንኩ።",
          "Saanduqa jalaa irratti maxxansiitii Kaffaltii mirkaneessi tuqi.",
        ],
      ],
    },
  };

  const amountCopied = copied === "amount";
  const orderRefCopied = copied === "order";

  const handleAccountTap = (account: PaymentAccount, copyKey: string) => {
    const provider = normalizeProvider(account.provider);
    const bankValue = verificationBankForProvider(provider);
    setSelectedAccountKey(copyKey);
    onSelectAccount?.(account, bankValue);
    void handleCopy(copyKey, account.accountNumber);
  };

  return (
    <section className="space-y-5 rounded-2xl border border-outline-variant/70 bg-surface-container-lowest p-5 font-sans shadow-xs sm:p-6">
      {/* Header */}
      <div className="space-y-1">
        <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.14em] text-accent">
          <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
          {t(
            "Direct transfer",
            "ቀጥታ ዝውውር",
            "Dabarsa kallattii",
          )}
        </span>
        <h2 className="font-display text-xl font-semibold text-on-surface">
          {t(
            "Pay & confirm your order",
            "ይክፈሉ እና ትዕዛዝዎን ያረጋግጡ",
            "Kaffaliitii ajaja kee mirkaneessi",
          )}
        </h2>
        <p className="text-xs leading-relaxed text-on-surface-muted">
          {t(
            "Send the exact amount below, then paste the confirmation code from your SMS.",
            "ከታች ያለውን ትክክለኛ መጠን ይላኩና ከSMSዎ የማረጋገጫ ኮዱን ይለጥፉ።",
            "Hangii sirrii jala jiru ergiitii koodii mirkaneessaa SMS kee irraa maxxansi.",
          )}
        </p>
      </div>

      {/* Exact amount + order reference */}
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        <div className="flex items-center justify-between gap-3 rounded-xl border border-primary/25 bg-primary-container/40 px-4 py-3.5">
          <div className="min-w-0">
            <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-on-surface-muted">
              {t("Amount to pay", "የሚከፈል መጠን", "Hangii kaffalamu")}
            </p>
            <p className="mt-0.5 font-display text-2xl font-semibold tabular-nums text-primary sm:text-3xl">
              {formatCurrency(amount)}
            </p>
            <p className="mt-0.5 text-[10px] text-on-surface-muted">
              {t(
                "VAT included · no extra fees",
                "ቫት ተካቷል · ተጨማሪ ክፍያ የለም",
                "VAT dabaleera · kaffaltiin dabalataa hin jiru",
              )}
            </p>
          </div>

          <button
            type="button"
            onClick={() => void handleCopy("amount", String(amount))}
            aria-label={t("Copy amount", "መጠን ቅዳ", "Hangii garagalchi")}
            className={`inline-flex h-11 shrink-0 items-center gap-1.5 rounded-xl border px-3.5 text-xs font-semibold transition-colors ${
              amountCopied
                ? "border-success/40 bg-success-container text-on-success-container"
                : "border-outline-variant/80 bg-surface-container-lowest text-on-surface hover:border-primary/50 hover:text-primary"
            }`}
          >
            {amountCopied ? (
              <>
                <Check className="h-4 w-4" aria-hidden="true" />
                <span>{t("Copied", "ተቀድቷል", "Garagalfame")}</span>
              </>
            ) : (
              <>
                <Copy className="h-4 w-4" aria-hidden="true" />
                <span>{t("Copy", "ቅዳ", "Garagalchi")}</span>
              </>
            )}
          </button>
        </div>

        <div className="flex items-center justify-between gap-3 rounded-xl border border-outline-variant/70 bg-surface-container-low px-4 py-3.5">
          <div className="min-w-0">
            <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-on-surface-muted">
              {t("Order reference", "የትዕዛዝ ማጣቀሻ", "Wabii ajajaa")}
            </p>
            <p className="mt-0.5 font-mono text-xl font-bold tracking-wide text-on-surface">
              #{orderNumber}
            </p>
            <p className="mt-0.5 text-[10px] leading-snug text-on-surface-muted">
              {t(
                "Use as the transfer remark if your bank asks for one",
                "ባንኩ ካስፈለገው እንደ ዝውውር ማስታወሻ ይጠቀሙ",
                "Baankiin yoo gaafate akka yaadannoo dabarsaatti fayyadami",
              )}
            </p>
          </div>

          <button
            type="button"
            onClick={() => void handleCopy("order", orderNumber)}
            aria-label={t(
              "Copy order reference",
              "የትዕዛዝ ማጣቀሻ ቅዳ",
              "Wabii ajajaa garagalchi",
            )}
            className={`inline-flex h-11 shrink-0 items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition-colors ${
              orderRefCopied
                ? "border-success/40 bg-success-container text-on-success-container"
                : "border-outline-variant/80 bg-surface-container-lowest text-on-surface hover:border-primary/50 hover:text-primary"
            }`}
          >
            {orderRefCopied ? (
              <>
                <Check className="h-4 w-4" aria-hidden="true" />
                <span>{t("Copied", "ተቀድቷል", "Garagalfame")}</span>
              </>
            ) : (
              <>
                <Copy className="h-4 w-4" aria-hidden="true" />
                <span>{t("Copy", "ቅዳ", "Garagalchi")}</span>
              </>
            )}
          </button>
        </div>
      </div>

      {copyFailed && (
        <p
          role="alert"
          className="rounded-xl border border-warning/35 bg-warning-container px-3.5 py-2.5 text-xs font-semibold text-on-warning-container"
        >
          {t(
            "Couldn't copy automatically — press and hold the number to copy it manually.",
            "በራስ-ሰር መቅዳት አልተቻለም — ቁጥሩን ተጭነው ይያዙና በእጅ ይቅዱ።",
            "Ofumaan garagalchuu hin dandeenye — lakkoofsa dhiibii qabadhiitii harkaan garagalchi.",
          )}
        </p>
      )}

      {/* Step 1: selectable receiving account cards */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <p className="flex items-center gap-2 text-xs font-semibold text-on-surface">
            <span className="flex h-5 w-5 items-center justify-center rounded-full bg-primary-container text-[10px] font-bold text-on-primary-container">
              1
            </span>
            {t(
              "Tap an account to copy",
              "ለመቅዳት አካውንት ይንኩ",
              "Garagalchuuf herrega tuqi",
            )}
          </p>
          {branchName && (
            <span className="truncate text-[11px] text-on-surface-faint">
              {branchName}
            </span>
          )}
        </div>

        {sortedAccounts.length === 0 ? (
          <p className="rounded-xl border border-warning/35 bg-warning-container px-3.5 py-3 text-xs leading-relaxed text-on-warning-container">
            {t(
              "No receiving account is configured yet. Please contact the branch before sending money.",
              "የመቀበያ አካውንት አልተዘጋጀም። እባክዎ ገንዘብ ከመላክዎ በፊት ቅርንጫፉን ያገናኙ።",
              "Ammaaf herregni fudhattootaa hin qindaa'in. Maaloo osoo maallaqa hin ergin dura damee qunnami.",
            )}
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {sortedAccounts.map((account, index) => {
              const provider = normalizeProvider(account.provider);
              const ProviderIcon = providerIcon(provider);
              const copyKey = accountKey(account, index);
              const isCopied = copied === copyKey;
              const isSelected = activeAccountKey === copyKey;

              return (
                <button
                  key={copyKey}
                  type="button"
                  onClick={() => handleAccountTap(account, copyKey)}
                  aria-pressed={isSelected}
                  aria-label={t(
                    `Copy ${providerLabel(provider)} account number ${account.accountNumber}`,
                    `የ${providerLabel(provider)} አካውንት ቁጥር ${account.accountNumber} ቅዳ`,
                    `Lakkoofsa herregaa ${providerLabel(provider)} ${account.accountNumber} garagalchi`,
                  )}
                  className={`group flex min-h-11 w-full flex-col rounded-xl border p-3.5 text-left transition-all active:scale-[0.99] ${
                    isSelected
                      ? "border-primary bg-primary-container/35 ring-1 ring-primary/25"
                      : "border-outline-variant/70 bg-surface-container-low/60 hover:border-primary/45 hover:bg-surface-container-lowest"
                  }`}
                >
                  <div className="flex w-full items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <ProviderIcon
                          className="h-4 w-4 shrink-0 text-primary"
                          aria-hidden="true"
                        />
                        <span className="text-xs font-bold text-on-surface">
                          {providerLabel(provider)}
                        </span>
                        {account.isDefault && (
                          <span className="rounded-full bg-primary-container px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-on-primary-container">
                            {t("Fastest", "ፈጣን", "Saffisaa")}
                          </span>
                        )}
                      </div>
                      {account.accountName?.trim() && (
                        <p className="mt-0.5 truncate text-[11px] text-on-surface-muted">
                          {account.accountName}
                        </p>
                      )}
                      <p className="mt-1 font-mono text-base font-bold tracking-wide text-on-surface">
                        {account.accountNumber}
                      </p>
                    </div>

                    <span
                      className={`inline-flex h-11 min-w-11 shrink-0 items-center justify-center gap-1 rounded-lg border px-2 text-[11px] font-semibold transition-colors ${
                        isCopied
                          ? "border-success/40 bg-success-container text-on-success-container"
                          : "border-outline-variant/70 bg-surface-container-lowest text-on-surface-muted group-hover:border-primary/50 group-hover:text-primary"
                      }`}
                    >
                      {isCopied ? (
                        <>
                          <Check className="h-4 w-4" aria-hidden="true" />
                          <span className="sr-only sm:not-sr-only">
                            {t("Copied", "ተቀድቷል", "Garagalfame")}
                          </span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-4 w-4" aria-hidden="true" />
                          <span className="sr-only sm:not-sr-only">
                            {t("Copy", "ቅዳ", "Garagalchi")}
                          </span>
                        </>
                      )}
                    </span>
                  </div>

                  {account.instructions && (
                    <p className="mt-2 text-[11px] leading-relaxed text-on-surface-muted">
                      {account.instructions}
                    </p>
                  )}
                </button>
              );
            })}
          </div>
        )}

        {/* Collapsible quick steps (hidden by default so the screen stays calm) */}
        {configuredProviders.length > 0 && (
          <div>
            <button
              type="button"
              onClick={() => setStepsOpen((open) => !open)}
              aria-expanded={stepsOpen}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-lg px-1 text-xs font-semibold text-primary transition-colors hover:text-primary-light"
            >
              <ChevronDown
                className={`h-4 w-4 transition-transform ${
                  stepsOpen ? "rotate-180" : ""
                }`}
                aria-hidden="true"
              />
              <span>
                {stepsOpen
                  ? t(
                      "Hide payment steps",
                      "የክፍያ ደረጃዎችን ደብቅ",
                      "Tarkaanfiiwwan kaffaltii dhoksi",
                    )
                  : t(
                      "How to pay?",
                      "እንዴት ልክፈል?",
                      "Akkamitti kaffala?",
                    )}
              </span>
            </button>

            {stepsOpen && (
              <div
                className={`mt-1 grid grid-cols-1 gap-3 ${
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
                        <Icon
                          className="h-3.5 w-3.5 text-primary"
                          aria-hidden="true"
                        />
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
          </div>
        )}

        <span role="status" aria-live="polite" className="sr-only">
          {copied
            ? t(
                "Copied to clipboard",
                "ወደ ክሊፕቦርድ ተቀድቷል",
                "Garagalatti irratti kuufameera",
              )
            : ""}
        </span>
      </div>

      {/* Step 2: embedded verification form */}
      {children && (
        <div className="border-t border-outline-variant/60 pt-5">
          {children}
        </div>
      )}
    </section>
  );
}
