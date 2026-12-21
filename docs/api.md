# Digital QR Menu Management System — API Specification (MVP v1)

## 1. API Overview

This document is the technical contract between the frontend and backend developers for the Digital QR Menu Management System.

The system is **not a multi-tenant SaaS platform**. A single reusable codebase is deployed independently for each restaurant, and each deployment has its own frontend, backend, database, admin account, menu data, branding, and QR code. Because every deployment already targets exactly one restaurant's database, **no `restaurantId` (or similar tenant identifier) is required in any request** — the backend always operates against the database belonging to the restaurant it is deployed for.

The API has two audiences:

- **Customer-facing (public) endpoints** — used by diners who scan a QR code and browse the menu in their browser. These endpoints never require authentication.
- **Admin endpoints** — used by the restaurant owner/staff to manage menu content, branding, and settings through an admin panel. These endpoints require authentication.

This document specifies, for every endpoint: the HTTP method, path, authentication requirement, purpose, parameters, request body, success response, and possible errors, so that the frontend developer can build against a fixed contract while the backend developer implements it.

## 2. Base URL

All endpoints are relative to:

```
/api
```

No production domain is defined at this stage — each deployment serves this API from its own backend host.

## 3. Authentication

The system has a single authenticated role: **Admin**. There are no customer accounts in the MVP.

- **Login:** `POST /api/auth/login` exchanges admin credentials for a session/token.
- **Method:** The exact mechanism (signed session cookie vs. bearer token) is an implementation detail left to the backend developer; it is not prescribed here. Whichever is chosen, the frontend only needs to know that after login it holds a credential that must be sent with every subsequent admin request (either automatically, if a cookie, or via an `Authorization` header, if a token).
- **Token/session behavior:** The credential identifies the single admin user for this restaurant deployment. It expires after a period of inactivity or a fixed lifetime (implementation detail); once expired, protected routes respond with `401 Unauthorized` and the frontend must send the admin back to the login screen.
- **Protected routes:** Every endpoint under `/api/admin/*`, plus `/api/auth/logout`, `/api/auth/me`, and `/api/auth/password`, requires a valid admin credential. All other endpoints are public.
- **Unauthorized response:** Any protected route called without a valid credential returns `401 Unauthorized` using the standard error format (see below).

## 4. Standard Response Format

All successful responses share a consistent envelope:

```json
{
  "success": true,
  "data": {}
}
```

`data` holds the endpoint-specific payload — an object, an array, or `null` for endpoints that return no content.

## 5. Standard Error Format

All error responses share a consistent envelope:

```json
{
  "success": false,
  "message": "Resource not found"
}
```

Where useful for form validation, an optional `errors` object may be included with field-level detail:

```json
{
  "success": false,
  "message": "Validation failed",
  "errors": {
    "price": "Price must be a positive number"
  }
}
```

---

## 6. Public Customer Endpoints

These endpoints power the customer-facing menu reached via the QR code. **None of them require authentication.**

### 6.1 Get Restaurant Information

- **Method:** `GET`
- **Path:** `/api/restaurant`
- **Auth:** None
- **Purpose:** Returns the restaurant's public-facing basic information (name, logo, contact details) for display in the menu header/footer.
- **Path parameters:** None
- **Query parameters:** None
- **Request body:** None
- **Success response (200):**
```json
{
  "success": true,
  "data": {
    "id": 1,
    "name": "Blue Moon",
    "logoUrl": "https://.../logo.png",
    "phone": "+251911000000",
    "email": "hello@bluemoon.com",
    "address": "Bole Road, Addis Ababa"
  }
}
```
- **Errors:** `500` server error.

### 6.2 Get Categories

- **Method:** `GET`
- **Path:** `/api/menu/categories`
- **Auth:** None
- **Purpose:** Returns all active menu categories, ordered for display.
- **Query parameters:** None
- **Success response (200):**
```json
{
  "success": true,
  "data": [
    { "id": 1, "name": "Breakfast", "displayOrder": 1 },
    { "id": 2, "name": "Main Course", "displayOrder": 2 }
  ]
}
```
- **Errors:** `500` server error.

