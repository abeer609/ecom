import mongoose, { type Types } from "mongoose";
import { isBanned } from "../../lib/ban.js";
import { Cart } from "../../models/Cart.js";
import { Order } from "../../models/Order.js";
import { Payment } from "../../models/Payment.js";
import { Product } from "../../models/Product.js";
import { User } from "../../models/User.js";
import {
  SslCommerzError,
  type SslCommerzClient,
  type SslCommerzValidationResponse,
} from "../../services/sslcommerz.js";

export class PaymentConfirmationError extends Error {
  constructor(
    message: string,
    public readonly code: string = "PAYMENT_VALIDATION_FAILED",
  ) {
    super(message);
    this.name = "PaymentConfirmationError";
  }
}

function bdtToPaisa(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) {
    return Math.round(value * 100);
  }
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) {
      return Math.round(parsed * 100);
    }
  }
  return null;
}

function parseRiskLevel(value: unknown): number | undefined {
  if (typeof value === "number" && Number.isFinite(value)) {
    return value;
  }
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) {
      return parsed;
    }
  }
  return undefined;
}

function validateGatewayResponse(
  payment: { tranId: string; amount: number; currency: string },
  response: SslCommerzValidationResponse,
) {
  const status =
    typeof response.status === "string"
      ? response.status.toUpperCase()
      : "";
  if (status !== "VALID" && status !== "VALIDATED") {
    throw new PaymentConfirmationError(
      "Payment is not valid at SSLCommerz",
    );
  }

  if (response.tran_id !== payment.tranId) {
    throw new PaymentConfirmationError("Transaction id mismatch");
  }

  const currencyType =
    typeof response.currency_type === "string"
      ? response.currency_type.toUpperCase()
      : "";
  if (currencyType !== payment.currency) {
    throw new PaymentConfirmationError("Currency mismatch");
  }

  const amount = bdtToPaisa(response.currency_amount);
  if (amount === null || amount !== payment.amount) {
    throw new PaymentConfirmationError("Amount mismatch");
  }
}

export interface ConfirmPaymentResult {
  status: "paid" | "already_paid";
}

