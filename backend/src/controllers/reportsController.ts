import { Request, Response } from 'express';
import Order, { OrderStatus } from '../models/Order';
import OrderItem from '../models/OrderItem';
import Expense from '../models/Expense';
import Purchase from '../models/Purchase';
import Food from '../models/Food';
import Category from '../models/Category';
import User from '../models/User';
import { toCSV, csvResponse } from '../utils/csv';

type ReportPeriod = 'TODAY' | 'WEEK' | 'MONTH';

const DAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

const sum = (values: number[]) => values.reduce((acc, v) => acc + (v || 0), 0);
const round2 = (value: number) => Math.round(value * 100) / 100;

function startOfDay(date = new Date()): Date {
  const start = new Date(date);
  start.setHours(0, 0, 0, 0);
  return start;
}

function startOfWeek(date = new Date()): Date {
  const day = date.getDay() || 7; // Sun=0 → 7, so Monday is day 1
  const start = startOfDay(date);
  start.setDate(date.getDate() - day + 1);
  return start;
}

function startOfMonth(date = new Date()): Date {
  return new Date(date.getFullYear(), date.getMonth(), 1);
}

function computeStartDate(period: ReportPeriod, now = new Date()): Date {
  if (period === 'TODAY') return startOfDay(now);
  if (period === 'WEEK') return startOfWeek(now);
  return startOfMonth(now);
}

/**
 * Compute the immediately preceding period window for change comparisons.
 * e.g. TODAY → yesterday, WEEK → last week (Mon–Sun), MONTH → previous calendar month.
 */
function computePreviousPeriod(period: ReportPeriod, now = new Date()): { start: Date; end: Date } {
  if (period === 'TODAY') {
    const end = new Date(now);
    end.setDate(end.getDate() - 1);
    end.setHours(23, 59, 59, 999);
    const start = startOfDay(end);
    return { start, end };
  }

  if (period === 'WEEK') {
    const end = startOfWeek(now);
    end.setMilliseconds(-1);
    const start = new Date(end);
    start.setDate(end.getDate() - 6);
    start.setHours(0, 0, 0, 0);
    return { start, end };
  }

  const end = startOfMonth(now);
  end.setMilliseconds(-1);
  const start = new Date(end.getFullYear(), end.getMonth(), 1);
  return { start, end };
}

function periodLabel(period: ReportPeriod, start: Date): string {
  const fmt = new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric' });
  if (period === 'TODAY') return `Today · ${fmt.format(start)}`;
  if (period === 'WEEK') return `This week · ${fmt.format(start)} – ${fmt.format(new Date())}`;
  return `This month · ${new Intl.DateTimeFormat('en', { month: 'long', year: 'numeric' }).format(start)}`;
}

function bucketKey(date: Date, period: ReportPeriod): string {
  if (period === 'TODAY') {
    const h = date.getHours();
    return `${h % 12 === 0 ? 12 : h % 12}${h < 12 ? 'a' : 'p'}`;
  }
  if (period === 'WEEK') return DAY_LABELS[(date.getDay() + 1) % 7]; // Mon..Sun
  return `${date.getDate()}`; // day of month
}

function bucketLabel(index: number, period: ReportPeriod): string {
  if (period === 'TODAY') {
    const h = index + 6; // buckets start at 6a
    return `${h % 12 === 0 ? 12 : h % 12}${h < 12 ? 'a' : 'p'}`;
  }
  if (period === 'WEEK') return DAY_LABELS[(index + 1) % 7]; // Mon..Sun
  return `${index + 1}`;
}

