"use client";

import { useState } from "react";

import { useLanguage } from "@/contexts/LanguageContext";
import type { AdminOrder } from "@/types";
import { formatCurrency } from "@/lib/format";
import {
  isValidCashPayment,
  isValidRefundDetails,
  isValidReopenNote,
} from "@/lib/paymentActions";
import Button from "@/components/shared/Button";

export interface CashPaymentSubmission {
  amount: number;
  note: string;
  reference?: string;
}

export interface RefundPaymentSubmission {
  note: string;
  method: string;
  reference: string;
}

export interface ReopenOrderSubmission {
  note: string;
}

interface CashPaymentFormProps {
  order: AdminOrder;
  busy: boolean;
  pending: boolean;
  onCancel: () => void;
  onSubmit: (input: CashPaymentSubmission) => void;
  idPrefix?: string;
}

export function CashPaymentForm({
  order,
  busy,
  pending,
  onCancel,
  onSubmit,
  idPrefix = "drawer",
}: CashPaymentFormProps) {
  const { t } = useLanguage();
  const [amount, setAmount] = useState(String(order.total));
  const [note, setNote] = useState("");
  const [reference, setReference] = useState("");

  const parsedAmount = Number(amount);
  const amountValid =
    Boolean(amount.trim()) &&
    Number.isFinite(parsedAmount) &&
    parsedAmount > 0 &&
    parsedAmount + 0.005 >= order.total;
  const valid = isValidCashPayment(order.total, amount, note);

  return (
    <div className="space-y-3 rounded-xl border border-success/25 bg-success-container/30 p-3.5">
      <p className="text-xs font-bold text-on-surface">
        {t(
          "Record a cash payment",
          "የጥሬ ገንዘብ ክፍያ መዝግብ",
          "Kaffaltii maallaqa harkaa galmeessi",
        )}
      </p>
      <p className="text-[11px] leading-relaxed text-on-surface-muted">
        {t(
          "Cash is not a customer-facing option. Record it here as an audited exception with a reason — the order will be marked paid and sent to the kitchen.",
          "ጥሬ ገንዘብ ለደንበኛ የሚቀርብ አማራጭ አይደለም። እንደ ተመዝጋቢ ልዩ ሁኔታ ከምክንያት ጋር እዚህ ይመዝግቡ — ትዕዛዙ የተከፈለ ሆኖ ወደ ኩሽና ይላካል።",
          "Maallaqni harkaa filannoo maamilaa miti. Akka ol'aantummaa galmeeffameetti sababa waliin asitti galmeessi — ajajni kaffalamee gara kushinaa ergama.",
        )}
      </p>
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        <div>
          <label
            htmlFor={`${idPrefix}-cash-amount`}
            className="mb-1 block text-[11px] font-semibold text-on-surface-muted"
          >
            {t(
              "Amount received (ETB)",
              "የተቀበለው መጠን (ብር)",
              "Hangii fudhatame (ETB)",
            )}
          </label>
          <input
            id={`${idPrefix}-cash-amount`}
            type="number"
            min={order.total}
            step="0.01"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            className={`w-full rounded-lg border bg-surface-container-lowest px-3 py-2 text-xs text-on-surface focus:outline-none ${
              amountValid
                ? "border-outline-variant/60 focus:border-primary"
                : "border-danger/60 focus:border-danger"
            }`}
          />
          <p className="mt-1 text-[10px] text-on-surface-faint">
            {t("Order total", "የትዕዛዝ ድምር", "Waliigala ajajaa")}:{" "}
            <span className="tabular-nums">{formatCurrency(order.total)}</span>
            {amount.trim() &&
              Number.isFinite(parsedAmount) &&
              parsedAmount + 0.005 < order.total && (
                <span className="ml-1 font-semibold text-danger">
                  —{" "}
                  {t(
                    "cannot be less than the total",
                    "ከድምሩ ማነስ አይችልም",
                    "waliigalaa gadi ta'uu hin danda'u",
                  )}
                </span>
              )}
          </p>
        </div>
        <div>
          <label
            htmlFor={`${idPrefix}-cash-reference`}
            className="mb-1 block text-[11px] font-semibold text-on-surface-muted"
          >
            {t("Reference (optional)", "ማጣቀሻ (አማራጭ)", "Wabii (filannoo)")}
          </label>
          <input
            id={`${idPrefix}-cash-reference`}
            type="text"
            value={reference}
            onChange={(e) => setReference(e.target.value)}
            placeholder={t(
              "e.g. Receipt no.",
              "ለምሳሌ የደረሰኝ ቁጥር",
              "fkn lakkoofsa nagahee",
            )}
            className="min-h-11 w-full rounded-lg border border-outline-variant/60 bg-surface-container-lowest px-3 py-2 text-xs text-on-surface focus:border-primary focus:outline-none"
          />
        </div>
      </div>
      <div>
        <label
          htmlFor={`${idPrefix}-cash-note`}
          className="mb-1 block text-[11px] font-semibold text-on-surface-muted"
        >
          {t(
            "Reason / note (required)",
            "ምክንያት / ማስታወሻ (ያስፈልጋል)",
            "Sababa / yaadannoo (barbaachisa)",
          )}
        </label>
        <textarea
          id={`${idPrefix}-cash-note`}
          rows={2}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder={t(
            "e.g. Paid at the counter",
            "ለምሳሌ በቆጣጠሪው ተከፍሏል",
            "fkn kawaa irratti kaffalameera",
          )}
          className={`min-h-11 w-full rounded-lg border bg-surface-container-lowest px-3 py-2 text-xs text-on-surface focus:outline-none ${
            note.trim()
              ? "border-outline-variant/60 focus:border-primary"
              : "border-danger/50 focus:border-danger"
          }`}
        />
      </div>
      <div className="flex justify-end gap-2">
        <Button
          variant="ghost"
          size="sm"
          className="min-h-11"
          disabled={busy}
          onClick={onCancel}
        >
          {t("Cancel", "ሰርዝ", "Haqi")}
        </Button>
        <Button
          variant="primary"
          size="sm"
          className="min-h-11"
          loading={pending}
          disabled={busy || !valid}
          onClick={() =>
            onSubmit({
              amount: parsedAmount,
              note: note.trim(),
              reference: reference.trim() || undefined,
            })
          }
        >
          {t(
            "Confirm cash payment",
            "የጥሬ ገንዘብ ክፍያን አረጋግጥ",
            "Kaffaltii maallaqa harkaa mirkaneessi",
          )}
        </Button>
      </div>
    </div>
  );
}

