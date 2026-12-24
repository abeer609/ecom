# Ecom — multi-seller shop

A multi-seller shop built as a pnpm monorepo:

- `apps/web` — Next.js 16 App Router, Tailwind, shadcn UI, Better Auth (sessions, JWTs, users).
- `apps/api` — Express 5, Mongoose, Zod; products, cart, checkout, SSLCommerz payments, orders, admin.
- `packages/shared` — roles, access control, statuses, Zod schemas shared by web and API.
- One MongoDB database. Better Auth collections are written only by `apps/web`; shop
  collections (`products`, `carts`, `orders`, `payments`) are written only by `apps/api`.

## Submission

- **Live client:** https://ecom-shop-web.vercel.app
- **Live server:** https://ecom-shop-api.vercel.app
- **Server health:** https://ecom-shop-api.vercel.app/api/health

### Test login details

| Role     | Email                       | Password       |
| -------- | --------------------------- | -------------- |
| Customer | `demo-buyer@example.com`    | `DemoPass123!` |
| Seller   | `seed-seller-2@example.com` | `Password123!` |
| Admin    | `demo-admin@example.com`    | `DemoPass123!` |

### Project topic and roles

Multi-seller e-commerce platform with Customer, Seller, and Admin roles — customers browse
products, manage cart, pay via SSLCommerz, and track orders; sellers manage products and fulfil
orders; admins manage users, review payments, and view platform stats.

### GitHub repository links

This project is a pnpm monorepo. Once pushed to GitHub, the client and server links are:

- **Client:** `https://github.com/abeer609/ecom/tree/main/apps/web`
- **Server:** `https://github.com/abeer609/ecom/tree/main/apps/api`

## Prerequisites

- Node.js LTS (tested on Node 26.8.2) and pnpm 12 (`packageManager: pnpm@12.30.1`).
- MongoDB Atlas or a local replica set. Payments use MongoDB transactions, so a standalone
  MongoDB is not enough.
- SSLCommerz sandbox store ID and password. The sandbox test card used in the demo is
  `4111 1111 1111 1111`, expiry `12/30`, CVC `123`; the OTP page accepts any OTP such as
  `123456`. “Success with risk” exercises the high-risk review flow.
- Optional: Google OAuth client ID/secret.
- Optional for local IPN testing: a public tunnel such as ngrok or cloudflared, because
  SSLCommerz cannot call `localhost`.

## Environment files

Copy the examples and fill in real values:

```bash
cp apps/web/.env.example apps/web/.env
cp apps/api/.env.example apps/api/.env
```

`.env` files are git-ignored. Never commit real credentials.

### Web (`apps/web/.env`)

| Variable                                    | Notes                                                                                |
| ------------------------------------------- | ------------------------------------------------------------------------------------ |
| `BETTER_AUTH_URL`                           | Public web URL. Local: `http://localhost:3000`; production: the Vercel URL.          |
| `BETTER_AUTH_SECRET`                        | At least 32 random characters (`openssl rand -base64 32`).                           |
| `MONGODB_URI`                               | Same MongoDB cluster/connection string as the API.                                   |
| `MONGODB_DB`                                | Same database name as the API.                                                       |
| `NEXT_PUBLIC_API_URL`                       | Browser-facing API base. Local: `http://localhost:4000`; production: public API URL. |
| `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` | Optional Google OAuth credentials.                                                   |

Google redirect URI: `<BETTER_AUTH_URL>/api/auth/callback/google`.

### API (`apps/api/.env`)

| Variable                                  | Notes                                                                                                                                                                               |
| ----------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `MONGODB_URI`                             | Must point at a replica set (Atlas or local replica set).                                                                                                                           |
| `MONGODB_DB`                              | Same database as the web app.                                                                                                                                                       |
| `WEB_URL`                                 | Public web URL. Used for CORS, JWKS issuer/audience, and callback redirects.                                                                                                        |
| `API_PUBLIC_URL`                          | Public API URL. Used to build SSLCommerz `success_url`, `fail_url`, `cancel_url`, and `ipn_url`. Locally `http://localhost:4000`; for real IPN testing set this to your tunnel URL. |
| `SSLCZ_STORE_ID` / `SSLCZ_STORE_PASSWORD` | SSLCommerz store credentials.                                                                                                                                                       |
| `SSLCZ_IS_LIVE`                           | `false` for sandbox, `true` for live payments.                                                                                                                                      |
| `PORT`                                    | Default `4000`.                                                                                                                                                                     |

Optional: `SEED_PASSWORD` overrides the default seed seller password (`Password123!`).

## Install, run, seed

```bash
pnpm install
pnpm dev            # starts web on :3000 and API on :4000
```

Check API health: `curl http://localhost:4000/api/health`.

