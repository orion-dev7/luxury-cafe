import PaymentAttempt, { PaymentAttemptDecision } from '../models/PaymentAttempt';
import User from '../models/User';
import { cancelRequestStatusOf } from './cancelRequest';

/** Latest payment attempt for an order (may be null for unpaid orders). */
export const loadLatestAttempt = async (orderId: unknown) =>
  PaymentAttempt.findOne({ orderId }).sort({ createdAt: -1 }).lean();

/**
 * Customer-facing summary of the latest payment attempt. Never exposes raw
 * Verify.ET payloads, settlement-match internals, or admin audit notes.
 */
export const sanitizePublicAttempt = (attempt: any) =>
  attempt
    ? {
        id: attempt._id,
        bank: attempt.bank,
        reference: attempt.referenceRaw || attempt.reference,
        verifyStatus: attempt.verifyStatus,
        reason: attempt.reason,
        createdAt: attempt.createdAt,
      }
    : null;

const LEGACY_NOTE_CODE_RULES: Array<[RegExp, string]> = [
  [/payment rejected/i, 'PAYMENT_REJECTED'],
  [/new payment proof requested|proof requested/i, 'PROOF_REQUESTED'],
  [/refunded/i, 'PAYMENT_REFUNDED'],
  [/cash payment recorded/i, 'CASH_PAYMENT_RECORDED'],
  [/payment approved/i, 'PAYMENT_APPROVED'],
  [/payment verified|payment confirmed|marked paid/i, 'PAYMENT_CONFIRMED'],
  [/needs review/i, 'PAYMENT_NEEDS_REVIEW'],
  [/verification failed/i, 'PAYMENT_FAILED'],
  [/payment submitted|verification in progress/i, 'PAYMENT_SUBMITTED'],
  [/expired/i, 'PAYMENT_EXPIRED'],
  [/cancelled by customer/i, 'CUSTOMER_CANCELLED'],
  [/cancelled/i, 'ORDER_CANCELLED'],
  [/order created|created/i, 'ORDER_CREATED'],
  [/preparing|kitchen/i, 'ORDER_PREPARING'],
  [/ready/i, 'ORDER_READY'],
  [/out for delivery|rider/i, 'ORDER_OUT_FOR_DELIVERY'],
  [/completed|delivered/i, 'ORDER_COMPLETED'],
];

const STATUS_DEFAULT_CODE: Record<string, string> = {
  AWAITING_PAYMENT: 'ORDER_CREATED',
  PAID: 'PAYMENT_CONFIRMED',
  PREPARING: 'ORDER_PREPARING',
  READY: 'ORDER_READY',
  OUT_FOR_DELIVERY: 'ORDER_OUT_FOR_DELIVERY',
  COMPLETED: 'ORDER_COMPLETED',
  CANCELLED: 'ORDER_CANCELLED',
  EXPIRED: 'PAYMENT_EXPIRED',
};

/**
 * Map an internal history entry to a customer-safe machine code. Internal
 * free-text notes and staff ids are never returned on the public payload.
 */
export const publicStatusHistoryCode = (entry: any): string => {
  const stored = typeof entry?.code === 'string' ? entry.code.trim() : '';
  if (stored) return stored;
  const note = typeof entry?.note === 'string' ? entry.note : '';
  for (const [pattern, code] of LEGACY_NOTE_CODE_RULES) {
    if (pattern.test(note)) return code;
  }
  return STATUS_DEFAULT_CODE[entry?.status] || 'ORDER_UPDATED';
};

