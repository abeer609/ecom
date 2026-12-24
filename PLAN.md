# E-commerce app: architecture and implementation plan

Dec 24, 2026 · @Abeer Hasan

## Scope and decisions

Build a multi-seller shop in eight milestones: a Next.js app that owns authentication, and an Express API that owns all shop data. Confirm the decisions below before the agent starts.

| Role   | Can do                                                                              |
| ------ | ----------------------------------------------------------------------------------- |
| Guest  | Search and view products, register, log in                                          |
| User   | Manage a cart, pay, view own order history                                          |
| Seller | Everything a user can, plus manage own products and approve and complete own orders |
| Admin  | View users, change roles, block users, view all orders, payments and stats          |

| Question your requirements leave open     | Decision in this plan                                                                          |
| ----------------------------------------- | ---------------------------------------------------------------------------------------------- |
| How does someone become a seller?         | In registration form there will be a dropdown where use can choose their role(customer/seller) |
| Cart holds products from several sellers? | Allowed. One payment, one order per seller                                                     |
| Can guests keep a cart?                   | No, adding to cart requires login                                                              |
| Currency                                  | BDT only                                                                                       |
| Product images                            | Seller pastes image URLs. No file upload in v1                                                 |
| Categories                                | No categories for now                                                                          |
| When does stock go down?                  | When payment is confirmed                                                                      |
| Who receives the money?                   | The platform’s SSLCommerz account. Seller payouts happen outside the app                       |

**Not in v1:** refunds through the app, seller order rejection, payouts, coupons, reviews, shipping fees, email verification and password reset.

## Architecture and stack

Two deployable apps share one MongoDB database, and each collection has exactly one writer.

_Diagram: Express trusts tokens from Next.js and never sees the session cookie (system architecture: web app, API, database and outside services)_

- Browser
- Next.js web app (highlighted) · Pages and Better Auth · Issues JWTs, serves public keys
- Express API (highlighted) · Products, cart, orders, payments · Verifies JWTs and checks roles
- Google sign-in
- MongoDB (one database)
- SSLCommerz
- Browser → Next.js web app: session cookie
- Browser → Express API: Bearer JWT
- Express API → Next.js web app: fetches JWKS
- Next.js web app → MongoDB (one database): auth data
- Express API → MongoDB (one database): shop data
- Next.js web app → Google sign-in: OAuth
- Express API ↔ SSLCommerz: pay, validate

| Layer    | Choice                                                                                      |
| -------- | ------------------------------------------------------------------------------------------- |
| Web      | Next.js 16.5.x (16.5.3 or later), App Router, TypeScript, Tailwind CSS                      |
| API      | Express 5, TypeScript, Mongoose, Zod                                                        |
| Auth     | better-auth 1.7.x stable (not the 1.8 beta) with `admin` and `jwt` plugins, MongoDB adapter |
| Database | MongoDB Atlas, or a local single-node replica set (transactions need a replica set)         |
| Repo     | pnpm workspaces monorepo, current Node.js LTS                                               |
| Tests    | Vitest and Supertest for the API, Playwright for two or three key journeys                  |

```text
shop/
  apps/web/            Next.js: pages, auth config, API client
  apps/api/            Express
    src/modules/       products, cart, checkout, payments, orders, admin
    src/middleware/    requireAuth, requireRole, validate, errors
    src/models/        Product, Cart, Order, Payment
  packages/shared/     Zod schemas, types, roles, order and payment statuses
  AGENTS.md            rules for the coding agent
  PLAN.md              this plan, exported as Markdown
```

Environment variables:

| App | Variables                                                                                                                 |
| --- | ------------------------------------------------------------------------------------------------------------------------- |
| web | `BETTER_AUTH_URL`, `BETTER_AUTH_SECRET`, `MONGODB_URI`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `NEXT_PUBLIC_API_URL` |
| api | `MONGODB_URI`, `WEB_URL`, `API_PUBLIC_URL`, `SSLCZ_STORE_ID`, `SSLCZ_STORE_PASSWORD`, `SSLCZ_IS_LIVE`                     |

## Authentication and authorization

Better Auth runs only inside Next.js. Express verifies a short-lived JWT, then reads the user’s current role and ban status from MongoDB.

1. The user signs in with email or Google and gets a session cookie from Next.js.
2. The web app calls `authClient.token()` for a JWT (server code uses `auth.api.getToken`).
3. It calls Express with `Authorization: Bearer <token>`.
4. Express verifies the signature against `/api/auth/jwks`, plus issuer and audience.
5. Express loads the user by `sub`, rejects banned users, and applies the role from the database.

