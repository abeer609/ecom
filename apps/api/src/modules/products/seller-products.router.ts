import {
  productCreateSchema,
  productUpdateSchema,
  type ProductCreateInput,
  type ProductUpdateInput,
} from "@ecom/shared";
import { Router, type Request } from "express";
import mongoose, { type Types } from "mongoose";
import { AppError } from "../../middleware/errors";
import { validateBody } from "../../middleware/validate";
import { Product, type ProductDoc } from "../../models/Product";

type ProductWithId = ProductDoc & { _id: Types.ObjectId };

function serializeProduct(product: ProductWithId) {
  return {
    id: product._id.toString(),
    sellerId: product.sellerId.toString(),
    title: product.title,
    description: product.description,
    category: product.category,
    images: product.images,
    price: product.price,
    stock: product.stock,
    isDeleted: product.isDeleted,
    createdAt: product.createdAt,
    updatedAt: product.updatedAt,
  };
}

function getSellerId(req: Request): string {
  if (!req.user) {
    throw new AppError(401, "UNAUTHORIZED", "Authentication required");
  }
  return req.user.id;
}

function parseProductId(id: string | string[]): string {
  if (typeof id !== "string" || !mongoose.isValidObjectId(id)) {
    throw new AppError(404, "NOT_FOUND", "Product not found");
  }
  return id;
}

export function sellerProductsRouter(): Router {
  const router = Router();

  router.get("/", async (req, res) => {
    const sellerId = getSellerId(req);
    const products = await Product.find({ sellerId, isDeleted: false })
      .sort({ createdAt: -1 })
      .lean();

    res.json({
      products: products.map((product) =>
        serializeProduct(product as ProductWithId),
      ),
    });
  });

  router.post("/", validateBody(productCreateSchema), async (req, res) => {
    const sellerId = getSellerId(req);
    const input = req.body as ProductCreateInput;
    const product = await Product.create({ ...input, sellerId });

    res.status(201).json({ product: serializeProduct(product) });
  });

  router.patch(
    "/:id",
    validateBody(productUpdateSchema),
    async (req, res) => {
      const sellerId = getSellerId(req);
      const id = parseProductId(req.params.id);
      const input = req.body as ProductUpdateInput;

      if (Object.keys(input).length === 0) {
        throw new AppError(400, "VALIDATION_ERROR", "No fields to update");
      }

      const product = await Product.findOneAndUpdate(
        { _id: id, sellerId, isDeleted: false },
        { $set: input },
        { returnDocument: "after", runValidators: true },
      );

      if (!product) {
        throw new AppError(404, "NOT_FOUND", "Product not found");
      }

      res.json({ product: serializeProduct(product) });
    },
  );

  router.delete("/:id", async (req, res) => {
    const sellerId = getSellerId(req);
    const id = parseProductId(req.params.id);

    const product = await Product.findOneAndUpdate(
      { _id: id, sellerId, isDeleted: false },
      { $set: { isDeleted: true } },
      { returnDocument: "after" },
    );

    if (!product) {
      throw new AppError(404, "NOT_FOUND", "Product not found");
    }

    res.status(204).end();
  });

  return router;
}
