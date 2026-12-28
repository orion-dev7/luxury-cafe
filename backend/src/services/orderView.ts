import PaymentAttempt from '../models/PaymentAttempt';
import User from '../models/User';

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

/** Sanitized public order payload returned to the customer's browser. */
export const serializePublicOrder = (
  order: any,
  items: any[],
  branch: any,
  latestAttempt?: any
) => ({
  id: order._id,
  orderNumber: order.orderNumber,
  publicToken: order.publicToken,
  orderType: order.orderType,
  status: order.status,
  paymentStatus: order.paymentStatus,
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
  cancelledAt: order.cancelledAt,
  refundedAt: order.refundedAt,
  paymentMethod: order.paymentMethod,
  paymentReference: order.paymentReference,
  proofRequestNote:
    order.paymentStatus === 'NEEDS_PROOF' ? order.reviewNote || undefined : undefined,
  statusHistory: (Array.isArray(order.statusHistory) ? order.statusHistory : []).map(
    (entry: any) => ({
      status: entry.status,
      at: entry.at,
      note: entry.note,
    })
  ),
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
});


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
