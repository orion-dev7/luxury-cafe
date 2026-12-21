import { z } from 'zod';
import { mongoId } from './auth.schema';

// ─── Create Service Request (Public — Customer via QR) ──────────────────────

export const createServiceRequestSchema = z.object({
  tableId: mongoId.optional(),
  tableNumber: z.number().int().min(1).optional(),
  type: z.enum(['CALL_WAITER', 'REQUEST_BILL', 'ASSISTANCE']).optional().default('CALL_WAITER'),
});
