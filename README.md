# GreenBasket Server

GreenBasket is a smart grocery marketplace and delivery system backend (Assignment 10, Category 07).

## Tech Stack
- Node.js + Express.js + TypeScript
- MongoDB + Mongoose
- Better Auth (MongoDB adapter)
- Zod validation
- SSLCommerz payment gateway
- Cloudinary image upload
- Google Gemini AI (`@google/generative-ai`)
- Helmet, CORS, express-rate-limit

## Project Structure
```txt
src/
  app.ts
  server.ts
  config/        # env, db, auth, cloudinary
  middleware/    # auth, authorize, validate, upload, errors, rate limiters
  modules/       # domain modules (users, stores, categories, products, cart, orders, payments, dashboard, ai)
  routes/        # API route composition
  utils/         # helpers
  types/         # express + module declarations
```

## Setup
1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy env file:
   ```bash
   cp .env.example .env
   ```
3. Fill in `.env` values (never commit real secrets).
4. Run dev server:
   ```bash
   npm run dev
   ```
5. Build + start production:
   ```bash
   npm run build
   npm start
   ```

## Environment Variables
See `.env.example`. Required for startup:
- `MONGODB_URI`
- `BETTER_AUTH_SECRET`
- `BETTER_AUTH_URL`

Common variables:
- `PORT`, `NODE_ENV`
- `CLIENT_URL`, `CORS_ORIGINS`, `BETTER_AUTH_TRUSTED_ORIGINS`
- `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` (Google login)
- `GEMINI_API_KEY` (AI assistant)
- `SSLCOMMERZ_STORE_ID`, `SSLCOMMERZ_STORE_PASSWORD`, `SSLCOMMERZ_IS_LIVE`
- `SSLCOMMERZ_SUCCESS_URL`, `SSLCOMMERZ_FAIL_URL`, `SSLCOMMERZ_CANCEL_URL`, `SSLCOMMERZ_IPN_URL`
- `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`

## Auth & Roles
- Better Auth is mounted at: `POST/GET /api/auth/*` (native Better Auth handler)
- Roles: `admin`, `store_manager`, `customer`
- Public registration allows only `customer` and `store_manager`.
- Public admin registration is blocked.
- Password rule: minimum 6 chars, at least 1 uppercase, at least 1 lowercase.
- Session is cookie-based (Better Auth secure cookies). Send requests with credentials.

## API Response Format
Success:
```json
{
  "success": true,
  "message": "...",
  "data": {}
}
```
Error:
```json
{
  "success": false,
  "message": "...",
  "details": {}
}
```

## Health
### `GET /health`
- Auth: No
- Response: server health status and timestamp.

---

## User/Auth Endpoints
### `POST /api/users/register`
- Auth: No
- Role: Public (`customer` or `store_manager` only)
- Body:
```json
{
  "name": "John Doe",
  "email": "john@example.com",
  "password": "Abcdef",
  "role": "customer",
  "phone": "01700000000",
  "address": "Dhaka"
}
```
- Notes: wraps Better Auth sign-up and sets session cookie.

### `POST /api/users/login`
- Auth: No
- Body:
```json
{ "email": "john@example.com", "password": "Abcdef" }
```

### `GET /api/users/me`
- Auth: Yes
- Role: Any authenticated user
- Returns current user profile.

### `PATCH /api/users/me`
- Auth: Yes
- Role: Any authenticated user
- Body (any subset):
```json
{ "name": "New Name", "phone": "017...", "address": "...", "image": "https://..." }
```

### `GET /api/users`
- Auth: Yes
- Role: `admin`
- Query: `page`, `limit`, `role`, `search`, `isActive`

### `GET /api/users/managers`
- Auth: Yes
- Role: `admin`
- Query: `page`, `limit`, `search`, `isActive`

### `PATCH /api/users/managers/:id/activate`
- Auth: Yes
- Role: `admin`

### `PATCH /api/users/managers/:id/deactivate`
- Auth: Yes
- Role: `admin`

---

## Store Endpoints
### `POST /api/stores`
- Auth: Yes (`admin`)
- Body:
```json
{
  "name": "Green Mart",
  "description": "Fresh groceries",
  "logo": "https://...",
  "address": "Dhaka",
  "phone": "017...",
  "email": "store@example.com",
  "status": "active",
  "ownerManagerId": "<managerUserId>"
}
```

### `GET /api/stores`
- Auth: No
- Query: `page`, `limit`, `search`, `status`

### `GET /api/stores/:id`
- Auth: No

### `PATCH /api/stores/:id`
- Auth: Yes (`admin`, `store_manager`)
- Notes: store manager can update only their assigned store.

### `DELETE /api/stores/:id`
- Auth: Yes (`admin`)

### `PATCH /api/stores/:id/assign-manager`
- Auth: Yes (`admin`)
- Body: `{ "managerId": "<userId>" }`

### `PATCH /api/stores/:id/status`
- Auth: Yes (`admin`)
- Body: `{ "status": "active|inactive|suspended" }`

---

## Category Endpoints
### `POST /api/categories`
- Auth: Yes (`admin`)
- Body: `{ "name": "Fruits", "description": "...", "image": "https://...", "isActive": true }`

### `GET /api/categories`
- Auth: No
- Query: `page`, `limit`, `search`, `isActive`

### `GET /api/categories/:id`
- Auth: No

### `PATCH /api/categories/:id`
- Auth: Yes (`admin`)

### `DELETE /api/categories/:id`
- Auth: Yes (`admin`)

---

## Product Endpoints
### `POST /api/products`
- Auth: Yes (`admin`, `store_manager`)
- Content-Type: `multipart/form-data` (for image upload) or JSON
- Fields:
  - `name`, `description`, `categoryId`, `regularPrice`, `unit`, `stock`
  - optional: `discountedPrice`, `isAvailable`, `image` (URL), `storeId` (admin)
  - file: `image` (optional, uploaded to Cloudinary)
