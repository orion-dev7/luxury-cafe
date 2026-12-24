import { NOTIFICATION_CHIME } from "./adminChime";

export const ADMIN_SOUND_KEY = "dms_admin_sound_muted_v1";

let muted = false;
let loaded = false;
const listeners = new Set<() => void>();
let audio: HTMLAudioElement | null = null;

export function parseMutedPreference(raw: string | null): boolean {
  return raw === "1" || raw === "true";
}

function ensureLoaded() {
  if (loaded) return;
  loaded = true;
  if (typeof window === "undefined") return;
  try {
    muted = parseMutedPreference(window.localStorage.getItem(ADMIN_SOUND_KEY));
  } catch {
    muted = false;
  }
  window.addEventListener("storage", handleStorage);
}

function handleStorage(event: StorageEvent) {
  if (event.key !== ADMIN_SOUND_KEY) return;
  muted = parseMutedPreference(event.newValue);
  for (const listener of listeners) listener();
}

function emit() {
  for (const listener of listeners) listener();
}

export function subscribeAdminSound(listener: () => void): () => void {
  ensureLoaded();
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getAdminSoundSnapshot(): boolean {
  ensureLoaded();
  return muted;
}

export function getServerAdminSoundSnapshot(): boolean {
  return false;
}

export function isAdminSoundMuted(): boolean {
  ensureLoaded();
  return muted;
}

export function setAdminSoundMuted(value: boolean) {
  ensureLoaded();
  muted = value;
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(ADMIN_SOUND_KEY, value ? "1" : "0");
    } catch {
      // storage blocked; the in-memory preference still applies
    }
  }
  emit();
}

/**
 * Play the admin ding-dong chime unless muted. `force` is used by the test
 * chime button so a single preview can be heard before unmuting.
 */
export function playAdminChime(options?: { force?: boolean }): boolean {
  ensureLoaded();
  if (!options?.force && muted) return false;
  if (typeof window === "undefined" || typeof Audio === "undefined") {
    return false;
  }
  try {
    if (!audio) audio = new Audio(NOTIFICATION_CHIME);
    audio.currentTime = 0;
    void audio.play().catch(() => {});
    return true;
  } catch {
    return false;
  }
}

export function resetAdminSoundState() {
  muted = false;
  loaded = false;
  audio = null;
  if (typeof window !== "undefined") {
    window.removeEventListener("storage", handleStorage);
  }
}
