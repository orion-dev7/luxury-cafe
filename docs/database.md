# Database Design

## 1. Overview

The Digital QR Menu Management System uses an independent database for each restaurant deployment.

The project is **not a SaaS or multi-tenant application**. The same reusable codebase is deployed separately for different restaurants. Each deployment therefore has its own database containing only that restaurant's data.

The database supports:

- Restaurant information and branding
- Admin authentication
- Menu categories
- Food items
- Food-item badges
- Promotions
- Opening hours
- Social media links
- QR code management
- Basic menu analytics

---

## 2. Deployment Model

```text
Reusable Codebase
       |
       +---- Restaurant A
       |       |
       |       +---- Application A
       |       +---- Database A
       |
       +---- Restaurant B
       |       |
       |       +---- Application B
       |       +---- Database B
       |
       +---- Restaurant C
               |
               +---- Application C
               +---- Database C
```

Because every restaurant has its own database, `RestaurantID` is **not used as a tenant-isolation mechanism**.

A `Restaurant` table is still maintained as the central entity for restaurant information and relationships within the database.

---

# 3. Entities

The MVP database contains:

1. Restaurant
2. User
3. Category
4. Food
5. Promotion
6. RestaurantSettings
7. OpeningHour
8. SocialLink
9. QRCode
10. AnalyticsEvent

Food-item badges are represented as fields on `Food` because the MVP only requires a small fixed set of badges.

---

# 4. Restaurant

Stores the main restaurant information.

```text
Restaurant
-----------
RestaurantID INT PRIMARY KEY IDENTITY(1001,1)
Name VARCHAR(150) NOT NULL
Description VARCHAR(500) NULL
Phone VARCHAR(30) NULL
Email VARCHAR(150) NULL
Address VARCHAR(250) NULL
CreatedDate DATETIME DEFAULT(GETDATE())
UpdatedDate DATETIME NULL
```

### Relationships

```text
Restaurant 1 ─── N User
Restaurant 1 ─── N Category
Restaurant 1 ─── 1 RestaurantSettings
Restaurant 1 ─── N OpeningHour
Restaurant 1 ─── N SocialLink
Restaurant 1 ─── N QRCode
Restaurant 1 ─── N AnalyticsEvent
Restaurant 1 ─── N Promotion
```

---

# 5. User

Stores administrator accounts used to access the restaurant dashboard.

```text
User
----
UserID INT PRIMARY KEY IDENTITY(1,1)
RestaurantID INT NOT NULL
Name VARCHAR(100) NOT NULL
Email VARCHAR(150) NOT NULL
PasswordHash VARCHAR(255) NOT NULL
CreatedDate DATETIME DEFAULT(GETDATE())
UpdatedDate DATETIME NULL
```

### Foreign Key

```text
User.RestaurantID → Restaurant.RestaurantID
```

Passwords must never be stored as plain text. Only secure password hashes should be stored.

---

# 6. Category

Stores the restaurant's menu categories.

```text
Category
--------
CategoryID INT PRIMARY KEY IDENTITY(1,1)
RestaurantID INT NOT NULL
Name VARCHAR(100) NOT NULL
Description VARCHAR(300) NULL
DisplayOrder INT NOT NULL DEFAULT(0)
IsActive BIT NOT NULL DEFAULT(1)
CreatedDate DATETIME DEFAULT(GETDATE())
UpdatedDate DATETIME NULL
```

### Foreign Key

```text
Category.RestaurantID → Restaurant.RestaurantID
```

### Relationship

```text
Restaurant 1 ─── N Category
Category   1 ─── N Food
```

---

# 7. Food

Stores individual menu items.

