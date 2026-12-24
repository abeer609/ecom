import type { Types } from "mongoose";
import type { ProductDoc } from "../../models/Product.js";

export type ProductWithId = ProductDoc & { _id: Types.ObjectId };

export function serializeProduct(product: ProductWithId) {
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