interface ReopenOrderFormProps {
  order: AdminOrder;
  busy: boolean;
  pending: boolean;
  onCancel: () => void;
  onSubmit: (input: ReopenOrderSubmission) => void;
  idPrefix?: string;
}

export function ReopenOrderForm({
  order,
  busy,
  pending,
  onCancel,
  onSubmit,
  idPrefix = "drawer",
}: ReopenOrderFormProps) {
  const { t } = useLanguage();
  const [note, setNote] = useState("");
  const valid = isValidReopenNote(note);

  return (
    <div className="space-y-3 rounded-xl border border-info/25 bg-info-container/30 p-3.5">
      <p className="text-xs font-bold text-on-surface">
        {t(
          "Reopen this expired order",
          "ይህን ጊዜው ያለፈበትን ትዕዛዝ እንደገና ክፈት",
          "Ajaja yeroon darbe kana irra deebi'ii bani",
        )}
      </p>
      <p className="text-[11px] leading-relaxed text-on-surface-muted">
        {t(
          `The order returns to Awaiting payment with a fresh payment window and keeps its current payment state (${order.paymentStatus}). You can then review and approve the late payment proof, or record a full late-payment refund.`,
          `ትዕዛዙ አዲስ የክፍያ ጊዜ ይዞ ወደ ክፍያ በመጠበቅ ላይ ይመለሳል እና አሁናዊውን የክፍያ ሁኔታ (${order.paymentStatus}) ይጠብቃል። ከዚያ የዘገየውን የክፍያ ማስረጃ መገምገምና ማጽደቅ፣ ወይም ሙሉ የዘገየ ክፍያ መመላሽ መመዝገብ ይችላሉ።`,
          `Ajajni kun yeroo kaffaltii haaraa waliin gara Kaffaltii Eegaa Jiraatti deebi'ee haala kaffaltii ammaa (${order.paymentStatus}) tursa. San booda ragaa kaffaltii barfame gamaggamuu fi mirkaneessuu, ykn deebisuu kaffaltii barfame guutuu galmeessuu dandeessa.`,
        )}
      </p>
      <div>
        <label
          htmlFor={`${idPrefix}-reopen-note`}
          className="mb-1 block text-[11px] font-semibold text-on-surface-muted"
        >
          {t(
            "Reason for reopening (required)",
            "እንደገና የመክፈት ምክንያት (ያስፈልጋል)",
            "Sababa irra deebi'ii banuu (barbaachisa)",
          )}
        </label>
        <textarea
          id={`${idPrefix}-reopen-note`}
          rows={2}
          maxLength={300}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder={t(
            "e.g. Customer sent payment before expiry — reviewing late proof",
            "ለምሳሌ ደንበኛው ከመወዳደቁ በፊት ክፍያ ልኳል — የዘገየ ማስረጃ በመመርመር ላይ",
            "fkn Maamilli osoo hin xumuramin kaffaltii ergateera — ragaa barfame gamaggamaa jira",
          )}
          className={`min-h-11 w-full rounded-lg border bg-surface-container-lowest px-3 py-2 text-xs text-on-surface focus:outline-none ${
            valid
              ? "border-outline-variant/60 focus:border-primary"
              : "border-danger/50 focus:border-danger"
          }`}
        />
      </div>
      <div className="flex justify-end gap-2">
        <Button
          variant="ghost"
          size="sm"
          className="min-h-11"
          disabled={busy}
          onClick={onCancel}
        >
          {t("Cancel", "ሰርዝ", "Haqi")}
        </Button>
        <Button
          variant="primary"
          size="sm"
          className="min-h-11"
          loading={pending}
          disabled={busy || !valid}
          onClick={() => onSubmit({ note: note.trim() })}
        >
          {t("Reopen order", "ትዕዛዙን እንደገና ክፈት", "Ajaja irra deebi'ii bani")}
        </Button>
      </div>
    </div>
  );
}

