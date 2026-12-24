"use client";

import { ExternalLink, Image as ImageIcon } from "lucide-react";

import { useLanguage } from "@/contexts/LanguageContext";
import type { PaymentAttemptEvidence, VerifyStatus } from "@/types";
import { formatCurrency, formatDateTime } from "@/lib/format";
import {
  PAYMENT_METHOD_LABELS,
  SUBMITTED_BY_LABELS,
  VERIFY_STATUS_LABELS,
  labelOf,
} from "@/lib/labels";

const VERIFY_STATUS_STYLES: Record<string, string> = {
  PENDING: "bg-info-container text-info border-info/20",
  VERIFIED: "bg-success-container text-success border-success/20",
  NOT_FOUND: "bg-danger-container text-danger border-danger/20",
  MISMATCH: "bg-warning-container text-warning border-warning/20",
  ERROR: "bg-danger-container text-danger border-danger/20",
};

export const BANK_LABELS: Record<string, string> = {
  cbe: "CBE",
  telebirr: "Telebirr",
  cbebirr: "CBE Birr",
  mpesa: "M-Pesa",
  boa: "Bank of Abyssinia",
  dashen: "Dashen Bank",
  awash: "Awash Bank",
  siinqee: "Siinqee Bank",
  kaafiebirr: "Kaafi Birr",
  coopayebirr: "Coopay Birr",
};

function bankLabel(bank: string, t: (en: string, am?: string, om?: string) => string) {
  return t(...labelOf(PAYMENT_METHOD_LABELS, bank.toUpperCase()));
}

function VerifyBadge({ status }: { status: VerifyStatus }) {
  const { t } = useLanguage();
  return (
    <span
      className={`text-[9px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full border ${
        VERIFY_STATUS_STYLES[status] ??
        "bg-surface-container text-on-surface-muted border-outline-variant/50"
      }`}
    >
      {t(...labelOf(VERIFY_STATUS_LABELS, status))}
    </span>
  );
}

function AmountComparison({
  attempt,
  orderTotal,
}: {
  attempt: PaymentAttemptEvidence;
  orderTotal: number;
}) {
  const { t } = useLanguage();
  const amount = attempt.verifiedAmount;
  if (typeof amount !== "number" || !Number.isFinite(amount)) {
    return (
      <span className="text-on-surface-faint">
        {t("Verify.ET did not return an amount", "Verify.ET መጠን አልመለሰም", "Verify.ET hangii hin deebisne")}
      </span>
    );
  }
  const diff = Math.round((amount - orderTotal) * 100) / 100;
  if (Math.abs(diff) < 0.01) {
    return (
      <span className="font-semibold text-success">
        {t("Amount matches order total", "መጠኑ ከትዕዛዙ ድምር ጋር ይመሳሰላል", "Hangiin waliigala ajajaa waliin wal fakkaata")} (
        <span className="tabular-nums">{formatCurrency(orderTotal)}</span>)
      </span>
    );
  }
  if (diff < 0) {
    return (
      <span className="font-semibold text-danger">
        {t("Underpaid by", "ያነሰ ተከፍሏል", "Hangi gadi aanaa kaffalame")} <span className="tabular-nums">{formatCurrency(Math.abs(diff))}</span> —{" "}
        {t("verified", "የተረጋገጠ", "mirkaneeffameera")} <span className="tabular-nums">{formatCurrency(amount)}</span> /{" "}
        {t("order total", "የትዕዛዝ ድምር", "waliigala ajajaa")} <span className="tabular-nums">{formatCurrency(orderTotal)}</span>
      </span>
    );
  }
  return (
    <span className="font-semibold text-warning">
      {t("Overpaid by", "በላይ ተከፍሏል", "Hanga dabalataa kaffalame")} <span className="tabular-nums">{formatCurrency(diff)}</span> —{" "}
      {t("verified", "የተረጋገጠ", "mirkaneeffameera")} <span className="tabular-nums">{formatCurrency(amount)}</span> /{" "}
      {t("order total", "የትዕዛዝ ድምር", "waliigala ajajaa")} <span className="tabular-nums">{formatCurrency(orderTotal)}</span>
    </span>
  );
}

