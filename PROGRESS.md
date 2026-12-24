# Progress

## Milestones

| # | Milestone | Status |
| --- | --- | --- |
| M1 | Foundation | Done |
| M2 | Authentication and roles | In progress (manual Google sign-in check pending) |
| M3 | API security and seller products | Done |
| M4 | Search and cart | Done |
| M5 | Checkout and SSLCommerz | Done |
| M6 | Order history and fulfilment | Done |
| M7 | Admin | Done |
| M8 | Hardening and deployment | Done |

## Decisions

- Restructured the workspace into a pnpm monorepo: `apps/web` (Next.js), `apps/api` (Express), `packages/shared`.
- Removed the nested `ecom-frontend/.git` history and initialized a single root git repository.
- Shared package compiles to `packages/shared/dist` via `pnpm --filter @ecom/shared build`;
  web and API consume the compiled JS exports, and root scripts/Vercel install commands build it
  first.
- API env names aligned to PLAN.md (`WEB_URL`, `API_PUBLIC_URL`, `SSLCZ_*`).
- `mongodb` pinned to v7 in `apps/web` to satisfy the better-auth mongo adapter peer range.
- pnpm 12 requires `allowBuilds` in `pnpm-workspace.yaml` for esbuild.
- M2: access control roles (`user`, `seller`, `admin`) live in `packages/shared/src/access.ts`
  and are passed to both the server and client admin plugins.
- M2: JWT payload is limited to `{ id, role }` (plus standard `sub`, `iat`, `exp`, `iss`, `aud`);
  expiry is 15 minutes.
- M2: admins cannot change their own role or ban themselves; enforced by a server `hooks.before`
  guard on `/admin/set-role` and `/admin/ban-user`.
- M2: `authClient` uses the browser origin instead of `BETTER_AUTH_URL` (a server-only env var).
- M2: auth pages (`/login`, `/register`) use shadcn UI components.
- UI: root layout shows a sticky navbar (`apps/web/components/layout/navbar.tsx`) built with
  shadcn Button and DropdownMenu. Signed out it links to `/login` and `/register`; signed in it
  shows initials, name, a menu with email + role label, and Sign out.
- Models: `Product`, `Cart`, `Order`, `Payment` live in `apps/api/src/models` per PLAN.md, with
  the planned indexes. User references (`sellerId`, `userId`) are `ObjectId` refs to `User`;
  Better Auth stores `user._id` as an ObjectId and the JWT `sub` is its string form.
- Models: the `User` read model reads Better Auth's `user` collection (default ObjectId `_id`,
  `role` defaults to `user`). `Payment.gatewayResponse` is `select: false` so it is only loaded
  when explicitly requested (admin only).
- M3: Express verifies Bearer JWTs with `jose` against `${WEB_URL}/api/auth/jwks` (issuer and
  audience are `WEB_URL`), then loads the user by `sub` from MongoDB on every request. Role and
  ban status come from the database, not the token; expired bans are treated as not banned.
- M3: Errors use `{ error: { code, message } }` with `UNAUTHORIZED`, `FORBIDDEN`, `NOT_FOUND`,
  `VALIDATION_ERROR` and `INTERNAL_ERROR`.
- M3: Seller product endpoints are `GET/POST /api/seller/products` and
  `PATCH/DELETE /api/seller/products/:id`. `sellerId` always comes from `req.user.id`, delete is
  a soft delete (`isDeleted`), and an ownership mismatch returns 404. Responses expose `id` and
  `sellerId` as strings.
- M3: `productUpdateSchema` is built from the base product fields without the create-only
  `images` default, so a PATCH that omits images does not wipe them.
- M3: `apps/web/lib/api.ts` fetches a JWT via `authClient.token()` per request (kept in memory),
  retries once on 401, and surfaces API errors. Seller pages guard on session role `seller`; the
  navbar shows a "My products" link for sellers.
