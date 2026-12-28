"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Clock, Phone, XCircle } from "lucide-react";

import { useLanguage } from "@/contexts/LanguageContext";
import { ApiError } from "@/lib/api/client";
import { publicApi } from "@/lib/api/public";
import type { PublicOrder } from "@/types";
import { formatDateTime } from "@/lib/format";
import Button from "@/components/shared/Button";
import { useToast } from "@/components/shared/Toast";

interface CancelRequestSectionProps {
  order: PublicOrder;
  token: string;
}

/**
 * Customer-initiated cancellation request. The branch reviews it and keeps the
 * final decision; until then the order status is unchanged and the page keeps
 * polling. Unavailable for orders already in the kitchen or closed.
 */
export default function CancelRequestSection({
  order,
  token,
}: CancelRequestSectionProps) {
  const { t } = useLanguage();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [confirming, setConfirming] = useState(false);
  const [note, setNote] = useState("");

  const requestMutation = useMutation({
    mutationFn: (value?: string) => publicApi.requestCancel(token, value),
    onSuccess: (updated) => {
      queryClient.setQueryData(["publicOrder", token], updated);
      setConfirming(false);
      setNote("");
      toast({
        type: "success",
        title: t(
          "Cancellation request sent",
          "የስረዛ ጥያቄ ተልኳል",
          "Gaaffiin haquu ergameera",
        ),
        description: t(
          "The branch will review it and confirm. This page updates automatically.",
          "ቅርንጫፉ ይመረምረውና ያረጋግጣል። ይህ ገጽ በራሱ ይታደሳል።",
          "Dameen gamaggamee ni mirkaneessa. Fuulli kun ofumaan ni haaroma.",
        ),
      });
    },
    onError: (error: Error) => {
      const blocked = error instanceof ApiError && error.status === 409;
      toast({
        type: "error",
        title: t(
          "Could not send request",
          "ጥያቄውን መላክ አልተቻለም",
          "Gaaffii erguu hin dandeenye",
        ),
        description: blocked
          ? t(
              "This order can no longer be cancelled online. Please contact the branch.",
              "ይህ ትዕዛዝ ከእንግዲህ በመስመር ላይ ሊሰረዝ አይችልም። እባክዎ ቅርንጫፉን ያገናኙ።",
              "Ajajni kun amma onlaayiniin haqamuu hin danda'u. Maaloo damee qunnami.",
            )
          : t(
              "Check your connection and try again.",
              "ግንኙነትዎን ያረጋግጡና እንደገና ይሞክሩ።",
              "Wal qunnamtii kee ilaaliitii irra deebi'ii yaali.",
            ),
      });
    },
  });

  if (order.status !== "AWAITING_PAYMENT" && order.status !== "PAID") {
    return null;
  }

  if (order.cancelRequestedAt) {
    return (
      <section
        role="status"
        className="rounded-2xl border border-warning/35 bg-warning-container/60 p-5 shadow-xs sm:p-6"
      >
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-surface-container-lowest text-warning">
            <Clock className="h-5 w-5" aria-hidden="true" />
          </span>
          <div className="min-w-0 space-y-1.5">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-warning">
              {t("Pending review", "በመመርመር ላይ", "Gamaggama keessa jira")}
            </p>
            <h2 className="font-display text-xl font-semibold text-on-surface">
              {t(
                "Cancellation requested",
                "ስረዛ ተጠይቋል",
                "Haquun gaafatameera",
              )}
            </h2>
            <p className="text-xs leading-relaxed text-on-surface-muted">
              {t(
                "The branch is reviewing your request. Your order is not cancelled until they confirm — this page will update automatically.",
                "ቅርንጫፉ ጥያቄዎን በመመርመር ላይ ነው። እስኪያረጋግጥ ድረስ ትዕዛዝዎ አልተሰረዘም — ይህ ገጽ በራሱ ይታደሳል።",
                "Dameen gaaffii kee gamaggamaa jira. Yeroo mirkaneessu qofa haqama — fuulli kun ofumaan ni haaroma.",
              )}
            </p>
            {order.cancelRequestNote && (
              <p className="rounded-xl border border-warning/20 bg-surface-container-lowest/80 px-3.5 py-2.5 text-xs font-medium leading-relaxed text-on-surface">
                {t("Your note", "የእርስዎ ማስታወሻ", "Yaadannoo keessan")}:{" "}
                {order.cancelRequestNote}
              </p>
            )}
            <p className="flex items-center gap-1.5 text-[11px] text-on-surface-muted">
              <Clock className="h-3.5 w-3.5" aria-hidden="true" />
              {t("Requested at", "የተጠየቀበት", "Yeroo gaafatame")}:{" "}
              <span className="font-semibold tabular-nums text-on-surface">
                {formatDateTime(order.cancelRequestedAt)}
              </span>
            </p>
            {order.branch?.phone && (
              <a
                href={`tel:${order.branch.phone}`}
                className="mt-1 inline-flex h-11 items-center gap-2 rounded-xl border border-outline-variant bg-surface-container-lowest px-3.5 text-xs font-semibold text-on-surface transition-colors hover:border-primary/50 hover:text-primary"
              >
                <Phone className="h-3.5 w-3.5" aria-hidden="true" />
                {t("Call branch", "ቅርንጫፉን ይደውሉ", "Damee bilbili")} ·{" "}
                <span className="tabular-nums">{order.branch.phone}</span>
              </a>
            )}
          </div>
        </div>
      </section>
    );
  }

  if (!confirming) {
    return (
      <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-outline-variant/70 bg-surface-container-lowest p-5 shadow-xs sm:p-6">
        <div className="min-w-0">
          <h2 className="font-display text-lg font-semibold text-on-surface">
            {t(
              "Need to cancel this order?",
              "ይህን ትዕዛዝ መሰረዝ ይፈልጋሉ?",
              "Ajaja kana haquu barbaadduu?",
            )}
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-on-surface-muted">
            {t(
              "Send a request to the branch. Your order stays active until they confirm.",
              "ለቅርንጫፉ ጥያቄ ይላኩ። እስኪያረጋግጥ ድረስ ትዕዛዝዎ ንቁ ሆኖ ይቆያል።",
              "Dameef gaaffii ergi. Yeroo mirkaneessu qofa haqama.",
            )}
          </p>
        </div>
        <Button
          variant="outline"
          size="md"
          className="min-h-11"
          onClick={() => setConfirming(true)}
          icon={<XCircle className="h-4 w-4" />}
        >
          {t("Request cancellation", "ስረዛ ጠይቅ", "Haquu gaafadhu")}
        </Button>
      </section>
    );
  }

  return (
    <section className="space-y-3 rounded-2xl border border-danger/25 bg-danger-container/25 p-5 shadow-xs sm:p-6">
      <div className="flex items-start gap-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-surface-container-lowest text-danger">
          <AlertTriangle className="h-5 w-5" aria-hidden="true" />
        </span>
        <div className="min-w-0 space-y-1">
          <h2 className="font-display text-lg font-semibold text-on-surface">
            {t("Request cancellation?", "ስረዛ ይጠየቅ?", "Haquu gaafachuu?")}
          </h2>
          <p className="text-xs leading-relaxed text-on-surface-muted">
            {t(
              "The branch will review your request. Your order is not cancelled until they confirm, and you will still see updates here.",
              "ቅርንጫፉ ጥያቄዎን ይመረምራል። እስኪያረጋግጥ ድረስ ትዕዛዝዎ አልተሰረዘም፣ ዝማኔዎችን እዚህ ማየት ይቀጥላሉ።",
              "Dameen gaaffii kee gamaggama. Yeroo mirkaneessu qofa haqama; haaromsa asitti arguu itti fufita.",
            )}
          </p>
        </div>
      </div>
      <div>
        <label
          htmlFor="cancel-request-note"
          className="mb-1 block text-xs font-semibold text-on-surface"
        >
          {t("Reason (optional)", "ምክንያት (አማራጭ)", "Sababa (filannoo)")}
        </label>
        <textarea
          id="cancel-request-note"
          rows={2}
          maxLength={300}
          value={note}
          onChange={(event) => setNote(event.target.value)}
          placeholder={t(
            "e.g. Ordered by mistake",
            "ለምሳሌ በስህተት ታዝዟል",
            "fkn dogoggoraan ajajame",
          )}
          className="min-h-11 w-full rounded-xl border border-outline-variant/60 bg-surface-container-lowest px-3 py-2 text-xs text-on-surface focus:border-primary focus:outline-none"
        />
      </div>
      <div className="flex flex-wrap justify-end gap-2">
        <Button
          variant="ghost"
          size="md"
          className="min-h-11"
          disabled={requestMutation.isPending}
          onClick={() => {
            setConfirming(false);
            setNote("");
          }}
        >
          {t("Keep order", "ትዕዛዙን አቆይ", "Ajaja tursi")}
        </Button>
        <Button
          variant="danger"
          size="md"
          className="min-h-11"
          loading={requestMutation.isPending}
          onClick={() => requestMutation.mutate(note.trim() || undefined)}
        >
          {t("Send request", "ጥያቄ ላክ", "Gaaffii ergi")}
        </Button>
      </div>
    </section>
  );
}
