/**
 * Seed the rebuilt Luxury Café skeleton:
 *   - 2 branches (Bole, Kazanchis)
 *   - 1 OWNER + 2 branch ADMINs
 *   - 4 categories + 12 foods per branch
 *   - optional dine-in table numbers on demo orders
 *   - test payment accounts + delivery zones per branch
 *   - a few paid orders + one NEEDS_REVIEW payment to demo the dashboard
 *
 * Usage (from backend/): npm run seed
 */
import mongoose from 'mongoose';
import { env } from '../config/env';
import Branch from '../models/Branch';
import User, { UserRole } from '../models/User';
import Category from '../models/Category';
import Food from '../models/Food';
import Order, { OrderStatus, OrderType, PaymentStatus } from '../models/Order';
import OrderItem from '../models/OrderItem';
import Notification, { NotificationType } from '../models/Notification';
import NotificationEvent from '../models/NotificationEvent';
import PushSubscription from '../models/PushSubscription';
import TelegramPairing from '../models/TelegramPairing';
import PaymentAttempt from '../models/PaymentAttempt';
import WebhookEvent from '../models/WebhookEvent';

const IMG = (id: string) =>
  `https://images.unsplash.com/${id}?auto=format&fit=crop&w=900&q=80`;

interface FoodTemplate {
  name: string;
  nameAm: string;
  nameOm: string;
  price: number;
  description: string;
  descriptionOm: string;
  image: string;
  isPopular?: boolean;
  isChefRecommended?: boolean;
  isVegetarian?: boolean;
  isVegan?: boolean;
  isSpicy?: boolean;
  containsNuts?: boolean;
  isGlutenFree?: boolean;
}

const CATEGORY_TEMPLATES: { name: string; nameAm: string; nameOm: string; foods: FoodTemplate[] }[] = [
  {
    name: 'Breakfast',
    nameAm: 'ቁርስ',
    nameOm: 'Ciree',
    foods: [
      { name: 'Chechebsa', nameAm: 'ጨጨብሳ', nameOm: "Chechebsa", price: 220, description: 'Shredded kita tossed in spiced berbere butter.', descriptionOm: "Kitaa ciccirameetti buddeena qaraa fi berbere itti makame.", image: IMG('photo-1567620905732-2d1ec7ab7445'), isPopular: true, isVegetarian: true },
      { name: 'Firfir', nameAm: 'ፍርፍር', nameOm: "Firfir", price: 200, description: 'Torn injera simmered in berbere sauce.', descriptionOm: "Injera ciccirameeti daadhii berbere keessatti bilcheefame.", image: IMG('photo-1547592180-85f173990554'), isSpicy: true },
      { name: 'Full Ethiopian Breakfast', nameAm: 'ሙሉ ቁርስ', nameOm: "Ciree Itoophiyaa Guutuu", price: 380, description: 'Injera, firfir, egg, honey and spiced tea.', descriptionOm: "Injera, firfir, killee, damma fi shayii qaraa.", image: IMG('photo-1504754524776-8f4f37790ca0'), isChefRecommended: true },
    ],
  },
  {
    name: 'Main Dishes',
    nameAm: 'ዋና ምግቦች',
    nameOm: 'Nyaata Olaanaa',
    foods: [
      { name: 'Doro Wat', nameAm: 'ዶሮ ወጥ', nameOm: "Doro Wot", price: 420, description: 'Slow-cooked chicken stew with berbere and boiled egg.', descriptionOm: "Lukkuu suuta bilcheefame berbere fi killee bu'aadhaan.", image: IMG('photo-1604908176997-125f25cc6f3d'), isPopular: true, isSpicy: true, isChefRecommended: true },
      { name: 'Beef Tibs', nameAm: 'የበሬ ጥብስ', nameOm: "Tibs Sa'aa", price: 460, description: 'Sautéed beef with rosemary, onion and jalapeño.', descriptionOm: "Foon sa'aa rosemary, qullubbii fi jalapeño waliin affeelame.", image: IMG('photo-1544025162-d76694265947'), isPopular: true },
      { name: 'Shiro Wot', nameAm: 'ሽሮ ወጥ', nameOm: "Shiro Wot", price: 180, description: 'Ground chickpea stew with garlic and berbere.', descriptionOm: "Shiro adii qullubbii fi berbere waliin.", image: IMG('photo-1512058564366-18510be2db19'), isVegan: true, isVegetarian: true },
    ],
  },
  {
    name: 'Coffee & Drinks',
    nameAm: 'ቡና እና መጠጦች',
    nameOm: 'Buna fi Dhugaatii',
    foods: [
      { name: 'Ethiopian Coffee', nameAm: 'የኢትዮጵያ ቡና', nameOm: "Buna Itoophiyaa", price: 90, description: 'Yirgacheffe beans roasted and brewed fresh.', descriptionOm: "Buna Yirgacheffe haaraa waaddame.", image: IMG('photo-1509042239860-f550ce710b93'), isPopular: true, isVegan: true },
      { name: 'Macchiato', nameAm: 'ማኪያቶ', nameOm: "Makkiyaatoo", price: 110, description: 'Espresso topped with steamed milk.', descriptionOm: "Espresso aannaniin waliin.", image: IMG('photo-1461023058943-07fcbe16d735'), isVegetarian: true },
      { name: 'Spiced Tea', nameAm: 'ቅመም ሻይ', nameOm: "Shayii Urgooftuu", price: 60, description: 'Black tea with cardamom, cloves and cinnamon.', descriptionOm: "Shayii gurraacha kardamoomii, qarafaa fi sinamoonii waliin.", image: IMG('photo-1544787219-7f47ccb76574'), isVegan: true },
    ],
  },
  {
    name: 'Desserts',
    nameAm: 'ጣፋጭ ምግቦች',
    nameOm: "Nyaata Mi'aawaa",
    foods: [
      { name: 'Honey Cake', nameAm: 'የማር ኬክ', nameOm: "Keekii Dammaa", price: 150, description: 'Layered cake soaked in wildflower honey.', descriptionOm: "Keekii danqaa damma abbaa biraa keessatti cuunfame.", image: IMG('photo-1578985545062-69928b1d9587'), isVegetarian: true, containsNuts: true },
      { name: 'Baklava', nameAm: 'ባክላቫ', nameOm: "Baklava", price: 170, description: 'Crisp filo, pistachio and honey syrup.', descriptionOm: "Filo qallaa, pistachio fi damma waliin.", image: IMG('photo-1519676867240-f03562e64548'), containsNuts: true },
      { name: 'Fruit Platter', nameAm: 'የፍራፍሬ ሳህን', nameOm: "Sahaanii Fuduraa", price: 190, description: 'Seasonal Ethiopian fruit selection.', descriptionOm: "Fuduraalee Itoophiyaa yeroo ammaa.", image: IMG('photo-1490474418585-ba9bad8fd0ea'), isVegan: true, isGlutenFree: true },
    ],
  },
];

