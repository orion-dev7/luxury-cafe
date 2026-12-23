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
});

export const rejectPaymentSchema = z.object({
  note: z
    .string()
    .trim()
    .min(1, 'A rejection reason is required')
    .max(300, 'Rejection reason is too long'),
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
  method: z.string().trim().max(40).optional(),
  reference: z.string().trim().max(120).optional(),
});

export const requestProofSchema = z.object({
  note: z.string().trim().max(300).optional(),
});

export const recordCashPaymentSchema = z.object({
  amount: z
    .number()
    .positive('Cash amount must be greater than 0')
    .max(1_000_000)
    .optional(),
  note: z.string().trim().max(300, 'Note is too long').optional(),
  reference: z.string().trim().max(120, 'Reference is too long').optional(),
});
