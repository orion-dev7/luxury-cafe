"use client";

import {
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type FormEvent,
} from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Banknote,
  Building2,
  Check,
  Clock,
  Copy,
  ExternalLink,
  AlertCircle,
  Image as ImageIcon,
  MessageCircle,
  Play,
  Plus,
  Printer,
  Save,
  Settings as SettingsIcon,
  Store,
  Trash2,
  Truck,
  Upload,
  Volume2,
  VolumeX,
} from "lucide-react";

import { useBranch } from "@/contexts/BranchContext";
import { useLanguage } from "@/contexts/LanguageContext";
import { adminApi, type SettingsInput } from "@/lib/api/admin";
import type {
  DeliveryZone,
  OpeningHour,
  PaymentAccount,
  PaymentProvider,
  RestaurantSettings,
  SocialLink,
  TelegramPairingCode,
} from "@/types";
import { formatDateTime } from "@/lib/format";
import { LOCALE_LABELS } from "@/lib/i18n";
import {
  getAdminSoundSnapshot,
  getServerAdminSoundSnapshot,
  playAdminChime,
  setAdminSoundMuted,
  subscribeAdminSound,
} from "@/lib/adminSound";
import {
  getAdminAutoPrintSnapshot,
  getServerAdminAutoPrintSnapshot,
  setAdminAutoPrintEnabled,
  subscribeAdminAutoPrint,
} from "@/lib/adminAutoPrint";
import type { ReceiptOrderView } from "@/lib/receipt";
import { LoadingSpinner } from "@/components/shared/LoadingSpinner";
import ErrorState from "@/components/shared/ErrorState";
import EmptyState from "@/components/shared/EmptyState";
import Button from "@/components/shared/Button";
import ConfirmDialog from "@/components/shared/ConfirmDialog";
import ReceiptLayout from "@/components/customer/ReceiptLayout";
import ImageCropModal from "@/components/admin/ImageCropModal";
import { useToast } from "@/components/shared/Toast";
import {
  DEFAULT_CROP_TRANSFORM,
  createCroppedImageFile,
  type CropTransform,
} from "@/lib/imageCrop";
import {
  DAY_NAME_LABELS,
  type LocalizedLabel,
} from "@/lib/labels";

const WARM_PRIMARY = "#8c5e24";
const WARM_SECONDARY = "#7a2e2e";
const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;
const HTTP_URL_RE = /^https?:\/\/[^\s]+$/i;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const SETTINGS_SECTIONS: Array<{
  id: string;
  label: LocalizedLabel;
  icon: typeof Store;
}> = [
  {
    id: "basic-info",
    label: ["Basics", "መሠረታዊ", "Bu'uura"],
    icon: Store,
  },
  {
    id: "branding",
    label: ["Branding", "ብራንዲንግ", "Brandii"],
    icon: ImageIcon,
  },
  {
    id: "device-preferences",
    label: ["Device", "መሣሪያ", "Meeshaa"],
    icon: Volume2,
  },
  {
    id: "receipt-printing",
    label: ["Receipt", "ደረሰኝ", "Nagahee"],
    icon: SettingsIcon,
  },
  {
    id: "opening-hours",
    label: ["Hours", "ሰዓቶች", "Sa'aatii"],
    icon: Clock,
  },
  {
    id: "payment-accounts",
    label: ["Payments", "ክፍያዎች", "Kaffaltii"],
    icon: Banknote,
  },
  {
    id: "delivery",
    label: ["Delivery", "ማድረስ", "Geessuu"],
    icon: Truck,
  },
  {
    id: "telegram-pairing",
    label: ["Telegram", "ቴሌግራም", "Telegram"],
    icon: MessageCircle,
  },
];

const FIELD_FOCUS_ORDER = [
  "name",
  "email",
  "taxRate",
  "primaryColor",
  "secondaryColor",
  "websiteUrl",
  "facebookUrl",
  "instagramUrl",
  "youtubeUrl",
  "tiktokUrl",
  "xUrl",
] as const;

const FIELD_ELEMENT_IDS: Record<string, string> = {
  name: "set-name",
  email: "set-email",
  websiteUrl: "set-website",
  facebookUrl: "set-facebook",
  instagramUrl: "set-instagram",
  youtubeUrl: "set-youtube",
  tiktokUrl: "set-tiktok",
  xUrl: "set-x",
  primaryColor: "set-primary-hex",
  secondaryColor: "set-secondary-hex",
  taxRate: "set-tax",
};

type CropTarget = "logo" | "banner";

const SOCIAL_FIELDS: Array<{
  key: "facebookUrl" | "instagramUrl" | "youtubeUrl" | "tiktokUrl" | "xUrl";
  id: string;
  label: LocalizedLabel;
}> = [
  {
    key: "facebookUrl",
    id: "set-facebook",
    label: ["Facebook URL", "የFacebook አድራሻ", "URL Facebook"],
  },
  {
    key: "instagramUrl",
    id: "set-instagram",
    label: ["Instagram URL", "የInstagram አድራሻ", "URL Instagram"],
  },
  {
    key: "youtubeUrl",
    id: "set-youtube",
    label: ["YouTube URL", "የYouTube አድራሻ", "URL YouTube"],
  },
  {
    key: "tiktokUrl",
    id: "set-tiktok",
    label: ["TikTok URL", "የTikTok አድራሻ", "URL TikTok"],
  },
  {
    key: "xUrl",
    id: "set-x",
    label: ["X (Twitter) URL", "የX (Twitter) አድራሻ", "URL X (Twitter)"],
  },
];

const PROVIDERS: Array<{ value: PaymentProvider; label: LocalizedLabel }> = [
  { value: "TELEBIRR", label: ["Telebirr", "ቴሌብር", "Telebirr"] },
  {
    value: "CBE",
    label: ["CBE", "የኢትዮጵያ ንግድ ባንክ", "Baankii Daldalaa Itoophiyaa"],
  },
  { value: "OTHER", label: ["Other", "ሌላ", "Kan Biroo"] },
];

interface SettingsFormState {
  name: string;
  nameAm: string;
  nameOm: string;
  tin: string;
  description: string;
  address: string;
  phone: string;
  email: string;
  websiteUrl: string;
  operatingHours: string;
  taxRate: string;
  isOpen: boolean;
  isAcceptingOrders: boolean;
  primaryColor: string;
  secondaryColor: string;
  printPaperWidth: string;
  printHeaderText: string;
  printFooterText: string;
  printShowLogo: boolean;
  printItemLanguage: "en" | "am" | "om";
  facebookUrl: string;
  instagramUrl: string;
  youtubeUrl: string;
  tiktokUrl: string;
  xUrl: string;
  openingHours: OpeningHour[];
  paymentAccounts: PaymentAccount[];
  deliveryEnabled: boolean;
  deliveryHours: string;
  telegramGroupId: string;
  deliveryZones: DeliveryZone[];
}

function buildDays(hours?: OpeningHour[]): OpeningHour[] {
  return DAY_NAME_LABELS.map((_, dayOfWeek) => {
    const existing = hours?.find((h) => h.dayOfWeek === dayOfWeek);
    return {
      dayOfWeek,
      openTime: existing?.openTime ?? "09:00",
      closeTime: existing?.closeTime ?? "22:00",
      isClosed: existing?.isClosed ?? false,
    };
  });
}

