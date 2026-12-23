import { Request, Response } from 'express';
import mongoose from 'mongoose';
import { env } from '../config/env';
import NotificationEvent, { NotificationChannel } from '../models/NotificationEvent';
import { sseTicketStore } from '../services/notify/sseTickets';

interface SSEClient {
  id: string;
  res: Response;
  branchId: string;
}

const clients: SSEClient[] = [];
let clientIdCounter = 0;

const HEARTBEAT_MS = 15_000;
const REPLAY_LIMIT = 200;

const headerValue = (value: string | string[] | undefined): string | undefined =>
  Array.isArray(value) ? value[0] : value;

/**
 * Issue a single-use SSE ticket for the selected branch.
 *
 * @route   POST /api/admin/events/ticket (alias POST /api/admin/sse-ticket)
 * @access  Private
 */
export const issueSseTicket = (req: Request, res: Response) => {
  if (!req.user) {
    return res.status(401).json({ success: false, message: 'Not authorized' });
  }
  const branchId = req.branchId ? String(req.branchId) : '';
  if (!branchId) {
    return res
      .status(400)
      .json({ success: false, message: 'Select a branch for live updates' });
  }
  const issued = sseTicketStore.issue(String(req.user._id), branchId);
  res.status(200).json({
    success: true,
    data: { ...issued, branchId },
  });
};

const writeSse = (
  res: Response,
  eventName: string,
  data: Record<string, any>,
  id?: string
) => {
  const payload = JSON.stringify({ type: eventName, ...data });
  const idLine = id ? `id: ${id}\n` : '';
  res.write(`${idLine}event: ${eventName}\ndata: ${payload}\n\n`);
};

/**
 * SSE stream for the admin dashboard.
 *
 * Authenticated with a single-use 60s ticket (`?ticket=`) issued above. The
 * stream is filtered to the ticket's branch and supports `Last-Event-ID`
 * replay from the notification outbox.
 *
 * @route   GET /api/admin/events?ticket=...
 * @access  Ticket
 */
export const sseConnect = async (req: Request, res: Response) => {
  const ticket = sseTicketStore.consume(req.query.ticket);
  if (!ticket) {
    return res.status(401).json({ success: false, message: 'Invalid or expired SSE ticket' });
  }

  const { branchId, userId } = ticket;

  const branchClientCount = clients.filter((c) => c.branchId === branchId).length;
  if (branchClientCount >= env.SSE_MAX_CLIENTS) {
    return res
      .status(503)
      .json({ success: false, message: 'Too many live connections for this branch' });
  }

  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache, no-transform',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no',
  });
  res.flushHeaders?.();

  const clientId = String(++clientIdCounter);
  const client: SSEClient = { id: clientId, res, branchId };
  clients.push(client);

  // Reconnect hint for EventSource clients.
  res.write('retry: 3000\n\n');

  const lastEventId =
    headerValue(req.headers['last-event-id']) ||
    (typeof req.query.lastEventId === 'string' ? req.query.lastEventId : undefined);

  let replayed = 0;
  if (lastEventId && mongoose.Types.ObjectId.isValid(lastEventId)) {
    try {
      const events = await NotificationEvent.find({
        branchId,
        _id: { $gt: new mongoose.Types.ObjectId(lastEventId) },
        'deliveries.channel': NotificationChannel.SSE,
      })
        .sort({ _id: 1 })
        .limit(REPLAY_LIMIT)
        .lean();
      for (const event of events) {
        writeSse(
          res,
          event.sseEvent || 'notification',
          { ...(event.sseData || {}), replay: true },
          String(event._id)
        );
        replayed++;
      }
    } catch (error) {
      console.error('[sse] Replay failed:', error);
    }
  }

  writeSse(res, 'connected', { branchId, userId: undefined, replayed });

  const heartbeat = setInterval(() => {
    try {
      res.write(': heartbeat\n\n');
    } catch {
      /* cleaned up on close */
    }
  }, HEARTBEAT_MS);
  heartbeat.unref?.();

  req.on('close', () => {
    clearInterval(heartbeat);
    const index = clients.findIndex((c) => c.id === clientId);
    if (index !== -1) clients.splice(index, 1);
  });
};

/** Broadcast an event to every connected admin client of a branch. */
export const broadcastToAdmin = (
  branchId: string,
  eventType: string,
  data: any,
  eventId?: string
) => {
  let sentCount = 0;
  for (const client of [...clients]) {
    if (client.branchId !== branchId) continue;

    if (client.res.writableEnded || client.res.destroyed) {
      const deadIndex = clients.indexOf(client);
      if (deadIndex !== -1) clients.splice(deadIndex, 1);
      continue;
    }

    try {
      writeSse(
        client.res,
        eventType,
        { ...(data || {}), timestamp: new Date().toISOString() },
        eventId
      );
      sentCount++;
    } catch {
      // Disconnected client; cleaned up on the next 'close' event.
    }
  }

  return sentCount;
};

export const getConnectedClientCount = (): number => clients.length;
