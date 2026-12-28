import { env } from '../config/env';
import { OrderStatus, OrderType } from '../models/Order';
import { DeliveryStatus, NotificationChannel } from '../models/NotificationEvent';
import {
  BACKOFF_SCHEDULE_MS,
  MAX_DELIVERY_ATTEMPTS,
  computeDeliveryFailure,
  isDeliveryDue,
} from '../services/notify/backoff';
import { channelsForEvent, channelLabel } from '../services/notify/matrix';
import {
  SMS_MAX_LENGTH,
  clampSms,
  renderSmsTemplate,
  renderTelegramItemLines,
  renderTelegramMessage,
} from '../services/notify/templates';
import {
  buildCallbackData,
  buildOrderKeyboard,
  signTelegramCallback,
  verifyCallbackData,
} from '../services/notify/telegram';
import { SseTicketStore } from '../services/notify/sseTickets';
import { buildDedupeKey, buildDeliveries } from '../services/notify/outbox';
import { applyOrderStatusTransition, OrderTransitionError } from '../services/orderTransitions';
import {
  computeNextDailyRunAt,
  getLocalDayBounds,
  getZonedParts,
} from '../jobs/dailySummary';
import { afromessageProvider } from '../services/notify/sms';
import { createBranchSchema, updateBranchSchema } from '../validations/branch.schema';
import { createCategorySchema } from '../validations/category.schema';
import { createFoodSchema } from '../validations/food.schema';
import { sendTestNotificationSchema } from '../validations/notification.schema';

const ORDER_ID = '64b7f0c2a1b2c3d4e5f60718';

describe('outbox backoff', () => {
  it('follows the 5s → 30s → 2m → 10m → 1h schedule and dead-letters', () => {
    const now = new Date('2026-01-01T00:00:00.000Z');
    const delays = BACKOFF_SCHEDULE_MS;

    // Initial attempt + 5 retries: the first five failures use the schedule,
    // the next failure dead-letters.
    let attempts = 0;
    const seen: number[] = [];
    for (let i = 0; i < MAX_DELIVERY_ATTEMPTS; i++) {
      const outcome = computeDeliveryFailure(attempts, now);
      expect(outcome.status).toBe(DeliveryStatus.FAILED);
      attempts = outcome.attempts;
      seen.push(outcome.nextAttemptAt.getTime() - now.getTime());
    }
    expect(seen).toEqual([...delays]);

    const dead = computeDeliveryFailure(attempts, now);
    expect(dead.status).toBe(DeliveryStatus.DEAD);
    expect(dead.attempts).toBe(MAX_DELIVERY_ATTEMPTS + 1);
    expect(dead.nextAttemptAt).toEqual(now);
  });

  it('treats PENDING and retryable FAILED as due only after backoff + lease', () => {
    const now = new Date('2026-01-01T00:00:00.000Z');
    expect(isDeliveryDue({ status: DeliveryStatus.PENDING, nextAttemptAt: now }, now)).toBe(true);
    expect(
      isDeliveryDue(
        { status: DeliveryStatus.FAILED, nextAttemptAt: new Date(now.getTime() + 5000) },
        now
      )
    ).toBe(false);
    expect(
      isDeliveryDue(
        { status: DeliveryStatus.FAILED, nextAttemptAt: now, leaseUntil: new Date(now.getTime() + 60_000) },
        now
      )
    ).toBe(false);
    expect(
      isDeliveryDue(
        { status: DeliveryStatus.SENT, nextAttemptAt: now },
        now
      )
    ).toBe(false);
    expect(
      isDeliveryDue(
        { status: DeliveryStatus.DEAD, nextAttemptAt: now },
        now
      )
    ).toBe(false);
  });
});

