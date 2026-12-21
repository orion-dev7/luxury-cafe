import { Request, Response } from 'express';
import mongoose from 'mongoose';
import Order, { OrderStatus } from '../models/Order';
import OrderItem from '../models/OrderItem';
import Food from '../models/Food';
import Table, { TableStatus } from '../models/Table';
import Branch from '../models/Branch';
import Category from '../models/Category';
import CashShift, { CashShiftStatus } from '../models/CashShift';
import Recipe from '../models/Recipe';
import InventoryItem from '../models/InventoryItem';
import Feedback from '../models/Feedback';
import { broadcastToAdmin } from './sseController';
import User, { UserRole } from '../models/User';
import { createNotification } from '../utils/notification';
import { NotificationType } from '../models/Notification';
import { toCSV, csvResponse } from '../utils/csv';

// Helper to generate a 4-digit tracking code
const generateTrackingCode = (): string => {
  return String(Math.floor(1000 + Math.random() * 9000));
};

// Helper to get tax rate for a branch (returns decimal, e.g. 0.15 for 15%)
const getTaxRate = async (branchId: string): Promise<number> => {
  const branch = await Branch.findById(branchId).select('taxRate');
  return (branch?.taxRate ?? 0) / 100;
};

// Helper to recalculate order totals
const recalculateOrderTotals = async (orderId: string, session?: mongoose.ClientSession) => {
  const items = await OrderItem.find({ orderId }).session(session || null);
  const subtotal = items.reduce((acc, item) => acc + item.subtotal, 0);
  const order = await Order.findById(orderId).select('branchId').session(session || null);
  const taxRate = order ? await getTaxRate(String(order.branchId)) : 0;
  const tax = subtotal * taxRate;
  const total = subtotal + tax;

  await Order.findByIdAndUpdate(orderId, {
    subtotal,
    tax,
    taxRate,
    total,
  }).session(session || null);
};

// Helper to append a status transition to the order's history log
const recordStatusChange = async (
  orderId: mongoose.Types.ObjectId | string,
  status: OrderStatus,
  note?: string,
  session?: mongoose.ClientSession,
) => {
  await Order.findByIdAndUpdate(orderId, {
    $push: { statusHistory: { status, timestamp: new Date(), note } },
  }).session(session || null);
};

// Build the shared order query filter from query params (used by list + export).
// Returns { filter: null } when a table filter matches nothing.
const buildOrderFilter = async (req: Request) => {
  const {
    status,
    orderType,
    waiterId,
    tableNumber,
    search,
    dateFrom,
    dateTo,
    branchId,
  } = req.query as Record<string, string>;

  const filter: Record<string, any> = {
    organizationId: req.organizationId,
  };

  // Explicit branchId query param overrides the header-scoped branch.
  // When both are absent/undefined → query all org branches (All Branches view).
  const effectiveBranchId = branchId || (req.branchId ? req.branchId.toString() : undefined);
  if (effectiveBranchId) {
    filter.branchId = effectiveBranchId;
  }

  // Status filter
  if (status && status !== 'ALL') {
    filter.status = status;
  }

  // Order type filter
  if (orderType && orderType !== 'ALL') {
    filter.orderType = orderType;
  }

  // Waiter filter (Waiters can ONLY see their own orders, regardless of filter)
  if (req.user?.role === 'WAITER') {
    filter.waiterId = req.user._id;
  } else if (waiterId && waiterId !== 'ALL') {
    filter.waiterId = waiterId;
  }

  // Date range
  if (dateFrom || dateTo) {
    filter.createdAt = {};
    if (dateFrom) {
      const from = new Date(dateFrom);
      from.setHours(0, 0, 0, 0);
      filter.createdAt.$gte = from;
    }
    if (dateTo) {
      const to = new Date(dateTo);
      to.setHours(23, 59, 59, 999);
      filter.createdAt.$lte = to;
    }
  }

  // Table number — resolve via populate then filter, or use $lookup approach.
  // For simplicity, if tableNumber is given, find matching table IDs first.
  if (tableNumber && tableNumber !== 'ALL') {
    const Table = mongoose.model('Table');
    const tableFilter: Record<string, any> = { tableNumber: Number(tableNumber) };
    if (effectiveBranchId) tableFilter.branchId = effectiveBranchId;
    else tableFilter.organizationId = req.organizationId;
    const matchingTables = await Table.find(tableFilter).select('_id');
    const tableIds = matchingTables.map((t: any) => t._id);
    if (tableIds.length === 0) {
      return { filter: null };
    }
    filter.tableId = { $in: tableIds };
  }

  // Text search — search across orderNumber, customerName, trackingCode, and food names
  if (search && search.trim()) {
    const q = search.trim();
    const regex = new RegExp(q, 'i');

    // Find order IDs that match text fields
    const textQueryFilter: Record<string, any> = {
      organizationId: req.organizationId,
      $or: [
        { orderNumber: regex },
        { customerName: regex },
        { trackingCode: regex },
        { notes: regex },
      ],
    };
    if (effectiveBranchId) textQueryFilter.branchId = effectiveBranchId;
    const textMatches = await Order.find(textQueryFilter).select('_id');

    // Also find orders containing matching food items
    const Food = mongoose.model('Food');
    const matchingFoods = await Food.find({ name: regex }).select('_id');
    if (matchingFoods.length > 0) {
      const OrderItemModel = mongoose.model('OrderItem');
      const orderItemsWithFood = await OrderItemModel.find({
        foodId: { $in: matchingFoods.map((f: any) => f._id) },
      }).select('orderId');
      const orderIdsFromFood = [...new Set(orderItemsWithFood.map((oi: any) => String(oi.orderId)))];

      // Merge both sets
      const allOrderIds = new Set([
        ...textMatches.map((o: any) => String(o._id)),
        ...orderIdsFromFood,
      ]);
      filter._id = { $in: [...allOrderIds].map((id) => new mongoose.Types.ObjectId(id)) };
    } else {
      filter._id = { $in: textMatches.map((o: any) => o._id) };
    }
  }

  return { filter };
};

