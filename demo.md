cd backend
npm run dev

cd frontend
NEXT_PUBLIC_API_URL=http://localhost:5000 npm run dev -- -p 4001

//demo
cd backend
npm run dev:demo

cd frontend
NEXT_PUBLIC_API_URL=http://localhost:5001 npm run dev
