import { checkoutSchema, type CheckoutInput } from "@ecom/shared";
import { Router, type Request } from "express";
import mongoose, { type Types } from "mongoose";
import { randomBytes } from "node:crypto";
import { getBannedUserIds } from "../../lib/ban.js";
import { AppError } from "../../middleware/errors.js";
import { validateBody } from "../../middleware/validate.js";
import { Cart } from "../../models/Cart.js";
import { Order } from "../../models/Order.js";
import { Payment } from "../../models/Payment.js";
import { Product } from "../../models/Product.js";
import type { SslCommerzClient } from "../../services/sslcommerz.js";
import { markPaymentFailed } from "../payments/payments.service.js";

const MIN_TOTAL_PAISA = 10 * 100;
const MAX_TOTAL_PAISA = 500_000 * 100;

interface CheckoutRouterDeps {
  apiPublicUrl: string;
  sslcommerz: SslCommerzClient;
}

interface LiveOrderItem {
  productId: Types.ObjectId;
  title: string;
  image?: string;
  price: number;
  quantity: number;
}

function getUserId(req: Request): string {
  if (!req.user) {
    throw new AppError(401, "UNAUTHORIZED", "Authentication required");
  }
  return req.user.id;
}

function normalizeBaseUrl(url: string) {
  return url.replace(/\/+$/, "");
}

function generateTranId() {
  const timestamp = Date.now().toString(36).toUpperCase();
  const random = randomBytes(6).toString("hex").toUpperCase();
  return `TR${timestamp}${random}`;
}

export function checkoutRouter({
  apiPublicUrl,
  sslcommerz,
}: CheckoutRouterDeps): Router {
  const router = Router();
  const publicBaseUrl = normalizeBaseUrl(apiPublicUrl);

  router.post("/", validateBody(checkoutSchema), async (req, res) => {
    const userId = getUserId(req);
    const input = req.body as CheckoutInput;
    const address = input.shippingAddress;

    const cart = await Cart.findOne({ userId }).lean();
    if (!cart || cart.items.length === 0) {
      throw new AppError(400, "VALIDATION_ERROR", "Cart is empty");
    }

    const productIds = cart.items.map((item) => item.productId);
    const [products, bannedSellerIds] = await Promise.all([
      Product.find({ _id: { $in: productIds }, isDeleted: false }).lean(),
      getBannedUserIds(),
    ]);

    const bannedSellerSet = new Set(
      bannedSellerIds.map((id) => id.toString()),
    );
    const productMap = new Map(
      products.map((product) => [product._id.toString(), product]),
    );

    const groups = new Map<
      string,
      {
        sellerId: Types.ObjectId;
        items: LiveOrderItem[];
        subtotal: number;
      }
    >();
    let total = 0;
    let itemCount = 0;
    let productCategory = "general";

    for (const cartItem of cart.items) {
      const product = productMap.get(cartItem.productId.toString());
      if (!product || bannedSellerSet.has(product.sellerId.toString())) {
        throw new AppError(
          400,
          "VALIDATION_ERROR",
          "Some items in your cart are no longer available",
        );
      }
      if (cartItem.quantity > product.stock) {
        throw new AppError(
          400,
          "VALIDATION_ERROR",
          `Insufficient stock for ${product.title}`,
        );
      }

      const key = product.sellerId.toString();
      let group = groups.get(key);
      if (!group) {
        group = { sellerId: product.sellerId, items: [], subtotal: 0 };
        groups.set(key, group);
      }

      const item: LiveOrderItem = {
        productId: product._id,
        title: product.title,
        price: product.price,
        quantity: cartItem.quantity,
      };
      if (product.images[0]) {
        item.image = product.images[0];
      }

      group.items.push(item);
      group.subtotal += product.price * cartItem.quantity;
      total += product.price * cartItem.quantity;
      itemCount += cartItem.quantity;
      if (productCategory === "general" && product.category) {
        productCategory = product.category;
      }
    }

    if (total < MIN_TOTAL_PAISA || total > MAX_TOTAL_PAISA) {
      throw new AppError(
        400,
        "VALIDATION_ERROR",
        "Checkout total must be between 10 and 500,000 BDT",
      );
    }

    const tranId = generateTranId();
    const now = new Date();

    const session = await mongoose.startSession();
    try {
      await session.withTransaction(async () => {
        const [payment] = await Payment.create(
          [
            {
              userId,
              tranId,
              amount: total,
              currency: "BDT",
              status: "pending",
              needsReview: false,
            },
          ],
          { session },
        );

        await Order.create(
          Array.from(groups.values()).map((group) => ({
            userId,
            sellerId: group.sellerId,
            paymentId: payment._id,
            items: group.items,
            subtotal: group.subtotal,
            shippingAddress: address,
            status: "pending_payment",
            statusHistory: [
              { status: "pending_payment", at: now, by: userId },
            ],
          })),
          { session, ordered: true },
        );
      });
    } finally {
      await session.endSession();
    }

    try {
      const gateway = await sslcommerz.createSession({
        totalAmountPaisa: total,
        currency: "BDT",
        tranId,
        successUrl: `${publicBaseUrl}/api/payments/sslcommerz/success`,
        failUrl: `${publicBaseUrl}/api/payments/sslcommerz/fail`,
        cancelUrl: `${publicBaseUrl}/api/payments/sslcommerz/cancel`,
        ipnUrl: `${publicBaseUrl}/api/payments/sslcommerz/ipn`,
        customerName: address.name,
        customerEmail: req.user?.email ?? "",
        customerAddress: address.address,
        customerCity: address.city,
        customerPostcode: address.postcode,
        customerCountry: address.country,
        customerPhone: address.phone,
        productName: `Order ${tranId}`,
        productCategory,
        numberOfItems: itemCount,
      });

      res.json({ gatewayUrl: gateway.gatewayUrl, tranId });
    } catch {
      await markPaymentFailed(tranId, "failed");
      throw new AppError(
        502,
        "PAYMENT_GATEWAY_ERROR",
        "Unable to start payment with SSLCommerz",
      );
    }
  });

  return router;
}
