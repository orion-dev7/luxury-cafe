"use client";

import { useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Phone,
  ReceiptText,
  RefreshCw,
  ShieldCheck,
  XCircle,
} from "lucide-react";

import { useLanguage } from "@/contexts/LanguageContext";
import type { PaymentStatus, PublicOrder } from "@/types";
import { formatCurrency, formatDateTime } from "@/lib/format";
import {
  PAYMENT_METHOD_LABELS,
  labelOf,
} from "@/lib/labels";
import {
  bankOptionsForAccounts,
  defaultVerificationBank,
} from "@/lib/payment";
import { isPublicPaymentRejected } from "@/lib/paymentState";
import Button from "@/components/shared/Button";
import PaymentInstructions from "@/components/customer/PaymentInstructions";
import VerificationForm from "@/components/customer/VerificationForm";
import { localizePaymentReason, type Triple } from "./copy";

interface PaymentSectionProps {
  order: PublicOrder;
  token: string;
  showVerification: boolean;
  onShowVerification: () => void;
  onHideVerification: () => void;
  onSubmitted: (updated: PublicOrder) => void;
}

const PAYMENT_STAGE_LABELS: readonly Triple[] = [
  ["Submitted", "ተቀብሏል", "Dhiyaateera"],
  ["Verifying", "በማረጋገጥ ላይ", "Mirkanaa'aa jira"],
  ["Confirmed", "ተረጋግጧል", "Mirkanaa'eera"],
];

function PaymentProgress({ paymentStatus }: { paymentStatus: PaymentStatus }) {
  const { t } = useLanguage();
  const tr = (value: Triple) => t(value[0], value[1], value[2]);
  const activeIndex =
    paymentStatus === "SUBMITTED"
      ? 0
      : paymentStatus === "VERIFYING"
        ? 1
        : 2;
  const paid = paymentStatus === "PAID";

  return (
    <ol
      aria-label={t(
        "Payment verification progress",
        "የክፍያ ማረጋገጫ ሂደት",
        "Adeemsa mirkaneessa kaffaltii",
      )}
      className="mt-5 flex items-start"
    >
      {PAYMENT_STAGE_LABELS.map((label, index) => {
        const isDone = paid || index < activeIndex;
        const isCurrent = !paid && index === activeIndex;
        return (
          <li
            key={label[0]}
            aria-current={isCurrent ? "step" : undefined}
            className={`flex items-center ${index === 2 ? "" : "flex-1"}`}
          >
            <div className="flex flex-col items-center gap-1.5">
              <span
                className={`flex h-7 w-7 items-center justify-center rounded-full text-[11px] font-bold ${
                  isDone
                    ? "bg-accent text-on-accent"
                    : isCurrent
                      ? "bg-primary text-on-primary ring-4 ring-primary/15"
                      : "bg-surface-container-high text-on-surface-faint"
                }`}
              >
                {isDone ? (
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  index + 1
                )}
              </span>
              <span
                className={`whitespace-nowrap text-[10px] font-semibold ${
                  isCurrent ? "text-on-surface" : "text-on-surface-muted"
                }`}
              >
                {tr(label)}
              </span>
            </div>
            {index < 2 && (
              <span
                aria-hidden="true"
                className={`mx-2 mb-5 h-px flex-1 ${
                  paid || index < activeIndex
                    ? "bg-accent/60"
                    : "bg-outline-variant"
                }`}
              />
            )}
          </li>
        );
      })}
    </ol>
  );
}

function AttemptLine({ order }: { order: PublicOrder }) {
  const { t } = useLanguage();
  const attempt = order.latestPaymentAttempt;
  if (!attempt) return null;
  const bank = labelOf(PAYMENT_METHOD_LABELS, attempt.bank.toUpperCase());

  return (
    <p className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-on-surface-muted">
      <span>{t("Submitted reference", "የተላከ ማጣቀሻ", "Wabii ergame")}:</span>
      <span className="font-mono font-bold text-on-surface">
        {attempt.reference}
      </span>
      <span aria-hidden="true">·</span>
      <span>{t(bank[0], bank[1], bank[2])}</span>
    </p>
  );
}

