import {
  ORDER_STATUSES,
  type AdminOrdersQueryInput,
  type AdminPaymentsQueryInput,
  type OrderStatus,
} from "@ecom/shared";
import mongoose, { type Types } from "mongoose";
import { AppError } from "../../middleware/errors.js";
import { Order, type OrderDoc } from "../../models/Order.js";
import { Payment, type PaymentDoc } from "../../models/Payment.js";
import { User } from "../../models/User.js";

const PAGE_SIZE = 20;

type OrderWithId = OrderDoc & { _id: Types.ObjectId };
type PaymentWithId = PaymentDoc & { _id: Types.ObjectId };

interface PaymentSummary {
  tranId: string;
  status: string;
  needsReview: boolean;
  reviewReason: string | null;
}

interface UserSummary {
  id: string;
  name: string;
  email: string;
}

async function loadUsersMap(ids: string[]) {
  const map = new Map<string, UserSummary>();
  if (ids.length === 0) {
    return map;
  }
  const users = await User.find({ _id: { $in: ids } })
    .select("_id name email")
    .lean();
  for (const user of users) {
    map.set(user._id.toString(), {
      id: user._id.toString(),
      name: user.name,
      email: user.email,
    });
  }
  return map;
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

function serializeAdminOrder(
  order: OrderWithId,
  payment: PaymentSummary | null,
  buyer: UserSummary | null,
  seller: UserSummary | null,
) {
  return {
    id: order._id.toString(),
    userId: order.userId.toString(),
    sellerId: order.sellerId.toString(),
    paymentId: order.paymentId.toString(),
    buyer,
    seller,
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

function serializeAdminPayment(
  payment: PaymentWithId,
  buyer: UserSummary | null,
) {
  return {
    id: payment._id.toString(),
    userId: payment.userId.toString(),
    buyer,
    tranId: payment.tranId,
    amount: payment.amount,
    currency: payment.currency,
    status: payment.status,
    valId: payment.valId ?? null,
    bankTranId: payment.bankTranId ?? null,
    cardType: payment.cardType ?? null,
    riskLevel: payment.riskLevel ?? null,
    needsReview: payment.needsReview,
    reviewReason: payment.reviewReason ?? null,
    gatewayResponse: payment.gatewayResponse ?? null,
    paidAt: payment.paidAt ?? null,
    createdAt: payment.createdAt,
  };
}

export async function listAdminOrders(query: AdminOrdersQueryInput) {
  const filter = query.status ? { status: query.status } : {};

  const [total, orders] = await Promise.all([
    Order.countDocuments(filter),
    Order.find(filter)
      .sort({ createdAt: -1 })
      .skip((query.page - 1) * PAGE_SIZE)
      .limit(PAGE_SIZE)
      .lean(),
  ]);

  const typedOrders = orders as OrderWithId[];
  const [payments, users] = await Promise.all([
    loadPaymentSummaries(typedOrders),
    loadUsersMap(
      Array.from(
        new Set(
          typedOrders.flatMap((order) => [
            order.userId.toString(),
            order.sellerId.toString(),
          ]),
        ),
      ),
    ),
  ]);

  return {
    orders: typedOrders.map((order) =>
      serializeAdminOrder(
        order,
        payments.get(order.paymentId.toString()) ?? null,
        users.get(order.userId.toString()) ?? null,
        users.get(order.sellerId.toString()) ?? null,
      ),
    ),
    page: query.page,
    pageSize: PAGE_SIZE,
    total,
    totalPages: Math.ceil(total / PAGE_SIZE),
  };
}

export async function listAdminPayments(query: AdminPaymentsQueryInput) {
  const filter = query.status ? { status: query.status } : {};

  const [total, payments] = await Promise.all([
    Payment.countDocuments(filter),
    Payment.find(filter)
      .select("+gatewayResponse")
      .sort({ createdAt: -1 })
      .skip((query.page - 1) * PAGE_SIZE)
      .limit(PAGE_SIZE)
      .lean(),
  ]);

  const typedPayments = payments as PaymentWithId[];
  const users = await loadUsersMap(
    Array.from(
      new Set(typedPayments.map((payment) => payment.userId.toString())),
    ),
  );

  return {
    payments: typedPayments.map((payment) =>
      serializeAdminPayment(
        payment,
        users.get(payment.userId.toString()) ?? null,
      ),
    ),
    page: query.page,
    pageSize: PAGE_SIZE,
    total,
    totalPages: Math.ceil(total / PAGE_SIZE),
  };
}

export async function reviewAdminPayment(paymentId: string) {
  if (!mongoose.isValidObjectId(paymentId)) {
    throw new AppError(404, "NOT_FOUND", "Payment not found");
  }

  const updated = await Payment.findByIdAndUpdate(
    paymentId,
    {
      $set: { needsReview: false },
      $unset: { reviewReason: "" },
    },
    { returnDocument: "after" },
  )
    .select("+gatewayResponse")
    .lean();

  if (!updated) {
    throw new AppError(404, "NOT_FOUND", "Payment not found");
  }

  const users = await loadUsersMap([updated.userId.toString()]);
  return serializeAdminPayment(
    updated as PaymentWithId,
    users.get(updated.userId.toString()) ?? null,
  );
}

export async function getAdminStats() {
  const [revenueRows, orderStatusRows, userRoleRows, topProductRows] =
    await Promise.all([
      Payment.aggregate<{ _id: null; total: number }>([
        { $match: { status: "paid" } },
        { $group: { _id: null, total: { $sum: "$amount" } } },
      ]),
      Order.aggregate<{ _id: OrderStatus; count: number }>([
        { $group: { _id: "$status", count: { $sum: 1 } } },
      ]),
      User.aggregate<{ _id: string; count: number }>([
        { $group: { _id: "$role", count: { $sum: 1 } } },
      ]),
      Order.aggregate<{
        _id: Types.ObjectId;
        title: string;
        quantity: number;
        revenue: number;
      }>([
        {
          $match: {
            status: { $in: ["paid", "approved", "completed"] },
          },
        },
        { $unwind: "$items" },
        {
          $group: {
            _id: "$items.productId",
            title: { $first: "$items.title" },
            quantity: { $sum: "$items.quantity" },
            revenue: {
              $sum: { $multiply: ["$items.price", "$items.quantity"] },
            },
          },
        },
        { $sort: { quantity: -1, revenue: -1 } },
        { $limit: 5 },
      ]),
    ]);

  const ordersByStatus: Record<string, number> = {};
  for (const status of ORDER_STATUSES) {
    ordersByStatus[status] = 0;
  }
  for (const row of orderStatusRows) {
    ordersByStatus[row._id] = row.count;
  }

  const usersByRole: Record<string, number> = {
    user: 0,
    seller: 0,
    admin: 0,
  };
  for (const row of userRoleRows) {
    if (row._id) {
      usersByRole[row._id] = row.count;
    }
  }

  return {
    revenue: revenueRows[0]?.total ?? 0,
    currency: "BDT",
    ordersByStatus,
    usersByRole,
    topProducts: topProductRows.map((row) => ({
      productId: row._id.toString(),
      title: row.title,
      quantity: row.quantity,
      revenue: row.revenue,
    })),
  };
}
