const ALERTS_KEY = "dms_admin_alerts_v1";
const SEEN_KEY = "dms_admin_alerts_seen_v1";
const MAX_ALERTS = 30;

export interface AdminAlert {
  id: string;
  type: string;
  title: string;
  message: string;
  orderId?: string;
  orderNumber?: string;
  href?: string;
  createdAt: string;
}

export interface AdminAlertsState {
  alerts: AdminAlert[];
  lastSeenAt: number;
}

const EMPTY_STATE: AdminAlertsState = { alerts: [], lastSeenAt: 0 };

let state: AdminAlertsState = EMPTY_STATE;
let loaded = false;
let counter = 0;
const listeners = new Set<() => void>();

const canUseStorage = () => typeof window !== "undefined";

function readState(): AdminAlertsState {
  if (!canUseStorage()) return EMPTY_STATE;
  let alerts: AdminAlert[] = [];
  let lastSeenAt = 0;
  try {
    const rawAlerts = window.localStorage.getItem(ALERTS_KEY);
    if (rawAlerts) {
      const parsed = JSON.parse(rawAlerts);
      if (Array.isArray(parsed)) {
        alerts = parsed.filter(
          (item): item is AdminAlert =>
            Boolean(item) &&
            typeof item === "object" &&
            typeof item.id === "string" &&
            typeof item.createdAt === "string",
        );
      }
    }
    const rawSeen = window.localStorage.getItem(SEEN_KEY);
    if (rawSeen) {
      const parsedSeen = Number(rawSeen);
      if (Number.isFinite(parsedSeen) && parsedSeen > 0) lastSeenAt = parsedSeen;
    }
  } catch {
    // ignore corrupt storage
  }
  return { alerts: alerts.slice(0, MAX_ALERTS), lastSeenAt };
}

function ensureLoaded() {
  if (loaded) return;
  loaded = true;
  state = readState();
  if (canUseStorage()) {
    window.addEventListener("storage", handleStorage);
  }
}

function handleStorage(event: StorageEvent) {
  if (event.key !== ALERTS_KEY && event.key !== SEEN_KEY) return;
  state = readState();
  for (const listener of listeners) listener();
}

function persist() {
  if (!canUseStorage()) return;
  try {
    window.localStorage.setItem(ALERTS_KEY, JSON.stringify(state.alerts));
    window.localStorage.setItem(SEEN_KEY, String(state.lastSeenAt));
  } catch {
    // storage may be full or blocked; keep in-memory state
  }
}

function emit() {
  for (const listener of listeners) listener();
}

export function subscribeAdminAlerts(listener: () => void): () => void {
  ensureLoaded();
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getAdminAlertsSnapshot(): AdminAlertsState {
  ensureLoaded();
  return state;
}

export function getServerAdminAlertsSnapshot(): AdminAlertsState {
  return EMPTY_STATE;
}

export interface PushAdminAlertInput
  extends Omit<AdminAlert, "id" | "createdAt"> {
  id?: string;
  createdAt?: string;
}

export function appendAdminAlert(
  current: AdminAlert[],
  input: PushAdminAlertInput,
  id: string,
  createdAt: string,
): AdminAlert[] {
  const alert: AdminAlert = { ...input, id, createdAt };
  return [alert, ...current.filter((item) => item.id !== alert.id)].slice(
    0,
    MAX_ALERTS,
  );
}

export function countUnreadAlerts(
  alerts: AdminAlert[],
  lastSeenAt: number,
): number {
  return alerts.filter((alert) => {
    const ms = new Date(alert.createdAt).getTime();
    return Number.isFinite(ms) && ms > lastSeenAt;
  }).length;
}

export function pushAdminAlert(input: PushAdminAlertInput): AdminAlert {
  ensureLoaded();
  const createdAt = input.createdAt ?? new Date().toISOString();
  const id =
    input.id ?? `${Date.now()}-${++counter}-${Math.random().toString(36).slice(2, 7)}`;
  const alert: AdminAlert = { ...input, id, createdAt };
  state = {
    ...state,
    alerts: appendAdminAlert(state.alerts, input, id, createdAt),
  };
  persist();
  emit();
  return alert;
}

export function markAdminAlertsSeen(at: number = Date.now()) {
  ensureLoaded();
  if (at <= state.lastSeenAt) return;
  state = { ...state, lastSeenAt: at };
  persist();
  emit();
}

export function clearAdminAlerts() {
  ensureLoaded();
  state = { alerts: [], lastSeenAt: Date.now() };
  persist();
  emit();
}

/** Used by tests to reset the in-memory store without touching storage. */
export function resetAdminAlertsState() {
  state = EMPTY_STATE;
  loaded = false;
  if (canUseStorage()) {
    window.removeEventListener("storage", handleStorage);
  }
}
