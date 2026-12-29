import { z } from 'zod';
import { VERIFY_BANKS, isValidReference } from '../services/verify/references';
import { optionalPhoneSchema } from './common.schema';

export const submitPaymentSchema = z.object({
  bank: z.enum(VERIFY_BANKS, { message: 'Choose a supported bank or wallet' }),
  reference: z
    .string()
    .trim()
    .min(4, 'Enter the transaction reference from your receipt')
    .max(120, 'Transaction reference is too long')
    .refine((value) => isValidReference(value), {
      message: 'Enter a valid transaction reference (4–64 letters or digits)',
    }),
  phone: optionalPhoneSchema,
});

export const approvePaymentSchema = z.object({
  note: z.string().trim().max(300).optional(),
  reference: z.string().trim().max(120).optional(),
  account: z.string().trim().max(120).optional(),
  confirmMismatch: z.boolean().optional(),
});

export const rejectPaymentSchema = z.object({
  /** Internal audit note — never exposed on the public order payload. */
  note: z
    .string()
    .trim()
    .max(300, 'Rejection reason is too long')
    .optional(),
  /** Optional customer-safe message shown on public tracking. */
  rejectionReason: z
    .string()
    .trim()
    .max(300, 'Customer message is too long')
    .optional(),
});

export const refundPaymentSchema = z.object({
  note: z
    .string()
    .trim()
    .min(1, 'A refund note is required')
    .max(300, 'Refund note is too long'),
  amount: z
    .number()
    .positive('Refund amount must be greater than 0')
    .max(1_000_000)
    .optional(),
  method: z
    .string()
    .trim()
    .min(1, 'A refund method is required')
    .max(40, 'Refund method is too long'),
  reference: z
    .string()
    .trim()
    .min(1, 'A refund reference is required')
    .max(120, 'Refund reference is too long'),
});

export const requestProofSchema = z.object({
  note: z.string().trim().max(300).optional(),
});

export const reopenExpiredOrderSchema = z.object({
  note: z
    .string()
    .trim()
    .min(1, 'A reason or note is required to reopen an expired order')
    .max(300, 'Note is too long'),
});

export const recordCashPaymentSchema = z.object({
  amount: z
    .number()
    .positive('Cash amount must be greater than 0')
    .max(1_000_000)
    .optional(),
  note: z
    .string()
    .trim()
    .min(1, 'A reason or note is required to record a cash payment')
    .max(300, 'Note is too long'),
  reference: z.string().trim().max(120, 'Reference is too long').optional(),
});
