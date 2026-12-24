import {
  sellerOrderStatusUpdateSchema,
  type SellerOrderStatusUpdateInput,
} from "@ecom/shared";
import { Router, type Request } from "express";
import { AppError } from "../../middleware/errors.js";
import { validateBody } from "../../middleware/validate.js";
import {
  listSellerOrders,
  updateSellerOrderStatus,
} from "./orders.service.js";

function getSellerId(req: Request): string {
  if (!req.user) {
    throw new AppError(401, "UNAUTHORIZED", "Authentication required");
  }
  return req.user.id;
}

export function sellerOrdersRouter(): Router {
  const router = Router();

  router.get("/", async (req, res) => {
    const sellerId = getSellerId(req);
    res.json({ orders: await listSellerOrders(sellerId) });
  });

  router.patch(
    "/:id/status",
    validateBody(sellerOrderStatusUpdateSchema),
    async (req, res) => {
      const sellerId = getSellerId(req);
      const input = req.body as SellerOrderStatusUpdateInput;
      const orderId =
        typeof req.params.id === "string" ? req.params.id : "";
      const order = await updateSellerOrderStatus({
        orderId,
        sellerId,
        targetStatus: input.status,
      });
      res.json({ order });
    },
  );

  return router;
}