- M3: the edit page wraps `await params` in Suspense to satisfy Next 16 Cache Components.
- M2: registration has a role dropdown (shadcn `Select`): Customer (`user`) or Seller (`seller`).
  This supersedes "an admin changes their role" as the only way to become a seller.
- M2: the client sends `signupRole` (never `role`, which Better Auth rejects because the admin
  plugin defines `role` as input:false). A `databaseHooks.user.create.before` hook only accepts
  `user` or `seller` from `/sign-up/email`; `admin` and unknown values fall back to the default
  `user` role.
- M2: Google registration passes the same selection as `additionalData.signupRole` in the OAuth
  state; the create hook reads it on `/callback/:id` and applies the same user/seller allow-list.

- M4: Public product endpoints are `GET /api/products` and `GET /api/products/:id`.
  `q` uses the MongoDB text index (whole words), `category` is an exact match, `min`/`max`
  are integer paisa, `sort` is `newest` (default), `price_asc` or `price_desc`, and pages
  are 12 products. Deleted products and banned sellers are excluded; expired bans are treated
  as active. List responses are `{ products, page, pageSize, total, totalPages }`.
- M4: Cart endpoints are `GET /api/cart`, `PUT /api/cart/items/:productId` and
  `DELETE /api/cart/items/:productId`, all requiring a verified JWT. Responses return live
  prices and stock (`{ items, subtotal, itemCount }`); deleted or banned-seller products are
  omitted. Quantity above stock returns 400 `VALIDATION_ERROR`, DELETE is idempotent 204, and
  the cart is stored per user so it survives logout/login.
- M4: `pnpm seed` runs `apps/api/src/scripts/seed.ts`. It creates seed sellers through the
  Better Auth HTTP endpoints (so apps/web remains the only writer of auth collections), then
  upserts products via Mongoose. Seed accounts: `seed-seller-1@example.com` and
  `seed-seller-2@example.com`; password defaults to `Password123!` and can be overridden with
  `SEED_PASSWORD`.
- M4: Web pages are `/products` (filters in URL under Suspense), `/products/[id]` (detail +
  add to cart), and `/cart` (login required). The navbar links to Products and, when signed
  in, Cart. Public reads use `publicApiFetch`; authenticated calls use `apiFetch`.

- M5: SSLCommerz is called over REST from `apps/api/src/services/sslcommerz.ts`:
  session create `POST {sandbox|securepay}/gwprocess/v4/api.php` (form-encoded) and
  validation `GET .../validator/api/validationserverAPI.php?val_id=...&v=1&format=json`.
  Paisa is converted to BDT only at this gateway boundary.
- M5: `POST /api/checkout` requires auth, re-checks the cart against live products, stock,
  and seller ban status, enforces a total between 10 and 500,000 BDT, creates one pending
  `Payment` and one `pending_payment` `Order` per seller in a transaction, then requests a
  gateway session. If session creation fails, the payment is failed and orders cancelled
  (502 `PAYMENT_GATEWAY_ERROR`).
- M5: `POST /api/payments/sslcommerz/success|fail|cancel` are public form-encoded callbacks
  that answer 303 to `${WEB_URL}/payment/result?tran_id=...`; `/ipn` answers JSON. Browser
  callbacks never mark a payment paid without `confirmPayment` validating the `val_id` with
  SSLCommerz (`VALID`/`VALIDATED`, matching `tran_id`, `currency_type` BDT, and
  `currency_amount` in paisa).
- M5: `confirmPayment` is idempotent and safe under concurrent success + IPN: it guards on
  `payment.status !== "paid"` inside a transaction, retries on write conflict, decrements
  stock only once, removes purchased items from the cart, and records `valId`, `bankTranId`,
  `cardType`, `riskLevel`, `paidAt`, and the raw `gatewayResponse` (hidden by default).
  `risk_level` 1 sets `needsReview`/`high_risk`; a seller order that cannot be fulfilled
  due to stock (or a banned seller) is cancelled and the payment is flagged `refund_due`.
  Fail/cancel callbacks only change `pending` payments, and a later valid confirmation wins.
