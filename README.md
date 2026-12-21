# Digital QR Menu Management System

A reusable digital QR menu system designed for restaurants to replace traditional paper menus with an easy-to-manage digital menu.

The system is developed as a reusable codebase. Each restaurant receives its own independently deployed instance with its own database, website, branding, admin account, and QR code. The same core codebase can be customized and deployed for different restaurants.

---

## Project Overview

### Purpose

The system provides restaurants with a digital menu that customers can access by scanning a QR code.

The product focuses exclusively on **digital menu display and menu management**. Customers do not place orders or make payments through the system.

### Problem Solved

The system helps restaurants avoid repeatedly printing menus when:

* Food prices change
* Items become temporarily unavailable
* New dishes are introduced
* Special offers are added
* Menu information changes
* Restaurant branding is updated

Changes made by restaurant administrators are reflected on the restaurant's digital menu without requiring new printed menus.

---

# MVP — Version 1

## Customer Side

Customers scan the restaurant's QR code and are taken directly to the restaurant's digital menu.

### Features

* Browse menu categories
* View food images
* View food names and descriptions
* View prices
* View item availability
* View promotions
* Search menu items
* View dietary and allergen labels

### Food Labels

Food items can display labels such as:

* Vegetarian
* Vegan
* Halal
* Spicy
* Contains Nuts
* Gluten-Free

### Item Badges

Restaurants can highlight items using badges such as:

* ⭐ Chef Recommendation
* 🔥 Popular
* 🆕 New Item

These are item labels and are separate from actual promotions or discounts.

### Promotions

Restaurants can create promotional offers such as:

* Today's Special
* Happy Hour
* Weekend Offer
* 20% Discount

Promotions are managed separately from food-item badges.

### Multi-Language

Multi-language support is planned for a future version, with English and Amharic as initial targets and Arabic as a possible future addition.

---

# Restaurant Admin Dashboard

Restaurant staff can securely log in to manage their digital menu and restaurant information.

## Category Management

Administrators can:

* Create categories
* Edit categories
* Delete categories
* Reorder categories

Examples:

* Breakfast
* Lunch
* Dinner
* Desserts
* Drinks

## Food Management

Administrators can:

* Add food items
* Edit food items
* Remove food items
* Upload food images
* Change prices
* Assign food to categories
* Mark food as unavailable
* Restore unavailable items
* Add item badges

Unavailable food is not permanently deleted from the menu. Instead, it is displayed as **Unavailable Today**.

## Promotion Management

Administrators can:

* Create promotions
* Edit promotions
* Remove promotions
* Set promotional information
* Display active promotions on the customer menu

## Restaurant Settings

Administrators can manage:

* Restaurant logo
* Primary and secondary colors
* Opening hours
* Phone number
* Email
* Physical address
* Social media links
* Website link

## QR Code Management

Administrators can:

* Generate the restaurant's QR code
* Download the QR code
* Print the QR code

The QR code links directly to the restaurant's digital menu.

## Analytics

The system can provide basic menu analytics such as:

* Total QR scans
* Most-viewed food items
* Popular menu items
* Peak menu-usage periods

---

# Scope Boundaries

Keeping Version 1 focused is important. The following features are **not part of the core digital menu product**.

## Customer Features Not Included

Customers cannot:

* Create accounts
* Log in
* Place online orders
* Make online payments
* Reserve tables
* Save favorite meals
* Leave reviews

## Separate Paid Modules

Requests for functionality outside the defined digital-menu product are treated as additional development work and are quoted separately.

Examples include:

* Online ordering
* Online payment gateways
* POS integration
* Kitchen Display Systems (KDS)
* Inventory management
* Stock management
* Supplier management
* Employee management
* Table reservations
* Delivery management
* Customer loyalty systems
* Accounting
* Automated invoice printing
* Other restaurant-specific custom functionality

---

# Deployment Model

This project is **not a SaaS application**.

The same reusable source code is used as the foundation for different restaurant deployments.

Each restaurant receives an independent deployment with:

* Its own database
* Its own website
* Its own restaurant branding
* Its own admin account
* Its own menu data
* Its own QR code

Restaurant-specific styling and branding can be customized during deployment.

Requests for functionality beyond the defined product scope are negotiated and priced separately.

---

# Project Structure

```text
digital-menu-system/
│
├── frontend/
│   └── Customer and Admin Interface
│
├── backend/
│   └── API and Server Logic
│
├── docs/
│   ├── project-scope.md
│   ├── database.md
│   ├── api.md
│   ├── technical-stack.md
│   └── github-workflow.md
│
├── .gitignore
└── README.md
```

---

## Production Readiness & Performance (Phase 20)

Phase 20 shipped the production-hardening slice that lets the customer
order flow run at menu scale without new hardware or code churn.

### What changed on the API

| Middleware | Why |
|---|---|
| `compression` (gzip/br) | Shrinks JSON payloads for the bulk list + menu endpoints (typical 3–6× reduction on repeated `items` arrays) |
| CORS allowlist (`CORS_ORIGINS`) | Restrict browser origins to your deployed FE; blank env = allow all (dev default) |
| 1 MB body limit | Guards the public order-create path against oversized payloads (default Express accepts unbounded) |

### Indexes

Compound indexes now declared in the models and applied via one command:

```bash
cd backend && npm run db:indexes   # idempotent; safe to re-run
```

* `orders { branchId, status, createdAt }` — admin order-list by branch
* `orders { waiterId, status }` — "my active orders" feed (server push)
* `foods { branchId, isAvailable, categoryId }` — public menu by branch + availability
* `inventoryitems { branchId, currentQuantity }` — low-stock alert window

> **Note:** these are declared with `schema.index()` and created against the
> **local development Mongo only** during verification. Run `npm run db:indexes`
> on your **Atlas cluster** once (it is idempotent/`createIndexes`) to benefit
> production queries. It never touches data.

### Front-end

* **Fonts:** `Plus_Jakarta_Sans` was configured with `next/font` but its CSS
  variable was never bound to `<html>` — the font shipped as dead weight
  (≈170 KB) and every surface fell back to system stacks. Now bound:
  `--font-plus-jakarta` actually applies, and the font is self-hosted via
  Next's font loader (no layout shift, no runtime font CDN call).
* **Testing:** `vitest` added with a first regression suite for the
  customer order-shape normalization (`lib/order.ts`). Run:

  ```bash
  cd frontend && npm test   # vitest run
  ```

  Covers the Phase 19/20 order-shape crash class (raw cursor-populated
  `foodId` objects, minimal id-only payloads, and null/undefined guards).

---

# Project Status

**Version:** MVP v1

**Current Stage:** MVP v1 feature-complete across all 30 phases —
Phase 20 production hardening, Phase 21-22 authorization + tenancy
matrices, i18n (Phase 27), print profiles (Phase 28), the Phase 29
performance/monitoring pass (index audit, N+1 cleanup, public menu
caching, structured error reporting), and a deterministic serial
test suite (38 tests green via local CI MongoDB) are all in.
Non-blocking wrap-up checklist: see `docs/launch-checklist.md`.



* [Project Scope](docs/project-scope.md)
* [Database Design](docs/database.md)
* [API Documentation](docs/api.md)
* [Technical Stack](docs/technical-stack.md)
* [GitHub Workflow](docs/github-workflow.md)

---

