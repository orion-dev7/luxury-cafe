import mongoose from 'mongoose';
import dotenv from 'dotenv';

dotenv.config();

// Start DB before tests
export const connect = async () => {
  // Use a dedicated test database to avoid wiping real data
  let uri = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/digital_menu_test';

  // Ensure we connect to a test database, not the main one
  if (uri.includes('?')) {
    uri = uri.replace(/\/?\?/, '/digital_menu_test?');
  } else if (!uri.endsWith('/digital_menu_test')) {
    uri = uri.endsWith('/') ? uri + 'digital_menu_test' : uri + '/digital_menu_test';
  }

  await mongoose.connect(uri);
  // Start from a clean slate every run — hard-killed runs (CI timeout, Ctrl-C)
  // never reached afterAll's dropDatabase, so wipe the remnants explicitly.
  // Safe: tests fully reseed their own data; production data is never touched
  // because all suites bind to the dedicated `digital_menu_test` database.
  await mongoose.connection.dropDatabase();
};

// Stop DB after tests
export const closeDatabase = async () => {
  await mongoose.connection.dropDatabase(); // Clean up test DB
  await mongoose.connection.close();
};

// Clear DB between tests
export const clearDatabase = async () => {
  const collections = mongoose.connection.collections;
  for (const key in collections) {
    const collection = collections[key];
    await collection.deleteMany({});
  }
};

// Mock Cloudinary globally
jest.mock('../utils/cloudinary', () => ({
  __esModule: true,
  default: {
    uploader: {
      upload: jest.fn().mockResolvedValue({ secure_url: 'http://mock-cloudinary.com/image.png' }),
      destroy: jest.fn().mockResolvedValue({ result: 'ok' }),
    },
    config: jest.fn(),
  },
  storage: {},
}));
