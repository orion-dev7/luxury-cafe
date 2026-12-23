import { env } from '../../config/env';

export const AFROMESSAGE_SEND_URL = 'https://api.afromessage.com/api/send';

export interface SmsSendInput {
  to: string;
  message: string;
}

export interface SmsSendResult {
  ok: boolean;
  skipped?: boolean;
  providerMessageId?: string;
  error?: string;
}

export interface SmsProvider {
  name: string;
  isConfigured(): boolean;
  send(input: SmsSendInput): Promise<SmsSendResult>;
}

const extractMessageId = (body: any): string | undefined => {
  const candidate =
    body?.response?.message_id ??
    body?.data?.message_id ??
    body?.message_id ??
    body?.messageId ??
    body?.id;
  if (candidate === undefined || candidate === null) return undefined;
  return String(candidate);
};

/**
 * AfroMessage adapter: `POST https://api.afromessage.com/api/send` with
 * `Authorization: Bearer <token>`, and `to`, `from` (registered sender ID),
 * `message`. Never throws.
 */
export const afromessageProvider: SmsProvider = {
  name: 'afromessage',
  isConfigured: () =>
    env.SMS_PROVIDER === 'afromessage' &&
    Boolean(env.AFROMESSAGE_API_KEY && env.AFROMESSAGE_SENDER_ID),
  send: async ({ to, message }) => {
    if (!afromessageProvider.isConfigured()) {
      return { ok: false, skipped: true, error: 'AfroMessage is not configured' };
    }
    try {
      let callback: string | undefined;
      if (env.API_BASE_URL) {
        const base = `${env.API_BASE_URL.replace(/\/+$/, '')}/api/webhooks/afromessage`;
        callback = env.AFROMESSAGE_DLR_SECRET
          ? `${base}?secret=${encodeURIComponent(env.AFROMESSAGE_DLR_SECRET)}`
          : base;
      }
      const response = await fetch(AFROMESSAGE_SEND_URL, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${env.AFROMESSAGE_API_KEY}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          to,
          from: env.AFROMESSAGE_SENDER_ID,
          message,
          ...(callback ? { callback } : {}),
        }),
        signal: AbortSignal.timeout(10_000),
      });
      const body: any = await response.json().catch(() => null);
      if (!response.ok || body?.acknowledge === 'error') {
        return {
          ok: false,
          error:
            body?.response?.errors?.join?.(', ') ||
            body?.message ||
            `SMS provider returned HTTP ${response.status}`,
        };
      }
      return { ok: true, providerMessageId: extractMessageId(body) };
    } catch (error: any) {
      return { ok: false, error: error?.message || 'Could not reach the SMS provider' };
    }
  },
};

const disabledProvider = (name: string): SmsProvider => ({
  name,
  isConfigured: () => false,
  send: async () => ({
    ok: false,
    skipped: true,
    error: `${name} SMS provider is not configured`,
  }),
});

export const getSmsProvider = (): SmsProvider => {
  switch (env.SMS_PROVIDER) {
    case 'afromessage':
      return afromessageProvider;
    case 'ethiotelecom':
      return disabledProvider('ethiotelecom');
    default:
      return disabledProvider('none');
  }
};

export const smsStatus = () => {
  const provider = getSmsProvider();
  return {
    provider: provider.name,
    configured: provider.isConfigured(),
    senderId: env.SMS_PROVIDER === 'afromessage' ? env.AFROMESSAGE_SENDER_ID || null : null,
  };
};
