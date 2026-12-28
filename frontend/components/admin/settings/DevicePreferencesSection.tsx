"use client";

import { useSyncExternalStore } from "react";
import { Play, Printer, Volume2, VolumeX } from "lucide-react";

import { useLanguage } from "@/contexts/LanguageContext";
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
import Button from "@/components/shared/Button";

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
export default function DevicePreferencesSection() {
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
