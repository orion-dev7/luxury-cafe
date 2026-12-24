"use client";

import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Hash,
  Landmark,
  Search,
  Smartphone,
  User,
  XCircle,
} from "lucide-react";

import { useLanguage } from "@/contexts/LanguageContext";
import type { AdminOrder, Branch, PaymentAccount } from "@/types";
import { formatCurrency, formatDateTime } from "@/lib/format";
import {
  PAYMENT_METHOD_LABELS,
  labelOf,
  type LocalizedLabel,
} from "@/lib/labels";
import {
  latestAttemptOf,
  pickExpectedAccount,
  summarizeVerifyResult,
  type VerifyResultCode,
  type VerifyResultTone,
} from "@/lib/paymentReview";

const RESULT_META: Record<
  VerifyResultCode,
  { label: LocalizedLabel; tone: VerifyResultTone }
> = {
  verified: {
    label: [
      "Verified by Verify.ET",
      "በVerify.ET ተረጋግጧል",
      "Verify.ET'n mirkanaa'eera",
    ],
    tone: "success",
  },
  amount_mismatch: {
    label: ["Amount mismatch", "የመጠን ልዩነት", "Hangiin hin walfakke"],
    tone: "warning",
  },
  receiver_mismatch: {
    label: [
      "Receiver mismatch",
      "የተቀባይ ልዩነት",
      "Fudhataan hin walfakke",
    ],
    tone: "warning",
  },
  not_found: {
    label: [
      "Transaction not found",
      "ግብይቱ አልተገኘም",
      "Daldalli hin argamne",
    ],
    tone: "danger",
  },
  provider_error: {
    label: ["Verify.ET error", "የVerify.ET ስህተት", "Dogoggora Verify.ET"],
    tone: "danger",
  },
  pending: {
    label: [
      "Verification pending",
      "ማረጋገጫ በመጠበቅ ላይ",
      "Mirkaneessi eegaa jira",
    ],
    tone: "info",
  },
  no_attempt: {
    label: [
      "No proof submitted",
      "ማስረጃ አልቀረበም",
      "Ragaan hin dhiyaanne",
    ],
    tone: "neutral",
  },
};

const TONE_BANNER: Record<VerifyResultTone, string> = {
  success: "border-success/25 bg-success-container/50 text-success",
  warning: "border-warning/30 bg-warning-container/50 text-warning",
  danger: "border-danger/30 bg-danger-container/50 text-danger",
  info: "border-info/25 bg-info-container/50 text-info",
  neutral: "border-outline-variant/50 bg-surface-container text-on-surface-muted",
};

const TONE_ICON: Record<VerifyResultTone, string> = {
  success: "bg-success-container text-success",
  warning: "bg-warning-container text-warning",
  danger: "bg-danger-container text-danger",
  info: "bg-info-container text-info",
  neutral: "bg-surface-container-high text-on-surface-muted",
};

function ResultIcon({ tone }: { tone: VerifyResultTone }) {
  if (tone === "success") return <CheckCircle2 className="h-4 w-4" aria-hidden="true" />;
  if (tone === "danger") return <XCircle className="h-4 w-4" aria-hidden="true" />;
  if (tone === "warning") return <AlertTriangle className="h-4 w-4" aria-hidden="true" />;
  if (tone === "info") return <Clock className="h-4 w-4" aria-hidden="true" />;
  return <Search className="h-4 w-4" aria-hidden="true" />;
}

function AccountBlock({
  account,
  expectedAmount,
  t,
}: {
  account: PaymentAccount | null;
  expectedAmount: number;
  t: (en: string, am?: string, om?: string) => string;
}) {
  if (!account) {
    return (
      <p className="text-[11px] leading-relaxed text-warning">
        {t(
          "No default receiving account is configured for this branch. Compare the transfer manually against the branch's payment accounts.",
          "ለዚህ ቅርንጫፍ ነባሪ ተቀባይ መለያ አልተዋቀረም። ዝውውሩን ከቅርንጫፉ የክፍያ መለያዎች ጋር በእጅ ያመሳስሉ።",
          "Damee kanaaf herregni fudhattootaa durti hin qindeeffamne. Dabarsa kana harkaan herrega kaffaltii damee waliin madaali.",
        )}
      </p>
    );
  }
  return (
    <dl className="space-y-1.5 text-xs">
      <div className="flex items-center justify-between gap-2">
        <dt className="text-on-surface-muted">
          {t("Expected amount", "የሚጠበቀው መጠን", "Hangii eegamu")}
        </dt>
        <dd className="font-black tabular-nums text-on-surface">
          {formatCurrency(expectedAmount)}
        </dd>
      </div>
      <div className="flex items-start gap-2 text-on-surface-muted">
        <Landmark
          className="mt-0.5 h-3.5 w-3.5 shrink-0 text-on-surface-faint"
          aria-hidden="true"
        />
        <div className="min-w-0">
          <p className="font-semibold text-on-surface">
            {t(...labelOf(PAYMENT_METHOD_LABELS, account.provider.toUpperCase()))}
          </p>
          <p className="truncate">{account.accountName}</p>
          <p className="font-mono text-[11px] text-on-surface-faint">
            {account.accountNumber}
          </p>
        </div>
      </div>
    </dl>
  );
}

