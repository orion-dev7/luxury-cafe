"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Check,
  Copy,
  ExternalLink,
  MessageCircle,
} from "lucide-react";

import { useBranch } from "@/contexts/BranchContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { adminApi } from "@/lib/api/admin";
import type { TelegramPairingCode } from "@/types";
import { formatDateTime } from "@/lib/format";
import Button from "@/components/shared/Button";
import { useToast } from "@/components/shared/Toast";

export default function TelegramPairingSection() {
  const { selectedBranch, userRole } = useBranch();
  const { t } = useLanguage();
  const { toast } = useToast();

  const [busy, setBusy] = useState<"OWNER" | "BRANCH" | null>(null);
  const [ownerCode, setOwnerCode] = useState<TelegramPairingCode | null>(null);
  const [branchCode, setBranchCode] = useState<TelegramPairingCode | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const branchId = selectedBranch?.id;
  const statusQuery = useQuery({
    queryKey: ["adminNotificationStatus", branchId ?? "all"],
    queryFn: () => adminApi.getNotificationStatus(),
  });
  const status = statusQuery.data;
  const isOwner = userRole === "OWNER";
  const configured = Boolean(status?.telegram.configured);

  const generate = async (purpose: "OWNER" | "BRANCH") => {
    setBusy(purpose);
    try {
      const result = await adminApi.createTelegramPairing(purpose);
      if (purpose === "OWNER") setOwnerCode(result);
      else setBranchCode(result);
      toast({
        title: t("Pairing code generated", "የጥንድ ኮድ ተፈጥሯል", "Koodiin cimtuu uumameera"),
        description: t("Send the /start command from Telegram within 15 minutes.", "በ15 ደቂቃ ውስጥ ከቴሌግራም /start ትዕዛዙን ይላኩ።", "Daqiiqaa 15 keessatti Telegram irraa ajaja /start ergi."),
        type: "success",
      });
      void statusQuery.refetch();
    } catch (error) {
      console.error("Failed to generate Telegram pairing code", error);
      toast({
        title: t("Could not generate pairing code", "የጥንድ ኮድ መፍጠር አልተቻለም", "Koodii cimtuu uumuu hin dandeenye"),
        description: t("Please try again.", "እባክዎ እንደገና ይሞክሩ።", "Maaloo irra deebi'ii yaali."),
        type: "error",
      });
    } finally {
      setBusy(null);
    }
  };

  const copyCommand = async (code: string, key: string) => {
    const command = `/start ${code}`;
    try {
      await navigator.clipboard.writeText(command);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 2000);
      toast({ title: t("Command copied", "ትዕዛዙ ተቀድቷል", "Ajajni garagalfameera"), type: "success" });
    } catch {
      toast({
        title: t("Copy failed", "መቅዳት አልተሳካም", "Garagalchuun hin milkoofne"),
        description: command,
        type: "warning",
      });
    }
  };

  const renderCode = (pairing: TelegramPairingCode, key: string) => (
    <div className="rounded-xl border border-primary/25 bg-primary/5 p-3 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-mono text-lg font-bold tracking-[0.2em] text-on-surface">
          {pairing.code}
        </span>
        <button
          type="button"
          onClick={() => void copyCommand(pairing.code, key)}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-outline-variant/60 bg-surface-container-lowest px-3 py-1.5 text-[11px] font-semibold text-on-surface-muted hover:text-on-surface"
        >
          {copiedKey === key ? (
            <Check className="w-3.5 h-3.5 text-success" aria-hidden="true" />
          ) : (
            <Copy className="w-3.5 h-3.5" />
          )}
          {t("Copy /start command", "የ/start ትዕዛዝ ቅዳ", "/start ajaja garagalchi")}
        </button>
      </div>
      <p className="text-[11px] text-on-surface-muted">
        {t("Send this in Telegram", "ይህን በቴሌግራም ላክ", "Kana Telegram irratti ergi")}:{" "}
        <code className="font-mono text-on-surface">/start {pairing.code}</code>
      </p>
      <p className="text-[10px] text-on-surface-faint">
        {t("Expires", "ያበቃል", "Yeroon xumurama")} {formatDateTime(pairing.expiresAt)}
      </p>
      {pairing.deepLink && (
        <a
          href={pairing.deepLink}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-1 text-[11px] font-semibold text-primary hover:underline"
        >
          {t("Open private chat with the bot", "ከቦቱ ጋር የግል ውይይት ክፈት", "Boochii waliin chat dhuunfaa bani")}
          <ExternalLink className="w-3 h-3" />
        </a>
      )}
    </div>
  );

  return (
    <section
      id="telegram-pairing"
      className="scroll-mt-36 rounded-2xl border border-outline-variant/40 bg-surface-container-lowest shadow-xs"
    >
      <div className="flex items-center justify-between gap-2 px-5 py-4 border-b border-outline-variant/40">
        <div className="flex items-center gap-2">
          <MessageCircle className="w-4 h-4 text-on-surface-faint" />
          <h2 className="text-sm font-bold text-on-surface">
            {t("Telegram pairing", "የቴሌግራም ጥምረት", "Cimtuu Telegram")}
          </h2>
        </div>
        {status?.telegram.botUsername && (
          <span className="text-[11px] font-medium text-on-surface-faint">
            @{status.telegram.botUsername}
          </span>
        )}
      </div>

      <div className="p-5 space-y-4">
        {status && !configured && (
          <p className="rounded-xl border border-warning/30 bg-warning-container px-3 py-2.5 text-[11px] text-on-warning-container">
            {t("Telegram bot is not configured on the server yet. Set TELEGRAM_BOT_TOKEN and TELEGRAM_WEBHOOK_SECRET, then register the webhook at /api/webhooks/telegram.", "የቴሌግራም ቦት በአገልጋዩ ላይ ገና አልተዋቀረም። TELEGRAM_BOT_TOKEN እና TELEGRAM_WEBHOOK_SECRET ያዘጋጁ፣ ከዚያ ዌብሁኩን በ /api/webhooks/telegram ይመዝግቡ።", "Boochiin Telegram sarvara irratti amma hin qindaa'in. TELEGRAM_BOT_TOKEN fi TELEGRAM_WEBHOOK_SECRET qindiitii webhook kuufama /api/webhooks/telegram irratti galmeessi.")}
          </p>
        )}

        <p className="text-xs text-on-surface-muted leading-relaxed">
          {t("Use a short-lived pairing code instead of copying chat ids. The bot handles /start <code> and validates every inline action with an HMAC signature.", "የውይይት መለያዎችን ከመቅዳት ይልቅ ለአጭር ጊዜ የሚቆይ የጥንድ ኮድ ይጠቀሙ። ቦቱ /start <code> ን ይይዛል እና እያንዳንዱን ውስጠ-መስመር ተግባር በHMAC ፊርማ ያረጋግጣል።", "ID chat garagalchuu irraa koodii cimtuu yeroo gabaabaa fayyadami. Boochiin /start <code> fudhataatii hojii inline tokkoon tokkoon isaa mallattoo HMAC mirkaneessa.")}
        </p>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {isOwner && (
            <div className="rounded-xl border border-outline-variant/50 p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-bold text-on-surface">
                  {t("Owner DM", "የባለቤት መልእክት", "Ergaa Abbaa Qabeenyaa")}
                </p>
                <span
                  className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full border ${
                    status?.telegram.ownerPaired
                      ? "bg-success-container text-on-success-container border-success/25"
                      : "bg-surface-container text-on-surface-muted border-outline-variant/50"
                  }`}
                >
                  {status?.telegram.ownerPaired
                    ? t("Paired", "ተጣምሯል", "Cimtameera")
                    : t("Not paired", "አልተጣመረም", "Hin cimtu")}
                </span>
              </div>
              <ol className="text-[11px] text-on-surface-muted space-y-1 list-decimal list-inside">
                <li>{t("Generate a code, then open the bot in a private chat.", "ኮድ ፍጠር፣ ከዚያ ቦቱን በግል ውይይት ክፈት።", "Koodii uumi, sana booda boochii chat dhuunfaa keessatti bani.")}</li>
                <li>
                  {t("Send /start <code> to the bot (or tap the deep link below).", "/start <code> ወደ ቦቱ ይላኩ (ወይም ከታች ያለውን ዲፕ ሊንክ ይንኩ)።", "/start <code> gara boochiitti ergi (ykn liinkii gadi fagoo jalaa tuqi).")}
                </li>
                <li>{t("Paid-order and review alerts will arrive in that DM.", "የተከፈሉ ትዕዛዞች እና የግምገማ ማሳወቂያዎች በዚያ መልእክት ይደርሳሉ።", "Beeksisawwan ajaja kaffalamee fi gamaggamaa ergaa dhuunfaa sana keessatti ni dhufu.")}</li>
              </ol>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                className="min-h-11"
                loading={busy === "OWNER"}
                disabled={Boolean(busy) || !configured}
                onClick={() => void generate("OWNER")}
              >
                {t("Generate owner code", "የባለቤት ኮድ ፍጠር", "Koodii Abbaa Qabeenyaa Uumi")}
              </Button>
              {ownerCode && renderCode(ownerCode, "owner")}
            </div>
          )}

          <div className="rounded-xl border border-outline-variant/50 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs font-bold text-on-surface">
                {t("Branch group", "የቅርንጫፍ ቡድን", "Garee Damee")}
                {selectedBranch ? ` · ${selectedBranch.name}` : ""}
              </p>
              <span
                className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full border ${
                  status?.telegram.branchGroupPaired
                    ? "bg-success-container text-on-success-container border-success/25"
                    : "bg-surface-container text-on-surface-muted border-outline-variant/50"
                }`}
              >
                {status?.telegram.branchGroupPaired
                  ? t("Paired", "ተጣምሯል", "Cimtameera")
                  : t("Not paired", "አልተጣመረም", "Hin cimtu")}
              </span>
            </div>
            {status?.telegram.branchGroupPaired && status.telegram.branchGroupId && (
              <p className="text-[11px] text-on-surface-faint font-mono break-all">
                {t("Group id", "የቡድን መለያ", "ID Garee")}: {status.telegram.branchGroupId}
              </p>
            )}
            <ol className="text-[11px] text-on-surface-muted space-y-1 list-decimal list-inside">
              <li>{t("Create a Telegram group for this branch and add the bot.", "ለዚህ ቅርንጫፍ የቴሌግራም ቡድን ፍጠር እና ቦቱን ጨምር።", "Damee kanaaf garee Telegram uumii boochii dabali.")}</li>
              <li>{t("Select the branch in the header and generate a code.", "በአርዕስቱ ውስጥ ቅርንጫፉን ይምረጡ እና ኮድ ፍጠሩ።", "Mata duree keessatti damee filadhuutii koodii uumi.")}</li>
              <li>{t("Send /start <code> inside that group.", "በዚያ ቡድን ውስጥ /start <code> ይላኩ።", "Garee sana keessatti /start <code> ergi.")}</li>
            </ol>
            {!selectedBranch && (
              <p className="text-[11px] text-warning">
                {t("Select a branch in the header first.", "መጀመሪያ በአርዕስቱ ውስጥ ቅርንጫፍ ይምረጡ።", "Duraan mata duree keessatti damee filadhu.")}
              </p>
            )}
            <Button
              type="button"
              variant="secondary"
              size="sm"
              className="min-h-11"
              loading={busy === "BRANCH"}
              disabled={Boolean(busy) || !configured || !selectedBranch}
              onClick={() => void generate("BRANCH")}
            >
              {t("Generate group code", "የቡድን ኮድ ፍጠር", "Koodii Garee Uumi")}
            </Button>
            {branchCode && renderCode(branchCode, "branch")}
          </div>
        </div>
      </div>
    </section>
  );
}
