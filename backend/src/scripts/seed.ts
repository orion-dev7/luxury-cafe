import connectDB from '../config/db';
import dotenv from 'dotenv';
import Organization from '../models/Organization';
import Branch from '../models/Branch';
import User from '../models/User';
import Table, { TableStatus } from '../models/Table';
import Category from '../models/Category';
import Food from '../models/Food';
import Promotion from '../models/Promotion';

dotenv.config();

const seedData = async () => {
  try {
    await connectDB();
    console.log('Connected to DB');

    // Clear existing
    await Promise.all([
      Organization.deleteMany(),
      Branch.deleteMany(),
      User.deleteMany(),
      Category.deleteMany(),
      Food.deleteMany(),
      Promotion.deleteMany(),
    ]);

    // 1. Create Organization
    const organization = await Organization.create({
      name: "Bella Italia Group",
    } as any);
    console.log('Organization created');

    // 2. Create Branches
    const boleBranch = await Branch.create({
      organizationId: organization._id,
      name: "Bella Italia Bole",
      nameAm: "ቤላ ኢታሊያ ቦሌ",
      description: "Authentic Italian dining in the heart of Bole.",
      address: "Bole Road, Addis Ababa",
      phone: "+251 11 123 4567",
      operatingHours: "Mon-Sun 10:00 AM - 10:00 PM",
      isOpen: true,
      settings: {
        logoUrl: "",
        primaryColor: "#1E3A8A",
        secondaryColor: "#3B82F6",
      },
      openingHours: [
        { dayOfWeek: 1, openTime: "10:00", closeTime: "22:00", isClosed: false },
        { dayOfWeek: 2, openTime: "10:00", closeTime: "22:00", isClosed: false },
        { dayOfWeek: 3, openTime: "10:00", closeTime: "22:00", isClosed: false },
        { dayOfWeek: 4, openTime: "10:00", closeTime: "22:00", isClosed: false },
        { dayOfWeek: 5, openTime: "10:00", closeTime: "22:00", isClosed: false },
        { dayOfWeek: 6, openTime: "10:00", closeTime: "22:00", isClosed: false },
        { dayOfWeek: 0, openTime: "10:00", closeTime: "22:00", isClosed: false },
      ],
      socialLinks: [
        { platform: "facebook", url: "https://facebook.com", isActive: true },
        { platform: "instagram", url: "https://instagram.com", isActive: true },
        { platform: "website", url: "https://example.com", isActive: true }
      ]
    } as any);
    console.log('Branches created');

    // 2.5 Create Tables for Bole Branch (needed by customer + waiter order flows)
    const tablesData = [1, 2, 3, 4, 5, 6, 7, 8].map((tableNumber) => ({
      organizationId: organization._id,
      branchId: boleBranch._id,
      tableNumber,
      capacity: 4,
      status: TableStatus.AVAILABLE,
    }));
    await Table.insertMany(tablesData as any[]);
    console.log('Tables created');

    // 3. Create Users
    await User.create({
      organizationId: organization._id,
      name: "Owner Admin",
      email: "owner@bella.com",
      passwordHash: "password123", // Pre-hash will be handled by User model mongoose hook
      role: "OWNER",
      isActive: true
    } as any);

    await User.create({
      organizationId: organization._id,
      branchId: boleBranch._id,
      name: "Bole Manager",
      email: "manager@bella.com",
      passwordHash: "password123",
      role: "MANAGER",
      isActive: true
    } as any);
    console.log('Users created (owner@bella.com & manager@bella.com, pass: password123)');

    // 4. Categories for Bole Branch
    const categoriesData = [
      { branchId: boleBranch._id, name: "Pizza", nameAm: "ፒዛ", displayOrder: 1, isActive: true },
      { branchId: boleBranch._id, name: "Pasta", nameAm: "ፓስታ", displayOrder: 2, isActive: true },
      { branchId: boleBranch._id, name: "Burgers", nameAm: "በርገር", displayOrder: 3, isActive: true },
      { branchId: boleBranch._id, name: "Drinks", nameAm: "መጠጦች", displayOrder: 4, isActive: true },
    ];
    const createdCategories = await Category.insertMany(categoriesData as any[]);
    console.log('Categories created');

    const getCatId = (name: string) => createdCategories.find(c => c.name === name)?._id;

    // 5. Foods for Bole Branch
    const foodsData = [
      {
        branchId: boleBranch._id,
        categoryId: getCatId("Pizza"),
        name: "Margherita Pizza",
        nameAm: "ማርጋሪታ ፒዛ",
        description: "Classic pizza with tomato sauce, mozzarella, fresh basil and olive oil.",
        descriptionAm: "ክላሲክ ፒዛ ከቲማቲም ሶስ፣ ሞዛሬላ፣ ትኩስ ባሲል እና የወይራ ዘይት ጋር።",
        price: 12.99,
        imageUrls: ["https://images.unsplash.com/photo-1574071318508-1cdbab80d002?w=800"],
        isAvailable: true,
        isVegetarian: true,
        isPopular: true,
      },
      {
        branchId: boleBranch._id,
        categoryId: getCatId("Pizza"),
        name: "Pepperoni Pizza",
        nameAm: "ፔፐሮኒ ፒዛ",
        description: "Crispy pepperoni, mozzarella and rich tomato sauce on a freshly baked crust.",
        descriptionAm: "ክሪስፒ ፔፐሮኒ፣ ሞዛሬላ እና ሪች የቲማቲም ሶስ።",
        price: 14.99,
        imageUrls: ["https://images.unsplash.com/photo-1628840042765-356cda07504e?w=800"],
        isAvailable: true,
        isPopular: true,
      },
      {
        branchId: boleBranch._id,
        categoryId: getCatId("Pizza"),
        name: "Spicy Chicken Pizza",
        nameAm: "ስፓይሲ ቺክን ፒዛ",
        description: "Grilled chicken, spicy peppers, mozzarella and our signature tomato sauce.",
        descriptionAm: "የተጠበሰ ዶሮ፣ ቅመም የበዛባቸው ቃሪያዎች፣ ሞዛሬላ እና የኛ ልዩ የቲማቲም ሶስ።",
        price: 15.99,
        imageUrls: ["https://images.unsplash.com/photo-1565299624946-b28f40a0ae38?w=800"],
        isAvailable: true,
        isSpicy: true,
        isNewItem: true,
      },
      {
        branchId: boleBranch._id,
        categoryId: getCatId("Pasta"),
        name: "Creamy Alfredo Pasta",
        nameAm: "ክሪሚ አልፍሬዶ ፓስታ",
        description: "Fresh pasta tossed in a creamy parmesan and garlic Alfredo sauce.",
        descriptionAm: "ትኩስ ፓስታ በክሬም ፓርሜሳን እና በነጭ ሽንኩርት አልፍሬዶ ሶስ።",
        price: 13.5,
        imageUrls: ["https://images.unsplash.com/photo-1645112411341-6c4fd023714a?w=800"],
        isAvailable: true,
        isVegetarian: true,
        isNewItem: true,
      },
      {
        branchId: boleBranch._id,
        categoryId: getCatId("Burgers"),
        name: "Classic Beef Burger",
        nameAm: "ክላሲክ ቢፍ በርገር",
        description: "Juicy beef patty with cheddar cheese, lettuce, tomato and special sauce.",
        descriptionAm: "የበሬ ሥጋ ከቼዳር አይብ፣ ሰላጣ፣ ቲማቲም እና ልዩ ሶስ ጋር።",
        price: 11.99,
        imageUrls: ["https://images.unsplash.com/photo-1568901346375-23c9450c58cd?w=800"],
        isAvailable: true,
        isPopular: true,
      },
      {
        branchId: boleBranch._id,
        categoryId: getCatId("Drinks"),
        name: "Fresh Lemonade",
        nameAm: "ፍሬሽ ሎሚ ጁስ",
        description: "Freshly squeezed lemons, water and a touch of sweetness.",
        descriptionAm: "ትኩስ የተጨመቀ ሎሚ፣ ውሃ እና ትንሽ ስኳር።",
        price: 4.5,
        imageUrls: ["https://images.unsplash.com/photo-1621263764928-df1444c5e859?w=800"],
        isAvailable: true,
        isVegan: true,
      }
    ];
    await Food.insertMany(foodsData as any[]);
    console.log('Foods created');

    const createdFoods = await Food.find({ branchId: boleBranch._id });
    const getFoodIdByName = (name: string) =>
      createdFoods.find((f) => f.name === name)?._id;

    // 6. Promotions
    const promotionsData = [
      {
        branchId: boleBranch._id,
        foodId: getFoodIdByName("Margherita Pizza"),
        title: "Weekend Special",
        titleAm: "የቅዳሜና እሁድ ልዩ",
        description: "Get 20% off all pizzas this weekend!",
        discountPercentage: 20,
        imageUrl: "https://images.unsplash.com/photo-1579751626657-72bc17010498?w=800",
        isActive: true,
      },
      {
        branchId: boleBranch._id,
        foodId: getFoodIdByName("Creamy Alfredo Pasta"),
        title: "Lunch Deal",
        titleAm: "የምሳ ቅናሽ",
        description: "Pizza + drink for only $15 from 12 PM to 3 PM.",
        discountPercentage: 15,
        isActive: true,
      },
    ];
    await Promotion.insertMany(promotionsData as any[]);
    console.log('Promotions created');

    console.log('Seed completed successfully!');
    process.exit(0);
  } catch (error) {
    console.error('Seeding error:', error);
    process.exit(1);
  }
};

seedData();
