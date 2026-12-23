import crypto from 'crypto';

export interface SseTicketData {
  userId: string;
  branchId: string;
  expiresAt: number;
}

export interface IssuedSseTicket {
  ticket: string;
  expiresAt: string;
}

/**
 * In-memory, single-use SSE tickets (60s TTL). Access tokens should never be
 * placed in EventSource URLs; the short-lived ticket is exchanged once.
 */
export class SseTicketStore {
  private tickets = new Map<string, SseTicketData>();

  constructor(
    private readonly ttlMs: number = 60_000,
    private readonly maxTickets: number = 2_000
  ) {}

  issue(userId: string, branchId: string, now: number = Date.now()): IssuedSseTicket {
    this.prune(now);
    if (this.tickets.size >= this.maxTickets) {
      const oldest = this.tickets.keys().next().value;
      if (oldest) this.tickets.delete(oldest);
    }
    const ticket = crypto.randomBytes(24).toString('base64url');
    const expiresAt = now + this.ttlMs;
    this.tickets.set(ticket, { userId, branchId, expiresAt });
    return { ticket, expiresAt: new Date(expiresAt).toISOString() };
  }

  /** Validate and consume a ticket (single-use). */
  consume(ticket: unknown, now: number = Date.now()): SseTicketData | null {
    if (typeof ticket !== 'string' || !ticket) return null;
    const data = this.tickets.get(ticket);
    if (!data) return null;
    this.tickets.delete(ticket);
    if (data.expiresAt <= now) return null;
    return data;
  }

  prune(now: number = Date.now()): void {
    for (const [key, data] of this.tickets.entries()) {
      if (data.expiresAt <= now) this.tickets.delete(key);
    }
  }

  size(): number {
    return this.tickets.size;
  }
}

export const sseTicketStore = new SseTicketStore();
