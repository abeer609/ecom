import { Router } from "express";

export function healthRouter(isDbConnected: () => boolean): Router {
  const router = Router();

  router.get("/", (_req, res) => {
    const connected = isDbConnected();
    res.status(connected ? 200 : 503).json({
      status: connected ? "ok" : "degraded",
      db: connected ? "connected" : "disconnected",
    });
  });

  return router;
}
