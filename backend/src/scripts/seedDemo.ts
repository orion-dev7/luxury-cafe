import dotenv from 'dotenv';
import connectDB from '../config/db';
import Organization from '../models/Organization';
import Branch from '../models/Branch';
import User from '../models/User';
import StaffBranch from '../models/StaffBranch';
import Table, { TableStatus } from '../models/Table';
import Category from '../models/Category';
import Food from '../models/Food';
import Promotion from '../models/Promotion';
import InventoryItem from '../models/InventoryItem';
import Purchase from '../models/Purchase';
import Recipe from '../models/Recipe';
import Expense from '../models/Expense';
import CashShift, { CashShiftStatus } from '../models/CashShift';
import CashHandover from '../models/CashHandover';
import Order, { OrderStatus } from '../models/Order';
import OrderItem, { OrderItemStatus } from '../models/OrderItem';
import ServiceRequest, { ServiceRequestType, ServiceRequestStatus } from '../models/ServiceRequest';
import Notification, { NotificationType } from '../models/Notification';
import ActivityLog from '../models/ActivityLog';
import AnalyticsEvent from '../models/AnalyticsEvent';
import Feedback from '../models/Feedback';
import QRCode from '../models/QRCode';

dotenv.config();

const DEMO_DB_NAME = process.env.DEMO_DB_NAME || 'digital_menu_demo';
const DEMO_PASSWORD = 'password123';
const TAX_RATE = 15;

function buildDemoUri(uri: string): string {
  if (!uri) return `mongodb://127.0.0.1:27017/${DEMO_DB_NAME}`;
  const override = process.env.DEMO_DB_NAME;
  if (!override) return uri; // seed into the current database the URI already points to
  const [base, qs = ''] = uri.split('?');
  const target = base.replace(/\/[^/]*$/, '/') + override;
  return qs ? `${target}?${qs}` : target;
}

const now = new Date();

function at(daysBack: number, hour = 12, minute = 0, second = 0): Date {
  const d = new Date(now);
  d.setDate(d.getDate() - daysBack);
  d.setHours(hour, minute, second, 0);
  return d;
}

function addMinutes(date: Date, mins: number): Date {
  return new Date(date.getTime() + mins * 60000);
}