- M5: `GET /api/payments/:tranId` is owner-only (404 otherwise) and returns the payment and
  order summaries without `gatewayResponse`.
- M5: Web adds `/checkout` (address form, order summary, redirects to the gateway URL) and
  `/payment/result` (payment and order status); the cart page links to checkout.
- M5: Real IPN requires a public tunnel in `API_PUBLIC_URL` (ngrok tested). The sandbox
  testbox did not deliver an automatic IPN to the tunnel within the test window, so the real
  `tran_id`/`val_id` from SSLCommerz's transaction query was delivered through the tunnel to
  verify the IPN path end to end.

- M6: `GET /api/orders` and `GET /api/orders/:id` are buyer-owned (other users get 404)
  and return items, shipping address, status history, and a payment summary without
  `gatewayResponse`. `GET /api/seller/orders` returns only the seller's own orders whose
  status is `paid`, `approved`, or `completed`, with the payment summary.
- M6: `PATCH /api/seller/orders/:id/status` accepts only `{ status: "approved" | "completed" }`.
  Transitions are strictly `paid -> approved -> completed`; skipping or repeating a status
  returns 409 `INVALID_STATUS_TRANSITION`. Approval is blocked while the order's payment has
  `needsReview` (409 `PAYMENT_UNDER_REVIEW`). Each transition appends
  `{ status, at, by: sellerId }` to the order's status history. Ownership mismatch and unknown
  ids return 404.
- M6: Web adds `/orders` and `/orders/[id]` for buyers and `/seller/orders` for sellers; the
  navbar shows Orders for signed-in users and Seller orders for sellers. The seller UI shows
  a review notice and disables approval for held payments.

- M7: Admin API endpoints are all under `/api/admin` with `requireAuth` + `requireRole("admin")`:
  `GET /api/admin/orders` and `GET /api/admin/payments` (page size 20, optional `status`
  filter), `PATCH /api/admin/payments/:id/review`, and `GET /api/admin/stats`. Admin orders
  include buyer/seller summaries and a payment summary; admin payments include the buyer and
  the raw `gatewayResponse` (admin-only field). Review clears `needsReview` and unsets
  `reviewReason`.
- M7: Stats return `revenue` (sum of `amount` where payment status is `paid` only),
  `currency: "BDT"`, `ordersByStatus` (all order statuses, zeros included), `usersByRole`
  (user/seller/admin), and `topProducts` from paid/approved/completed order items, sorted by
  quantity then revenue, limit 5.
- M7: User management stays in Next.js via `authClient.admin.listUsers`, `setRole`,
  `banUser`, and `unbanUser`; `/admin/users` paginates 20 users, searches by email or name,
  changes roles, blocks/unblocks, and disables self role/ban controls. `banUser` deletes the
  user's sessions; sign-in returns 403 `BANNED_USER`, and an old Bearer token gets 403 from
  Express because `requireAuth` reloads the user's ban state on every request. The existing
  server hook rejects self role changes and self bans with 400 `SELF_ADMIN_MUTATION_NOT_ALLOWED`.
- M7: Web adds `/admin` (stats), `/admin/users`, `/admin/orders`, and `/admin/payments`, an
  admin sub-nav, a generic role guard (`useRoleGuard`) shared by seller/admin guards, and an
  Admin navbar link.

- M8: Express hardening: Helmet (with `Cross-Origin-Resource-Policy: cross-origin`), CORS
  that allows only `WEB_URL` (or requests with no Origin), 100kb JSON/form body limits
  (413 `PAYLOAD_TOO_LARGE`), and express-rate-limit at 300 requests / 15 minutes per IP on
  `/api` plus 120 / 15 minutes on `/api/checkout`, `/api/payments`, and `/api/admin`.
  Rate-limit errors use `{ error: { code: "RATE_LIMITED", message } }`. The limiter uses the
  in-memory store per API instance; a shared store is needed if running multiple API instances.
  In `NODE_ENV=production` Express trusts one proxy hop for client IP keying. Unexpected error
  logs only print `Name: message`, not raw objects.
