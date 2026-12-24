import {
  adminOrdersQuerySchema,
  adminPaymentsQuerySchema,
  type AdminOrdersQueryInput,
  type AdminPaymentsQueryInput,
} from "@ecom/shared";
import { Router } from "express";
import { validateQuery } from "../../middleware/validate.js";
import {
  getAdminStats,
  listAdminOrders,
  listAdminPayments,
  reviewAdminPayment,
} from "./admin.service.js";

export function adminRouter(): Router {
  const router = Router();

  router.get(
    "/orders",
    validateQuery(adminOrdersQuerySchema),
    async (_req, res) => {
      const query = res.locals.query as AdminOrdersQueryInput;
      res.json(await listAdminOrders(query));
    },
  );

  router.get(
    "/payments",
    validateQuery(adminPaymentsQuerySchema),
    async (_req, res) => {
      const query = res.locals.query as AdminPaymentsQueryInput;
      res.json(await listAdminPayments(query));
    },
  );

  router.patch("/payments/:id/review", async (req, res) => {
    const paymentId =
      typeof req.params.id === "string" ? req.params.id : "";
    const payment = await reviewAdminPayment(paymentId);
    res.json({ payment });
  });

  router.get("/stats", async (_req, res) => {
    res.json(await getAdminStats());
  });

  return router;
}
