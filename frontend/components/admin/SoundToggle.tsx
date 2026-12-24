"use client";

import { useSyncExternalStore } from "react";
import { Volume2, VolumeX } from "lucide-react";

import { useLanguage } from "@/contexts/LanguageContext";
import {
  getAdminSoundSnapshot,
  getServerAdminSoundSnapshot,
  playAdminChime,
  setAdminSoundMuted,
  subscribeAdminSound,
} from "@/lib/adminSound";

interface SoundToggleProps {
  className?: string;
}

/** Mute/unmute new-order chimes. Preference persists in localStorage. */
export function SoundToggle({ className = "" }: SoundToggleProps) {
  const { t } = useLanguage();
  const muted = useSyncExternalStore(
    subscribeAdminSound,
    getAdminSoundSnapshot,
    getServerAdminSoundSnapshot,
  );

  const label = muted
    ? t(
        "Sound off — turn on new-order chime",
        "ድምጽ ጠፍቷል — የአዲስ ትዕዛዝ ደውል አብራ",
        "Sagalee dhaameera — bilbila ajaja haaraa bani",
      )
    : t(
        "Sound on — mute new-order chime",
        "ድምጽ በርቷል — የአዲስ ትዕዛዝ ደውል አጥፋ",
        "Sagaleen banaa jira — bilbila ajaja haaraa dhaami",
      );

  const toggle = () => {
    if (muted) {
      setAdminSoundMuted(false);
      // Give instant feedback that sound is back.
      playAdminChime({ force: true });
    } else {
      setAdminSoundMuted(true);
    }
  };

  return (
    <button
      type="button"
      onClick={toggle}
      className={`flex h-11 w-11 items-center justify-center rounded-full border border-outline-variant/60 bg-surface-container-lowest text-on-surface-muted shadow-xs transition-colors hover:bg-surface-container hover:text-on-surface ${className}`}
      aria-label={label}
      title={label}
      aria-pressed={!muted}
      data-testid="admin-sound-toggle"
    >
      {muted ? (
        <VolumeX className="h-4 w-4" aria-hidden="true" />
      ) : (
        <Volume2 className="h-4 w-4 text-primary" aria-hidden="true" />
      )}
    </button>
  );
}

export default SoundToggle;
