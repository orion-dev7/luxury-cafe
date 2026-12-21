# Technical Stack

## 1. Overview

The Digital QR Menu Management System is a reusable, non-SaaS application. The same core codebase is customized and deployed independently for different restaurants.

Each restaurant receives its own:
- Frontend
- Backend
- Database
- Admin account
- Menu data
- Branding
- QR code

The project is developed by two developers: one focused on frontend and one focused on backend.

---

## 2. Technology Stack Overview

| Layer | Technology | Purpose | Status |
|---|---|---|---|
| Frontend | React | Customer menu and admin dashboard | Selected |
| Frontend Language | TypeScript | Type-safe frontend development | Selected |
| Frontend Tooling | Vite | Development and production builds | Selected |
| Styling | Tailwind CSS | Responsive UI and branding | Selected |
| Routing | React Router | Frontend navigation | Selected |
| Backend Runtime | Node.js | Run the backend | Selected |
| Backend Framework | Express.js | REST API | Selected |
| Backend Language | TypeScript | Type-safe backend development | Selected |
| API | REST + JSON | Frontend/backend communication | Selected |
| Database | TBD | Persistent application data | To be finalized |
| Authentication | TBD | Admin authentication | To be finalized |
| Image Storage | TBD | Food and restaurant images | To be finalized |
| QR Generation | TBD | Generate restaurant QR codes | To be finalized |
| Version Control | Git | Source control | Selected |
| Repository | GitHub | Collaboration and code hosting | Selected |

---

## 3. Frontend

### React

React is used to build the customer menu and restaurant admin dashboard.

Customer functionality includes categories, food items, images, prices, availability, badges, promotions, search, opening hours, and restaurant information.

Admin functionality includes category management, food management, promotions, restaurant settings, QR management, and analytics.

### TypeScript

TypeScript provides type safety for frontend models and API communication, including Food, Category, Promotion, Restaurant, User, OpeningHour, SocialLink, QRCode, and API responses.

### Vite

Vite provides the frontend development server and production build tooling.

### Tailwind CSS

Tailwind CSS is used for responsive styling and restaurant-specific customization such as colors, typography, spacing, and layouts.

### React Router

React Router handles frontend navigation, including customer and admin routes.

Example routes:

```text
/
/admin/login
/admin
/admin/categories
/admin/foods
/admin/promotions
/admin/settings
```

---

## 4. Backend

### Node.js

Node.js is the backend runtime. It handles API requests, authentication, business logic, database communication, QR operations, and analytics events.

### Express.js

Express.js provides the REST API used by the React frontend.

The API contract is documented in:

```text
docs/api.md
```

### TypeScript

TypeScript is used for backend request/response types, business logic, authentication data, and database-related code.

---

## 5. API Architecture

The system uses a REST API with JSON request and response bodies.

```text
React Frontend
      |
      | HTTP / HTTPS
      v
Express REST API
      |
      v
Database
```

Example success response:

```json
{
  "success": true,
  "data": {}
}
```

Example error response:

```json
{
  "success": false,
  "message": "Resource not found"
}
```

The complete endpoint contract is maintained in `docs/api.md`.

---

## 6. Database

The database stores:

```text
Restaurant
User
Category
Food
Promotion
RestaurantSettings
OpeningHour
SocialLink
QRCode
AnalyticsEvent
```

The complete design is documented in:

```text
docs/database.md
```

Each restaurant deployment uses its own database:

```text
Reusable Codebase
       |
       +---- Restaurant A
       |       +---- Frontend A
       |       +---- Backend A
       |       +---- Database A
       |
       +---- Restaurant B
               +---- Frontend B
               +---- Backend B
               +---- Database B
```

The database engine is **TBD** and must be finalized before backend implementation.

---

## 7. Authentication & Security

Only restaurant administrators require authentication. Customers can access the menu without an account.

The backend must protect administrative endpoints.

Security requirements:

- Never store plain-text passwords
- Securely hash passwords
- Validate incoming data
- Authenticate protected requests
- Authorize administrative operations
- Store secrets in environment variables
- Never commit credentials or API keys
- Use HTTPS in production
- Configure CORS appropriately
- Avoid exposing sensitive server errors

The exact authentication mechanism/library is **TBD**.

---

## 8. Image and File Storage

The application needs storage for:

- Restaurant logos
- Food images
- QR code images where applicable

The storage provider is **TBD**.

