# Product Scope Specification: Digital QR Menu Management System

## 1. Document Overview

This document defines the product scope for Version 1 (MVP) of the Digital QR Menu Management System.

The system provides restaurants with a digital menu that customers can access through a QR code and an administrative dashboard that allows restaurant staff to manage menu content and restaurant information.

The MVP focuses exclusively on **digital menu presentation and menu management**. It does not handle customer ordering, payments, or other restaurant operational workflows.

---

## 2. Deployment Model

### 2.1 Independent Restaurant Deployments

The system is **not a SaaS or multi-tenant application**.

Instead, the project uses a reusable codebase that can be deployed separately for different restaurants.

Each restaurant receives an independent deployment with:

* Its own database
* Its own website/application instance
* Its own admin account
* Its own menu data
* Its own media assets
* Its own QR code
* Its own restaurant branding and styling

The same core source code is reused for each deployment.

### 2.2 Restaurant Branding

Each restaurant deployment can be customized to match the restaurant's visual identity.

Customization can include:

* Restaurant logo
* Primary color
* Secondary color
* Typography
* UI styling
* Other visual branding elements

The core functionality remains consistent while the visual presentation can be adapted for each restaurant.

### 2.3 Custom Feature Policy

The MVP has a defined product scope.

Requests for functionality outside this scope are not automatically included in the standard product.

If a restaurant requests additional functionality, the requirement will be evaluated and separately negotiated and priced before development.

---

# 3. Customer-Facing Features

Customers access the digital menu by scanning the restaurant's QR code.

The customer experience is designed to be simple and requires no account or application installation.

## 3.1 Customer Access

* No customer registration
* No customer login
* No customer account
* No personal information required
* No application installation

Scanning the QR code opens the restaurant's digital menu in the customer's web browser.

---

## 3.2 Menu Browsing

Customers can:

* Browse menu categories
* View food items
* View food images
* View food names
* Read food descriptions
* View prices
* View item availability
* View promotions
* Search for menu items

Example categories include:

* Breakfast
* Lunch
* Dinner
* Desserts
* Drinks
* Special Offers

---

## 3.3 Food Availability

Restaurant administrators can mark food items as unavailable without deleting them.

When an item is unavailable, customers can still see the item with an appropriate status such as:

**Unavailable Today**

This allows restaurants to temporarily hide an item's availability while preserving the item in their menu management system.

---

## 3.4 Dietary and Allergen Labels

Food items can display relevant labels such as:

* Vegetarian
* Vegan
* Halal
* Spicy
* Contains Nuts
* Gluten-Free

---

## 3.5 Item Badges

Item badges are visual labels attached to individual food items.

Examples include:

* ⭐ Chef Recommendation
* 🔥 Popular / Best Seller
* 🆕 New Item

These badges are separate from promotions.

---

## 3.6 Promotions

Promotions represent actual promotional offers or special events.

Examples include:

* Today's Special
* Happy Hour
* Weekend Offer
* Percentage discounts such as 20% Off

Promotions are managed separately from item badges.

---

## 3.7 Multi-Language Support

Multi-language support is planned for a future version.

Potential supported languages include:

* English
* Amharic
* Arabic

Multi-language functionality is **not part of the core MVP v1 implementation** unless specifically agreed during development.

---

# 4. Restaurant Admin Dashboard

The restaurant admin dashboard allows authorized restaurant staff to manage the restaurant's digital menu and settings.

## 4.1 Admin Authentication

The dashboard requires administrator authentication.

Unauthenticated users must not be able to access protected management functionality.

---

## 4.2 Category Management

Administrators can:

* Create categories
* View categories
* Edit categories
* Delete categories
* Reorder categories

Examples:

* Breakfast
* Lunch
* Dinner
* Desserts
* Drinks

---

## 4.3 Food Item Management

Administrators can:

* Add food items
* View food items
* Edit food items
* Remove food items
* Upload food images
* Replace food images
* Change prices
* Change descriptions
* Assign items to categories
* Mark items as unavailable
* Restore unavailable items
* Assign item badges

Food item badges include:

* Popular / Best Seller
* Chef Recommendation
* New Item

Removing an item from the menu does not necessarily mean permanently deleting its underlying data. The system should support appropriate removal/deactivation behavior according to the database design.

---

## 4.4 Promotion Management

Administrators can:

* Create promotions
* View promotions
* Edit promotions
* Remove promotions
* Activate or deactivate promotions
* Define promotional information
* Display active promotions on the customer menu

Promotions are separate from item badges.

---

## 4.5 Restaurant Settings

Administrators can manage:

### Branding

* Restaurant logo
* Primary color
* Secondary color
* Other supported visual settings

### Business Information

* Restaurant name
* Opening hours
* Phone number
* Email address
* Physical address

### Social Links

Administrators can add supported social media and website links, such as:

* Facebook
* Instagram
* TikTok
* Telegram
* Restaurant website

---

# 5. QR Code Management

Each restaurant deployment has a dedicated QR code that points to its digital menu.

Administrators can:

* Generate the QR code
* View the QR code
* Download the QR code
* Print the QR code

The QR code can be placed on:

* Restaurant tables
* Counters
* Entrances
* Printed promotional materials

---

# 6. Basic Analytics

The MVP may provide basic menu usage analytics.

Possible metrics include:

* Total QR scans
* Most-viewed food items
* Menu usage during different time periods
* Peak menu-usage periods

Analytics are intended to provide basic insight into how customers interact with the digital menu.

Advanced analytics and business intelligence are outside the MVP scope.

---

# 7. Explicitly Out of Scope

The following functionality is **not part of the core Digital QR Menu MVP**.

## 7.1 Customer Features

Customers cannot:

* Create accounts
* Log in
* Place online orders
* Make online payments
* Reserve tables
* Save favorite meals
* Leave reviews
* Submit ratings

---

## 7.2 Restaurant Operational Features

The system does not include:

* Online ordering
* Online payment gateways
* Point of Sale (POS) integration
* Kitchen Display Systems (KDS)
* Inventory management
* Stock management
* Supplier management
* Employee management
* Table management
* Table reservations
* Delivery management
* Customer loyalty programs
* Accounting
* Automated invoice or receipt printing

---

# 8. Custom Feature Requests

The Digital QR Menu System has a defined core product scope.

A restaurant may request functionality outside the MVP.

Examples include:

* Online ordering
* Payment integration
* POS integration
* Reservation systems
* Delivery systems
* Inventory management
* Restaurant-specific workflows
* Other custom functionality

These requests are **not included automatically**.

The requested functionality must first be discussed, technically evaluated, and separately priced.

Development begins only after the additional requirements and price have been agreed upon.

---

# 9. MVP Scope Principle

The primary goal of Version 1 is to provide a simple, reliable, and easy-to-manage digital menu.

The system should prioritize:

* Simplicity
* Fast menu access
* Easy restaurant management
* Clear menu presentation
* Reliable availability updates
* Easy QR access
* Reusable deployment
* Maintainable code

Features that are not necessary for the core digital-menu experience should remain outside the MVP unless explicitly approved as additional work.
