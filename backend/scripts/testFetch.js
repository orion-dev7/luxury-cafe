async function test() {
  const res = await fetch('http://localhost:5001/api/orders/draft', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      tableNumber: '5',
      items: [{ foodId: '60d1b32d1f9c3f4a1c5d9f01', quantity: 1 }] // Fake valid-looking ObjectId
    })
  });
  console.log("Status:", res.status);
  const data = await res.json();
  console.log("Response:", data);
}
test();