const seedHours = (openTime: string, closeTime: string) =>
  Array.from({ length: 7 }, (_, dayOfWeek) => ({
    dayOfWeek,
    openTime,
    closeTime,
    isClosed: false,
  }));

const seedSocialLinks = () => [
  { platform: 'facebook', url: 'https://facebook.com/luxurycafe', isActive: true },
  { platform: 'instagram', url: 'https://instagram.com/luxurycafe', isActive: true },
  { platform: 'youtube', url: 'https://youtube.com/@luxurycafe', isActive: true },
  { platform: 'tiktok', url: 'https://tiktok.com/@luxurycafe', isActive: true },
  { platform: 'x', url: 'https://x.com/luxurycafe', isActive: true },
];

const BRANCH_SEEDS = [
  {
    name: 'Luxury Café — Bole',
    nameAm: 'ሉክሸሪ ካፌ — ቦሌ',
    nameOm: 'Luxury Café — Bole',
    tin: '0001234567',
    settings: { printProfile: { paperWidth: 80, headerText: 'Luxury Café — Bole', footerText: 'Galatoomaa! Thank you!', showLogo: true, itemNameLanguage: 'en' } },
    slug: 'bole',
    address: 'Bole Road, near Getu Commercial Center, Addis Ababa',
    phone: '+251 911 000 101',
    email: 'bole@luxurycafe.et',
    description: 'Flagship branch on Bole Road with garden seating.',
    bannerUrl: IMG('photo-1554118811-1e0d58224f24'),
    openingHours: seedHours('07:00', '23:00'),
    socialLinks: seedSocialLinks(),
    deliveryEnabled: true,
    deliveryHours: '9:00 AM – 9:00 PM',
    paymentAccounts: [
      { provider: 'TELEBIRR' as const, accountName: 'Luxury Café Bole', accountNumber: '0911000101', isDefault: true, instructions: 'Send the exact total to this Telebirr number, then enter the transaction reference.' },
      { provider: 'CBE' as const, accountName: 'Luxury Café PLC', accountNumber: '1000123456789', isDefault: false, instructions: 'Use the order number as the transfer remark.' },
    ],
    deliveryZones: [
      { name: 'Bole (nearby)', fee: 40, minOrder: 150, isActive: true },
      { name: 'Old Airport', fee: 60, minOrder: 250, isActive: true },
    ],
  },
  {
    name: 'Luxury Café — Kazanchis',
    nameAm: 'ሉክሸሪ ካፌ — ካዛንቺስ',
    nameOm: 'Luxury Café — Kazanchis',
    tin: '0007654321',
    settings: { printProfile: { paperWidth: 80, headerText: 'Luxury Café — Kazanchis', footerText: 'Galatoomaa! Thank you!', showLogo: false, itemNameLanguage: 'om' } },
    slug: 'kazanchis',
    address: 'Kazanchis, near Radisson Blu, Addis Ababa',
    phone: '+251 911 000 102',
    email: 'kazanchis@luxurycafe.et',
    description: 'Quiet business-district branch with a coffee bar.',
    bannerUrl: IMG('photo-1559925393-8be0ec4767c8'),
    openingHours: seedHours('08:00', '22:00'),
    socialLinks: seedSocialLinks(),
    deliveryEnabled: true,
    deliveryHours: '8:00 AM – 8:00 PM',
    paymentAccounts: [
      { provider: 'TELEBIRR' as const, accountName: 'Luxury Café Kazanchis', accountNumber: '0911000102', isDefault: true, instructions: 'Send the exact total to this Telebirr number, then enter the transaction reference.' },
      { provider: 'CBE' as const, accountName: 'Luxury Café PLC', accountNumber: '1000123456789', isDefault: false },
    ],
    deliveryZones: [
      { name: 'Kazanchis', fee: 40, minOrder: 150, isActive: true },
      { name: 'Megenagna', fee: 70, minOrder: 300, isActive: true },
    ],
  },
];

