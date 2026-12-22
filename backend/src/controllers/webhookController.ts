import { Request, Response } from 'express';
import crypto from 'crypto';
import { env } from '../config/env';
import WebhookEvent from '../models/WebhookEvent';
import {
  markWebhookEventProcessed,
  processWebhookPayload,
} from '../services/paymentService';
import { verifyVerifyEtWebhookSignature } from '../services/verify/webhook';

const headerValue = (value: string | string[] | undefined): string | undefined =>
  Array.isArray(value) ? value[0] : value;

const extractEventType = (payload: unknown): string | undefined => {
  if (!payload || typeof payload !== 'object') return undefined;
  const record = payload as Record<string, any>;
  const candidate = record.event ?? record.type ?? record.eventType ?? record.event_type;
  return typeof candidate === 'string' ? candidate.slice(0, 100) : undefined;
};

// @desc    Verify.ET webhook receiver (raw body, HMAC, event-id dedupe, fast 204)
// @route   POST /api/webhooks/verify-et
// @access  Public (signed by Verify.ET)
export const verifyEtWebhook = async (req: Request, res: Response) => {
  try {
    const rawBody = Buffer.isBuffer(req.body)
      ? req.body
      : Buffer.from(
          typeof req.body === 'string' ? req.body : JSON.stringify(req.body ?? '')
        );

    const secret = env.VERIFY_ET_WEBHOOK_SECRET;
    if (!secret) {
      return res
        .status(401)
        .json({ success: false, message: 'Webhook secret is not configured' });
    }

    const timestamp = headerValue(req.headers['x-webhook-timestamp']);
    const signature = headerValue(req.headers['x-webhook-signature']);

    if (
      !verifyVerifyEtWebhookSignature({
        timestamp,
        signature,
        rawBody,
        secret,
      })
    ) {
      return res
        .status(401)
        .json({ success: false, message: 'Invalid webhook signature' });
    }

    const eventId =
      headerValue(req.headers['x-webhook-event-id']) ||
      `sha256:${crypto.createHash('sha256').update(rawBody).digest('hex')}`;

    let payload: unknown = null;
    try {
      payload = JSON.parse(rawBody.toString('utf8'));
    } catch {
      payload = null;
    }

    try {
      await WebhookEvent.create({
        provider: 'verify-et',
        eventId,
        eventType: extractEventType(payload),
        payload,
      });
    } catch (error: any) {
      if (error?.code === 11000) {
        // Event-id replay: acknowledge without reprocessing.
        return res.status(204).send();
      }
      throw error;
    }

    // Acknowledge immediately; process asynchronously.
    res.status(204).send();

    setImmediate(() => {
      processWebhookPayload(payload)
        .then(() => markWebhookEventProcessed(eventId))
        .catch((error) => {
          console.error('[webhooks/verify-et] Processing failed:', error);
          void markWebhookEventProcessed(
            eventId,
            error?.message || 'Processing failed'
          );
        });
    });
  } catch (error) {
    console.error('[webhooks/verify-et] Handler error:', error);
    if (!res.headersSent) {
      res.status(500).json({ success: false, message: 'Server Error' });
    }
  }
};
