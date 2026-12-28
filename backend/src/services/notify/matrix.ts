import { NotificationChannel } from '../../models/NotificationEvent';
import { OrderType } from '../../models/Order';

export interface EventContext {
  orderType?: string;
  customerPhone?: string;
  /** Explicit channel override, e.g. for admin test messages. */
  channels?: NotificationChannel[];
}

/**
 * Default channel matrix from the rebuild plan (§4.2). SMS is only sent when a
 * customer phone is present; pickup-ready and delivery updates go to the
 * customer. Configurable channels can be overridden on SYSTEM/test events.
 */
export const channelsForEvent = (
  eventType: string,
  context: EventContext = {}
): NotificationChannel[] => {
  if (Array.isArray(context.channels) && context.channels.length > 0) {
    return [...new Set(context.channels)];
  }

  switch (eventType) {
    case 'ORDER_PAID':
      return [
        NotificationChannel.SSE,
        NotificationChannel.PUSH,
        NotificationChannel.TELEGRAM_OWNER,
        NotificationChannel.TELEGRAM_BRANCH,
      ];
    case 'PAYMENT_NEEDS_REVIEW':
      return [
        NotificationChannel.SSE,
        NotificationChannel.PUSH,
        NotificationChannel.TELEGRAM_OWNER,
        NotificationChannel.TELEGRAM_BRANCH,
      ];
    case 'PAYMENT_FAILED':
      return [NotificationChannel.SSE, NotificationChannel.TELEGRAM_OWNER];
    case 'ORDER_PREPARING':
      return [NotificationChannel.SSE, NotificationChannel.TELEGRAM_BRANCH];
    case 'ORDER_READY': {
      const channels: NotificationChannel[] = [
        NotificationChannel.SSE,
        NotificationChannel.PUSH,
        NotificationChannel.TELEGRAM_OWNER,
        NotificationChannel.TELEGRAM_BRANCH,
      ];
      if (context.orderType === OrderType.PICKUP && context.customerPhone) {
        channels.push(NotificationChannel.SMS);
      }
      return channels;
    }
    case 'ORDER_OUT_FOR_DELIVERY': {
      const channels: NotificationChannel[] = [
        NotificationChannel.SSE,
        NotificationChannel.TELEGRAM_OWNER,
        NotificationChannel.TELEGRAM_BRANCH,
      ];
      if (context.customerPhone) channels.push(NotificationChannel.SMS);
      return channels;
    }
    case 'ORDER_DELIVERED': {
      const channels: NotificationChannel[] = [
        NotificationChannel.SSE,
        NotificationChannel.TELEGRAM_BRANCH,
      ];
      if (context.customerPhone) channels.push(NotificationChannel.SMS);
      return channels;
    }
    case 'ORDER_CANCEL_REQUESTED':
      return [
        NotificationChannel.SSE,
        NotificationChannel.PUSH,
        NotificationChannel.TELEGRAM_OWNER,
        NotificationChannel.TELEGRAM_BRANCH,
      ];
    case 'ORDER_CANCELLED': {
      const channels: NotificationChannel[] = [
        NotificationChannel.SSE,
        NotificationChannel.TELEGRAM_OWNER,
        NotificationChannel.TELEGRAM_BRANCH,
      ];
      if (context.customerPhone) channels.push(NotificationChannel.SMS);
      return channels;
    }
    case 'DAILY_SUMMARY':
      return [NotificationChannel.TELEGRAM_OWNER];
    default:
      return [NotificationChannel.SSE, NotificationChannel.PUSH];
  }
};

/** Human-readable label for the admin delivery log. */
export const channelLabel = (channel: NotificationChannel | string): string => {
  switch (channel) {
    case NotificationChannel.SSE:
      return 'Dashboard';
    case NotificationChannel.PUSH:
      return 'Web Push';
    case NotificationChannel.TELEGRAM_OWNER:
      return 'Telegram (owner DM)';
    case NotificationChannel.TELEGRAM_BRANCH:
      return 'Telegram (branch group)';
    case NotificationChannel.SMS:
      return 'SMS';
    default:
      return String(channel);
  }
};