const DEFAULT_OWNER_PASSWORD = 'Owner123!';
const DEFAULT_ADMIN_PASSWORD = 'Admin123!';

const seedOwnerPassword =
  process.env.SEED_OWNER_PASSWORD?.trim() || DEFAULT_OWNER_PASSWORD;
const seedBoleAdminPassword =
  process.env.SEED_BOLE_ADMIN_PASSWORD?.trim() || DEFAULT_ADMIN_PASSWORD;
const seedKazanchisAdminPassword =
  process.env.SEED_KAZANCHIS_ADMIN_PASSWORD?.trim() || DEFAULT_ADMIN_PASSWORD;

/**
 * Production seeding must never leave the public demo passwords active.
 * Refuse before touching the database. Set the SEED_*_PASSWORD variables to
 * 12+ character values (or create the real accounts in Admin → Staff instead).
 */
const validateSeedPasswords = () => {
  if (env.NODE_ENV !== 'production') return;
  const entries: [string, string][] = [
    ['SEED_OWNER_PASSWORD', seedOwnerPassword],
    ['SEED_BOLE_ADMIN_PASSWORD', seedBoleAdminPassword],
    ['SEED_KAZANCHIS_ADMIN_PASSWORD', seedKazanchisAdminPassword],
  ];
  const invalid = entries.filter(
    ([, password]) =>
      password.length < 12 ||
      password === DEFAULT_OWNER_PASSWORD ||
      password === DEFAULT_ADMIN_PASSWORD
  );
  if (invalid.length > 0) {
    console.error(
      'Refusing to seed production with default or short demo passwords.'
    );
    for (const [name] of invalid) {
      console.error(`  ${name} must be set to a unique 12+ character password.`);
    }
    console.error(
      'Alternatively create the real accounts in Admin → Staff and do not seed.'
    );
    process.exit(1);
  }
};