interface RefundPaymentFormProps {
  order: AdminOrder;
  busy: boolean;
  pending: boolean;
  onCancel: () => void;
  onSubmit: (input: RefundPaymentSubmission) => void;
  latePayment?: boolean;
  idPrefix?: string;
}

export function RefundPaymentForm({
  order,
  busy,
  pending,
  onCancel,
  onSubmit,
  latePayment = false,
  idPrefix = "drawer",
}: RefundPaymentFormProps) {
  const { t } = useLanguage();
  const [note, setNote] = useState("");
  const [method, setMethod] = useState(order.paymentMethod ?? "");
  const [reference, setReference] = useState("");
  const [confirmed, setConfirmed] = useState(false);

  const refundAmount = latePayment
    ? order.total
    : order.paidAmount ?? order.total;
  const valid = isValidRefundDetails({ note, method, reference, confirmed });

  return (
    <div className="space-y-3 rounded-xl border border-warning/30 bg-warning-container/30 p-3.5">
      <p className="text-xs font-bold text-on-surface">
        {latePayment
          ? t(
              "Record a full late-payment refund",
              "ሙሉ የዘገየ ክፍያ መመላሽ መዝግብ",
              "Deebisuu kaffaltii barfame guutuu galmeessi",
            )
          : t(
              "Record a full refund",
              "ሙሉ መመላሽ መዝግብ",
              "Deebisuu guutuu galmeessi",
            )}
      </p>
      <p className="text-[11px] leading-relaxed text-on-surface-muted">
        {latePayment
          ? t(
              "Money is returned manually outside the app. This expired/reopened order was not approved — recording a full refund cancels the order and marks it refunded.",
              "ገንዘቡ ከመተግበሪያው ውጭ በእጅ ይመለሳል። ይህ ጊዜው ያለፈ/እንደገና የተከፈተ ትዕዛዝ አልጸደቀም — ሙሉ መመላሽ መመዝገብ ትዕዛዙን ሰርዞ ተመላሽ ሆኗል ብሎ ይምልከታል።",
              "Maallaqni ala appii harkaan deebi'a. Ajajni yeroon darbe/irra deebi'amee baname kun hin mirkanaa'ne — deebisuu guutuu galmeessuun ajaja haqa, akka deebi'ettiis mallattoo godha.",
            )
          : t(
              "Money is returned manually outside the app. Launch refunds are full-amount only — the order will be cancelled and marked refunded.",
              "ገንዘቡ ከመተግበሪያው ውጭ በእጅ ይመለሳል። በስራ ላይ ያሉ መመላሾች ሙሉ መጠን ብቻ ናቸው — ትዕዛዙ ይሰረዛል እና ተመላሽ ሆኗል ተብሎ ይምልከታል።",
              "Maallaqni ala appii harkaan deebi'a. Deebiiwwan yeroo ammaa hangii guutuu qofa — ajajni ni haqama, akka deebi'ettiis mallattoo godhama.",
            )}
      </p>
      <div className="rounded-lg border border-outline-variant/40 bg-surface-container-lowest px-3 py-2.5 text-xs">
        <span className="text-on-surface-muted">
          {t("Full refund amount", "ሙሉ የመመላሽ መጠን", "Hangii deebisuu guutuu")}:{" "}
        </span>
        <span className="font-black tabular-nums text-on-surface">
          {formatCurrency(refundAmount)}
        </span>
      </div>
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
        <div>
          <label
            htmlFor={`${idPrefix}-refund-method`}
            className="mb-1 block text-[11px] font-semibold text-on-surface-muted"
          >
            {t("Refund method (required)", "የመመላሽ ዘዴ (ያስፈልጋል)", "Mala deebisuu (barbaachisa)")}
          </label>
          <input
            id={`${idPrefix}-refund-method`}
            type="text"
            value={method}
            onChange={(e) => setMethod(e.target.value)}
            placeholder={t(
              "e.g. Telebirr, CBE, cash",
              "ለምሳሌ ቴሌብር፣ CBE፣ ጥሬ ገንዘብ",
              "fkn Telebirr, CBE, maallaqa harkaa",
            )}
            className={`min-h-11 w-full rounded-lg border bg-surface-container-lowest px-3 py-2 text-xs text-on-surface focus:outline-none ${
              method.trim()
                ? "border-outline-variant/60 focus:border-primary"
                : "border-danger/50 focus:border-danger"
            }`}
          />
        </div>
        <div>
          <label
            htmlFor={`${idPrefix}-refund-reference`}
            className="mb-1 block text-[11px] font-semibold text-on-surface-muted"
          >
            {t("Refund reference (required)", "የመመላሽ ማጣቀሻ (ያስፈልጋል)", "Wabii deebisuu (barbaachisa)")}
          </label>
          <input
            id={`${idPrefix}-refund-reference`}
            type="text"
            value={reference}
            onChange={(e) => setReference(e.target.value)}
            placeholder={t(
              "e.g. refund transaction no.",
              "ለምሳሌ የመመላሽ ግብይት ቁጥር",
              "fkn lakkoofsa daldalaa deebisuu",
            )}
            className={`min-h-11 w-full rounded-lg border bg-surface-container-lowest px-3 py-2 text-xs text-on-surface focus:outline-none ${
              reference.trim()
                ? "border-outline-variant/60 focus:border-primary"
                : "border-danger/50 focus:border-danger"
            }`}
          />
        </div>
      </div>
      <div>
        <label
          htmlFor={`${idPrefix}-refund-note`}
          className="mb-1 block text-[11px] font-semibold text-on-surface-muted"
        >
          {t("Refund note (required)", "የመመላሽ ማስታወሻ (ያስፈልጋል)", "Yaadannoo deebisuu (barbaachisa)")}
        </label>
        <textarea
          id={`${idPrefix}-refund-note`}
          rows={2}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder={t(
            "e.g. Full amount returned to Telebirr",
            "ለምሳሌ ሙሉ መጠኑ ወደ ቴሌብር ተመላሽ ሆኗል",
            "fkn hangiin guutuun gara Telebirr deebi'eera",
          )}
          className={`min-h-11 w-full rounded-lg border bg-surface-container-lowest px-3 py-2 text-xs text-on-surface focus:outline-none ${
            note.trim()
              ? "border-outline-variant/60 focus:border-primary"
              : "border-danger/50 focus:border-danger"
          }`}
        />
      </div>
      <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-warning/35 bg-surface-container-lowest px-3 py-2.5 text-[11px] leading-relaxed text-on-surface">
        <input
          type="checkbox"
          checked={confirmed}
          onChange={(e) => setConfirmed(e.target.checked)}
          disabled={busy}
          className="mt-0.5 h-4 w-4 shrink-0 accent-warning"
        />
        <span>
          {t(
            `I confirm the full ${formatCurrency(refundAmount)} was returned manually and the order should be cancelled.`,
            `ሙሉው ${formatCurrency(refundAmount)} በእጅ መመለሱን እና ትዕዛዙ መሰረዝ እንዳለበት አረጋግጣለሁ።`,
            `Hangii guutuu ${formatCurrency(refundAmount)} harkaan deebi'uu fi ajajni haqamuu qabu mirkaneessa.`,
          )}
        </span>
      </label>
      <div className="flex justify-end gap-2">
        <Button
          variant="ghost"
          size="sm"
          className="min-h-11"
          disabled={busy}
          onClick={onCancel}
        >
          {t("Cancel", "ሰርዝ", "Haqi")}
        </Button>
        <Button
          variant="danger"
          size="sm"
          className="min-h-11"
          loading={pending}
          disabled={busy || !valid}
          onClick={() =>
            onSubmit({
              note: note.trim(),
              method: method.trim(),
              reference: reference.trim(),
            })
          }
        >
          {t("Confirm full refund", "ሙሉ መመላሽን አረጋግጥ", "Deebisuu guutuu mirkaneessi")}
        </Button>
      </div>
    </div>
  );
}