- M8: `tsx` moved to API runtime dependencies so the API can run on a Node host with
  `pnpm --filter @ecom/api start`; `apps/web/vercel.json` declares Next.js; `.env` files are
  ignored and web `.env.example` is now tracked. `README.md` documents setup, env vars,
  seeding, admin CLI, tests, Playwright, security, and deployment including production
  callback/redirect URLs.
- M8: Playwright config starts/reuses the API and web servers with `reuseExistingServer`
  outside CI; `e2e/journey.spec.ts` registers a buyer, buys “The Pragmatic Programmer”
  through the real SSLCommerz sandbox card/OTP flow, then has the seller approve and complete
  the order. It requires `pnpm seed` and sandbox network access.

- Landing page: `/` shows a “Featured products” grid with the first 6 newest public products
  (from `GET /api/products?sort=newest&page=1`), with loading, error, and empty states plus a
  “View all” link to `/products`.
- Landing page hero copy and its two buttons were removed; product cards have no “View details”
  footer button (the image and title still link to the product page).
- Seed data: 24 products (12 Tech Hub, 12 Book Nook) with product images collected from Daraz
  search pages and served from `img.drz.lazcdn.com` (400×400 variants); prices are Daraz BDT
  listings converted to integer paisa. Old placeholder seed rows are deleted on reseed, and the
  Playwright journey now buys “IELTS Official 10 to 20 Academic Book” (Book Nook).
- Vercel API deployment: `apps/api/src/index.ts` default-exports the Express app for Vercel’s
  Express runtime, with a lazy cached MongoDB connection middleware; local/other Node hosts use
  `apps/api/src/server.ts` (`pnpm --filter @ecom/api start`). `src/app.ts` was renamed to
  `src/create-app.ts` so Vercel’s entry detection picks `src/index.ts`. Express compilation
  emits TS files in place, so API relative imports use explicit `.js` extensions and the shared
  package is compiled to `dist` before use.
- Actual Vercel deployment (sandbox): project `ecom-shop-web` (root `apps/web`, framework
  Next.js) at `https://ecom-shop-web.vercel.app`, and `ecom-shop-api` (root `apps/api`,
  framework Express) at `https://ecom-shop-api.vercel.app`. Both projects run
  `pnpm install --frozen-lockfile && pnpm --filter @ecom/shared build` as the install command,
  have production env vars set, and `SSLCZ_IS_LIVE=false` keeps SSLCommerz in sandbox mode.
  `.vercelignore` keeps local `.env` files out of uploads.
- Production URLs wired: web `BETTER_AUTH_URL` = `https://ecom-shop-web.vercel.app`, API
  `WEB_URL` = web URL and `API_PUBLIC_URL` = `https://ecom-shop-api.vercel.app`, web
  `NEXT_PUBLIC_API_URL` = API URL. Google OAuth still needs the redirect URI
  `https://ecom-shop-web.vercel.app/api/auth/callback/google` added in Google Cloud.

## Google sign-in with an already registered email

Behaviour in Better Auth 1.7.32 (checked against the installed source):

- Better Auth looks up an existing user by email before creating a user, so a second user is
  never created for the same email.
- Email/password users are created with `emailVerified: false` (email verification is out of v1 scope).
- Account linking is enabled and `google` is a trusted provider, but
  `account.accountLinking.requireLocalEmailVerified` defaults to `true`. Implicit linking
  therefore refuses when the local user's email is unverified.
- Result: Google sign-in with an email that already exists as an unverified email/password
  user redirects to `/login?error=account_not_linked`. The login page shows a message asking
  the user to sign in with their password. No duplicate user is created.
- If the existing local user's email were verified, Better Auth would link the Google account to
  that existing user (still no duplicate).