export default function PaymentSection({
  order,
  token,
  showVerification,
  onShowVerification,
  onHideVerification,
  onSubmitted,
}: PaymentSectionProps) {
  const { t } = useLanguage();
  const tr = (value: Triple) => t(value[0], value[1], value[2]);

  const accounts = order.branch?.paymentAccounts ?? [];
  const bankOptions = bankOptionsForAccounts(accounts);
  const defaultBank = defaultVerificationBank(accounts, "telebirr");
  const [selectedBank, setSelectedBank] = useState(defaultBank);
  const activeBank = bankOptions.some((option) => option.value === selectedBank)
    ? selectedBank
    : defaultBank;
  const latestAttempt = order.latestPaymentAttempt ?? null;
  const canSubmitReference =
    order.paymentStatus === "UNPAID" || order.paymentStatus === "FAILED";
  const isExpired = order.status === "EXPIRED";
  const isAwaitingPayment = order.status === "AWAITING_PAYMENT";
  const isCancelled = order.status === "CANCELLED";
  const showExpiredForm =
    showVerification && canSubmitReference && !isCancelled;

  const renderForm = (embedded = false) => (
    <VerificationForm
      token={order.publicToken || token}
      orderNumber={order.orderNumber}
      defaultBank={defaultBank}
      bankValue={embedded ? activeBank : undefined}
      onBankChange={embedded ? setSelectedBank : undefined}
      defaultPhone={order.customerPhone}
      accounts={accounts}
      embedded={embedded}
      onSubmitted={onSubmitted}
      onCancel={embedded ? undefined : onHideVerification}
    />
  );

  /* ─── NEEDS_PROOF: the branch asked for a corrected reference ─────────── */

  if (order.paymentStatus === "NEEDS_PROOF" && !isCancelled) {
    const proofNote =
      order.proofRequestNote ?? latestAttempt?.reason ?? undefined;
    return (
      <div className="space-y-4">
        <section
          role="alert"
          className="rounded-2xl border border-warning/35 bg-warning-container p-5 shadow-xs sm:p-6"
        >
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-surface-container-lowest text-warning">
              <AlertTriangle className="h-5 w-5" aria-hidden="true" />
            </span>
            <div className="min-w-0 space-y-1.5">
              <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-warning">
                {t("Action needed", "እርምጃ ያስፈልጋል", "Tarkaanfii barbaachisa")}
              </p>
              <h2 className="font-display text-xl font-semibold text-on-surface">
                {t(
                  "The branch asked for new proof",
                  "ቅርንጫፉ አዲስ ማስረጃ ጠይቋል",
                  "Dameen ragaa haaraa gaafateera",
                )}
              </h2>
              {proofNote && (
                <p className="rounded-xl border border-warning/20 bg-surface-container-lowest/80 px-3.5 py-2.5 text-xs font-medium leading-relaxed text-on-surface">
                  {proofNote}
                </p>
              )}
              <p className="text-xs leading-relaxed text-on-surface-muted">
                {t(
                  "Check the receipt from the transfer you already made and submit the correct transaction reference below. Do not send a second payment unless the branch asks you to.",
                  "አስቀድመው ካስተላለፉት ዝውውር ደረሰኝ ያረጋግጡና ትክክለኛውን የግብይት ማጣቀሻ ከዚህ በታች ያስገቡ። ቅርንጫፉ ካልጠየቀዎት በስተቀር ሁለተኛ ክፍያ አይላኩ።",
                  "Nagahee dabarsa duraan godhataniin mirkaneessiitii wabii daldalaa sirrii jalaa galchi. Dameen yoo si hin gaafanne kaffaltii lammaffaa hin ergin.",
                )}
              </p>
            </div>
          </div>
          <AttemptLine order={order} />
        </section>

        <VerificationForm
          token={order.publicToken || token}
          orderNumber={order.orderNumber}
          defaultBank={defaultBank}
          defaultPhone={order.customerPhone}
          accounts={accounts}
          hideProofAlert
          resubmitting
          onSubmitted={onSubmitted}
        />
      </div>
    );
  }

  /* ─── REFUNDED ─────────────────────────────────────────────────────────── */

  if (order.paymentStatus === "REFUNDED") {
    return (
      <section className="rounded-2xl border border-outline-variant/70 bg-surface-container-lowest p-5 shadow-xs sm:p-6">
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-surface-container-high text-on-surface-muted">
            <RefreshCw className="h-5 w-5" aria-hidden="true" />
          </span>
          <div className="min-w-0 space-y-1">
            <h2 className="font-display text-xl font-semibold text-on-surface">
              {t(
                "Payment refunded",
                "ክፍያ ተመላሽ ሆኗል",
                "Kaffaltiin deebi'eera",
              )}
            </h2>
            <p className="text-xs leading-relaxed text-on-surface-muted">
              {t(
                "The branch marked your payment as refunded. Contact the branch if you have questions about the refund.",
                "ቅርንጫፉ ክፍያዎን እንደተመላሽ ምልክት አድርጓል። ስለተመላሹ ጥያቄ ካለዎት ቅርንጫፉን ያገናኙ።",
                "Dameen kaffaltii kee deebi'eera jedhamee mallattoo godheera. Waa'ee deebii gaaffii yoo qabaatte damee qunnami.",
              )}
            </p>
            <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-on-surface-muted">
              <span>
                {t("Amount", "መጠን", "Hangii")}:{" "}
                <span className="font-bold tabular-nums text-on-surface">
                  {formatCurrency(order.total)}
                </span>
              </span>
              {order.refundedAt && (
                <span>
                  {t("Refunded", "የተመለሰበት", "Kan deebi'e")}:{" "}
                  <span className="font-semibold tabular-nums text-on-surface">
                    {formatDateTime(order.refundedAt)}
                  </span>
                </span>
              )}
            </div>
          </div>
        </div>
      </section>
    );
  }

  /* ─── PAID ─────────────────────────────────────────────────────────────── */

  if (order.paymentStatus === "PAID") {
    const methodLabel = order.paymentMethod
      ? labelOf(PAYMENT_METHOD_LABELS, order.paymentMethod.toUpperCase())
      : null;
    const reference =
      order.paymentReference ?? latestAttempt?.reference ?? null;
    return (
      <section className="rounded-2xl border border-success/30 bg-success-container/70 p-5 shadow-xs sm:p-6">
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-surface-container-lowest text-success">
            <ShieldCheck className="h-5 w-5" aria-hidden="true" />
          </span>
          <div className="min-w-0 space-y-1">
            <h2 className="font-display text-xl font-semibold text-on-surface">
              {t(
                "Payment confirmed",
                "ክፍያ ተረጋግጧል",
                "Kaffaltiin mirkaneeffameera",
              )}
            </h2>
            <p className="text-xs leading-relaxed text-on-surface-muted">
              {t(
                "We verified your payment and notified the kitchen.",
                "ክፍያዎን አረጋግጠን ኩሽናውን አሳውቀናል።",
                "Kaffaltii kee mirkaneessinee kushinaa beeksisneerra.",
              )}
            </p>
          </div>
        </div>

        <dl className="mt-4 grid grid-cols-2 gap-2.5 text-xs sm:grid-cols-4">
          <div className="rounded-xl border border-success/20 bg-surface-container-lowest/80 px-3 py-2.5">
            <dt className="text-[10px] font-bold uppercase tracking-wider text-on-surface-muted">
              {t("Amount paid", "የተከፈለ መጠን", "Hangii kaffalame")}
            </dt>
            <dd className="mt-0.5 font-bold tabular-nums text-on-surface">
              {formatCurrency(order.total)}
            </dd>
          </div>
          {methodLabel && (
            <div className="rounded-xl border border-success/20 bg-surface-container-lowest/80 px-3 py-2.5">
              <dt className="text-[10px] font-bold uppercase tracking-wider text-on-surface-muted">
                {t("Method", "የክፍያ ዘዴ", "Mala kaffaltii")}
              </dt>
              <dd className="mt-0.5 font-bold text-on-surface">
                {t(methodLabel[0], methodLabel[1], methodLabel[2])}
              </dd>
            </div>
          )}
          {reference && (
            <div className="rounded-xl border border-success/20 bg-surface-container-lowest/80 px-3 py-2.5">
              <dt className="text-[10px] font-bold uppercase tracking-wider text-on-surface-muted">
                {t("Reference", "ማጣቀሻ", "Wabii")}
              </dt>
              <dd className="mt-0.5 truncate font-mono font-bold text-on-surface">
                {reference}
              </dd>
            </div>
          )}
          {order.paidAt && (
            <div className="rounded-xl border border-success/20 bg-surface-container-lowest/80 px-3 py-2.5">
              <dt className="text-[10px] font-bold uppercase tracking-wider text-on-surface-muted">
                {t("Paid at", "የተከፈለበት", "Kaffalame")}
              </dt>
              <dd className="mt-0.5 font-semibold tabular-nums text-on-surface">
                {formatDateTime(order.paidAt)}
              </dd>
            </div>
          )}
        </dl>
      </section>
    );
  }

  /* ─── SUBMITTED / VERIFYING ────────────────────────────────────────────── */

  if (
    (order.paymentStatus === "SUBMITTED" ||
      order.paymentStatus === "VERIFYING") &&
    !isCancelled &&
    !isExpired
  ) {
    return (
      <section className="rounded-2xl border border-info/30 bg-info-container/60 p-5 shadow-xs sm:p-6">
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-surface-container-lowest text-info">
            <RefreshCw className="h-5 w-5 animate-spin" aria-hidden="true" />
          </span>
          <div className="min-w-0 space-y-1">
            <h2 className="font-display text-xl font-semibold text-on-surface">
              {t(
                "Checking your payment",
                "ክፍያዎን በማረጋገጥ ላይ",
                "Kaffaltii kee mirkaneessaa jira",
              )}
            </h2>
            <p className="text-xs leading-relaxed text-on-surface-muted">
              {t(
                "Verify.ET usually checks the reference within a minute. If automatic verification is unavailable, the branch will review it manually — you will see the result here automatically.",
                "Verify.ET አብዛኛውን ጊዜ ማጣቀሻውን በአንድ ደቂቃ ውስጥ ያረጋግጣል። በራስ-ሰር ማረጋገጥ ካልተቻለ ቅርንጫፉ በእጅ ይመረምራል — ውጤቱን እዚህ በራሱ ያያሉ።",
                "Verify.ET yeroo baay'ee wabii daqiiqaa tokko keessatti mirkaneessa. Mirkaneessi ofumaa yoo hin argamne dameen harkaan ni gamaggama — bu'aa asitti ofumaan ni argita.",
              )}
            </p>
          </div>
        </div>
        <PaymentProgress paymentStatus={order.paymentStatus} />
        <AttemptLine order={order} />
        <p className="mt-3 text-[11px] leading-relaxed text-on-surface-faint">
          {t(
            "No need to resubmit — this page updates by itself.",
            "እንደገና ማስገባት አያስፈልግም — ይህ ገጽ በራሱ ይታደሳል።",
            "Irra deebi'ii galchuu hin barbaachisu — fuulli kun ofumaan haaroma.",
          )}
        </p>
      </section>
    );
  }

  /* ─── NEEDS_REVIEW ─────────────────────────────────────────────────────── */

  if (order.paymentStatus === "NEEDS_REVIEW" && !isCancelled && !isExpired) {
    const reason = localizePaymentReason(latestAttempt?.reason, tr);
    return (
      <section className="rounded-2xl border border-warning/35 bg-warning-container/70 p-5 shadow-xs sm:p-6">
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-surface-container-lowest text-warning">
            <Clock className="h-5 w-5" aria-hidden="true" />
          </span>
          <div className="min-w-0 space-y-1.5">
            <h2 className="font-display text-xl font-semibold text-on-surface">
              {t(
                "Payment under review",
                "ክፍያ በመመርመር ላይ",
                "Kaffaltiin gamaggama keessa jira",
              )}
            </h2>
            <p className="text-xs leading-relaxed text-on-surface-muted">
              {t(
                "The branch is checking your transfer manually. Nothing else is needed from you right now — your order moves to the kitchen as soon as it is approved.",
                "ቅርንጫፉ ዝውውሩን በእጅ በመመርመር ላይ ነው። አሁን ከእርስዎ ምንም ተጨማሪ እርምጃ አያስፈልግም — ከተፈቀደ በኋላ ወዲያውኑ ትዕዛዝዎ ወደ ኩሽና ይሄዳል።",
                "Dameen dabarsa kee harkaan gamaggamaa jira. Yeroo ammaa si irraa wanti biraa hin barbaachisu — erga mirkanaa'e battaluma ajajni kee kushinaatti deema.",
              )}
            </p>
            {reason && (
              <p className="rounded-xl border border-warning/20 bg-surface-container-lowest/80 px-3.5 py-2.5 text-xs font-medium leading-relaxed text-on-surface">
                {reason}
              </p>
            )}
            <p className="text-[11px] leading-relaxed text-on-surface-faint">
              {t(
                "This page updates automatically. If it takes longer than 15 minutes, call the branch.",
                "ይህ ገጽ በራሱ ይታደሳል። ከ15 ደቂቃ በላይ ከፈጀ ቅርንጫፉን ይደውሉ።",
                "Fuulli kun ofumaan haaroma. Yoo daqiiqaa 15 caalaa ture damee bilbili.",
              )}
            </p>
          </div>
        </div>
        <AttemptLine order={order} />
        {order.branch?.phone && (
          <a
            href={`tel:${order.branch.phone}`}
            className="mt-4 inline-flex h-11 items-center gap-2 rounded-xl border border-outline-variant bg-surface-container-lowest px-3.5 text-xs font-semibold text-on-surface transition-colors hover:border-primary/50 hover:text-primary"
          >
            <Phone className="h-3.5 w-3.5" aria-hidden="true" />
            {t("Call branch", "ቅርንጫፉን ይደውሉ", "Damee bilbili")} ·{" "}
            <span className="tabular-nums">{order.branch.phone}</span>
          </a>
        )}
      </section>
    );
  }

  /* ─── EXPIRED: late reference submission ───────────────────────────────── */

  if (isExpired && canSubmitReference) {
    const paymentRejected = isPublicPaymentRejected(order);
    const failureReason = paymentRejected
      ? order.rejectionReason ??
        t(
          "The branch reviewed your payment and could not confirm it. Check your transaction reference and submit a new one, or contact the branch.",
          "ቅርንጫፉ ክፍያዎን መርምሮ ማረጋገጥ አልቻለም። የግብይት ማጣቀሻዎን ያረጋግጡና አዲስ ያስገቡ፣ ወይም ቅርንጫፉን ያገናኙ።",
          "Dameen kaffaltii kee gamaggamee mirkaneessuu hin dandeenye. Wabii daldalaa kee ilaaliitii haaraa galchi, ykn damee qunnami.",
        )
      : localizePaymentReason(latestAttempt?.reason, tr);
    return (
      <div className="space-y-4">
        {order.paymentStatus === "FAILED" && (
          <section
            role="alert"
            className="rounded-2xl border border-danger/30 bg-danger-container/70 p-5 shadow-xs sm:p-6"
          >
            <div className="flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-surface-container-lowest text-danger">
                <XCircle className="h-5 w-5" aria-hidden="true" />
              </span>
              <div className="min-w-0 space-y-1.5">
                <h2 className="font-display text-xl font-semibold text-on-surface">
                  {paymentRejected
                    ? t(
                        "Payment not accepted",
                        "ክፍያው ተቀባይነት አልተሰጠውም",
                        "Kaffaltiin hin fudhatamne",
                      )
                    : t(
                        "Payment could not be verified",
                        "ክፍያው ሊረጋገጥ አልቻለም",
                        "Kaffaltiin hin mirkaneeffamne",
                      )}
                </h2>
                <p className="text-xs leading-relaxed text-on-surface-muted">
                  {failureReason ??
                    t(
                      "Check the transaction reference on your receipt and submit it again.",
                      "በደረሰኝዎ ላይ ያለውን የግብይት ማጣቀሻ ያረጋግጡና እንደገና ይሞክሩ።",
                      "Wabii daldalaa nagahee kee irra jiru ilaaliitii irra deebi'ii yaali.",
                    )}
                </p>
                <p className="text-[11px] leading-relaxed text-on-surface-faint">
                  {t(
                    "What to do next: if you already sent a payment before this order expired, submit the receipt reference below and the branch will review it manually. Do not send a new payment for an expired order.",
                    "ቀጣዩ እርምጃ፦ ይህ ትዕዛዝ ከማለፉ በፊት ክፍያ ልከው ከሆነ ከዚህ በታች የደረሰኝ ማጣቀሻውን ያስገቡ፤ ቅርንጫፉ በእጅ ይመረምረዋል። ጊዜው ላለፈው ትዕዛዝ አዲስ ክፍያ አይላኩ።",
                    "Tarkaanfii itti aanu: ajajni kun osoo hin xumuramin kaffaltii ergite yoo ta'e, wabii nagahee jalaa galchi; dameen harkaan ni gamaggama. Ajaja yeroon darbeef kaffaltii haaraa hin ergin.",
                  )}
                </p>
              </div>
            </div>
            <AttemptLine order={order} />
          </section>
        )}
        <section className="rounded-2xl border border-warning/35 bg-warning-container/60 p-5 shadow-xs sm:p-6">
          <div className="flex items-start gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-surface-container-lowest text-warning">
              <Clock className="h-5 w-5" aria-hidden="true" />
            </span>
            <div className="min-w-0 space-y-1.5">
              <h2 className="font-display text-xl font-semibold text-on-surface">
                {t(
                  "Already paid before this order expired?",
                  "ይህ ትዕዛዝ ከማለፉ በፊት ክፍያ ልከዋል?",
                  "Ajajni kun osoo hin xumuramin kaffaltii ergitaniittuu?",
                )}
              </h2>
              <p className="text-xs leading-relaxed text-on-surface-muted">
                {t(
                  "Submit the transaction reference and the branch will review it manually. Do not send a new payment for an expired order.",
                  "የግብይት ማጣቀሻውን ያስገቡ፤ ቅርንጫፉ በእጅ ይመረምረዋል። ጊዜው ላለፈው ትዕዛዝ አዲስ ክፍያ አይላኩ።",
                  "Wabii daldalaa galchiitii dameen harkaan ni gamaggama. Ajaja yeroon darbeef kaffaltii haaraa hin ergin.",
                )}
              </p>
            </div>
          </div>
          <AttemptLine order={order} />
          {!showExpiredForm && (
            <Button
              variant="outline"
              size="md"
              className="mt-4"
              onClick={onShowVerification}
              icon={<ReceiptText className="h-4 w-4" />}
            >
              {t(
                "Submit transaction reference",
                "የግብይት ማጣቀሻ አስገባ",
                "Wabii Daldalaa Galchi",
              )}
            </Button>
          )}
        </section>
        {showExpiredForm && renderForm(false)}
      </div>
    );
  }

  /* ─── EXPIRED: submitted / verifying late payment ──────────────────────── */

  if (
    isExpired &&
    (order.paymentStatus === "SUBMITTED" ||
      order.paymentStatus === "VERIFYING") &&
    !isCancelled
  ) {
    return (
      <section className="rounded-2xl border border-info/30 bg-info-container/60 p-5 shadow-xs sm:p-6">
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-surface-container-lowest text-info">
            <RefreshCw className="h-5 w-5 animate-spin" aria-hidden="true" />
          </span>
          <div className="min-w-0 space-y-1">
            <h2 className="font-display text-xl font-semibold text-on-surface">
              {t(
                "Late payment submitted",
                "የዘገየ ክፍያ ቀርቧል",
                "Kaffaltiin barfame dhiyaateera",
              )}
            </h2>
            <p className="text-xs leading-relaxed text-on-surface-muted">
              {t(
                "Your reference was submitted after this order expired. The branch will review it manually — this page updates automatically. Do not send another payment.",
                "ማጣቀሻዎ ይህ ትዕዛዝ ጊዜው ካለፈ በኋላ ቀርቧል። ቅርንጫፉ በእጅ ይመረምረዋል — ይህ ገጽ በራሱ ይታደሳል። ሌላ ክፍያ አይላኩ።",
                "Wabiin kee ajajni kun yeroon darre booda dhiyaateera. Dameen harkaan ni gamaggama — fuulli kun ofumaan haaroma. Kaffaltii biraa hin ergin.",
              )}
            </p>
          </div>
        </div>
        <PaymentProgress paymentStatus={order.paymentStatus} />
        <AttemptLine order={order} />
      </section>
    );
  }

  /* ─── EXPIRED: late payment under manual review ────────────────────────── */

  if (
    isExpired &&
    order.paymentStatus === "NEEDS_REVIEW" &&
    !isCancelled
  ) {
    const reason = localizePaymentReason(latestAttempt?.reason, tr);
    return (
      <section className="rounded-2xl border border-warning/35 bg-warning-container/70 p-5 shadow-xs sm:p-6">
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-surface-container-lowest text-warning">
            <Clock className="h-5 w-5" aria-hidden="true" />
          </span>
          <div className="min-w-0 space-y-1.5">
            <h2 className="font-display text-xl font-semibold text-on-surface">
              {t(
                "Late payment under review",
                "የዘገየ ክፍያ በመመርመር ላይ",
                "Kaffaltiin barfame gamaggama keessa jira",
              )}
            </h2>
            <p className="text-xs leading-relaxed text-on-surface-muted">
              {t(
                "The branch is reviewing the payment you sent after this order expired. Do not send another payment — this page updates automatically.",
                "ቅርንጫፉ ይህ ትዕዛዝ ጊዜው ካለፈ በኋላ የላኩትን ክፍያ በመመርመር ላይ ነው። ሌላ ክፍያ አይላኩ — ይህ ገጽ በራሱ ይታደሳል።",
                "Dameen kaffaltii ajajni kun yeroon darre booda ergite gamaggamaa jira. Kaffaltii biraa hin ergin — fuulli kun ofumaan ni haaroma.",
              )}
            </p>
            {reason && (
              <p className="rounded-xl border border-warning/20 bg-surface-container-lowest/80 px-3.5 py-2.5 text-xs font-medium leading-relaxed text-on-surface">
                {reason}
              </p>
            )}
          </div>
        </div>
        <AttemptLine order={order} />
        {order.branch?.phone && (
          <a
            href={`tel:${order.branch.phone}`}
            className="mt-4 inline-flex h-11 items-center gap-2 rounded-xl border border-outline-variant bg-surface-container-lowest px-3.5 text-xs font-semibold text-on-surface transition-colors hover:border-primary/50 hover:text-primary"
          >
            <Phone className="h-3.5 w-3.5" aria-hidden="true" />
            {t("Call branch", "ቅርንጫፉን ይደውሉ", "Damee bilbili")} ·{" "}
            <span className="tabular-nums">{order.branch.phone}</span>
          </a>
        )}
      </section>
    );
  }

  /* ─── UNPAID / FAILED while the order can still be paid ────────────────── */

  if (
    canSubmitReference &&
    !isCancelled &&
    (isAwaitingPayment || order.paymentStatus === "FAILED")
  ) {
    const paymentRejected = isPublicPaymentRejected(order);
    const failureReason = paymentRejected
      ? order.rejectionReason ??
        t(
          "The branch reviewed your payment and could not confirm it. Check your transaction reference and submit a new one, or contact the branch.",
          "ቅርንጫፉ ክፍያዎን መርምሮ ማረጋገጥ አልቻለም። የግብይት ማጣቀሻዎን ያረጋግጡና አዲስ ያስገቡ፣ ወይም ቅርንጫፉን ያገናኙ።",
          "Dameen kaffaltii kee gamaggamee mirkaneessuu hin dandeenye. Wabii daldalaa kee ilaaliitii haaraa galchi, ykn damee qunnami.",
        )
      : localizePaymentReason(latestAttempt?.reason, tr);
    return (
      <div className="space-y-4">
        {order.paymentStatus === "FAILED" && (
          <section
            role="alert"
            className="rounded-2xl border border-danger/30 bg-danger-container/70 p-5 shadow-xs sm:p-6"
          >
            <div className="flex items-start gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-surface-container-lowest text-danger">
                <XCircle className="h-5 w-5" aria-hidden="true" />
              </span>
              <div className="min-w-0 space-y-1.5">
                <h2 className="font-display text-xl font-semibold text-on-surface">
                  {paymentRejected
                    ? t(
                        "Payment not accepted",
                        "ክፍያው ተቀባይነት አልተሰጠውም",
                        "Kaffaltiin hin fudhatamne",
                      )
                    : t(
                        "Payment could not be verified",
                        "ክፍያው ሊረጋገጥ አልቻለም",
                        "Kaffaltiin hin mirkaneeffamne",
                      )}
                </h2>
                <p className="text-xs leading-relaxed text-on-surface-muted">
                  {failureReason ??
                    t(
                      "Check the transaction reference on your receipt and try again.",
                      "በደረሰኝዎ ላይ ያለውን የግብይት ማጣቀሻ ያረጋግጡና እንደገና ይሞክሩ።",
                      "Wabii daldalaa nagahee kee irra jiru ilaaliitii irra deebi'ii yaali.",
                    )}
                </p>
                <p className="text-[11px] leading-relaxed text-on-surface-faint">
                  {paymentRejected
                    ? t(
                        "What to do next: submit a new transaction reference from your receipt below, or contact the branch if you believe this is a mistake. Do not send another payment unless the branch asks you to.",
                        "ቀጣዩ እርምጃ፦ ከዚህ በታች ከደረሰኝዎ አዲስ የግብይት ማጣቀሻ ያስገቡ፣ ወይም ስህተት ነው ብለው ካመኑ ቅርንጫፉን ያገናኙ። ቅርንጫፉ ካልጠየቀዎት በስተቀር ሌላ ክፍያ አይላኩ።",
                        "Tarkaanfii itti aanu: wabii daldalaa haaraa nagahee kee irraa jalaa galchi, ykn dogoggora jettee yoo amante damee qunnami. Dameen yoo si hin gaafanne kaffaltii biraa hin ergin.",
                      )
                    : t(
                        "What to do next: check the reference carefully and submit it again, or transfer the exact total and submit the new reference.",
                        "ቀጣዩ እርምጃ፦ ማጣቀሻውን በጥንቃቄ ያረጋግጡና እንደገና ያስገቡ፣ ወይም ትክክለኛውን መጠን አስተላልፈው አዲሱን ማጣቀሻ ያስገቡ።",
                        "Tarkaanfii itti aanu: wabii kee sirriitti ilaaliitii irra deebi'ii galchi, ykn hangii sirrii dabarsiitii wabii haaraa galchi.",
                      )}
                </p>
              </div>
            </div>
            <AttemptLine order={order} />
          </section>
        )}
        <PaymentInstructions
          orderNumber={order.orderNumber}
          amount={order.total}
          branchName={
            order.branch?.name
              ? t(
                  order.branch.name,
                  order.branch.nameAm ?? order.branch.name,
                  order.branch.nameOm ?? order.branch.name,
                )
              : undefined
          }
          accounts={accounts}
          selectedBank={activeBank}
          onSelectAccount={(_account, bankValue) => {
            if (bankValue) setSelectedBank(bankValue);
          }}
        >
          {renderForm(true)}
        </PaymentInstructions>
      </div>
    );
  }

  return null;
}
