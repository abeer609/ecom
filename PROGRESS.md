# Progress

## Milestones

| # | Milestone | Status |
| --- | --- | --- |
| M1 | Foundation | Done |
| M2 | Authentication and roles | In progress (manual Google sign-in check pending) |
| M3 | API security and seller products | Not started |
| M4 | Search and cart | Not started |
| M5 | Checkout and SSLCommerz | Not started |
| M6 | Order history and fulfilment | Not started |
| M7 | Admin | Not started |
| M8 | Hardening and deployment | Not started |

## Decisions

- Restructured the workspace into a pnpm monorepo: `apps/web` (Next.js), `apps/api` (Express), `packages/shared`.
- Removed the nested `ecom-frontend/.git` history and initialized a single root git repository.
- Shared package exports TypeScript source directly; apps consume it via the workspace link.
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
- M2: registration has a role dropdown (shadcn `Select`): Customer (`user`) or Seller (`seller`).
  This supersedes "an admin changes their role" as the only way to become a seller.
- M2: the client sends `signupRole` (never `role`, which Better Auth rejects because the admin
  plugin defines `role` as input:false). A `databaseHooks.user.create.before` hook only accepts
  `user` or `seller` from `/sign-up/email`; `admin` and unknown values fall back to the default
  `user` role.
- M2: Google registration passes the same selection as `additionalData.signupRole` in the OAuth
  state; the create hook reads it on `/callback/:id` and applies the same user/seller allow-list.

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
- `pnpm lint`, `pnpm typecheck`, `pnpm test` pass (shared 8 tests, api 6 tests, web 10 tests);
  `next build` passes.
- Manual: complete a Google sign-in in a browser to tick the remaining M2 boxes.

## Left

- Manual Google sign-in check for M2.
- M3 onward.
