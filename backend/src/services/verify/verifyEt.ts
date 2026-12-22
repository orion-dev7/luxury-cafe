import { env } from '../../config/env';
import type {
  VerificationProvider,
  VerifyProviderErrorCode,
  VerifyProviderOutcome,
  VerifySubmitInput,
} from './provider';
import { extractRequestId } from './evaluate';
import type { VerifyBank } from './references';

const TIMEOUT_MS = 15_000;

const parseJsonSafe = (text: string): unknown => {
  try {
    return text ? JSON.parse(text) : null;
  } catch {
    return text;
  }
};

const errorOutcome = (
  code: VerifyProviderErrorCode,
  message: string,
  httpStatus?: number,
  raw?: unknown,
  retryAfterSeconds?: number
): VerifyProviderOutcome => ({
  kind: 'PROVIDER_ERROR',
  code,
  message,
  httpStatus,
  raw,
  retryAfterSeconds,
});

const mapHttpError = (
  status: number,
  raw: unknown,
  retryAfter?: string | null
): VerifyProviderOutcome => {
  switch (status) {
    case 402:
      return errorOutcome('NO_CREDITS', 'Verify.ET has insufficient credits', status, raw);
    case 429: {
      const parsed = retryAfter ? Number(retryAfter) : NaN;
      return errorOutcome(
        'RATE_LIMITED',
        'Verify.ET rate limit reached',
        status,
        raw,
        Number.isFinite(parsed) ? parsed : undefined
      );
    }
    case 422:
      return errorOutcome(
        'CONFLICT',
        'Verify.ET rejected the submitted details as conflicting',
        status,
        raw
      );
    case 503:
    case 502:
    case 504:
      return errorOutcome('UNAVAILABLE', 'Verify.ET is temporarily unavailable', status, raw);
    default:
      return errorOutcome(
        'ERROR',
        `Verify.ET returned an unexpected status (${status})`,
        status,
        raw
      );
  }
};

const mapResponse = async (response: Response): Promise<VerifyProviderOutcome> => {
  const text = await response.text().catch(() => '');
  const raw = parseJsonSafe(text);

  if (response.status === 200) {
    const root = raw && typeof raw === 'object' ? (raw as Record<string, any>) : null;
    const pendingStatus = String(root?.status ?? root?.data?.status ?? '').toLowerCase();
    if (pendingStatus === 'pending' || pendingStatus === 'processing' || pendingStatus === 'queued') {
      const requestId = extractRequestId(raw);
      if (requestId) {
        return {
          kind: 'PENDING',
          requestId,
          statusUrl: typeof root?.statusUrl === 'string' ? root.statusUrl : undefined,
          raw,
        };
      }
    }
    return { kind: 'SYNC_RESULT', httpStatus: 200, raw };
  }

  if (response.status === 202) {
    const requestId = extractRequestId(raw);
    const root = raw && typeof raw === 'object' ? (raw as Record<string, any>) : null;
    if (requestId) {
      return {
        kind: 'PENDING',
        requestId,
        statusUrl: typeof root?.statusUrl === 'string' ? root.statusUrl : undefined,
        raw,
      };
    }
    return errorOutcome(
      'ERROR',
      'Verify.ET accepted the request but did not return a request id',
      202,
      raw
    );
  }

  return mapHttpError(response.status, raw, response.headers.get('retry-after'));
};

const buildHeaders = (): Record<string, string> => ({
  'x-api-key': env.VERIFY_ET_API_KEY,
  Accept: 'application/json',
});

const baseUrl = () => env.VERIFY_ET_BASE_URL.replace(/\/+$/, '');

export const verifyEtProvider: VerificationProvider = {
  isConfigured: () => Boolean(env.VERIFY_ET_API_KEY),

  async submit(input: VerifySubmitInput, idempotencyKey: string) {
    if (!env.VERIFY_ET_API_KEY) {
      return errorOutcome('UNAVAILABLE', 'Verify.ET is not configured');
    }

    try {
      const url = `${baseUrl()}/api/verify`;
      const useImage = Boolean(input.screenshot && env.VERIFY_ET_IMAGE_PROCESSING);
      const headers: Record<string, string> = {
        ...buildHeaders(),
        'Idempotency-Key': idempotencyKey,
      };
      let body: BodyInit;

      if (useImage && input.screenshot) {
        const form = new FormData();
        form.append('bank', input.bank as VerifyBank);
        form.append('reference', input.reference);
        if (input.settlementAccount) form.append('settlementAccount', input.settlementAccount);
        if (input.phone) form.append('phone', input.phone);
        form.append(
          'image',
          new Blob([new Uint8Array(input.screenshot.buffer)], {
            type: input.screenshot.mimeType,
          }),
          input.screenshot.filename || 'receipt.jpg'
        );
        body = form;
      } else {
        headers['Content-Type'] = 'application/json';
        body = JSON.stringify({
          bank: input.bank,
          reference: input.reference,
          ...(input.settlementAccount ? { settlementAccount: input.settlementAccount } : {}),
          ...(input.phone ? { phone: input.phone } : {}),
        });
      }

      const response = await fetch(url, {
        method: 'POST',
        headers,
        body,
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      return mapResponse(response);
    } catch (error: any) {
      return errorOutcome(
        'UNAVAILABLE',
        error?.name === 'TimeoutError'
          ? 'Verify.ET request timed out'
          : 'Could not reach Verify.ET'
      );
    }
  },

  async getRequest(requestId: string) {
    if (!env.VERIFY_ET_API_KEY) {
      return errorOutcome('UNAVAILABLE', 'Verify.ET is not configured');
    }
    try {
      const response = await fetch(
        `${baseUrl()}/api/verify/${encodeURIComponent(requestId)}`,
        {
          method: 'GET',
          headers: buildHeaders(),
          signal: AbortSignal.timeout(TIMEOUT_MS),
        }
      );
      return mapResponse(response);
    } catch (error: any) {
      return errorOutcome(
        'UNAVAILABLE',
        error?.name === 'TimeoutError'
          ? 'Verify.ET poll request timed out'
          : 'Could not reach Verify.ET'
      );
    }
  },
};