describe('notification channel matrix', () => {
  it('routes order paid to dashboard, push and both Telegram targets', () => {
    expect(channelsForEvent('ORDER_PAID')).toEqual([
      NotificationChannel.SSE,
      NotificationChannel.PUSH,
      NotificationChannel.TELEGRAM_OWNER,
      NotificationChannel.TELEGRAM_BRANCH,
    ]);
  });

  it('adds SMS only when a customer phone is available', () => {
    expect(channelsForEvent('ORDER_OUT_FOR_DELIVERY')).not.toContain(
      NotificationChannel.SMS
    );
    expect(
      channelsForEvent('ORDER_OUT_FOR_DELIVERY', { customerPhone: '+251911223344' })
    ).toContain(NotificationChannel.SMS);
    expect(
      channelsForEvent('ORDER_READY', {
        orderType: OrderType.PICKUP,
        customerPhone: '+251911223344',
      })
    ).toContain(NotificationChannel.SMS);
    expect(
      channelsForEvent('ORDER_READY', {
        orderType: OrderType.DINE_IN,
        customerPhone: '+251911223344',
      })
    ).not.toContain(NotificationChannel.SMS);
  });

  it('routes customer cancellation requests to dashboard, push and both Telegram targets', () => {
    expect(channelsForEvent('ORDER_CANCEL_REQUESTED')).toEqual([
      NotificationChannel.SSE,
      NotificationChannel.PUSH,
      NotificationChannel.TELEGRAM_OWNER,
      NotificationChannel.TELEGRAM_BRANCH,
    ]);
  });

  it('allows explicit channel overrides and labels channels', () => {
    expect(
      channelsForEvent('SYSTEM', { channels: [NotificationChannel.SSE, NotificationChannel.SSE] })
    ).toEqual([NotificationChannel.SSE]);
    expect(channelLabel(NotificationChannel.TELEGRAM_BRANCH)).toBe('Telegram (branch group)');
    expect(channelLabel(NotificationChannel.SMS)).toBe('SMS');
  });
});