const seed = async () => {
  validateSeedPasswords();
  await mongoose.connect(env.MONGODB_URI);
  console.log(`Connected to MongoDB database "${mongoose.connection.name}"`);

  await Promise.all([
    Branch.deleteMany({}),
    User.deleteMany({}),
    Category.deleteMany({}),
    Food.deleteMany({}),
    Order.deleteMany({}),
    OrderItem.deleteMany({}),
    Notification.deleteMany({}),
    NotificationEvent.deleteMany({}),
    PushSubscription.deleteMany({}),
    TelegramPairing.deleteMany({}),
    PaymentAttempt.deleteMany({}),
    WebhookEvent.deleteMany({}),
  ]);

  const branches = await Branch.create(
    BRANCH_SEEDS.map((branch) => ({
      ...branch,
      taxRate: 15,
      isOpen: true,
      isAcceptingOrders: true,
      isActive: true,
    }))
  );

  await User.create({
    name: 'Café Owner',
    email: 'owner@luxurycafe.et',
    passwordHash: seedOwnerPassword,
    role: UserRole.OWNER,
    branchIds: [],
  });

  const admins = await Promise.all(
    branches.map((branch: any, i: number) =>
      User.create({
        name: i === 0 ? 'Bole Admin' : 'Kazanchis Admin',
        email: i === 0 ? 'bole@luxurycafe.et' : 'kazanchis@luxurycafe.et',
        passwordHash:
          i === 0 ? seedBoleAdminPassword : seedKazanchisAdminPassword,
        role: UserRole.ADMIN,
        branchIds: [branch._id],
      })
    )
  );

  let foodCounter = 0;
  for (const branch of branches) {
    for (let c = 0; c < CATEGORY_TEMPLATES.length; c++) {
      const template = CATEGORY_TEMPLATES[c];
      const category = await Category.create({
        branchId: branch._id,
        name: template.name,
        nameAm: template.nameAm,
        nameOm: template.nameOm,
        displayOrder: c,
        isActive: true,
      });

      await Food.insertMany(
        template.foods.map((food, index) => {
          foodCounter += 1;
          return {
            branchId: branch._id,
            categoryId: category._id,
            name: food.name,
            nameAm: food.nameAm,
            nameOm: food.nameOm,
            description: food.description,
            descriptionOm: food.descriptionOm,
            price: food.price,
            imageUrls: [food.image],
            sortOrder: index,
            isAvailable: true,
            isSoldOut: false,
            isPopular: Boolean(food.isPopular),
            isChefRecommended: Boolean(food.isChefRecommended),
            isVegetarian: Boolean(food.isVegetarian),
            isVegan: Boolean(food.isVegan),
            isSpicy: Boolean(food.isSpicy),
            containsNuts: Boolean(food.containsNuts),
            isGlutenFree: Boolean(food.isGlutenFree),
          };
        })
      );
    }

  }

  // Demo orders: one paid + active per branch, and one needing payment review.
  const bole = branches[0];
  const kazanchis = branches[1];
  const boleFoods = await Food.find({ branchId: bole._id }).lean();
  const kazFoods = await Food.find({ branchId: kazanchis._id }).lean();
  const createDemoOrder = async (opts: {
    branch: any;
    tableNumber?: number;
    food: any;
    qty: number;
    status: OrderStatus;
    paymentStatus: PaymentStatus;
    orderType: OrderType;
    customerName: string;
    phone?: string;
    reference?: string;
    paymentMethod?: string;
    reviewNote?: string;
  }) => {
    const subtotal = opts.food.price * opts.qty;
    const vat = Math.round(((subtotal * 15) / 115) * 100) / 100;
    const total = subtotal;
    const now = new Date();
    const order = await Order.create({
      branchId: opts.branch._id,
      orderNumber: `${new Date().toISOString().slice(0, 10).replace(/-/g, '')}-${Math.floor(1000 + Math.random() * 9000)}`,
      publicToken: `demo-${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`,
      orderType: opts.orderType,
      tableNumber: opts.orderType === OrderType.DINE_IN ? opts.tableNumber : undefined,
      customerName: opts.customerName,
      customerPhone: opts.phone,
      status: opts.status,
      paymentStatus: opts.paymentStatus,
      subtotal,
      vat,
      deliveryFee: 0,
      total,
      paymentReference: opts.reference,
      paymentMethod: opts.paymentMethod,
      paidAmount: opts.paymentStatus === PaymentStatus.PAID ? total : undefined,
      reviewNote: opts.reviewNote,
      paidAt: opts.paymentStatus === PaymentStatus.PAID ? now : undefined,
      expiresAt: opts.paymentStatus === PaymentStatus.UNPAID ? new Date(now.getTime() + 30 * 60 * 1000) : undefined,
      statusHistory: [{ status: opts.status, at: now }],
    });

    await OrderItem.create({
      orderId: order._id,
      foodId: opts.food._id,
      name: opts.food.name,
      nameAm: opts.food.nameAm,
      nameOm: opts.food.nameOm,
      unitPrice: opts.food.price,
      quantity: opts.qty,
      subtotal,
    });

    return order;
  };

  const boleFood = boleFoods.find((f) => f.name === 'Doro Wat') || boleFoods[0];
  const kazFood = kazFoods.find((f) => f.name === 'Beef Tibs') || kazFoods[0];

  await createDemoOrder({
    branch: bole,
    tableNumber: 1,
    food: boleFood,
    qty: 2,
    status: OrderStatus.PREPARING,
    paymentStatus: PaymentStatus.PAID,
    orderType: OrderType.DINE_IN,
    customerName: 'Hanna Tesfaye',
    phone: '+251911223344',
    reference: 'TB-DEMO-1001',
    paymentMethod: 'TELEBIRR',
  });

  await createDemoOrder({
    branch: kazanchis,
    food: kazFood,
    qty: 1,
    status: OrderStatus.READY,
    paymentStatus: PaymentStatus.PAID,
    orderType: OrderType.PICKUP,
    customerName: 'Samuel Bekele',
    phone: '+251922334455',
    reference: 'CBE-DEMO-2002',
    paymentMethod: 'CBE',
  });

  await createDemoOrder({
    branch: bole,
    tableNumber: 1,
    food: boleFoods.find((f) => f.name === 'Chechebsa') || boleFoods[1],
    qty: 1,
    status: OrderStatus.AWAITING_PAYMENT,
    paymentStatus: PaymentStatus.NEEDS_REVIEW,
    orderType: OrderType.DINE_IN,
    customerName: 'Meron Alemu',
    phone: '+251933445566',
    reference: 'TB-DEMO-3003',
    paymentMethod: 'TELEBIRR',
    reviewNote: 'Demo: Verify.ET is not configured yet — approve manually.',
  });

  await Notification.create([
    {
      branchId: bole._id,
      type: NotificationType.ORDER_PAID,
      title: 'Order paid',
      message: `Order for Hanna Tesfaye (2× ${boleFood.name}) was paid.`,
      data: {},
    },
    {
      branchId: bole._id,
      type: NotificationType.PAYMENT_NEEDS_REVIEW,
      title: 'Payment needs review',
      message: 'Meron Alemu submitted a reference that needs manual review.',
      data: {},
    },
    {
      branchId: kazanchis._id,
      type: NotificationType.ORDER_READY,
      title: 'Order ready',
      message: `Pickup order for Samuel Bekele is ready.`,
      data: {},
    },
  ]);

  console.log('\nSeed complete:');
  console.log(`  branches: ${branches.length}`);
  console.log(`  users: ${1 + admins.length} (1 owner, ${admins.length} branch admins)`);
  console.log(`  categories: ${CATEGORY_TEMPLATES.length * branches.length}`);
  console.log(`  foods: ${foodCounter}`);
  const publicBase = (env.PUBLIC_BASE_URL || 'http://localhost:4000').replace(/\/+$/, '');
  for (const branch of branches) {
    console.log(`  Branch QR URL (${branch.name}): ${publicBase}/b/${branch.slug}`);
  }
  console.log('\nLogin accounts:');
  console.log('  OWNER    owner@luxurycafe.et');
  console.log('  ADMIN    bole@luxurycafe.et');
  console.log('  ADMIN    kazanchis@luxurycafe.et');
  if (env.NODE_ENV === 'production') {
    console.log('  Passwords were read from SEED_*_PASSWORD environment variables.\n');
  } else {
    console.log(`  Password (OWNER): ${seedOwnerPassword}`);
    console.log(`  Password (Bole): ${seedBoleAdminPassword}`);
    console.log(`  Password (Kazanchis): ${seedKazanchisAdminPassword}\n`);
  }

  await mongoose.disconnect();
};

seed()
  .then(() => process.exit(0))
  .catch((error) => {
    console.error('Seed failed:', error);
    process.exit(1);
  });