export async function confirmPayment(
  tranId: string,
  valId: string,
  sslcommerz: SslCommerzClient,
): Promise<ConfirmPaymentResult> {
  const existing = await Payment.findOne({ tranId }).lean();
  if (!existing) {
    throw new PaymentConfirmationError("Payment not found", "NOT_FOUND");
  }
  if (existing.status === "paid") {
    return { status: "already_paid" };
  }

  let validation: SslCommerzValidationResponse;
  try {
    validation = await sslcommerz.validate(valId);
  } catch (error) {
    if (error instanceof SslCommerzError) {
      throw new PaymentConfirmationError(
        "Unable to validate payment with SSLCommerz",
        "GATEWAY_ERROR",
      );
    }
    throw error;
  }

  validateGatewayResponse(existing, validation);

  const riskLevel = parseRiskLevel(validation.risk_level);
  const highRisk = riskLevel === 1;

  const session = await mongoose.startSession();
  try {
    const result = await session.withTransaction(
      async (): Promise<"paid" | "already_paid"> => {
        const payment = await Payment.findOne({ tranId }).session(session);
        if (!payment) {
          throw new PaymentConfirmationError(
            "Payment not found",
            "NOT_FOUND",
          );
        }
        if (payment.status === "paid") {
          return "already_paid";
        }

        validateGatewayResponse(
          {
            tranId: payment.tranId,
            amount: payment.amount,
            currency: payment.currency,
          },
          validation,
        );

        const orders = await Order.find({ paymentId: payment._id }).session(
          session,
        );
        if (orders.length === 0) {
          throw new PaymentConfirmationError(
            "No orders found for payment",
          );
        }

        const now = new Date();
        let refundDue = false;

        for (const order of orders) {
          const seller = await User.findById(order.sellerId)
            .select("banned banExpires")
            .session(session)
            .lean();

          let canFulfill = seller !== null && !isBanned(seller);
          const decremented: {
            productId: Types.ObjectId;
            quantity: number;
          }[] = [];

          if (canFulfill) {
            for (const item of order.items) {
              const update = await Product.updateOne(
                {
                  _id: item.productId,
                  isDeleted: false,
                  stock: { $gte: item.quantity },
                },
                { $inc: { stock: -item.quantity } },
                { session },
              );
              if (update.matchedCount !== 1) {
                canFulfill = false;
                break;
              }
              decremented.push({
                productId: item.productId,
                quantity: item.quantity,
              });
            }
          }

          if (canFulfill) {
            order.status = "paid";
            order.statusHistory.push({ status: "paid", at: now, by: "system" });
          } else {
            for (const entry of decremented) {
              await Product.updateOne(
                { _id: entry.productId },
                { $inc: { stock: entry.quantity } },
                { session },
              );
            }
            order.status = "cancelled";
            order.statusHistory.push({
              status: "cancelled",
              at: now,
              by: "system",
            });
            refundDue = true;
          }

          await order.save({ session });
        }

        payment.status = "paid";
        payment.valId =
          typeof validation.val_id === "string" && validation.val_id
            ? validation.val_id
            : valId;
        if (typeof validation.bank_tran_id === "string") {
          payment.bankTranId = validation.bank_tran_id;
        }
        if (typeof validation.card_type === "string") {
          payment.cardType = validation.card_type;
        }
        payment.riskLevel = riskLevel;
        payment.paidAt = now;
        payment.gatewayResponse = validation;

        if (highRisk && refundDue) {
          payment.needsReview = true;
          payment.reviewReason = "high_risk_and_refund_due";
        } else if (highRisk) {
          payment.needsReview = true;
          payment.reviewReason = "high_risk";
        } else if (refundDue) {
          payment.needsReview = true;
          payment.reviewReason = "refund_due";
        }

        await payment.save({ session });

        const purchasedIds = orders.flatMap((order) =>
          order.items.map((item) => item.productId),
        );
        if (purchasedIds.length > 0) {
          await Cart.updateOne(
            { userId: payment.userId },
            { $pull: { items: { productId: { $in: purchasedIds } } } },
            { session },
          );
        }

        return "paid";
      },
    );

    return { status: result ?? "paid" };
  } finally {
    await session.endSession();
  }
}

export async function markPaymentFailed(
  tranId: string,
  status: "failed" | "cancelled",
): Promise<void> {
  const session = await mongoose.startSession();
  try {
    await session.withTransaction(async () => {
      const payment = await Payment.findOne({ tranId }).session(session);
      if (!payment || payment.status !== "pending") {
        return;
      }

      payment.status = status;
      await payment.save({ session });

      const orders = await Order.find({
        paymentId: payment._id,
        status: "pending_payment",
      }).session(session);
      const now = new Date();

      for (const order of orders) {
        order.status = "cancelled";
        order.statusHistory.push({ status: "cancelled", at: now, by: "system" });
        await order.save({ session });
      }
    });
  } finally {
    await session.endSession();
  }
}

export async function getPaymentForUser(tranId: string, userId: string) {
  const payment = await Payment.findOne({ tranId }).lean();
  if (!payment || payment.userId.toString() !== userId) {
    return null;
  }

  const orders = await Order.find({ paymentId: payment._id })
    .sort({ createdAt: 1 })
    .lean();

  return {
    payment: {
      tranId: payment.tranId,
      amount: payment.amount,
      currency: payment.currency,
      status: payment.status,
      needsReview: payment.needsReview,
      reviewReason: payment.reviewReason ?? null,
      valId: payment.valId ?? null,
      bankTranId: payment.bankTranId ?? null,
      cardType: payment.cardType ?? null,
      riskLevel: payment.riskLevel ?? null,
      paidAt: payment.paidAt ?? null,
      createdAt: payment.createdAt,
    },
    orders: orders.map((order) => ({
      id: order._id.toString(),
      sellerId: order.sellerId.toString(),
      subtotal: order.subtotal,
      status: order.status,
      items: order.items.map((item) => ({
        productId: item.productId.toString(),
        title: item.title,
        image: item.image ?? null,
        price: item.price,
        quantity: item.quantity,
      })),
      createdAt: order.createdAt,
      updatedAt: order.updatedAt,
    })),
  };
}
