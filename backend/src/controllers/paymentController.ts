import { Request, Response } from 'express';
import mongoose from 'mongoose';
import Order, { OrderStatus, PaymentStatus } from '../models/Order';
import OrderItem from '../models/OrderItem';
import Branch from '../models/Branch';
import PaymentAttempt, {
  PaymentAttemptDecision,
  PaymentSubmittedBy,
} from '../models/PaymentAttempt';
import Notification, { NotificationType } from '../models/Notification';
import { accessibleBranchIds } from '../middlewares/authMiddleware';
import { createNotification } from '../utils/notification';
import { isExpiredUnpaid, markOrderExpired } from '../services/orderLifecycle';
import {
  PaymentServiceError,
  notifyOrderPaid,
  pickSettlementAccount,
  submitReference,
} from '../services/paymentService';
import {
  loadLatestAttempt,
  resolveReviewerNames,
  serializePublicOrder,
} from '../services/orderView';
import { bankToPaymentMethod, normalizePhone } from '../services/verify/references';
import { evaluateApprovalGuard } from '../services/paymentGuardrails';
import { evaluateRefundPolicy } from '../services/refundPolicy';
import type { VerifyScreenshot } from '../services/verify/provider';
import cloudinary from '../utils/cloudinary';
import { env } from '../config/env';

const branchFilter = async (req: Request): Promise<Record<string, unknown>> => {
  if (req.branchId) return { branchId: req.branchId };
  return { branchId: { $in: await accessibleBranchIds(req.user!) } };
};

const isValidId = (value: unknown): boolean =>
  typeof value === 'string' && mongoose.Types.ObjectId.isValid(value);

const attachItems = async (orders: any[]) => {
  const ids = orders.map((o) => o._id);
  const items = await OrderItem.find({ orderId: { $in: ids } }).lean();
  const byOrder = new Map<string, any[]>();
  for (const item of items) {
    const key = String(item.orderId);
    if (!byOrder.has(key)) byOrder.set(key, []);
    byOrder.get(key)!.push({ ...item, id: item._id });
  }
  return orders.map((order) => ({
    ...order,
    id: order._id,
    items: byOrder.get(String(order._id)) || [],
  }));
};

/** Attach payment attempts (newest first) + latestAttempt for review evidence. */
const attachAttempts = async (orders: any[]) => {
  const ids = orders.map((o) => o._id);
  if (ids.length === 0) return orders;
  const attempts = await PaymentAttempt.find({ orderId: { $in: ids } })
    .sort({ createdAt: -1 })
    .lean();
  const byOrder = new Map<string, any[]>();
  for (const attempt of attempts) {
    const key = String(attempt.orderId);
    if (!byOrder.has(key)) byOrder.set(key, []);
    byOrder.get(key)!.push({ ...attempt, id: attempt._id });
  }
  return orders.map((order) => {
    const list = byOrder.get(String(order._id)) || [];
    return {
      ...order,
      paymentAttempts: list,
      latestAttempt: list[0] ?? null,
    };
  });
};

const enrichOrders = async (orders: any[]) => {
  const enriched = await attachAttempts(await attachItems(orders));
  const names = await resolveReviewerNames(
    enriched.flatMap((order: any) => [
      order.reviewedBy,
      ...(order.paymentAttempts || []).map((attempt: any) => attempt.reviewedBy),
    ])
  );
  return enriched.map((order: any) => {
    const paymentAttempts = (order.paymentAttempts || []).map((attempt: any) => ({
      ...attempt,
      reviewedByName: attempt.reviewedBy ? names.get(String(attempt.reviewedBy)) || undefined : undefined,
    }));
    return {
      ...order,
      reviewedByName: order.reviewedBy ? names.get(String(order.reviewedBy)) || undefined : undefined,
      paymentAttempts,
      latestAttempt: paymentAttempts[0] ?? null,
    };
  });
};

const loadOrder = async (req: Request) => {
  const orderId = req.params.orderId || req.params.id;
  if (!isValidId(orderId)) return null;
  return Order.findOne({
    _id: orderId,
    ...(await branchFilter(req)),
  });
};

const loadLatestAttemptDoc = async (orderId: unknown) =>
  PaymentAttempt.findOne({ orderId }).sort({ createdAt: -1 });