describe('notification templates', () => {
  it('renders English, Amharic and Afaan Oromoo SMS templates within 160 characters', () => {
    const longBranch = 'Luxury Café — Very Long Branch Name That Keeps Going And Going';
    const context = { orderNumber: '20260101-1234', branchName: longBranch, refundedAmount: 420 };
    for (const type of [
      'ORDER_PAID',
      'PAYMENT_NEEDS_REVIEW',
      'PAYMENT_FAILED',
      'ORDER_PREPARING',
      'ORDER_READY',
      'ORDER_OUT_FOR_DELIVERY',
      'ORDER_DELIVERED',
      'ORDER_CANCEL_REQUESTED',
      'ORDER_CANCELLED',
      'DAILY_SUMMARY',
      'SYSTEM',
    ]) {
      const en = renderSmsTemplate(type, context, 'en');
      const am = renderSmsTemplate(type, context, 'am');
      const om = renderSmsTemplate(type, context, 'om');
      expect(en.length).toBeLessThanOrEqual(SMS_MAX_LENGTH);
      expect(am.length).toBeLessThanOrEqual(SMS_MAX_LENGTH);
      expect(om.length).toBeLessThanOrEqual(SMS_MAX_LENGTH);
      expect(en.length).toBeGreaterThan(0);
      expect(am.length).toBeGreaterThan(0);
      expect(om.length).toBeGreaterThan(0);
    }
    expect(renderSmsTemplate('ORDER_PAID', context, 'am')).toMatch(/ሉክሸሪ/);
    const omPaid = renderSmsTemplate('ORDER_PAID', context, 'om');
    expect(omPaid).toContain('Kaffaltiin ajaja');
    expect(omPaid).toContain('20260101-1234');
    expect(renderSmsTemplate('ORDER_READY', context, 'om')).toContain('qophaa');
  });

  it('clamps SMS text without breaking the length limit', () => {
    const clamped = clampSms('a'.repeat(300));
    expect(clamped.length).toBeLessThanOrEqual(SMS_MAX_LENGTH);
    expect(clamped.endsWith('…')).toBe(true);
    expect(clampSms('  hello   world  ')).toBe('hello world');
  });

  it('renders Telegram message with order, customer and total', () => {
    const text = renderTelegramMessage('ORDER_PAID', {
      orderNumber: '1001',
      customerName: 'Hanna',
      total: 420,
      branchName: 'Luxury Café — Bole',
    });
    expect(text).toContain('Order #1001');
    expect(text).toContain('Hanna');
    expect(text).toContain('420.00 ETB');
    expect(text).toContain('Luxury Café — Bole');
  });

  it('appends localized item and option lines to Telegram order messages', () => {
    const items = [
      {
        name: 'Doro Wat',
        nameAm: 'ዶሮ ወጥ',
        nameOm: 'Doro Waat',
        quantity: 2,
        selectedOptions: [
          {
            optionName: 'Spicy',
            optionNameAm: 'ቅመም',
            optionNameOm: 'Qaraa',
          },
        ],
      },
      {
        name: 'Buna',
        nameAm: 'ቡና',
        nameOm: 'Buna',
        quantity: 1,
        selectedOptions: [],
      },
    ];
    const payload = {
      orderNumber: '1003',
      customerName: 'Hanna',
      total: 520,
      branchName: 'Luxury Café — Bole',
      items,
    };
    const en = renderTelegramMessage('ORDER_PAID', payload, 'en');
    expect(en).toContain('2× Doro Wat (Spicy)');
    expect(en).toContain('1× Buna');

    const am = renderTelegramMessage('ORDER_PAID', payload, 'am');
    expect(am).toContain('2× ዶሮ ወጥ (ቅመም)');
    expect(am).toContain('1× ቡና');

    const om = renderTelegramMessage('ORDER_PAID', payload, 'om');
    expect(om).toContain('2× Doro Waat (Qaraa)');
    expect(om).toContain('1× Buna');

    expect(renderTelegramItemLines(items, 'en')).toBe(
      '2× Doro Wat (Spicy)\n1× Buna'
    );
    expect(renderTelegramItemLines([], 'en')).toBe('');
    expect(renderTelegramMessage('DAILY_SUMMARY', payload, 'en')).not.toContain(
      '2× Doro Wat'
    );
  });

  it('renders Amharic and Afaan Oromoo Telegram messages', () => {
    const payload = {
      orderNumber: '1002',
      customerName: 'Tolasa',
      total: 250,
      branchName: 'Luxury Café — Bole',
    };
    const am = renderTelegramMessage('ORDER_PAID', payload, 'am');
    expect(am).toContain('ትዕዛዝ #1002');
    expect(am).toContain('Tolasa');
    expect(am).toContain('250.00 ETB');

    const om = renderTelegramMessage('ORDER_PAID', payload, 'om');
    expect(om).toContain('Ajajni #1002');
    expect(om).toContain('Tolasa');
    expect(om).toContain('250.00 ETB');
    const omPreparing = renderTelegramMessage('ORDER_PREPARING', { orderNumber: '1002' }, 'om');
    expect(omPreparing).toContain("qophaa'aa jira");
    const omCancelled = renderTelegramMessage(
      'ORDER_CANCELLED',
      { orderNumber: '1002', refundedAmount: 120 },
      'om'
    );
    expect(omCancelled).toContain('haqame');
    expect(omCancelled).toContain('deebii 120 ETB');

    const enRequest = renderTelegramMessage(
      'ORDER_CANCEL_REQUESTED',
      { orderNumber: '1004', reason: 'Ordered by mistake', branchName: 'Bole' },
      'en'
    );
    expect(enRequest).toContain('Cancellation requested');
    expect(enRequest).toContain('#1004');
    expect(enRequest).toContain('Ordered by mistake');

    const amRequest = renderTelegramMessage(
      'ORDER_CANCEL_REQUESTED',
      { orderNumber: '1004', reason: 'በስህተት ታዝዟል' },
      'am'
    );
    expect(amRequest).toContain('የስረዛ ጥያቄ');

    const omRequest = renderTelegramMessage(
      'ORDER_CANCEL_REQUESTED',
      { orderNumber: '1004' },
      'om'
    );
    expect(omRequest).toContain('Gaaffii haquu');
  });
});

