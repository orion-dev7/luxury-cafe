const mongoose = require('mongoose');
const dotenv = require('dotenv');
const path = require('path');
dotenv.config({ path: path.join(__dirname, '../.env') });

async function test() {
  await mongoose.connect(process.env.MONGO_URI);
  const Food = mongoose.model('Food', new mongoose.Schema({}));
  const food = await Food.findOne();
  
  if (!food) {
    console.log("No food found");
    process.exit(1);
  }

  const res = await fetch('http://localhost:5001/api/orders/draft', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      tableNumber: '5',
      items: [{ foodId: food._id.toString(), quantity: 1 }]
    })
  });
  console.log("Status:", res.status);
  const data = await res.json();
  console.log("Response:", data);
  process.exit(0);
}
test();
