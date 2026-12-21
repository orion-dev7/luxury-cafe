import mongoose from 'mongoose';
import dotenv from 'dotenv';
import path from 'path';

dotenv.config({ path: path.join(__dirname, '../.env') });

const connectDB = async () => {
  await mongoose.connect(process.env.MONGO_URI || '');
};

const run = async () => {
  await connectDB();
  const Order = mongoose.model('Order');
  const Table = mongoose.model('Table');
  
  const tables = await Table.find();
  const table5 = tables.find((t: any) => t.tableNumber === '5');
  console.log("Table 5 ID:", table5?._id);

  const orders = await Order.find({ tableId: table5?._id });
  console.log("Orders for Table 5:", orders.map((o: any) => ({
    id: o._id,
    status: o.status,
    tableId: o.tableId,
    createdAt: o.createdAt
  })));

  process.exit(0);
};
run();