describe('Phase 8 localization schemas', () => {
  it('accepts Oromo names, branch TIN and receipt print profile language', () => {
    const branch = createBranchSchema.parse({
      name: 'Bole',
      nameAm: 'ቦሌ',
      nameOm: 'Boolee',
      tin: '0001234567',
      settings: {
        printProfile: {
          paperWidth: 80,
          headerText: 'Luxury Café',
          footerText: 'Galatoomaa!',
          showLogo: true,
          itemNameLanguage: 'om',
        },
      },
    });
    expect(branch.nameOm).toBe('Boolee');
    expect(branch.tin).toBe('0001234567');
    expect(branch.settings?.printProfile?.itemNameLanguage).toBe('om');

    expect(
      updateBranchSchema.parse({ tin: '123', settings: { printProfile: { itemNameLanguage: 'am' } } })
        .settings?.printProfile?.itemNameLanguage
    ).toBe('am');
    expect(() =>
      createBranchSchema.parse({ name: 'Bole', settings: { printProfile: { itemNameLanguage: 'fr' } } })
    ).toThrow();
  });

  it('accepts category and food Oromo fields and rejects oversized values', () => {
    const category = createCategorySchema.parse({ name: 'Drinks', nameAm: 'መጠጦች', nameOm: 'Dhugaatii' });
    expect(category.nameOm).toBe('Dhugaatii');

    const food = createFoodSchema.parse({
      name: 'Coffee',
      nameAm: 'ቡና',
      nameOm: 'Buna',
      categoryId: '64b7f0c2a1b2c3d4e5f60718',
      description: 'Fresh roasted',
      descriptionAm: 'ትኩስ የተቆላ',
      descriptionOm: 'Buna haaraa',
      price: 120,
    });
    expect(food.nameOm).toBe('Buna');
    expect(food.descriptionOm).toBe('Buna haaraa');

    expect(() => createCategorySchema.parse({ name: 'Drinks', nameOm: 'x'.repeat(101) })).toThrow();
    expect(() =>
      createFoodSchema.parse({ name: 'Tea', categoryId: '64b7f0c2a1b2c3d4e5f60718', price: 1, nameOm: 'x'.repeat(201) })
    ).toThrow();
  });

  it('accepts notification test language in en/am/om only', () => {
    const parsed = sendTestNotificationSchema.parse({
      channel: 'SMS',
      phone: '+251911223344',
      language: 'om',
    });
    expect(parsed.language).toBe('om');
    expect(sendTestNotificationSchema.parse({ channel: 'SSE' }).language).toBeUndefined();
    expect(() =>
      sendTestNotificationSchema.parse({ channel: 'SSE', language: 'fr' })
    ).toThrow();
  });
});

describe('Telegram callback signing and keyboards', () => {
  it('round-trips signed callback data and rejects tampering', () => {
    const data = buildCallbackData(ORDER_ID, 'prep');
    expect(data.length).toBeLessThanOrEqual(64);
    expect(verifyCallbackData(data)).toEqual({ orderId: ORDER_ID, action: 'prep' });
    expect(verifyCallbackData(`${ORDER_ID}:ready:${signTelegramCallback(ORDER_ID, 'prep')}`)).toBeNull();
    expect(verifyCallbackData(`${ORDER_ID}:prep:0000000000000000`)).toBeNull();
    expect(verifyCallbackData('not-an-order:prep:abc')).toBeNull();
    expect(verifyCallbackData(`${ORDER_ID}:bogus:${signTelegramCallback(ORDER_ID, 'bogus')}`)).toBeNull();
  });

  it('builds state-appropriate inline buttons with a View link', () => {
    const paid = buildOrderKeyboard({ _id: ORDER_ID, status: OrderStatus.PAID });
    expect(paid?.inline_keyboard[0][0].callback_data).toBe(buildCallbackData(ORDER_ID, 'prep'));
    expect(paid?.inline_keyboard[0][0].text).toContain('Preparing');
    expect(paid?.inline_keyboard[1][0].url).toContain('/admin/orders');

    const preparing = buildOrderKeyboard({ _id: ORDER_ID, status: OrderStatus.PREPARING });
    expect(preparing?.inline_keyboard[0][0].text).toContain('Ready');

    const readyDelivery = buildOrderKeyboard({
      _id: ORDER_ID,
      status: OrderStatus.READY,
      orderType: OrderType.DELIVERY,
    });
    expect(readyDelivery?.inline_keyboard[0][0].text).toContain('Out for delivery');

    const readyPickup = buildOrderKeyboard({
      _id: ORDER_ID,
      status: OrderStatus.READY,
      orderType: OrderType.PICKUP,
    });
    expect(readyPickup?.inline_keyboard[0][0].text).toContain('Completed');

    const outForDelivery = buildOrderKeyboard({
      _id: ORDER_ID,
      status: OrderStatus.OUT_FOR_DELIVERY,
    });
    expect(outForDelivery?.inline_keyboard[0][0].text).toContain('Delivered');
  });
});