// @desc    Export orders matching the current filters as CSV
// @route   GET /api/admin/orders/export
// @access  Private (any staff with order access)
export const exportOrdersCSV = async (req: Request, res: Response) => {
  try {
    const scoped = await buildOrderFilter(req);
    if (!scoped.filter) {
      csvResponse(res, 'orders.csv', toCSV([]));
      return;
    }

    // Optional explicit ids (bulk selection) can restrict the export
    if (req.query.ids) {
      const ids = String(req.query.ids).split(',').filter(Boolean);
      if (ids.length) {
        scoped.filter._id = { $in: ids.map((id) => new mongoose.Types.ObjectId(id)) };
      }
    }

    const orders = await Order.find(scoped.filter)
      .sort({ createdAt: -1 })
      .limit(20000)
      .populate({ path: 'items', populate: { path: 'foodId', select: 'name' } })
      .populate('tableId', 'tableNumber')
      .populate('waiterId', 'name')
      .populate('branchId', 'name')
      .select('-statusHistory')
      .lean();

    const rows = orders.map((o: any) => ({
      'Order #': o.orderNumber || String(o._id).slice(-5).toUpperCase(),
      Tracking: o.trackingCode || '',
      Branch: o.branchId?.name || '',
      Table: o.tableId?.tableNumber ?? o.tableNumber ?? '',
      Type: o.orderType || 'DINE_IN',
      Items: (o.items || []).reduce((s: number, i: any) => s + (i.quantity || 0), 0),
      'Subtotal (ETB)': (o.subtotal ?? 0).toFixed(2),
      'Tax (ETB)': (o.tax ?? 0).toFixed(2),
      'Total (ETB)': (o.total ?? 0).toFixed(2),
      Status: o.status || '',
      Waiter: o.waiterId?.name || '',
      Customer: o.customerName || '',
      Payment:
        (o.paymentBreakdown || []).map((p: any) => p.method || p.type || '').filter(Boolean).join(' / ') ||
        o.paymentMethod ||
        '',
      Date: o.createdAt ? new Date(o.createdAt).toISOString() : '',
    }));

    csvResponse(res, `orders-${new Date().toISOString().slice(0, 10)}.csv`, toCSV(rows));
  } catch (error) {
    console.error('Error in exportOrdersCSV:', error);
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Get all orders for a branch (with full filtering, search, sort, pagination)
// @route   GET /api/admin/orders
// @access  Private
export const getOrders = async (req: Request, res: Response) => {
  try {
    const { sort = 'newest', page = '1', limit = '20' } = req.query as Record<string, string>;

    const { filter } = await buildOrderFilter(req);
    if (!filter) {
      return res.status(200).json({ success: true, data: [], totalCount: 0 });
    }

    // Sort
    let sortObj: Record<string, 1 | -1> = { createdAt: -1 };
    if (sort === 'oldest') sortObj = { createdAt: 1 };
    else if (sort === 'highest') sortObj = { total: -1 };
    else if (sort === 'lowest') sortObj = { total: 1 };

    // Pagination
    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const pageSize = Math.min(100, Math.max(1, parseInt(limit, 10) || 20));
    const skip = (pageNum - 1) * pageSize;

    const [orders, totalCount] = await Promise.all([
      Order.find(filter)
        .sort(sortObj)
        .skip(skip)
        .limit(pageSize)
        .populate({ path: 'items', populate: { path: 'foodId', select: 'name price' } })
        .populate('tableId', 'tableNumber')
        .populate('waiterId', 'name')
        .populate('branchId', 'name nameAm')
        .select('+statusHistory')
        .lean(),
      Order.countDocuments(filter),
    ]);

    res.status(200).json({ success: true, data: orders, totalCount, page: pageNum, pageSize });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Get this waiter's active orders (self-created + cashier-assigned)
// @route   GET /api/admin/orders/my-active
// @access  Private (WAITER, CASHIER, MANAGER, OWNER — any authenticated staff)
export const getMyActiveOrders = async (req: Request, res: Response) => {
  try {
    const waiterId = req.user?._id;

    const orderFilter: Record<string, any> = {
      organizationId: req.organizationId,
      waiterId,
      status: {
        $in: [
          OrderStatus.OPEN,
          OrderStatus.DRAFT,
          OrderStatus.SUBMITTED,
          OrderStatus.IN_PROGRESS,
          OrderStatus.SERVED,
        ],
      },
    };
    if (req.branchId) orderFilter.branchId = req.branchId;

    const orders = await Order.find(orderFilter)
    .populate({
      path: 'items',
      populate: { path: 'foodId', select: 'name price' },
    })
    .populate('tableId', 'tableNumber')
    .populate('waiterId', 'name')
    .lean();

    // Sort by table number (walk-ins last), then newest first
    orders.sort((a, b) => {
      const aNum = (a.tableId as any)?.tableNumber ?? Number.MAX_SAFE_INTEGER;
      const bNum = (b.tableId as any)?.tableNumber ?? Number.MAX_SAFE_INTEGER;
      if (aNum !== bNum) return aNum - bNum;
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    });

    res.status(200).json({ success: true, data: orders });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Assign a walk-in order to a waiter (cashier flow)
// @route   POST /api/admin/orders/:id/assign-waiter
// @access  Private (CASHIER, MANAGER, OWNER)
export const assignOrderWaiter = async (req: Request, res: Response) => {
  try {
    const { waiterId } = req.body;

    const order = await Order.findOne({ _id: req.params.id, branchId: req.branchId });
    if (!order) return res.status(404).json({ success: false, message: 'Order not found' });

    if (order.status === OrderStatus.COMPLETED || order.status === OrderStatus.CANCELLED) {
      return res.status(400).json({ success: false, message: 'Cannot assign a completed or cancelled order' });
    }

    const waiter = await User.findById(waiterId).select('name role');
    if (!waiter || waiter.role !== UserRole.WAITER) {
      return res.status(400).json({ success: false, message: 'Invalid waiter' });
    }

    order.waiterId = waiterId;
    order.branchId = req.branchId;
    order.assignedByCashier = true;

    // Walk-in orders already sent to kitchen stay SUBMITTED so waiter can deliver
    if (order.orderType === 'WALK_IN' && order.status === OrderStatus.SUBMITTED) {
      // keep as-is — cashier already sent to kitchen
    }

    await order.save();

    const populatedOrder = await Order.findById(order._id)
      .populate({ path: 'items', populate: { path: 'foodId', select: 'name price' } })
      .populate('tableId', 'tableNumber')
      .populate('waiterId', 'name');

    // SSE: notify the assigned waiter + the branch that an order was assigned
    try {
      broadcastToAdmin(String(req.branchId), 'order:assigned', {
        orderId: order._id,
        orderNumber: order.orderNumber,
        waiterId,
        orderType: order.orderType,
      });
    } catch (_) { /* SSE is best-effort */ }

    // Persist notification to the specific waiter
    try {
      await createNotification({
        organizationId: String(req.organizationId),
        branchId: String(req.branchId),
        userId: waiterId,
        type: NotificationType.ORDER_ASSIGNED,
        title: 'Order assigned',
        message: `You were assigned order #${order.orderNumber}.`,
        data: { orderId: order._id, orderNumber: order.orderNumber },
      });
    } catch (_) { /* notification is best-effort */ }

    res.status(200).json({ success: true, data: populatedOrder });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Bulk cancel orders
// @route   POST /api/admin/orders/bulk-cancel
// @access  Private
export const bulkCancelOrders = async (req: Request, res: Response) => {
  try {
    const { orderIds, voidReason = 'Bulk cancel' } = req.body;

    if (!Array.isArray(orderIds) || orderIds.length === 0) {
      return res.status(400).json({ success: false, message: 'No order IDs provided' });
    }

    const objectIds = orderIds.map((id: string) => new mongoose.Types.ObjectId(id));

    const result = await Order.updateMany(
      {
        _id: { $in: objectIds },
        branchId: req.branchId,
        status: { $nin: [OrderStatus.COMPLETED, OrderStatus.CANCELLED] },
      },
      {
        $set: { status: OrderStatus.CANCELLED, voidReason },
        $push: { statusHistory: { status: OrderStatus.CANCELLED, timestamp: new Date(), note: voidReason } },
      },
    );

    // Free up tables for the cancelled orders — single batched update
    const cancelledOrders = await Order.find({
      _id: { $in: objectIds },
      branchId: req.branchId,
      tableId: { $exists: true },
    }).select('tableId').lean();
    const tableIds = [...new Set(cancelledOrders.map((o: any) => String(o.tableId)).filter(Boolean))];
    if (tableIds.length > 0) {
      await Table.updateMany(
        { _id: { $in: tableIds.map((id) => new mongoose.Types.ObjectId(id)) } },
        { status: TableStatus.AVAILABLE }
      );
    }

    broadcastToAdmin(String(req.branchId), 'orders-bulk-cancelled', {
      count: result.modifiedCount,
    });

    res.status(200).json({
      success: true,
      data: { modified: result.modifiedCount, matched: result.matchedCount },
    });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Create a new order (Waiters/Admin)
// @route   POST /api/admin/orders
// @access  Private
export const createOrder = async (req: Request, res: Response) => {
  try {
    const { tableId, notes } = req.body;
    
    if (!req.organizationId || !req.branchId) {
      return res.status(400).json({ success: false, message: 'Missing organization or branch scoping' });
    }

    const table = await Table.findOne({ _id: tableId, branchId: req.branchId });
    if (!table) {
      return res.status(404).json({ success: false, message: 'Table not found' });
    }

    const order = await Order.create({
      organizationId: req.organizationId,
      branchId: req.branchId,
      tableId,
      waiterId: req.user?._id,
      notes,
    });

    res.status(201).json({ success: true, data: order });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Create a new walk-in order
// @route   POST /api/admin/orders/walk-in
// @access  Private
export const createWalkInOrder = async (req: Request, res: Response) => {
  const session = await mongoose.startSession();
  session.startTransaction();
  try {
    const { items, customerName, paymentMethod, discount = 0, tipAmount = 0, waiterId, tableId } = req.body;
    
    if (!req.organizationId || !req.branchId) {
      await session.abortTransaction();
      return res.status(400).json({ success: false, message: 'Missing organization or branch scoping' });
    }

    if (!items || !items.length) {
      await session.abortTransaction();
      return res.status(400).json({ success: false, message: 'No items provided' });
    }

    // Optional: cashier pre-assigns the walk-in order to a waiter
    let assignedWaiter = waiterId;
    if (waiterId) {
      const waiter = await User.findById(waiterId).select('role');
      if (!waiter || waiter.role !== UserRole.WAITER) {
        await session.abortTransaction();
        return res.status(400).json({ success: false, message: 'Invalid waiter' });
      }
    }

    // Optional: cashier seats the walk-in at a table
    let assignedTable: string | null = null;
    if (tableId) {
      const table = await Table.findById(tableId).session(session);
      if (!table || String(table.branchId) !== String(req.branchId)) {
        await session.abortTransaction();
        return res.status(400).json({ success: false, message: 'Invalid table' });
      }
      assignedTable = table._id as unknown as string;
      if (table.status === 'AVAILABLE') {
        table.status = 'OCCUPIED';
        await table.save({ session });
      }
    }

    const orderNumber = `W-${generateTrackingCode()}`;

    // 1. Create the base order
    const order = await Order.create([{
      organizationId: req.organizationId,
      branchId: req.branchId,
      orderType: 'WALK_IN',
      customerName: customerName || 'Walk-in',
      orderNumber,
      status: OrderStatus.SUBMITTED,
      waiterId: assignedWaiter,
      tableId: assignedTable,
      assignedByCashier: !!assignedWaiter,
      discount,
      tipAmount,
      paymentMethod,
      // Cash collected by a waiter (assigned) is remitted later → PENDING and NOT in the drawer yet.
      // Cash collected by the cashier here lands in the shift immediately and skips the remittance cycle.
      cashRemittanceStatus: paymentMethod === 'Cash' && assignedWaiter ? 'PENDING' : 'NOT_APPLICABLE',
    }], { session });

    // 2. Create the items
    let subtotal = 0;
    const orderItemsToInsert = [];
    
    for (const item of items) {
      const food = await Food.findById(item.foodId).session(session);
      if (food) {
        const itemSubtotal = food.price * item.quantity;
        subtotal += itemSubtotal;
        orderItemsToInsert.push({
          organizationId: req.organizationId,
          branchId: req.branchId,
          orderId: order[0]._id,
          foodId: food._id,
          quantity: item.quantity,
          unitPrice: food.price,
          subtotal: itemSubtotal,
          notes: item.notes,
        });
      }
    }

    await OrderItem.insertMany(orderItemsToInsert, { session });

    // 3. Update totals
    const taxRate = await getTaxRate(String(req.branchId));
    const tax = Math.max(0, (subtotal - discount) * taxRate);
    const total = Math.max(0, subtotal - discount + tax + tipAmount);

    order[0].subtotal = subtotal;
    order[0].tax = tax;
    order[0].total = total;
    await order[0].save({ session });

    // Record initial status history
    await recordStatusChange(order[0]._id as any, OrderStatus.SUBMITTED, 'Walk-in order created', session);

    const activeShift = await CashShift.findOne({
      branchId: req.branchId,
      openedBy: req.user?._id,
      status: CashShiftStatus.OPEN
    }).session(session);
    if (activeShift) {
      if (paymentMethod === 'Cash' && !assignedWaiter) {
        activeShift.cashSales += total;
        activeShift.expectedCash += total;
      } else if (paymentMethod === 'Card') {
        activeShift.cardSales += total;
      } else if (paymentMethod === 'Transfer') {
        activeShift.transferSales += total;
      }
      await activeShift.save({ session });
    }

    await session.commitTransaction();

    // 4. Fetch the full order to return (outside the transaction)
    const populatedOrder = await Order.findById(order[0]._id)
      .populate('tableId', 'tableNumber')
      .populate('waiterId', 'name')
      .populate({ 
      path: 'items', 
      populate: { path: 'foodId', select: 'name price' } 
    });

    broadcastToAdmin(req.branchId.toString(), 'ORDER_UPDATED', populatedOrder);

    if (assignedWaiter) {
      try {
        broadcastToAdmin(req.branchId.toString(), 'order:assigned', {
          orderId: order[0]._id,
          orderNumber,
          waiterId: assignedWaiter,
          orderType: 'WALK_IN',
        });
      } catch (_) { /* SSE is best-effort */ }
    }

    res.status(201).json({ success: true, data: populatedOrder });
  } catch (error) {
    await session.abortTransaction();
    res.status(500).json({ success: false, message: 'Server Error' });
  } finally {
    session.endSession();
  }
};

// @desc    Get active order for a table
// @route   GET /api/admin/orders/active/:tableId
// @access  Private
export const getActiveOrderForTable = async (req: Request, res: Response) => {
  try {
    const order = await Order.findOne({
      tableId: req.params.tableId,
      branchId: req.branchId,
      status: { $nin: [OrderStatus.COMPLETED, OrderStatus.CANCELLED] },
    }).sort({ createdAt: -1 }).populate({ 
      path: 'items', 
      populate: { path: 'foodId', select: 'name price' } 
    });

    if (!order) {
      return res.status(200).json({ success: true, data: null });
    }

    res.status(200).json({ success: true, data: order });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Add item to order
// @route   POST /api/admin/orders/:id/items
// @access  Private
export const addOrderItem = async (req: Request, res: Response) => {
  try {
    const { foodId, quantity, notes } = req.body;
    const quickNotes: string[] = Array.isArray(req.body.quickNotes) ? req.body.quickNotes : [];
    
    const order = await Order.findOne({ _id: req.params.id, branchId: req.branchId });
    if (!order) return res.status(404).json({ success: false, message: 'Order not found' });
    
    if (order.status !== OrderStatus.OPEN && order.status !== OrderStatus.DRAFT) {
      return res.status(400).json({ success: false, message: 'Cannot modify a submitted order' });
    }

    const food = await Food.findById(foodId);
    if (!food) return res.status(404).json({ success: false, message: 'Food not found' });

    const unitPrice = food.price;
    const subtotal = unitPrice * quantity;

    const item = await OrderItem.create({
      orderId: order._id,
      foodId,
      quantity,
      unitPrice,
      subtotal,
      notes,
      quickNotes,
    });

    await recalculateOrderTotals(order._id as string);

    res.status(201).json({ success: true, data: item });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Update order item
// @route   PUT /api/admin/orders/:id/items/:itemId
// @access  Private
export const updateOrderItem = async (req: Request, res: Response) => {
  try {
    const { quantity, notes } = req.body;
    const quickNotes: string[] | undefined = Array.isArray(req.body.quickNotes) ? req.body.quickNotes : undefined;
    
    const order = await Order.findOne({ _id: req.params.id, branchId: req.branchId });
    if (!order || (order.status !== OrderStatus.OPEN && order.status !== OrderStatus.DRAFT)) {
      return res.status(400).json({ success: false, message: 'Cannot modify this order' });
    }

    const item = await OrderItem.findOne({ _id: req.params.itemId, orderId: order._id });
    if (!item) return res.status(404).json({ success: false, message: 'Item not found' });

    if (quantity !== undefined) {
      item.quantity = quantity;
      item.subtotal = item.unitPrice * quantity;
    }
    if (notes !== undefined) {
      item.notes = notes;
    }
    if (quickNotes !== undefined) {
      item.quickNotes = quickNotes;
    }

    await item.save();
    await recalculateOrderTotals(order._id as string);

    res.status(200).json({ success: true, data: item });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Remove order item
// @route   DELETE /api/admin/orders/:id/items/:itemId
// @access  Private
export const removeOrderItem = async (req: Request, res: Response) => {
  try {
    const order = await Order.findOne({ _id: req.params.id, branchId: req.branchId });
    if (!order || (order.status !== OrderStatus.OPEN && order.status !== OrderStatus.DRAFT)) {
      return res.status(400).json({ success: false, message: 'Cannot modify this order' });
    }

    await OrderItem.findOneAndDelete({ _id: req.params.itemId, orderId: order._id });
    await recalculateOrderTotals(order._id as string);

    res.status(200).json({ success: true, data: {} });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Submit order
// @route   POST /api/admin/orders/:id/submit
// @access  Private
export const submitOrder = async (req: Request, res: Response) => {
  try {
    const order = await Order.findOneAndUpdate(
      { _id: req.params.id, branchId: req.branchId, status: OrderStatus.OPEN },
      { status: OrderStatus.SUBMITTED },
      { returnDocument: 'after' }
    );
    if (!order) return res.status(400).json({ success: false, message: 'Invalid order' });

    await recordStatusChange(order._id as any, OrderStatus.SUBMITTED);

    res.status(200).json({ success: true, data: order });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Mark order as cooking (informs kitchen)
// @route   POST /api/admin/orders/:id/mark-cooking
// @access  Private
export const markCooking = async (req: Request, res: Response) => {
  try {
    const order = await Order.findOneAndUpdate(
      { _id: req.params.id, branchId: req.branchId, status: OrderStatus.SUBMITTED },
      { status: OrderStatus.IN_PROGRESS },
      { returnDocument: 'after' }
    );
    if (!order) return res.status(400).json({ success: false, message: 'Invalid order' });

    await recordStatusChange(order._id as any, OrderStatus.IN_PROGRESS);

    res.status(200).json({ success: true, data: order });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Mark served
// @route   POST /api/admin/orders/:id/serve
// @access  Private
export const markServed = async (req: Request, res: Response) => {
  try {
    const order = await Order.findOneAndUpdate(
      { _id: req.params.id, branchId: req.branchId, status: { $in: [OrderStatus.SUBMITTED, OrderStatus.IN_PROGRESS] } },
      { status: OrderStatus.SERVED },
      { returnDocument: 'after' }
    );
    if (!order) return res.status(400).json({ success: false, message: 'Invalid order' });

    await recordStatusChange(order._id as any, OrderStatus.SERVED);

    res.status(200).json({ success: true, data: order });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Complete order
// @route   POST /api/admin/orders/:id/complete
// @access  Private
export const completeOrder = async (req: Request, res: Response) => {
  const session = await mongoose.startSession();
  session.startTransaction();
  try {
    const { discount = 0, paymentMethod, collectedByWaiter, tipAmount = 0, guestsCount = 1, splitPayments } = req.body;

    const order = await Order.findOne(
      { _id: req.params.id, branchId: req.branchId, status: { $in: [OrderStatus.SUBMITTED, OrderStatus.IN_PROGRESS, OrderStatus.SERVED] } }
    ).session(session);
    if (!order) {
      await session.abortTransaction();
      return res.status(400).json({ success: false, message: 'Invalid order' });
    }

    const taxRate = await getTaxRate(String(order.branchId));
    const tax = Math.max(0, (order.subtotal - discount) * taxRate);
    const total = Math.max(0, order.subtotal - discount + tax + tipAmount);

    // Optional split payment breakdown (e.g. 500 cash + rest card/transfer)
    const isSplit = Array.isArray(splitPayments) && splitPayments.length > 0;
    if (isSplit) {
      const sum = splitPayments.reduce((acc: number, p: any) => acc + (Number(p.amount) || 0), 0);
      if (Math.abs(sum - total) > 0.01) {
        await session.abortTransaction();
        return res.status(400).json({ success: false, message: 'Split payments must add up to the order total' });
      }
    }

    order.status = OrderStatus.COMPLETED;
    order.discount = discount;
    order.tax = tax;
    order.total = total;
    order.tipAmount = tipAmount;
    order.guestsCount = guestsCount;
    if (paymentMethod) order.paymentMethod = paymentMethod;
    if (isSplit) order.paymentBreakdown = splitPayments;

    const collectedByWaiterCash =
      paymentMethod === 'Cash' && collectedByWaiter && order.waiterId && !isSplit;

    // Walk-in payments were already counted into the shift at creation time,
    // except cash collected by an assigned waiter (remittance is still PENDING).
    const walkInAlreadyCounted =
      order.orderType === 'WALK_IN' &&
      order.cashRemittanceStatus !== 'PENDING';

    if (collectedByWaiterCash) {
      order.cashRemittanceStatus = 'PENDING';
    } else if (isSplit || !collectedByWaiter) {
      if (order.cashRemittanceStatus === 'PENDING') {
        order.cashRemittanceStatus = 'NOT_APPLICABLE';
      }
      // Cashier collected directly, add to their shift (skip walk-ins already counted at creation)
      if (!walkInAlreadyCounted) {
        const activeShift = await CashShift.findOne({
          branchId: req.branchId,
          openedBy: req.user?._id,
          status: CashShiftStatus.OPEN
        }).session(session);
        if (activeShift) {
          if (isSplit) {
            for (const p of splitPayments) {
              if (p.method === 'Cash') {
                activeShift.cashSales += p.amount;
                activeShift.expectedCash += p.amount;
              } else if (p.method === 'Card') {
                activeShift.cardSales += p.amount;
              } else if (p.method === 'Transfer') {
                activeShift.transferSales += p.amount;
              }
            }
          } else if (paymentMethod === 'Cash') {
            activeShift.cashSales += total;
            activeShift.expectedCash += total;
          } else if (paymentMethod === 'Card') {
            activeShift.cardSales += total;
          } else if (paymentMethod === 'Transfer') {
            activeShift.transferSales += total;
          }
          await activeShift.save({ session });
        }
      }
    }

    await order.save({ session });

    // Record status history
    await recordStatusChange(order._id as any, OrderStatus.COMPLETED, undefined, session);

    // DEDUCT INVENTORY STOCK (best-effort, but within the transaction so a
    // failure here rolls back the whole completion)
    const items = await OrderItem.find({ orderId: order._id }).session(session);
    for (const item of items) {
      const recipe = await Recipe.findOne({ foodId: item.foodId }).session(session);
      if (recipe) {
        for (const ingredient of recipe.ingredients) {
          await InventoryItem.findOneAndUpdate(
            { _id: ingredient.inventoryItemId, branchId: req.branchId },
            { $inc: { currentQuantity: -ingredient.quantity * item.quantity } },
            { session }
          );
        }
      }
    }

    // Free up the table
    if (order.tableId) {
      await Table.findByIdAndUpdate(order.tableId, { status: TableStatus.AVAILABLE }, { session });
    }

    await session.commitTransaction();

    broadcastToAdmin(String(order.branchId), 'order-completed', {
      orderId: order._id,
      tableId: order.tableId,
    });

    // Notify managers of order completion
    try {
      await createNotification({
        organizationId: String(order.organizationId),
        branchId: String(order.branchId),
        role: UserRole.MANAGER,
        type: NotificationType.ORDER_COMPLETED,
        title: 'Order completed',
        message: `Order #${order.orderNumber} — ETB ${order.total?.toFixed(2)} — marked COMPLETED.`,
        data: { orderId: order._id, total: order.total },
      });
    } catch (_) { /* notification is best-effort */ }
    
    res.status(200).json({ success: true, data: order });
  } catch (error) {
    await session.abortTransaction();
    res.status(500).json({ success: false, message: 'Server Error' });
  } finally {
    session.endSession();
  }
};

// @desc    Cancel order
// @route   POST /api/admin/orders/:id/cancel
// @access  Private
export const cancelOrder = async (req: Request, res: Response) => {
  try {
    const { voidReason } = req.body;

    const existing = await Order.findOne({ _id: req.params.id, branchId: req.branchId });
    if (!existing) return res.status(400).json({ success: false, message: 'Invalid order' });

    // If cash for a completed order already hit the register, reverse it into
    // the open shift as a refund so the drawer stays balanced.
    const cashAlreadyCounted =
      existing.status === OrderStatus.COMPLETED &&
      existing.paymentMethod === 'Cash' &&
      existing.cashRemittanceStatus !== 'PENDING';

    existing.status = OrderStatus.CANCELLED;
    existing.voidReason = voidReason;
    if (existing.cashRemittanceStatus === 'PENDING') {
      existing.cashRemittanceStatus = 'NOT_APPLICABLE';
    }
    await existing.save();

    await recordStatusChange(existing._id as any, OrderStatus.CANCELLED, voidReason || undefined);

    if (cashAlreadyCounted) {
      const activeShift = await CashShift.findOne({
        branchId: req.branchId,
        status: CashShiftStatus.OPEN,
      }).sort({ openedAt: -1 });
      if (activeShift) {
        activeShift.cashSales = Math.max(0, (activeShift.cashSales || 0) - existing.total);
        activeShift.cashRefunds = (activeShift.cashRefunds || 0) + existing.total;
        activeShift.expectedCash = Math.max(0, (activeShift.expectedCash || 0) - existing.total);
        await activeShift.save();
      }
    }

    // Free up the table
    if (existing.tableId) {
      await Table.findByIdAndUpdate(existing.tableId, { status: TableStatus.AVAILABLE });
    }

    broadcastToAdmin(String(existing.branchId), 'order-cancelled', {
      orderId: existing._id,
      tableId: existing.tableId,
    });

    res.status(200).json({ success: true, data: existing });
  } catch (error) {
    console.error('cancelOrder error:', error);
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Create a new order from Customer QR (Public)
// @route   POST /api/orders
// @access  Public
export const createPublicOrder = async (req: Request, res: Response) => {
  try {
    const { tableNumber, customerName, phoneNumber, items } = req.body;
    
    // Default to the first branch in the system until QR tokens are implemented
    const branch = await Branch.findOne();
    if (!branch) {
      return res.status(500).json({ success: false, message: 'No branch configured in the system' });
    }
    
    // Find a table by tableNumber
    const table = await Table.findOne({ tableNumber, branchId: branch._id });
    if (!table) {
      return res.status(404).json({ success: false, message: `Table ${tableNumber} not found` });
    }

    if (!items || !items.length) {
      return res.status(400).json({ success: false, message: 'No items provided' });
    }

    // Generate Order Number
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
    let orderNumber = 'ORD-';
    for (let i = 0; i < 6; i++) {
      orderNumber += chars.charAt(Math.floor(Math.random() * chars.length));
    }

    // Create the order
    const order = await Order.create({
      organizationId: branch.organizationId,
      branchId: branch._id,
      tableId: table._id,
      customerName,
      customerPhone: phoneNumber,
      status: OrderStatus.SUBMITTED, // Directly submitted by customer
      orderNumber,
    });

    // Create order items
    for (const item of items) {
      const food = await Food.findById(item.foodId);
      if (food) {
        const unitPrice = food.price;
        const subtotal = unitPrice * item.quantity;
        
        await OrderItem.create({
          orderId: order._id,
          foodId: food._id,
          quantity: item.quantity,
          unitPrice,
          subtotal,
        });
      }
    }
    
    // Recalculate totals
    await recalculateOrderTotals(order._id as string);

    // Fetch the fully populated order to return
    const populatedOrder = await Order.findById(order._id).populate({
      path: 'items',
      populate: { path: 'foodId', select: 'name price' }
    }).populate('tableId', 'tableNumber');

    res.status(201).json({ success: true, data: populatedOrder });
  } catch (error) {
    console.error('Error in createPublicOrder:', error);
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Get order by ID (Public)
// @route   GET /api/orders/:id
// @access  Public
export const getOrderById = async (req: Request, res: Response) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(String(req.params.id))) {
      return res.status(404).json({ success: false, message: 'Order not found' });
    }

    const order = await Order.findById(req.params.id).populate({
      path: 'items',
      populate: { path: 'foodId', select: 'name price' }
    }).populate('tableId', 'tableNumber').lean();

    if (!order) {
      return res.status(404).json({ success: false, message: 'Order not found' });
    }

    // Public endpoint: never leak customer PII to an unauthenticated caller.
    const safeOrder: Record<string, unknown> = { ...order };
    delete safeOrder.customerName;
    delete safeOrder.customerPhone;

    res.status(200).json({ success: true, data: safeOrder });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Submit feedback for an order (Public)
// @route   POST /api/orders/:id/feedback
// @access  Public
export const submitFeedback = async (req: Request, res: Response) => {
  try {
    const { rating, comment } = req.body;
    if (!rating) return res.status(400).json({ success: false, message: 'Rating is required' });
    if (!mongoose.Types.ObjectId.isValid(String(req.params.id))) {
      return res.status(404).json({ success: false, message: 'Order not found' });
    }

    const feedback = await Feedback.findOneAndUpdate(
      { orderId: req.params.id },
      { rating, comment },
      { upsert: true, new: true }
    );

    res.status(200).json({ success: true, data: feedback });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Submit a draft order from Customer QR (Public)
// @route   POST /api/orders/draft
// @access  Public
export const submitDraftOrder = async (req: Request, res: Response) => {
  const session = await mongoose.startSession();
  session.startTransaction();
  try {
    const { tableNumber, branchId, customerName, phoneNumber, items } = req.body;
    
    let branch;
    if (branchId) {
      branch = await Branch.findById(branchId).session(session);
    } else {
      // Fallback for local testing without QR code
      branch = await Branch.findOne().session(session);
    }

    if (!branch) {
      await session.abortTransaction();
      return res.status(404).json({ success: false, message: 'Branch not found' });
    }
    
    // Find a table by tableNumber
    const table = await Table.findOne({ tableNumber, branchId: branch._id }).session(session);
    if (!table) {
      await session.abortTransaction();
      return res.status(404).json({ success: false, message: `Table ${tableNumber} not found` });
    }

    if (!items || !items.length) {
      await session.abortTransaction();
      return res.status(400).json({ success: false, message: 'No items provided' });
    }

    // Look for an active order
    let order = await Order.findOne({
      tableId: table._id,
      branchId: branch._id,
      status: { $nin: [OrderStatus.COMPLETED, OrderStatus.CANCELLED] },
    }).session(session);

    if (!order) {
      // Generate Order Number
      const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
      let orderNumber = 'ORD-';
      for (let i = 0; i < 6; i++) {
        orderNumber += chars.charAt(Math.floor(Math.random() * chars.length));
      }

      // Generate human-friendly tracking code
      const trackingCode = generateTrackingCode();

      const [createdOrder] = await Order.create([{
        organizationId: branch.organizationId,
        branchId: branch._id,
        tableId: table._id,
        customerName,
        customerPhone: phoneNumber,
        waiterId: table.assignedWaiterId || undefined,
        status: OrderStatus.DRAFT,
        orderNumber,
        trackingCode,
        statusHistory: [{ status: OrderStatus.DRAFT, timestamp: new Date(), note: 'Customer draft submitted' }],
      }], { session });
      order = createdOrder;

      // Auto-mark table as OCCUPIED
      await Table.findByIdAndUpdate(table._id, { status: TableStatus.OCCUPIED }, { session });
    } else if (!order.waiterId && table.assignedWaiterId) {
      // Customer added items to an existing unassigned order — bind it to the
      // waiter currently assigned to the table so it lands in their feed.
      order.waiterId = table.assignedWaiterId;
      await order.save({ session });
    }

    // Append items to the order
    for (const item of items) {
      const food = await Food.findById(item.foodId).session(session);
      if (food) {
        // Check if this food already exists in the order — merge quantities
        const existingItem = await OrderItem.findOne({ orderId: order._id, foodId: food._id }).session(session);
        if (existingItem) {
          existingItem.quantity += item.quantity;
          existingItem.subtotal = existingItem.unitPrice * existingItem.quantity;
          await existingItem.save({ session });
        } else {
          const unitPrice = food.price;
          const subtotal = unitPrice * item.quantity;
          await OrderItem.create([{
            orderId: order._id,
            foodId: food._id,
            quantity: item.quantity,
            unitPrice,
            subtotal,
          }], { session });
        }
      }
    }
    
    // Recalculate totals
    await recalculateOrderTotals(order._id as string, session);

    // Revert status to OPEN if it was SUBMITTED or SERVED so the waiter can confirm the new items
    if (order.status === OrderStatus.SUBMITTED || order.status === OrderStatus.SERVED) {
      order.status = OrderStatus.OPEN;
      await order.save({ session });
      await recordStatusChange(order._id as any, OrderStatus.OPEN, 'Reverted for new items', session);
    }

    await session.commitTransaction();

    // Fetch the fully populated order to return
    const populatedOrder = await Order.findById(order._id).populate({
      path: 'items',
      populate: { path: 'foodId', select: 'name price' }
    }).populate('tableId', 'tableNumber');

    // Broadcast SSE event to admin dashboard
    try {
      broadcastToAdmin(String(branch._id), 'draft-created', {
        orderId: order._id,
        trackingCode: order.trackingCode,
        tableNumber,
        itemCount: items.length,
      });
      if (table.assignedWaiterId) {
        broadcastToAdmin(String(branch._id), 'order:assigned', {
          orderId: order._id,
          orderNumber: order.orderNumber,
          orderType: 'DINE_IN',
          tableNumber,
          waiterId: table.assignedWaiterId,
        });
      }
    } catch (_) { /* SSE is best-effort */ }

    // Persist notification — a draft needs the table's assigned waiter to
    // confirm it. Hit that waiter directly when one is assigned; otherwise
    // fall back to broadcasting to the WAITER role for the branch.
    try {
      const assignedWaiterId = table.assignedWaiterId;
      await createNotification({
        organizationId: branch.organizationId,
        branchId: branch._id,
        userId: assignedWaiterId || undefined,
        role: assignedWaiterId ? undefined : UserRole.WAITER,
        type: NotificationType.ORDER_NEW,
        title: assignedWaiterId ? 'Order assigned to you' : 'New order draft',
        message: assignedWaiterId
          ? `Table ${tableNumber} submitted ${items.length} item${items.length !== 1 ? 's' : ''}. Tracking #${order.trackingCode}.`
          : `Table ${tableNumber} submitted ${items.length} item${items.length !== 1 ? 's' : ''}. Tracking #${order.trackingCode}.`,
        data: { orderId: order._id, tableId: table._id, tableNumber, trackingCode: order.trackingCode },
      });
    } catch (_) { /* notification is best-effort */ }

    res.status(201).json({ success: true, data: populatedOrder });
  } catch (error) {
    await session.abortTransaction();
    console.error('Error in submitDraftOrder:', error);
    res.status(500).json({ success: false, message: 'Server Error' });
  } finally {
    session.endSession();
  }
};

// @desc    Confirm a draft order (waiter reviewed & approved)
// @route   PATCH /api/admin/orders/:id/confirm
// @access  Private
export const confirmDraftOrder = async (req: Request, res: Response) => {
  try {
    const order = await Order.findOne(
      { _id: req.params.id, branchId: req.branchId, status: OrderStatus.DRAFT }
    );
    if (!order) return res.status(400).json({ success: false, message: 'Invalid order or not a draft' });

    // Recalculate totals in case waiter modified items
    await recalculateOrderTotals(order._id as string);

    // Move to SUBMITTED (waiter confirmed, food is being prepared)
    order.status = OrderStatus.SUBMITTED;
    order.waiterId = req.user?._id;
    await order.save();

    await recordStatusChange(order._id as any, OrderStatus.SUBMITTED, 'Draft confirmed');

    // Fetch fully populated order
    const populatedOrder = await Order.findById(order._id)
      .populate({ path: 'items', populate: { path: 'foodId', select: 'name price' } })
      .populate('tableId', 'tableNumber')
      .populate('waiterId', 'name');

    // Broadcast SSE event
    try {
      broadcastToAdmin(String(order.branchId), 'order-confirmed', {
        orderId: order._id,
        trackingCode: order.trackingCode,
        status: order.status,
      });
    } catch (_) { /* SSE is best-effort */ }

    res.status(200).json({ success: true, data: populatedOrder });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Split an order
// @route   POST /api/admin/orders/:id/split
// @access  Private
export const splitOrder = async (req: Request, res: Response) => {
  const session = await mongoose.startSession();
  session.startTransaction();
  try {
    const { mode, splitAmount, items } = req.body;
    
    const order = await Order.findOne({
      _id: req.params.id,
      branchId: req.branchId,
      status: { $nin: [OrderStatus.COMPLETED, OrderStatus.CANCELLED] }
    }).session(session);

    if (!order) {
      await session.abortTransaction();
      return res.status(404).json({ success: false, message: 'Order not found or cannot be split' });
    }

    const orderNumber = `SPLIT-${generateTrackingCode()}`;

    // Create a new child order
    const splitOrder = await Order.create([{
      organizationId: order.organizationId,
      branchId: order.branchId,
      tableId: order.tableId,
      waiterId: order.waiterId,
      orderType: order.orderType,
      customerName: order.customerName ? `${order.customerName} (Split)` : 'Split Customer',
      status: OrderStatus.OPEN,
      orderNumber,
    }], { session });

    if (mode === 'amount') {
      // Create a dummy item in splitOrder for the amount
      const amount = Number(splitAmount);
      
      const splitFoodItem = await Food.findOne({ name: 'Custom Amount', branchId: req.branchId }).session(session);
      let splitFoodId = splitFoodItem?._id;
      
      if (!splitFoodId) {
        // Find a category or create a generic one
        const category = await Category.findOne({ branchId: req.branchId }).session(session)
          || (await Category.create([{ branchId: req.branchId, name: 'Misc' }], { session }))[0];

        // Create a generic item if it doesn't exist
        const newFood = await Food.create([{
          branchId: req.branchId,
          categoryId: category._id,
          name: 'Custom Amount',
          description: 'Custom split amount',
          price: 1,
        }], { session });
        splitFoodId = newFood[0]._id as any;
      }

      await OrderItem.create([{
        orderId: splitOrder[0]._id,
        foodId: splitFoodId,
        quantity: 1,
        unitPrice: amount,
        subtotal: amount,
        notes: 'Split by amount',
      }], { session });

      // Apply a discount to original order
      order.discount = (order.discount || 0) + amount;
      await order.save({ session });
    } else if (mode === 'item' && items) {
      // Move items
      for (const [itemId, quantity] of Object.entries(items)) {
        const qty = Number(quantity);
        const orderItem = await OrderItem.findOne({ _id: itemId, orderId: order._id }).session(session);
        
        if (orderItem && qty > 0) {
          if (qty >= orderItem.quantity) {
            // Move completely
            orderItem.orderId = splitOrder[0]._id;
            await orderItem.save({ session });
          } else {
            // Split quantity
            orderItem.quantity -= qty;
            orderItem.subtotal = orderItem.unitPrice * orderItem.quantity;
            await orderItem.save({ session });

            await OrderItem.create([{
              organizationId: order.organizationId,
              branchId: order.branchId,
              orderId: splitOrder[0]._id,
              foodId: orderItem.foodId,
              quantity: qty,
              unitPrice: orderItem.unitPrice,
              subtotal: orderItem.unitPrice * qty,
              notes: orderItem.notes,
            }], { session });
          }
        }
      }
    }

    await recalculateOrderTotals(order._id as string, session);
    await recalculateOrderTotals(splitOrder[0]._id as string, session);

    await session.commitTransaction();

    res.status(200).json({ success: true, message: 'Order split successfully' });
  } catch (error) {
    await session.abortTransaction();
    console.error('Error in splitOrder:', error);
    res.status(500).json({ success: false, message: 'Server Error' });
  } finally {
    session.endSession();
  }
};

// @desc    Request bill for an order
// @route   POST /api/admin/orders/:id/request-bill
// @access  Private
export const requestBill = async (req: Request, res: Response) => {
  try {
    const order = await Order.findOneAndUpdate(
      { _id: req.params.id, branchId: req.branchId },
      { billRequested: true },
      { new: true }
    ).populate('tableId', 'tableNumber');

    if (!order) return res.status(404).json({ success: false, message: 'Order not found' });

    broadcastToAdmin(String(order.branchId), 'bill-requested', {
      orderId: order._id,
      tableNumber: (order.tableId as any)?.tableNumber || 'Unknown',
    });

    // Notify cashiers + managers that a table wants the bill
    try {
      await createNotification({
        organizationId: String(order.organizationId),
        branchId: String(order.branchId),
        role: UserRole.CASHIER,
        type: NotificationType.BILL_REQUESTED,
        title: 'Bill requested',
        message: `Table ${(order.tableId as any)?.tableNumber || '?'} has requested the bill.`,
        data: { orderId: order._id, tableId: order.tableId as any },
      });
    } catch (_) { /* notification is best-effort */ }

    res.status(200).json({ success: true, data: order });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Request void for an order item
// @route   POST /api/admin/orders/:id/items/:itemId/request-void
// @access  Private
export const requestVoid = async (req: Request, res: Response) => {
  try {
    const item = await OrderItem.findOneAndUpdate(
      { _id: req.params.itemId, orderId: req.params.id },
      { status: 'VOID_REQUESTED' },
      { new: true }
    );

    if (!item) return res.status(404).json({ success: false, message: 'Item not found' });

    const order = await Order.findById(req.params.id).populate('tableId', 'tableNumber');
    
    broadcastToAdmin(String(req.branchId), 'void-requested', {
      orderId: req.params.id,
      itemId: item._id,
      tableNumber: (order?.tableId as any)?.tableNumber || 'Unknown',
    });

    // Notify managers of the void request
    try {
      await createNotification({
        organizationId: String(req.organizationId),
        branchId: String(req.branchId),
        role: UserRole.MANAGER,
        type: NotificationType.VOID_REQUESTED,
        title: 'Void requested',
        message: `A waiter requested a void for item in order for Table ${(order?.tableId as any)?.tableNumber || '?'}.`,
        data: { orderId: req.params.id, itemId: item._id },
      });
    } catch (_) { /* notification is best-effort */ }

    res.status(200).json({ success: true, data: item });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Approve void for an order item
// @route   POST /api/admin/orders/:id/items/:itemId/approve-void
// @access  Private
export const approveVoid = async (req: Request, res: Response) => {
  try {
    const item = await OrderItem.findOne({ _id: req.params.itemId, orderId: req.params.id });
    if (!item) return res.status(404).json({ success: false, message: 'Item not found' });

    item.status = 'VOIDED' as any;
    item.quantity = 0;
    item.subtotal = 0;
    await item.save();

    await recalculateOrderTotals(String(req.params.id));
    
    broadcastToAdmin(String(req.branchId), 'void-approved', {
      orderId: req.params.id,
      itemId: item._id,
    });

    res.status(200).json({ success: true, data: item });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};