function buildSalesTrend(
  orders: { createdAt: Date; total: number }[],
  period: ReportPeriod,
): { label: string; sales: number }[] {
  const buckets = new Map<string, number>();
  for (const order of orders) {
    const key = bucketKey(new Date(order.createdAt), period);
    buckets.set(key, (buckets.get(key) ?? 0) + order.total);
  }

  const trend: { label: string; sales: number }[] = [];
  if (period === 'TODAY') {
    const nowHour = new Date().getHours();
    for (let h = 6; h <= nowHour; h++) trend.push({ label: bucketLabel(h - 6, period), sales: buckets.get(bucketLabel(h - 6, period)) ?? 0 });
    return trend;
  }

  if (period === 'WEEK') {
    for (let i = 0; i < 7; i++) trend.push({ label: bucketLabel(i, period), sales: buckets.get(bucketLabel(i, period)) ?? 0 });
    return trend;
  }

  const cursor = computeStartDate(period);
  const today = new Date();
  let day = 1;
  while (cursor <= today) {
    trend.push({ label: `${day}`, sales: buckets.get(String(day)) ?? 0 });
    cursor.setDate(cursor.getDate() + 1);
    day += 1;
  }
  return trend;
}

function buildDailyRevenue(orders: { createdAt: Date; total: number; status: string }[], period: ReportPeriod) {
  const days = new Map<string, { date: string; revenue: number; orders: number }>();
  for (const order of orders) {
    const d = new Date(order.createdAt);
    const key = d.toISOString().slice(0, 10);
    const entry = days.get(key) ?? { date: key, revenue: 0, orders: 0 };
    entry.revenue += order.total || 0;
    entry.orders += 1;
    days.set(key, entry);
  }

  const sorted = [...days.values()].sort((a, b) => a.date.localeCompare(b.date));

  if (period !== 'TODAY') {
    const fmt = new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric' });
    return sorted.map((d) => ({ ...d, label: fmt.format(new Date(d.date + 'T00:00:00')) }));
  }

  // TODAY → hourly buckets instead
  return sorted;
}

function paymentBreakdown(orders: { paymentMethod?: string; total?: number; paymentBreakdown?: { method: string; amount: number }[] }[]) {
  const totals = new Map<string, { count: number; amount: number }>();
  for (const order of orders) {
    if (order.paymentBreakdown && order.paymentBreakdown.length > 0) {
      for (const part of order.paymentBreakdown) {
        const entry = totals.get(part.method) ?? { count: 0, amount: 0 };
        entry.count += 1;
        entry.amount += part.amount || 0;
        totals.set(part.method, entry);
      }
    } else {
      const method = order.paymentMethod || 'Other';
      const entry = totals.get(method) ?? { count: 0, amount: 0 };
      entry.count += 1;
      entry.amount += order.total || 0;
      totals.set(method, entry);
    }
  }
  return [...totals.entries()]
    .map(([method, value]) => ({ method, ...value, amount: round2(value.amount) }))
    .sort((a, b) => b.amount - a.amount);
}

function orderTypeSplit(orders: { orderType?: string; total?: number }[]) {
  const totals = new Map<string, { count: number; revenue: number }>();
  for (const order of orders) {
    const type = order.orderType || 'DINE_IN';
    const entry = totals.get(type) ?? { count: 0, revenue: 0 };
    entry.count += 1;
    entry.revenue += order.total || 0;
    totals.set(type, entry);
  }
  return [...totals.entries()].map(([type, value]) => ({ type, ...value, revenue: round2(value.revenue) }));
}

function changePercent(current: number, previous: number): number {
  if (!previous) return current > 0 ? 100 : 0;
  return Math.round(((current - previous) / previous) * 100 * 10) / 10;
}