With the web server running, seed two sellers and 24 products:

```bash
pnpm seed
```

The seed script creates sellers through Better Auth HTTP endpoints (`apps/web` writes auth
collections) and upserts products through Mongoose. Seed accounts:

- `seed-seller-1@example.com` (Tech Hub)
- `seed-seller-2@example.com` (Book Nook)

Both use `Password123!` unless `SEED_PASSWORD` is set. The seeded products include
“IELTS Official 10 to 20 Academic Book” (Book Nook, BDT 301), used by the Playwright
journey. Product images are collected from Daraz (`img.drz.lazcdn.com`) and reseeding removes
the old placeholder seed rows.

Create the first admin from `apps/web`:

```bash
cd apps/web
npx auth@latest create-admin --email you@example.com --password '<strong-password>' --name Admin --role admin
```

Admin pages: `/admin` (stats), `/admin/users`, `/admin/orders`, `/admin/payments`.
Seller pages: `/seller/products`, `/seller/orders`. Buyer pages: `/cart`, `/checkout`,
`/orders`, `/payment/result`.

## Verification

```bash
pnpm lint
pnpm typecheck
pnpm test
pnpm --filter @ecom/web build
```

- Shared tests cover roles, schemas, and access control.
- API tests use Vitest + Supertest against a real MongoDB test database and a local JWKS
  server; they cover auth/roles/bans, seller products, search/cart, checkout, SSLCommerz
  validation/callbacks, order fulfilment, admin stats/review, CORS/Helmet/body/rate limits.
- Web tests cover auth policy helpers.

### Playwright end-to-end

```bash
pnpm exec playwright install chromium
pnpm dev            # or let Playwright start both servers with reuseExistingServer=false
pnpm seed
pnpm test:e2e
```

The single journey in `e2e/journey.spec.ts` registers a new buyer, adds “IELTS Official 10 to
20 Academic Book” to the cart, checks out, pays on the real SSLCommerz sandbox (card + OTP),
then signs in as `seed-seller-2@example.com`, approves and completes the order, and confirms
the buyer sees `Completed`. It needs network access to the SSLCommerz sandbox and the API env
from `apps/api/.env`.

## API overview

| Access          | Endpoint                                                                                                           | Purpose                                                                       |
| --------------- | ------------------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------------- |
| Public          | `GET /api/health`                                                                                                  | DB health                                                                     |
| Public          | `GET /api/products`, `GET /api/products/:id`                                                                       | Search/detail; deleted products and banned sellers hidden                     |
| Logged in       | `GET /api/cart`, `PUT`/`DELETE /api/cart/items/:productId`                                                         | Live-price cart                                                               |
| Logged in       | `POST /api/checkout`                                                                                               | Validate cart, create payment + per-seller orders, return gateway URL         |
| SSLCommerz      | `POST /api/payments/sslcommerz/success`, `/fail`, `/cancel`, `/ipn`                                                | Public form-encoded callbacks; browser ones redirect 303 to `/payment/result` |
| Logged in (own) | `GET /api/orders`, `GET /api/orders/:id`                                                                           | Buyer order history/detail                                                    |
| Logged in (own) | `GET /api/payments/:tranId`                                                                                        | Payment result (no raw gateway response)                                      |
| Seller          | `GET`/`POST /api/seller/products`, `PATCH`/`DELETE /api/seller/products/:id`                                       | Manage own products (soft delete)                                             |
| Seller          | `GET /api/seller/orders`, `PATCH /api/seller/orders/:id/status`                                                    | Paid orders; `paid -> approved -> completed` only                             |
| Admin           | `GET /api/admin/orders`, `GET /api/admin/payments`, `PATCH /api/admin/payments/:id/review`, `GET /api/admin/stats` | Paginated lists, review clearing, stats                                       |

Errors always use `{ "error": { "code", "message" } }`. All money is integer paisa and is
converted to BDT only at the SSLCommerz gateway and in the UI.

## Security and hardening

- Express verifies Better Auth JWTs with `jose` against `${WEB_URL}/api/auth/jwks` (issuer
  and audience), then reloads the user from MongoDB to enforce the current role and ban state.
- CORS allows only `WEB_URL`. Helmet headers are enabled, JSON/form bodies are limited to
  100kb, and rate limits are enforced: 300 requests / 15 minutes per IP on `/api`, and 120 /
  15 minutes on checkout, payments, and admin routes. The default limiter store is in-memory
  per API instance; use a shared store (for example Redis) if running multiple API instances.
- In production (`NODE_ENV=production`) Express trusts one proxy hop so rate limits key on
  the client IP behind a Node host/reverse proxy.