describe('SSE ticket store', () => {
  it('issues single-use tickets that expire after the TTL', () => {
    const store = new SseTicketStore(60_000, 2);
    const issued = store.issue('user-1', 'branch-1', 1000);
    expect(store.consume(issued.ticket, 1500)).toEqual({
      userId: 'user-1',
      branchId: 'branch-1',
      expiresAt: 61_000,
    });
    // second use fails
    expect(store.consume(issued.ticket, 1500)).toBeNull();

    const expired = store.issue('user-1', 'branch-1', 1000);
    expect(store.consume(expired.ticket, 1000 + 60_000)).toBeNull();

    expect(store.consume('', 0)).toBeNull();
    expect(store.consume(undefined, 0)).toBeNull();
  });

  it('caps the number of outstanding tickets', () => {
    const store = new SseTicketStore(60_000, 2);
    const a = store.issue('u', 'b', 0);
    store.issue('u', 'b', 0);
    const c = store.issue('u', 'b', 0);
    expect(store.size()).toBe(2);
    expect(store.consume(a.ticket, 1)).toBeNull();
    expect(store.consume(c.ticket, 1)).not.toBeNull();
  });
});

describe('outbox event building', () => {
  it('builds stable dedupe keys and marks SSE deliveries sent', () => {
    const now = new Date('2026-01-01T00:00:00.000Z');
    expect(buildDedupeKey({ type: 'ORDER_PAID', branchId: 'b1', orderId: ORDER_ID })).toBe(
      `ORDER_PAID:${ORDER_ID}`
    );
    expect(buildDedupeKey({ type: 'DAILY_SUMMARY', branchId: 'b1' })).toBe(
      'DAILY_SUMMARY:b1'
    );
    expect(
      buildDedupeKey({ type: 'TEST', branchId: 'b1', dedupeKey: 'custom-key' })
    ).toBe('custom-key');

    const deliveries = buildDeliveries(
      [NotificationChannel.SSE, NotificationChannel.PUSH, NotificationChannel.SMS],
      now
    );
    expect(deliveries).toHaveLength(3);
    expect(deliveries[0]).toMatchObject({
      channel: NotificationChannel.SSE,
      status: DeliveryStatus.SENT,
      attempts: 1,
      sentAt: now,
    });
    expect(deliveries[1]).toMatchObject({
      channel: NotificationChannel.PUSH,
      status: DeliveryStatus.PENDING,
      attempts: 0,
    });
  });
});

describe('order transition rules', () => {
  it('refuses to move unpaid orders to the kitchen', async () => {
    await expect(
      applyOrderStatusTransition(
        { status: OrderStatus.AWAITING_PAYMENT },
        OrderStatus.PREPARING
      )
    ).rejects.toBeInstanceOf(OrderTransitionError);
  });

  it('rejects invalid transitions on paid orders', async () => {
    await expect(
      applyOrderStatusTransition({ status: OrderStatus.PAID }, OrderStatus.COMPLETED)
    ).rejects.toBeInstanceOf(OrderTransitionError);
  });
});

