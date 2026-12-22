import { Request, Response } from 'express';
import { env } from '../config/env';

interface SSEClient {
  id: string;
  res: Response;
  branchId: string;
}

const clients: SSEClient[] = [];
let clientIdCounter = 0;

/**
 * SSE endpoint for the admin dashboard. Clients pass the branch via the
 * `x-branch-id` header; the stream only carries that branch's events.
 *
 * @route   GET /api/admin/events
 * @access  Private
 */
export const sseConnect = (req: Request, res: Response) => {
  const branchId = String(req.branchId || '');

  if (!branchId) {
    return res.status(400).json({ success: false, message: 'Select a branch for live updates' });
  }

  const branchClientCount = clients.filter((c) => c.branchId === branchId).length;
  if (branchClientCount >= env.SSE_MAX_CLIENTS) {
    return res.status(503).json({ success: false, message: 'Too many live connections for this branch' });
  }

  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache',
    Connection: 'keep-alive',
    'X-Accel-Buffering': 'no',
  });
  res.flushHeaders?.();

  res.write(`data: ${JSON.stringify({ type: 'connected', branchId })}\n\n`);

  const clientId = String(++clientIdCounter);
  clients.push({ id: clientId, res, branchId });

  const keepAlive = setInterval(() => {
    res.write(': keep-alive\n\n');
  }, 30000);

  req.on('close', () => {
    clearInterval(keepAlive);
    const index = clients.findIndex((c) => c.id === clientId);
    if (index !== -1) clients.splice(index, 1);
  });
};

/** Broadcast an event to every connected admin client of a branch. */
export const broadcastToAdmin = (branchId: string, eventType: string, data: any) => {
  const payload = JSON.stringify({ type: eventType, ...data, timestamp: new Date().toISOString() });
  const message = `event: ${eventType}\ndata: ${payload}\n\n`;

  let sentCount = 0;
  for (const client of [...clients]) {
    if (client.branchId !== branchId) continue;

    if (client.res.writableEnded || client.res.destroyed) {
      const deadIndex = clients.indexOf(client);
      if (deadIndex !== -1) clients.splice(deadIndex, 1);
      continue;
    }

    try {
      client.res.write(message);
      sentCount++;
    } catch {
      // Disconnected client; cleaned up on the next 'close' event.
    }
  }

  return sentCount;
};

export const getConnectedClientCount = (): number => clients.length;
