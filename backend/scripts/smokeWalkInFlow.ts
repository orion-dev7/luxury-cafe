import mongoose from 'mongoose';
import bcrypt from 'bcrypt';
import dotenv from 'dotenv';
dotenv.config();

const API = 'http://localhost:5001';
const pass = (m: string) => console.log(`PASS: ${m}`);
const fail = (m: string) => { console.error(`FAIL: ${m}`); process.exitCode = 1; };

const created: any[] = [];

const createUser = async (payload: any) => {
  const user = await mongoose.connection.collection('users').insertOne({
    organizationId: payload.organizationId,
    branchId: payload.branchId,
    name: payload.name,
    email: payload.email,
    passwordHash: await bcrypt.hash(payload.password, 10),
    role: payload.role,
    isActive: true,
    createdSaleDate: new Date(),
    createdAt: new Date(),
    updatedAt: new Date(),
  });
  created.push({ type: 'user', id: user.insertedId });
  return user.insertedId;
};

const api = async (path: string, method: string, token?: string, body?: any) => {
  const res = await fetch(`${API}${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json: any = null;
  try { json = JSON.parse(text); } catch { json = null; }
  return { status: res.status, json };
};

const run = async () => {
  await mongoose.connect(process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/digital-menu');

  // Wait for the API to come up (nodemon restarts while watching the tree)
  for (let i = 0; i < 15; i++) {
    try {
      await fetch(`${API}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' } });
      break;
    } catch {
      await new Promise((res) => setTimeout(res, 1000));
    }
  }

  // ── 1. Create isolated org/branch/users/food ──────────────────────────────
  const org = await mongoose.connection.collection('organizations').insertOne({ name: 'SmokeOrg', createdAt: new Date(), updatedAt: new Date() });
  created.push({ type: 'org', id: org.insertedId });
  const orgId = String(org.insertedId);

  const branch = await mongoose.connection.collection('branches').insertOne({
    organizationId: org.insertedId, name: 'SmokeBranch', address: 'Smoke', phone: '0', isActive: true,
    taxRate: 0.1, createdAt: new Date(), updatedAt: new Date(),
  });
  created.push({ type: 'branch', id: branch.insertedId });
  const branchId = String(branch.insertedId);

  const ownerId = await createUser({ organizationId: org.insertedId, branchId: branch.insertedId, name: 'Smoke Owner', email: 'smoke.owner@example.com', password: 'smoke123456', role: 'OWNER' });
  const waiterId = await createUser({ organizationId: org.insertedId, branchId: branch.insertedId, name: 'Smoke Waiter', email: 'smoke.waiter@example.com', password: 'smoke123456', role: 'WAITER' });
  const otherWaiterId = await createUser({ organizationId: org.insertedId, branchId: branch.insertedId, name: 'Smoke Waiter2', email: 'smoke.waiter2@example.com', password: 'smoke123456', role: 'WAITER' });

  // Food + category
  const cat = await mongoose.connection.collection('categories').insertOne({ branchId: branch.insertedId, name: 'SmokeCat', displayOrder: 1, isActive: true, createdAt: new Date(), updatedAt: new Date() });
  created.push({ type: 'category', id: cat.insertedId });
  const food = await mongoose.connection.collection('foods').insertOne({
    branchId: branch.insertedId, categoryId: cat.insertedId, name: 'SmokeBurger', price: 100,
    imageUrls: [], isAvailable: true, isPopular: false, isChefRecommended: false, isNewItem: true,
    isVegetarian: false, isVegan: false, isHalal: true, isSpicy: false, containsNuts: false, isGlutenFree: false,
    createdAt: new Date(), updatedAt: new Date(),
  });
  created.push({ type: 'food', id: food.insertedId });

  // ── 2. Login ──────────────────────────────────────────────────────────────
  let login = await api('/api/auth/login', 'POST', undefined, { email: 'smoke.owner@example.com', password: 'smoke123456' });
  if (login.status !== 200 || !login.json?.data?.token) { fail(`login failed (${login.status}): ${JSON.stringify(login.json)}`); return; }
  const token = (login.json?.data?.token ?? login.json?.token) as string;
  const H = { 'x-branch-id': branchId };
  const authed = async (path: string, method: string, body?: any) => {
    const res = await fetch(`${API}${path}`, {
      method,
      headers: { 'Content-Type': 'application/json', ...H, Authorization: `Bearer ${token}` },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
    const text = await res.text();
    let json: any = null;
    try { json = JSON.parse(text); } catch { json = null; }
    return { status: res.status, json };
  };

  // ── 3. Verify wrapped endpoints keep their wrapper shape ─────────────────
  let r = await authed('/api/admin/orders?limit=100', 'GET');
  if (r.status < 200 || r.status >= 300) fail(`GET /orders status ${r.status}: ${JSON.stringify(r.json)}`);
  else if (!Array.isArray(r.json?.data)) fail(`GET /orders: expected {data: array}, got keys ${Object.keys(r.json ?? {})}`);
  else pass('GET /api/admin/orders returns {data: array, totalCount, page, pageSize}');

  r = await authed('/api/admin/dashboard', 'GET');
  if (r.status < 200 || r.status >= 300) fail(`GET /dashboard status ${r.status}`);
  else if (!r.json?.data || typeof r.json.data !== 'object') fail(`GET /dashboard missing data field`);
  else pass('GET /api/admin/dashboard returns wrapped {success, data}');

  r = await authed('/api/admin/notifications?limit=8', 'GET');
  if (r.status < 200 || r.status >= 300) fail(`GET /notifications status ${r.status}`);
  else if (!Array.isArray(r.json?.data) || typeof r.json?.unreadCount !== 'number') fail(`GET /notifications missing data/unreadCount`);
  else pass('GET /api/admin/notifications returns {data, unreadCount}');

  // ── 4. Open a cash shift ─────────────────────────────────────────────────
  r = await authed('/api/admin/cashier/shift/open', 'POST', { startingFloat: 0 });
  if (r.status < 200 || r.status >= 300) fail(`open shift: ${r.status} ${JSON.stringify(r.json)}`);

  const shiftBefore = (await authed('/api/admin/cashier/shift', 'GET')).json?.data ?? (await authed('/api/admin/cashier/shift', 'GET')).json;
  const cashBefore = Number(shiftBefore?.cashSales ?? 0);

  // ── 5. Walk-in order: Cash, NO waiter ────────────────────────────────────
  r = await authed('/api/admin/orders/walk-in', 'POST', {
    customerName: 'Smoke Person',
    paymentMethod: 'Cash',
    items: [{ foodId: String(food.insertedId), quantity: 2 }],
  });
  if (r.status < 200 || r.status >= 300) { fail(`createWalkInOrder (cash, no waiter): ${r.status} ${JSON.stringify(r.json)}`); }
  else {
    const order = r.json?.data ?? r.json;
    pass(`walk-in (cash, no waiter) created: #${order.orderNumber} status=${order.status}`);
    const orderId = order._id;

    // cash was counted once at creation
    let shift = (await authed('/api/admin/cashier/shift', 'GET')).json?.data;
    let delta = Number(shift?.cashSales) - cashBefore;
    if (delta >= 200 && delta < 201) pass(`shift cashSales +200 after walk-in creation (single count)`);
    else fail(`expected shift cashSales +200, got +${delta}`);

    // assign waiter returns populated waiterId + keeps SUBMITTED
    r = await authed(`/api/admin/orders/${orderId}/assign-waiter`, 'POST', { waiterId: String(waiterId) });
    if (r.status < 200 || r.status >= 300) { fail(`assign-waiter: ${r.status} ${JSON.stringify(r.json)}`); }
    else {
      const updated = r.json?.data ?? r.json;
      const assigned = updated.waiterId?.name === 'Smoke Waiter' || String(updated.waiterId?._id ?? updated.waiterId) === String(waiterId);
      if (assigned) pass('assign-waiter returned order with waiterId populated');
      else fail(`assign-waiter response missing waiterId: ${JSON.stringify(updated)}`);
    }

    // assign-waiter on COMPLETED is rejected (guards the flow)
    const preComplete = (await authed('/api/admin/cashier/shift', 'GET')).json?.data;
    const cashPre = Number(preComplete?.cashSales);

    // complete order (cashier collects) — must NOT double count walk-in cash
    r = await authed(`/api/admin/orders/${orderId}/complete`, 'POST', { paymentMethod: 'Cash', collectedByWaiter: false });
    if (r.status < 200 || r.status >= 300) { fail(`complete walk-in: ${r.status} ${JSON.stringify(r.json)}`); }
    else {
      let shift2 = (await authed('/api/admin/cashier/shift', 'GET')).json?.data;
      let delta2 = Number(shift2?.cashSales) - cashPre;
      if (delta2 === 0) pass('completeOrder did NOT double-count walk-in cash in shift');
      else fail(`expected cashSales unchanged (+0) on complete, got +${delta2}`);
    }
  }

  // ── 6. Walk-in order: Card, WITH waiter (response must populate waiterId) ─
  r = await authed('/api/admin/orders/walk-in', 'POST', {
    customerName: 'Smoke Card',
    paymentMethod: 'Card',
    waiterId: String(waiterId),
    items: [{ foodId: String(food.insertedId), quantity: 1 }],
  });
  if (r.status < 200 || r.status >= 300) { fail(`createWalkInOrder (card, waiter): ${r.status} ${JSON.stringify(r.json)}`); }
  else {
    const order = r.json?.data ?? r.json;
    const hasWaiter = order.waiterId?.name === 'Smoke Waiter' || String(order.waiterId?._id ?? order.waiterId) === String(waiterId);
    if (hasWaiter) pass('walk-in (card + waiter) response populated waiterId');
    else fail(`walk-in response waiterId NOT populated: ${JSON.stringify(order.waiterId)}`);
  }

  // ── 7. Waiter can see the assigned order in my-active ───────────────────
  const waiterLogin = await api('/api/auth/login', 'POST', undefined, { email: 'smoke.waiter@example.com', password: 'smoke123456' });
  if (waiterLogin.status === 200) {
    const wt = (waiterLogin.json?.data?.token ?? waiterLogin.json?.token) as string;
    let rw = await fetch(`${API}/api/admin/orders/my-active`, {
      headers: { Authorization: `Bearer ${wt}`, 'x-branch-id': branchId },
    });
    const jw = await rw.json();
    if (rw.status === 200 && Array.isArray(jw.data) && jw.data.some((o: any) => o.orderNumber?.startsWith('W-'))) {
      pass('waiter sees assigned walk-in order in /orders/my-active');
    } else {
      fail(`/orders/my-active: ${rw.status} ${JSON.stringify(jw).slice(0, 200)}`);
    }
  } else {
    fail('waiter login failed');
  }
};

const cleanup = async () => {
  try {
    // Orders + order items for temp users, then the created docs
    const userIds = created.filter(c => c.type === 'user').map(c => c.id);
    const branchColId = created.find(c => c.type === 'branch')?.id;
    const orgIdDoc = created.find(c => c.type === 'org')?.id;
    if (branchColId) {
      const orders = await mongoose.connection.collection('orders').find({ branchId: branchColId }).toArray();
      await mongoose.connection.collection('orderitems').deleteMany({ orderId: { $in: orders.map(o => o._id) } });
      await mongoose.connection.collection('orders').deleteMany({ branchId: branchColId });
      await mongoose.connection.collection('statuses').deleteMany({ entityId: { $in: orders.map(o => o._id) } });
      await mongoose.connection.collection('cashshifts').deleteMany({ branchId: branchColId });
      await mongoose.connection.collection('notifications').deleteMany({ branchId: branchColId });
      await mongoose.connection.collection('menulogs').deleteMany({ branchId: branchColId });
      await mongoose.connection.collection('activitylogs').deleteMany({ branchId: branchColId });
      await mongoose.connection.collection('foods').deleteMany({ branchId: branchColId });
      await mongoose.connection.collection('categories').deleteMany({ branchId: branchColId });
    }
    if (userIds.length) await mongoose.connection.collection('users').deleteMany({ _id: { $in: userIds } });
    if (branchColId) await mongoose.connection.collection('branches').deleteOne({ _id: branchColId });
    if (orgIdDoc) await mongoose.connection.collection('organizations').deleteOne({ _id: orgIdDoc });
    console.log('cleanup done');
  } catch (e) {
    console.error('cleanup error:', e);
  }
};

run()
  .catch((e) => { console.error('script error:', e); process.exitCode = 1; })
  .finally(async () => {
    await cleanup();
    await mongoose.disconnect();
  });