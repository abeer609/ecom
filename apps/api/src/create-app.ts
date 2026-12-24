import cors from "cors";
import express, { type Express } from "express";
import { rateLimit } from "express-rate-limit";
import helmet from "helmet";
import { createRequireAuth, requireRole } from "./middleware/auth.js";
import { errorHandler, notFoundHandler } from "./middleware/errors.js";
import { adminRouter } from "./modules/admin/admin.router.js";
import { cartRouter } from "./modules/cart/cart.router.js";
import { checkoutRouter } from "./modules/checkout/checkout.router.js";
import { ordersRouter } from "./modules/orders/orders.router.js";
import { sellerOrdersRouter } from "./modules/orders/seller-orders.router.js";
import { paymentsRouter } from "./modules/payments/payments.router.js";
import { productsRouter } from "./modules/products/products.router.js";
import { sellerProductsRouter } from "./modules/products/seller-products.router.js";
import { healthRouter } from "./routes/health.js";
import type { SslCommerzClient } from "./services/sslcommerz.js";

export interface AppDeps {
  app?: Express;
  isDbConnected: () => boolean;
  ensureDbConnected?: () => Promise<void>;
  webUrl: string;
  apiPublicUrl: string;
  sslcommerz: SslCommerzClient;
}

export function createApp({
  app = express(),
  isDbConnected,
  ensureDbConnected,
  webUrl,
  apiPublicUrl,
  sslcommerz,
}: AppDeps) {
  if (process.env.NODE_ENV === "production") {
    app.set("trust proxy", 1);
  }

  const rateLimitMessage = {
    error: {
      code: "RATE_LIMITED",
      message: "Too many requests. Please try again later.",
    },
  };
  const generalLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 300,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: rateLimitMessage,
  });
  const sensitiveLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 120,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: rateLimitMessage,
  });

  const allowedOrigin = webUrl.replace(/\/+$/, "");

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: "cross-origin" },
    }),
  );
  app.use(
    cors({
      origin(requestOrigin, callback) {
        if (!requestOrigin || requestOrigin === allowedOrigin) {
          callback(null, true);
          return;
        }
        callback(null, false);
      },
      credentials: true,
    }),
  );
  app.use(express.json({ limit: "100kb" }));
  app.use(express.urlencoded({ extended: false, limit: "100kb" }));
  app.use("/api", generalLimiter);
  if (ensureDbConnected) {
    app.use("/api", async (_req, _res, next) => {
      try {
        await ensureDbConnected();
        next();
      } catch (error) {
        next(error);
      }
    });
  }
  app.use("/api/health", healthRouter(isDbConnected));
  app.use("/api/products", productsRouter());

  const requireAuth = createRequireAuth(webUrl);
  app.use(
    "/api/seller/products",
    requireAuth,
    requireRole("seller"),
    sellerProductsRouter(),
  );
  app.use(
    "/api/seller/orders",
    requireAuth,
    requireRole("seller"),
    sellerOrdersRouter(),
  );
  app.use(
    "/api/admin",
    sensitiveLimiter,
    requireAuth,
    requireRole("admin"),
    adminRouter(),
  );
  app.use("/api/cart", requireAuth, cartRouter());
  app.use("/api/orders", requireAuth, ordersRouter());
  app.use(
    "/api/checkout",
    sensitiveLimiter,
    requireAuth,
    checkoutRouter({ apiPublicUrl, sslcommerz }),
  );
  app.use(
    "/api/payments",
    sensitiveLimiter,
    paymentsRouter({ webUrl, sslcommerz, requireAuth }),
  );

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
