import {
  cartItemQuantitySchema,
  type CartItemQuantityInput,
} from "@ecom/shared";
import { Router, type Request } from "express";
import mongoose, { Types } from "mongoose";
import { getBannedUserIds } from "../../lib/ban.js";
import { AppError } from "../../middleware/errors.js";
import { validateBody } from "../../middleware/validate.js";
import { Cart } from "../../models/Cart.js";
import { Product } from "../../models/Product.js";
import { findAvailableProduct } from "../products/product-availability.js";

interface CartResponseItem {
  productId: string;
  title: string;
  image: string | null;
  price: number;
  stock: number;
  quantity: number;
  lineTotal: number;
}

async function buildCartResponse(userId: string) {
  const cart = await Cart.findOne({ userId }).lean();
  if (!cart || cart.items.length === 0) {
    return { items: [], subtotal: 0, itemCount: 0 };
  }

  const productIds = cart.items.map((item) => item.productId);
  const [products, bannedSellerIds] = await Promise.all([
    Product.find({ _id: { $in: productIds }, isDeleted: false }).lean(),
    getBannedUserIds(),
  ]);

  const bannedSellerSet = new Set(bannedSellerIds.map((id) => id.toString()));
  const productMap = new Map(
    products.map((product) => [product._id.toString(), product]),
  );

  const items: CartResponseItem[] = [];
  let subtotal = 0;
  let itemCount = 0;

  for (const cartItem of cart.items) {
    const product = productMap.get(cartItem.productId.toString());
    if (!product) continue;
    if (bannedSellerSet.has(product.sellerId.toString())) continue;

    const lineTotal = product.price * cartItem.quantity;
    subtotal += lineTotal;
    itemCount += cartItem.quantity;
    items.push({
      productId: product._id.toString(),
      title: product.title,
      image: product.images[0] ?? null,
      price: product.price,
      stock: product.stock,
      quantity: cartItem.quantity,
      lineTotal,
    });
  }

  return { items, subtotal, itemCount };
}

function getUserId(req: Request): string {
  if (!req.user) {
    throw new AppError(401, "UNAUTHORIZED", "Authentication required");
  }
  return req.user.id;
}

export function cartRouter(): Router {
  const router = Router();

  router.get("/", async (req, res) => {
    const userId = getUserId(req);
    res.json(await buildCartResponse(userId));
  });

  router.put(
    "/items/:productId",
    validateBody(cartItemQuantitySchema),
    async (req, res) => {
      const userId = getUserId(req);
      const input = req.body as CartItemQuantityInput;
      const product = await findAvailableProduct(req.params.productId);

      if (!product) {
        throw new AppError(404, "NOT_FOUND", "Product not found");
      }

      if (input.quantity > product.stock) {
        throw new AppError(
          400,
          "VALIDATION_ERROR",
          `Quantity exceeds available stock (${product.stock})`,
        );
      }

      const cart = await Cart.findOne({ userId });
      if (!cart) {
        await Cart.create({
          userId,
          items: [{ productId: product._id, quantity: input.quantity }],
        });
      } else {
        const existing = cart.items.find((item) =>
          item.productId.equals(product._id),
        );
        if (existing) {
          existing.quantity = input.quantity;
        } else {
          cart.items.push({
            productId: product._id,
            quantity: input.quantity,
          });
        }
        await cart.save();
      }

      res.json(await buildCartResponse(userId));
    },
  );

  router.delete("/items/:productId", async (req, res) => {
    const userId = getUserId(req);
    const productId = req.params.productId;

    if (typeof productId === "string" && mongoose.isValidObjectId(productId)) {
      await Cart.updateOne(
        { userId },
        { $pull: { items: { productId: new Types.ObjectId(productId) } } },
      );
    }

    res.status(204).end();
  });

  return router;
}
