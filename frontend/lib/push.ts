import type { PushSubscriptionInput } from "@/lib/api/admin";

export function isPushSupported(): boolean {
  return (
    typeof window !== "undefined" &&
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    "Notification" in window
  );
}

export function isIOSDevice(): boolean {
  if (typeof window === "undefined") return false;
  const ua = window.navigator.userAgent;
  const iOsLike = /iPad|iPhone|iPod/.test(ua);
  const touchMac =
    window.navigator.platform === "MacIntel" &&
    (window.navigator as Navigator & { maxTouchPoints?: number }).maxTouchPoints !==
      undefined &&
    (window.navigator as Navigator & { maxTouchPoints?: number }).maxTouchPoints! > 1;
  return iOsLike || touchMac;
}

export function isStandalonePwa(): boolean {
  if (typeof window === "undefined") return false;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    nav.standalone === true
  );
}

export async function registerServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (typeof window === "undefined" || !("serviceWorker" in navigator)) {
    return null;
  }
  try {
    const existing = await navigator.serviceWorker.getRegistration("/");
    if (existing) return existing;
    return await navigator.serviceWorker.register("/sw.js", { scope: "/" });
  } catch (error) {
    console.warn("Service worker registration failed:", error);
    return null;
  }
}

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding)
    .replace(/-/g, "+")
    .replace(/_/g, "/");
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export type BrowserPushState = "unsupported" | "denied" | "subscribed" | "unsubscribed";

export async function getBrowserPushState(): Promise<BrowserPushState> {
  if (!isPushSupported()) return "unsupported";
  if (Notification.permission === "denied") return "denied";
  try {
    const registration =
      (await navigator.serviceWorker.getRegistration("/")) ??
      (await registerServiceWorker());
    const subscription = await registration?.pushManager.getSubscription();
    return subscription ? "subscribed" : "unsubscribed";
  } catch {
    return "unsubscribed";
  }
}

export async function subscribeToPush(
  publicKey: string,
): Promise<PushSubscriptionInput> {
  if (!isPushSupported()) {
    throw new Error("Push notifications are not supported in this browser");
  }
  if (Notification.permission === "denied") {
    throw new Error(
      "Notifications are blocked for this site. Enable them in browser settings and try again.",
    );
  }
  const permission =
    Notification.permission === "granted"
      ? "granted"
      : await Notification.requestPermission();
  if (permission !== "granted") {
    throw new Error("Notification permission was not granted");
  }

  const registration = await registerServiceWorker();
  if (!registration) {
    throw new Error("Service worker registration failed");
  }
  await navigator.serviceWorker.ready;

  let subscription = await registration.pushManager.getSubscription();
  if (!subscription) {
    subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(publicKey) as BufferSource,
    });
  }

  const json = subscription.toJSON();
  const p256dh = json.keys?.p256dh;
  const auth = json.keys?.auth;
  if (!json.endpoint || !p256dh || !auth) {
    throw new Error("Browser returned an incomplete push subscription");
  }

  return {
    endpoint: json.endpoint,
    keys: { p256dh, auth },
    userAgent:
      typeof navigator !== "undefined" ? navigator.userAgent : undefined,
  };
}

export async function unsubscribeFromPush(): Promise<string | null> {
  if (!isPushSupported()) return null;
  const registration =
    (await navigator.serviceWorker.getRegistration("/")) ??
    (await registerServiceWorker());
  const subscription = await registration?.pushManager.getSubscription();
  if (!subscription) return null;
  const endpoint = subscription.endpoint;
  await subscription.unsubscribe();
  return endpoint;
}
