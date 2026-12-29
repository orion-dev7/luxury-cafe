"use client";

import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  Clock,
  Phone,
  RotateCcw,
  XCircle,
} from "lucide-react";

import { useLanguage } from "@/contexts/LanguageContext";
import { ApiError } from "@/lib/api/client";
import { publicApi } from "@/lib/api/public";
import type { PublicOrder } from "@/types";
import {
  canRequestCancellation,
  canSelfCancelImmediately,
  cancelRequestStatusOf,
  isCancelRequestPending,
} from "@/lib/cancelRequest";
import { formatDateTime } from "@/lib/format";
import Button from "@/components/shared/Button";
import { useToast } from "@/components/shared/Toast";

interface CancelRequestSectionProps {
  order: PublicOrder;
  token: string;
}

/**
 * Customer-initiated cancellation. Unpaid orders with no payment under review
 * cancel immediately; paid / under-review orders send a request the branch
 * approves or declines. Pending requests can be withdrawn.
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

  const requestStatus = cancelRequestStatusOf(order);
  const pending = isCancelRequestPending(order);
  const immediate = canSelfCancelImmediately(order);

  const requestMutation = useMutation({
    mutationFn: (value?: string) => publicApi.requestCancel(token, value),
    onSuccess: (updated) => {
      queryClient.setQueryData(["publicOrder", token], updated);
      setConfirming(false);
      setNote("");
      const cancelledNow = updated.status === "CANCELLED";
      toast({
        type: "success",
        title: cancelledNow
          ? t("Order cancelled", "ትዕዛዝ ተሰርዟል", "Ajajni haqameera")
          : t(
              "Cancellation request sent",
              "የስረዛ ጥያቄ ተልኳል",
              "Gaaffiin haquu ergameera",
            ),
        description: cancelledNow
          ? t(
              "This order has been cancelled. This page is up to date.",
              "ይህ ትዕዛዝ ተሰርዟል። ይህ ገጽ ወቅታዊ ነው።",
              "Ajajni kun haqameera. Fuulli kun ammaas ni sirrii dha.",
            )
          : t(
              "The branch will review it and confirm. This page updates automatically.",
              "ቅርንጫፉ ይመረምረውና ያረጋግጣል። ይህ ገጽ በራሱ ይታደሳል።",
              "Dameen gamaggamee ni mirkaneessa. Fuulli kun ofumaan ni haaroma.",
            ),
      });
    },
    onError: (error: Error) => {
      const blocked = error instanceof ApiError && error.status === 409;
      const declined =
        error instanceof ApiError && error.code === "CANCEL_REQUEST_DECLINED";
      toast({
        type: "error",
        title: t(
          "Could not cancel order",
          "ትዕዛዙን መሰርዝ አልተቻለም",
          "Ajaja haquu hin dandeenye",
        ),
        description: declined
          ? t(
              "The branch already declined this cancellation request. Please contact the branch.",
              "ቅርንጫፉ ይህን የስረዛ ጥያቄ አስቀድሞ አልፈቀደም። እባክዎ ቅርንጫፉን ያገናኙ።",
              "Dameen gaaffii haquu kana duraanuu hin hayyamne. Maaloo damee qunnami.",
            )
          : blocked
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

  const withdrawMutation = useMutation({
    mutationFn: () => publicApi.withdrawCancel(token),
    onSuccess: (updated) => {
      queryClient.setQueryData(["publicOrder", token], updated);
      toast({
        type: "success",
        title: t(
          "Cancellation request withdrawn",
          "የስረዛ ጥያቄ ተመልሷል",
          "Gaaffiin haquu deebi'eera",
        ),
        description: t(
          "Your order stays active.",
          "ትዕዛዝዎ ንቁ ሆኖ ይቆያል።",
          "Ajajni kee hojii irra jiraata.",
        ),
      });
    },
    onError: (error: Error) => {
      const gone = error instanceof ApiError && error.status === 409;
      toast({
        type: "error",
        title: t(
          "Could not withdraw request",
          "ጥያቄውን መመለስ አልተቻለም",
          "Gaaffii deebisuu hin dandeenye",
        ),
        description: gone
          ? t(
              "This request is no longer pending. This page will refresh automatically.",
              "ይህ ጥያቄ ከእንግዲህ በመጠበቅ ላይ አይደለም። ይህ ገጽ በራሱ ይታደሳል።",
              "Gaaffiin kun amma eegaa hin jiru. Fuulli kun ofumaan ni haaroma.",
            )
          : t(
              "Check your connection and try again.",
              "ግንኙነትዎን ያረጋግጡና እንደገና ይሞክሩ።",
              "Wal qunnamtii kee ilaaliitii irra deebi'ii yaali.",
            ),
      });
    },
  });

  if (!canRequestCancellation(order)) {
    return null;
  }

  if (pending) {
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
            {order.cancelRequestedAt && (
              <p className="flex items-center gap-1.5 text-[11px] text-on-surface-muted">
                <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                {t("Requested at", "የተጠየቀበት", "Yeroo gaafatame")}:{" "}
                <span className="font-semibold tabular-nums text-on-surface">
                  {formatDateTime(order.cancelRequestedAt)}
                </span>
              </p>
            )}
            <div className="mt-2 flex flex-wrap items-center gap-2">
              {order.branch?.phone && (
                <a
                  href={`tel:${order.branch.phone}`}
                  className="inline-flex h-11 items-center gap-2 rounded-xl border border-outline-variant bg-surface-container-lowest px-3.5 text-xs font-semibold text-on-surface transition-colors hover:border-primary/50 hover:text-primary"
                >
                  <Phone className="h-3.5 w-3.5" aria-hidden="true" />
                  {t("Call branch", "ቅርንጫፉን ይደውሉ", "Damee bilbili")} ·{" "}
                  <span className="tabular-nums">{order.branch.phone}</span>
                </a>
              )}
              <Button
                variant="outline"
                size="md"
                className="min-h-11"
                loading={withdrawMutation.isPending}
                disabled={requestMutation.isPending}
                icon={<RotateCcw className="h-4 w-4" />}
                onClick={() => withdrawMutation.mutate()}
              >
                {t(
                  "Withdraw request",
                  "ጥያቄውን መልስ",
                  "Gaaffii deebisi",
                )}
              </Button>
            </div>
          </div>
        </div>
      </section>
    );
  }

  if (requestStatus === "DECLINED") {
    return (
      <section
        role="status"
        className="rounded-2xl border border-danger/30 bg-danger-container/30 p-5 shadow-xs sm:p-6"
      >
        <div className="flex items-start gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-surface-container-lowest text-danger">
            <AlertTriangle className="h-5 w-5" aria-hidden="true" />
          </span>
          <div className="min-w-0 space-y-1.5">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-danger">
              {t(
                "Request declined",
                "ጥያቄው ተቀባይነት አልተሰጠውም",
                "Gaaffiin hin fudhatamne",
              )}
            </p>
            <h2 className="font-display text-xl font-semibold text-on-surface">
              {t(
                "Cancellation declined",
                "ስረዛ አልተፈቀደም",
                "Haquun hin hayyamamne",
              )}
            </h2>
            <p className="text-xs leading-relaxed text-on-surface-muted">
              {t(
                "The branch declined your cancellation request. Your order is still active — contact the branch if you have questions.",
                "ቅርንጫፉ የስረዛ ጥያቄዎን አልፈቀደም። ትዕዛዝዎ አሁንም ንቁ ነው — ጥያቄ ካለዎት ቅርንጫፉን ያገናኙ።",
                "Dameen gaaffii haquu kee hin hayyamne. Ajajni kee amma illee hojii irra jira — gaaffii yoo qabaatte damee qunnami.",
              )}
            </p>
            {order.cancelRequestDecisionNote && (
              <p className="rounded-xl border border-danger/20 bg-surface-container-lowest/80 px-3.5 py-2.5 text-xs font-medium leading-relaxed text-on-surface">
                {t("Branch note", "የቅርንጫፍ ማስታወሻ", "Yaadannoo damee")}:{" "}
                {order.cancelRequestDecisionNote}
              </p>
            )}
            {order.cancelRequestResolvedAt && (
              <p className="flex items-center gap-1.5 text-[11px] text-on-surface-muted">
                <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                {t("Decided at", "የተወሰነበት", "Yeroo murtaa'e")}:{" "}
                <span className="font-semibold tabular-nums text-on-surface">
                  {formatDateTime(order.cancelRequestResolvedAt)}
                </span>
              </p>
            )}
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
            {immediate
              ? t(
                  "This order has not been paid yet, so it will be cancelled immediately.",
                  "ይህ ትዕዛዝ ገና አልተከፈለም፣ ስለዚህ ወዲያውኑ ይሰረዛል።",
                  "Ajajni kun amma hin kaffalamne, kanaaf battaluma haqama.",
                )
              : t(
                  "Send a request to the branch. Your order stays active until they confirm.",
                  "ለቅርንጫፉ ጥያቄ ይላኩ። እስኪያረጋግጥ ድረስ ትዕዛዝዎ ንቁ ሆኖ ይቆያል።",
                  "Dameef gaaffii ergi. Yeroo mirkaneessu qofa haqama.",
                )}
          </p>
          {requestStatus === "WITHDRAWN" && (
            <p className="mt-1 text-[11px] font-medium text-on-surface-muted">
              {t(
                "Your previous cancellation request was withdrawn.",
                "ቀዳሚው የስረዛ ጥያቄዎ ተመልሷል።",
                "Gaaffiin haquu duraanii deebi'eera.",
              )}
            </p>
          )}
        </div>
        <Button
          variant="outline"
          size="md"
          className="min-h-11"
          onClick={() => setConfirming(true)}
          icon={<XCircle className="h-4 w-4" />}
        >
          {immediate
            ? t("Cancel order", "ትዕዛዙን ሰርዝ", "Ajaja haqi")
            : t("Request cancellation", "ስረዛ ጠይቅ", "Haquu gaafadhu")}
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
            {immediate
              ? t(
                  "Cancel this order?",
                  "ይህን ትዕዛዝ ይሰረዝ?",
                  "Ajaja kana haquu?",
                )
              : t(
                  "Request cancellation?",
                  "ስረዛ ይጠየቅ?",
                  "Haquu gaafachuu?",
                )}
          </h2>
          <p className="text-xs leading-relaxed text-on-surface-muted">
            {immediate
              ? t(
                  "This order has not been paid yet. Cancelling is immediate and cannot be undone — you can place a new order anytime.",
                  "ይህ ትዕዛዝ ገና አልተከፈለም። መሰረዝ ወዲያውኑ ነው እና መመለስ አይቻልም — በፈለጉት ጊዜ አዲስ ትዕዛዝ ማስቀመጥ ይችላሉ።",
                  "Ajajni kun amma hin kaffalamne. Haquun battalumaan ta'a, deebisuu hin danda'amu — yeroo barbaaddan ajaja haaraa dhiyeessuu dandeessu.",
                )
              : t(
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
          {immediate
            ? t("Cancel order", "ትዕዛዙን ሰርዝ", "Ajaja haqi")
            : t("Send request", "ጥያቄ ላክ", "Gaaffii ergi")}
        </Button>
      </div>
    </section>
  );
}
