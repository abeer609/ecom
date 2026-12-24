import mongoose, { Schema, type Model, type Types } from "mongoose";

export interface CartItemDoc {
  productId: Types.ObjectId;
  quantity: number;
}

export interface CartDoc {
  userId: Types.ObjectId;
  items: CartItemDoc[];
  updatedAt: Date;
}

const cartItemSchema = new Schema<CartItemDoc>(
  {
    productId: { type: Schema.Types.ObjectId, ref: "Product", required: true },
    quantity: {
      type: Number,
      required: true,
      min: 1,
      validate: {
        validator: Number.isInteger,
        message: "quantity must be an integer",
      },
    },
  },
  { _id: false },
);

const cartSchema = new Schema<CartDoc>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      unique: true,
    },
    items: { type: [cartItemSchema], default: [] },
  },
  { timestamps: { createdAt: false, updatedAt: true } },
);

export const Cart: Model<CartDoc> =
  (mongoose.models.Cart as Model<CartDoc> | undefined) ??
  mongoose.model<CartDoc>("Cart", cartSchema);

export default Cart;