function TelegramPairingSection() {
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

function PreferenceSwitch({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (value: boolean) => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary ${
        checked
          ? "border-primary bg-primary"
          : "border-outline-variant bg-surface-container-high"
      }`}
    >
      <span
        aria-hidden="true"
        className={`inline-block h-4.5 w-4.5 rounded-full bg-surface-container-lowest shadow-xs transition-transform ${
          checked ? "translate-x-[22px]" : "translate-x-[3px]"
        }`}
      />
    </button>
  );
}

/** Device-local sound and auto-print preferences (not saved to the server). */
function DevicePreferencesSection() {
  const { t } = useLanguage();
  const soundMuted = useSyncExternalStore(
    subscribeAdminSound,
    getAdminSoundSnapshot,
    getServerAdminSoundSnapshot,
  );
  const autoPrint = useSyncExternalStore(
    subscribeAdminAutoPrint,
    getAdminAutoPrintSnapshot,
    getServerAdminAutoPrintSnapshot,
  );

  return (
    <section
      id="device-preferences"
      className="scroll-mt-36 rounded-2xl border border-outline-variant/40 bg-surface-container-lowest shadow-xs"
    >
      <div className="flex items-center gap-2 px-5 py-4 border-b border-outline-variant/40">
        <Volume2 className="w-4 h-4 text-on-surface-faint" aria-hidden="true" />
        <div>
          <h2 className="text-sm font-bold text-on-surface">
            {t("Device Preferences", "የመሣሪያ ምርጫዎች", "Filannoo Meeshaa")}
          </h2>
          <p className="text-[11px] text-on-surface-muted mt-0.5">
            {t(
              "Saved on this device and browser only.",
              "በዚህ መሣሪያና አሳሽ ላይ ብቻ ይከማቻሉ።",
              "Meeshaa fi browser kana irratti qofa kuufamu.",
            )}
          </p>
        </div>
      </div>

      <div className="p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-outline-variant/50 p-4">
          <div className="flex items-start gap-3 min-w-0">
            <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-surface-container text-on-surface-muted">
              {soundMuted ? (
                <VolumeX className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Volume2 className="h-4 w-4" aria-hidden="true" />
              )}
            </span>
            <div className="min-w-0">
              <p className="text-xs font-bold text-on-surface">
                {t("Alert sound", "የማሳወቂያ ድምፅ", "Sagalee Beeksisaa")}
              </p>
              <p className="text-[11px] text-on-surface-muted mt-0.5">
                {soundMuted
                  ? t(
                      "Muted — new paid-order alerts stay silent on this device.",
                      "ዝም ብሏል — አዲስ የክፍያ ማሳወቂያዎች በዚህ መሣሪያ ላይ ድምፅ አይሰሙም።",
                      "Calliseera — beeksisawwan ajaja kaffalamee haaraa meeshaa kana irratti sagalee hin dhageessisan.",
                    )
                  : t(
                      "Chime plays when a new order is paid.",
                      "አዲስ ትዕዛዝ ሲከፈል ድምፅ ይሰማል።",
                      "Ajajni haaraan yeroo kaffalamu sagaleen ni dhageessa.",
                    )}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              className="min-h-11"
              icon={<Play className="w-3.5 h-3.5" aria-hidden="true" />}
              onClick={() => {
                playAdminChime({ force: true });
              }}
            >
              {t("Play test chime", "የሙከራ ድምፅ አጫውት", "Sagalee qormaataa taphachiisi")}
            </Button>
            <PreferenceSwitch
              checked={!soundMuted}
              onChange={(next) => setAdminSoundMuted(!next)}
              label={t("Alert sound", "የማሳወቂያ ድምፅ", "Sagalee Beeksisaa")}
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-outline-variant/50 p-4">
          <div className="flex items-start gap-3 min-w-0">
            <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-surface-container text-on-surface-muted">
              <Printer className="h-4 w-4" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="text-xs font-bold text-on-surface">
                {t(
                  "Open receipt for printing on new paid order",
                  "ለአዲስ የተከፈለ ትዕዛዝ ደረሰኝ ለህትመት ክፈት",
                  "Ajaja kaffalame haaraaf nagahee maxxansuuf bani",
                )}
              </p>
              <p className="text-[11px] text-on-surface-muted mt-0.5">
                {t(
                  "Opens the receipt in a new pop-up window and triggers the browser print dialog. Allow pop-ups for this site; the final receipt still prints through the browser.",
                  "ደረሰኙን በአዲስ ብቅ-ባይ መስኮት ከፍቶ የአሳሹን የህትመት መስኮት ይጀምራል። ለዚህ ጣቢያ ብቅ-ባይ ፍቀዱ፤ ደረሰኙ በአሳሹ በኩል ይታተማል።",
                  "Nagahee foddaa haaraa keessatti banee dialog maxxansaa browserii ni eeyyama. Saitii kanaaf pop-up hayyami; nagaheen dhumarratti browseriin maxxanfama.",
                )}
              </p>
            </div>
          </div>
          <PreferenceSwitch
            checked={autoPrint}
            onChange={(next) => setAdminAutoPrintEnabled(next)}
            label={t(
              "Open receipt for printing on new paid order",
              "ለአዲስ የተከፈለ ትዕዛዝ ደረሰኝ ለህትመት ክፈት",
              "Ajaja kaffalame haaraaf nagahee maxxansuuf bani",
            )}
          />
        </div>
      </div>
    </section>
  );
}

function buildForm(data: RestaurantSettings): SettingsFormState {
  const socialLink = (platform: string) =>
    data.socialLinks?.find((link) => link.platform === platform)?.url ?? "";

  return {
    name: data.name ?? "",
    nameAm: data.nameAm ?? "",
    nameOm: data.nameOm ?? "",
    tin: data.tin ?? "",
    description: data.description ?? "",
    address: data.address ?? "",
    phone: data.phone ?? "",
    email: data.email ?? "",
    websiteUrl: data.websiteUrl ?? socialLink("website"),
    operatingHours: data.operatingHours ?? "",
    taxRate: String(data.taxRate ?? 15),
    isOpen: data.isOpen ?? true,
    isAcceptingOrders: data.isAcceptingOrders ?? true,
    primaryColor: data.settings?.primaryColor || WARM_PRIMARY,
    secondaryColor: data.settings?.secondaryColor || WARM_SECONDARY,
    printPaperWidth: String(data.settings?.printProfile?.paperWidth ?? 80),
    printHeaderText: data.settings?.printProfile?.headerText ?? "",
    printFooterText: data.settings?.printProfile?.footerText ?? "",
    printShowLogo: data.settings?.printProfile?.showLogo ?? true,
    printItemLanguage: data.settings?.printProfile?.itemNameLanguage ?? "en",
    facebookUrl: data.facebookUrl ?? socialLink("facebook"),
    instagramUrl: data.instagramUrl ?? socialLink("instagram"),
    youtubeUrl: data.youtubeUrl ?? socialLink("youtube"),
    tiktokUrl: data.tiktokUrl ?? socialLink("tiktok"),
    xUrl: data.xUrl ?? (socialLink("x") || socialLink("twitter")),
    openingHours: buildDays(data.openingHours),
    paymentAccounts: (data.paymentAccounts ?? []).map((account) => ({
      ...account,
      instructions: account.instructions ?? "",
    })),
    deliveryEnabled: Boolean(data.deliveryEnabled),
    deliveryHours: data.deliveryHours ?? "",
    telegramGroupId: data.telegramGroupId ?? "",
    deliveryZones: (data.deliveryZones ?? []).map((zone) => ({ ...zone })),
  };
}

function buildSocialLinks(
  form: SettingsFormState,
  previous: SocialLink[],
): SocialLink[] {
  const entries: Array<{ keys: string[]; target: string; url: string }> = [
    { keys: ["facebook"], target: "facebook", url: form.facebookUrl.trim() },
    { keys: ["instagram"], target: "instagram", url: form.instagramUrl.trim() },
    { keys: ["youtube"], target: "youtube", url: form.youtubeUrl.trim() },
    { keys: ["tiktok"], target: "tiktok", url: form.tiktokUrl.trim() },
    { keys: ["x", "twitter"], target: "x", url: form.xUrl.trim() },
    { keys: ["website"], target: "website", url: form.websiteUrl.trim() },
  ];
  const managed = new Set(entries.flatMap((entry) => entry.keys));

  // Keep custom platforms untouched, and keep inactive entries as-is. Active
  // entries for managed platforms are rebuilt from the form fields.
  const next: SocialLink[] = previous
    .filter((link) => {
      if (!link || !link.platform) return false;
      const platform = String(link.platform).trim().toLowerCase();
      if (!managed.has(platform)) return true;
      return link.isActive === false;
    })
    .map((link) => ({ ...link }));

  for (const entry of entries) {
    if (!entry.url) continue;
    next.push({ platform: entry.target, url: entry.url, isActive: true });
  }
  return next;
}

export default function AdminSettingsPage() {
  const {
    selectedBranch,
    branches,
    setSelectedBranch,
    refreshBranches,
    registerBranchChangeGuard,
  } = useBranch();
  const { t } = useLanguage();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const logoInputRef = useRef<HTMLInputElement>(null);
  const bannerInputRef = useRef<HTMLInputElement>(null);
  const formRef = useRef<SettingsFormState | null>(null);
  const baselineRef = useRef<string | null>(null);
  const loadedBranchIdRef = useRef<string | null>(null);
  const socialLinksRef = useRef<SocialLink[]>([]);
  const resyncAfterSaveRef = useRef(false);
  const allowBranchChangeRef = useRef(false);

  const [form, setForm] = useState<SettingsFormState | null>(null);
  const [baseline, setBaseline] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [pendingBranchId, setPendingBranchId] = useState<string | null>(null);
  const [status, setStatus] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const branchId = selectedBranch?.id;

  const {
    data,
    isLoading,
    isError,
    refetch,
  } = useQuery({
    queryKey: ["adminSettings", branchId],
    queryFn: () => adminApi.getSettings(),
    enabled: Boolean(branchId),
  });

  useEffect(() => {
    if (!data) return;
    const next = buildForm(data);
    const nextJson = JSON.stringify(next);
    const dataBranchId = data.id ?? null;
    const branchChanged = loadedBranchIdRef.current !== dataBranchId;
    const currentForm = formRef.current;
    const currentJson = currentForm ? JSON.stringify(currentForm) : null;
    const dirty = Boolean(
      currentForm &&
        baselineRef.current !== null &&
        currentJson !== baselineRef.current,
    );

    socialLinksRef.current = data.socialLinks ?? [];

    // Keep unsaved edits when an upload/refetch refreshes image URLs; reset
    // only on first load, branch switch, a saved state, or a clean form.
    const shouldReset =
      !currentForm || branchChanged || !dirty || resyncAfterSaveRef.current;
    if (!shouldReset) return;

    resyncAfterSaveRef.current = false;
    loadedBranchIdRef.current = dataBranchId;
    formRef.current = next;
    baselineRef.current = nextJson;
    // Sync controlled form state from the server response.
    setForm(next);
    setBaseline(nextJson);
    setFieldErrors({});
  }, [data]);

  const isDirty = Boolean(
    form && baseline !== null && JSON.stringify(form) !== baseline,
  );

  useEffect(() => {
    if (!isDirty) return;
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [isDirty]);

  useEffect(() => {
    registerBranchChangeGuard((nextBranchId) => {
      if (!isDirty || nextBranchId === (branchId ?? "")) return true;
      if (allowBranchChangeRef.current) {
        allowBranchChangeRef.current = false;
        return true;
      }
      setPendingBranchId(nextBranchId);
      return false;
    });
    return () => registerBranchChangeGuard(null);
  }, [branchId, isDirty, registerBranchChangeGuard]);

  const tryAgainMessage = t(
    "Please check your connection and try again.",
    "እባክዎ ግንኙነትዎን ያረጋግጡ እና እንደገና ይሞክሩ።",
    "Maaloo wal qunnamtii keessan mirkaneessaa irra deebi'ii yaalaa.",
  );

  const validateForm = (state: SettingsFormState): Record<string, string> => {
    const errors: Record<string, string> = {};
    if (!state.name.trim()) {
      errors.name = t(
        "Branch name is required.",
        "የቅርንጫፍ ስም ያስፈልጋል።",
        "Maqaan damee barbaachisa.",
      );
    }
    if (state.email.trim() && !EMAIL_RE.test(state.email.trim())) {
      errors.email = t(
        "Enter a valid email address.",
        "ትክክለኛ የኢሜይል አድራሻ ያስገቡ።",
        "Imeelii sirrii galchi.",
      );
    }
    const urlFields: Array<[keyof SettingsFormState, string]> = [
      ["websiteUrl", state.websiteUrl],
      ["facebookUrl", state.facebookUrl],
      ["instagramUrl", state.instagramUrl],
      ["youtubeUrl", state.youtubeUrl],
      ["tiktokUrl", state.tiktokUrl],
      ["xUrl", state.xUrl],
    ];
    for (const [field, value] of urlFields) {
      const trimmed = String(value ?? "").trim();
      if (trimmed && !HTTP_URL_RE.test(trimmed)) {
        errors[field] = t(
          "Enter a full URL starting with http:// or https://.",
          "በhttp:// ወይም በhttps:// የሚጀምር ሙሉ አድራሻ ያስገቡ።",
          "URL guutuu http:// ykn https:// irraa eegalu galchi.",
        );
      }
    }
    if (!HEX_COLOR_RE.test(state.primaryColor.trim())) {
      errors.primaryColor = t(
        "Enter a 6-digit hex color, e.g. #8c5e24.",
        "ባለ 6 አሃዝ የሄክስ ቀለም ያስገቡ፣ ለምሳሌ #8c5e24።",
        "Halluu hex lakkoofsa 6 qabu galchi, fkn #8c5e24.",
      );
    }
    if (!HEX_COLOR_RE.test(state.secondaryColor.trim())) {
      errors.secondaryColor = t(
        "Enter a 6-digit hex color, e.g. #7a2e2e.",
        "ባለ 6 አሃዝ የሄክስ ቀለም ያስገቡ፣ ለምሳሌ #7a2e2e።",
        "Halluu hex lakkoofsa 6 qabu galchi, fkn #7a2e2e.",
      );
    }
    const tax = Number(state.taxRate);
    if (
      !state.taxRate.trim() ||
      !Number.isFinite(tax) ||
      tax < 0 ||
      tax > 100
    ) {
      errors.taxRate = t(
        "Enter a VAT rate between 0 and 100.",
        "ከ0 እስከ 100 ያለ የቫት መጠን ያስገቡ።",
        "Reetii VAT 0 fi 100 gidduu jiru galchi.",
      );
    }
    return errors;
  };

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ["adminSettings"] });
    queryClient.invalidateQueries({ queryKey: ["adminDashboard"] });
    queryClient.invalidateQueries({ queryKey: ["adminBranches"] });
    void refreshBranches();
  };

  const update = <K extends keyof SettingsFormState>(
    key: K,
    value: SettingsFormState[K],
  ) => {
    setForm((prev) => {
      if (!prev) return prev;
      const next = { ...prev, [key]: value };
      formRef.current = next;
      return next;
    });
    setStatus(null);
    setFieldErrors((prev) => {
      const field = String(key);
      if (!(field in prev)) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  };

  const saveMutation = useMutation({
    mutationFn: () => {
      const current = formRef.current;
      if (!current) {
        throw new Error(
          t(
            "No settings loaded.",
            "ምንም ቅንብር አልተጫነም።",
            "Qindaa'inni hin fe'amne.",
          ),
        );
      }
      const socialLinks = buildSocialLinks(
        current,
        socialLinksRef.current,
      );

      const payload: SettingsInput = {
        name: current.name.trim(),
        nameAm: current.nameAm.trim(),
        nameOm: current.nameOm.trim(),
        tin: current.tin.trim(),
        description: current.description.trim(),
        address: current.address.trim(),
        phone: current.phone.trim(),
        email: current.email.trim(),
        websiteUrl: current.websiteUrl.trim(),
        operatingHours: current.operatingHours.trim(),
        taxRate: Number(current.taxRate),
        isOpen: current.isOpen,
        isAcceptingOrders: current.isAcceptingOrders,
        settings: {
          primaryColor: current.primaryColor.trim(),
          secondaryColor: current.secondaryColor.trim(),
          printProfile: {
            paperWidth: Number(current.printPaperWidth) || 80,
            headerText: current.printHeaderText.trim() || undefined,
            footerText: current.printFooterText.trim() || undefined,
            showLogo: current.printShowLogo,
            itemNameLanguage: current.printItemLanguage,
          },
        },
        openingHours: current.openingHours,
        socialLinks,
        paymentAccounts: current.paymentAccounts
          .filter((a) => a.accountName.trim() && a.accountNumber.trim())
          .map((a) => ({
            provider: a.provider,
            accountName: a.accountName.trim(),
            accountNumber: a.accountNumber.trim(),
            isDefault: Boolean(a.isDefault),
            instructions: a.instructions?.trim() || undefined,
          })),
        deliveryEnabled: current.deliveryEnabled,
        deliveryHours: current.deliveryHours.trim(),
        telegramGroupId: current.telegramGroupId.trim(),
        deliveryZones: current.deliveryZones
          .filter((z) => z.name.trim())
          .map((z) => ({
            name: z.name.trim(),
            fee: Number(z.fee) || 0,
            minOrder: Number(z.minOrder) || 0,
            isActive: z.isActive,
          })),
      };
      return adminApi.updateSettings(payload);
    },
    onSuccess: (updated) => {
      if (updated?.socialLinks) socialLinksRef.current = updated.socialLinks;
      const current = formRef.current;
      const savedJson = current ? JSON.stringify(current) : null;
      if (savedJson) {
        baselineRef.current = savedJson;
        setBaseline(savedJson);
      }
      resyncAfterSaveRef.current = true;
      invalidate();
      setStatus({
        type: "success",
        text: t(
          "Settings saved.",
          "ቅንብሮች ተቀምጠዋል።",
          "Qindaa'inni olkaa'ameera.",
        ),
      });
      toast({
        title: t(
          "Settings saved",
          "ቅንብሮች ተቀምጠዋል",
          "Qindaa'inni olkaa'ameera",
        ),
        type: "success",
      });
    },
    onError: (error) => {
      console.error("Failed to save settings", error);
      setStatus({
        type: "error",
        text: t(
          "Could not save settings. Please check your connection and try again.",
          "ቅንብሮቹን ማስቀመጥ አልተቻለም። እባክዎ ግንኙነትዎን ያረጋግጡ እና እንደገና ይሞክሩ።",
          "Qindaa'ina olkaawuu hin dandeenye. Maaloo wal qunnamtii keessan mirkaneessaa irra deebi'ii yaalaa.",
        ),
      });
      toast({
        title: t(
          "Could not save settings",
          "ቅንብሮቹን ማስቀመጥ አልተቻለም",
          "Qindaa'ina olkaawuu hin dandeenye",
        ),
        description: tryAgainMessage,
        type: "error",
      });
    },
  });

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!form || saveMutation.isPending) return;
    const errors = validateForm(form);
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) {
      setStatus({
        type: "error",
        text: t(
          "Please fix the highlighted fields before saving.",
          "ከማስቀመጥ በፊት የተመለከቱትን መስኮች ያስተካክሉ።",
          "Olkaa'uu dura dirreewwan mallattoo qaban sirreessi.",
        ),
      });
      const firstField = FIELD_FOCUS_ORDER.find((field) => errors[field]);
      if (firstField) {
        document.getElementById(FIELD_ELEMENT_IDS[firstField])?.focus();
      }
      return;
    }
    saveMutation.mutate();
  };

  const uploadLogoMutation = useMutation({
    mutationFn: (file: File) => adminApi.uploadLogo(file),
    onSuccess: () => {
      invalidate();
      toast({ title: t("Logo updated", "አርማ ተሻሽሏል", "Mallattoon haaromfameera"), type: "success" });
    },
    onError: (error) => {
      console.error("Failed to upload logo", error);
      toast({
        title: t("Could not upload logo", "አርማ መጫን አልተቻለም", "Mallattoo fe'uu hin dandeenye"),
        description: tryAgainMessage,
        type: "error",
      });
    },
  });

  const deleteLogoMutation = useMutation({
    mutationFn: () => adminApi.deleteLogo(),
    onSuccess: () => {
      invalidate();
      toast({ title: t("Logo removed", "አርማ ተወግዷል", "Mallattoon haqameera"), type: "success" });
    },
    onError: (error) => {
      console.error("Failed to remove logo", error);
      toast({
        title: t("Could not remove logo", "አርማውን ማስወገድ አልተቻለም", "Mallattoo haquu hin dandeenye"),
        description: tryAgainMessage,
        type: "error",
      });
    },
  });

  const uploadBannerMutation = useMutation({
    mutationFn: (file: File) => adminApi.uploadBanner(file),
    onSuccess: () => {
      invalidate();
      toast({ title: t("Banner updated", "ባነር ተሻሽሏል", "Baaneeriin haaromfameera"), type: "success" });
    },
    onError: (error) => {
      console.error("Failed to upload banner", error);
      toast({
        title: t("Could not upload banner", "ባነር መጫን አልተቻለም", "Baaneerii fe'uu hin dandeenye"),
        description: tryAgainMessage,
        type: "error",
      });
    },
  });

  const deleteBannerMutation = useMutation({
    mutationFn: () => adminApi.deleteBanner(),
    onSuccess: () => {
      invalidate();
      toast({ title: t("Banner removed", "ባነር ተወግዷል", "Baaneeriin haqameera"), type: "success" });
    },
    onError: (error) => {
      console.error("Failed to remove banner", error);
      toast({
        title: t("Could not remove banner", "ባነሩን ማስወገድ አልተቻለም", "Baaneerii haquu hin dandeenye"),
        description: tryAgainMessage,
        type: "error",
      });
    },
  });

  const [cropFile, setCropFile] = useState<File | null>(null);
  const [cropTarget, setCropTarget] = useState<CropTarget | null>(null);
  const [cropTransform, setCropTransform] = useState<CropTransform>(
    DEFAULT_CROP_TRANSFORM,
  );
  const [cropProcessing, setCropProcessing] = useState(false);

  const openCrop = (file: File, target: CropTarget) => {
    setCropFile(file);
    setCropTarget(target);
    setCropTransform({
      ...DEFAULT_CROP_TRANSFORM,
      aspect: target === "logo" ? "1:1" : "16:9",
    });
    setCropProcessing(false);
  };

  const cancelCrop = () => {
    if (cropProcessing) return;
    setCropFile(null);
    setCropTarget(null);
    setCropTransform(DEFAULT_CROP_TRANSFORM);
  };

  const handleCropConfirm = async () => {
    if (!cropFile || !cropTarget) return;
    setCropProcessing(true);
    let cropped: File;
    try {
      cropped = await createCroppedImageFile(
        cropFile,
        cropTransform,
        cropTarget === "logo" ? 1024 : 1920,
      );
    } catch (error) {
      console.error("Failed to crop image", error);
      setCropProcessing(false);
      toast({
        title: t(
          "Could not prepare image",
          "ምስሉን ማዘጋጀት አልተቻለም",
          "Suuraa qopheessuu hin dandeenye",
        ),
        description: t(
          "Try another image file.",
          "ሌላ የምስል ፋይል ይሞክሩ።",
          "Faayilii suuraa biraa yaali.",
        ),
        type: "error",
      });
      return;
    }
    const target = cropTarget;
    setCropFile(null);
    setCropTarget(null);
    setCropTransform(DEFAULT_CROP_TRANSFORM);
    setCropProcessing(false);
    if (target === "logo") uploadLogoMutation.mutate(cropped);
    else uploadBannerMutation.mutate(cropped);
  };

  const imageBusy =
    uploadLogoMutation.isPending ||
    deleteLogoMutation.isPending ||
    uploadBannerMutation.isPending ||
    deleteBannerMutation.isPending ||
    cropProcessing;

  const logoUrl = data?.settings?.logoUrl ?? null;
  const bannerUrl = data?.bannerUrl ?? data?.settings?.bannerUrl ?? null;

  /* ─── Payment account helpers ─────────────────────────────────────── */

  const addAccount = () => {
    if (!form) return;
    update("paymentAccounts", [
      ...form.paymentAccounts,
      {
        provider: "TELEBIRR",
        accountName: "",
        accountNumber: "",
        isDefault: form.paymentAccounts.length === 0,
        instructions: "",
      },
    ]);
  };

  const updateAccount = (index: number, patch: Partial<PaymentAccount>) => {
    if (!form) return;
    update(
      "paymentAccounts",
      form.paymentAccounts.map((account, i) =>
        i === index ? { ...account, ...patch } : account,
      ),
    );
  };

  const setDefaultAccount = (index: number) => {
    if (!form) return;
    update(
      "paymentAccounts",
      form.paymentAccounts.map((account, i) => ({
        ...account,
        isDefault: i === index,
      })),
    );
  };

  const removeAccount = (index: number) => {
    if (!form) return;
    const next = form.paymentAccounts.filter((_, i) => i !== index);
    if (next.length > 0 && !next.some((a) => a.isDefault)) {
      next[0] = { ...next[0], isDefault: true };
    }
    update("paymentAccounts", next);
  };

  /* ─── Delivery zones helpers ──────────────────────────────────────── */

  const addZone = () => {
    if (!form) return;
    update("deliveryZones", [
      ...form.deliveryZones,
      { name: "", fee: 0, minOrder: 0, isActive: true },
    ]);
  };

  const updateZone = (index: number, patch: Partial<DeliveryZone>) => {
    if (!form) return;
    update(
      "deliveryZones",
      form.deliveryZones.map((zone, i) =>
        i === index ? { ...zone, ...patch } : zone,
      ),
    );
  };

  const removeZone = (index: number) => {
    if (!form) return;
    update(
      "deliveryZones",
      form.deliveryZones.filter((_, i) => i !== index),
    );
  };

  /* ─── Opening hours helpers ───────────────────────────────────────── */

  const updateDay = (dayOfWeek: number, patch: Partial<OpeningHour>) => {
    if (!form) return;
    update(
      "openingHours",
      form.openingHours.map((day) =>
        day.dayOfWeek === dayOfWeek ? { ...day, ...patch } : day,
      ),
    );
  };

  /* ─── No branch selected ──────────────────────────────────────────── */

  if (!branchId) {
    return (
      <div className="space-y-5">
        <div>
          <h1 className="text-2xl font-bold text-on-surface tracking-tight">
            {t("Settings", "ቅንብሮች", "Qindaa'ina")}
          </h1>
          <p className="text-xs text-on-surface-muted font-medium mt-1">
            {t("Branch profile, branding, payment accounts and delivery.", "የቅርንጫፍ መገለጫ፣ ብራንዲንግ፣ የክፍያ መለያዎች እና ማድረስ።", "Profaayilii damee, brandii, herrega kaffaltii fi geessuu.")}
          </p>
        </div>

        <div className="rounded-2xl border border-outline-variant/40 bg-surface-container-lowest">
          <EmptyState
            icon={<SettingsIcon className="w-7 h-7" />}
            title={t("Select a branch to edit its settings", "ቅንብሮቹን ለማርትዕ ቅርንጫፍ ይምረጡ", "Qindaa'ina isaa gulaaluuf damee filadhu")}
            description={t("Settings are stored per branch. Pick one below or use the branch switcher.", "ቅንብሮች በቅርንጫፍ ይከማቻሉ። ከታች አንዱን ይምረጡ ወይም የቅርንጫፍ መቀየሪያውን ይጠቀሙ።", "Qindaa'inni dameedhaan kuufama. Jalaa tokko filadhu ykn jijjiirraa damee fayyadami.")}
            className="pb-4"
          />
          {branches.length > 0 && (
            <div className="flex flex-wrap justify-center gap-2 px-5 pb-8">
              {branches.map((branch) => (
                <button
                  key={branch.id}
                  type="button"
                  onClick={() => setSelectedBranch(branch.id)}
                  className="inline-flex min-h-11 items-center gap-2 px-3.5 py-2 rounded-xl border border-outline-variant/50 bg-surface-container-lowest text-xs font-semibold text-on-surface transition-colors hover:border-primary/40 hover:bg-surface-container"
                >
                  <Building2 className="w-3.5 h-3.5 text-primary" aria-hidden="true" />
                  {t(branch.name, branch.nameAm, branch.nameOm)}
                </button>
              ))}
            </div>
          )}
        </div>

        <DevicePreferencesSection />
      </div>
    );
  }

  if (isLoading || (!form && !isError)) {
    return (
      <div className="flex items-center justify-center py-24">
        <LoadingSpinner size="lg" label={t("Loading settings…", "ቅንብሮችን በመጫን ላይ…", "Qindaa'ina fe'aa jira…")} />
      </div>
    );
  }

  if (isError || !form) {
    return (
      <ErrorState
        title={t("Failed to load settings", "ቅንብሮችን መጫን አልተሳካም", "Qindaa'ina fe'uu hin milkoofne")}
        onRetry={() => refetch()}
      />
    );
  }

  const previewTaxRate = Number(form.taxRate) || 15;
  const previewSubtotal = 500;
  const previewDeliveryFee = 50;
  const previewTotal = previewSubtotal + previewDeliveryFee;
  const previewVat =
    Math.round(
      ((previewTotal * previewTaxRate) / (100 + previewTaxRate)) * 100,
    ) / 100;
  const receiptPreview: ReceiptOrderView = {
    orderNumber: "1042",
    createdAt: new Date(),
    orderType: "DINE_IN",
    tableNumber: 7,
    customerName: "Selam Tesfaye",
    customerPhone: "+251 911 000 000",
    status: "PAID",
    paymentStatus: "PAID",
    items: [
      {
        id: "preview-1",
        name: "Signature Coffee",
        nameAm: "ልዩ ቡና",
        nameOm: "Buna Addaa",
        quantity: 1,
        subtotal: 350,
        selectedOptions: [
          {
            optionName: "Large",
            optionNameAm: "ትልቅ",
            optionNameOm: "Guddaa",
          },
        ],
      },
      {
        id: "preview-2",
        name: "Honey Cake",
        nameAm: "የማር ኬክ",
        nameOm: "Keekii Dammaa",
        quantity: 2,
        subtotal: 150,
      },
    ],
    subtotal: previewSubtotal,
    deliveryFee: previewDeliveryFee,
    net: Math.round((previewTotal - previewVat) * 100) / 100,
    vat: previewVat,
    taxRate: previewTaxRate,
    total: previewTotal,
    branch: {
      name: form.name.trim() || "Luxury Cafe",
      nameAm: form.nameAm.trim() || undefined,
      nameOm: form.nameOm.trim() || undefined,
      address: form.address.trim() || undefined,
      phone: form.phone.trim() || undefined,
      tin: form.tin.trim() || undefined,
      logoUrl,
      taxRate: previewTaxRate,
      printProfile: {
        paperWidth: form.printPaperWidth === "58" ? 58 : 80,
        headerText: form.printHeaderText.trim() || undefined,
        footerText: form.printFooterText.trim() || undefined,
        showLogo: form.printShowLogo,
        itemNameLanguage: form.printItemLanguage,
      },
    },
  };

  const safePrimaryColor = HEX_COLOR_RE.test(form.primaryColor.trim())
    ? form.primaryColor.trim()
    : WARM_PRIMARY;
  const safeSecondaryColor = HEX_COLOR_RE.test(form.secondaryColor.trim())
    ? form.secondaryColor.trim()
    : WARM_SECONDARY;

  return (
    <div className="space-y-6">
      <form
        id="settings-form"
        noValidate
        onSubmit={handleSubmit}
        className="space-y-6"
      >
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-2xl font-bold text-on-surface tracking-tight">
              {t("Settings", "ቅንብሮች", "Qindaa'ina")}
            </h1>
            <p className="text-xs text-on-surface-muted font-medium mt-1">
              {selectedBranch
                ? t(
                    selectedBranch.name,
                    selectedBranch.nameAm,
                    selectedBranch.nameOm,
                  )
                : ""}{" "}
              ·{" "}
              {t("Branch profile, branding, payment accounts and delivery.", "የቅርንጫፍ መገለጫ፣ ብራንዲንግ፣ የክፍያ መለያዎች እና ማድረስ።", "Profaayilii damee, brandii, herrega kaffaltii fi geessuu.")}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {isDirty && (
              <span
                role="status"
                className="inline-flex h-8 items-center gap-1.5 rounded-full border border-warning/30 bg-warning-container px-3 text-[11px] font-semibold text-on-warning-container"
              >
                <span
                  className="h-1.5 w-1.5 rounded-full bg-warning"
                  aria-hidden="true"
                />
                {t("Unsaved changes", "ያልተቀመጡ ለውጦች", "Jijjiirama hin olkaa'amne")}
              </span>
            )}
            <Button
              type="submit"
              loading={saveMutation.isPending}
              icon={<Save className="w-4 h-4" />}
            >
              {t("Save Settings", "ቅንብሮችን አስቀምጥ", "Qindaa'ina Olkaa'i")}
            </Button>
          </div>
        </div>

        {status && (
          <div
            role={status.type === "error" ? "alert" : "status"}
            className={`flex items-start gap-2 rounded-xl border px-4 py-3 text-xs font-semibold ${
              status.type === "success"
                ? "border-success/30 bg-success-container text-on-success-container"
                : "border-danger/30 bg-danger-container text-on-danger-container"
            }`}
          >
            {status.type === "success" ? (
              <Check className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            ) : (
              <AlertCircle
                className="mt-0.5 h-4 w-4 shrink-0"
                aria-hidden="true"
              />
            )}
            <span>{status.text}</span>
          </div>
        )}

        <nav
          aria-label={t("Settings sections", "የቅንብሮች ክፍሎች", "Kutaalee qindaa'inaa")}
          className="sticky top-16 z-20 -mx-4 border-y border-outline-variant/40 bg-surface/95 px-4 py-2 backdrop-blur-md md:-mx-8 md:px-8"
        >
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {SETTINGS_SECTIONS.map((section) => {
              const Icon = section.icon;
              return (
                <a
                  key={section.id}
                  href={`#${section.id}`}
                  className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-full border border-outline-variant/60 bg-surface-container-lowest px-3 text-[11px] font-semibold text-on-surface-muted transition-colors hover:border-primary/40 hover:bg-surface-container hover:text-on-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30"
                >
                  <Icon className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                  {t(...section.label)}
                </a>
              );
            })}
          </div>
        </nav>

        {/* ─── Basic info ─────────────────────────────────────────────── */}
        <section
          id="basic-info"
          className="scroll-mt-36 rounded-2xl border border-outline-variant/40 bg-surface-container-lowest shadow-xs"
        >
        <div className="flex items-center gap-2 px-5 py-4 border-b border-outline-variant/40">
          <Store className="w-4 h-4 text-on-surface-faint" />
          <h2 className="text-sm font-bold text-on-surface">
            {t("Basic Information", "መሠረታዊ መረጃ", "Odeeffannoo Bu'uuraa")}
          </h2>
        </div>
        <div className="p-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="set-name" className="block text-xs font-semibold text-on-surface mb-1">
              {t("Branch name", "የቅርንጫፍ ስም", "Maqaa Damee")} *
            </label>
            <input
              id="set-name"
              value={form.name}
              onChange={(e) => update("name", e.target.value)}
              aria-invalid={Boolean(fieldErrors.name)}
              aria-describedby={fieldErrors.name ? "set-name-error" : undefined}
              className={`w-full rounded-xl border bg-surface-container-lowest min-h-11 px-3 py-2 text-sm text-on-surface focus:outline-none ${
                fieldErrors.name
                  ? "border-danger focus:border-danger"
                  : "border-outline-variant/60 focus:border-primary"
              }`}
            />
            {fieldErrors.name && (
              <p id="set-name-error" role="alert" className="mt-1 text-[11px] font-medium text-danger">
                {fieldErrors.name}
              </p>
            )}
          </div>
          <div>
            <label htmlFor="set-name-am" className="block text-xs font-semibold text-on-surface mb-1">
              {t("Amharic name", "የአማርኛ ስም", "Maqaa Amaariffaa")}
            </label>
            <input
              id="set-name-am"
              value={form.nameAm}
              onChange={(e) => update("nameAm", e.target.value)}
              className="w-full rounded-xl border border-outline-variant/60 bg-surface-container-lowest min-h-11 px-3 py-2 text-sm text-on-surface focus:border-primary focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="set-name-om" className="block text-xs font-semibold text-on-surface mb-1">
              {t("Afaan Oromoo name", "የኦሮምኛ ስም", "Maqaa Afaan Oromoo")}
            </label>
            <input
              id="set-name-om"
              value={form.nameOm}
              onChange={(e) => update("nameOm", e.target.value)}
              className="w-full rounded-xl border border-outline-variant/60 bg-surface-container-lowest min-h-11 px-3 py-2 text-sm text-on-surface focus:border-primary focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="set-tin" className="block text-xs font-semibold text-on-surface mb-1">
              {t("TIN (optional, printed on receipts)", "የቲን ቁጥር (አማራጭ፣ በደረሰኝ ላይ ይታተማል)", "Lakkoofsa TIN (filannoo, nagahee irratti maxxanfama)")}
            </label>
            <input
              id="set-tin"
              value={form.tin}
              onChange={(e) => update("tin", e.target.value)}
              className="w-full rounded-xl border border-outline-variant/60 bg-surface-container-lowest min-h-11 px-3 py-2 text-sm text-on-surface focus:border-primary focus:outline-none"
            />
          </div>
          <div className="sm:col-span-2">
            <label htmlFor="set-desc" className="block text-xs font-semibold text-on-surface mb-1">
              {t("Description", "መግለጫ", "Ibsa")}
            </label>
            <textarea
              id="set-desc"
              rows={2}
              value={form.description}
              onChange={(e) => update("description", e.target.value)}
              className="w-full rounded-xl border border-outline-variant/60 bg-surface-container-lowest min-h-11 px-3 py-2 text-sm text-on-surface focus:border-primary focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="set-address" className="block text-xs font-semibold text-on-surface mb-1">
              {t("Address", "አድራሻ", "Teessoo")}
            </label>
            <input
              id="set-address"
              value={form.address}
              onChange={(e) => update("address", e.target.value)}
              className="w-full rounded-xl border border-outline-variant/60 bg-surface-container-lowest min-h-11 px-3 py-2 text-sm text-on-surface focus:border-primary focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="set-phone" className="block text-xs font-semibold text-on-surface mb-1">
              {t("Phone", "ስልክ", "Bilbila")}
            </label>
            <input
              id="set-phone"
              value={form.phone}
              onChange={(e) => update("phone", e.target.value)}
              className="w-full rounded-xl border border-outline-variant/60 bg-surface-container-lowest min-h-11 px-3 py-2 text-sm text-on-surface focus:border-primary focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="set-email" className="block text-xs font-semibold text-on-surface mb-1">
              {t("Email", "ኢሜይል", "Imeelii")}
            </label>
            <input
              id="set-email"
              type="email"
              value={form.email}
              onChange={(e) => update("email", e.target.value)}
              aria-invalid={Boolean(fieldErrors.email)}
              aria-describedby={fieldErrors.email ? "set-email-error" : undefined}
              className={`w-full rounded-xl border bg-surface-container-lowest min-h-11 px-3 py-2 text-sm text-on-surface focus:outline-none ${
                fieldErrors.email
                  ? "border-danger focus:border-danger"
                  : "border-outline-variant/60 focus:border-primary"
              }`}
            />
            {fieldErrors.email && (
              <p id="set-email-error" role="alert" className="mt-1 text-[11px] font-medium text-danger">
                {fieldErrors.email}
              </p>
            )}
          </div>
          <div>
            <label htmlFor="set-website" className="block text-xs font-semibold text-on-surface mb-1">
              {t("Website URL", "የድር ጣቢያ አድራሻ", "URL Marsariitii")}
            </label>
            <input
              id="set-website"
              type="url"
              value={form.websiteUrl}
              onChange={(e) => update("websiteUrl", e.target.value)}
              aria-invalid={Boolean(fieldErrors.websiteUrl)}
              aria-describedby={fieldErrors.websiteUrl ? "set-website-error" : undefined}
              className={`w-full rounded-xl border bg-surface-container-lowest min-h-11 px-3 py-2 text-sm text-on-surface focus:outline-none ${
                fieldErrors.websiteUrl
                  ? "border-danger focus:border-danger"
                  : "border-outline-variant/60 focus:border-primary"
              }`}
            />
            {fieldErrors.websiteUrl && (
              <p id="set-website-error" role="alert" className="mt-1 text-[11px] font-medium text-danger">
                {fieldErrors.websiteUrl}
              </p>
            )}
          </div>
          <div>
            <label htmlFor="set-hours" className="block text-xs font-semibold text-on-surface mb-1">
              {t("Operating hours (display text)", "የሥራ ሰዓቶች (ለማሳያ ጽሑፍ)", "Sa'aatii hojii (barruu agarsiisaa)")}
            </label>
            <input
              id="set-hours"
              value={form.operatingHours}
              onChange={(e) => update("operatingHours", e.target.value)}
              placeholder={t("e.g. Mon–Sun · 7:00 – 22:00", "ለምሳሌ ሰኞ–እሁድ · 7:00 – 22:00", "fkn Wiixata–Dilbata · 7:00 – 22:00")}
              className="w-full rounded-xl border border-outline-variant/60 bg-surface-container-lowest min-h-11 px-3 py-2 text-sm text-on-surface focus:border-primary focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="set-tax" className="block text-xs font-semibold text-on-surface mb-1">
              {t("VAT rate (%)", "የቫት መጠን (%)", "Reetii VAT (%)")}
            </label>
            <input
              id="set-tax"
              type="number"
              min={0}
              max={100}
              step="0.1"
              value={form.taxRate}
              onChange={(e) => update("taxRate", e.target.value)}
              aria-invalid={Boolean(fieldErrors.taxRate)}
              aria-describedby={fieldErrors.taxRate ? "set-tax-error" : undefined}
              className={`w-full rounded-xl border bg-surface-container-lowest min-h-11 px-3 py-2 text-sm text-on-surface focus:outline-none ${
                fieldErrors.taxRate
                  ? "border-danger focus:border-danger"
                  : "border-outline-variant/60 focus:border-primary"
              }`}
            />
            {fieldErrors.taxRate && (
              <p id="set-tax-error" role="alert" className="mt-1 text-[11px] font-medium text-danger">
                {fieldErrors.taxRate}
              </p>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-5 sm:col-span-2">
            <label className="flex items-center gap-2 text-xs font-semibold text-on-surface">
              <input
                type="checkbox"
                checked={form.isOpen}
                onChange={(e) => update("isOpen", e.target.checked)}
                className="rounded border-outline-variant"
              />
              {t("Branch is open", "ቅርንጫፉ ክፍት ነው", "Dameen banaa jira")}
            </label>
            <label className="flex items-center gap-2 text-xs font-semibold text-on-surface">
              <input
                type="checkbox"
                checked={form.isAcceptingOrders}
                onChange={(e) => update("isAcceptingOrders", e.target.checked)}
                className="rounded border-outline-variant"
              />
              {t("Accepting new orders", "አዲስ ትዕዛዞችን በመቀበል ላይ", "Ajajawwan haaraa fudhachaa jira")}
            </label>
          </div>
        </div>
      </section>

        {/* ─── Branding ──────────────────────────────────────────────── */}
        <section
          id="branding"
          className="scroll-mt-36 rounded-2xl border border-outline-variant/40 bg-surface-container-lowest shadow-xs"
        >
        <div className="flex items-center gap-2 px-5 py-4 border-b border-outline-variant/40">
          <ImageIcon className="w-4 h-4 text-on-surface-faint" />
          <h2 className="text-sm font-bold text-on-surface">
            {t("Branding", "ብራንዲንግ", "Brandii")}
          </h2>
        </div>
        <div className="p-5 space-y-5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="set-primary" className="block text-xs font-semibold text-on-surface mb-1">
                {t("Primary color", "ዋና ቀለም", "Halluu Ijoo")}
              </label>
              <div className="flex items-center gap-2">
                <input
                  id="set-primary"
                  type="color"
                  value={safePrimaryColor}
                  aria-label={t("Primary color picker", "የዋና ቀለም መምረጫ", "Filannoo halluu ijoo")}
                  onChange={(e) => update("primaryColor", e.target.value)}
                  className="h-11 w-14 cursor-pointer rounded-lg border border-outline-variant/60 bg-surface-container-lowest"
                />
                <input
                  id="set-primary-hex"
                  value={form.primaryColor}
                  onChange={(e) => update("primaryColor", e.target.value)}
                  aria-label={t("Primary color hex value", "የዋና ቀለም ሄክስ እሴት", "Gatii hex halluu ijoo")}
                  aria-invalid={Boolean(fieldErrors.primaryColor)}
                  aria-describedby={fieldErrors.primaryColor ? "set-primary-error" : undefined}
                  className={`flex-1 rounded-xl border bg-surface-container-lowest min-h-11 px-3 py-2 font-mono text-sm text-on-surface focus:outline-none ${
                    fieldErrors.primaryColor
                      ? "border-danger focus:border-danger"
                      : "border-outline-variant/60 focus:border-primary"
                  }`}
                />
              </div>
              {fieldErrors.primaryColor && (
                <p id="set-primary-error" role="alert" className="mt-1 text-[11px] font-medium text-danger">
                  {fieldErrors.primaryColor}
                </p>
              )}
            </div>
            <div>
              <label htmlFor="set-secondary" className="block text-xs font-semibold text-on-surface mb-1">
                {t("Secondary color", "ሁለተኛ ቀለም", "Halluu Lammaffaa")}
              </label>
              <div className="flex items-center gap-2">
                <input
                  id="set-secondary"
                  type="color"
                  value={safeSecondaryColor}
                  aria-label={t("Secondary color picker", "የሁለተኛ ቀለም መምረጫ", "Filannoo halluu lammaffaa")}
                  onChange={(e) => update("secondaryColor", e.target.value)}
                  className="h-11 w-14 cursor-pointer rounded-lg border border-outline-variant/60 bg-surface-container-lowest"
                />
                <input
                  id="set-secondary-hex"
                  value={form.secondaryColor}
                  onChange={(e) => update("secondaryColor", e.target.value)}
                  aria-label={t("Secondary color hex value", "የሁለተኛ ቀለም ሄክስ እሴት", "Gatii hex halluu lammaffaa")}
                  aria-invalid={Boolean(fieldErrors.secondaryColor)}
                  aria-describedby={fieldErrors.secondaryColor ? "set-secondary-error" : undefined}
                  className={`flex-1 rounded-xl border bg-surface-container-lowest min-h-11 px-3 py-2 font-mono text-sm text-on-surface focus:outline-none ${
                    fieldErrors.secondaryColor
                      ? "border-danger focus:border-danger"
                      : "border-outline-variant/60 focus:border-primary"
                  }`}
                />
              </div>
              {fieldErrors.secondaryColor && (
                <p id="set-secondary-error" role="alert" className="mt-1 text-[11px] font-medium text-danger">
                  {fieldErrors.secondaryColor}
                </p>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Logo */}
            <div className="rounded-xl border border-outline-variant/50 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <p className="text-xs font-bold text-on-surface">{t("Logo", "አርማ", "Mallattoo")}</p>
                <div className="flex items-center gap-1.5">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    className="min-h-11"
                    icon={<Upload className="w-3.5 h-3.5" />}
                    disabled={imageBusy}
                    onClick={() => logoInputRef.current?.click()}
                  >
                    {logoUrl ? t("Replace", "ተካ", "Bakka Buusi") : t("Upload", "ጫን", "Fe'i")}
                  </Button>
                  {logoUrl && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="min-h-11 text-danger"
                      icon={<Trash2 className="w-3.5 h-3.5" />}
                      disabled={imageBusy}
                      onClick={() => deleteLogoMutation.mutate()}
                    >
                      {t("Remove", "አስወግድ", "Haqi")}
                    </Button>
                  )}
                </div>
                <input
                  ref={logoInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    e.target.value = "";
                    if (file) openCrop(file, "logo");
                  }}
                />
              </div>
              <div className="w-24 h-24 rounded-xl bg-surface-container border border-outline-variant/40 flex items-center justify-center overflow-hidden">
                {logoUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={logoUrl} alt={t("Logo", "አርማ", "Mallattoo")} className="w-full h-full object-contain" />
                ) : (
                  <ImageIcon className="w-6 h-6 text-on-surface-faint" />
                )}
              </div>
              <p className="text-[11px] leading-relaxed text-on-surface-muted">
                {t(
                  "Square crop — shown in the menu header and receipts.",
                  "ካሬ ቅርጽ — በምናሌ አርዕስት እና በደረሰኞች ላይ ይታያል።",
                  "Boca iskuweerii — mata duree menyuu fi nagaheewwan irratti mul'ata.",
                )}
              </p>
            </div>

            {/* Banner */}
            <div className="rounded-xl border border-outline-variant/50 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <p className="text-xs font-bold text-on-surface">{t("Banner", "ባነር", "Baaneerii")}</p>
                <div className="flex items-center gap-1.5">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    className="min-h-11"
                    icon={<Upload className="w-3.5 h-3.5" />}
                    disabled={imageBusy}
                    onClick={() => bannerInputRef.current?.click()}
                  >
                    {bannerUrl ? t("Replace", "ተካ", "Bakka Buusi") : t("Upload", "ጫን", "Fe'i")}
                  </Button>
                  {bannerUrl && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="min-h-11 text-danger"
                      icon={<Trash2 className="w-3.5 h-3.5" />}
                      disabled={imageBusy}
                      onClick={() => deleteBannerMutation.mutate()}
                    >
                      {t("Remove", "አስወግድ", "Haqi")}
                    </Button>
                  )}
                </div>
                <input
                  ref={bannerInputRef}
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    e.target.value = "";
                    if (file) openCrop(file, "banner");
                  }}
                />
              </div>
              <div className="w-full aspect-[16/6] rounded-xl bg-surface-container border border-outline-variant/40 flex items-center justify-center overflow-hidden">
                {bannerUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={bannerUrl} alt={t("Banner", "ባነር", "Baaneerii")} className="w-full h-full object-cover" />
                ) : (
                  <ImageIcon className="w-6 h-6 text-on-surface-faint" />
                )}
              </div>
              <p className="text-[11px] leading-relaxed text-on-surface-muted">
                {t(
                  "Wide crop — shown at the top of the customer menu.",
                  "ሰፊ ቅርጽ — በደንበኛው ምናሌ አናት ላይ ይታያል።",
                  "Boca bal'aa — mata menyuu maamilaa irratti mul'ata.",
                )}
              </p>
            </div>
          </div>

          <div className="space-y-3">
            <div>
              <p className="text-xs font-bold text-on-surface">
                {t("Social links", "ማህበራዊ አውታረ መረቦች", "Liinkii hawaasaa")}
              </p>
              <p className="mt-0.5 text-[11px] text-on-surface-muted">
                {t(
                  "Shown in the customer drawer and menu footer. Leave a field empty to hide that link.",
                  "በደንበኛው መንቀሳቀሻ እና በምናሌ ታችኛው ክፍል ይታያሉ። አንድን መስክ ባዶ ካወቁት አውታሩ ይደበቃል።",
                  "Drawer maamilaa fi jala menyuu irratti mul'atu. Liinkii dhoksuuf dirree duwwaa dhiisi.",
                )}
              </p>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {SOCIAL_FIELDS.map((field) => {
              const error = fieldErrors[field.key];
              return (
                <div key={field.key}>
                  <label
                    htmlFor={field.id}
                    className="mb-1 block text-xs font-semibold text-on-surface"
                  >
                    {t(...field.label)}
                  </label>
                  <input
                    id={field.id}
                    type="url"
                    value={form[field.key]}
                    onChange={(e) => update(field.key, e.target.value)}
                    aria-invalid={Boolean(error)}
                    aria-describedby={error ? `${field.id}-error` : undefined}
                    className={`w-full rounded-xl border bg-surface-container-lowest min-h-11 px-3 py-2 text-sm text-on-surface focus:outline-none ${
                      error
                        ? "border-danger focus:border-danger"
                        : "border-outline-variant/60 focus:border-primary"
                    }`}
                  />
                  {error && (
                    <p
                      id={`${field.id}-error`}
                      role="alert"
                      className="mt-1 text-[11px] font-medium text-danger"
                    >
                      {error}
                    </p>
                  )}
                </div>
              );
            })}
            </div>
          </div>
        </div>
      </section>

        <DevicePreferencesSection />

        {/* ─── Receipt printing ─────────────────────────────────────── */}
        <section
          id="receipt-printing"
          className="scroll-mt-36 rounded-2xl border border-outline-variant/40 bg-surface-container-lowest shadow-xs"
        >
        <div className="flex items-center gap-2 px-5 py-4 border-b border-outline-variant/40">
          <SettingsIcon className="w-4 h-4 text-on-surface-faint" />
          <div>
            <h2 className="text-sm font-bold text-on-surface">
              {t("Receipt Printing", "የደረሰኝ ህትመት", "Maxxansuu Nagahee")}
            </h2>
            <p className="text-[11px] text-on-surface-muted mt-0.5">
              {t(
                "Shown on the customer's printable thermal receipt, including VAT breakdown and branch TIN.",
                "በደንበኛው ሊታተም በሚችለው የሙቀት ደረሰኝ ላይ ይታያል፣ የቫት ዝርዝር እና የቅርንጫፍ ቲን ጨምሮ።",
                "Nagahee thermal maamilaan maxxansuu danda'u irratti mul'ata, qoodinsa VAT fi TIN damee dabalatee.",
              )}
            </p>
          </div>
        </div>
        <div className="p-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="sm:col-span-2 flex flex-wrap items-center gap-2 rounded-xl border border-outline-variant/50 bg-surface-container-low px-3 py-2 text-[11px] text-on-surface-muted">
            <span className="font-semibold text-on-surface">
              {t("Branch TIN", "የቅርንጫፍ ቲን", "TIN Damee")}:
            </span>
            <span className="font-mono font-semibold text-on-surface tabular-nums">
              {form.tin.trim() || t("Not set", "አልተዋቀረም", "Hin qindaa'in")}
            </span>
            <span className="text-on-surface-faint">
              ·{" "}
              {t(
                "printed under the branch phone number on every receipt.",
                "በእያንዳንዱ ደረሰኝ ላይ ከቅርንጫፉ ስልክ ቁጥር በታች ይታተማል።",
                "nagahee hunda irratti lakkoofsa bilbilaa damee jala maxxanfama.",
              )}
            </span>
          </div>
          <div>
            <label htmlFor="set-print-width" className="block text-xs font-semibold text-on-surface mb-1">
              {t("Paper width", "የወረቀት ስፋት", "Bal'ina Waraqaa")}
            </label>
            <select
              id="set-print-width"
              value={form.printPaperWidth}
              onChange={(e) => update("printPaperWidth", e.target.value)}
              className="w-full rounded-xl border border-outline-variant/60 bg-surface-container-lowest min-h-11 px-3 py-2 text-sm text-on-surface focus:border-primary focus:outline-none"
            >
              <option value="80">80 mm</option>
              <option value="58">58 mm</option>
            </select>
          </div>
          <div>
            <label htmlFor="set-print-lang" className="block text-xs font-semibold text-on-surface mb-1">
              {t("Item name language", "የእቃ ስም ቋንቋ", "Afaan Maqaa Meeshaa")}
            </label>
            <select
              id="set-print-lang"
              value={form.printItemLanguage}
              onChange={(e) =>
                update(
                  "printItemLanguage",
                  e.target.value as "en" | "am" | "om",
                )
              }
              className="w-full rounded-xl border border-outline-variant/60 bg-surface-container-lowest min-h-11 px-3 py-2 text-sm text-on-surface focus:border-primary focus:outline-none"
            >
              <option value="en">{LOCALE_LABELS.en}</option>
              <option value="am">{LOCALE_LABELS.am}</option>
              <option value="om">{LOCALE_LABELS.om}</option>
            </select>
          </div>
          <div>
            <label htmlFor="set-print-header" className="block text-xs font-semibold text-on-surface mb-1">
              {t("Header text (optional)", "የራስጌ ጽሑፍ (አማራጭ)", "Barruu Mataa (filannoo)")}
            </label>
            <input
              id="set-print-header"
              value={form.printHeaderText}
              onChange={(e) => update("printHeaderText", e.target.value)}
              className="w-full rounded-xl border border-outline-variant/60 bg-surface-container-lowest min-h-11 px-3 py-2 text-sm text-on-surface focus:border-primary focus:outline-none"
            />
          </div>
          <div>
            <label htmlFor="set-print-footer" className="block text-xs font-semibold text-on-surface mb-1">
              {t("Footer text (optional)", "የታች ጽሑፍ (አማራጭ)", "Barruu Jalaa (filannoo)")}
            </label>
            <input
              id="set-print-footer"
              value={form.printFooterText}
              onChange={(e) => update("printFooterText", e.target.value)}
              className="w-full rounded-xl border border-outline-variant/60 bg-surface-container-lowest min-h-11 px-3 py-2 text-sm text-on-surface focus:border-primary focus:outline-none"
            />
          </div>
          <label className="flex items-center gap-2 text-xs font-semibold text-on-surface sm:col-span-2">
            <input
              type="checkbox"
              checked={form.printShowLogo}
              onChange={(e) => update("printShowLogo", e.target.checked)}
              className="rounded border-outline-variant"
            />
            {t("Show logo above header", "ከራስጌው በላይ አርማ አሳይ", "Asitti Mataa Mallattoo Agarsiisi")}
          </label>

          <div className="sm:col-span-2 rounded-xl border border-outline-variant/50 bg-surface-container-low p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs font-bold text-on-surface">
                  {t("Print preview", "የህትመት ቅድመ እይታ", "Dur-ilaalcha Maxxansaa")}
                </p>
                <p className="text-[11px] text-on-surface-muted mt-0.5">
                  {t(
                    "Live sample using the current paper width, header, footer, logo, TIN and item language.",
                    "በአሁኑ የወረቀት ስፋት፣ ራስጌ፣ ታች፣ አርማ፣ ቲን እና የእቃ ቋንቋ የቀጥታ ናሙና።",
                    "Fakkeenya kallattii bal'ina waraqaa, mataa, jala, mallattoo, TIN fi afaan meeshaa ammaa fayyadamu.",
                  )}
                </p>
              </div>
              <span className="text-[10px] font-bold uppercase tracking-wider rounded-full border border-outline-variant/50 bg-surface-container-lowest px-2 py-0.5 text-on-surface-muted tabular-nums">
                {form.printPaperWidth === "58" ? "58 mm" : "80 mm"}
              </span>
            </div>
            <div className="flex justify-center overflow-auto rounded-lg bg-surface-container-high/60 p-4">
              <div className="shadow-md">
                <ReceiptLayout order={receiptPreview} />
              </div>
            </div>
          </div>
        </div>
      </section>

        {/* ─── Opening hours ─────────────────────────────────────────── */}
        <section
          id="opening-hours"
          className="scroll-mt-36 rounded-2xl border border-outline-variant/40 bg-surface-container-lowest shadow-xs"
        >
        <div className="flex items-center gap-2 px-5 py-4 border-b border-outline-variant/40">
          <Clock className="w-4 h-4 text-on-surface-faint" />
          <h2 className="text-sm font-bold text-on-surface">
            {t("Weekly Opening Hours", "ሳምንታዊ የመክፈቻ ሰዓቶች", "Sa'aatii Banuu Torbanii")}
          </h2>
        </div>
        <div className="p-5 space-y-2">
          {form.openingHours.map((day) => (
            <div
              key={day.dayOfWeek}
              className="grid grid-cols-1 sm:grid-cols-[140px_1fr_1fr_auto] items-center gap-2 rounded-xl border border-outline-variant/40 px-3 py-2"
            >
              <span className="text-xs font-semibold text-on-surface">
                {t(
                  ...(DAY_NAME_LABELS[day.dayOfWeek] ?? [
                    String(day.dayOfWeek),
                    String(day.dayOfWeek),
                    String(day.dayOfWeek),
                  ]),
                )}
              </span>
              <input
                type="time"
                aria-label={`${t(
                  ...(DAY_NAME_LABELS[day.dayOfWeek] ?? [
                    String(day.dayOfWeek),
                    String(day.dayOfWeek),
                    String(day.dayOfWeek),
                  ]),
                )} ${t("open time", "የመክፈቻ ሰዓት", "Yeroo Banuu")}`}
                value={day.openTime ?? "09:00"}
                disabled={day.isClosed}
                onChange={(e) =>
                  updateDay(day.dayOfWeek, { openTime: e.target.value })
                }
                className="rounded-lg border border-outline-variant/60 bg-surface-container-lowest min-h-11 px-2.5 py-1.5 text-xs text-on-surface focus:border-primary focus:outline-none disabled:opacity-40"
              />
              <input
                type="time"
                aria-label={`${t(
                  ...(DAY_NAME_LABELS[day.dayOfWeek] ?? [
                    String(day.dayOfWeek),
                    String(day.dayOfWeek),
                    String(day.dayOfWeek),
                  ]),
                )} ${t("close time", "የመዝጊያ ሰዓት", "Yeroo Cufuu")}`}
                value={day.closeTime ?? "22:00"}
                disabled={day.isClosed}
                onChange={(e) =>
                  updateDay(day.dayOfWeek, { closeTime: e.target.value })
                }
                className="rounded-lg border border-outline-variant/60 bg-surface-container-lowest min-h-11 px-2.5 py-1.5 text-xs text-on-surface focus:border-primary focus:outline-none disabled:opacity-40"
              />
              <label className="flex items-center gap-1.5 text-[11px] font-semibold text-on-surface-muted whitespace-nowrap">
                <input
                  type="checkbox"
                  checked={day.isClosed}
                  onChange={(e) =>
                    updateDay(day.dayOfWeek, { isClosed: e.target.checked })
                  }
                  className="rounded border-outline-variant"
                />
                {t("Closed", "ተዘግቷል", "Cufameera")}
              </label>
            </div>
          ))}
        </div>
      </section>

        {/* ─── Payment accounts ──────────────────────────────────────── */}
        <section
          id="payment-accounts"
          className="scroll-mt-36 rounded-2xl border border-outline-variant/40 bg-surface-container-lowest shadow-xs"
        >
        <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-4 border-b border-outline-variant/40">
          <div className="flex items-center gap-2">
            <Banknote className="w-4 h-4 text-on-surface-faint" />
            <div>
              <h2 className="text-sm font-bold text-on-surface">
                {t("Receiving Accounts", "ተቀባይ መለያዎች", "Herrega Fudhattootaa")}
              </h2>
              <p className="text-[11px] text-on-surface-muted mt-0.5">
                {t("Shown to customers on the payment step for direct transfers.", "ለቀጥታ ዝውውሮች በክፍያ ደረጃ ለደንበኞች ይታያል።", "Dabarsa kallattiif sadarkaa kaffaltii irratti maamiltootaaf mul'ata.")}
              </p>
            </div>
          </div>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            className="min-h-11"
            icon={<Plus className="w-3.5 h-3.5" />}
            onClick={addAccount}
          >
            {t("Add account", "መለያ ጨምር", "Herrega dabali")}
          </Button>
        </div>

        <div className="p-5 space-y-3">
          {form.paymentAccounts.length === 0 ? (
            <p className="text-xs text-on-surface-faint">
              {t("No receiving accounts configured yet. Add Telebirr, CBE or another wallet so customers know where to send payment.", "እስካሁን ተቀባይ መለያዎች አልተዋቀሩም። ደንበኞች ክፍያ የሚልኩበትን እንዲያውቁ ቴሌብር፣ CBE ወይም ሌላ ዋሌት ይጨምሩ።", "Ammaaf herrega fudhattootaa hin qindaa'in. Maamiltoonni kaffaltii eessatti akka ergatan beekuuf Telebirr, CBE ykn wallet biraa dabali.")}
            </p>
          ) : (
            form.paymentAccounts.map((account, index) => (
              <div
                key={index}
                className="rounded-xl border border-outline-variant/50 p-4 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <p className="text-xs font-bold text-on-surface">
                    {t("Account", "መለያ", "Herrega")} {index + 1}
                    {account.isDefault && (
                      <span className="ml-2 text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-primary-container text-primary">
                        {t("Default", "ነባሪ", "Durtii")}
                      </span>
                    )}
                  </p>
                  <button
                    type="button"
                    onClick={() => removeAccount(index)}
                    className="flex h-11 w-11 items-center justify-center rounded-xl text-danger transition-colors hover:bg-danger-container"
                    aria-label={t("Remove account", "መለያ አስወግድ", "Herrega haqi")}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-on-surface-muted mb-1">
                      {t("Provider", "አቅራቢ", "Dhiyeessaa")}
                    </label>
                    <select
                      value={account.provider}
                      onChange={(e) =>
                        updateAccount(index, {
                          provider: e.target.value as PaymentProvider,
                        })
                      }
                      className="w-full rounded-lg border border-outline-variant/60 bg-surface-container-lowest min-h-11 px-2.5 py-2 text-xs text-on-surface focus:border-primary focus:outline-none"
                    >
                      {PROVIDERS.map((provider) => (
                        <option key={provider.value} value={provider.value}>
                          {t(...provider.label)}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-on-surface-muted mb-1">
                      {t("Account name", "የመለያ ስም", "Maqaa Herregaa")}
                    </label>
                    <input
                      value={account.accountName}
                      onChange={(e) =>
                        updateAccount(index, { accountName: e.target.value })
                      }
                      className="w-full rounded-lg border border-outline-variant/60 bg-surface-container-lowest min-h-11 px-2.5 py-2 text-xs text-on-surface focus:border-primary focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-on-surface-muted mb-1">
                      {t("Account number", "የመለያ ቁጥር", "Lakkoofsa Herregaa")}
                    </label>
                    <input
                      value={account.accountNumber}
                      onChange={(e) =>
                        updateAccount(index, { accountNumber: e.target.value })
                      }
                      className="w-full rounded-lg border border-outline-variant/60 bg-surface-container-lowest min-h-11 px-2.5 py-2 text-xs text-on-surface focus:border-primary focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-on-surface-muted mb-1">
                    {t("Instructions for customers", "ለደንበኞች መመሪያዎች", "Qajeelfama maamiltootaaf")}
                  </label>
                  <input
                    value={account.instructions ?? ""}
                    onChange={(e) =>
                      updateAccount(index, { instructions: e.target.value })
                    }
                    placeholder={t("e.g. Send the exact total and enter the transaction reference", "ለምሳሌ ትክክለኛውን ድምር ላኩ እና የግብይት ማጣቀሻውን ያስገቡ", "fkn waliigala sirrii ergiitii wabii daldalaa galchi")}
                    className="w-full rounded-lg border border-outline-variant/60 bg-surface-container-lowest min-h-11 px-2.5 py-2 text-xs text-on-surface focus:border-primary focus:outline-none"
                  />
                </div>

                <label className="flex items-center gap-2 text-[11px] font-semibold text-on-surface">
                  <input
                    type="radio"
                    name="default-payment-account"
                    checked={Boolean(account.isDefault)}
                    onChange={() => setDefaultAccount(index)}
                    className="border-outline-variant"
                  />
                  {t("Use as default account", "እንደ ነባሪ መለያ ተጠቀም", "Akka herrega durtiitti fayyadami")}
                </label>
              </div>
            ))
          )}
        </div>
      </section>

        {/* ─── Delivery ──────────────────────────────────────────────── */}
        <section
          id="delivery"
          className="scroll-mt-36 rounded-2xl border border-outline-variant/40 bg-surface-container-lowest shadow-xs"
        >
        <div className="flex items-center gap-2 px-5 py-4 border-b border-outline-variant/40">
          <Truck className="w-4 h-4 text-on-surface-faint" />
          <h2 className="text-sm font-bold text-on-surface">
            {t("Delivery & Notifications", "ማድረስ እና ማሳወቂያዎች", "Geessuu fi Beeksisawwan")}
          </h2>
        </div>
        <div className="p-5 space-y-4">
          <label className="flex items-center gap-2 text-xs font-semibold text-on-surface">
            <input
              type="checkbox"
              checked={form.deliveryEnabled}
              onChange={(e) => update("deliveryEnabled", e.target.checked)}
              className="rounded border-outline-variant"
            />
            {t("Enable delivery for this branch", "ለዚህ ቅርንጫፍ ማድረስን አንቃ", "Damee kanaaf geessuu banii")}
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="set-delivery-hours" className="block text-xs font-semibold text-on-surface mb-1">
                {t("Delivery hours", "የማድረሻ ሰዓቶች", "Sa'aatii geessuu")}
              </label>
              <input
                id="set-delivery-hours"
                value={form.deliveryHours}
                onChange={(e) => update("deliveryHours", e.target.value)}
                placeholder={t("e.g. 11:00 – 21:30", "ለምሳሌ 11:00 – 21:30", "fkn 11:00 – 21:30")}
                className="w-full rounded-xl border border-outline-variant/60 bg-surface-container-lowest min-h-11 px-3 py-2 text-sm text-on-surface focus:border-primary focus:outline-none"
              />
            </div>
            <div>
              <label htmlFor="set-telegram" className="block text-xs font-semibold text-on-surface mb-1">
                {t("Telegram group ID", "የቴሌግራም ቡድን መለያ", "ID Garee Telegram")}
              </label>
              <input
                id="set-telegram"
                value={form.telegramGroupId}
                onChange={(e) => update("telegramGroupId", e.target.value)}
                placeholder={t("e.g. -1001234567890", "ለምሳሌ -1001234567890", "fkn -1001234567890")}
                className="w-full rounded-xl border border-outline-variant/60 bg-surface-container-lowest min-h-11 px-3 py-2 text-sm text-on-surface focus:border-primary focus:outline-none"
              />
              <p className="text-[10px] text-on-surface-faint mt-1">
                {t("New paid orders are announced in this branch's Telegram group.", "አዲስ የተከፈሉ ትዕዛዞች በዚህ ቅርንጫፍ የቴሌግራም ቡድን ይገለጻሉ።", "Ajajawwan kaffalaman haaraan garee Telegram damee kanaa keessatti beeksifamu.")}
              </p>
            </div>
          </div>

          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <p className="text-xs font-bold text-on-surface">
                {t("Delivery zones", "የማድረሻ ዞኖች", "Zoonota geessuu")}
              </p>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                className="min-h-11"
                icon={<Plus className="w-3.5 h-3.5" />}
                onClick={addZone}
              >
                {t("Add zone", "ዞን ጨምር", "Zoonii dabali")}
              </Button>
            </div>

            {form.deliveryZones.length === 0 ? (
              <p className="text-xs text-on-surface-faint">
                {t("No delivery zones yet. Add a zone with its fee and minimum order.", "እስካሁን የማድረሻ ዞን የለም። ክፍያውንና ዝቅተኛ ትዕዛዙን ያካተተ ዞን ይጨምሩ።", "Ammaaf zooniin geessuu hin jiru. Zoonii kaffaltii fi ajaja gadi aanaa qabu dabali.")}
              </p>
            ) : (
              form.deliveryZones.map((zone, index) => (
                <div
                  key={index}
                  className="grid grid-cols-1 sm:grid-cols-[1.4fr_0.8fr_0.8fr_auto_auto] items-center gap-2 rounded-xl border border-outline-variant/50 p-3"
                >
                  <input
                    value={zone.name}
                    onChange={(e) =>
                      updateZone(index, { name: e.target.value })
                    }
                    placeholder={t("Zone name", "የዞን ስም", "Maqaa Zoonii")}
                    aria-label={t("Zone name", "የዞን ስም", "Maqaa Zoonii")}
                    className="rounded-lg border border-outline-variant/60 bg-surface-container-lowest min-h-11 px-2.5 py-2 text-xs text-on-surface focus:border-primary focus:outline-none"
                  />
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={zone.fee}
                    onChange={(e) =>
                      updateZone(index, { fee: Number(e.target.value) })
                    }
                    placeholder={t("Fee", "ክፍያ", "Kaffaltii")}
                    aria-label={t("Delivery fee", "የማድረሻ ክፍያ", "Kaffaltii Geessuu")}
                    className="rounded-lg border border-outline-variant/60 bg-surface-container-lowest min-h-11 px-2.5 py-2 text-xs text-on-surface focus:border-primary focus:outline-none"
                  />
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={zone.minOrder}
                    onChange={(e) =>
                      updateZone(index, { minOrder: Number(e.target.value) })
                    }
                    placeholder={t("Min order", "ዝቅተኛ ትዕዛዝ", "Ajaja gadi aanaa")}
                    aria-label={t("Minimum order", "ዝቅተኛ ትዕዛዝ", "Ajaja gadi aanaa")}
                    className="rounded-lg border border-outline-variant/60 bg-surface-container-lowest min-h-11 px-2.5 py-2 text-xs text-on-surface focus:border-primary focus:outline-none"
                  />
                  <label className="flex items-center gap-1.5 text-[11px] font-semibold text-on-surface-muted whitespace-nowrap">
                    <input
                      type="checkbox"
                      checked={zone.isActive}
                      onChange={(e) =>
                        updateZone(index, { isActive: e.target.checked })
                      }
                      className="rounded border-outline-variant"
                    />
                    {t("Active", "ንቁ", "Socho'aa")}
                  </label>
                  <button
                    type="button"
                    onClick={() => removeZone(index)}
                    className="flex h-11 w-11 items-center justify-center justify-self-end rounded-xl text-danger transition-colors hover:bg-danger-container"
                    aria-label={t("Remove zone", "ዞን አስወግድ", "Zoonii haqi")}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      </section>

        <TelegramPairingSection />

        <div className="sticky bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-20 -mx-4 mt-2 border-t border-outline-variant/50 bg-surface/95 px-4 py-3 shadow-[0_-10px_28px_-20px_rgba(24,16,10,0.45)] backdrop-blur-md md:bottom-0 md:-mx-8 md:px-8">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3">
            <p className="flex items-center gap-2 text-xs font-medium text-on-surface-muted">
              <span
                className={`h-2 w-2 rounded-full ${
                  isDirty ? "bg-warning" : "bg-success"
                }`}
                aria-hidden="true"
              />
              {isDirty
                ? t(
                    "You have unsaved changes",
                    "ያልተቀመጡ ለውጦች አሉዎት",
                    "Jijjiirama hin olkaa'amne qabda",
                  )
                : t(
                    "All changes are saved",
                    "ሁሉም ለውጦች ተቀምጠዋል",
                    "Jijjiiramni hundi olkaa'ameera",
                  )}
            </p>
            <Button
              type="submit"
              loading={saveMutation.isPending}
              icon={<Save className="w-4 h-4" />}
            >
              {t("Save Settings", "ቅንብሮችን አስቀምጥ", "Qindaa'ina Olkaa'i")}
            </Button>
          </div>
        </div>
      </form>

      <ConfirmDialog
        isOpen={pendingBranchId !== null}
        onClose={() => setPendingBranchId(null)}
        onConfirm={() => {
          if (pendingBranchId === null) return;
          const next = pendingBranchId;
          setPendingBranchId(null);
          allowBranchChangeRef.current = true;
          setSelectedBranch(next);
        }}
        title={t(
          "Discard unsaved changes?",
          "ያልተቀመጡ ለውጦችን ይሰርዙ?",
          "Jijjiirama hin olkaa'amne haquu?",
        )}
        description={t(
          "Switching branches will discard the changes you have not saved yet.",
          "ቅርንጫፍ መቀየር እስካሁን ያልተቀመጡ ለውጦችን ይሰርዛል።",
          "Damee jijjiiruun jijjiirama amma hin olkaa'amne ni haqa.",
        )}
        confirmLabel={t(
          "Discard and switch",
          "ሰርዝና ቀይር",
          "Haqii jijjiiri",
        )}
        cancelLabel={t(
          "Stay on this page",
          "በዚህ ገጽ ላይ ይቆዩ",
          "Fuula kana irratti turi",
        )}
        variant="warning"
      />

      {cropFile && cropTarget && (
        <ImageCropModal
          file={cropFile}
          transform={cropTransform}
          onChange={setCropTransform}
          onConfirm={() => void handleCropConfirm()}
          onCancel={cancelCrop}
          processing={cropProcessing}
        />
      )}
    </div>
  );
}