- If Google is used first, the Google user has `emailVerified: true`; a later email/password
  sign-up with the same email is rejected with `USER_ALREADY_EXISTS`.

## M1 verification

- `pnpm dev` starts web (3000) and API (4000).
- `GET /api/health` -> `{"status":"ok","db":"connected"}` (HTTP 200).
- `pnpm lint`, `pnpm typecheck`, `pnpm test` pass (shared 4 tests, api 6 tests).

## M2 verification

- Email registration: `POST /api/auth/sign-up/email` -> user has role `user`.
- Admin CLI: `npx auth@latest create-admin --email admin@example.com --name Admin --role admin`
  -> user has role `admin`.
- JWT: `/api/auth/token` payload is `{ iat, id, role, sub, exp, iss, aud }`, `exp - iat = 900s`.
- JWKS: `/api/auth/jwks` returns an EdDSA key.
- Google start: `POST /api/auth/sign-in/social` returns an accounts.google.com URL with
  `redirect_uri=http://localhost:3000/api/auth/callback/google`.
- Self-harm guard: admin set-role / ban-user on self -> 400 `SELF_ADMIN_MUTATION_NOT_ALLOWED`.
- Role enforcement: normal user admin list-users -> 403 `YOU_ARE_NOT_ALLOWED_TO_LIST_USERS`.
- Role dropdown: `signupRole=seller` -> role `seller`; `signupRole=admin` -> role `user`;
  `signupRole=user` and no field -> role `user`.
- `GET /register` renders "Register as" / Customer; Google start with
  `additionalData.signupRole` returns a valid accounts.google.com URL.
- Navbar (browser check): signed out shows Sign in / Create account; signed in as a seller
  shows initials + name, menu with Seller label/email, and Sign out returns to signed-out state.
- Models: `apps/api/test/models.test.ts` (13 tests) covers validation defaults, invalid values,
  planned indexes, ObjectId user refs, and `gatewayResponse` hidden by default.
- `pnpm lint`, `pnpm typecheck`, `pnpm test` pass (shared 8 tests, api 19 tests, web 10 tests);
  `next build` passes.
- Manual: complete a Google sign-in in a browser to tick the remaining M2 boxes.

## M3 verification

- `apps/api/test/seller-products.test.ts` (11 tests): 401 for missing, malformed, expired,
  wrong-key, wrong-issuer and unknown-user tokens; 403 for wrong role and banned sellers; role
  change applies on the next request; expired ban is allowed; create/list/update/soft-delete;
  Seller A gets 404 on Seller B's product; invalid input rejected; partial PATCH keeps images.
- Browser: seller sign-in -> My products -> create (BDT 12.50 stored as 1250 paisa) -> edit
  (BDT 15.00, stock 4) -> delete (soft-deleted in MongoDB). Buyer visiting `/seller/products`
  is redirected to `/` and has no "My products" link.
- `pnpm lint`, `pnpm typecheck`, `pnpm test` pass (shared 9 tests, api 30 tests, web 10 tests);
  `next build` passes.

## M4 verification

- `apps/api/test/m4-products.test.ts` (7 tests): excludes deleted products and banned sellers
  (keeps expired bans); whole-word search in title/description; category + price range and
  invalid query rejection; price sorting; pagination (13 products, page size 12); combined
  search/category/price/pagination; product detail hides deleted/banned products.
- `apps/api/test/m4-cart.test.ts` (8 tests): auth required; empty cart; add/update quantity and
  live price/stock; rejects quantity above stock (and invalid quantities/products); two-seller
  cart and live price/stock updates; idempotent delete and stale deleted/banned items omitted;
  cart persists across tokens and is isolated per user; sellers can use a cart.
- Seed: `pnpm seed` created 2 sellers and 6 products; `GET /api/products` returned all 6 and
  `?q=clean&category=books` returned Clean Code.
