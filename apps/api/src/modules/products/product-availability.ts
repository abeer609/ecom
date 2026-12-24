import mongoose from "mongoose";
import { isBanned } from "../../lib/ban.js";
import { Product } from "../../models/Product.js";
import { User } from "../../models/User.js";

export async function findAvailableProduct(id: string | string[]) {
  if (typeof id !== "string" || !mongoose.isValidObjectId(id)) {
    return null;
  }

  const product = await Product.findOne({ _id: id, isDeleted: false }).lean();
  if (!product) {
    return null;
  }

  const seller = await User.findById(product.sellerId)
    .select("banned banExpires")
    .lean();

  if (!seller || isBanned(seller)) {
    return null;
  }

  return product;
}