```ts
// apps/web/lib/auth.ts (ac and roles come from packages/shared)
export const auth = betterAuth({
  database: mongodbAdapter(db, { client }),
  emailAndPassword: { enabled: true },
  socialProviders: { google: { clientId, clientSecret } },
  plugins: [
    admin({ ac, roles, defaultRole: "user" }), // roles: user, seller, admin
    jwt({
      jwt: {
        expirationTime: "15m",
        definePayload: ({ user }) => ({ id: user.id, role: user.role }),
      },
    }),
  ],
});
```

Rules the agent must follow:

- **Do not trust the token’s role alone.** A JWT stays valid after a ban or role change, so step 5 is required.
- **Limit the payload.** By default the [JWT plugin](https://better-auth.com/docs/plugins/jwt) puts the whole user object in the token.
- **Define `seller` as a real role** with access control, on both the server and client [admin plugins](https://better-auth.com/docs/plugins/admin).
- **No bearer plugin is needed.** The web app gets the token using its session cookie.
- **Keep the JWT in memory,** not `localStorage`. Fetch a new one after a 401.
- **User management stays in Next.js.** Use `authClient.admin.listUsers`, `setRole`, `banUser` and `unbanUser`. A ban also ends the user’s sessions.
- **Block self-harm to the admin account:** a server hook rejects an admin changing their own role or banning themselves.
- **Create the first admin from the CLI:** `npx auth@latest create-admin --email you@example.com --name Admin --role admin`.
- **Google redirect URI:** `<BETTER_AUTH_URL>/api/auth/callback/google`.

## Data model

Your four collections are enough. Better Auth adds its own (`user`, `session`, `account`, `verification`, `jwks`), which only Next.js writes. All money is stored as whole paisa to avoid rounding errors.

```ts
Product {
  sellerId, title, description, images: string[],
  price: number,          // paisa, > 0
  stock: number,          // integer, >= 0
  isDeleted: boolean,     // soft delete, so old orders keep their link
  createdAt, updatedAt
}
// indexes: text(title, description); (category, price); (sellerId, createdAt)

Cart {
  userId,                 // unique: one cart per user
  items: [{ productId, quantity }],   // no prices; read them live
  updatedAt
}

Order {                   // one per seller per checkout
  userId, sellerId, paymentId,
  items: [{ productId, title, image, price, quantity }],  // snapshot
  subtotal,
  shippingAddress: { name, phone, address, city, postcode, country },
  status: "pending_payment" | "paid" | "approved" | "completed" | "cancelled",
  statusHistory: [{ status, at, by }],
  createdAt, updatedAt
}
// indexes: (userId, createdAt); (sellerId, status, createdAt); (paymentId)

Payment {                 // one per checkout, covers all its orders
  userId,
  tranId,                 // unique, max 30 characters
  amount, currency: "BDT",
  status: "pending" | "paid" | "failed" | "cancelled",
  valId, bankTranId, cardType, riskLevel,
  needsReview: boolean, reviewReason,
  gatewayResponse,        // raw validation response, admin only
  paidAt, createdAt
}
// indexes: tranId (unique); (status, createdAt)
```

## Order and payment flow

An order becomes paid only after Express confirms the transaction with SSLCommerz, whatever the callback says.

_Diagram: Only a server-side validation can mark an order paid (checkout to fulfilment: 5 steps, 2 payment outcomes)_

- 1\. Checkout · Check stock, create a pending payment and one order per seller
- 2\. Create SSLCommerz session · Send tran_id and amount, redirect the browser to the gateway
- 3\. Customer pays on SSLCommerz · Result returns to Express by browser redirect and by IPN
- 4\. Validate with SSLCommerz (highlighted) · Call the Order Validation API; match tran_id, amount and currency
- Valid and matching · Payment and orders become paid · Stock goes down, bought items leave the cart
- Failed or cancelled · Payment marked failed or cancelled · Orders cancelled, stock and cart untouched
- 5\. Seller fulfils the order · paid, then approved, then completed
- 1\. Checkout → 2. Create SSLCommerz session
- 2\. Create SSLCommerz session → 3. Customer pays on SSLCommerz
- 3\. Customer pays on SSLCommerz → 4. Validate with SSLCommerz
- Valid and matching → 5. Seller fulfils the order
- 4\. Validate with SSLCommerz → Valid and matching, Failed or cancelled

The same flow as steps:

1. **Checkout:** check stock, create a `pending` payment and one `pending_payment` order per seller.
2. **Session:** send `tran_id` and amount to SSLCommerz, then redirect the browser to the gateway.
3. **Return:** the result reaches Express by browser redirect and by IPN.
4. **Validate:** call the Order Validation API and match the values.
5. **Valid:** payment and orders become `paid`, stock goes down, bought items leave the cart.
6. **Failed or cancelled:** mark the payment so, cancel its orders, leave stock and cart alone.
7. **Fulfil:** the seller moves each order from `paid` to `approved` to `completed`.

Rules for the payment code:

- **One function, `confirmPayment`,** serves both the success redirect and the IPN. It is safe to run twice: it changes a payment only if it is not already `paid`, inside a transaction.
- **Accept only `VALID` or `VALIDATED`.** Compare `tran_id`, `currency_type` and `currency_amount` with the stored payment ([validation API](https://sandbox-gw.sslcommerz.com/doc/v4/order-validation.html)).
- **Callbacks are public routes** that take form-encoded POSTs. The browser ones answer with a 303 redirect to `/payment/result?tran_id=...` on the web app. Do not expect a cookie or JWT on them.
- **A forged fail or cancel call must not cause damage.** These routes change only `pending` payments, and a later valid confirmation still wins.
- **High risk (`risk_level` 1):** mark it paid, set `needsReview`, and block seller approval until an admin clears it.
- **Stock runs out before confirmation:** reduce stock only if enough remains. Otherwise cancel that seller’s order and flag the payment “refund due” for a manual refund.
- **Checkout total** must be between 10 and 500,000 BDT ([gateway limits](https://developer.sslcommerz.com/doc/v4/)). Calculate it on the server from database prices.
- **Local testing:** IPN cannot reach `localhost`. Use a tunnel such as ngrok or cloudflared and set `API_PUBLIC_URL`.

## API and pages

Express serves everything under `/api`. Every input is validated with Zod, and every ownership check happens on the server.

| Access          | Endpoint                                                        | Purpose                                                |
| --------------- | --------------------------------------------------------------- | ------------------------------------------------------ |
| Public          | `GET /products`                                                 | Search: `q`, `category`, `min`, `max`, `sort`, `page`  |
| Public          | `GET /products/:id`                                             | Product detail                                         |
| Logged in       | `GET /cart`                                                     | Cart with live prices and stock                        |
| Logged in       | `PUT`, `DELETE /cart/items/:productId`                          | Set quantity or remove                                 |
| Logged in       | `POST /checkout`                                                | Takes address, returns gateway URL                     |
| SSLCommerz      | `POST /payments/sslcommerz/success`, `/fail`, `/cancel`, `/ipn` | Gateway callbacks                                      |
| Logged in (own) | `GET /orders`, `GET /orders/:id`                                | Order history and detail                               |
| Logged in (own) | `GET /payments/:tranId`                                         | Payment result page                                    |
| Seller          | `GET`, `POST /seller/products`                                  | List and add own products                              |
| Seller          | `PATCH`, `DELETE /seller/products/:id`                          | Update and soft delete                                 |
| Seller          | `GET /seller/orders`                                            | Own paid orders and later states                       |
| Seller          | `PATCH /seller/orders/:id/status`                               | `paid` to `approved` to `completed` only               |
| Admin           | `GET /admin/orders`, `GET /admin/payments`                      | Paginated, filter by status                            |
| Admin           | `PATCH /admin/payments/:id/review`                              | Clear a high-risk or refund flag                       |
| Admin           | `GET /admin/stats`                                              | Revenue, orders by status, users by role, top products |

Errors use one shape: `{ "error": { "code", "message" } }`. Search uses a MongoDB text index, which matches whole words, not partial ones.

| Area   | Pages                                                                                      |
| ------ | ------------------------------------------------------------------------------------------ |
| Public | `/`, `/products`, `/products/[id]`, `/login`, `/register`                                  |
| Buyer  | `/cart`, `/checkout`, `/payment/result`, `/orders`, `/orders/[id]`                         |
| Seller | `/seller/products`, `/seller/products/new`, `/seller/products/[id]/edit`, `/seller/orders` |
| Admin  | `/admin` (stats), `/admin/users`, `/admin/orders`, `/admin/payments`                       |

Products of a banned seller are hidden from search and cannot be bought.

## Milestones and acceptance criteria

Run the milestones in order, one branch each. Merge only when every box is ticked and you have tried it yourself.

| #   | Milestone                        | You can demo                           | Status      |
| --- | -------------------------------- | -------------------------------------- | ----------- |
| M1  | Foundation                       | Both apps start and reach the database | Done        |
| M2  | Authentication and roles         | Email and Google login                 | In progress |
| M3  | API security and seller products | A seller manages products              | Done        |
| M4  | Search and cart                  | A buyer finds items and fills a cart   | Not started |
| M5  | Checkout and SSLCommerz          | A sandbox payment succeeds             | Not started |
| M6  | Order history and fulfilment     | An order goes from paid to completed   | Not started |
| M7  | Admin                            | Users, roles, blocks and stats         | Not started |
| M8  | Hardening and deployment         | The live site works end to end         | Not started |

### M1: Foundation

Goal: a clean monorepo the later milestones can build on.

- [x] `pnpm dev` starts web and API; `GET /api/health` reports the database connected
- [x] `pnpm lint`, `typecheck` and `test` pass
- [x] Missing environment variables stop startup with a clear message; `.env.example` exists
- [x] Shared roles, statuses and Zod schemas live in `packages/shared`

### M2: Authentication and roles

Goal: Better Auth works with email, Google, `admin` and `jwt`.

- [ ] A new user registers both ways and has role `user`
- [ ] Google sign-in with an already registered email creates no second user; the behaviour is written down
- [x] The CLI creates the first admin
- [x] The JWT contains only the intended claims and expires in 15 minutes

### M3: API security and seller products

Goal: Express trusts only valid tokens, and sellers manage their own products.

- [x] Tests return 401 for no, bad or expired token, and 403 for wrong role or banned user
- [x] A role change takes effect on the next API request
- [x] Seller A gets 404 when editing Seller B’s product
- [x] Seller can add, edit and delete from the UI; invalid input is rejected

### M4: Search and cart

Goal: buyers can find products and build a cart. A seed script adds sellers and products.

- [ ] Search, category, price filter and pagination work together
- [ ] Deleted products and banned sellers’ products never appear
- [ ] Cart survives logout and login, and quantity cannot exceed stock

### M5: Checkout and SSLCommerz

Goal: sandbox payments update orders correctly.

- [ ] A two-seller cart creates one payment and two orders
- [ ] Success, fail and cancel each end in the right states
- [ ] Running the same confirmation twice, or at the same moment, lowers stock once
- [ ] Tests reject a wrong amount, wrong currency, unknown `val_id` and a forged success POST
- [ ] IPN alone completes a payment when the browser is closed

### M6: Order history and fulfilment

Goal: buyers follow orders and sellers fulfil them.

- [ ] A buyer sees only their own orders, with the status of each
- [ ] A seller sees only their own paid or later orders
- [ ] Skipping a status, such as `paid` to `completed`, returns 409
- [ ] Held high-risk orders cannot be approved

### M7: Admin

Goal: the admin controls users and sees the business.

- [ ] Admin lists, searches, changes roles, blocks and unblocks users
- [ ] A blocked user cannot sign in, and their old token gets 403
- [ ] Admin cannot block or demote themselves
- [ ] Orders, payments and stats match the seeded data; revenue counts only paid payments

### M8: Hardening and deployment

Goal: safe to show to real users in sandbox mode.

- [ ] CORS allows only the web app; Helmet, body limits and rate limits are on
- [ ] No secrets in the repo or in logs
- [ ] Playwright covers register, buy and fulfil
- [ ] Web on Vercel, API on a Node host, database on Atlas, with production callback and redirect URLs
- [ ] README lets a new developer run the project

## Managing the coding agent

Give the agent one milestone at a time, and ask for a plan before it writes code.

You set these up first, because the agent cannot:

- [ ] MongoDB Atlas cluster (or a local replica set)
- [ ] [SSLCommerz sandbox](https://developer.sslcommerz.com/registration/) store ID and password
- [ ] Google OAuth client ID and secret
- [ ] A tunnel tool for IPN testing

Save this as `AGENTS.md` in the repo root, or under whatever file name your agent reads:

```markdown
# Rules

- Follow PLAN.md. If it is wrong or unclear, stop and ask. Do not redesign silently.
- Work only on the current milestone. No extra features.
- Read the current official docs for Next.js, Express 5, better-auth and
  SSLCommerz before using their APIs. Do not rely on memory.
- Next.js 16 uses proxy.ts, not middleware.ts. A redirect there is not authorization.
- Only apps/web writes better-auth collections.
- Money is integer paisa. Convert only at the gateway and in the UI.
- Take user id and role from the verified request, never from the body.
- Never commit secrets. Never disable a test to make it pass.
- Before saying "done": run lint, typecheck and tests, and show the output.
- Keep PROGRESS.md: what is done, what is left, decisions taken.
```

Prompt for each milestone:

```text
Read PLAN.md, AGENTS.md and PROGRESS.md. Implement milestone M<n> only,
on branch m<n>-<name>. First list the files you will change and your open
questions, then wait for my approval. When finished, show each acceptance
criterion with the test or manual step that proves it.
```

Your review before merging:

- [ ] You ran the demo in the tracker yourself
- [ ] Tests exist for the failure cases, not only the success path
- [ ] A fresh agent session reviewed the diff against this plan
- [ ] For M3, M5 and M7, you read the permission and payment code line by line