describe('daily summary scheduling (Africa/Addis_Ababa)', () => {
  it('computes the next 21:00 local run time', () => {
    // 2026-01-01 10:00 EAT = 07:00 UTC
    const morning = new Date('2026-01-01T07:00:00.000Z');
    const next = computeNextDailyRunAt(morning, 21, 'Africa/Addis_Ababa');
    // 21:00 EAT = 18:00 UTC same day
    expect(next.toISOString()).toBe('2026-01-01T18:00:00.000Z');

    // 22:00 EAT = 19:00 UTC → next day 21:00 EAT
    const late = new Date('2026-01-01T19:00:00.000Z');
    expect(computeNextDailyRunAt(late, 21, 'Africa/Addis_Ababa').toISOString()).toBe(
      '2026-01-02T18:00:00.000Z'
    );
  });

  it('computes local day bounds and date key', () => {
    const now = new Date('2026-01-01T20:00:00.000Z'); // 23:00 EAT
    const parts = getZonedParts(now, 'Africa/Addis_Ababa');
    expect(parts).toMatchObject({ year: 2026, month: 1, day: 1, hour: 23 });
    const bounds = getLocalDayBounds(now, 'Africa/Addis_Ababa');
    // local midnight = 21:00 UTC previous day
    expect(bounds.start.toISOString()).toBe('2025-12-31T21:00:00.000Z');
    expect(bounds.end.toISOString()).toBe('2026-01-01T21:00:00.000Z');
    expect(bounds.dateKey).toBe('2026-01-01');
  });
});

describe('AfroMessage SMS adapter', () => {
  const originalProvider = env.SMS_PROVIDER;
  const originalKey = env.AFROMESSAGE_API_KEY;
  const originalSender = env.AFROMESSAGE_SENDER_ID;
  const originalApiBase = env.API_BASE_URL;
  const originalFetch = global.fetch;

  afterEach(() => {
    env.SMS_PROVIDER = originalProvider;
    env.AFROMESSAGE_API_KEY = originalKey;
    env.AFROMESSAGE_SENDER_ID = originalSender;
    env.API_BASE_URL = originalApiBase;
    global.fetch = originalFetch;
  });

  it('sends Bearer-authenticated JSON with to/from/message and callback', async () => {
    env.SMS_PROVIDER = 'afromessage';
    env.AFROMESSAGE_API_KEY = 'test-key';
    env.AFROMESSAGE_SENDER_ID = 'LUXCAFE';
    env.API_BASE_URL = 'https://api.example.com';
    const fetchMock = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ acknowledge: 'success', response: { message_id: 'msg-123' } }),
    });
    global.fetch = fetchMock as unknown as typeof fetch;

    const result = await afromessageProvider.send({
      to: '+251911223344',
      message: 'Luxury Café: test',
    });

    expect(result).toEqual({ ok: true, providerMessageId: 'msg-123' });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, options] = fetchMock.mock.calls[0];
    expect(url).toBe('https://api.afromessage.com/api/send');
    expect(options.headers.Authorization).toBe('Bearer test-key');
    const body = JSON.parse(options.body);
    expect(body).toMatchObject({
      to: '+251911223344',
      from: 'LUXCAFE',
      message: 'Luxury Café: test',
      callback: 'https://api.example.com/api/webhooks/afromessage',
    });
  });

  it('marks provider errors as failed attempts (retryable)', async () => {
    env.SMS_PROVIDER = 'afromessage';
    env.AFROMESSAGE_API_KEY = 'test-key';
    env.AFROMESSAGE_SENDER_ID = 'LUXCAFE';
    const fetchMock = jest.fn().mockResolvedValue({
      ok: false,
      status: 503,
      json: async () => ({ acknowledge: 'error', response: { errors: ['down'] } }),
    });
    global.fetch = fetchMock as unknown as typeof fetch;

    const result = await afromessageProvider.send({
      to: '+251911223344',
      message: 'hello',
    });
    expect(result.ok).toBe(false);
    expect(result.skipped).toBeUndefined();
    expect(result.error).toContain('down');
  });

  it('skips when not configured', async () => {
    env.SMS_PROVIDER = 'afromessage';
    env.AFROMESSAGE_API_KEY = '';
    env.AFROMESSAGE_SENDER_ID = '';
    const result = await afromessageProvider.send({ to: '+251911223344', message: 'x' });
    expect(result.ok).toBe(false);
    expect(result.skipped).toBe(true);
  });
});
