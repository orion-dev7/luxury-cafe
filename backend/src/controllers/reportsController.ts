import { Request, Response } from 'express';
import Order, { OrderStatus, PaymentStatus } from '../models/Order';
import OrderItem from '../models/OrderItem';
import { accessibleBranchIds } from '../middlewares/authMiddleware';
import { env } from '../config/env';
import {
  getLocalDateRange,
  getLocalDayBounds,
  localDateKey,
} from '../utils/time';
import { previousPeriodRange, summarizeOrders } from '../services/reportPeriod';
import {
  buildHourlyBreakdown,
  buildTopItems,
  summarizeRefunds,
} from '../services/reportMetrics';

const PAID_STATUSES = [
  OrderStatus.PAID,
  OrderStatus.PREPARING,
  OrderStatus.READY,
  OrderStatus.OUT_FOR_DELIVERY,
  OrderStatus.COMPLETED,
];

const round2 = (n: number) => Math.round(n * 100) / 100;

const branchFilter = async (req: Request): Promise<Record<string, unknown>> => {
  if (req.branchId) return { branchId: req.branchId };
  return { branchId: { $in: await accessibleBranchIds(req.user!) } };
};

class DateRangeError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'DateRangeError';
  }
}

const resolveRange = (query: Request['query']) => {
  const fromKey =
    typeof query.from === 'string' && query.from.trim()
      ? query.from.trim()
      : undefined;
  const toKey =
    typeof query.to === 'string' && query.to.trim()
      ? query.to.trim()
      : undefined;
  try {
    return getLocalDateRange(fromKey, toKey, { timeZone: env.ORDER_TIMEZONE });
  } catch (error) {
    throw new DateRangeError(
      error instanceof Error ? error.message : 'Invalid date range'
    );
  }
};

const buildReport = async (req: Request) => {
  const scope = await branchFilter(req);
  const range = resolveRange(req.query);
  const timeZone = env.ORDER_TIMEZONE;

  const orders = await Order.find({
    ...scope,
    status: { $in: PAID_STATUSES },
    createdAt: { $gte: range.start, $lt: range.end },
  }).lean();

  const ids = orders.map((o: any) => o._id);
  const items = await OrderItem.find({ orderId: { $in: ids } }).lean();

  const summary = summarizeOrders(orders, range);

  const days = new Map<string, { date: string; orders: number; revenue: number }>();
  for (const order of orders as any[]) {
    const key = localDateKey(new Date(order.createdAt), timeZone);
    const entry = days.get(key) || { date: key, orders: 0, revenue: 0 };
    entry.orders += 1;
    entry.revenue = round2(entry.revenue + (order.total || 0));
    days.set(key, entry);
  }
  const byDay = [...days.values()].sort((a, b) => a.date.localeCompare(b.date));

  const types = new Map<string, { type: string; orders: number; revenue: number }>();
  for (const order of orders as any[]) {
    const entry = types.get(order.orderType) || { type: order.orderType, orders: 0, revenue: 0 };
    entry.orders += 1;
    entry.revenue = round2(entry.revenue + (order.total || 0));
    types.set(order.orderType, entry);
  }

  const methods = new Map<string, { method: string; orders: number; revenue: number }>();
  for (const order of orders as any[]) {
    const method = String(order.paymentMethod || 'UNKNOWN').toUpperCase();
    const entry = methods.get(method) || { method, orders: 0, revenue: 0 };
    entry.orders += 1;
    entry.revenue = round2(entry.revenue + (order.total || 0));
    methods.set(method, entry);
  }
  const byPaymentMethod = [...methods.values()].sort((a, b) => b.revenue - a.revenue);

  const topItems = buildTopItems(items as any[]);
  const byHour = buildHourlyBreakdown(orders as any[], timeZone);

  const refundedOrders = await Order.find({
    ...scope,
    paymentStatus: PaymentStatus.REFUNDED,
    refundedAt: { $gte: range.start, $lt: range.end },
  }).lean();
  const refunds = summarizeRefunds(refundedOrders as any[]);

  let compare:
    | { summary: ReturnType<typeof summarizeOrders> }
    | undefined;
  if (req.query.compare === 'true' || req.query.compare === '1') {
    const previousRange = previousPeriodRange(range);
    const previousOrders = await Order.find({
      ...scope,
      status: { $in: PAID_STATUSES },
      createdAt: { $gte: previousRange.start, $lt: previousRange.end },
    }).lean();
    compare = { summary: summarizeOrders(previousOrders, previousRange) };
  }

  return {
    summary,
    ...(compare ? { compare } : {}),
    byDay,
    byHour,
    byType: [...types.values()],
    byPaymentMethod,
    topItems,
    refunds,
    orders: orders as any[],
    refundedOrders: refundedOrders as any[],
  };
};