- Browser: `/products` shows seeded products; search + category (`clean` + `books`) and price
  range + price sort work; product detail shows sign-in prompt when signed out; registered a
  buyer, added 2 items, cart page showed live subtotal, quantity updated, native max blocks
  quantity above stock; cart survived sign out and sign in; remove emptied the cart; signed-out
  `/cart` redirected to `/login`.
- `pnpm lint`, `pnpm typecheck`, `pnpm test` pass (shared 11 tests, api 45 tests, web 10 tests);
  `next build` passes.

## M5 verification

- `apps/api/test/m5-payments.test.ts` (12 tests): checkout auth/validation/limits; two-seller
  cart creates one payment and two orders; gateway session failure; success validation,
  stock/cart/idempotency; IPN alone; concurrent success + IPN lowers stock once; fail/cancel
  and later valid confirmation wins; wrong amount/currency/tran, unknown `val_id`, forged
  success and missing fields rejected; high-risk `needsReview`; short-stock order cancelled
  with `refund_due`; owner-only payment details hide `gatewayResponse`.
- Real sandbox browser: checkout → SSLCommerz sandbox test card (`4111 1111 1111 1111`,
  `12/30`, CVC `123`) → OTP → success redirect; result page showed Payment successful;
  MongoDB showed payment paid with `valId`, VISA-City Bank, risk 0, stored gateway response,
  order paid, stock 6→5, cart cleared.
- Real IPN: second sandbox payment with `API_PUBLIC_URL` on ngrok; the browser success
  callback was blocked (410) and the real `tran_id`/`val_id` from SSLCommerz's transaction
  query was POSTed through the tunnel; API answered `{ ok: true, status: "paid" }`, payment
  and order became paid, stock 5→4, cart cleared, and the result page showed Payment
  successful.
- `pnpm lint`, `pnpm typecheck`, `pnpm test` pass (shared 11 tests, api 57 tests, web 10
  tests); `next build` passes.

## M6 verification

- `apps/api/test/m6-orders.test.ts` (5 tests): buyer lists/detail are owner-only with all
  statuses and payment summary; seller list is only own paid/approved/completed orders with
  payment summary; paid → approved → completed records history; invalid body/auth/ownership;
  409 for skipping or repeating statuses; held high-risk and refund-due orders cannot be
  approved until review is cleared.
- Browser: buyer `/orders` listed the sandbox orders with statuses and opened `/orders/[id]`
  with items, address, status history, and payment summary. Seller Book Nook signed in, saw
  only its paid orders, approved order AFF2B1 (paid → approved) and marked it completed; the
  buyer then saw Completed. A real sandbox "Success with risk" payment produced order A88583
  with `needsReview`/`high_risk`; the payment result showed the review notice, the seller UI
  showed the review alert with the Approve button disabled, and the buyer list showed
  "Payment is under review."
  (Note: seller2/buyer accounts are the seeded seller and `m4-buyer@example.com` test data.)
- `pnpm lint`, `pnpm typecheck`, `pnpm test` pass (shared 12 tests, api 62 tests, web 10
  tests); `next build` passes.

## M7 verification

- `apps/api/test/m7-admin.test.ts` (6 tests): admin-only access to orders/payments/stats/
  review (401/403/200); old token 403 after ban and 200 after unban; admin orders pagination
  + status filter + buyer/seller/payment summaries; admin payments pagination + status
  filter + buyer + raw gateway response; review clears flags and unblocks seller approval
  (including refund-due); stats fixture matches revenue (paid payments only), order status
  counts, role counts, and top products.
- Admin test account created with the Better Auth CLI:
  `npx auth@latest create-admin --email admin-m7@example.com --password ... --name "Admin M7" --role admin`.
