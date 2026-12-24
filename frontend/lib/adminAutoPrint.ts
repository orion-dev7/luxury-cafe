export const ADMIN_AUTO_PRINT_KEY = "dms_admin_auto_print_v1";

let enabled = false;
let loaded = false;
const listeners = new Set<() => void>();

export function parseAutoPrintPreference(raw: string | null): boolean {
  return raw === "1" || raw === "true";
}

function handleStorage(event: StorageEvent) {
  if (event.key !== ADMIN_AUTO_PRINT_KEY) return;
  enabled = parseAutoPrintPreference(event.newValue);
  for (const listener of listeners) listener();
}

function ensureLoaded() {
  if (loaded) return;
  loaded = true;
  if (typeof window === "undefined") return;
  try {
    enabled = parseAutoPrintPreference(
      window.localStorage.getItem(ADMIN_AUTO_PRINT_KEY),
    );
  } catch {
    enabled = false;
  }
  window.addEventListener("storage", handleStorage);
}

function emit() {
  for (const listener of listeners) listener();
}

export function subscribeAdminAutoPrint(listener: () => void): () => void {
  ensureLoaded();
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Device-local preference: open a printable receipt when a new order is paid. */
export function isAdminAutoPrintEnabled(): boolean {
  ensureLoaded();
  return enabled;
}

export function getAdminAutoPrintSnapshot(): boolean {
  ensureLoaded();
  return enabled;
}

export function getServerAdminAutoPrintSnapshot(): boolean {
  return false;
}

export function setAdminAutoPrintEnabled(value: boolean) {
  ensureLoaded();
  enabled = value;
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(ADMIN_AUTO_PRINT_KEY, value ? "1" : "0");
    } catch {
      // storage blocked; the in-memory preference still applies
    }
  }
  emit();
}

export function resetAdminAutoPrintState() {
  enabled = false;
  loaded = false;
  if (typeof window !== "undefined") {
    window.removeEventListener("storage", handleStorage);
  }
}