function randInt(min: number, max: number): number {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function pick<T>(arr: T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

type DayTotals = { cash: number; card: number; transfer: number; refunds: number };

function tally(totals: DayTotals, method: string, amount: number) {
  if (!amount) return;
  if (method === 'Cash') totals.cash += amount;
  else if (method === 'Card') totals.card += amount;
  else if (method === 'Transfer') totals.transfer += amount;
}

type PayMethod = 'Cash' | 'Card' | 'Transfer';

function buildStatusHistory(status: OrderStatus, startedAt: Date, voidReason?: string) {
  const base: { status: OrderStatus; timestamp: Date; note?: string }[] = [];
  const push = (s: OrderStatus, mins: number, note?: string) =>
    base.push({ status: s, timestamp: addMinutes(startedAt, mins), note });
  if (status === OrderStatus.DRAFT) {
    push(OrderStatus.DRAFT, 0, 'Order created by customer');
    return base;
  }
  push(OrderStatus.OPEN, 0, 'Order opened');
  if ([OrderStatus.SUBMITTED, OrderStatus.IN_PROGRESS, OrderStatus.SERVED, OrderStatus.COMPLETED, OrderStatus.CANCELLED].includes(status)) {
    push(OrderStatus.SUBMITTED, 3, 'Submitted by waiter');
  }
  if ([OrderStatus.IN_PROGRESS, OrderStatus.SERVED, OrderStatus.COMPLETED].includes(status)) {
    push(OrderStatus.IN_PROGRESS, 9, 'Kitchen started preparing');
  }
  if ([OrderStatus.SERVED, OrderStatus.COMPLETED].includes(status)) {
    push(OrderStatus.SERVED, 17, 'Food delivered to table / handed to customer');
  }
  if (status === OrderStatus.COMPLETED) {
    push(OrderStatus.COMPLETED, 24, 'Payment completed');
  }
  if (status === OrderStatus.CANCELLED) {
    push(OrderStatus.CANCELLED, 14, voidReason || 'Cancelled by staff');
  }
  return base;
}

interface OrderInput {
  tableId?: any;
  orderType: 'DINE_IN' | 'WALK_IN';
  waiterId?: any;
  customerName?: string;
  customerPhone?: string;
  orderNumber: string;
  trackingCode: string;
  status: OrderStatus;
  assignedByCashier?: boolean;
  paymentMethod?: PayMethod;
  paymentBreakdown?: { method: PayMethod; amount: number }[];
  notes?: string;
  cashRemittanceStatus?: 'NOT_APPLICABLE' | 'PENDING' | 'REMITTED';
  tipAmount?: number;
  guestsCount?: number;
  voidReason?: string;
  billRequested?: boolean;
  discount?: number;
  startedAt: Date;
  items: {
    foodId: any;
    quantity: number;
    unitPrice: number;
    status?: OrderItemStatus;
    notes?: string;
    quickNotes?: string[];
  }[];
}

async function createOrder(
  orgId: any,
  branchId: any,
  input: OrderInput,
): Promise<any> {
  const subtotal = Math.round(input.items.reduce((s, i) => s + i.quantity * i.unitPrice, 0) * 100) / 100;
  const discount = input.discount || 0;
  const tax = Math.round((subtotal - discount) * (TAX_RATE / 100) * 100) / 100;
  const total = Math.round((subtotal - discount + tax) * 100) / 100;
  const statusHistory = buildStatusHistory(input.status, input.startedAt, input.voidReason);

  const order = await Order.create({
    organizationId: orgId,
    branchId,
    tableId: input.tableId,
    orderType: input.orderType,
    waiterId: input.waiterId,
    assignedByCashier: input.assignedByCashier || false,
    customerName: input.customerName,
    customerPhone: input.customerPhone,
    orderNumber: input.orderNumber,
    trackingCode: input.trackingCode,
    status: input.status,
    subtotal,
    discount,
    tax,
    total,
    paymentMethod: input.paymentMethod,
    paymentBreakdown: input.paymentBreakdown,
    notes: input.notes,
    cashRemittanceStatus: input.cashRemittanceStatus || 'NOT_APPLICABLE',
    tipAmount: input.tipAmount || 0,
    guestsCount: input.guestsCount || 1,
    voidReason: input.voidReason,
    billRequested: input.billRequested || false,
    statusHistory,
  } as any);

  await Order.collection.updateOne({ _id: order._id }, { $set: { createdAt: input.startedAt, updatedAt: input.startedAt } });

  await OrderItem.insertMany(
    input.items.map((it) => ({
      orderId: order._id,
      foodId: it.foodId,
      quantity: it.quantity,
      unitPrice: it.unitPrice,
      subtotal: Math.round(it.quantity * it.unitPrice * 100) / 100,
      status: it.status || OrderItemStatus.PENDING,
      notes: it.notes,
      quickNotes: it.quickNotes || [],
    })) as any[],
  );

  return order;
}

function randomItems(foods: any[], count?: number) {
  const n = count || randInt(1, 3);
  const items = [];
  for (let i = 0; i < n; i++) {
    const f = pick(foods);
    const qty = randInt(1, 2);
    items.push({
      foodId: f._id,
      quantity: qty,
      unitPrice: f.price,
      status: OrderItemStatus.SERVED,
    });
  }
  return items;
}

const seed = async () => {
  const targetUri = buildDemoUri(process.env.MONGODB_URI || '');
  process.env.MONGODB_URI = targetUri;

  console.log('========================================================');
  console.log('  DEMO SEED');
  console.log(`  Target database : ${process.env.DEMO_DB_NAME || DEMO_DB_NAME}${process.env.DEMO_DB_NAME ? ' (via DEMO_DB_NAME override)' : ' (no override — seeds into the same DB the app uses)'}`);
  console.log('  Your existing data in other databases is untouched.');
  console.log('========================================================');

  await connectDB();

  const wipe = [
    Organization, Branch, User, StaffBranch, Table, Category, Food, Promotion,
    InventoryItem, Purchase, Recipe, Expense, CashShift, CashHandover, Order,
    OrderItem, ServiceRequest, Notification, ActivityLog, AnalyticsEvent,
    Feedback, QRCode,
  ] as any[];
  await Promise.all(wipe.map((m) => m.deleteMany({})));
  console.log('Demo collections cleared.');

  // ---------------------------------------------------------------
  // ORGANIZATION + OWNER
  // ---------------------------------------------------------------
  const organization = await Organization.create({
    name: 'Selam Kitchen Group',
    email: 'hello@selamkitchen.demo',
    phone: '+251 11 550 1234',
    website: 'https://selamkitchen.demo',
    currency: 'ETB',
    isActive: true,
  } as any);

  const owner = await User.create({
    organizationId: organization._id,
    name: 'Samrawit Tesfaye',
    email: 'owner@demo.com',
    passwordHash: DEMO_PASSWORD,
    role: 'OWNER',
    isActive: true,
  } as any);

  await Organization.updateOne({ _id: organization._id }, { $set: { ownerId: owner._id } });
  console.log('Organization + Owner created (owner@demo.com)');

  // ---------------------------------------------------------------
  // BRANCHES  (Bole = flagship rich data, Piassa = second branch)
  // ---------------------------------------------------------------
  const bole = await Branch.create({
    organizationId: organization._id,
    name: 'Selam Kitchen Bole',
    nameAm: 'ሰላም ኪቸን ቦሌ',
    description: 'Modern Ethiopian-Italian fusion dining in the heart of Bole.',
    address: 'Bole Road, Wollo Sefer, Addis Ababa',
    phone: '+251 11 550 1234',
    email: 'bole@selamkitchen.demo',
    websiteUrl: 'https://selamkitchen.demo',
    taxRate: TAX_RATE,
    operatingHours: 'Mon-Sun 8:00 AM - 11:00 PM',
    isOpen: true,
    settings: {
      logoUrl: '',
      primaryColor: '#B91C1C',
      secondaryColor: '#F59E0B',
      bannerUrl: '',
      printProfile: {
        paperWidth: 80,
        headerText: 'Selam Kitchen Bole',
        footerText: 'Thank you for visiting!',
        showLogo: true,
        itemNameLanguage: 'en',
        kitchenCopies: 1,
        autoPrintKitchen: true,
      },
    },
    openingHours: [
      { dayOfWeek: 1, openTime: '08:00', closeTime: '23:00', isClosed: false },
      { dayOfWeek: 2, openTime: '08:00', closeTime: '23:00', isClosed: false },
      { dayOfWeek: 3, openTime: '08:00', closeTime: '23:00', isClosed: false },
      { dayOfWeek: 4, openTime: '08:00', closeTime: '23:00', isClosed: false },
      { dayOfWeek: 5, openTime: '08:00', closeTime: '23:00', isClosed: false },
      { dayOfWeek: 6, openTime: '09:00', closeTime: '23:30', isClosed: false },
      { dayOfWeek: 0, openTime: '09:00', closeTime: '23:30', isClosed: false },
    ],
    socialLinks: [
      { platform: 'facebook', url: 'https://facebook.com/selamkitchen', isActive: true },
      { platform: 'instagram', url: 'https://instagram.com/selamkitchen', isActive: true },
      { platform: 'website', url: 'https://selamkitchen.demo', isActive: true },
    ],
    isActive: true,
  } as any);

  const piassa = await Branch.create({
    organizationId: organization._id,
    name: 'Selam Kitchen Piassa',
    nameAm: 'ሰላም ኪቸን ፒያሳ',
    description: 'Cozy neighborhood branch near Piassa square.',
    address: 'Piassa, Churchill Avenue, Addis Ababa',
    phone: '+251 11 111 9090',
    email: 'piassa@selamkitchen.demo',
    taxRate: TAX_RATE,
    operatingHours: 'Mon-Sun 7:00 AM - 10:00 PM',
    isOpen: true,
    settings: { primaryColor: '#1E3A8A', secondaryColor: '#3B82F6' },
    openingHours: [
      { dayOfWeek: 1, openTime: '07:00', closeTime: '22:00', isClosed: false },
      { dayOfWeek: 2, openTime: '07:00', closeTime: '22:00', isClosed: false },
      { dayOfWeek: 3, openTime: '07:00', closeTime: '22:00', isClosed: false },
      { dayOfWeek: 4, openTime: '07:00', closeTime: '22:00', isClosed: false },
      { dayOfWeek: 5, openTime: '07:00', closeTime: '22:00', isClosed: false },
      { dayOfWeek: 6, openTime: '07:00', closeTime: '22:00', isClosed: false },
      { dayOfWeek: 0, openTime: '07:00', closeTime: '22:00', isClosed: false },
    ],
    isActive: true,
  } as any);
  console.log('Branches created (Bole + Piassa)');

  await StaffBranch.create({ userId: owner._id, branchId: bole._id, organizationId: organization._id } as any);
  await StaffBranch.create({ userId: owner._id, branchId: piassa._id, organizationId: organization._id } as any);

  // ---------------------------------------------------------------
  // USERS + STAFF BRANCH ASSIGNMENTS
  // ---------------------------------------------------------------
  const manager = await User.create({
    organizationId: organization._id,
    branchId: bole._id,
    name: 'Yohannes Abebe',
    email: 'manager@demo.com',
    passwordHash: DEMO_PASSWORD,
    role: 'MANAGER',
    isActive: true,
  } as any);
  await StaffBranch.create({ userId: manager._id, branchId: bole._id, organizationId: organization._id } as any);

  const liya = await User.create({
    organizationId: organization._id,
    branchId: piassa._id,
    name: 'Liya Girma',
    email: 'liya@demo.com',
    passwordHash: DEMO_PASSWORD,
    role: 'MANAGER',
    isActive: true,
  } as any);
  await StaffBranch.create({ userId: liya._id, branchId: piassa._id, organizationId: organization._id } as any);

  const cashier = await User.create({
    organizationId: organization._id,
    branchId: bole._id,
    name: 'Fatuma Ahmed',
    email: 'cashier@demo.com',
    passwordHash: DEMO_PASSWORD,
    role: 'CASHIER',
    isActive: true,
  } as any);
  await StaffBranch.create({ userId: cashier._id, branchId: bole._id, organizationId: organization._id } as any);

  const waiter1 = await User.create({
    organizationId: organization._id,
    branchId: bole._id,
    name: 'Dawit Bekele',
    email: 'waiter@demo.com',
    passwordHash: DEMO_PASSWORD,
    role: 'WAITER',
    isActive: true,
  } as any);
  await StaffBranch.create({ userId: waiter1._id, branchId: bole._id, organizationId: organization._id } as any);

  const waiter2 = await User.create({
    organizationId: organization._id,
    branchId: bole._id,
    name: 'Meron Haile',
    email: 'meron@demo.com',
    passwordHash: DEMO_PASSWORD,
    role: 'WAITER',
    isActive: true,
  } as any);
  await StaffBranch.create({ userId: waiter2._id, branchId: bole._id, organizationId: organization._id } as any);
  console.log('Users created (owner / manager / cashier / waiter / meron / liya)');

  // ---------------------------------------------------------------
  // TABLES (Bole = 10, mixed statuses)
  // ---------------------------------------------------------------
  const boleTables: any[] = [];
  for (let i = 1; i <= 10; i++) {
    const status =
      i === 2 || i === 3 || i === 4 || i === 9 ? TableStatus.OCCUPIED :
      i === 5 ? TableStatus.RESERVED :
      i === 7 ? TableStatus.CLEANING :
      TableStatus.AVAILABLE;
    const tableObj: any = await Table.create({
      organizationId: organization._id,
      branchId: bole._id,
      tableNumber: i,
      capacity: i % 3 === 0 ? 6 : 4,
      status,
      assignedWaiterId: i === 2 || i === 3 ? waiter1._id : i === 4 || i === 9 ? waiter2._id : undefined,
      reservedForName: i === 5 ? 'Abel Mekonnen' : undefined,
      reservedAt: i === 5 ? at(0, 18, 30) : undefined,
    });
    boleTables.push(tableObj);
  }
  console.log('Bole tables created (2 occupied, 1 reserved, 1 cleaning)');

  // ---------------------------------------------------------------
  // CATEGORIES + FOODS (Bole)
  // ---------------------------------------------------------------
  const boleCategories = await Category.insertMany([
    { branchId: bole._id, name: 'Pizza', nameAm: 'ፒዛ', displayOrder: 1, isActive: true },
    { branchId: bole._id, name: 'Pasta', nameAm: 'ፓስታ', displayOrder: 2, isActive: true },
    { branchId: bole._id, name: 'Burgers', nameAm: 'በርገር', displayOrder: 3, isActive: true },
    { branchId: bole._id, name: 'Salads', nameAm: 'ሰላጣ', displayOrder: 4, isActive: true },
    { branchId: bole._id, name: 'Breakfast', nameAm: 'ቁርስ', displayOrder: 5, isActive: true },
    { branchId: bole._id, name: 'Desserts', nameAm: 'ጣፋጭ ምግቦች', displayOrder: 6, isActive: true },
    { branchId: bole._id, name: 'Drinks', nameAm: 'መጠጦች', displayOrder: 7, isActive: true },
  ] as any[]);

  const catId = (name: string) => boleCategories.find((c) => c.name === name)!._id;

  const boleFoodSeeds = [
    { categoryId: catId('Pizza'), name: 'Margherita Pizza', nameAm: 'ማርጋሪታ ፒዛ', description: 'Classic pizza with tomato sauce, mozzarella, fresh basil and olive oil.', descriptionAm: 'ክላሲክ ፒዛ ከቲማቲም ሶስ፣ ሞዛሬላ፣ ትኩስ ባሲል እና የወይራ ዘይት ጋር።', price: 12.99, isVegetarian: true, isPopular: true },
    { categoryId: catId('Pizza'), name: 'Pepperoni Pizza', nameAm: 'ፔፐሮኒ ፒዛ', description: 'Crispy pepperoni, mozzarella and rich tomato sauce on a fresh crust.', descriptionAm: 'ክሪስፒ ፔፐሮኒ፣ ሞዛሬላ እና ሪች የቲማቲም ሶስ።', price: 14.99, isPopular: true },
    { categoryId: catId('Pizza'), name: 'BBQ Chicken Pizza', nameAm: 'ቢቢኪዩ ዶሮ ፒዛ', description: 'Smoky BBQ sauce, grilled chicken, red onion and mozzarella.', descriptionAm: 'የተጠበሰ ዶሮ፣ የባርቤኪዩ ሶስ እና ሞዛሬላ።', price: 15.99, isChefRecommended: true },
    { categoryId: catId('Pizza'), name: 'Veggie Supreme Pizza', nameAm: 'ቪጂ ሱፕሪም ፒዛ', description: 'Bell peppers, mushrooms, olives, onions and mozzarella.', descriptionAm: 'በርበሬ፣ እንጉዳይ፣ ወይራ እና ሞዛሬላ።', price: 13.99, isVegetarian: true, isNewItem: true },
    { categoryId: catId('Pasta'), name: 'Creamy Alfredo Pasta', nameAm: 'ክሪሚ አልፍሬዶ ፓስታ', description: 'Fresh pasta tossed in a creamy parmesan and garlic Alfredo sauce.', descriptionAm: 'ትኩስ ፓስታ በክሬም ፓርሜሳን እና በነጭ ሽንኩርት አልፍሬዶ ሶስ።', price: 13.5, isVegetarian: true, isNewItem: true },
    { categoryId: catId('Pasta'), name: 'Spaghetti Bolognese', nameAm: 'ስፓጌቲ ቦሎኛዝ', description: 'Slow-cooked beef ragù over classic spaghetti.', descriptionAm: 'የዘገየ የበሬ ሥጋ ሶስ ከስፓጌቲ ጋር።', price: 12.99, isPopular: true },
    { categoryId: catId('Pasta'), name: 'Pesto Chicken Penne', nameAm: 'ፔስቶ ዶሮ ፔኔ', description: 'Grilled chicken and penne in basil pesto with parmesan.', descriptionAm: 'የተጠበሰ ዶሮ እና ፔኔ በባሲል ፔስቶ።', price: 14.5, isChefRecommended: true },
    { categoryId: catId('Burgers'), name: 'Classic Beef Burger', nameAm: 'ክላሲክ ቢፍ በርገር', description: 'Juicy beef patty with cheddar, lettuce, tomato and special sauce.', descriptionAm: 'የበሬ ሥጋ ከቼዳር አይብ፣ ሰላጣ፣ ቲማቲም እና ልዩ ሶስ ጋር።', price: 11.99, isPopular: true },
    { categoryId: catId('Burgers'), name: 'Crispy Chicken Burger', nameAm: 'ክሪስፒ ዶሮ በርገር', description: 'Crispy fried chicken fillet, coleslaw and pickles.', descriptionAm: 'ክሪስፒ ዶሮ ከኮልስሎ እና ከቃጫ አትክልት ጋር።', price: 10.99, isNewItem: true },
    { categoryId: catId('Burgers'), name: 'Double Smash Burger', nameAm: 'ድብል ስማሽ በርገር', description: 'Two smashed patties, double cheese and smoky mayo.', descriptionAm: 'ሁለት ሥጋ፣ ድብል አይብ እና ስሞኪ ማዮ።', price: 13.99, isSpicy: true },
    { categoryId: catId('Salads'), name: 'Caesar Salad', nameAm: 'ሲዛር ሰላጣ', description: 'Romaine, parmesan, croutons and Caesar dressing.', descriptionAm: 'ሰላጣ፣ ፓርሜሳን እና ክራውተን።', price: 9.5, isVegetarian: true },
    { categoryId: catId('Salads'), name: 'Greek Salad', nameAm: 'ግሪክ ሰላጣ', description: 'Cucumber, tomato, olives, feta and olive oil.', descriptionAm: 'ኪያር፣ ቲማቲም፣ ወይራ እና ፌታ አይብ።', price: 10.5, isVegetarian: true, isVegan: true },
    { categoryId: catId('Breakfast'), name: 'Full English Breakfast', nameAm: 'ኢንግሊሽ ቁርስ', description: 'Eggs, sausage, beans, toast and grilled tomato.', descriptionAm: 'እንቁላል፣ ሶሴጅ፣ ባቄላ እና ቶስት።', price: 11.5, isPopular: true },
    { categoryId: catId('Breakfast'), name: 'Pancakes with Honey', nameAm: 'ፓንኬክ ከማር ጋር', description: 'Fluffy pancakes served with local honey and butter.', descriptionAm: 'ፓንኬክ ከማር እና ከቅቤ ጋር።', price: 8.99, isVegetarian: true, isPopular: true },
    { categoryId: catId('Breakfast'), name: 'Avocado Toast', nameAm: 'አቮካዶ ቶስት', description: 'Sourdough toast with smashed avocado and chili flakes.', descriptionAm: 'ቶስት ከአቮካዶ ጋር።', price: 9.99, isVegetarian: true, isVegan: true },
    { categoryId: catId('Desserts'), name: 'Tiramisu', nameAm: 'ቲራሚሱ', description: 'Espresso-soaked ladyfingers, mascarpone and cocoa.', descriptionAm: 'ትራሚሱ ከቡና ጋር።', price: 7.5, isChefRecommended: true },
    { categoryId: catId('Desserts'), name: 'Chocolate Lava Cake', nameAm: 'ቸኮሌት ላቫ ኬክ', description: 'Warm chocolate cake with a molten center, vanilla ice cream.', descriptionAm: 'ሞቅ ያለ ቸኮሌት ኬክ።', price: 8.5, isPopular: true, isHalal: true },
    { categoryId: catId('Drinks'), name: 'Fresh Lemonade', nameAm: 'ትኩስ ሎሚ ጁስ', description: 'Freshly squeezed lemons, water and a touch of sweetness.', descriptionAm: 'ትኩስ የተጨመቀ ሎሚ ጁስ።', price: 4.5, isVegetarian: true, isVegan: true },
    { categoryId: catId('Drinks'), name: 'Mango Smoothie', nameAm: 'ማንጎ ስሙዝ', description: 'Ripe mango blended with milk and honey.', descriptionAm: 'ማንጎ ከወተት ጋር።', price: 6.5, isVegetarian: true, isVegan: true, isPopular: true },
    { categoryId: catId('Drinks'), name: 'Ethiopia Coffee', nameAm: 'የኢትዮጵያ ቡና', description: 'Freshly brewed single-origin Yirgacheffe coffee.', descriptionAm: 'ትኩስ የይርጋቸፍ ቡና።', price: 3.5, isVegetarian: true, isVegan: true, isChefRecommended: true },
    { categoryId: catId('Drinks'), name: 'Avocado Smoothie', nameAm: 'አቮካዶ ስሙዝ', description: 'Creamy avocado blended with milk.', descriptionAm: 'አቮካዶ ከወተት ጋር።', price: 6.99, isVegetarian: true, isVegan: true },
  ];
  await Food.insertMany(boleFoodSeeds.map((f) => ({ branchId: bole._id, isAvailable: true, imageUrls: [], ...f })) as any[]);

  const boleFoods: any[] = await Food.find({ branchId: bole._id });
  const foodByName = (name: string) => boleFoods.find((f) => f.name === name)!;
  console.log(`Bole menu created (${boleFoods.length} items across ${boleCategories.length} categories)`);

  // ---------------------------------------------------------------
  // PROMOTIONS (Bole) — uses discountType / discountValue
  // ---------------------------------------------------------------
  await Promotion.insertMany([
    { branchId: bole._id, foodId: foodByName('Margherita Pizza')._id, title: 'Weekend Pizza Special', titleAm: 'የቅዳሜና እሁድ ልዩ', description: '20% off Margherita and Pepperoni pizzas this weekend!', discountType: 'percentage', discountValue: 20, startDate: at(0, 0, 0), endDate: at(-1, 23, 59), isActive: true },
    { branchId: bole._id, title: 'Happy Hour Drinks', titleAm: 'የሃፒ አወር ቅናሽ', description: '25% off all drinks every day from 4 PM to 6 PM.', discountType: 'percentage', discountValue: 25, startDate: at(7, 0, 0), endDate: at(-14, 0, 0), isActive: true },
    { branchId: bole._id, foodId: foodByName('Pesto Chicken Penne')._id, title: 'Lunch Combo Deal', titleAm: 'የምሳ ቅናሽ', description: 'Penne + drink for only 200 ETB from 12 PM to 3 PM.', discountType: 'fixed', discountValue: 5, startDate: at(0, 0, 0), endDate: at(-21, 0, 0), isActive: true },
  ] as any[]);
  console.log('Promotions created');

  // ---------------------------------------------------------------
  // INVENTORY (Bole) — a few items are LOW STOCK on purpose
  // ---------------------------------------------------------------
  const boleInventorySeeds = [
    { name: 'Pizza Dough', currentQuantity: 12, minQuantity: 8, unit: 'kg' },
    { name: 'Mozzarella Cheese', currentQuantity: 5, minQuantity: 10, unit: 'kg' },
    { name: 'Tomato Sauce', currentQuantity: 9, minQuantity: 5, unit: 'liters' },
    { name: 'Pepperoni', currentQuantity: 3, minQuantity: 2, unit: 'kg' },
    { name: 'Chicken Breast', currentQuantity: 4, minQuantity: 6, unit: 'kg' },
    { name: 'Beef Patty', currentQuantity: 7, minQuantity: 5, unit: 'kg' },
    { name: 'Penne Pasta', currentQuantity: 6, minQuantity: 4, unit: 'kg' },
    { name: 'Spaghetti', currentQuantity: 8, minQuantity: 5, unit: 'kg' },
    { name: 'Pesto Sauce', currentQuantity: 2, minQuantity: 3, unit: 'liters' },
    { name: 'Fresh Tomatoes', currentQuantity: 4, minQuantity: 3, unit: 'kg' },
    { name: 'Lettuce', currentQuantity: 2, minQuantity: 4, unit: 'kg' },
    { name: 'Avocado', currentQuantity: 5, minQuantity: 3, unit: 'kg' },
    { name: 'Lemons', currentQuantity: 6, minQuantity: 5, unit: 'kg' },
    { name: 'Coffee Beans', currentQuantity: 4, minQuantity: 3, unit: 'kg' },
    { name: 'Mango', currentQuantity: 3, minQuantity: 2, unit: 'kg' },
    { name: 'Flour', currentQuantity: 20, minQuantity: 10, unit: 'kg' },
    { name: 'Sugar', currentQuantity: 15, minQuantity: 8, unit: 'kg' },
    { name: 'Eggs', currentQuantity: 10, minQuantity: 6, unit: 'dozens' },
  ];
  const boleInventory = await InventoryItem.insertMany(
    boleInventorySeeds.map((s) => ({ organizationId: organization._id, branchId: bole._id, isActive: true, ...s })),
  ) as any[];
  console.log(`Inventory created (${boleInventory.length} items, 4 low stock)`);

  // ---------------------------------------------------------------
  // PURCHASES (Bole)
  // ---------------------------------------------------------------
  const invByName = (name: string) => boleInventory.find((i) => i.name === name)!;
  const purchases = [
    { inv: 'Mozzarella Cheese', qty: 12, cost: 102, supplier: 'Dairy Plus Suppliers', days: 2 },
    { inv: 'Chicken Breast', qty: 10, cost: 62, supplier: 'Addis Fresh Poultry', days: 1 },
    { inv: 'Pizza Dough', qty: 25, cost: 30, supplier: 'Bole Bakery Co', days: 3 },
    { inv: 'Tomato Sauce', qty: 12, cost: 45, supplier: 'Bella Foods', days: 4 },
    { inv: 'Pepperoni', qty: 5, cost: 42, supplier: 'Bella Foods', days: 5 },
    { inv: 'Beef Patty', qty: 10, cost: 85, supplier: 'Butcher House', days: 2 },
    { inv: 'Penne Pasta', qty: 8, cost: 24, supplier: 'Bella Foods', days: 6 },
    { inv: 'Spaghetti', qty: 12, cost: 30, supplier: 'Bella Foods', days: 6 },
    { inv: 'Pesto Sauce', qty: 4, cost: 28, supplier: 'Bella Foods', days: 7 },
    { inv: 'Fresh Tomatoes', qty: 8, cost: 16, supplier: 'Market Fresh', days: 1 },
    { inv: 'Lettuce', qty: 6, cost: 12, supplier: 'Market Fresh', days: 2 },
    { inv: 'Avocado', qty: 8, cost: 16, supplier: 'Market Fresh', days: 3 },
    { inv: 'Lemons', qty: 10, cost: 20, supplier: 'Market Fresh', days: 4 },
    { inv: 'Coffee Beans', qty: 6, cost: 54, supplier: 'Yirgacheffe Coop', days: 5 },
    { inv: 'Mango', qty: 6, cost: 15, supplier: 'Market Fresh', days: 3 },
    { inv: 'Flour', qty: 25, cost: 35, supplier: 'Bole Bakery Co', days: 7 },
    { inv: 'Sugar', qty: 20, cost: 28, supplier: 'Bole Bakery Co', days: 7 },
    { inv: 'Eggs', qty: 15, cost: 45, supplier: 'Addis Fresh Poultry', days: 2 },
  ];
  for (const p of purchases) {
    const created = await Purchase.create({
      organizationId: organization._id,
      branchId: bole._id,
      inventoryItemId: invByName(p.inv)._id,
      quantity: p.qty,
      cost: p.cost,
      supplier: p.supplier,
      date: at(p.days, randInt(8, 10)),
    } as any);
    await Purchase.collection.updateOne({ _id: created._id }, { $set: { createdAt: created.date } });
  }
  console.log('Purchases created');

  // ---------------------------------------------------------------
  // RECIPES (Bole) — food ↔ ingredient linkage
  // ---------------------------------------------------------------
  const recipes = [
    { food: 'Margherita Pizza', ings: [['Pizza Dough', 0.2], ['Mozzarella Cheese', 0.15], ['Tomato Sauce', 0.1]] },
    { food: 'Pepperoni Pizza', ings: [['Pizza Dough', 0.2], ['Mozzarella Cheese', 0.15], ['Pepperoni', 0.1], ['Tomato Sauce', 0.1]] },
    { food: 'BBQ Chicken Pizza', ings: [['Pizza Dough', 0.2], ['Mozzarella Cheese', 0.12], ['Chicken Breast', 0.12]] },
    { food: 'Veggie Supreme Pizza', ings: [['Pizza Dough', 0.2], ['Mozzarella Cheese', 0.15], ['Fresh Tomatoes', 0.1], ['Lettuce', 0.05]] },
    { food: 'Creamy Alfredo Pasta', ings: [['Penne Pasta', 0.15], ['Mozzarella Cheese', 0.05]] },
    { food: 'Spaghetti Bolognese', ings: [['Spaghetti', 0.15], ['Beef Patty', 0.1], ['Fresh Tomatoes', 0.1]] },
    { food: 'Pesto Chicken Penne', ings: [['Penne Pasta', 0.15], ['Chicken Breast', 0.1], ['Pesto Sauce', 0.05]] },
    { food: 'Classic Beef Burger', ings: [['Beef Patty', 0.15], ['Lettuce', 0.05], ['Fresh Tomatoes', 0.05]] },
    { food: 'Crispy Chicken Burger', ings: [['Chicken Breast', 0.12], ['Lettuce', 0.05]] },
    { food: 'Double Smash Burger', ings: [['Beef Patty', 0.25], ['Mozzarella Cheese', 0.08]] },
    { food: 'Caesar Salad', ings: [['Lettuce', 0.2], ['Fresh Tomatoes', 0.05]] },
    { food: 'Greek Salad', ings: [['Lettuce', 0.2], ['Fresh Tomatoes', 0.1]] },
    { food: 'Full English Breakfast', ings: [['Eggs', 2], ['Fresh Tomatoes', 0.1]] },
    { food: 'Pancakes with Honey', ings: [['Flour', 0.15], ['Eggs', 1], ['Sugar', 0.05]] },
    { food: 'Avocado Toast', ings: [['Avocado', 0.1], ['Flour', 0.05]] },
    { food: 'Tiramisu', ings: [['Mozzarella Cheese', 0.1], ['Coffee Beans', 0.02], ['Sugar', 0.05], ['Eggs', 1]] },
    { food: 'Chocolate Lava Cake', ings: [['Flour', 0.1], ['Sugar', 0.1], ['Eggs', 1]] },
    { food: 'Fresh Lemonade', ings: [['Lemons', 0.2], ['Sugar', 0.05]] },
    { food: 'Mango Smoothie', ings: [['Mango', 0.3], ['Sugar', 0.02]] },
    { food: 'Ethiopia Coffee', ings: [['Coffee Beans', 0.05], ['Sugar', 0.02]] },
    { food: 'Avocado Smoothie', ings: [['Avocado', 0.2], ['Sugar', 0.02]] },
  ];
  await Recipe.insertMany(
    recipes.map((r) => ({
      foodId: foodByName(r.food)._id,
      ingredients: r.ings.map(([name, qty]) => ({ inventoryItemId: invByName(name as string)._id, quantity: qty as number })),
    })),
  );
  console.log('Recipes created');

  // ---------------------------------------------------------------
  // EXPENSES (Bole)
  // ---------------------------------------------------------------
  const expenses = [
    { category: 'Rent', amount: 45000, description: 'Monthly rent - Bole outlet', days: 3, hour: 9 },
    { category: 'Utilities', amount: 8500, description: 'Electricity bill', days: 5, hour: 10 },
    { category: 'Utilities', amount: 3200, description: 'Water bill', days: 6, hour: 10 },
    { category: 'Staff Salaries', amount: 28000, description: 'Kitchen staff salaries', days: 8, hour: 11 },
    { category: 'Staff Salaries', amount: 24000, description: 'Wait staff salaries', days: 8, hour: 11 },
    { category: 'Ingredients', amount: 15600, description: 'Fresh produce weekly delivery', days: 11, hour: 9 },
    { category: 'Marketing', amount: 5000, description: 'Social media ads', days: 12, hour: 14 },
    { category: 'Transport', amount: 4300, description: 'Delivery van fuel', days: 13, hour: 8 },
    { category: 'Utilities', amount: 2500, description: 'Internet + phone', days: 14, hour: 12 },
    { category: 'Supplies', amount: 1800, description: 'Cleaning supplies', days: 15, hour: 10 },
    { category: 'Maintenance', amount: 3600, description: 'Kitchen equipment repair', days: 16, hour: 15 },
    { category: 'Supplies', amount: 1200, description: 'Utensils and cutlery', days: 17, hour: 12 },
  ];
  for (const e of expenses) {
    const created = await Expense.create({
      organizationId: organization._id,
      branchId: bole._id,
      category: e.category,
      amount: e.amount,
      description: e.description,
      date: at(e.days, e.hour),
      recordedBy: manager._id,
    } as any);
    await Expense.collection.updateOne({ _id: created._id }, { $set: { createdAt: created.date } });
  }
  console.log(`Expenses created (${expenses.length})`);

  // ---------------------------------------------------------------
  // ORDERS (Bole) — past 6 days + live today
  // ---------------------------------------------------------------
  const liveTotals: DayTotals = { cash: 0, card: 0, transfer: 0, refunds: 0 };

  let orderCounter = 1000;
  const mkNumber = () => `ORD-${orderCounter++}`;
  const mkTracking = () => String(randInt(1000, 9999));

  const foodOf = (name: string) => ({ foodId: foodByName(name)._id, unitPrice: foodByName(name).price });

  const completedOrders: any[] = [];

  const pastDayTotals: { day: Date; totals: DayTotals }[] = [];

  for (let d = 1; d <= 6; d++) {
    const totals: DayTotals = { cash: 0, card: 0, transfer: 0, refunds: 0 };
    const slots = [ [9, 15], [12, 30], [18, 10], [20, 5] ];
    for (const [hh, mm] of slots) {
      const originated = at(d, hh, mm);
      const isDineIn = Math.random() > 0.35;
      const items = randomItems(boleFoods);
      const method = pick(['Cash', 'Card', 'Transfer'] as PayMethod[]);
      const amount = items.reduce((s, i) => s + i.quantity * i.unitPrice, 0);
      const breakdown = [{ method, amount: Math.round(amount * 100) / 100 }];
      tally(totals, method, amount);
      const waiter = Math.random() > 0.5 ? waiter1 : waiter2;
      const table = isDineIn ? pick(boleTables.filter((t) => !t._forceFree)) : undefined;
      const crm = method === 'Cash' && isDineIn && waiter ? 'REMITTED' : 'NOT_APPLICABLE';
      const order = await createOrder(organization._id, bole._id, {
        orderType: isDineIn ? 'DINE_IN' : 'WALK_IN',
        tableId: table?._id,
        waiterId: waiter._id,
        customerName: isDineIn ? pick(['Abel', 'Sara', 'Daniel', 'Hanna', 'Michael', 'Ruth', 'Yonas', 'Bethel', 'Kalkidan', 'Henok']) : undefined,
        customerPhone: isDineIn ? undefined : `+251 9${randInt(10, 99)} ${randInt(100, 999)} ${randInt(1000, 9999)}`,
        orderNumber: isDineIn ? mkNumber() : `W-${randInt(1001, 9999)}`,
        trackingCode: mkTracking(),
        status: OrderStatus.COMPLETED,
        paymentMethod: method,
        paymentBreakdown: breakdown,
        cashRemittanceStatus: crm as any,
        tipAmount: Math.random() > 0.6 ? randInt(1, 3) : 0,
        guestsCount: randInt(1, 4),
        startedAt: originated,
        items,
      });
      completedOrders.push(order);
    }
    pastDayTotals.push({ day: at(d, 8, 0), totals });
  }
  console.log('Past 6 days orders created (24 completed)');

  // today's live orders -------------------------------------------------
  const t2 = boleTables[1];
  const t3 = boleTables[2];
  const t4 = boleTables[3];
  const t9 = boleTables[8];

  // 1) live OPEN order on table 2
  const openOrderItems = [
    { ...{ foodId: foodByName('Pepperoni Pizza')._id, quantity: 2, unitPrice: 14.99 }, ...{ status: OrderItemStatus.PENDING } },
    { ...{ foodId: foodByName('Fresh Lemonade')._id, quantity: 2, unitPrice: 4.5 }, ...{ status: OrderItemStatus.PENDING } },
  ];
  await createOrder(organization._id, bole._id, {
    tableId: t2._id,
    orderType: 'DINE_IN',
    waiterId: waiter1._id,
    orderNumber: mkNumber(),
    trackingCode: mkTracking(),
    status: OrderStatus.OPEN,
    guestsCount: 2,
    startedAt: at(0, 12, 5),
    items: openOrderItems,
  });

  // 2) SUBMITTED order on table 3 (kitchen ticket)
  await createOrder(organization._id, bole._id, {
    tableId: t3._id,
    orderType: 'DINE_IN',
    waiterId: waiter1._id,
    customerName: 'Sara',
    orderNumber: mkNumber(),
    trackingCode: mkTracking(),
    status: OrderStatus.SUBMITTED,
    guestsCount: 3,
    startedAt: at(0, 12, 18),
    items: [
      { foodId: foodByName('Creamy Alfredo Pasta')._id, quantity: 1, unitPrice: 13.5, status: OrderItemStatus.PENDING },
      { foodId: foodByName('Classic Beef Burger')._id, quantity: 2, unitPrice: 11.99, status: OrderItemStatus.PENDING },
    ],
  });

  // 3) IN_PROGRESS on table 4
  await createOrder(organization._id, bole._id, {
    tableId: t4._id,
    orderType: 'DINE_IN',
    waiterId: waiter2._id,
    orderNumber: mkNumber(),
    trackingCode: mkTracking(),
    status: OrderStatus.IN_PROGRESS,
    guestsCount: 2,
    startedAt: at(0, 12, 35),
    items: [
      { foodId: foodByName('BBQ Chicken Pizza')._id, quantity: 1, unitPrice: 15.99, status: OrderItemStatus.PREPARING },
      { foodId: foodByName('Mango Smoothie')._id, quantity: 2, unitPrice: 6.5, status: OrderItemStatus.READY },
    ],
  });

  // 4) SERVED + bill requested on table 9 (cashier sees the bill request)
  await createOrder(organization._id, bole._id, {
    tableId: t9._id,
    orderType: 'DINE_IN',
    waiterId: waiter2._id,
    customerName: 'Kalkidan',
    orderNumber: mkNumber(),
    trackingCode: mkTracking(),
    status: OrderStatus.SERVED,
    billRequested: true,
    guestsCount: 4,
    startedAt: at(0, 12, 50),
    items: [
      { foodId: foodByName('Spaghetti Bolognese')._id, quantity: 2, unitPrice: 12.99, status: OrderItemStatus.SERVED },
      { foodId: foodByName('Greek Salad')._id, quantity: 1, unitPrice: 10.5, status: OrderItemStatus.SERVED },
      { foodId: foodByName('Ethiopia Coffee')._id, quantity: 3, unitPrice: 3.5, status: OrderItemStatus.SERVED },
    ],
  });

  // 5) COMPLETED this morning — walk-in cash
  const w1 = await createOrder(organization._id, bole._id, {
    orderType: 'WALK_IN',
    waiterId: waiter1._id,
    customerName: 'Daniel',
    customerPhone: `+251 91 ${randInt(100, 999)} ${randInt(1000, 9999)}`,
    orderNumber: `W-${randInt(1001, 9999)}`,
    trackingCode: mkTracking(),
    status: OrderStatus.COMPLETED,
    paymentMethod: 'Cash',
    paymentBreakdown: [{ method: 'Cash', amount: 31.98 }],
    cashRemittanceStatus: 'REMITTED',
    tipAmount: 2,
    guestsCount: 1,
    startedAt: at(0, 9, 40),
    items: [
      { foodId: foodByName('Pepperoni Pizza')._id, quantity: 1, unitPrice: 14.99, status: OrderItemStatus.SERVED },
      { foodId: foodByName('Fresh Lemonade')._id, quantity: 1, unitPrice: 4.5, status: OrderItemStatus.SERVED },
    ],
  });
  tally(liveTotals, 'Cash', 31.98);
  completedOrders.push(w1);

  // 6) COMPLETED lunch — dine-in split payment (Cash + Transfer)
  const w2 = await createOrder(organization._id, bole._id, {
    tableId: boleTables[5]._id,
    orderType: 'DINE_IN',
    waiterId: waiter2._id,
    customerName: 'Hanna',
    orderNumber: mkNumber(),
    trackingCode: mkTracking(),
    status: OrderStatus.COMPLETED,
    paymentMethod: 'Transfer',
    paymentBreakdown: [{ method: 'Cash', amount: 40 }, { method: 'Transfer', amount: 11.98 }],
    cashRemittanceStatus: 'NOT_APPLICABLE',
    tipAmount: 3,
    guestsCount: 5,
    startedAt: at(0, 13, 5),
    items: [
      { foodId: foodByName('Veggie Supreme Pizza')._id, quantity: 2, unitPrice: 13.99, status: OrderItemStatus.SERVED },
      { foodId: foodByName('Avocado Smoothie')._id, quantity: 2, unitPrice: 6.99, status: OrderItemStatus.SERVED },
    ],
  });
  tally(liveTotals, 'Cash', 40);
  tally(liveTotals, 'Transfer', 11.98);
  completedOrders.push(w2);

  // 7) COMPLETED by card via cashier POS
  const w3 = await createOrder(organization._id, bole._id, {
    orderType: 'WALK_IN',
    assignedByCashier: true,
    waiterId: cashier._id,
    orderNumber: `W-${randInt(1001, 9999)}`,
    trackingCode: mkTracking(),
    status: OrderStatus.COMPLETED,
    paymentMethod: 'Card',
    paymentBreakdown: [{ method: 'Card', amount: 26.97 }],
    cashRemittanceStatus: 'NOT_APPLICABLE',
    guestsCount: 2,
    startedAt: at(0, 13, 40),
    items: [
      { foodId: foodByName('Classic Beef Burger')._id, quantity: 1, unitPrice: 11.99, status: OrderItemStatus.SERVED },
      { foodId: foodByName('Crispy Chicken Burger')._id, quantity: 1, unitPrice: 10.99, status: OrderItemStatus.SERVED },
      { foodId: foodByName('Fresh Lemonade')._id, quantity: 1, unitPrice: 4.5, status: OrderItemStatus.SERVED },
    ],
  });
  tally(liveTotals, 'Card', 26.97);
  completedOrders.push(w3);

  // 8) CANCELLED / voided order today
  const voidOrder = await createOrder(organization._id, bole._id, {
    orderType: 'DINE_IN',
    waiterId: waiter1._id,
    orderNumber: mkNumber(),
    trackingCode: mkTracking(),
    status: OrderStatus.CANCELLED,
    voidReason: 'Customer changed their mind after ordering',
    guestsCount: 1,
    startedAt: at(0, 11, 20),
    items: [
      { foodId: foodByName('Chocolate Lava Cake')._id, quantity: 1, unitPrice: 8.5, status: OrderItemStatus.VOIDED },
    ],
  });

  // 9) DRAFT — customer currently building a cart on the public menu
  await createOrder(organization._id, bole._id, {
    tableId: boleTables[9]._id,
    orderType: 'DINE_IN',
    orderNumber: mkNumber(),
    trackingCode: mkTracking(),
    status: OrderStatus.DRAFT,
    guestsCount: 2,
    startedAt: at(0, 14, 2),
    items: [
      { foodId: foodByName('BBQ Chicken Pizza')._id, quantity: 1, unitPrice: 15.99, status: OrderItemStatus.PENDING },
      { foodId: foodByName('Mango Smoothie')._id, quantity: 1, unitPrice: 6.5, status: OrderItemStatus.PENDING },
    ],
  });

  console.log('Today orders created (open, submitted, in-progress, served+bill, 3 completed, voided, draft)');

  // ---------------------------------------------------------------
  // CASH SHIFTS (Bole)
  // ---------------------------------------------------------------
  for (const day of pastDayTotals) {
    const startFloat = 5000;
    const expected = startFloat + day.totals.cash - day.totals.refunds;
    const actual = expected + pick([0, 0, 10, -5, 20]);
    const shift = await CashShift.create({
      organizationId: organization._id,
      branchId: bole._id,
      openedBy: cashier._id,
      closedBy: cashier._id,
      startingFloat: startFloat,
      cashSales: day.totals.cash,
      cardSales: day.totals.card,
      transferSales: day.totals.transfer,
      cashRefunds: day.totals.refunds,
      expectedCash: expected,
      actualCash: actual,
      overageShortage: actual - expected,
      status: CashShiftStatus.CLOSED,
      openedAt: at(0, 0, 0), // patched below
      closedAt: at(0, 0, 0),
    } as any);
    const opened = day.day;
    opened.setHours(8, 0, 0, 0);
    const closed = new Date(opened);
    closed.setHours(22, 30, 0, 0);
    await CashShift.collection.updateOne({ _id: shift._id }, { $set: { openedAt: opened, closedAt: closed, createdAt: opened, updatedAt: closed } });
    if (day.totals.cash > 0 && waiter1) {
      await CashHandover.create({
        organizationId: organization._id,
        branchId: bole._id,
        shiftId: shift._id,
        waiterId: waiter1._id,
        cashierId: cashier._id,
        amount: day.totals.cash,
        createdAt: closed,
      } as any);
    }
  }

  const openShift = await CashShift.create({
    organizationId: organization._id,
    branchId: bole._id,
    openedBy: cashier._id,
    startingFloat: 5000,
    cashSales: liveTotals.cash,
    cardSales: liveTotals.card,
    transferSales: liveTotals.transfer,
    cashRefunds: liveTotals.refunds,
    expectedCash: 5000 + liveTotals.cash - liveTotals.refunds,
    status: CashShiftStatus.OPEN,
    openedAt: at(0, 8, 0),
  } as any);
  console.log('Cash shifts created (5 closed + 1 open today)');

  // ---------------------------------------------------------------
  // SERVICE REQUESTS (Bole)
  // ---------------------------------------------------------------
  await ServiceRequest.create({
    organizationId: organization._id,
    branchId: bole._id,
    tableId: t4._id,
    type: ServiceRequestType.CALL_WAITER,
    status: ServiceRequestStatus.PENDING,
    createdAt: at(0, 13, 55),
  } as any);
  await ServiceRequest.create({
    organizationId: organization._id,
    branchId: bole._id,
    tableId: t9._id,
    type: ServiceRequestType.REQUEST_BILL,
    status: ServiceRequestStatus.PENDING,
    createdAt: at(0, 13, 48),
  } as any);
  await ServiceRequest.create({
    organizationId: organization._id,
    branchId: bole._id,
    tableId: t2._id,
    type: ServiceRequestType.ASSISTANCE,
    status: ServiceRequestStatus.RESOLVED,
    acceptedAt: at(0, 12, 10),
    acceptedBy: waiter1._id,
    resolvedAt: at(0, 12, 15),
    resolvedBy: waiter1._id,
    createdAt: at(0, 12, 8),
  } as any);
  console.log('Service requests created (2 pending, 1 resolved)');

  // ---------------------------------------------------------------
  // FEEDBACK (Bole)
  // ---------------------------------------------------------------
  const feedbackTargets = completedOrders.filter((o) => o.status === OrderStatus.COMPLETED);
  const fbSeeds = [
    { rating: 5, comment: 'The pepperoni pizza was amazing, will come again!' },
    { rating: 4, comment: 'Great service, food arrived fast.' },
    { rating: 5, comment: 'Best pasta in Addis, highly recommend.' },
    { rating: 4, comment: '' },
    { rating: 5, comment: 'Friendly staff and delicious coffee.' },
    { rating: 3, comment: 'A bit slow at lunch rush but food was tasty.' },
  ];
  const fbUsed = new Set<number>();
  for (const fb of fbSeeds) {
    let idx = randInt(0, feedbackTargets.length - 1);
    while (fbUsed.has(idx)) idx = randInt(0, feedbackTargets.length - 1);
    fbUsed.add(idx);
    const t = feedbackTargets[idx];
    const created = await Feedback.create({ orderId: t._id, rating: fb.rating, comment: fb.comment } as any);
    await Feedback.collection.updateOne({ _id: created._id }, { $set: { createdAt: t.createdAt } });
  }
  console.log('Feedback created');

  // ---------------------------------------------------------------
  // NOTIFICATIONS (Bole)
  // ---------------------------------------------------------------
  await Notification.insertMany([
    { organizationId: organization._id, branchId: bole._id, userId: manager._id, type: NotificationType.LOW_STOCK, title: 'Low stock alert', message: 'Mozzarella Cheese is below minimum stock (5kg left, min 10kg).', data: { inventoryItemId: invByName('Mozzarella Cheese')._id, name: 'Mozzarella Cheese', currentQuantity: 5, minQuantity: 10 }, isRead: false, createdAt: at(0, 8, 5) },
    { organizationId: organization._id, branchId: bole._id, userId: manager._id, type: NotificationType.LOW_STOCK, title: 'Low stock alert', message: 'Chicken Breast is below minimum stock (4kg left, min 6kg).', data: { inventoryItemId: invByName('Chicken Breast')._id, name: 'Chicken Breast', currentQuantity: 4, minQuantity: 6 }, isRead: false, createdAt: at(0, 8, 6) },
    { organizationId: organization._id, branchId: bole._id, userId: manager._id, type: NotificationType.ORDER_NEW, title: 'New order (Table 3)', message: 'Order ORD-1002 submitted for table 3 by Yohannes team.', data: { orderNumber: 'ORD-1002' }, isRead: false, createdAt: at(0, 12, 20) },
    { organizationId: organization._id, branchId: bole._id, userId: cashier._id, type: NotificationType.VOID_REQUESTED, title: 'Void requested', message: 'A waiter requested to void Chocolate Lava Cake (customer changed mind).', data: { orderId: voidOrder._id }, isRead: false, createdAt: at(0, 11, 25) },
    { organizationId: organization._id, branchId: bole._id, userId: cashier._id, type: NotificationType.SHIFT_REMINDER, title: 'Shift reminder', message: 'Your shift is still open. Remember to close it at the end of the day.', isRead: false, createdAt: at(0, 14, 0) },
    { organizationId: organization._id, branchId: bole._id, userId: waiter1._id, type: NotificationType.SERVICE_REQUEST, title: 'Table 4 needs a waiter', message: 'Customer at table 4 pressed the call button.', data: { tableId: t4._id }, isRead: false, createdAt: at(0, 13, 55) },
    { organizationId: organization._id, branchId: bole._id, userId: waiter1._id, type: NotificationType.ORDER_ASSIGNED, title: 'New order assigned', message: 'Order ORD-1001 assigned to you (Table 2).', isRead: true, readAt: at(0, 12, 8), createdAt: at(0, 12, 7) },
    { organizationId: organization._id, branchId: bole._id, role: 'WAITER', type: NotificationType.ORDER_NEW, title: 'Kitchen ticket ready', message: 'Table 3 order is now in the kitchen queue.', isRead: false, createdAt: at(0, 12, 22) },
  ] as any[]);
  console.log('Notifications created');

  // ---------------------------------------------------------------
  // ACTIVITY LOGS (Bole)
  // ---------------------------------------------------------------
  const logs: any[] = [
    { userId: manager._id, action: 'LOGIN', entityType: 'BRANCH', entityId: bole._id, description: 'Manager logged in', organizationId: organization._id, branchId: bole._id, createdAt: at(0, 8, 10) },
    { userId: owner._id, action: 'LOGIN', entityType: 'BRANCH', entityId: bole._id, description: 'Owner logged in', organizationId: organization._id, branchId: bole._id, createdAt: at(0, 9, 2) },
    { userId: cashier._id, action: 'LOGIN', entityType: 'BRANCH', entityId: bole._id, description: 'Cashier logged in', organizationId: organization._id, branchId: bole._id, createdAt: at(0, 7, 50) },
    { userId: waiter1._id, action: 'LOGIN', entityType: 'BRANCH', entityId: bole._id, description: 'Waiter logged in', organizationId: organization._id, branchId: bole._id, createdAt: at(0, 11, 55) },
    { userId: waiter2._id, action: 'LOGIN', entityType: 'BRANCH', entityId: bole._id, description: 'Waiter logged in', organizationId: organization._id, branchId: bole._id, createdAt: at(0, 12, 1) },
    { userId: manager._id, action: 'CREATE', entityType: 'INVENTORY', entityId: invByName('Chicken Breast')._id, description: 'Recorded purchase for Chicken Breast (10kg @ 62)', organizationId: organization._id, branchId: bole._id, createdAt: at(1, 9) },
    { userId: manager._id, action: 'CREATE', entityType: 'EXPENSE', entityId: (await Expense.findOne({ description: 'Monthly rent - Bole outlet' }))!._id, description: 'Recorded rent expense of 45000', organizationId: organization._id, branchId: bole._id, createdAt: at(3, 9) },
    { userId: waiter1._id, action: 'CREATE', entityType: 'ORDER', entityId: completedOrders[0]._id, description: 'Created order for table guest', organizationId: organization._id, branchId: bole._id, createdAt: at(1, 12) },
    { userId: cashier._id, action: 'STATUS_CHANGE', entityType: 'ORDER', entityId: w1._id, description: 'Completed order (cash received)', organizationId: organization._id, branchId: bole._id, createdAt: at(0, 9, 42) },
    { userId: waiter2._id, action: 'UPDATE', entityType: 'TABLE', entityId: t9._id, description: 'Set table 9 as occupied', organizationId: organization._id, branchId: bole._id, createdAt: at(0, 12, 48) },
  ];
  await ActivityLog.insertMany(logs as any[]);
  console.log('Activity logs created');

  // ---------------------------------------------------------------
  // ANALYTICS EVENTS (Bole) — QR scans + food views across 6 days
  // ---------------------------------------------------------------
  const analyticsDocs: any[] = [];
  for (let d = 0; d <= 6; d++) {
    const qrScans = d === 0 ? randInt(6, 10) : randInt(10, 18);
    for (let i = 0; i < qrScans; i++) {
      analyticsDocs.push({
        eventType: 'QR_SCAN',
        branchId: bole._id,
        createdAt: at(d, pick([11, 12, 13, 14, 18, 19, 20, 21]), randInt(0, 59), randInt(0, 59)),
      });
    }
    const foodViews = d === 0 ? randInt(14, 20) : randInt(20, 35);
    for (let i = 0; i < foodViews; i++) {
      analyticsDocs.push({
        eventType: 'FOOD_VIEW',
        branchId: bole._id,
        foodId: pick(boleFoods)._id,
        createdAt: at(d, pick([11, 12, 13, 18, 19, 20]), randInt(0, 59), randInt(0, 59)),
      });
    }
  }
  await AnalyticsEvent.collection.insertMany(analyticsDocs as any[]);
  console.log(`Analytics events created (${analyticsDocs.length})`);

  // ---------------------------------------------------------------
  // QR CODES
  // ---------------------------------------------------------------
  await QRCode.insertMany([
    { branchId: bole._id, menuUrl: `http://localhost:4000/?branchId=${bole._id}`, qrCodeImageUrl: '', isActive: true },
    { branchId: piassa._id, menuUrl: `http://localhost:4000/?branchId=${piassa._id}`, qrCodeImageUrl: '', isActive: true },
  ] as any[]);

  // =================================================================
  // SECOND BRANCH (Piassa) — lighter dataset for OWNER comparisons
  // =================================================================
  const piassaCategories = await Category.insertMany([
    { branchId: piassa._id, name: 'Breakfast', nameAm: 'ቁርስ', displayOrder: 1, isActive: true },
    { branchId: piassa._id, name: 'Drinks', nameAm: 'መጠጦች', displayOrder: 2, isActive: true },
    { branchId: piassa._id, name: 'Traditional', nameAm: 'ባህላዊ ምግብ', displayOrder: 3, isActive: true },
  ] as any[]);
  const pCat = (name: string) => piassaCategories.find((c) => c.name === name)!._id;

  const piassaFoods = await Food.insertMany([
    { branchId: piassa._id, categoryId: pCat('Breakfast'), name: 'Pancakes with Honey', nameAm: 'ፓንኬክ', price: 8.99, isVegetarian: true, isPopular: true, isAvailable: true, imageUrls: [] },
    { branchId: piassa._id, categoryId: pCat('Breakfast'), name: 'Ethiopia Coffee', nameAm: 'ቡና', price: 3.5, isVegetarian: true, isVegan: true, isAvailable: true, imageUrls: [] },
    { branchId: piassa._id, categoryId: pCat('Drinks'), name: 'Fresh Juice', nameAm: 'ትኩስ ጁስ', price: 5.5, isVegetarian: true, isVegan: true, isAvailable: true, imageUrls: [] },
    { branchId: piassa._id, categoryId: pCat('Traditional'), name: 'Shekla Tibs', nameAm: 'ስክላ ጥብስ', description: 'Spicy sautéed beef served in a clay pot.', price: 15.99, isSpicy: true, isPopular: true, isChefRecommended: true, isAvailable: true, imageUrls: [] },
    { branchId: piassa._id, categoryId: pCat('Traditional'), name: 'Veggie Fasting Special', nameAm: 'የጾም ምግብ', description: 'Shiro, gomen and misir wot served with injera.', price: 9.99, isVegetarian: true, isVegan: true, isAvailable: true, imageUrls: [] },
    { branchId: piassa._id, categoryId: pCat('Traditional'), name: 'Kitfo', nameAm: 'ክትፎ', description: 'Freshly minced spiced beef with ayib cheese.', price: 14.5, isAvailable: true, imageUrls: [] },
  ] as any[]);

  const piassaInventory = await InventoryItem.insertMany([
    { organizationId: organization._id, branchId: piassa._id, name: 'Beef', currentQuantity: 6, minQuantity: 4, unit: 'kg', isActive: true },
    { organizationId: organization._id, branchId: piassa._id, name: 'Injera', currentQuantity: 15, minQuantity: 10, unit: 'dozens', isActive: true },
    { organizationId: organization._id, branchId: piassa._id, name: 'Spices', currentQuantity: 3, minQuantity: 2, unit: 'kg', isActive: true },
    { organizationId: organization._id, branchId: piassa._id, name: 'Coffee Beans', currentQuantity: 3, minQuantity: 4, unit: 'kg', isActive: true },
  ] as any[]);

  await Purchase.create({
    organizationId: organization._id,
    branchId: piassa._id,
    inventoryItemId: piassaInventory[1]._id,
    quantity: 20,
    cost: 40,
    supplier: 'Piassa Injera House',
    date: at(1, 9),
  } as any);

  for (const e of [
    { category: 'Rent', amount: 25000, description: 'Monthly rent - Piassa', days: 3, hour: 10 },
    { category: 'Utilities', amount: 4200, description: 'Electricity bill', days: 5, hour: 11 },
  ]) {
    await Expense.create({
      organizationId: organization._id,
      branchId: piassa._id,
      category: e.category,
      amount: e.amount,
      description: e.description,
      date: at(e.days, e.hour),
      recordedBy: liya._id,
    } as any);
  }

  const piassaTables = await Table.insertMany([
    { organizationId: organization._id, branchId: piassa._id, tableNumber: 1, capacity: 4, status: TableStatus.AVAILABLE },
    { organizationId: organization._id, branchId: piassa._id, tableNumber: 2, capacity: 4, status: TableStatus.AVAILABLE },
    { organizationId: organization._id, branchId: piassa._id, tableNumber: 3, capacity: 6, status: TableStatus.OCCUPIED },
    { organizationId: organization._id, branchId: piassa._id, tableNumber: 4, capacity: 4, status: TableStatus.AVAILABLE },
  ] as any[]);

  const piassaFood = (name: string) => piassaFoods.find((f) => f.name === name)!;
  await createOrder(organization._id, piassa._id, {
    tableId: piassaTables[2]._id,
    orderType: 'DINE_IN',
    waiterId: liya._id,
    orderNumber: `ORD-${orderCounter++}`,
    trackingCode: mkTracking(),
    status: OrderStatus.OPEN,
    guestsCount: 2,
    startedAt: at(0, 12, 15),
    items: [
      { foodId: piassaFood('Shekla Tibs')._id, quantity: 1, unitPrice: 15.99, status: OrderItemStatus.PENDING },
      { foodId: piassaFood('Fresh Juice')._id, quantity: 2, unitPrice: 5.5, status: OrderItemStatus.PENDING },
    ],
  });

  await createOrder(organization._id, piassa._id, {
    orderType: 'WALK_IN',
    orderNumber: `W-${randInt(1001, 9999)}`,
    trackingCode: mkTracking(),
    status: OrderStatus.COMPLETED,
    paymentMethod: 'Cash',
    paymentBreakdown: [{ method: 'Cash', amount: 23.49 }],
    assignedByCashier: true,
    guestsCount: 1,
    startedAt: at(0, 9, 30),
    items: [
      { foodId: piassaFood('Pancakes with Honey')._id, quantity: 1, unitPrice: 8.99, status: OrderItemStatus.SERVED },
      { foodId: piassaFood('Ethiopia Coffee')._id, quantity: 2, unitPrice: 3.5, status: OrderItemStatus.SERVED },
      { foodId: piassaFood('Fresh Juice')._id, quantity: 1, unitPrice: 5.5, status: OrderItemStatus.SERVED },
    ],
  });

  const piassaShift = await CashShift.create({
    organizationId: organization._id,
    branchId: piassa._id,
    openedBy: liya._id,
    startingFloat: 3000,
    cashSales: 23.49,
    cardSales: 0,
    transferSales: 0,
    cashRefunds: 0,
    expectedCash: 3023.49,
    status: CashShiftStatus.OPEN,
    openedAt: at(0, 8, 0),
  } as any);

  await Notification.create({
    organizationId: organization._id,
    branchId: piassa._id,
    userId: liya._id,
    type: NotificationType.LOW_STOCK,
    title: 'Low stock alert',
    message: 'Coffee Beans are below minimum stock at Piassa.',
    isRead: false,
    createdAt: at(0, 8, 5),
  } as any);

  const piassaAnalytics: any[] = [];
  for (let i = 0; i < 12; i++) {
    piassaAnalytics.push({ eventType: 'QR_SCAN', branchId: piassa._id, createdAt: at(randInt(0, 3), pick([12, 13, 18]), randInt(0, 59)) });
  }
  await AnalyticsEvent.collection.insertMany(piassaAnalytics as any[]);

  console.log('Piassa branch seeded (second branch for OWNER comparison)');

  // =================================================================
  // DONE — print demo credentials
  // =================================================================
  console.log('');
  console.log('========================================================');
  console.log('  SEED COMPLETE');
  console.log('========================================================');
  console.log('  Demo accounts (password: password123)');
  console.log('    OWNER   -> owner@demo.com    (all branches)');
  console.log('    MANAGER -> manager@demo.com  (Bole branch)');
  console.log('    MANAGER -> liya@demo.com     (Piassa branch)');
  console.log('    CASHIER -> cashier@demo.com  (Bole branch)');
  console.log('    WAITER  -> waiter@demo.com   (Bole branch)');
  console.log('    WAITER  -> meron@demo.com    (Bole branch)');
  console.log('');
  console.log('  To view live:');
  console.log('    1. npm run dev:demo        (backend on the demo DB)');
  console.log('    2. cd ../frontend && npm run dev   (frontend on :4000)');
  console.log('    3. Open http://localhost:4000/admin');
  console.log('');
  console.log('  Your real database was NOT touched.');
  console.log('========================================================');
  process.exit(0);
};

seed().catch((err) => {
  console.error('Demo seed failed:', err);
  process.exit(1);
});