function SettlementMatchLine({ attempt }: { attempt: PaymentAttemptEvidence }) {
  const { t } = useLanguage();
  const match = attempt.settlementMatch;
  if (!match) {
    return (
      <span className="text-on-surface-faint">
        {t("Not returned by Verify.ET", "በVerify.ET አልተመለሰም", "Verify.ET irraa hin deebine")}
      </span>
    );
  }
  if (match.matched && !match.ambiguous) {
    const confidence =
      typeof match.confidence === "number"
        ? ` (${Math.round(match.confidence * 100)}%)`
        : "";
    return (
      <span className="font-semibold text-success">
        {t("Receiver matched", "ተቀባይ ተመሳስሏል", "Fudhataan walsimameera")} {confidence}
      </span>
    );
  }
  return (
    <span className="font-semibold text-danger">
      {match.reason ||
        (match.ambiguous
          ? t("Receiver match is ambiguous", "የተቀባይ ዝምድና ግልጽ አይደለም", "Walsimannaan fudhataa hin ifne")
          : t("Paid to a different account", "ወደ ሌላ መለያ ተከፍሏል", "Herrega biraatti kaffalameera"))}
    </span>
  );
}

export function PaymentEvidenceCard({
  attempt,
  orderTotal,
}: {
  attempt: PaymentAttemptEvidence;
  orderTotal: number;
}) {
  const { t } = useLanguage();
  const payload =
    attempt.rawResult !== undefined && attempt.rawResult !== null
      ? JSON.stringify(attempt.rawResult, null, 2)
      : null;
  const submitted =
    attempt.rawSubmit !== undefined && attempt.rawSubmit !== null
      ? JSON.stringify(attempt.rawSubmit, null, 2)
      : null;

  return (
    <div className="rounded-xl border border-outline-variant/50 bg-surface-container-lowest p-3.5 space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-bold text-on-surface">
          {bankLabel(attempt.bank, t)}
        </span>
        <span className="font-mono text-[11px] font-semibold text-on-surface-muted">
          {attempt.referenceRaw || attempt.reference}
        </span>
        <VerifyBadge status={attempt.verifyStatus} />
        {attempt.verifyHttpStatus !== undefined && (
          <span className="text-[10px] text-on-surface-faint">
            HTTP {attempt.verifyHttpStatus}
          </span>
        )}
        <span className="ml-auto text-[10px] text-on-surface-faint">
          {formatDateTime(attempt.createdAt)}
        </span>
      </div>

      <div className="grid grid-cols-1 gap-x-4 gap-y-1.5 text-[11px] sm:grid-cols-2">
        <div>
          <span className="text-on-surface-faint">{t("Submitted by", "ያስገባው", "Kan Galche")}: </span>
          <span className="font-semibold text-on-surface">
            {t(
              ...labelOf(SUBMITTED_BY_LABELS, attempt.submittedBy ?? "CUSTOMER"),
            )}
          </span>
        </div>
        <div>
          <span className="text-on-surface-faint">{t("Phone", "ስልክ", "Bilbila")}: </span>
          <span className="font-semibold text-on-surface">
            {attempt.phone || "—"}
          </span>
        </div>
        <div>
          <span className="text-on-surface-faint">{t("Amount check", "የመጠን ማረጋገጫ", "Mirkaneessa Hangii")}: </span>
          <AmountComparison attempt={attempt} orderTotal={orderTotal} />
        </div>
        <div>
          <span className="text-on-surface-faint">{t("Currency", "ገንዘብ", "Maallaqa")}: </span>
          <span className="font-semibold text-on-surface">
            {attempt.currency || "—"}
          </span>
        </div>
        <div>
          <span className="text-on-surface-faint">{t("Settlement match", "የሰፈራ ዝምድና", "Walsimannaa Kaffaltii")}: </span>
          <SettlementMatchLine attempt={attempt} />
        </div>
        <div>
          <span className="text-on-surface-faint">{t("Sender", "ላኪ", "Ergataa")}: </span>
          <span className="font-semibold text-on-surface">
            {attempt.senderName || "—"}
          </span>
        </div>
        <div>
          <span className="text-on-surface-faint">{t("Receiver", "ተቀባይ", "Fudhataa")}: </span>
          <span className="font-semibold text-on-surface">
            {attempt.receiverName || "—"}
          </span>
        </div>
        <div>
          <span className="text-on-surface-faint">{t("Verify.ET request", "የVerify.ET ጥያቄ", "Gaaffii Verify.ET")}: </span>
          <span className="font-mono text-[10px] text-on-surface">
            {attempt.verifyRequestId || "—"}
          </span>
        </div>
      </div>

      {attempt.reason && (
        <p className="rounded-lg border border-warning/25 bg-warning-container/50 px-2.5 py-1.5 text-[11px] leading-relaxed text-warning">
          {attempt.reason}
        </p>
      )}

      {attempt.reviewDecision && (
        <p className="text-[11px] text-on-surface-muted">
          <span className="font-semibold text-on-surface">
            {t("Decision", "ውሳኔ", "Murtii")}:
          </span>{" "}
          {attempt.reviewDecision === "APPROVED"
            ? t("Approved", "ጸድቋል", "Mirkanaa'eera")
            : attempt.reviewDecision === "REJECTED"
              ? t("Rejected", "ተቀባይነት አላገኘም", "Kufeera")
              : t("Refunded", "ተመላሽ ሆኗል", "Deebi'eera")}
          {attempt.reviewedByName ? ` · ${attempt.reviewedByName}` : ""}
          {attempt.reviewedAt
            ? ` · ${formatDateTime(attempt.reviewedAt)}`
            : ""}
          {attempt.reviewNote ? ` — ${attempt.reviewNote}` : ""}
        </p>
      )}

      {attempt.screenshotUrl && (
        <div className="space-y-1.5">
          <p className="text-[10px] font-bold uppercase tracking-wider text-on-surface-faint flex items-center gap-1.5">
            <ImageIcon className="w-3.5 h-3.5" />
            {t("Receipt screenshot", "የደረሰኝ ስክሪንሾት", "Screen shot nagahee")}
          </p>
          <a
            href={attempt.screenshotUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="group inline-flex items-end gap-2"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={attempt.screenshotUrl}
              alt={t("Payment receipt screenshot", "የክፍያ ደረሰኝ ስክሪንሾት", "Screen shot nagahee kaffaltii")}
              className="max-h-36 rounded-lg border border-outline-variant/60 object-contain bg-surface-container"
            />
            <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-primary group-hover:underline">
              <ExternalLink className="w-3 h-3" />
              {t("Open", "ክፍት", "Banameera")}
            </span>
          </a>
        </div>
      )}

      {payload && (
        <details className="rounded-lg border border-outline-variant/40 bg-surface-container/30">
          <summary className="cursor-pointer px-3 py-2 text-[11px] font-bold text-on-surface-muted hover:text-on-surface">
            {t("Verify.ET payload", "የVerify.ET ክፍያ ይዘት", "Qabiyyee Verify.ET")}
          </summary>
          <pre className="max-h-52 overflow-auto border-t border-outline-variant/40 p-3 text-[10px] leading-relaxed text-on-surface-muted whitespace-pre-wrap break-all">
            {payload}
          </pre>
        </details>
      )}
      {submitted && (
        <details className="rounded-lg border border-outline-variant/40 bg-surface-container/30">
          <summary className="cursor-pointer px-3 py-2 text-[11px] font-bold text-on-surface-muted hover:text-on-surface">
            {t("Submitted details", "የቀረቡ ዝርዝሮች", "Bal'ina dhiyaatan")}
          </summary>
          <pre className="max-h-40 overflow-auto border-t border-outline-variant/40 p-3 text-[10px] leading-relaxed text-on-surface-muted whitespace-pre-wrap break-all">
            {submitted}
          </pre>
        </details>
      )}
    </div>
  );
}
