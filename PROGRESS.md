# Progress

## Milestones

| # | Milestone | Status |
| --- | --- | --- |
| M1 | Foundation | Done |
| M2 | Authentication and roles | Not started |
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

## M1 verification

- `pnpm dev` starts web (3000) and API (4000).
- `GET /api/health` -> `{"status":"ok","db":"connected"}` (HTTP 200).
- `pnpm lint`, `pnpm typecheck`, `pnpm test` pass (shared 4 tests, api 6 tests).

## Left

- M2 onward.
- Google OAuth client id/secret still needed for M2.
