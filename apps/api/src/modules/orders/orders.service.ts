import mongoose, { type Types } from "mongoose";
import { AppError } from "../../middleware/errors.js";
import { Order, type OrderDoc } from "../../models/Order.js";
import { Payment } from "../../models/Payment.js";

type OrderWithId = OrderDoc & { _id: Types.ObjectId };

export interface PaymentSummary {
  tranId: string;
  status: string;
  needsReview: boolean;
  reviewReason: string | null;
}

async function loadPaymentSummaries(orders: OrderWithId[]) {
  const paymentIds = Array.from(
    new Set(orders.map((order) => order.paymentId.toString())),
  );
  const map = new Map<string, PaymentSummary>();
  if (paymentIds.length === 0) {
    return map;
  }

  const payments = await Payment.find({ _id: { $in: paymentIds } })
    .select("_id tranId status needsReview reviewReason")
    .lean();

  for (const payment of payments) {
    map.set(payment._id.toString(), {
      tranId: payment.tranId,
      status: payment.status,
      needsReview: payment.needsReview,
      reviewReason: payment.reviewReason ?? null,
    });
  }

  return map;
}

function serializeOrder(order: OrderWithId, payment: PaymentSummary | null) {
  return {
    id: order._id.toString(),
    userId: order.userId.toString(),
    sellerId: order.sellerId.toString(),
    paymentId: order.paymentId.toString(),
    items: order.items.map((item) => ({
      productId: item.productId.toString(),
      title: item.title,
      image: item.image ?? null,
      price: item.price,
      quantity: item.quantity,
    })),
    subtotal: order.subtotal,
    shippingAddress: order.shippingAddress,
    status: order.status,
    statusHistory: order.statusHistory.map((entry) => ({
      status: entry.status,
      at: entry.at,
      by: entry.by,
    })),
    payment,
    createdAt: order.createdAt,
    updatedAt: order.updatedAt,
  };
}

export async function listBuyerOrders(userId: string) {
  const orders = await Order.find({ userId })
    .sort({ createdAt: -1 })
    .lean();
  const typedOrders = orders as OrderWithId[];
  const payments = await loadPaymentSummaries(typedOrders);

  return typedOrders.map((order) =>
    serializeOrder(
      order,
      payments.get(order.paymentId.toString()) ?? null,
    ),
  );
}

export async function getBuyerOrder(orderId: string, userId: string) {
  if (!mongoose.isValidObjectId(orderId)) {
    return null;
  }

  const order = await Order.findOne({ _id: orderId, userId }).lean();
  if (!order) {
    return null;
  }

  const typedOrder = order as OrderWithId;
  const payments = await loadPaymentSummaries([typedOrder]);
  return serializeOrder(
    typedOrder,
    payments.get(typedOrder.paymentId.toString()) ?? null,
  );
}

export async function listSellerOrders(sellerId: string) {
  const orders = await Order.find({
    sellerId,
    status: { $in: ["paid", "approved", "completed"] },
  })
    .sort({ createdAt: -1 })
    .lean();
  const typedOrders = orders as OrderWithId[];
  const payments = await loadPaymentSummaries(typedOrders);

  return typedOrders.map((order) =>
    serializeOrder(
      order,
      payments.get(order.paymentId.toString()) ?? null,
    ),
  );
}

interface UpdateSellerOrderStatusInput {
  orderId: string;
  sellerId: string;
  targetStatus: "approved" | "completed";
}

export async function updateSellerOrderStatus({
  orderId,
  sellerId,
  targetStatus,
}: UpdateSellerOrderStatusInput) {
  if (!mongoose.isValidObjectId(orderId)) {
    throw new AppError(404, "NOT_FOUND", "Order not found");
  }

  const order = await Order.findOne({ _id: orderId, sellerId }).lean();
  if (!order) {
    throw new AppError(404, "NOT_FOUND", "Order not found");
  }
  const typedOrder = order as OrderWithId;

  const expectedStatus = targetStatus === "approved" ? "paid" : "approved";
  if (typedOrder.status !== expectedStatus) {
    throw new AppError(
      409,
      "INVALID_STATUS_TRANSITION",
      `Cannot change order from ${typedOrder.status} to ${targetStatus}`,
    );
  }

  if (targetStatus === "approved") {
    const payment = await Payment.findById(typedOrder.paymentId)
      .select("needsReview")
      .lean();
    if (payment?.needsReview) {
      throw new AppError(
        409,
        "PAYMENT_UNDER_REVIEW",
        "Order cannot be approved while its payment is under review",
      );
    }
  }

  const updated = await Order.findOneAndUpdate(
    { _id: orderId, sellerId, status: expectedStatus },
    {
      $set: { status: targetStatus },
      $push: {
        statusHistory: {
          status: targetStatus,
          at: new Date(),
          by: sellerId,
        },
      },
    },
    { returnDocument: "after" },
  ).lean();

  if (!updated) {
    throw new AppError(
      409,
      "INVALID_STATUS_TRANSITION",
      "Order status changed; refresh and try again",
    );
  }

  const typedUpdated = updated as OrderWithId;
  const payments = await loadPaymentSummaries([typedUpdated]);
  return serializeOrder(
    typedUpdated,
    payments.get(typedUpdated.paymentId.toString()) ?? null,
  );
}