```text
Food
----
FoodID INT PRIMARY KEY IDENTITY(1,1)
CategoryID INT NOT NULL
Name VARCHAR(150) NOT NULL
Description VARCHAR(500) NULL
Price DECIMAL(10,2) NOT NULL
ImageURL VARCHAR(500) NULL
IsAvailable BIT NOT NULL DEFAULT(1)

IsPopular BIT NOT NULL DEFAULT(0)
IsChefRecommended BIT NOT NULL DEFAULT(0)
IsNew BIT NOT NULL DEFAULT(0)

IsVegetarian BIT NOT NULL DEFAULT(0)
IsVegan BIT NOT NULL DEFAULT(0)
IsHalal BIT NOT NULL DEFAULT(0)
IsSpicy BIT NOT NULL DEFAULT(0)
ContainsNuts BIT NOT NULL DEFAULT(0)
IsGlutenFree BIT NOT NULL DEFAULT(0)

CreatedDate DATETIME DEFAULT(GETDATE())
UpdatedDate DATETIME NULL
```

### Foreign Key

```text
Food.CategoryID → Category.CategoryID
```

### Relationships

```text
Category 1 ─── N Food
Food     1 ─── N Promotion
```

When `IsAvailable = 0`, the food item is not deleted. The customer menu can display **Unavailable Today**.

---

# 8. Food Badges

Food badges are stored directly on the `Food` table.

Current badges:

```text
IsPopular
IsChefRecommended
IsNew
```

These are visual labels such as:

- ⭐ Chef Recommendation
- 🔥 Popular
- 🆕 New Item

They are intentionally separate from `Promotion`.

---

# 9. Promotion

Stores actual promotional offers.

Examples:

- Today's Special
- Happy Hour
- Weekend Offer
- 20% Off

```text
Promotion
---------
PromotionID INT PRIMARY KEY IDENTITY(1,1)
RestaurantID INT NOT NULL
FoodID INT NULL
Title VARCHAR(150) NOT NULL
Description VARCHAR(500) NULL
DiscountType VARCHAR(30) NULL
DiscountValue DECIMAL(10,2) NULL
StartDate DATETIME NULL
EndDate DATETIME NULL
IsActive BIT NOT NULL DEFAULT(1)
CreatedDate DATETIME DEFAULT(GETDATE())
UpdatedDate DATETIME NULL
```

### Foreign Keys

```text
Promotion.RestaurantID → Restaurant.RestaurantID
Promotion.FoodID → Food.FoodID
```

### Relationships

```text
Restaurant 1 ─── N Promotion
Food       1 ─── N Promotion
```

`FoodID` is nullable because a promotion may be restaurant-wide.

---

# 10. RestaurantSettings

Stores configurable restaurant branding.

```text
RestaurantSettings
------------------
SettingsID INT PRIMARY KEY IDENTITY(1,1)
RestaurantID INT NOT NULL UNIQUE
LogoURL VARCHAR(500) NULL
PrimaryColor VARCHAR(20) NULL
SecondaryColor VARCHAR(20) NULL
CreatedDate DATETIME DEFAULT(GETDATE())
UpdatedDate DATETIME NULL
```

### Relationship

```text
Restaurant 1 ─── 1 RestaurantSettings
```

---

# 11. OpeningHour

Stores restaurant operating hours.

```text
OpeningHour
-----------
OpeningHourID INT PRIMARY KEY IDENTITY(1,1)
RestaurantID INT NOT NULL
DayOfWeek INT NOT NULL
OpenTime TIME NULL
CloseTime TIME NULL
IsClosed BIT NOT NULL DEFAULT(0)
```

### Relationship

```text
Restaurant 1 ─── N OpeningHour
```

Typically, one record is stored for each day of the week.

---

# 12. SocialLink

Stores restaurant social media and website links.

```text
SocialLink
----------
SocialLinkID INT PRIMARY KEY IDENTITY(1,1)
RestaurantID INT NOT NULL
Platform VARCHAR(50) NOT NULL
URL VARCHAR(500) NOT NULL
IsActive BIT NOT NULL DEFAULT(1)
```

### Relationship

```text
Restaurant 1 ─── N SocialLink
```

Possible platforms include Facebook, Instagram, TikTok, Telegram, and Website.

---

# 13. QRCode

Stores QR code information for the restaurant's digital menu.