// @desc    Get aggregated business report
// @route   GET /api/admin/reports?period=TODAY|WEEK|MONTH
// @access  Private (OWNER, MANAGER)
export const getReports = async (req: Request, res: Response) => {
  try {
    const period = (req.query.period as ReportPeriod) || 'MONTH';
    const startDate = computeStartDate(period);
    const prevRange = computePreviousPeriod(period);

    const scopeFilter: Record<string, unknown> = {
      organizationId: req.organizationId,
      createdAt: { $gte: startDate },
    };
    if (req.branchId) scopeFilter.branchId = req.branchId;

    const prevScopeFilter: Record<string, unknown> = {
      organizationId: req.organizationId,
      createdAt: { $gte: prevRange.start, $lte: prevRange.end },
    };
    if (req.branchId) prevScopeFilter.branchId = req.branchId;

    const [orders, prevOrders, expenses, purchases] = await Promise.all([
      Order.find({ ...scopeFilter, status: OrderStatus.COMPLETED })
        .select('total subtotal tableId orderType paymentMethod paymentBreakdown waiterId createdAt')
        .lean(),
      Order.find({ ...prevScopeFilter, status: OrderStatus.COMPLETED })
        .select('total')
        .lean(),
      Expense.find(scopeFilter).select('category amount createdAt').lean(),
      Purchase.find(scopeFilter).select('cost').lean(),
    ]);

    const totalSales = round2(sum(orders.map((o) => o.total)));
    const prevSales = round2(sum(prevOrders.map((o) => o.total)));
    const totalExpenses = round2(sum(expenses.map((e) => e.amount)));
    const foodCost = round2(sum(purchases.map((p) => p.cost)));
    const wasteCost = 0;
    const estimatedProfit = round2(totalSales - foodCost - totalExpenses - wasteCost);
    const avgTicket = orders.length ? round2(totalSales / orders.length) : 0;
    const prevAvgTicket = prevOrders.length ? round2(prevSales / prevOrders.length) : 0;

    const salesTrend = buildSalesTrend(orders, period);
    const dailyRevenue = buildDailyRevenue(orders, period);

    // Top foods + category + zero-sales aggregation
    const orderItems = orders.length
      ? await OrderItem.find({ orderId: { $in: orders.map((o) => o._id) } })
          .select('foodId quantity subtotal orderId')
          .lean()
      : [];
    const foodIds = [...new Set(orderItems.map((i) => i.foodId.toString()))];
    const foods = foodIds.length
      ? await Food.find({ _id: { $in: foodIds } }).select('name categoryId price isAvailable').lean()
      : [];
    const foodMap = new Map(foods.map((f) => [f._id.toString(), f]));
    const categoryIds = [...new Set(foods.map((f) => String(f.categoryId)))];
    const categories = categoryIds.length
      ? await Category.find({ _id: { $in: categoryIds } }).select('name').lean()
      : [];
    const categoryName = new Map(categories.map((c) => [c._id.toString(), c.name]));

    const byFood = new Map<string, { orders: Set<string>; revenue: number; qty: number }>();
    for (const item of orderItems) {
      const key = item.foodId.toString();
      const entry = byFood.get(key) ?? { orders: new Set<string>(), revenue: 0, qty: 0 };
      entry.orders.add(item.orderId.toString());
      entry.revenue += item.subtotal;
      entry.qty += item.quantity;
      byFood.set(key, entry);
    }

    const foodStats = [...byFood.entries()].map(([foodId, data]) => {
      const food = foodMap.get(foodId);
      return {
        foodId,
        name: food?.name ?? 'Unknown item',
        categoryId: food ? String(food.categoryId) : '',
        category: food ? categoryName.get(String(food.categoryId)) ?? '—' : '—',
        orders: data.orders.size,
        quantity: data.qty,
        revenue: round2(data.revenue),
        price: food?.price ?? 0,
      };
    });

    const topFoods = [...foodStats]
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 20)
      .map(({ foodId: _foodId, quantity, price: _price, ...rest }) => rest);

    // Category revenue roll-up
    const categoryRevenue = new Map<string, { category: string; revenue: number; orders: number }>();
    for (const stat of foodStats) {
      const entry = categoryRevenue.get(stat.categoryId) ?? { category: stat.category, revenue: 0, orders: 0 };
      entry.revenue += stat.revenue;
      entry.orders += stat.orders;
      categoryRevenue.set(stat.categoryId, entry);
    }

    // Zero-sales items: available menu items with category in scope that had no sales
    const soldFoodIds = new Set(foodStats.map((f) => f.foodId));
    const menuFoods = await Food.find({
      branchId: req.branchId ?? { $exists: true },
      isAvailable: true,
    }).select('name categoryId').lean();
    const zeroSalesItems = menuFoods
      .filter((f) => !soldFoodIds.has(f._id.toString()))
      .map((f) => ({
        foodId: f._id,
        name: f.name,
        category: categoryName.get(String(f.categoryId)) ?? '—',
      }))
      .slice(0, 20);

    // Expenses by category + trend
    const expenseTotals = new Map<string, number>();
    const expenseDays = new Map<string, number>();
    for (const expense of expenses) {
      expenseTotals.set(expense.category, (expenseTotals.get(expense.category) ?? 0) + expense.amount);
      const day = expense.createdAt ? expense.createdAt.toISOString().slice(0, 10) : '';
      if (day) expenseDays.set(day, (expenseDays.get(day) ?? 0) + expense.amount);
    }
    const expensesByCategory = [...expenseTotals.entries()]
      .map(([category, amount]) => ({ category, amount: round2(amount) }))
      .sort((a, b) => b.amount - a.amount);
    const expenseTrend = [...expenseDays.entries()]
      .map(([day, amount]) => ({ date: day, amount: round2(amount) }))
      .sort((a, b) => a.date.localeCompare(b.date));

    // Waiter performance within period
    const waiterIds = [...new Set(orders.map((o) => o.waiterId?.toString()).filter(Boolean))];
    const waiters = waiterIds.length
      ? await User.find({ _id: { $in: waiterIds } }).select('name').lean()
      : [];
    const waiterName = new Map(waiters.map((w) => [w._id.toString(), w.name]));
    const waiterStats = new Map<string, { name: string; orders: number; revenue: number; tips: number }>();
    for (const order of orders) {
      const id = order.waiterId?.toString();
      if (!id) continue;
      const entry = waiterStats.get(id) ?? { name: waiterName.get(id) ?? 'Unknown', orders: 0, revenue: 0, tips: 0 };
      entry.orders += 1;
      entry.revenue += order.total || 0;
      entry.tips += (order as any).tipAmount || 0;
      waiterStats.set(id, entry);
    }
    const staffPerformance = [...waiterStats.entries()]
      .map(([waiterId, value]) => ({
        waiterId,
        name: value.name,
        role: 'WAITER',
        orders: value.orders,
        revenue: round2(value.revenue),
        tips: round2(value.tips),
        avgTicket: value.orders ? round2(value.revenue / value.orders) : 0,
      }))
      .sort((a, b) => b.revenue - a.revenue);

    res.status(200).json({
      success: true,
      data: {
        periodLabel: periodLabel(period, startDate),
        period,
        totalSales,
        totalOrders: orders.length,
        avgTicket,
        avgTicketChange: changePercent(avgTicket, prevAvgTicket),
        totalSalesChange: changePercent(totalSales, prevSales),
        totalOrdersChange: changePercent(orders.length, prevOrders.length),
        previousPeriodSales: prevSales,
        previousPeriodOrders: prevOrders.length,
        totalExpenses,
        foodCost,
        wasteCost,
        estimatedProfit,
        profitMargin: totalSales ? round2((estimatedProfit / totalSales) * 100) : 0,
        salesTrend,
        dailyRevenue,
        topFoods,
        zeroSalesItems,
        categoryRevenue: [...categoryRevenue.values()]
          .map((c) => ({ ...c, revenue: round2(c.revenue) }))
          .sort((a, b) => b.revenue - a.revenue),
        paymentBreakdown: paymentBreakdown(orders),
        orderTypeSplit: orderTypeSplit(orders),
        staffPerformance,
        expensesByCategory,
        expenseTrend,
        inventoryUsage: [],
      },
    });
  } catch (error) {
    console.error('Error in getReports:', error);
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Get today's optimized summary for the reports dashboard
// @route   GET /api/admin/reports/today
// @access  Private (OWNER, MANAGER)
export const getTodayReport = async (req: Request, res: Response) => {
  try {
    const period: ReportPeriod = 'TODAY';
    const startDate = startOfDay();
    const lastWeek = new Date(startDate);
    lastWeek.setDate(lastWeek.getDate() - 7);

    const scopeFilter: Record<string, unknown> = {
      organizationId: req.organizationId,
      createdAt: { $gte: startDate },
    };
    if (req.branchId) scopeFilter.branchId = req.branchId;

    const [orders, lastWeekOrders, expenses] = await Promise.all([
      Order.find({ ...scopeFilter, status: OrderStatus.COMPLETED })
        .select('total subtotal orderType paymentMethod paymentBreakdown waiterId guestsCount createdAt')
        .lean(),
      Order.find({
        ...scopeFilter,
        status: OrderStatus.COMPLETED,
        createdAt: { $gte: lastWeek, $lt: startDate },
      })
        .select('total')
        .lean(),
      Expense.find(scopeFilter).select('category amount').lean(),
    ]);

    const revenue = round2(sum(orders.map((o) => o.total)));
    const lastWeekRevenue = round2(sum(lastWeekOrders.map((o) => o.total)));
    const orderCount = orders.length;
    const lastWeekOrderCount = lastWeekOrders.length;
    const avgTicket = orderCount ? round2(revenue / orderCount) : 0;
    const lastWeekAvgTicket = lastWeekOrderCount ? round2(lastWeekRevenue / lastWeekOrderCount) : 0;

    const salesTrend = buildSalesTrend(orders, period);

    // Top items
    const orderItems = orderCount
      ? await OrderItem.find({ orderId: { $in: orders.map((o) => o._id) } })
          .select('foodId quantity subtotal')
          .lean()
      : [];
    const foodIds = [...new Set(orderItems.map((i) => i.foodId.toString()))];
    const foods = foodIds.length ? await Food.find({ _id: { $in: foodIds } }).select('name').lean() : [];
    const foodName = new Map(foods.map((f) => [f._id.toString(), f.name]));
    const byFood = new Map<string, { orders: number; revenue: number; qty: number }>();
    for (const item of orderItems) {
      const key = item.foodId.toString();
      const entry = byFood.get(key) ?? { orders: 0, revenue: 0, qty: 0 };
      entry.orders += 1;
      entry.revenue += item.subtotal;
      entry.qty += item.quantity;
      byFood.set(key, entry);
    }
    const topItems = [...byFood.entries()]
      .map(([foodId, data]) => ({
        name: foodName.get(foodId) ?? 'Unknown item',
        quantity: data.qty,
        revenue: round2(data.revenue),
        orders: data.orders,
      }))
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 10);

    // Waiter performance
    const waiterIds = [...new Set(orders.map((o) => o.waiterId?.toString()).filter(Boolean))];
    const waiters = waiterIds.length ? await User.find({ _id: { $in: waiterIds } }).select('name').lean() : [];
    const waiterName = new Map(waiters.map((w) => [w._id.toString(), w.name]));
    const waiterStats = new Map<string, { orders: number; revenue: number; tables: number }>();
    for (const order of orders) {
      const id = order.waiterId?.toString();
      if (!id) continue;
      const entry = waiterStats.get(id) ?? { orders: 0, revenue: 0, tables: 0 };
      entry.orders += 1;
      entry.revenue += order.total || 0;
      if (order.tableId) entry.tables += 1;
      waiterStats.set(id, entry);
    }
    const staffPerformance = [...waiterStats.entries()]
      .map(([waiterId, value]) => ({
        waiterId,
        name: waiterName.get(waiterId) ?? 'Unknown',
        orders: value.orders,
        revenue: round2(value.revenue),
      }))
      .sort((a, b) => b.revenue - a.revenue);

    const totalExpenses = round2(sum(expenses.map((e) => e.amount)));

    res.status(200).json({
      success: true,
      data: {
        periodLabel: periodLabel(period, startDate),
        date: startDate.toISOString().slice(0, 10),
        revenue,
        orderCount,
        avgTicket,
        revenueChange: changePercent(revenue, lastWeekRevenue),
        orderCountChange: changePercent(orderCount, lastWeekOrderCount),
        avgTicketChange: changePercent(avgTicket, lastWeekAvgTicket),
        lastWeekRevenue,
        lastWeekOrderCount,
        totalExpenses,
        estimatedProfit: round2(revenue - totalExpenses),
        hourlyRevenue: salesTrend,
        topItems,
        paymentBreakdown: paymentBreakdown(orders),
        orderTypeSplit: orderTypeSplit(orders),
        staffPerformance,
        guestsServed: sum(orders.map((o) => o.guestsCount || 1)),
      },
    });
  } catch (error) {
    console.error('Error in getTodayReport:', error);
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};

// @desc    Export report data as CSV
// @route   GET /api/admin/reports/export/:type?period=TODAY|WEEK|MONTH
// @access  Private (OWNER, MANAGER)
export const exportReportCSV = async (req: Request, res: Response) => {
  try {
    const type = String(req.query.type || 'sales').toLowerCase();
    const period = (req.query.period as ReportPeriod) || (type === 'today' ? 'TODAY' : 'MONTH');
    const startDate = computeStartDate(period);

    const scopeFilter: Record<string, unknown> = {
      organizationId: req.organizationId,
      createdAt: { $gte: startDate },
    };
    if (req.branchId) scopeFilter.branchId = req.branchId;

    const orders = await Order.find({ ...scopeFilter, status: OrderStatus.COMPLETED })
      .select('total subtotal orderType paymentMethod paymentBreakdown waiterId tableId createdAt')
      .lean();

    const sections: Record<string, unknown>[] = [];

    const pushSection = (ordersRows: Record<string, unknown>[]) => {
      sections.push(...ordersRows);
    };

    if (type === 'sales' || type === 'waiters' || type === 'menu' || type === 'today') {
      const orderItems = orders.length
        ? await OrderItem.find({ orderId: { $in: orders.map((o) => o._id) } })
            .select('foodId quantity subtotal orderId')
            .lean()
        : [];
      const foodIds = [...new Set(orderItems.map((i) => i.foodId.toString()))];
      const foods = foodIds.length
        ? await Food.find({ _id: { $in: foodIds } }).select('name categoryId').lean()
        : [];
const foodName = new Map(foods.map((f) => [f._id.toString(), f.name]));
      const foodById = new Map(foods.map((f) => [f._id.toString(), f]));
      const categoryIds = [...new Set(foods.map((f) => String(f.categoryId)))];
      const categories = categoryIds.length
        ? await Category.find({ _id: { $in: categoryIds } }).select('name').lean()
        : [];
      const categoryName = new Map(categories.map((c) => [c._id.toString(), c.name]));

      if (type === 'sales') {
        const dailyRows = buildDailyRevenue(orders, period).map((d) => ({
          Section: 'Daily revenue',
          Date: d.date,
          'Revenue (ETB)': round2(d.revenue),
          Orders: d.orders,
        }));
        pushSection(dailyRows);
      }

      if (type === 'today') {
        const hourlyRows = buildSalesTrend(orders, 'TODAY').map((t) => ({
          Section: 'Hourly revenue',
          Hour: t.label,
          'Sales (ETB)': round2(t.sales),
        }));
        pushSection(hourlyRows);
      }

      if (type === 'sales' || type === 'today') {
        const paymentRows = paymentBreakdown(orders).map((p) => ({
          Section: 'Payment methods',
          Method: p.method,
          Count: p.count,
          'Amount (ETB)': p.amount,
        }));
        pushSection(paymentRows);
      }

      if (type === 'sales' || type === 'today') {
        const typeRows = orderTypeSplit(orders).map((t) => ({
          Section: 'Order types',
          Type: t.type,
          Orders: t.count,
          'Revenue (ETB)': t.revenue,
        }));
        pushSection(typeRows);
      }

      if (type === 'menu') {
        const byFood = new Map<string, { orders: number; revenue: number; qty: number }>();
        for (const item of orderItems) {
          const key = item.foodId.toString();
          const entry = byFood.get(key) ?? { orders: 0, revenue: 0, qty: 0 };
          entry.orders += 1;
          entry.revenue += item.subtotal;
          entry.qty += item.quantity;
          byFood.set(key, entry);
        }
        const menuRows = [...byFood.entries()]
          .map(([foodId, data]) => {
            const food = foodById.get(foodId);
            return {
              Section: 'Top items',
              Name: foodName.get(foodId) ?? 'Unknown item',
              Category: food ? categoryName.get(String(food.categoryId)) ?? '—' : '—',
              Orders: data.orders,
              Quantity: data.qty,
              'Revenue (ETB)': round2(data.revenue),
            };
          })
          .sort((a, b) => Number(b['Revenue (ETB)']) - Number(a['Revenue (ETB)']))
          .slice(0, 20);

        const soldFoodIds = new Set(byFood.keys());
        const zeroRows = (await Food.find({
          branchId: req.branchId ?? { $exists: true },
          isAvailable: true,
        })
          .select('name categoryId')
          .lean())
          .filter((f) => !soldFoodIds.has(f._id.toString()))
          .map((f) => ({
            Section: 'Zero-sales items',
            Name: f.name,
            Category: categoryName.get(String(f.categoryId)) ?? '—',
          }))
          .slice(0, 20);

        pushSection([...menuRows, ...zeroRows]);
      }
    }

    if (type === 'waiters') {
      const waiterIds = [...new Set(orders.map((o) => o.waiterId?.toString()).filter(Boolean))];
      const waiters = waiterIds.length ? await User.find({ _id: { $in: waiterIds } }).select('name').lean() : [];
      const waiterName = new Map(waiters.map((w) => [w._id.toString(), w.name]));
      const waiterStats = new Map<string, { orders: number; revenue: number; tips: number }>();
      for (const order of orders) {
        const id = order.waiterId?.toString();
        if (!id) continue;
        const entry = waiterStats.get(id) ?? { orders: 0, revenue: 0, tips: 0 };
        entry.orders += 1;
        entry.revenue += order.total || 0;
        entry.tips += (order as any).tipAmount || 0;
        waiterStats.set(id, entry);
      }
      const waiterRows = [...waiterStats.entries()]
        .map(([waiterId, value]) => ({
          Section: 'Waiter performance',
          Name: waiterName.get(waiterId) ?? 'Unknown',
          Orders: value.orders,
          'Revenue (ETB)': round2(value.revenue),
          Tips: round2(value.tips),
          'Avg ticket (ETB)': value.orders ? round2(value.revenue / value.orders) : 0,
        }))
        .sort((a, b) => Number(b['Revenue (ETB)']) - Number(a['Revenue (ETB)']));
      pushSection(waiterRows);
    }

    if (type === 'expenses' || type === 'sales') {
      const expenses = await Expense.find(scopeFilter).select('category amount createdAt').lean();
      const expenseTotals = new Map<string, number>();
      for (const expense of expenses) {
        expenseTotals.set(expense.category, (expenseTotals.get(expense.category) ?? 0) + expense.amount);
      }
      const expenseRows = [...expenseTotals.entries()]
        .map(([category, amount]) => ({
          Section: 'Expenses by category',
          Category: category,
          'Amount (ETB)': round2(amount),
        }))
        .sort((a, b) => Number(b['Amount (ETB)']) - Number(a['Amount (ETB)']));
      pushSection(expenseRows);
    }

    csvResponse(res, `${type}-report-${new Date().toISOString().slice(0, 10)}.csv`, toCSV(sections));
  } catch (error) {
    console.error('Error in exportReportCSV:', error);
    res.status(500).json({ success: false, message: 'Server Error' });
  }
};