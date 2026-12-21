# 🎨 Digital Menu System - Frontend Playbook

Welcome to the **Digital Menu System**! You've been brought on to build the user interface for this application. The good news? The backend is **100% complete, fully tested, and ready to go**. 

This playbook is your definitive guide to understanding the architecture, the APIs, and how you should structure the frontend to seamlessly integrate with the backend.

---

## 🏗️ 1. High-Level Architecture

This project is **not a multi-tenant SaaS**. It is a reusable codebase designed to be deployed *independently* for each restaurant. 
- **What this means for you:** You do **NOT** need to worry about `restaurantId` or tenant switching. When your frontend talks to the API, the backend already knows exactly which restaurant it is serving based on its dedicated database.
- **The Core Goal:** The product is a **digital menu display**. Customers do NOT place orders, make payments, or create accounts. It is strictly for viewing the menu and for restaurant staff to manage the menu.

### Two Distinct Experiences
You will be building two separate interfaces (these can be in the same app using different routes, e.g., Next.js `app/(public)` and `app/(admin)`):
1. **The Customer View (Public):** The mobile-first, beautiful menu the customer sees when they scan a QR code.
2. **The Admin Dashboard (Private):** The secure desktop/tablet-friendly panel where staff manage categories, foods, and promotions.

---

## 🔌 2. API & Integration Setup

### Base Configuration
- **Base URL:** The backend runs locally on `http://localhost:5000`. All API routes are prefixed with `/api`.
- **CORS:** CORS is already configured and enabled on the backend. You won't face any cross-origin issues during local development.

### Authentication (Admin Only)
- The public menu requires **no authentication**.
- The admin dashboard requires a JWT token.
- **Login Flow:** 
  1. Submit credentials to `POST /api/auth/login`.
  2. The response includes a `token`. 
  3. Store this token (localStorage or cookies) and send it as a Bearer token in the `Authorization` header for all requests to `/api/admin/*`.



## 📱 3. The Customer View (Public API)

Your goal here is speed, mobile responsiveness, and a beautiful UI. 

### The "God Endpoint"
To make the initial load blazing fast, you only need to call ONE endpoint when the user scans the QR code:

**`GET /api/menu`**
This returns the complete menu tree in a single highly-optimized response. It includes:
- `restaurant`: Name, logo, primary/secondary colors, opening hours, and social links. *(Use the colors to dynamically theme the UI!)*
- `categories`: An array of all active categories, sorted by their `displayOrder`.
- `foods`: Inside each category is an array of its foods, including prices, images, and visual badges (`isPopular`, `isChefRecommended`, `isNew`, `isVegan`, etc.).

### Promotions
To show an alert or banner at the top of the menu with today's special offers:
- **`GET /api/menu/promotions`** (Returns active promotions).

### Analytics Tracking
The restaurant owner wants to know what people are looking at. You must silently fire these endpoints in the background:
- **`POST /api/analytics/event`** with `{ "eventType": "QR_SCAN" }`: Fire this once when the app first loads.
- **`POST /api/analytics/event`** with `{ "eventType": "FOOD_VIEW", "foodId": 123 }`: Fire this when a user clicks on a specific food item to view its details/image.

---

## 🔐 4. The Admin Dashboard (Protected API)

This is a standard CRUD dashboard. You will need to build tables, forms, and drag-and-drop interfaces.

### Core Entities you will manage:
1. **Settings (`/api/admin/settings`)**: Update restaurant info, operating hours, social links, and theme colors. Includes a specific endpoint (`/api/admin/settings/logo`) for uploading the image via `multipart/form-data`.
2. **Categories (`/api/admin/categories`)**: Create, update, and delete. You also need to implement a drag-and-drop reordering UI that calls `PATCH /api/admin/categories/reorder` with the new array order.
3. **Foods (`/api/admin/foods`)**: 
   - Standard CRUD.
   - **Important:** Includes an `isAvailable` toggle. When a food is sold out for the day, staff will toggle this to `false`. On the public menu, you should render it with a "Sold Out Today" overlay rather than hiding it.
   - Image uploads go to `/api/admin/foods/:id/image`.
4. **Promotions (`/api/admin/promotions`)**: Create time-bound discounts (e.g., Happy Hour). 
5. **QR Code (`/api/admin/qr`)**: Generate and display the restaurant's QR code so the owner can print it.


---

## 🚀 5. How to Run the Backend Locally

Since you are building the frontend, you will need to run this backend on your machine so your frontend can communicate with it.

Follow these exact steps to start the backend:

### Step 1: Install Dependencies
Open your terminal, navigate into the `backend` folder, and install the necessary packages:
```bash
cd backend
npm install
```

### Step 2: Set up Environment Variables
The backend needs to connect to the database and cloud services. We do NOT commit secrets to GitHub.
1. Inside the `backend` folder, duplicate the `.env.example` file and rename the copy to `.env`.
2. Open the new `.env` file.
3. **Important:** Ask the backend developer (the owner of the project) to securely send you the actual values for:
   - `MONGODB_URI` (The connection string to the MongoDB Atlas cluster)
   - `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` (For image uploads)
   - `JWT_SECRET` (You can just use a random string like `supersecretkey123` for local testing)

### Step 3: Start the Server
Once your `.env` file is saved with the correct credentials, run the development server:
```bash
npm run dev
```

You should see two messages in your terminal indicating success:
> `MongoDB Connected: ...`
> `Server is running on port 5000`

That's it! The backend is now alive on `http://localhost:5000` and ready to receive requests from your frontend.

---

## 💡 6. Recommended Tech Stack & Tips

While you are free to choose the frontend stack, here is the highly recommended path for this project:

- **Framework:** Next.js (App Router) or Vite + React.
- **Styling:** TailwindCSS is heavily recommended.
- **State/Fetching:** React Query (TanStack Query) is perfect for caching the menu and invalidating data when the admin updates something.

### Pro-Tips:
1. **Dynamic Theming:** The `GET /api/menu` endpoint returns `primaryColor` and `secondaryColor`. Inject these into your DOM as CSS variables (e.g., `--color-primary`) on the root element so the app instantly matches the restaurant's brand.
2. **Image Uploads:** All image uploads (Food images, Logos) require a `multipart/form-data` request with an `image` or `logo` file field.
3. **Read the Docs:** For exact request payloads and response shapes, strictly follow the `docs/api.md` file!

Good luck, and let's build something beautiful! 🍔✨
