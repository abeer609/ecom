import mongoose, { Schema, type Model, type Types } from "mongoose";

export interface ProductDoc {
  sellerId: Types.ObjectId;
  title: string;
  description: string;
  category: string;
  images: string[];
  price: number;
  stock: number;
  isDeleted: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const productSchema = new Schema<ProductDoc>(
  {
    sellerId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    title: { type: String, required: true, trim: true, maxlength: 200 },
    description: { type: String, required: true, maxlength: 5000 },
    category: { type: String, required: true, trim: true, maxlength: 100 },
    images: { type: [String], default: [] },
    price: {
      type: Number,
      required: true,
      min: 1,
      validate: {
        validator: Number.isInteger,
        message: "price must be an integer",
      },
    },
    stock: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
      validate: {
        validator: Number.isInteger,
        message: "stock must be an integer",
      },
    },
    isDeleted: { type: Boolean, default: false, required: true },
  },
  { timestamps: true },
);

productSchema.index({ title: "text", description: "text" });
productSchema.index({ category: 1, price: 1 });
productSchema.index({ sellerId: 1, createdAt: -1 });

export const Product: Model<ProductDoc> =
  (mongoose.models.Product as Model<ProductDoc> | undefined) ??
  mongoose.model<ProductDoc>("Product", productSchema);

export default Product;