The database should store file references/URLs rather than unnecessarily storing large image binaries.

---

## 9. QR Code

Each restaurant has a dedicated QR code pointing to its public digital menu.

```text
QR Code
   ↓
Restaurant Menu URL
   ↓
Public Customer Menu
```

The QR generation library/service is **TBD**.

---

## 10. Development Tools

### Git

Used for version control, branches, commits, merging, and reverting changes.

### GitHub

Used for the remote repository, Pull Requests, code review, and team collaboration.

The team workflow is documented in:

```text
docs/github-workflow.md
```

### Visual Studio Code

The primary development environment.

---

## 11. Environment Configuration

Environment-specific and sensitive configuration must not be hardcoded.

Examples:

```env
DATABASE_URL=
API_URL=
AUTH_SECRET=
STORAGE_API_KEY=
```

Actual variables depend on the final technology choices.

Real secrets must never be committed to GitHub.

An `.env.example` file may be committed with empty/example values.

---

## 12. Frontend–Backend Communication

The frontend communicates with the backend through the REST API.

```text
React Application
       ↓
HTTP Request
       ↓
Express API
       ↓
Database
       ↓
JSON Response
       ↓
React Application
```

The frontend must not directly access the database. Database access belongs to the backend.

Protected admin requests will include the authentication information required by the final authentication solution.

---

## 13. Deployment Architecture

Each restaurant receives an independent deployment.

```text
                 Reusable Codebase
                        |
             +----------+----------+
             |                     |
       Restaurant A          Restaurant B
             |                     |
      +------+-------+      +------+-------+
      |              |      |              |
  Frontend        Backend  Frontend      Backend
      |              |      |              |
      +------+-------+      +------+-------+
             |                     |
         Database A            Database B
```

The hosting providers are **TBD**.

Each production deployment should provide:

- Public frontend URL
- Backend API
- Production database
- Secure environment variables
- HTTPS
- Restaurant-specific branding
- Restaurant-specific QR code

---

## 14. Technology Decisions

| Decision | Choice | Reason |
|---|---|---|
| Frontend | React | Component-based UI |
| Frontend language | TypeScript | Type safety |
| Build tooling | Vite | Fast development and builds |
| Styling | Tailwind CSS | Responsive and customizable styling |
| Routing | React Router | Client-side navigation |
| Backend runtime | Node.js | TypeScript-compatible server runtime |
| Backend framework | Express.js | Lightweight REST API framework |
| Backend language | TypeScript | Type safety |
| API architecture | REST | Simple frontend/backend integration |
| Data format | JSON | Standard API communication |
| Database | TBD | Final decision required |
| Authentication | TBD | Final decision required |
| File storage | TBD | Final decision required |
| QR library | TBD | Final decision required |
| Hosting | TBD | Final deployment decision required |

---

## 15. Architecture Summary

### Customer Flow

```text
Customer
   ↓
Scan QR Code
   ↓
Restaurant Frontend
   ↓
REST API
   ↓
Database
   ↓
Menu Data
   ↓
Customer UI
```

### Admin Flow

```text
Restaurant Admin
       ↓
Admin Login
       ↓
React Admin Dashboard
       ↓
REST API
       ↓
Authentication / Authorization
       ↓
Database
       ↓
Updated Restaurant Data
       ↓
Customer Menu
```

---

## 16. Technology Boundaries

The current stack is focused on MVP v1.

The system does not require technologies specifically for:

- Online ordering
- Payment processing
- POS integration
- Kitchen Display Systems
- Inventory management
- Delivery management
- Reservations
- Loyalty systems
- Accounting

These can be added later as separately scoped modules.

---

## 17. Future Technology Considerations

Future features may require additional technologies for:

- Multi-language content management
- Advanced analytics
- Online ordering
- Payment gateways
- POS integration
- Kitchen systems
- Inventory management
- Customer loyalty
- Advanced search
- Caching
- CDN/image optimization

These are **not part of the current MVP technology stack**.

---

## 18. Summary

The current architecture is:

```text
React + TypeScript + Vite + Tailwind
                ↓
             REST API
                ↓
     Node.js + Express + TypeScript
                ↓
             Database
```

The frontend handles presentation and user interaction.

The backend handles authentication, business logic, API requests, and database access.

The database stores persistent restaurant and menu data.

The same reusable codebase can be customized and independently deployed for different restaurant clients.