### 6.3 Get Food Items

- **Method:** `GET`
- **Path:** `/api/menu/foods`
- **Auth:** None
- **Purpose:** Returns public food items, optionally filtered. Used for category browsing and search.
- **Query parameters:**
  - `categoryId` (integer, optional) — restrict results to one category.
  - `search` (string, optional) — matches against food name/description.
  - `availability` (boolean, optional) — when `true`, returns only currently available items; unavailable items are omitted by default in normal browsing.
- **Success response (200):**
```json
{
  "success": true,
  "data": [
    {
      "id": 15,
      "categoryId": 1,
      "name": "Classic Burger",
      "description": "Beef burger with cheese",
      "price": 250,
      "imageUrl": "https://.../burger.jpg",
      "isAvailable": true,
      "isPopular": true,
      "isChefRecommended": false,
      "isNew": false,
      "isVegetarian": false,
      "isVegan": false,
      "isHalal": true,
      "isSpicy": false,
      "containsNuts": false,
      "isGlutenFree": false
    }
  ]
}
```
- **Errors:** `400` invalid query parameter (e.g. non-numeric `categoryId`); `500` server error.

### 6.4 Get Food Detail

- **Method:** `GET`
- **Path:** `/api/menu/foods/:foodId`
- **Auth:** None
- **Purpose:** Returns full detail for a single public food item, including badges, dietary/allergen labels, and any active promotion.
- **Path parameters:** `foodId` (integer, required)
- **Success response (200):**
```json
{
  "success": true,
  "data": {
    "id": 15,
    "categoryId": 1,
    "name": "Classic Burger",
    "description": "Beef burger with cheese",
    "price": 250,
    "imageUrl": "https://.../burger.jpg",
    "isAvailable": true,
    "isPopular": true,
    "isChefRecommended": false,
    "isNew": false,
    "isVegetarian": false,
    "isVegan": false,
    "isHalal": true,
    "isSpicy": false,
    "containsNuts": false,
    "isGlutenFree": false,
    "activePromotion": {
      "id": 8,
      "title": "Weekend Special",
      "discountType": "PERCENTAGE",
      "discountValue": 20
    }
  }
}
```
- **Errors:** `404` food not found; `500` server error.

### 6.5 Get Complete Public Menu

- **Method:** `GET`
- **Path:** `/api/menu`
- **Auth:** None
- **Purpose:** Convenience endpoint that returns everything needed to render the menu in a single call — restaurant branding, categories, nested food items with availability, badges, dietary labels, and any active promotions. Intended as the primary call made when the QR code is scanned.
- **Success response (200):**
```json
{
  "success": true,
  "data": {
    "restaurant": {
      "name": "Blue Moon",
      "logoUrl": "https://.../logo.png",
      "primaryColor": "#1E3A8A",
      "secondaryColor": "#3B82F6"
    },
    "categories": [
      {
        "id": 1,
        "name": "Breakfast",
        "displayOrder": 1,
        "foods": [
          {
            "id": 15,
            "name": "Classic Burger",
            "price": 250,
            "isAvailable": true,
            "isPopular": true,
            "isNew": false
          }
        ]
      }
    ]
  }
}
```
- **Errors:** `500` server error.

### 6.6 Get Promotions