// @desc    Payment queue counts for the sidebar badge
// @route   GET /api/admin/payments/summary
// @access  Private
export const getPaymentsSummary = async (req: Request, res: Response) => {
  try {
    const scope = await branchFilter(req);
    const openStatus = { $nin: [OrderStatus.CANCELLED, OrderStatus.COMPLETED] };

    const [needsReviewCount, queueCount, awaitingCount] = await Promise.all([
      Order.countDocuments({
        ...scope,
        status: openStatus,
        paymentStatus: {
          $in: [PaymentStatus.SUBMITTED, PaymentStatus.VERIFYING, PaymentStatus.NEEDS_REVIEW],
        },
      }),
      Order.countDocuments({
        ...scope,
        status: openStatus,
        paymentStatus: {
          $in: [PaymentStatus.SUBMITTED, PaymentStatus.VERIFYING, PaymentStatus.NEEDS_REVIEW],
        },
      }),
      Order.countDocuments({
        ...scope,
        $or: [
          {
            status: OrderStatus.AWAITING_PAYMENT,
            paymentStatus: {
              $in: [PaymentStatus.UNPAID, PaymentStatus.FAILED, PaymentStatus.NEEDS_PROOF],
            },
          },
          {
            status: OrderStatus.EXPIRED,
            paymentStatus: {
              $in: [PaymentStatus.UNPAID, PaymentStatus.FAILED, PaymentStatus.NEEDS_PROOF],
            },
          },
        ],
      }),
    ]);

    res.status(200).json({
      success: true,
      data: { needsReviewCount, queueCount, awaitingCount },
    });
  } catch (error) {
    console.error('Payments summary error:', error);
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Payment review queue + unpaid orders awaiting payment
// @route   GET /api/admin/payments
// @access  Private
export const getPayments = async (req: Request, res: Response) => {
  try {
    const scope = await branchFilter(req);

    const [queue, awaiting] = await Promise.all([
      Order.find({
        ...scope,
        paymentStatus: {
          $in: [PaymentStatus.SUBMITTED, PaymentStatus.VERIFYING, PaymentStatus.NEEDS_REVIEW],
        },
        status: { $nin: [OrderStatus.CANCELLED, OrderStatus.COMPLETED] },
      })
        .sort({ createdAt: -1 })
        .limit(100)
        .lean(),
      Order.find({
        ...scope,
        $or: [
          {
            status: OrderStatus.AWAITING_PAYMENT,
            paymentStatus: {
              $in: [PaymentStatus.UNPAID, PaymentStatus.FAILED, PaymentStatus.NEEDS_PROOF],
            },
          },
          {
            status: OrderStatus.EXPIRED,
            paymentStatus: {
              $in: [PaymentStatus.UNPAID, PaymentStatus.FAILED, PaymentStatus.NEEDS_PROOF],
            },
          },
        ],
      })
        .sort({ createdAt: -1 })
        .limit(100)
        .lean(),
    ]);

    res.status(200).json({
      success: true,
      data: {
        queue: await enrichOrders(queue),
        awaiting: await enrichOrders(awaiting),
      },
    });
  } catch {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Customer submits a transaction reference (+ optional screenshot)
// @route   POST /api/public/orders/:token/payment
// @access  Public (token-scoped)
export const submitPublicPayment = async (req: Request, res: Response) => {
  try {
    const token = String(req.params.token || '');
    const order = await Order.findOne({ publicToken: token });
    if (!order) {
      return res.status(404).json({ success: false, message: 'Order not found' });
    }

    const file = (req as any).file as
      | { buffer: Buffer; mimetype: string; originalname?: string }
      | undefined;
    let screenshot: VerifyScreenshot | undefined;
    let screenshotUrl: string | undefined;

    if (file?.buffer) {
      screenshot = {
        buffer: file.buffer,
        mimeType: file.mimetype,
        filename: file.originalname || 'receipt.jpg',
      };
      const cloudinaryConfigured = Boolean(
        env.CLOUDINARY_CLOUD_NAME && env.CLOUDINARY_API_KEY && env.CLOUDINARY_API_SECRET
      );
      if (cloudinaryConfigured) {
        try {
          const uploaded = await cloudinary.uploader.upload(
            `data:${file.mimetype};base64,${file.buffer.toString('base64')}`,
            {
              folder: 'luxury-cafe/payment-proofs',
              resource_type: 'image',
            }
          );
          screenshotUrl = (uploaded as any)?.secure_url;
        } catch (uploadError) {
          // The screenshot is optional evidence — never lose the reference
          // submission because the storage copy failed.
          console.error('[payments] Screenshot upload failed:', uploadError);
        }
      }
    }

    const result = await submitReference({
      order,
      bank: req.body?.bank,
      reference: req.body?.reference,
      phone: normalizePhone(req.body?.phone),
      screenshot,
      screenshotUrl,
      submittedBy: PaymentSubmittedBy.CUSTOMER,
    });

    const [items, branch, latestAttempt] = await Promise.all([
      OrderItem.find({ orderId: order._id }).lean(),
      Branch.findById(order.branchId).lean(),
      loadLatestAttempt(order._id),
    ]);

    const orderObj =
      typeof result.order.toObject === 'function'
        ? result.order.toObject()
        : result.order;

    res.status(200).json({
      success: true,
      data: serializePublicOrder(orderObj, items, branch, latestAttempt),
    });
  } catch (error) {
    if (error instanceof PaymentServiceError) {
      return res.status(error.status).json({
        success: false,
        message: error.message,
        code: error.code,
      });
    }
    console.error('Submit public payment error:', error);
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Manually approve a payment (owner or branch admin) — audited
// @route   POST /api/admin/payments/:orderId/approve
// @access  Private
export const approvePayment = async (req: Request, res: Response) => {
  try {
    const order = await loadOrder(req);
    if (!order) {
      return res.status(404).json({ success: false, message: 'Order not found' });
    }
    if (order.paymentStatus === PaymentStatus.PAID || order.status === OrderStatus.COMPLETED) {
      return res.status(409).json({ success: false, message: 'This order is already paid' });
    }
    if (order.status === OrderStatus.CANCELLED) {
      return res.status(409).json({ success: false, message: 'This order was cancelled' });
    }
    if (order.status === OrderStatus.EXPIRED) {
      return res.status(409).json({
        success: false,
        message: 'This order has expired and can no longer be paid',
        code: 'ORDER_EXPIRED',
      });
    }
    // Expired unpaid orders must never be marked paid. Persist the transition
    // so the customer sees EXPIRED on their tracking page immediately.
    if (markOrderExpired(order)) {
      await order.save();
      return res.status(409).json({
        success: false,
        message: 'This order has expired and can no longer be paid',
        code: 'ORDER_EXPIRED',
      });
    }

    const body = req.body || {};
    const note = typeof body.note === 'string' ? body.note.trim().slice(0, 300) : '';
    const now = new Date();
    const attempt = await loadLatestAttemptDoc(order._id);

    // Approval requires a fresh, reviewable payment proof. Orders without a
    // proof (or with a decided one) must go through the audited cash exception
    // path, and mismatched/unverified attempts need an explicit confirmation.
    const guardError = evaluateApprovalGuard(
      attempt,
      Number(order.total) || 0,
      body.confirmMismatch === true
    );
    if (guardError) {
      return res.status(guardError.status).json({
        success: false,
        message: guardError.message,
        code: guardError.code,
      });
    }

    order.status = OrderStatus.PAID;
    order.paymentStatus = PaymentStatus.PAID;
    order.paidAt = now;
    order.paidAmount =
      typeof attempt?.verifiedAmount === 'number' && attempt.verifiedAmount > 0
        ? attempt.verifiedAmount
        : order.total;
    if (typeof body.reference === 'string' && body.reference.trim()) {
      order.paymentReference = body.reference.trim().slice(0, 120);
    } else if (!order.paymentReference && attempt) {
      order.paymentReference = attempt.referenceRaw || attempt.reference;
    }
    if (typeof body.account === 'string' && body.account.trim()) {
      order.paymentAccount = body.account.trim().slice(0, 120);
    } else if (!order.paymentAccount) {
      const submittedAccount = attempt?.rawSubmit?.settlementAccount;
      if (typeof submittedAccount === 'string' && submittedAccount) {
        order.paymentAccount = submittedAccount;
      } else {
        const branch = await Branch.findById(order.branchId).lean();
        const settlement = pickSettlementAccount(branch);
        if (settlement) order.paymentAccount = settlement;
      }
    }
    if (!order.paymentMethod && attempt) {
      order.paymentMethod = bankToPaymentMethod(attempt.bank);
    }
    order.reviewedBy = req.user?._id as mongoose.Types.ObjectId;
    order.reviewedAt = now;
    order.reviewNote = note || undefined;
    order.rejectionReason = undefined;
    order.statusHistory = order.statusHistory || [];
    order.statusHistory.push({
      status: OrderStatus.PAID,
      at: now,
      by: req.user?._id as mongoose.Types.ObjectId,
      note: note ? `Payment approved manually: ${note}` : 'Payment approved manually',
      code: 'PAYMENT_APPROVED',
    });

    if (attempt) {
      attempt.reviewDecision = PaymentAttemptDecision.APPROVED;
      attempt.reviewedBy = req.user?._id as mongoose.Types.ObjectId;
      attempt.reviewedAt = now;
      attempt.reviewNote = note || undefined;
      await attempt.save();
    }
    await order.save();

    await notifyOrderPaid(order, 'approved manually');

    res.status(200).json({
      success: true,
      data: { ...order.toObject(), id: order._id },
    });
  } catch {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Manually reject a payment — one-click; optional note kept for audit
// @route   POST /api/admin/payments/:orderId/reject
// @access  Private
export const rejectPayment = async (req: Request, res: Response) => {
  try {
    const note = typeof req.body?.note === 'string' ? req.body.note.trim().slice(0, 300) : '';
    const rejectionReason =
      typeof req.body?.rejectionReason === 'string'
        ? req.body.rejectionReason.trim().slice(0, 300)
        : '';

    const order = await loadOrder(req);
    if (!order) {
      return res.status(404).json({ success: false, message: 'Order not found' });
    }
    if (order.paymentStatus === PaymentStatus.PAID) {
      return res.status(409).json({
        success: false,
        message: 'A paid order cannot be rejected — refund it instead',
      });
    }
    if (order.paymentStatus === PaymentStatus.REFUNDED) {
      return res.status(409).json({ success: false, message: 'This payment was already refunded' });
    }
    if (order.status === OrderStatus.CANCELLED) {
      return res.status(409).json({ success: false, message: 'This order was cancelled' });
    }

    const statusHistory = order.statusHistory || [];
    const attempt = await loadLatestAttemptDoc(order._id);
    const alreadyRejected =
      order.paymentStatus === PaymentStatus.FAILED &&
      (attempt?.reviewDecision === PaymentAttemptDecision.REJECTED ||
        Boolean(order.rejectionReason) ||
        statusHistory.some(
          (entry: { note?: string; code?: string }) =>
            entry.code === 'PAYMENT_REJECTED' ||
            /payment rejected/i.test(entry.note || '')
        ));
    if (alreadyRejected) {
      // One-click rejection is idempotent — repeated clicks should not append
      // duplicate audit entries or notifications.
      return res.status(200).json({ success: true, data: { ...order.toObject(), id: order._id } });
    }

    const now = new Date();
    order.paymentStatus = PaymentStatus.FAILED;
    order.reviewedBy = req.user?._id as mongoose.Types.ObjectId;
    order.reviewedAt = now;
    order.reviewNote = note || undefined;
    order.rejectionReason = rejectionReason || undefined;
    order.statusHistory = statusHistory;
    order.statusHistory.push({
      status: order.status,
      at: now,
      by: req.user?._id as mongoose.Types.ObjectId,
      note: note ? `Payment rejected: ${note}` : 'Payment rejected',
      code: 'PAYMENT_REJECTED',
    });

    if (attempt) {
      attempt.reviewDecision = PaymentAttemptDecision.REJECTED;
      attempt.reviewedBy = req.user?._id as mongoose.Types.ObjectId;
      attempt.reviewedAt = now;
      attempt.reviewNote = note || undefined;
      await attempt.save();
    }
    await order.save();

    await createNotification({
      branchId: order.branchId,
      type: NotificationType.PAYMENT_FAILED,
      title: 'Payment rejected',
      message: `Payment for order ${order.orderNumber} was rejected`,
      data: {
        orderId: order._id,
        orderNumber: order.orderNumber,
        note: note || undefined,
        status: order.status,
      },
    });

    res.status(200).json({ success: true, data: { ...order.toObject(), id: order._id } });
  } catch (error) {
    console.error('Reject payment error:', error);
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Ask the customer for a new payment proof (rejected attempt, unpaid stays unpaid)
// @route   POST /api/admin/payments/:orderId/request-proof
// @route   POST /api/admin/orders/:orderId/payment/request-proof
// @access  Private
export const requestPaymentProof = async (req: Request, res: Response) => {
  try {
    const order = await loadOrder(req);
    if (!order) {
      return res.status(404).json({ success: false, message: 'Order not found' });
    }
    if (
      order.paymentStatus === PaymentStatus.PAID ||
      order.paymentStatus === PaymentStatus.REFUNDED
    ) {
      return res.status(409).json({
        success: false,
        message: 'A paid or refunded order cannot request new payment proof',
      });
    }
    if (
      order.status === OrderStatus.CANCELLED ||
      order.status === OrderStatus.COMPLETED ||
      order.status === OrderStatus.EXPIRED
    ) {
      return res.status(409).json({
        success: false,
        message: 'This order can no longer accept payment proof',
      });
    }
    if (
      ![
        PaymentStatus.SUBMITTED,
        PaymentStatus.VERIFYING,
        PaymentStatus.NEEDS_REVIEW,
      ].includes(order.paymentStatus as PaymentStatus)
    ) {
      return res.status(409).json({
        success: false,
        message: 'There is no payment proof awaiting review for this order',
      });
    }

    const note =
      typeof req.body?.note === 'string' ? req.body.note.trim().slice(0, 300) : '';
    const now = new Date();

    order.paymentStatus = PaymentStatus.NEEDS_PROOF;
    order.reviewedBy = req.user?._id as mongoose.Types.ObjectId;
    order.reviewedAt = now;
    order.reviewNote = note || 'Please submit a new payment proof for this order.';
    order.rejectionReason = undefined;
    order.statusHistory = order.statusHistory || [];
    order.statusHistory.push({
      status: order.status,
      at: now,
      by: req.user?._id as mongoose.Types.ObjectId,
      note: `New payment proof requested${note ? `: ${note}` : ''}`,
      code: 'PROOF_REQUESTED',
    });

    const attempt = await loadLatestAttemptDoc(order._id);
    if (attempt) {
      attempt.reviewDecision = PaymentAttemptDecision.REJECTED;
      attempt.reviewedBy = req.user?._id as mongoose.Types.ObjectId;
      attempt.reviewedAt = now;
      attempt.reviewNote = order.reviewNote;
      await attempt.save();
    }
    await order.save();

    await createNotification({
      branchId: order.branchId,
      type: NotificationType.PAYMENT_FAILED,
      title: 'New payment proof requested',
      message: `A new payment proof was requested for order ${order.orderNumber}`,
      data: {
        orderId: order._id,
        orderNumber: order.orderNumber,
        reason: order.reviewNote,
        language: 'en',
      },
    });

    res.status(200).json({ success: true, data: { ...order.toObject(), id: order._id } });
  } catch {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Reopen an expired order for payment review with a fresh payment window
// @route   POST /api/admin/payments/:orderId/reopen
// @route   POST /api/admin/orders/:orderId/payment/reopen
// @access  Private
export const reopenExpiredOrder = async (req: Request, res: Response) => {
  try {
    const order = await loadOrder(req);
    if (!order) {
      return res.status(404).json({ success: false, message: 'Order not found' });
    }

    if (
      order.paymentStatus === PaymentStatus.PAID ||
      order.paymentStatus === PaymentStatus.REFUNDED ||
      order.status === OrderStatus.CANCELLED ||
      order.status === OrderStatus.COMPLETED
    ) {
      return res.status(409).json({
        success: false,
        message: 'This order has already been resolved',
        code: 'ORDER_ALREADY_RESOLVED',
      });
    }

    const expiredNow =
      order.status === OrderStatus.EXPIRED || isExpiredUnpaid(order);
    if (!expiredNow) {
      return res.status(409).json({
        success: false,
        message: 'Only an expired order can be reopened',
        code: 'ORDER_NOT_EXPIRED',
      });
    }

    const note =
      typeof req.body?.note === 'string'
        ? req.body.note.trim().slice(0, 300)
        : '';
    if (!note) {
      return res.status(400).json({
        success: false,
        message: 'A reason or note is required to reopen an expired order',
        code: 'REOPEN_NOTE_REQUIRED',
      });
    }

    // Persist the lazy expiry transition if the sweep had not run yet.
    if (order.status !== OrderStatus.EXPIRED) {
      markOrderExpired(order);
    }

    const now = new Date();
    order.status = OrderStatus.AWAITING_PAYMENT;
    order.expiresAt = new Date(
      now.getTime() + env.ORDER_EXPIRY_MINUTES * 60 * 1000
    );
    order.statusHistory = order.statusHistory || [];
    order.statusHistory.push({
      status: OrderStatus.AWAITING_PAYMENT,
      at: now,
      by: req.user?._id as mongoose.Types.ObjectId,
      note: `Order reopened: ${note}`,
      code: 'ORDER_REOPENED',
    });
    await order.save();

    await createNotification({
      branchId: order.branchId,
      type: NotificationType.SYSTEM,
      title: 'Expired order reopened',
      message: `Order ${order.orderNumber} was reopened for payment review: ${note}`,
      data: {
        orderId: order._id,
        orderNumber: order.orderNumber,
        note,
        status: order.status,
        paymentStatus: order.paymentStatus,
        expiresAt: order.expiresAt,
      },
    });

    res.status(200).json({
      success: true,
      data: { ...order.toObject(), id: order._id },
    });
  } catch {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Record a refund (money is returned manually; status is audited)
// @route   POST /api/admin/payments/:orderId/refund
// @access  Private
export const refundPayment = async (req: Request, res: Response) => {
  try {
    const body = req.body || {};

    const order = await loadOrder(req);
    if (!order) {
      return res.status(404).json({ success: false, message: 'Order not found' });
    }
    if (order.paymentStatus === PaymentStatus.REFUNDED) {
      return res.status(409).json({
        success: false,
        message: 'This payment was already refunded',
        code: 'PAYMENT_ALREADY_REFUNDED',
      });
    }

    const wasPaid = order.paymentStatus === PaymentStatus.PAID;
    let latePayment = false;
    let attempt: any = null;

    if (wasPaid) {
      attempt = await loadLatestAttemptDoc(order._id);
    } else {
      const statusHistory = order.statusHistory || [];
      const reopened =
        order.status === OrderStatus.AWAITING_PAYMENT &&
        statusHistory.some((entry: { code?: string }) => entry.code === 'ORDER_REOPENED');
      const eligibleStatus =
        order.status === OrderStatus.EXPIRED || reopened;
      attempt = await loadLatestAttemptDoc(order._id);
      if (!eligibleStatus || !attempt) {
        return res.status(409).json({
          success: false,
          message:
            'Only a paid order, or an expired/reopened order with a payment attempt, can be refunded',
          code: 'REFUND_NOT_ELIGIBLE',
        });
      }
      latePayment = true;
    }

    const policy = evaluateRefundPolicy(
      body,
      latePayment
        ? Number(order.total ?? 0)
        : Number(order.paidAmount ?? order.total ?? 0)
    );
    if (!policy.ok) {
      return res.status(policy.status).json({
        success: false,
        message: policy.message,
        code: policy.code,
      });
    }
    const { note, method, reference } = policy;

    const now = new Date();

    order.paymentStatus = PaymentStatus.REFUNDED;
    order.status = OrderStatus.CANCELLED;
    order.cancelledAt = now;
    order.cancelReason = `Refunded: ${note}`;
    order.refundedAmount = policy.amount;
    order.refundMethod = method;
    order.refundReference = reference;
    order.refundNote = note;
    order.refundedAt = now;
    order.reviewedBy = req.user?._id as mongoose.Types.ObjectId;
    order.reviewedAt = now;
    order.reviewNote = note;
    order.rejectionReason = undefined;
    order.statusHistory = order.statusHistory || [];
    order.statusHistory.push({
      status: OrderStatus.CANCELLED,
      at: now,
      by: req.user?._id as mongoose.Types.ObjectId,
      note: `Refunded ${order.refundedAmount} ETB via ${method}${reference ? ` (${reference})` : ''}: ${note}`,
      code: 'PAYMENT_REFUNDED',
    });

    if (attempt) {
      attempt.reviewDecision = PaymentAttemptDecision.REFUNDED;
      attempt.reviewedBy = req.user?._id as mongoose.Types.ObjectId;
      attempt.reviewedAt = now;
      attempt.reviewNote = note;
      await attempt.save();
    }
    await order.save();

    await createNotification({
      branchId: order.branchId,
      type: NotificationType.ORDER_CANCELLED,
      title: latePayment ? 'Late payment refunded' : 'Order refunded',
      message: `Order ${order.orderNumber} was refunded (${order.refundedAmount} ETB)`,
      data: {
        orderId: order._id,
        orderNumber: order.orderNumber,
        refundedAmount: order.refundedAmount,
        reason: note,
        status: order.status,
        latePayment,
      },
    });

    res.status(200).json({ success: true, data: { ...order.toObject(), id: order._id } });
  } catch {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Record a cash payment manually (exception path) — audited
// @route   POST /api/admin/payments/:orderId/cash
// @route   POST /api/admin/orders/:id/record-cash
// @access  Private
export const recordCashPayment = async (req: Request, res: Response) => {
  try {
    const order = await loadOrder(req);
    if (!order) {
      return res.status(404).json({ success: false, message: 'Order not found' });
    }
    if (
      order.paymentStatus === PaymentStatus.PAID ||
      order.status === OrderStatus.COMPLETED
    ) {
      return res.status(409).json({ success: false, message: 'This order is already paid' });
    }
    if (order.status === OrderStatus.CANCELLED) {
      return res.status(409).json({ success: false, message: 'This order was cancelled' });
    }
    if (order.status === OrderStatus.EXPIRED) {
      return res.status(409).json({
        success: false,
        message: 'This order has expired and can no longer be paid',
        code: 'ORDER_EXPIRED',
      });
    }
    if (markOrderExpired(order)) {
      await order.save();
      return res.status(409).json({
        success: false,
        message: 'This order has expired and can no longer be paid',
        code: 'ORDER_EXPIRED',
      });
    }
    if (order.status !== OrderStatus.AWAITING_PAYMENT) {
      return res.status(409).json({
        success: false,
        message: `Cash can only be recorded for an unpaid order (current status: ${order.status})`,
      });
    }

    const body = req.body || {};
    const rawAmount =
      body.amount === undefined || body.amount === null || body.amount === ''
        ? order.total
        : Number(body.amount);
    if (!Number.isFinite(rawAmount) || rawAmount <= 0) {
      return res
        .status(400)
        .json({ success: false, message: 'Cash amount must be greater than 0' });
    }
    if (rawAmount + 0.005 < (order.total || 0)) {
      return res.status(400).json({
        success: false,
        message: `Cash amount cannot be less than the order total (${order.total} ETB)`,
      });
    }
    const amount = Math.round(rawAmount * 100) / 100;
    const note = typeof body.note === 'string' ? body.note.trim().slice(0, 300) : '';
    const reference =
      typeof body.reference === 'string' ? body.reference.trim().slice(0, 120) : '';
    if (!note) {
      return res.status(400).json({
        success: false,
        message: 'A reason or note is required to record a cash payment',
        code: 'CASH_NOTE_REQUIRED',
      });
    }

    const now = new Date();
    order.status = OrderStatus.PAID;
    order.paymentStatus = PaymentStatus.PAID;
    order.paymentMethod = 'CASH';
    if (reference) order.paymentReference = reference;
    order.paidAmount = amount;
    order.reviewedBy = req.user?._id as mongoose.Types.ObjectId;
    order.reviewedAt = now;
    order.reviewNote = note || 'Cash payment recorded';
    order.rejectionReason = undefined;
    order.statusHistory = order.statusHistory || [];
    order.statusHistory.push({
      status: OrderStatus.PAID,
      at: now,
      by: req.user?._id as mongoose.Types.ObjectId,
      note: `Cash payment recorded (${amount} ETB)${reference ? ` · ${reference}` : ''}${
        note ? ` — ${note}` : ''
      }`,
      code: 'CASH_PAYMENT_RECORDED',
    });
    await order.save();

    await notifyOrderPaid(order, 'cash payment recorded');

    res.status(200).json({ success: true, data: { ...order.toObject(), id: order._id } });
  } catch {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

void Notification;
