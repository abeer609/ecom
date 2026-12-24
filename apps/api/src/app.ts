import cors from "cors";
import express from "express";
import { createRequireAuth, requireRole } from "./middleware/auth";
import { errorHandler, notFoundHandler } from "./middleware/errors";
import { sellerProductsRouter } from "./modules/products/seller-products.router";
import { healthRouter } from "./routes/health";

export interface AppDeps {
  isDbConnected: () => boolean;
  webUrl: string;
}

export function createApp({ isDbConnected, webUrl }: AppDeps) {
  const app = express();

  app.use(cors({ origin: webUrl, credentials: true }));
  app.use(express.json());
  app.use("/api/health", healthRouter(isDbConnected));

  const requireAuth = createRequireAuth(webUrl);
  app.use(
    "/api/seller/products",
    requireAuth,
    requireRole("seller"),
    sellerProductsRouter(),
  );

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
