import {
  productSearchSchema,
  type ProductSearchInput,
} from "@ecom/shared";
import { Router } from "express";
import type { QueryFilter } from "mongoose";
import { getBannedUserIds } from "../../lib/ban.js";
import { AppError } from "../../middleware/errors.js";
import { validateQuery } from "../../middleware/validate.js";
import { Product, type ProductDoc } from "../../models/Product.js";
import { findAvailableProduct } from "./product-availability.js";
import { serializeProduct, type ProductWithId } from "./product.serializer.js";

const PAGE_SIZE = 12;

const SORT_MAP = {
  newest: { createdAt: -1 },
  price_asc: { price: 1 },
  price_desc: { price: -1 },
} as const;

export function productsRouter(): Router {
  const router = Router();

  router.get("/", validateQuery(productSearchSchema), async (_req, res) => {
    const query = res.locals.query as ProductSearchInput;
    const bannedSellerIds = await getBannedUserIds();

    const filter: QueryFilter<ProductDoc> = {
      isDeleted: false,
      sellerId: { $nin: bannedSellerIds },
    };

    if (query.q) {
      filter.$text = { $search: query.q };
    }
    if (query.category) {
      filter.category = query.category;
    }

    const priceFilter: Record<string, number> = {};
    if (query.min !== undefined) priceFilter.$gte = query.min;
    if (query.max !== undefined) priceFilter.$lte = query.max;
    if (Object.keys(priceFilter).length > 0) {
      filter.price = priceFilter;
    }

    const [total, products] = await Promise.all([
      Product.countDocuments(filter),
      Product.find(filter)
        .sort(SORT_MAP[query.sort])
        .skip((query.page - 1) * PAGE_SIZE)
        .limit(PAGE_SIZE)
        .lean(),
    ]);

    res.json({
      products: products.map((product) =>
        serializeProduct(product as ProductWithId),
      ),
      page: query.page,
      pageSize: PAGE_SIZE,
      total,
      totalPages: Math.ceil(total / PAGE_SIZE),
    });
  });

  router.get("/:id", async (req, res) => {
    const product = await findAvailableProduct(req.params.id);
    if (!product) {
      throw new AppError(404, "NOT_FOUND", "Product not found");
    }

    res.json({ product: serializeProduct(product as ProductWithId) });
  });

  return router;
}
