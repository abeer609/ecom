import { Router, type Request } from "express";
import { AppError } from "../../middleware/errors.js";
import { getBuyerOrder, listBuyerOrders } from "./orders.service.js";

function getUserId(req: Request): string {
  if (!req.user) {
    throw new AppError(401, "UNAUTHORIZED", "Authentication required");
  }
  return req.user.id;
}

export function ordersRouter(): Router {
  const router = Router();

  router.get("/", async (req, res) => {
    const userId = getUserId(req);
    res.json({ orders: await listBuyerOrders(userId) });
  });

  router.get("/:id", async (req, res) => {
    const userId = getUserId(req);
    const orderId = typeof req.params.id === "string" ? req.params.id : "";
    const order = await getBuyerOrder(orderId, userId);
    if (!order) {
      throw new AppError(404, "NOT_FOUND", "Order not found");
    }
    res.json({ order });
  });

  return router;
}
