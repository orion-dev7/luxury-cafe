import { Request, Response } from 'express';
import { env } from '../config/env';

// Registry of connected SSE clients, keyed by branchId
interface SSEClient {
  id: string;
  res: Response;
  branchId: string;
}

const clients: SSEClient[] = [];
let clientIdCounter = 0;

/**
 * SSE endpoint — admin clients connect here to receive real-time events.
 * Events: draft-created, order-confirmed, order-updated, service-request
 *
 * @route   GET /api/admin/events
 * @access  Private (any authenticated staff)
 */
export const sseConnect = (req: Request, res: Response) => {
  const branchId = String(req.branchId || '');

  if (!branchId) {
    return res.status(400).json({ success: false, message: 'Branch ID required for SSE' });
  }

  // Cap open connections per branch so a flood of tabs can't exhaust memory.
  const MAX_CLIENTS_PER_BRANCH = env.SSE_MAX_CLIENTS;
  const branchClientCount = clients.filter(c => c.branchId === branchId).length;
  if (branchClientCount >= MAX_CLIENTS_PER_BRANCH) {
    return res.status(503).json({ success: false, message: 'Too many live connections for this branch' });
  }

  // Set SSE headers
  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache',
    'Connection': 'keep-alive',
    'X-Accel-Buffering': 'no', // Disable nginx buffering
  });
  res.flushHeaders?.();

  // Send initial connection event
  res.write(`data: ${JSON.stringify({ type: 'connected', branchId })}\n\n`);

  const clientId = String(++clientIdCounter);
  const client: SSEClient = { id: clientId, res, branchId };
  clients.push(client);

  // Keep-alive ping every 30s to prevent timeout
  const keepAlive = setInterval(() => {
    res.write(': keep-alive\n\n');
  }, 30000);

  // Cleanup on disconnect
  req.on('close', () => {
    clearInterval(keepAlive);
    const index = clients.findIndex(c => c.id === clientId);
    if (index !== -1) {
      clients.splice(index, 1);
    }
  });
};

/**
 * Broadcast an event to all connected admin clients for a specific branch.
 * This is called internally from other controllers (not an HTTP endpoint).
 */
export const broadcastToAdmin = (branchId: string, eventType: string, data: any) => {
  const payload = JSON.stringify({ type: eventType, ...data, timestamp: new Date().toISOString() });
  const message = `event: ${eventType}\ndata: ${payload}\n\n`;

  let sentCount = 0;
  clients.forEach(client => {
    if (client.branchId === branchId) {
      if (client.res.writableEnded || client.res.destroyed) {
        // Dead socket — drop it now instead of waiting for the 'close' event.
        const deadIndex = clients.indexOf(client);
        if (deadIndex !== -1) clients.splice(deadIndex, 1);
        return;
      }
      try {
        client.res.write(message);
        sentCount++;
      } catch (err) {
        // Client disconnected, will be cleaned up on next 'close' event
      }
    }
  });

  return sentCount;
};

/**
 * Get the current number of connected SSE clients (for debugging/health checks).
 */
export const getConnectedClientCount = (): number => {
  return clients.length;
};