- Browser: admin `/admin` stats showed revenue BDT 3,300.00, paid 2 / completed 1, users
  9 customer / 4 seller / 2 admin, top product The Pragmatic Programmer (3 sold); `/admin/users`
  listed users, searched by email, changed Role Test Customer → Seller, showed the admin's own
  role/Block controls disabled, and blocked then unblocked M4 Buyer. While blocked, the old
  Bearer token returned 403 and sign-in returned 403 `BANNED_USER`; after unblock both returned
  200. Direct self set-role and self ban calls returned 400 `SELF_ADMIN_MUTATION_NOT_ALLOWED`.
  `/admin/orders` listed buyer/seller summaries and filtered by Completed. `/admin/payments`
  showed the risky payment with `Risk: 1`, `Needs review: high_risk`, and gateway response;
  Clear review cleared the flag, after which Book Nook could approve the previously held order A88583.
- `pnpm lint`, `pnpm typecheck`, `pnpm test` pass (shared 13 tests, api 68 tests, web 10
  tests); `next build` passes.

## M8 verification

- `apps/api/test/hardening.test.ts` (3 tests): CORS allows only `WEB_URL` (no ACAO for
  another origin) and Helmet headers are present; bodies over 100kb return 413
  `PAYLOAD_TOO_LARGE`; 301st general request and 121st sensitive request return 429
  `RATE_LIMITED`.
- Secret hygiene: `git check-ignore` confirms both `apps/api/.env` and `apps/web/.env` are
  ignored; examples contain placeholders only; a tracked-file secret scan found only skill
  documentation examples; error logging is sanitized.
- Playwright: `pnpm seed` then `pnpm test:e2e` passed in Chromium: new buyer registration,
  add to cart, checkout, real SSLCommerz sandbox card/OTP payment, result page
  “Payment successful”, seller Book Nook approve → complete, buyer order shows Completed.
- README covers prerequisites, env files, install/run/seed, admin creation, tests, Playwright,
  API overview, security, and deployment (Vercel web and Vercel API, Atlas, production callbacks).
- Landing page browser check: `/` rendered the Featured products grid with the 6 newest of the
  24 seeded products (Daraz images loaded) and no hero copy or View details buttons.
- Vercel API entrypoint check: `pnpm --filter @ecom/api start` (`src/server.ts` importing
  `src/index.ts`) served `/api/health` (`db: connected`) and `/api/products` with the lazy
  cached DB connection; `pnpm lint`, `pnpm typecheck`, `pnpm test` (shared 13, api 71, web 10)
  and `pnpm test:e2e` pass.
- `pnpm --filter @ecom/web build` passes.
- Production deployment (Vercel): web `https://ecom-shop-web.vercel.app` resolves 200 and
  renders the 6 featured product cards with Daraz images loaded; API health
  `https://ecom-shop-api.vercel.app/api/health` returns `{"status":"ok","db":"connected"}`;
  `/api/products` returns 25 products; CORS allows only the web origin; web JWKS returns 200;
  unauthenticated `/api/cart` returns 401 with the error envelope; seller sign-in works and
  `/seller/orders` loads production orders with a verified JWT.
- Production Playwright journey with `E2E_BASE_URL=https://ecom-shop-web.vercel.app` passed:
  registration, add to cart, checkout, real SSLCommerz sandbox card/OTP payment (sandbox kept
  with `SSLCZ_IS_LIVE=false`), seller approval/completion, and buyer order Completed.
- Product detail page now shows a Related products section below the details, fetched from
  `/api/products?category=<category>&sort=newest&page=1`, excluding the current product and
  showing up to 4 cards with a “View all” link to the category-filtered products page.
  Verified on production: a `home` product rendered 3 related cards with matching categories
  and loaded images.
- Navbar cart icon shows an item-count badge (total quantity from `CartResponse.itemCount`),
  fetched on sign-in and updated via `cart:updated` events after add/update/remove and payment
  success. Verified on production: add → badge 1, update quantity to 2 → badge 2, remove →
  badge hidden.

## Left

- Add Google OAuth redirect URI `https://ecom-shop-web.vercel.app/api/auth/callback/google`
  in Google Cloud, then run the manual Google sign-in check for M2.