/** Sanitized public order payload returned to the customer's browser. */
export const serializePublicOrder = (
  order: any,
  items: any[],
  branch: any,
  latestAttempt?: any
) => {
  const statusHistory = (Array.isArray(order.statusHistory) ? order.statusHistory : [])
    .filter((entry: any) => entry && entry.status)
    .map((entry: any) => ({
      status: entry.status,
      at: entry.at,
      code: publicStatusHistoryCode(entry),
    }));

  const lastPaymentCode = [...statusHistory]
    .reverse()
    .find((entry) => entry.code === 'PAYMENT_REJECTED' || entry.code === 'PAYMENT_SUBMITTED')
    ?.code;

  const paymentRejected =
    order.paymentStatus === 'FAILED' &&
    (latestAttempt
      ? latestAttempt.reviewDecision === PaymentAttemptDecision.REJECTED
      : Boolean(order.rejectionReason) || lastPaymentCode === 'PAYMENT_REJECTED');

  return {
    id: order._id,
    orderNumber: order.orderNumber,
    publicToken: order.publicToken,
    orderType: order.orderType,
    status: order.status,
    paymentStatus: order.paymentStatus,
    paymentRejected,
    rejectionReason: paymentRejected ? order.rejectionReason || undefined : undefined,
    customerName: order.customerName,
    customerPhone: order.customerPhone,
    tableNumber: order.tableNumber,
    deliveryAddress: order.deliveryAddress,
    deliveryZoneName: order.deliveryZoneName,
    subtotal: order.subtotal,
    net: Math.round(((Number(order.total) || 0) - (Number(order.vat) || 0)) * 100) / 100,
    vat: order.vat,
    taxRate: branch?.taxRate ?? 15,
    deliveryFee: order.deliveryFee,
    total: order.total,
    notes: order.notes,
    expiresAt: order.expiresAt,
    createdAt: order.createdAt,
    updatedAt: order.updatedAt,
    paidAt: order.paidAt,
    cancelRequestedAt: order.cancelRequestedAt,
    cancelRequestNote: order.cancelRequestNote,
    cancelRequestStatus: cancelRequestStatusOf(order),
    cancelRequestResolvedAt: order.cancelRequestResolvedAt,
    cancelRequestDecisionNote: order.cancelRequestDecisionNote,
    cancelledAt: order.cancelledAt,
    refundedAt: order.refundedAt,
    paymentMethod: order.paymentMethod,
    paymentReference: order.paymentReference,
    proofRequestNote:
      order.paymentStatus === 'NEEDS_PROOF' ? order.reviewNote || undefined : undefined,
    statusHistory,
    latestPaymentAttempt: sanitizePublicAttempt(latestAttempt),
    branch: {
      id: branch?._id,
      name: branch?.name,
      nameAm: branch?.nameAm,
      nameOm: branch?.nameOm,
      tin: branch?.tin,
      slug: branch?.slug,
      phone: branch?.phone,
      address: branch?.address,
      logoUrl: branch?.settings?.logoUrl || null,
      taxRate: branch?.taxRate ?? 15,
      printProfile: branch?.settings?.printProfile || null,
      paymentAccounts: (branch?.paymentAccounts || []).map((account: any) => ({
        provider: account.provider,
        accountName: account.accountName,
        accountNumber: account.accountNumber,
        isDefault: account.isDefault,
        instructions: account.instructions,
      })),
    },
    items: items.map((item) => ({
      id: item._id,
      foodId: item.foodId,
      name: item.name,
      nameAm: item.nameAm,
      nameOm: item.nameOm,
      basePrice: item.basePrice ?? item.unitPrice,
      optionsPrice: item.optionsPrice ?? 0,
      selectedOptions: Array.isArray(item.selectedOptions) ? item.selectedOptions : [],
      unitPrice: item.unitPrice,
      quantity: item.quantity,
      subtotal: item.subtotal,
      notes: item.notes,
    })),
  };
};

/** Resolve reviewer ids to staff names for admin decision audit trails. */
export const resolveReviewerNames = async (
  ids: Array<string | undefined | null>
): Promise<Map<string, string>> => {
  const unique = [...new Set(ids.filter((id): id is string => Boolean(id)).map(String))].filter(
    (id) => /^[a-f0-9]{24}$/i.test(id)
  );
  if (unique.length === 0) return new Map();
  const users = await User.find({ _id: { $in: unique } }).select('name').lean();
  return new Map((users as any[]).map((user) => [String(user._id), String(user.name || '')]));
};
