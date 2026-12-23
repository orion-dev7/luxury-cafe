import webpush from 'web-push';
import { env } from '../../config/env';

export interface PushSubscriptionLike {
  endpoint: string;
  keys: {
    p256dh: string;
    auth: string;
  };
}

export interface PushSendResult {
  ok: boolean;
  skipped?: boolean;
  expired?: boolean;
  statusCode?: number;
  error?: string;
}

export const isPushConfigured = (): boolean =>
  Boolean(env.VAPID_PUBLIC_KEY && env.VAPID_PRIVATE_KEY);

export const getVapidPublicKey = (): string => env.VAPID_PUBLIC_KEY || '';

let configuredPublicKey = '';

const ensureVapid = (): boolean => {
  if (!isPushConfigured()) return false;
  if (configuredPublicKey !== env.VAPID_PUBLIC_KEY) {
    webpush.setVapidDetails(
      env.VAPID_SUBJECT || 'mailto:owner@example.com',
      env.VAPID_PUBLIC_KEY,
      env.VAPID_PRIVATE_KEY
    );
    configuredPublicKey = env.VAPID_PUBLIC_KEY;
  }
  return true;
};

export const sendWebPush = async (
  subscription: PushSubscriptionLike,
  payload: Record<string, unknown>
): Promise<PushSendResult> => {
  if (!ensureVapid()) {
    return { ok: false, skipped: true, error: 'Web Push is not configured' };
  }
  try {
    await webpush.sendNotification(
      { endpoint: subscription.endpoint, keys: subscription.keys },
      JSON.stringify(payload),
      { TTL: 300, urgency: 'high' }
    );
    return { ok: true };
  } catch (error: any) {
    const statusCode = typeof error?.statusCode === 'number' ? error.statusCode : undefined;
    return {
      ok: false,
      statusCode,
      expired: statusCode === 404 || statusCode === 410,
      error: typeof error?.body === 'string' ? error.body : error?.message || 'Push failed',
    };
  }
};
