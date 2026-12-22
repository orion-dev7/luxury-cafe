import type { VerifyBank } from './references';

export type VerifyProviderErrorCode =
  | 'UNAVAILABLE'
  | 'NO_CREDITS'
  | 'RATE_LIMITED'
  | 'CONFLICT'
  | 'ERROR';

export interface VerifyScreenshot {
  buffer: Buffer;
  mimeType: string;
  filename: string;
}

export interface VerifySubmitInput {
  bank: VerifyBank;
  reference: string;
  settlementAccount?: string;
  phone?: string;
  screenshot?: VerifyScreenshot;
}

export interface VerifySettlementMatch {
  matched?: boolean;
  confidence?: number;
  ambiguous?: boolean;
  reason?: string;
}

/** One verification record returned by Verify.ET (sync result or polled). */
export interface VerifyDataRecord {
  status?: string;
  verified?: boolean;
  amount?: number | string;
  currency?: string;
  reference?: string;
  transactionNumber?: string;
  receiptNumber?: string;
  senderName?: string;
  receiverName?: string;
  settlementAccountMatch?: VerifySettlementMatch;
  [key: string]: unknown;
}

export type VerifyProviderOutcome =
  | {
      kind: 'SYNC_RESULT';
      httpStatus: number;
      raw: unknown;
    }
  | {
      kind: 'PENDING';
      requestId: string;
      statusUrl?: string;
      raw: unknown;
    }
  | {
      kind: 'PROVIDER_ERROR';
      code: VerifyProviderErrorCode;
      message: string;
      httpStatus?: number;
      retryAfterSeconds?: number;
      raw?: unknown;
    };

export interface VerificationProvider {
  /** Whether credentials/configuration are present (kill switch). */
  isConfigured(): boolean;
  submit(
    input: VerifySubmitInput,
    idempotencyKey: string
  ): Promise<VerifyProviderOutcome>;
  getRequest(requestId: string): Promise<VerifyProviderOutcome>;
}
