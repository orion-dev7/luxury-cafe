import { Request, Response } from 'express';
import Order, { OrderStatus } from '../models/Order';
import OrderItem from '../models/OrderItem';
import { accessibleBranchIds } from '../middlewares/authMiddleware';

const PAID_STATUSES = [
  OrderStatus.PAID,
  OrderStatus.PREPARING,
  OrderStatus.READY,
  OrderStatus.OUT_FOR_DELIVERY,
  OrderStatus.COMPLETED,
];

const round2 = (n: number) => Math.round(n * 100) / 100;
const dayKey = (d: Date) => new Date(d).toISOString().slice(0, 10);

const branchFilter = async (req: Request): Promise<Record<string, unknown>> => {
  if (req.branchId) return { branchId: req.branchId };
  return { branchId: { $in: await accessibleBranchIds(req.user!) } };
};

const dateRange = (query: Request['query']) => {
  const to = query.to ? new Date(String(query.to)) : new Date();
  const from = query.from
    ? new Date(String(query.from))
    : new Date(to.getTime() - 6 * 24 * 60 * 60 * 1000);
  from.setHours(0, 0, 0, 0);
  to.setHours(23, 59, 59, 999);
  return { from, to };
};

const buildReport = async (req: Request) => {
  const scope = await branchFilter(req);
  const { from, to } = dateRange(req.query);

  const orders = await Order.find({
    ...scope,
    status: { $in: PAID_STATUSES },
    createdAt: { $gte: from, $lte: to },
  }).lean();

  const ids = orders.map((o: any) => o._id);
  const items = await OrderItem.find({ orderId: { $in: ids } }).lean();

  const summary = {
    orderCount: orders.length,
    revenue: round2(orders.reduce((s: number, o: any) => s + (o.total || 0), 0)),
    vat: round2(orders.reduce((s: number, o: any) => s + (o.vat || 0), 0)),
    deliveryFees: round2(orders.reduce((s: number, o: any) => s + (o.deliveryFee || 0), 0)),
    avgOrder: 0,
    from: from.toISOString(),
    to: to.toISOString(),
  };
  summary.avgOrder = summary.orderCount ? round2(summary.revenue / summary.orderCount) : 0;

  const days = new Map<string, { date: string; orders: number; revenue: number }>();
  for (const order of orders as any[]) {
    const key = dayKey(order.createdAt);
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

  const itemMap = new Map<string, { name: string; quantity: number; revenue: number }>();
  for (const item of items as any[]) {
    const entry = itemMap.get(item.name) || { name: item.name, quantity: 0, revenue: 0 };
    entry.quantity += item.quantity || 0;
    entry.revenue = round2(entry.revenue + (item.subtotal || 0));
    itemMap.set(item.name, entry);
  }
  const topItems = [...itemMap.values()].sort((a, b) => b.revenue - a.revenue).slice(0, 10);

  return {
    summary,
    byDay,
    byType: [...types.values()],
    topItems,
    orders: orders as any[],
  };
};

// @desc    Sales report for a date range
// @route   GET /api/admin/reports
// @access  Private
export const getReports = async (req: Request, res: Response) => {
  try {
    const report = await buildReport(req);
    const { orders: _orders, ...payload } = report;
    res.status(200).json({ success: true, data: payload });
  } catch {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Today's sales summary
// @route   GET /api/admin/reports/today
// @access  Private
export const getTodayReport = async (req: Request, res: Response) => {
  try {
    const today = new Date();
    const from = new Date(today);
    from.setHours(0, 0, 0, 0);
    const to = new Date(today);
    to.setHours(23, 59, 59, 999);

    const reqLike = {
      ...req,
      query: { ...req.query, from: from.toISOString(), to: to.toISOString() },
    } as unknown as Request;

    const report = await buildReport(reqLike);
    const { orders: _orders, ...payload } = report;
    res.status(200).json({ success: true, data: payload });
  } catch {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

const csvCell = (value: unknown) => {
  const str = value === null || value === undefined ? '' : String(value);
  return /[",\n\r]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
};

// @desc    Export report CSV (type: orders | items | days)
// @route   GET /api/admin/reports/export/:type
// @access  Private
export const exportReportCSV = async (req: Request, res: Response) => {
  try {
    const report = await buildReport(req);
    const type = req.params.type;

    let rows: Record<string, unknown>[] = [];
    if (type === 'items') {
      rows = report.topItems;
    } else if (type === 'days') {
      rows = report.byDay;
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
  } catch {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};
