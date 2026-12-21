import { z } from 'zod';
import { mongoId } from './auth.schema';

// ─── Track Analytics Event (Public) ─────────────────────────────────────────

export const trackEventSchema = z.object({
  eventType: z.enum(['QR_SCAN', 'FOOD_VIEW']),
  foodId: mongoId.optional(),
  branchId: mongoId,
}).refine(
  (data) => data.eventType !== 'FOOD_VIEW' || !!data.foodId,
  { message: 'foodId is required for FOOD_VIEW events', path: ['foodId'] }
);

// ─── Settle Waiter Cash ─────────────────────────────────────────────────────

export const settleWaiterCashSchema = z.object({
  waiterId: mongoId,
});

// ─── Generate QR Code ───────────────────────────────────────────────────────

export const generateQRCodeSchema = z.object({
  menuUrl: z.string().url('menuUrl must be a valid URL'),
});