- `gatewayResponse` is excluded from default Mongoose queries and is returned only to admins.
- `.env` files are git-ignored; logs avoid printing secrets or raw error objects.
- User management (list/search, set role, ban/unban) is implemented in Next.js through
  Better Auth admin APIs; admin self-demotion and self-ban are rejected by a server hook.

## Deployment

Both apps deploy as two Vercel projects from the same repository. The current sandbox
deployment is:

- Web: `https://ecom-shop-web.vercel.app`
- API: `https://ecom-shop-api.vercel.app`

Google sign-in requires adding
`https://ecom-shop-web.vercel.app/api/auth/callback/google` to the Google OAuth client.

### Database (MongoDB Atlas)

Create an Atlas cluster and database, and use its connection string for both `MONGODB_URI`
values. Keep `MONGODB_DB` identical in web and API. Vercel Functions use dynamic egress IPs
unless static IPs are configured, so allow Atlas network access accordingly (for example
`0.0.0.0/0` while testing).

### Web (Vercel)

1. Import the repository in Vercel and set the **Root Directory** to `apps/web`
   (`apps/web/vercel.json` declares the Next.js framework).
2. Set environment variables: `BETTER_AUTH_URL` (production web URL),
   `BETTER_AUTH_SECRET`, `MONGODB_URI`, `MONGODB_DB`, `NEXT_PUBLIC_API_URL` (production API
   URL), `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`.
3. Add the Google redirect URI `<BETTER_AUTH_URL>/api/auth/callback/google` to the Google
   OAuth client.
4. `NEXT_PUBLIC_API_URL` is baked into the client bundle at build time; redeploy the web
   project after changing it.

### API (Vercel)

1. Import the same repository as a second Vercel project and set the **Root Directory** to
   `apps/api`. Vercel auto-detects Express from `src/index.ts` (which default-exports the
   Express app); set the Framework Preset to Express if prompted. No build command or start
   command is needed; Vercel runs the whole Express app as one Function. Local and other Node
   hosts still use `pnpm --filter @ecom/api start` (`src/server.ts`).
2. Set the install command to `pnpm install --frozen-lockfile && pnpm --filter @ecom/shared build`
   so Vercel installs the pnpm workspace and compiles the shared package before building the
   API or web app. `.vercelignore` keeps local `.env` files out of uploads.
3. Set environment variables: `MONGODB_URI`, `MONGODB_DB`, `WEB_URL` (production web URL),
   `API_PUBLIC_URL` (production API HTTPS URL), `SSLCZ_STORE_ID`, `SSLCZ_STORE_PASSWORD`,
   `SSLCZ_IS_LIVE`. Vercel supplies `NODE_ENV=production` and the listen port.
4. Health check path: `/api/health`.
5. Keep the production deployment public (do not enable Vercel Deployment Protection) so
   SSLCommerz IPN requests can reach `/api/payments/sslcommerz/ipn`.
6. MongoDB connects lazily on the first API request and is cached per function instance.
   Express rate limits use the in-memory store, so limits are per function instance on Vercel;
   use a shared store such as Redis if you need global limits across many instances.

### Production callback and redirect URLs

- SSLCommerz callbacks are derived from `API_PUBLIC_URL`:
  `https://<api-host>/api/payments/sslcommerz/success`, `/fail`, `/cancel`, `/ipn`.
- Browser payment results redirect to `<WEB_URL>/payment/result?tran_id=...`.
- Express fetches JWKS from `<WEB_URL>/api/auth/jwks`; `WEB_URL` and `BETTER_AUTH_URL` must
  be the same public web origin.
- For live payments set `SSLCZ_IS_LIVE=true`; for sandbox keep `false`.

Deploy both projects once to obtain their URLs, then set the cross-project variables
(`API_PUBLIC_URL` on the API project and web project; `WEB_URL` and `BETTER_AUTH_URL` on the
web project and `WEB_URL` on the API project) and redeploy both.

After both are live, run `pnpm seed` from a local shell with the production `apps/api` env
loaded and the web URL reachable, then create an admin from `apps/web` using the production
web env.

For local IPN testing, start a tunnel to the API port (for example `ngrok http 4000`), set
`API_PUBLIC_URL` to the public tunnel URL, and restart the API. On localhost, SSLCommerz's
browser success/fail/cancel redirect reaches the API, but the IPN cannot.

## Project layout

```text
apps/web/        Next.js pages, Better Auth config, API client, shadcn components
apps/api/        Express app, middleware, models, modules, SSLCommerz client, tests
packages/shared/ Roles, access control, Zod schemas, statuses
e2e/             Playwright journey (register, buy, fulfil)
PLAN.md          Architecture and milestone acceptance criteria
PROGRESS.md      What is done, verification notes, decisions, what is left
```
