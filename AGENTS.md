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
