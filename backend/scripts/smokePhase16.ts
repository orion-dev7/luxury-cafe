import mongoose from 'mongoose';
import bcrypt from 'bcrypt';
import dotenv from 'dotenv';
dotenv.config();

const API = 'http://localhost:5001';
const pass = (m: string) => console.log(`PASS: ${m}`);
const fail = (m: string) => { console.error(`FAIL: ${m}`); process.exitCode = 1; };
const created: any[] = [];

const api = async (path: string, opts: { method?: string; headers?: Record<string, string>; body?: any } = {}) => {
  const res = await fetch(`${API}${path}`, {
    method: opts.method ?? 'GET',
    headers: { 'Content-Type': 'application/json', ...opts.headers },
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });
  const json = await res.json().catch(() => null);
  return { status: res.status, json };
};

const cleanup = async () => {
  for (const item of created.reverse()) {
    if (item.type === 'org') await mongoose.connection.collection('organizations').deleteOne({ _id: item.id });
    else if (item.type === 'branch') await mongoose.connection.collection('branches').deleteOne({ _id: item.id });
    else if (item.type === 'user') await mongoose.connection.collection('users').deleteOne({ _id: item.id });
    else if (item.type === 'order') await mongoose.connection.collection('orders').deleteOne({ _id: item.id });
    else if (item.type === 'food') await mongoose.connection.collection('foods').deleteOne({ _id: item.id });
    else if (item.type === 'category') await mongoose.connection.collection('categories').deleteOne({ _id: item.id });
  }
};

