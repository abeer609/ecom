import { ORDER_STATUSES, type OrderStatus } from "@ecom/shared";
import mongoose, { Schema, type Model, type Types } from "mongoose";

export interface OrderItemDoc {
  productId: Types.ObjectId;
  title: string;
  image?: string;
  price: number;
  quantity: number;
}

export interface ShippingAddressDoc {
  name: string;
  phone: string;
  address: string;
  city: string;
  postcode: string;
  country: string;
}

export interface OrderStatusEntryDoc {
  status: OrderStatus;
  at: Date;
  by: string;
}

export interface OrderDoc {
  userId: Types.ObjectId;
  sellerId: Types.ObjectId;
  paymentId: Types.ObjectId;
  items: OrderItemDoc[];
  subtotal: number;
  shippingAddress: ShippingAddressDoc;
  status: OrderStatus;
  statusHistory: OrderStatusEntryDoc[];
  createdAt: Date;
  updatedAt: Date;
}

const orderItemSchema = new Schema<OrderItemDoc>(
  {
    productId: { type: Schema.Types.ObjectId, ref: "Product", required: true },
    title: { type: String, required: true },
    image: { type: String },
    price: {
      type: Number,
      required: true,
      min: 1,
      validate: {
        validator: Number.isInteger,
        message: "price must be an integer",
      },
    },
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

const shippingAddressSchema = new Schema<ShippingAddressDoc>(
  {
    name: { type: String, required: true },
    phone: { type: String, required: true },
    address: { type: String, required: true },
    city: { type: String, required: true },
    postcode: { type: String, required: true },
    country: { type: String, required: true },
  },
  { _id: false },
);

const statusHistorySchema = new Schema<OrderStatusEntryDoc>(
  {
    status: { type: String, enum: ORDER_STATUSES, required: true },
    at: { type: Date, required: true, default: Date.now },
    by: { type: String, required: true },
  },
  { _id: false },
);

const orderSchema = new Schema<OrderDoc>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    sellerId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    paymentId: { type: Schema.Types.ObjectId, ref: "Payment", required: true },
    items: {
      type: [orderItemSchema],
      required: true,
      validate: {
        validator: (items: OrderItemDoc[]) => items.length > 0,
        message: "order must have at least one item",
      },
    },
    subtotal: {
      type: Number,
      required: true,
      min: 1,
      validate: {
        validator: Number.isInteger,
        message: "subtotal must be an integer",
      },
    },
    shippingAddress: { type: shippingAddressSchema, required: true },
    status: {
      type: String,
      enum: ORDER_STATUSES,
      default: "pending_payment",
      required: true,
    },
    statusHistory: { type: [statusHistorySchema], default: [] },
  },
  { timestamps: true },
);

orderSchema.index({ userId: 1, createdAt: -1 });
orderSchema.index({ sellerId: 1, status: 1, createdAt: -1 });
orderSchema.index({ paymentId: 1 });

export const Order: Model<OrderDoc> =
  (mongoose.models.Order as Model<OrderDoc> | undefined) ??
  mongoose.model<OrderDoc>("Order", orderSchema);

export default Order;