// @desc    Sales report for a date range
// @route   GET /api/admin/reports
// @access  Private
export const getReports = async (req: Request, res: Response) => {
  try {
    const report = await buildReport(req);
    const { orders: _orders, refundedOrders: _refundedOrders, ...payload } = report;
    res.status(200).json({ success: true, data: payload });
  } catch (error) {
    if (error instanceof DateRangeError) {
      return res.status(400).json({ success: false, message: error.message });
    }
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Today's sales summary
// @route   GET /api/admin/reports/today
// @access  Private
export const getTodayReport = async (req: Request, res: Response) => {
  try {
    const { dateKey } = getLocalDayBounds(new Date(), env.ORDER_TIMEZONE);
    const reqLike = {
      ...req,
      query: { ...req.query, from: dateKey, to: dateKey },
    } as unknown as Request;

    const report = await buildReport(reqLike);
    const { orders: _orders, refundedOrders: _refundedOrders, ...payload } = report;
    res.status(200).json({ success: true, data: payload });
  } catch (error) {
    if (error instanceof DateRangeError) {
      return res.status(400).json({ success: false, message: error.message });
    }
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

const csvCell = (value: unknown) => {
  const str = value === null || value === undefined ? '' : String(value);
  return /[",\n\r]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
};

// @desc    Export report CSV (type: orders | items | days | payments)
// @route   GET /api/admin/reports/export/:type
// @access  Private
export const exportReportCSV = async (req: Request, res: Response) => {
  try {
    const report = await buildReport(req);
    const type = req.params.type;

    let rows: any[] = [];
    if (type === 'items') {
      rows = report.topItems;
    } else if (type === 'days') {
      rows = report.byDay;
    } else if (type === 'hours') {
      rows = report.byHour.map((row) => ({
        hour: `${String(row.hour).padStart(2, '0')}:00`,
        orders: row.orders,
        revenue: row.revenue,
      }));
    } else if (type === 'payments') {
      // Refunded orders are netted out of revenue metrics above, but they must
      // still appear in the payments export with their refund audit columns.
      rows = [...report.orders, ...report.refundedOrders].map((o: any) => ({
        orderNumber: o.orderNumber,
        paidAt: o.paidAt || '',
        orderType: o.orderType,
        customerName: o.customerName,
        status: o.status,
        paymentMethod: o.paymentMethod || '',
        paymentReference: o.paymentReference || '',
        paymentAccount: o.paymentAccount || '',
        total: o.total,
        paidAmount: o.paidAmount ?? o.total,
        refundedAmount: o.paymentStatus === PaymentStatus.REFUNDED ? o.refundedAmount ?? o.total : '',
        refundMethod: o.refundMethod || '',
        refundReference: o.refundReference || '',
        refundedAt: o.refundedAt || '',
      }));
    } else {
      rows = report.orders.map((o: any) => ({
        orderNumber: o.orderNumber,
        createdAt: o.createdAt,
        orderType: o.orderType,
        customerName: o.customerName,
        customerPhone: o.customerPhone || '',
        status: o.status,
        paymentStatus: o.paymentStatus,
        paymentReference: o.paymentReference || '',
        subtotal: o.subtotal,
        vat: o.vat,
        deliveryFee: o.deliveryFee,
        total: o.total,
      }));
    }

    const headers = rows.length ? Object.keys(rows[0]) : ['no rows'];
    const csv = [
      headers.join(','),
      ...rows.map((row) => headers.map((h) => csvCell(row[h])).join(',')),
    ].join('\n');

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="report-${type}.csv"`);
    res.status(200).send(csv);
  } catch (error) {
    if (error instanceof DateRangeError) {
      return res.status(400).json({ success: false, message: error.message });
    }
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};