const run = async () => {
  await mongoose.connect(process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/digital-menu');

  for (let i = 0; i < 15; i++) {
    try {
      await fetch(`${API}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' } });
      break;
    } catch { await new Promise(r => setTimeout(r, 1000)); }
  }

  // Setup: org, 2 branches, owner, waiter, food
  const org = await mongoose.connection.collection('organizations').insertOne({ name: 'Phase16Org', createdAt: new Date(), updatedAt: new Date() });
  created.push({ type: 'org', id: org.insertedId });

  const insertBranch = async (name: string) => {
    const b = await mongoose.connection.collection('branches').insertOne({
      organizationId: org.insertedId, name, address: `${name} addr`, phone: '0', isActive: true,
      taxRate: 0.1, createdAt: new Date(), updatedAt: new Date(),
    });
    created.push({ type: 'branch', id: b.insertedId });
    return String(b.insertedId);
  };

  const branchIdA = await insertBranch('BranchA');
  const branchIdB = await insertBranch('BranchB');

  const insertUser = async (name: string, email: string, branchId: string) => {
    const u = await mongoose.connection.collection('users').insertOne({
      organizationId: org.insertedId, branchId: new mongoose.Types.ObjectId(branchId),
      name, email, passwordHash: await bcrypt.hash('pass123', 10), role: 'OWNER', isActive: true,
      createdAt: new Date(), updatedAt: new Date(),
    });
    created.push({ type: 'user', id: u.insertedId });
    return String(u.insertedId);
  };

  await insertUser('Owner', 'phase16.owner@example.com', branchIdA);

  // Food (shared org-wide via branchId for ordering)
  const cat = await mongoose.connection.collection('categories').insertOne({
    organizationId: org.insertedId, branchId: new mongoose.Types.ObjectId(branchIdA), name: 'P16Cat', displayOrder: 1, isActive: true, createdAt: new Date(), updatedAt: new Date(),
  });
  created.push({ type: 'category', id: cat.insertedId });

  const food = await mongoose.connection.collection('foods').insertOne({
    branchId: new mongoose.Types.ObjectId(branchIdA), categoryId: cat.insertedId, name: 'P16Burger', price: 200,
    imageUrls: [], isAvailable: true, isPopular: false, isChefRecommended: false, isNewItem: true,
    isVegetarian: false, isVegan: false, isHalal: false, isSpicy: false, containsNuts: false, isGlutenFree: false,
    createdAt: new Date(), updatedAt: new Date(),
  });
  created.push({ type: 'food', id: food.insertedId });

  // Login
  const login = await api('/api/auth/login', { method: 'POST', body: { email: 'phase16.owner@example.com', password: 'pass123' } });
  if (login.status !== 200 || !login.json?.data?.token) { fail(`login failed ${login.status}`); await cleanup(); await mongoose.disconnect(); return; }
  const token: string = login.json.data.token;

  const authHeaders = (branchId?: string) => ({
    Authorization: `Bearer ${token}`,
    ...(branchId ? { 'x-branch-id': branchId } : {}),
  });

  // Create 2 completed orders in BranchA
  const createCompletedOrder = async (branchId: string) => {
    const table = await mongoose.connection.collection('tables').insertOne({
      organizationId: org.insertedId, branchId: new mongoose.Types.ObjectId(branchId), tableNumber: Math.floor(Math.random() * 1000),
      capacity: 4, status: 'AVAILABLE', createdAt: new Date(), updatedAt: new Date(),
    });
    const order = await mongoose.connection.collection('orders').insertOne({
      organizationId: org.insertedId, branchId: new mongoose.Types.ObjectId(branchId),
      tableId: table.insertedId, tableNumber: 1, status: 'COMPLETED', orderType: 'DINE_IN',
      subtotal: 200, total: 200, tipAmount: 0, taxAmount: 0, discount: 0,
      paymentMethod: 'Cash', cashRemittanceStatus: 'PENDING', createdAt: new Date(), updatedAt: new Date(),
    });
    created.push({ type: 'order', id: order.insertedId });
    return String(order.insertedId);
  };

  await createCompletedOrder(branchIdA);
  await createCompletedOrder(branchIdA);
  await createCompletedOrder(branchIdB);

  // ── TEST 1: branch-stats returns both branches (no header) ──────────────
  const stats = await api('/api/admin/dashboard/branch-stats', { headers: authHeaders() });
  if (stats.status !== 200) { fail(`branch-stats status ${stats.status}`); }
  else {
    const d = stats.json?.data;
    if (!d || d.branchCount < 2) { fail(`branch-stats branchCount ${d?.branchCount}`); }
    else { pass('branch-stats returns both branches'); }
    if (d.best === null) { fail('branch-stats best is null despite having orders'); }
    else { pass(`branch-stats best=${d.best.name}`); }
  }

  // ── TEST 2: getOrders without x-branch-id returns orders from both branches ──
  const allOrders = await api('/api/admin/orders', { headers: authHeaders() });
  if (allOrders.status !== 200) { fail(`getOrders all status ${allOrders.status}`); }
  else {
    const count = allOrders.json?.totalCount ?? 0;
    if (count < 3) { fail(`getOrders all got ${count} orders, expected ≥3`); }
    else { pass(`getOrders all returns ${count} orders (both branches)`); }
  }

  // ── TEST 3: getOrders with ?branchId=X filters to that branch only ───────
  const branchAOrders = await api(`/api/admin/orders?branchId=${branchIdA}`, { headers: authHeaders() });
  if (branchAOrders.status !== 200) { fail(`getOrders branchA status ${branchAOrders.status}`); }
  else {
    const count = branchAOrders.json?.totalCount ?? 0;
    if (count !== 2) { fail(`getOrders branchA got ${count}, expected 2`); }
    else { pass('getOrders branchId override returns only BranchA orders'); }
  }

  // Verify the response includes populated branchId.name
  const firstOrder = branchAOrders.json?.data?.[0];
  if (firstOrder?.branchId?.name === 'BranchA') { pass('order.branchId populated with branch name'); }
  else { fail(`order.branchId.name = ${firstOrder?.branchId?.name} (expected "BranchA")`); }

  // ── TEST 4: branch-stats unwrapped (unwrap:true) via adminApi shape ──────
  const statsUnwrapped = stats.json?.data;
  if (Array.isArray(statsUnwrapped?.branches)) { pass('branch-stats unwrap shape branches is array'); }
  else { fail('branch-stats branches missing or not array'); }

  // ── TEST 5: branch stats per-branch totals ──────────────────────────────
  const branchAStats = statsUnwrapped?.branches.find((b: any) => b.id === branchIdA);
  if (branchAStats) {
    if (branchAStats.orderCount === 2) { pass(`BranchA orderCount=${branchAStats.orderCount}`); }
    else { fail(`BranchA orderCount=${branchAStats.orderCount}, expected 2`); }
    if (branchAStats.revenue === 400) { pass(`BranchA revenue=${branchAStats.revenue}`); }
    else { fail(`BranchA revenue=${branchAStats.revenue}, expected 400`); }
  } else { fail('BranchA not in branch-stats'); }

  const branchBStats = statsUnwrapped?.branches.find((b: any) => b.id === branchIdB);
  if (branchBStats?.orderCount === 1) { pass(`BranchB orderCount=${branchBStats.orderCount}`); }
  else { fail(`BranchB orderCount=${branchBStats?.orderCount}, expected 1`); }

  // ── CLEANUP ─────────────────────────────────────────────────────────────
  await cleanup();
  await mongoose.disconnect();
};

run().catch(async (e) => { console.error(e); await mongoose.disconnect(); process.exit(1); });