- **Method:** `GET`
- **Path:** `/api/menu/promotions`
- **Auth:** None
- **Purpose:** Returns currently active promotions (e.g. Today's Special, Happy Hour, Weekend Offer) for display on the customer menu. Only promotions within their active date range and marked active are returned.
- **Success response (200):**
```json
{
  "success": true,
  "data": [
    {
      "id": 8,
      "foodId": 15,
      "title": "Weekend Special",
      "description": "20% off this weekend",
      "discountType": "PERCENTAGE",
      "discountValue": 20,
      "startDate": "2026-08-01T00:00:00Z",
      "endDate": "2026-08-03T23:59:59Z"
    }
  ]
}
```
- **Errors:** `500` server error.

### 6.7 Get Complete Public Menu

(Note: Opening Hours and Social Links are included in the `/api/menu/restaurant` and `/api/menu` endpoints. Dedicated endpoints are not required in this MVP implementation.)

### 6.8 Record Analytics Event

- **Method:** `POST`
- **Path:** `/api/analytics/event`
- **Auth:** None
- **Purpose:** Records an analytics event, such as a customer opening the menu or viewing a specific food item's detail.
- **Request body:**
```json
{ 
  "eventType": "QR_SCAN" 
}
```
*or*
```json
{ 
  "eventType": "FOOD_VIEW",
  "foodId": 25
}
```
- **Success response (201):**
```json
{ "success": true, "data": null }
```
- **Errors:** `400` missing/invalid `eventType` or missing `foodId` when required; `404` food not found; `500` server error.

---

## 7. Admin Endpoints

All endpoints in this section require a valid admin credential (see [Authentication](#3-authentication)). Calling any of them without one returns `401 Unauthorized`.

### 7.1 Authentication

#### Admin Login

- **Method:** `POST`
- **Path:** `/api/auth/login`
- **Auth:** None (this is how a credential is obtained)
- **Purpose:** Authenticates the restaurant's admin and returns a session/token.
- **Request body:**
```json
{
  "email": "admin@restaurant.com",
  "password": "password"
}
```
- **Success response (200):**
```json
{
  "success": true,
  "data": {
    "admin": { "id": 1, "email": "admin@restaurant.com", "name": "Blue Moon Admin" },
    "token": "opaque-or-jwt-token"
  }
}
```
  (If a cookie-based session is used instead of a returned token, `token` is omitted and the session is set via a `Set-Cookie` header.)
- **Errors:** `400` missing email/password; `401` invalid credentials; `500` server error.

#### Admin Logout

- **Method:** `POST`
- **Path:** `/api/auth/logout`
- **Auth:** Required
- **Purpose:** Invalidates the current session/token. Included if the chosen auth strategy supports server-side invalidation; if a stateless token is used instead, this endpoint may simply be a no-op that the frontend calls to discard its local token.
- **Request body:** None
- **Success response (200):**
```json
{ "success": true, "data": null }
```
- **Errors:** `401` not authenticated; `500` server error.

#### Get Current Admin

- **Method:** `GET`
- **Path:** `/api/auth/me`
- **Auth:** Required
- **Purpose:** Returns the currently authenticated admin's profile. Used by the frontend on app load to confirm the session is still valid and to populate the admin UI.
- **Success response (200):**
```json
{
  "success": true,
  "data": { "id": 1, "email": "admin@restaurant.com", "name": "Blue Moon Admin" }
}
```
- **Errors:** `401` not authenticated.

#### Change Password

- **Method:** `PATCH`
- **Path:** `/api/auth/password`
- **Auth:** Required
- **Purpose:** Changes the authenticated admin's password.
- **Request body:**
```json
{
  "currentPassword": "oldpassword",
  "newPassword": "newpassword"
}
```
- **Success response (200):**
```json
{ "success": true, "data": null }
```
- **Errors:** `400` validation error (e.g. weak password); `401` current password incorrect / not authenticated.

### 7.2 Categories

#### Get Categories

- **Method:** `GET`
- **Path:** `/api/admin/categories`
- **Auth:** Required
- **Purpose:** Returns all categories for the admin, including inactive ones, for management in the admin panel.
- **Success response (200):**
```json
{
  "success": true,
  "data": [
    { "id": 1, "name": "Breakfast", "displayOrder": 1, "isActive": true }
  ]
}
```
- **Errors:** `401` not authenticated.

#### Create Category

- **Method:** `POST`
- **Path:** `/api/admin/categories`
- **Auth:** Required
- **Purpose:** Creates a new menu category.
- **Request body:**
```json
{ "name": "Desserts", "displayOrder": 5 }
```
- **Success response (201):**
```json
{
  "success": true,
  "data": { "id": 6, "name": "Desserts", "displayOrder": 5, "isActive": true }
}
```
- **Errors:** `400`/`422` validation error (e.g. missing name); `401` not authenticated.

#### Get Category

- **Method:** `GET`
- **Path:** `/api/admin/categories/:categoryId`
- **Auth:** Required
- **Purpose:** Returns one category by id.
- **Path parameters:** `categoryId` (integer, required)
- **Success response (200):**
```json
{ "success": true, "data": { "id": 1, "name": "Breakfast", "displayOrder": 1, "isActive": true } }
```
- **Errors:** `401` not authenticated; `404` category not found.

#### Update Category

- **Method:** `PATCH`
- **Path:** `/api/admin/categories/:categoryId`
- **Auth:** Required
- **Purpose:** Updates a category's name, display order, or active status.
- **Path parameters:** `categoryId` (integer, required)
- **Request body:**
```json
{ "name": "Breakfast & Brunch" }
```
- **Success response (200):**
```json
{ "success": true, "data": { "id": 1, "name": "Breakfast & Brunch", "displayOrder": 1, "isActive": true } }
```
- **Errors:** `400`/`422` validation error; `401` not authenticated; `404` category not found.

#### Delete Category

- **Method:** `DELETE`
- **Path:** `/api/admin/categories/:categoryId`
- **Auth:** Required
- **Purpose:** Deletes a category.
- **Path parameters:** `categoryId` (integer, required)
- **Success response (204):** No content.
- **Errors:** `401` not authenticated; `404` category not found; `409` category has associated food items and cannot be deleted (if the backend chooses to guard against orphaning foods).

#### Reorder Categories

- **Method:** `PATCH`
- **Path:** `/api/admin/categories/reorder`
- **Auth:** Required
- **Purpose:** Updates the display order of multiple categories in a single call, e.g. after drag-and-drop reordering in the admin UI.
- **Request body:**
```json
{
  "order": [
    { "id": 2, "displayOrder": 1 },
    { "id": 1, "displayOrder": 2 }
  ]
}
```
- **Success response (200):**
```json
{ "success": true, "data": null }
```
- **Errors:** `400`/`422` invalid payload (e.g. unknown category id); `401` not authenticated.

### 7.3 Food

#### Get Foods

- **Method:** `GET`
- **Path:** `/api/admin/foods`
- **Auth:** Required
- **Purpose:** Returns all food items for the admin, including unavailable ones, for management in the admin panel.
- **Query parameters:** `categoryId` (integer, optional) — filter by category.
- **Success response (200):**
```json
{
  "success": true,
  "data": [
    {
      "id": 15,
      "categoryId": 1,
      "name": "Classic Burger",
      "description": "Beef burger with cheese",
      "price": 250,
      "imageUrl": "https://.../burger.jpg",
      "isAvailable": true,
      "isPopular": true,
      "isChefRecommended": false,
      "isNew": false,
      "isVegetarian": false,
      "isVegan": false,
      "isHalal": true,
      "isSpicy": false,
      "containsNuts": false,
      "isGlutenFree": false
    }
  ]
}
```
- **Errors:** `401` not authenticated.

#### Create Food

- **Method:** `POST`
- **Path:** `/api/admin/foods`
- **Auth:** Required
- **Purpose:** Creates a new food item.
- **Request body:**
```json
{
  "categoryId": 1,
  "name": "Classic Burger",
  "description": "Beef burger with cheese",
  "price": 250,
  "isAvailable": true,
  "isPopular": false,
  "isChefRecommended": false,
  "isNew": true,
  "isVegetarian": false,
  "isVegan": false,
  "isHalal": true,
  "isSpicy": false,
  "containsNuts": false,
  "isGlutenFree": false
}
```
- **Success response (201):**
```json
{
  "success": true,
  "data": { "id": 15, "categoryId": 1, "name": "Classic Burger", "price": 250, "isAvailable": true }
}
```
- **Errors:** `400`/`422` validation error (e.g. missing name/price, invalid categoryId); `401` not authenticated.

#### Get Food

- **Method:** `GET`
- **Path:** `/api/admin/foods/:foodId`
- **Auth:** Required
- **Purpose:** Returns full detail for one food item, for editing in the admin panel.
- **Path parameters:** `foodId` (integer, required)
- **Success response (200):** Same shape as [Get Foods](#get-foods) item.
- **Errors:** `401` not authenticated; `404` food not found.

#### Update Food

- **Method:** `PATCH`
- **Path:** `/api/admin/foods/:foodId`
- **Auth:** Required
- **Purpose:** Updates a food item's information, including badge fields (`isPopular`, `isChefRecommended`, `isNew`) and dietary fields.
- **Path parameters:** `foodId` (integer, required)
- **Request body (partial update, only changed fields required):**
```json
{ "price": 275, "isChefRecommended": true }
```
- **Success response (200):**
```json
{ "success": true, "data": { "id": 15, "name": "Classic Burger", "price": 275, "isChefRecommended": true } }
```
- **Errors:** `400`/`422` validation error; `401` not authenticated; `404` food not found.

#### Delete Food

- **Method:** `DELETE`
- **Path:** `/api/admin/foods/:foodId`
- **Auth:** Required
- **Purpose:** Removes a food item. Implementations may choose to soft-delete (deactivate) rather than hard-delete so historical analytics/promotions remain intact; either way the item disappears from the public menu.
- **Path parameters:** `foodId` (integer, required)
- **Success response (204):** No content.
- **Errors:** `401` not authenticated; `404` food not found.

#### Change Food Availability

- **Method:** `PATCH`
- **Path:** `/api/admin/foods/:foodId/availability`
- **Auth:** Required
- **Purpose:** Marks a food item as available or unavailable (e.g. "sold out today") without editing other fields.
- **Path parameters:** `foodId` (integer, required)
- **Request body:**
```json
{ "isAvailable": false }
```
- **Success response (200):**
```json
{ "success": true, "data": { "id": 15, "isAvailable": false } }
```
- **Errors:** `400`/`422` invalid body; `401` not authenticated; `404` food not found.

#### Upload/Replace Food Image

- **Method:** `POST`
- **Path:** `/api/admin/foods/:foodId/image`
- **Auth:** Required
- **Purpose:** Uploads or replaces the image for a food item.
- **Path parameters:** `foodId` (integer, required)
- **Request body:** `multipart/form-data` with an `image` file field.
- **Success response (200):**
```json
{ "success": true, "data": { "id": 15, "imageUrl": "https://.../burger-v2.jpg" } }
```
- **Errors:** `400` missing/invalid file, unsupported file type, or file too large; `401` not authenticated; `404` food not found.

#### Delete Food Image

- **Method:** `DELETE`
- **Path:** `/api/admin/foods/:foodId/image`
- **Auth:** Required
- **Purpose:** Removes the image currently associated with a food item.
- **Path parameters:** `foodId` (integer, required)
- **Success response (204):** No content.
- **Errors:** `401` not authenticated; `404` food (or its image) not found.

### 7.4 Promotions

Promotions are a distinct resource from food badges. Badges (`isPopular`, `isChefRecommended`, `isNew`) are informational labels on the Food resource; promotions are real, time-bound offers (Today's Special, Happy Hour, Weekend Offer, percentage/amount discounts) and are managed separately.

#### Get Promotions

- **Method:** `GET`
- **Path:** `/api/admin/promotions`
- **Auth:** Required
- **Purpose:** Returns all promotions for the admin, including inactive/expired ones.
- **Success response (200):**
```json
{
  "success": true,
  "data": [
    {
      "id": 8,
      "foodId": 15,
      "title": "Weekend Special",
      "description": "20% off this weekend",
      "discountType": "PERCENTAGE",
      "discountValue": 20,
      "startDate": "2026-08-01T00:00:00Z",
      "endDate": "2026-08-03T23:59:59Z",
      "isActive": true
    }
  ]
}
```
- **Errors:** `401` not authenticated.

#### Create Promotion

- **Method:** `POST`
- **Path:** `/api/admin/promotions`
- **Auth:** Required
- **Purpose:** Creates a new promotion.
- **Request body:**
```json
{
  "foodId": 15,
  "title": "Weekend Special",
  "description": "20% off this weekend",
  "discountType": "PERCENTAGE",
  "discountValue": 20,
  "startDate": "2026-08-01T00:00:00Z",
  "endDate": "2026-08-03T23:59:59Z"
}
```
- **Success response (201):**
```json
{ "success": true, "data": { "id": 8, "title": "Weekend Special", "isActive": true } }
```
- **Errors:** `400`/`422` validation error (e.g. missing title, invalid date range, unknown foodId); `401` not authenticated.

#### Get Promotion

- **Method:** `GET`
- **Path:** `/api/admin/promotions/:promotionId`
- **Auth:** Required
- **Purpose:** Returns one promotion by id.
- **Path parameters:** `promotionId` (integer, required)
- **Success response (200):** Same shape as a [Get Promotions](#get-promotions) item.
- **Errors:** `401` not authenticated; `404` promotion not found.

#### Update Promotion

- **Method:** `PATCH`
- **Path:** `/api/admin/promotions/:promotionId`
- **Auth:** Required
- **Purpose:** Updates a promotion's details.
- **Path parameters:** `promotionId` (integer, required)
- **Request body (partial update):**
```json
{ "discountValue": 25, "endDate": "2026-08-04T23:59:59Z" }
```
- **Success response (200):**
```json
{ "success": true, "data": { "id": 8, "discountValue": 25, "endDate": "2026-08-04T23:59:59Z" } }
```
- **Errors:** `400`/`422` validation error; `401` not authenticated; `404` promotion not found.

#### Delete Promotion

- **Method:** `DELETE`
- **Path:** `/api/admin/promotions/:promotionId`
- **Auth:** Required
- **Purpose:** Deletes a promotion.
- **Path parameters:** `promotionId` (integer, required)
- **Success response (204):** No content.
- **Errors:** `401` not authenticated; `404` promotion not found.



### 7.5 Restaurant Information & Settings

#### Get Restaurant Settings (Admin)

- **Method:** `GET`
- **Path:** `/api/admin/settings`
- **Auth:** Required
- **Purpose:** Returns full restaurant information, branding settings, opening hours, and social links for editing in the admin panel.
- **Success response (200):**
```json
{
  "success": true,
  "data": {
    "id": 1,
    "name": "Blue Moon",
    "logoUrl": "https://.../logo.png",
    "phone": "+251911000000",
    "email": "hello@bluemoon.com",
    "address": "Bole Road, Addis Ababa",
    "settings": {
      "primaryColor": "#1E3A8A",
      "secondaryColor": "#3B82F6"
    },
    "openingHours": [],
    "socialLinks": []
  }
}
```
- **Errors:** `401` not authenticated.

#### Update Restaurant Settings

- **Method:** `PATCH`
- **Path:** `/api/admin/settings`
- **Auth:** Required
- **Purpose:** Updates restaurant name, phone, email, address, branding settings, opening hours, or social links.
- **Request body (partial update):**
```json
{ "phone": "+251911111111", "address": "Bole Road 2, Addis Ababa" }
```
- **Success response (200):**
```json
{ "success": true, "data": { "id": 1, "phone": "+251911111111", "address": "Bole Road 2, Addis Ababa" } }
```
- **Errors:** `400`/`422` validation error; `401` not authenticated.

#### Upload/Replace Restaurant Logo

- **Method:** `POST`
- **Path:** `/api/admin/settings/logo`
- **Auth:** Required
- **Purpose:** Uploads or replaces the restaurant logo.
- **Request body:** `multipart/form-data` with a `logo` file field.
- **Success response (200):**
```json
{ "success": true, "data": { "logoUrl": "https://.../logo-v2.png" } }
```
- **Errors:** `400` missing/invalid file, unsupported type, or too large; `401` not authenticated.



### 7.8 QR Code

#### Get QR Code

- **Method:** `GET`
- **Path:** `/api/admin/qr`
- **Auth:** Required
- **Purpose:** Returns the current QR code information and the menu URL it points to.
- **Success response (200):**
```json
{ "success": true, "data": { "qrImageUrl": "https://.../qr.png", "menuUrl": "https://bluemoon.example/menu" } }
```
- **Errors:** `401` not authenticated; `404` QR code not yet generated.

#### Generate QR Code

- **Method:** `POST`
- **Path:** `/api/admin/qr/generate`
- **Auth:** Required
- **Purpose:** Generates the restaurant's QR code for the first time.
- **Request body:** None
- **Success response (201):**
```json
{ "success": true, "data": { "qrImageUrl": "https://.../qr.png", "menuUrl": "https://bluemoon.example/menu" } }
```
- **Errors:** `401` not authenticated; `409` QR code already exists (use regenerate instead).

#### Regenerate QR Code

- **Method:** `POST`
- **Path:** `/api/admin/qr/regenerate`
- **Auth:** Required
- **Purpose:** Regenerates the QR code (e.g. after the menu URL changes), replacing the existing one.
- **Request body:** None
- **Success response (200):**
```json
{ "success": true, "data": { "qrImageUrl": "https://.../qr-v2.png", "menuUrl": "https://bluemoon.example/menu" } }
```
- **Errors:** `401` not authenticated; `404` no existing QR code to regenerate.

> **Download:** If the backend serves the QR image directly as a file (rather than the frontend linking to `qrImageUrl`), it is downloaded via the URL returned above; no separate download endpoint is required for the MVP.

### 7.9 Analytics

#### Get Analytics Summary

- **Method:** `GET`
- **Path:** `/api/admin/analytics/summary`
- **Auth:** Required
- **Purpose:** Returns high-level analytics such as total menu views and total food views, for the admin dashboard.
- **Success response (200):**
```json
{ "success": true, "data": { "totalMenuViews": 1240, "totalFoodViews": 3980 } }
```
- **Errors:** `401` not authenticated.

#### Get Analytics for Date Range

- **Method:** `GET`
- **Path:** `/api/admin/analytics`
- **Auth:** Required
- **Purpose:** Returns analytics data for an optional date range.
- **Query parameters:**
  - `startDate` (ISO date, optional)
  - `endDate` (ISO date, optional)
- **Success response (200):**
```json
{
  "success": true,
  "data": {
    "menuViews": 340,
    "foodViews": 890,
    "range": { "startDate": "2026-07-01", "endDate": "2026-07-31" }
  }
}
```
- **Errors:** `400` invalid date format or `startDate` after `endDate`; `401` not authenticated.

#### Get Busy Hours

- **Method:** `GET`
- **Path:** `/api/admin/analytics/busy-hours`
- **Auth:** Required
- **Purpose:** Returns menu activity grouped by hour of day, to help identify peak times.
- **Success response (200):**
```json
{
  "success": true,
  "data": [
    { "hour": 12, "views": 210 },
    { "hour": 19, "views": 340 }
  ]
}
```
- **Errors:** `401` not authenticated.

#### Get Most-Viewed Foods

- **Method:** `GET`
- **Path:** `/api/admin/analytics/most-viewed-foods`
- **Auth:** Required
- **Purpose:** Returns the most-viewed food items, most viewed first.
- **Query parameters:** `limit` (integer, optional, default 10)
- **Success response (200):**
```json
{
  "success": true,
  "data": [
    { "foodId": 15, "name": "Classic Burger", "views": 420 }
  ]
}
```
- **Errors:** `400` invalid `limit`; `401` not authenticated.

### 7.10 Admin Dashboard

#### Get Dashboard Summary

- **Method:** `GET`
- **Path:** `/api/admin/dashboard`
- **Auth:** Required
- **Purpose:** Returns an aggregated dashboard view for the admin landing page: restaurant basic info, resource counts, active promotions, recently added food items, and headline analytics.
- **Success response (200):**
```json
{
  "success": true,
  "data": {
    "restaurant": { "name": "Blue Moon" },
    "counts": { "categories": 6, "foods": 48, "activePromotions": 2 },
    "activePromotions": [
      { "id": 8, "title": "Weekend Special" }
    ],
    "recentFoods": [
      { "id": 50, "name": "Iced Matcha Latte", "createdAt": "2026-07-28T10:00:00Z" }
    ],
    "analytics": { "totalMenuViews": 1240, "totalFoodViews": 3980 }
  }
}
```
- **Errors:** `401` not authenticated.

---

## 8. HTTP Status Codes

| Code | Meaning | Used when |
|---|---|---|
| `200 OK` | Success | A `GET`, `PATCH`, or `PUT` request succeeds and returns data (or `null`). |
| `201 Created` | Resource created | A `POST` request successfully creates a new resource (category, food, promotion, social link, QR code) or records an analytics event. |
| `204 No Content` | Success, no body | A `DELETE` request succeeds. |
| `400 Bad Request` | Malformed request | Request body/query parameters are missing, malformed, or otherwise unusable before validation rules are even applied (e.g. non-numeric id, invalid JSON, invalid date format). |
| `401 Unauthorized` | Not authenticated | An admin endpoint is called without a valid session/token, or the credential has expired, or login credentials are wrong. |
| `403 Forbidden` | Not permitted | Reserved for future role-based restrictions; not expected to be used in the MVP since there is a single admin role. |
| `404 Not Found` | Resource missing | A requested entity (category, food, promotion, social link, QR code, etc.) does not exist. |
| `409 Conflict` | State conflict | E.g. deleting a category that still has foods, or generating a QR code when one already exists. |
| `422 Unprocessable Entity` | Validation failed | Request is well-formed but fails business validation rules (e.g. missing required field, negative price, invalid discount value). |
| `500 Internal Server Error` | Unexpected failure | An unhandled error occurred on the backend. |

Backends may choose to use `400` for all validation failures instead of splitting `400`/`422`; the two developers should agree on one convention before implementation begins.

## 9. API Scope

This specification covers the **MVP only**. The following are explicitly **out of scope** for this API and are not represented by any endpoint above:

- Online ordering
- Payment processing
- Customer accounts/logins
- Table reservations
- Delivery
- Point-of-Sale (POS) integration
- Kitchen Display Systems (KDS)
- Inventory management
- Supplier management
- Employee management
- Loyalty programs
- Accounting
- Invoicing

Any of these may be developed later as separately scoped and negotiated custom functionality, with their own API design.

## 10. Recommended Development Order

1. Authentication
2. Restaurant information
3. Categories
4. Food
5. Public menu endpoints
6. Restaurant settings/branding
7. Promotions
8. Opening hours
9. Social links
10. QR code
11. Analytics
12. Admin dashboard

## 11. Frontend / Backend Working Agreement

This document is the contract between the two developers. The frontend developer can build UI components against mock data matching the response shapes above while the backend developer implements the corresponding endpoints. Before integration, both developers should confirm agreement on exact request bodies, response objects, HTTP status codes, validation error formats, authentication behavior, and error response formats — deviating from this document should be a deliberate, discussed change, not a silent one.