- Notes: store manager can only create for their assigned store.

### `GET /api/products`
- Auth: No
- Query: `page`, `limit`, `search`, `categoryId`, `storeId`, `minPrice`, `maxPrice`, `isAvailable`, `inStock`, `sortBy`, `sortOrder`
- `sortBy`: `createdAt|price|name|stock`
- `sortOrder`: `asc|desc`

### `GET /api/products/:id`
- Auth: No

### `PATCH /api/products/:id`
- Auth: Yes (`admin`, `store_manager`)
- Notes: manager can update only own store products. Supports image upload (`multipart/form-data`).

### `DELETE /api/products/:id`
- Auth: Yes (`admin`, `store_manager`)

---

## Cart Endpoints (Customer only)
### `GET /api/cart`
- Auth: Yes (`customer`)

### `POST /api/cart/items`
- Auth: Yes (`customer`)
- Body: `{ "productId": "<id>", "quantity": 1 }`
- Notes: validates stock/availability, single-store cart enforced, prices calculated on backend.

### `PATCH /api/cart/items/:productId/increase`
- Auth: Yes (`customer`)
- Body (optional): `{ "quantity": 1 }`

### `PATCH /api/cart/items/:productId/decrease`
- Auth: Yes (`customer`)
- Body (optional): `{ "quantity": 1 }`

### `DELETE /api/cart/items/:productId`
- Auth: Yes (`customer`)

### `DELETE /api/cart`
- Auth: Yes (`customer`)

---

## Order Endpoints
### `POST /api/orders`
- Auth: Yes (`customer`)
- Body:
```json
{
  "deliveryName": "John Doe",
  "contactNumber": "01700000000",
  "deliveryAddress": "Dhaka",
  "paymentMethod": "cod",
  "notes": "Leave at door"
}
```
- `paymentMethod`: `cod` or `sslcommerz`
- Notes: creates order + transaction, reserves stock, clears cart for COD. For SSLCommerz, cart is cleared after verified payment.

### `GET /api/orders/my`
- Auth: Yes (`customer`)
- Query: `page`, `limit`, `status`, `paymentStatus`

### `GET /api/orders/store`
- Auth: Yes (`store_manager`, `admin`)
- Query: `page`, `limit`, `status`, `paymentStatus`
- Notes: store manager sees only their assigned store orders.

### `GET /api/orders/:id`
- Auth: Yes (`customer`, `store_manager`, `admin`)
- Notes: access controlled by role/ownership.

### `PATCH /api/orders/:id/status`
- Auth: Yes (`store_manager`, `admin`)
- Body: `{ "status": "pending|confirmed|processing|cancelled|ready_for_delivery|out_for_delivery|delivered" }`

### `PATCH /api/orders/:id/cancel`
- Auth: Yes (`customer`, `store_manager`, `admin`)
- Body (optional): `{ "reason": "..." }`
- Notes: customer can cancel only before processing/shipping; stock is restored.

---

## Payment Endpoints (SSLCommerz)
### `POST /api/payments/initiate`
- Auth: Yes (`customer`)
- Body: `{ "orderId": "<orderId>" }`
- Returns: `gatewayUrl`, `tranId`, `orderId`, `amount`

### `POST|GET /api/payments/success`
- Auth: No (SSLCommerz callback)
- Notes: verifies payment with SSLCommerz validation API, prevents duplicate processing, marks paid/confirmed, clears cart.

### `POST|GET /api/payments/fail`
- Auth: No (SSLCommerz callback)
- Notes: marks failed, cancels order, restores reserved stock.

### `POST|GET /api/payments/cancel`
- Auth: No (SSLCommerz callback)
- Notes: marks cancelled, cancels order, restores reserved stock.

### `POST|GET /api/payments/ipn`
- Auth: No (SSLCommerz server-to-server)
- Notes: verifies and processes payment idempotently.

**Security note:** frontend redirect is never trusted as payment proof. Server verifies with SSLCommerz.

---

## Dashboard Endpoints
### `GET /api/dashboard/admin`
- Auth: Yes (`admin`)
- Returns: totals (customers, managers, stores, products, orders, pending, delivered) and revenue from successful payments.

### `GET /api/dashboard/admin/transactions`
- Auth: Yes (`admin`)
- Query: `page`, `limit`, `status`, `paymentMethod`

### `GET /api/dashboard/manager`
- Auth: Yes (`store_manager`)
- Returns: assigned-store stats (products, available, low stock, out of stock, orders, pending, completed, total sales).

### `GET /api/dashboard/customer`
- Auth: Yes (`customer`)
- Returns: order counts, recent orders, recent transactions.

---

## AI Assistant Endpoint
### `POST /api/ai/chat`
- Auth: Yes (any authenticated user)
- Rate limited
- Body:
```json
{ "message": "Suggest a weekly grocery list for a family of 4" }
```
- Behavior:
  - Retrieves relevant products from MongoDB catalogue.
  - Sends catalogue context + user message to Gemini.
  - Returns AI reply and suggested products.
- Handles empty/invalid requests, Gemini config/rate-limit/errors safely.

---

## Notes / Deployment
- Health check: `GET /health`
- CORS uses `CORS_ORIGINS`/`CLIENT_URL` allowlist.
- Server uses `PORT` from environment.
- MongoDB connection uses `MONGODB_URI`.
- Do not commit `.env` or secrets.
- SSLCommerz callbacks should point to deployed `/api/payments/*` URLs.
- For Vercel-style deployments, ensure a compatible serverless setup; this project is structured as a standard Node/Express server (`npm run build && npm start`).