export default function PaymentComparison({
  order,
  branch,
}: {
  order: AdminOrder;
  branch?: Branch | null;
}) {
  const { t } = useLanguage();
  const attempt = latestAttemptOf(order);
  const summary = summarizeVerifyResult(order);
  const expected = pickExpectedAccount(branch?.paymentAccounts);
  const meta = RESULT_META[summary.code];

  let detail: string;
  switch (summary.code) {
    case "verified":
      detail = t(
        "Verify.ET confirmed the transfer. Check the receiver and amount below before approving.",
        "Verify.ET ዝውውሩን አረጋግጧል። ከማጽደቅዎ በፊት ተቀባዩንና መጠኑን ከዚህ በታች ያረጋግጡ።",
        "Verify.ET dabarsa kana mirkaneesseera. Osoo hin mirkaneessin dura fudhataa fi hangii armaan gadii ilaali.",
      );
      break;
    case "amount_mismatch": {
      if (summary.amountDiff !== undefined && summary.amountDiff < 0) {
        detail = t(
          `Verify.ET found ${formatCurrency(Math.abs(summary.amountDiff))} less than the order total.`,
          `Verify.ET ከትዕዛዙ ድምር ${formatCurrency(Math.abs(summary.amountDiff))} ያነሰ አገኘ።`,
          `Verify.ET waliigala ajajaa irraa ${formatCurrency(Math.abs(summary.amountDiff))} gadi aanaa argateera.`,
        );
      } else if (summary.amountDiff !== undefined && summary.amountDiff > 0) {
        detail = t(
          `Verify.ET found ${formatCurrency(summary.amountDiff)} more than the order total.`,
          `Verify.ET ከትዕዛዙ ድምር ${formatCurrency(summary.amountDiff)} በላይ አገኘ።`,
          `Verify.ET waliigala ajajaa irraa ${formatCurrency(summary.amountDiff)} ol argateera.`,
        );
      } else {
        detail = t(
          "The amount does not match the order total. Confirm with the customer before approving.",
          "መጠኑ ከትዕዛዙ ድምር ጋር አይመሳሰልም። ከማጽደቅዎ በፊት ከደንበኛው ጋር ያረጋግጡ።",
          "Hangiin waliigala ajajaa waliin hin walfakku. Osoo hin mirkaneessin dura maamilaa waliin mirkaneessi.",
        );
      }
      break;
    }
    case "receiver_mismatch":
      detail = t(
        "The transfer was not matched to the branch's receiving account. Check the receiver name and account before approving.",
        "ዝውውሩ ከቅርንጫፉ ተቀባይ መለያ ጋር አልተመሳሰለም። ከማጽደቅዎ በፊት የተቀባዩን ስምና መለያ ያረጋግጡ።",
        "Dabarsni herrega fudhattootaa damee waliin hin walsimne. Osoo hin mirkaneessin dura maqaa fi herrega fudhataa mirkaneessi.",
      );
      break;
    case "not_found":
      detail = t(
        "Verify.ET could not find this reference. Reject or request a new proof, or verify it manually in the bank statement.",
        "Verify.ET ይህን ማጣቀሻ ማግኘት አልቻለም። ውድቅ ያድርጉ ወይም አዲስ ማስረጃ ይጠይቁ፣ ወይም በባንክ ማስታወሻ ላይ በእጅ ያረጋግጡ።",
        "Verify.ET wabii kana argachuu hin dandeenye. Kufi ykn ragaa haaraa gaafadhu, ykn ibsaa baankii irratti harkaan mirkaneessi.",
      );
      break;
    case "provider_error":
      detail = t(
        "Verify.ET could not check this transfer right now. Try again later or verify it on the bank statement.",
        "Verify.ET ይህን ዝውውር አሁን ማረጋገጥ አልቻለም። በኋላ ይሞክሩ ወይም በባንክ ማስታወሻ ላይ ያረጋግጡ።",
        "Verify.ET dabarsa kana amma mirkaneessuu hin dandeenye. Booda yaali ykn ibsaa baankii irratti mirkaneessi.",
      );
      break;
    case "pending":
      detail = t(
        "Verify.ET is still checking this transfer. Wait a moment or review the evidence manually.",
        "Verify.ET አሁንም ይህን ዝውውር እያረጋገጠ ነው። ትንሽ ይጠብቁ ወይም ማስረጃውን በእጅ ይገምግሙ።",
        "Verify.ET dabarsa kana ammas ilaalaa jira. Muraasa eegi ykn ragaa harkaan gamaggami.",
      );
      break;
    default:
      detail = t(
        "No transaction reference has been submitted for this order yet.",
        "ለዚህ ትዕዛዝ እስካሁን የግብይት ማጣቀሻ አልቀረበም።",
        "Ajaja kanaaf ammaaf wabiin daldalaa hin dhiyaanne.",
      );
  }

  const verifiedAmount =
    summary.verifiedAmount !== undefined
      ? formatCurrency(summary.verifiedAmount)
      : t("Not returned", "አልተመለሰም", "Hin deebine");

  return (
    <div className="space-y-3">
      <div
        className={`flex items-start gap-3 rounded-xl border px-3.5 py-3 ${TONE_BANNER[meta.tone]}`}
      >
        <span
          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${TONE_ICON[meta.tone]}`}
        >
          <ResultIcon tone={meta.tone} />
        </span>
        <div className="min-w-0">
          <p className="text-xs font-bold">{t(...meta.label)}</p>
          <p className="mt-0.5 text-[11px] leading-relaxed text-on-surface-muted">
            {detail}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <section className="rounded-xl border border-outline-variant/50 bg-surface-container/30 p-3.5">
          <div className="mb-2 flex items-center justify-between gap-2">
            <h3 className="text-[11px] font-bold uppercase tracking-wider text-on-surface-faint">
              {t("Expected", "የሚጠበቀው", "Eegamu")}
            </h3>
            <span className="text-[10px] font-semibold text-on-surface-faint">
              #{order.orderNumber}
            </span>
          </div>
          <AccountBlock
            account={expected}
            expectedAmount={order.total}
            t={t}
          />
        </section>

        <section className="rounded-xl border border-outline-variant/50 bg-surface-container/30 p-3.5">
          <h3 className="mb-2 text-[11px] font-bold uppercase tracking-wider text-on-surface-faint">
            {t("Submitted by customer", "በደንበኛው የቀረበ", "Maamila irraa dhiyaate")}
          </h3>
          {!attempt ? (
            <p className="text-[11px] leading-relaxed text-on-surface-muted">
              {t(
                "No proof submitted yet.",
                "እስካሁን ማስረጃ አልቀረበም።",
                "Ammaaf ragaan hin dhiyaanne.",
              )}
            </p>
          ) : (
            <dl className="space-y-1.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <dt className="text-on-surface-muted">
                  {t("Verified amount", "የተረጋገጠ መጠን", "Hangii mirkanaa'e")}
                </dt>
                <dd className="font-black tabular-nums text-on-surface">
                  {verifiedAmount}
                </dd>
              </div>
              <div className="flex items-start gap-2 text-on-surface-muted">
                <Landmark
                  className="mt-0.5 h-3.5 w-3.5 shrink-0 text-on-surface-faint"
                  aria-hidden="true"
                />
                <span className="font-semibold text-on-surface">
                  {t(
                    ...labelOf(PAYMENT_METHOD_LABELS, attempt.bank.toUpperCase()),
                  )}
                </span>
              </div>
              <div className="flex items-start gap-2 text-on-surface-muted">
                <Hash
                  className="mt-0.5 h-3.5 w-3.5 shrink-0 text-on-surface-faint"
                  aria-hidden="true"
                />
                <span className="break-all font-mono text-[11px] font-semibold text-on-surface">
                  {attempt.referenceRaw || attempt.reference}
                </span>
              </div>
              {attempt.phone && (
                <div className="flex items-center gap-2 text-on-surface-muted">
                  <Smartphone
                    className="h-3.5 w-3.5 shrink-0 text-on-surface-faint"
                    aria-hidden="true"
                  />
                  <span>{attempt.phone}</span>
                </div>
              )}
              {attempt.senderName && (
                <div className="flex items-center gap-2 text-on-surface-muted">
                  <User
                    className="h-3.5 w-3.5 shrink-0 text-on-surface-faint"
                    aria-hidden="true"
                  />
                  <span>
                    {t("Sender", "ላኪ", "Ergaa")}:{" "}
                    <span className="font-semibold text-on-surface">
                      {attempt.senderName}
                    </span>
                  </span>
                </div>
              )}
              <div className="flex items-center gap-2 text-[11px] text-on-surface-faint">
                <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                {formatDateTime(attempt.createdAt)}
              </div>
            </dl>
          )}
        </section>
      </div>
    </div>
  );
}

export { PaymentComparison };