```text
QRCode
------
QRCodeID INT PRIMARY KEY IDENTITY(1,1)
RestaurantID INT NOT NULL
MenuURL VARCHAR(500) NOT NULL
QRCodeImageURL VARCHAR(500) NULL
CreatedDate DATETIME DEFAULT(GETDATE())
IsActive BIT NOT NULL DEFAULT(1)
```

### Relationship

```text
Restaurant 1 ─── N QRCode
```

The QR code points to the restaurant's deployed digital menu.

---

# 14. AnalyticsEvent

Stores basic events used for menu analytics.

```text
AnalyticsEvent
--------------
AnalyticsEventID BIGINT PRIMARY KEY IDENTITY(1,1)
RestaurantID INT NOT NULL
FoodID INT NULL
EventType VARCHAR(50) NOT NULL
CreatedDate DATETIME DEFAULT(GETDATE())
```

### Relationships

```text
Restaurant 1 ─── N AnalyticsEvent
Food       1 ─── N AnalyticsEvent
```

Possible event types:

```text
QR_SCAN
FOOD_VIEW
```

This supports basic metrics such as total QR scans, most-viewed food items, and menu usage by time period.

---

# 15. Complete Relationship Overview

```text
Restaurant
│
├── 1 ─── N User
├── 1 ─── N Category
│             │
│             └── 1 ─── N Food
│                           │
│                           └── 1 ─── N Promotion
├── 1 ─── 1 RestaurantSettings
├── 1 ─── N OpeningHour
├── 1 ─── N SocialLink
├── 1 ─── N QRCode
├── 1 ─── N Promotion
└── 1 ─── N AnalyticsEvent
                         │
                         └── N ─── 1 Food (optional)
```

---

# 16. Relationship Summary

| Relationship | Cardinality | Purpose |
|---|---|---|
| Restaurant → User | 1:N | A restaurant can have multiple administrators |
| Restaurant → Category | 1:N | A restaurant has multiple menu categories |
| Category → Food | 1:N | A category contains multiple food items |
| Restaurant → Promotion | 1:N | A restaurant can have multiple promotions |
| Food → Promotion | 1:N | A food item can have multiple promotions |
| Restaurant → RestaurantSettings | 1:1 | Each restaurant has one settings record |
| Restaurant → OpeningHour | 1:N | A restaurant has operating-hour records |
| Restaurant → SocialLink | 1:N | A restaurant can have multiple social links |
| Restaurant → QRCode | 1:N | A restaurant can have QR code records |
| Restaurant → AnalyticsEvent | 1:N | A restaurant generates analytics events |
| Food → AnalyticsEvent | 1:N | Food items can generate view events |

---

# 17. Important Constraints

Recommended database constraints include:

- Required fields such as restaurant name, user email, password hash, category name, food name, and food price should be `NOT NULL`.
- Administrator email should be unique where appropriate.
- Food price should not be negative.
- `DisplayOrder` controls category presentation order.
- If promotion dates are provided, `StartDate` should not be later than `EndDate`.
- Foreign keys should enforce referential integrity.

---

# 18. Indexing Recommendations

Recommended indexes include:

```text
User.Email
Category.RestaurantID
Food.CategoryID
Promotion.RestaurantID
Promotion.FoodID
AnalyticsEvent.RestaurantID
AnalyticsEvent.FoodID
AnalyticsEvent.CreatedDate
```

The final indexes should be reviewed against actual query patterns after implementation.

---

# 19. MVP Database Boundaries

The database intentionally does not contain entities for:

- Customers
- Orders
- Payments
- Carts
- Reservations
- Delivery
- POS
- Kitchen Display Systems
- Inventory
- Suppliers
- Employees
- Loyalty programs
- Accounting
- Invoices

These belong to functionality outside the core Digital QR Menu MVP.

---

# 20. Summary

The database is centered around:

```text
Restaurant
    ↓
Categories
    ↓
Food Items
    ↓
Badges / Promotions
```

and also supports:

```text
Admin Management
Restaurant Settings
QR Codes
Basic Analytics
```

The design keeps Version 1 focused on digital menu management rather than turning the system into a complete restaurant management platform.

Each restaurant deployment uses its own database, while the same reusable application codebase can be customized and deployed for different restaurants.
