import request from "supertest";
import type { Types } from "mongoose";
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
} from "vitest";
import type { OrderStatus, PaymentStatus } from "@ecom/shared";
import { Order, type OrderItemDoc } from "../src/models/Order";
import { Payment } from "../src/models/Payment";
import { Product } from "../src/models/Product";
import { User } from "../src/models/User";
import {
  createTestContext,
  createTestUser,
  type TestContext,
} from "./helpers";

const admin = "6b2cfba71a3ecce0a5950c01";
const buyer1 = "6b2cfba71a3ecce0a5950c02";
const buyer2 = "6b2cfba71a3ecce0a5950c03";
const seller1 = "6b2cfba71a3ecce0a5950c04";
const seller2 = "6b2cfba71a3ecce0a5950c05";

const shippingAddress = {
  name: "Buyer Name",
  phone: "01700000000",
  address: "1 Road",
  city: "Dhaka",
  postcode: "1200",
  country: "Bangladesh",
};

let ctx: TestContext;
let adminToken: string;
let buyerToken: string;
let sellerToken: string;
let productAId: Types.ObjectId;
let productBId: Types.ObjectId;
let tranCounter = 0;

function bearer(token: string) {
  return { Authorization: `Bearer ${token}` };
}

function nextTranId() {
  tranCounter += 1;
  return `TR7-${Date.now()}-${tranCounter}`;
}

async function createPayment(
  options: {
    userId?: string;
    amount?: number;
    status?: PaymentStatus;
    needsReview?: boolean;
    reviewReason?: string;
    gatewayResponse?: unknown;
  } = {},
) {
  const status = options.status ?? "paid";
  return Payment.create({
    userId: options.userId ?? buyer1,
    tranId: nextTranId(),
    amount: options.amount ?? 100000,
    currency: "BDT",
    status,
    needsReview: options.needsReview ?? false,
    reviewReason: options.reviewReason,
    gatewayResponse: options.gatewayResponse,
    paidAt: status === "paid" ? new Date() : undefined,
  });
}

async function createOrder(options: {
  payment: { _id: Types.ObjectId };
  userId?: string;
  sellerId?: string;
  status?: OrderStatus;
  items?: OrderItemDoc[];
  subtotal?: number;
}) {
  const status = options.status ?? "paid";
  const userId = options.userId ?? buyer1;
  const sellerId = options.sellerId ?? seller1;
  const items = options.items ?? [
    {
      productId: productAId,
      title: "Widget A",
      image: "https://example.com/a.png",
      price: 100000,
      quantity: 1,
    },
  ];
  const subtotal =
    options.subtotal ??
    items.reduce((sum, item) => sum + item.price * item.quantity, 0);

  const history: { status: OrderStatus; at: Date; by: string }[] = [
    { status: "pending_payment", at: new Date(), by: userId },
  ];
  if (status !== "pending_payment") {
    history.push({ status, at: new Date(), by: "system" });
  }

  return Order.create({
    userId,
    sellerId,
    paymentId: options.payment._id,
    items,
    subtotal,
    shippingAddress,
    status,
    statusHistory: history,
  });
}

beforeAll(async () => {
  ctx = await createTestContext("ecommerce_test_m7");
  await Payment.createIndexes();
});

afterAll(async () => {
  await ctx.close();
});

beforeEach(async () => {
  await Promise.all([
    User.deleteMany({}),
    Product.deleteMany({}),
    Order.deleteMany({}),
    Payment.deleteMany({}),
  ]);
  tranCounter = 0;

  await createTestUser(admin, "admin");
  await createTestUser(buyer1, "user");
  await createTestUser(buyer2, "user");
  await createTestUser(seller1, "seller");
  await createTestUser(seller2, "seller");

  adminToken = await ctx.tokenFor(admin, { role: "admin" });
  buyerToken = await ctx.tokenFor(buyer1, { role: "user" });
  sellerToken = await ctx.tokenFor(seller1, { role: "seller" });

  productAId = (
    await Product.create({
      sellerId: seller1,
      title: "Widget A",
      description: "A",
      category: "tools",
      images: [],
      price: 50000,
      stock: 10,
    })
  )._id;
  productBId = (
    await Product.create({
      sellerId: seller2,
      title: "Widget B",
      description: "B",
      category: "books",
      images: [],
      price: 50000,
      stock: 10,
    })
  )._id;
});

describe("admin access", () => {
  it("requires the admin role for every admin endpoint", async () => {
    const endpoints = [
      "/api/admin/orders",
      "/api/admin/payments",
      "/api/admin/stats",
    ];

    for (const endpoint of endpoints) {
      expect((await request(ctx.app).get(endpoint)).status).toBe(401);
      expect(
        (
          await request(ctx.app)
            .get(endpoint)
            .set(bearer(buyerToken))
        ).status,
      ).toBe(403);
      expect(
        (
          await request(ctx.app)
            .get(endpoint)
            .set(bearer(sellerToken))
        ).status,
      ).toBe(403);
      expect(
        (
          await request(ctx.app)
            .get(endpoint)
            .set(bearer(adminToken))
        ).status,
      ).toBe(200);
    }

    const reviewPath = "/api/admin/payments/000000000000000000000000/review";
    expect((await request(ctx.app).patch(reviewPath)).status).toBe(401);
    expect(
      (
        await request(ctx.app)
          .patch(reviewPath)
          .set(bearer(buyerToken))
      ).status,
    ).toBe(403);
    expect(
      (
        await request(ctx.app)
          .patch(reviewPath)
          .set(bearer(adminToken))
      ).status,
    ).toBe(404);
  });

  it("gives an old token 403 after the user is banned and allows it again after unban", async () => {
    expect(
      (
        await request(ctx.app)
          .get("/api/orders")
          .set(bearer(buyerToken))
      ).status,
    ).toBe(200);

    await User.updateOne({ _id: buyer1 }, { $set: { banned: true } });
    expect(
      (
        await request(ctx.app)
          .get("/api/orders")
          .set(bearer(buyerToken))
      ).status,
    ).toBe(403);

    await User.updateOne({ _id: buyer1 }, { $set: { banned: false } });
    expect(
      (
        await request(ctx.app)
          .get("/api/orders")
          .set(bearer(buyerToken))
      ).status,
    ).toBe(200);
  });
});

describe("admin orders and payments", () => {
  it("lists orders with pagination, status filter and user summaries", async () => {
    for (let index = 0; index < 22; index += 1) {
      const status: OrderStatus =
        index < 15 ? "paid" : index < 20 ? "completed" : "pending_payment";
      const payment = await createPayment({
        status: status === "pending_payment" ? "pending" : "paid",
        userId: index % 2 === 0 ? buyer1 : buyer2,
      });
      await createOrder({
        payment,
        status,
        userId: index % 2 === 0 ? buyer1 : buyer2,
        sellerId: index % 2 === 0 ? seller1 : seller2,
      });
    }

    const page1 = await request(ctx.app)
      .get("/api/admin/orders")
      .set(bearer(adminToken));
    expect(page1.status).toBe(200);
    expect(page1.body.page).toBe(1);
    expect(page1.body.pageSize).toBe(20);
    expect(page1.body.total).toBe(22);
    expect(page1.body.totalPages).toBe(2);
    expect(page1.body.orders).toHaveLength(20);
    expect(page1.body.orders[0].buyer).toMatchObject({
      id: expect.any(String),
      name: expect.any(String),
      email: expect.any(String),
    });
    expect(page1.body.orders[0].seller).toMatchObject({
      id: expect.any(String),
      name: expect.any(String),
      email: expect.any(String),
    });
    expect(page1.body.orders[0].payment).toMatchObject({
      tranId: expect.any(String),
      status: expect.any(String),
      needsReview: false,
    });
    expect(page1.body.orders[0]).not.toHaveProperty("gatewayResponse");

    const page2 = await request(ctx.app)
      .get("/api/admin/orders")
      .query({ page: 2 })
      .set(bearer(adminToken));
    expect(page2.body.orders).toHaveLength(2);
    expect(page2.body.page).toBe(2);

    const completed = await request(ctx.app)
      .get("/api/admin/orders")
      .query({ status: "completed" })
      .set(bearer(adminToken));
    expect(completed.body.total).toBe(5);
    expect(completed.body.orders).toHaveLength(5);
    expect(
      completed.body.orders.every(
        (order: { status: string }) => order.status === "completed",
      ),
    ).toBe(true);

    expect(
      (
        await request(ctx.app)
          .get("/api/admin/orders")
          .query({ status: "bad" })
          .set(bearer(adminToken))
      ).status,
    ).toBe(400);
    expect(
      (
        await request(ctx.app)
          .get("/api/admin/orders")
          .query({ page: 0 })
          .set(bearer(adminToken))
      ).status,
    ).toBe(400);
  });

  it("lists payments with pagination, status filter, buyer and gateway response", async () => {
    const normalStatuses: PaymentStatus[] = [
      ...Array.from({ length: 11 }, () => "paid" as const),
      ...Array.from({ length: 4 }, () => "pending" as const),
      ...Array.from({ length: 3 }, () => "failed" as const),
      ...Array.from({ length: 2 }, () => "cancelled" as const),
    ];

    for (let index = 0; index < normalStatuses.length; index += 1) {
      await createPayment({
        status: normalStatuses[index],
        userId: index % 2 === 0 ? buyer1 : buyer2,
      });
    }

    const heldPayment = await createPayment({
      status: "paid",
      userId: buyer1,
      needsReview: true,
      reviewReason: "high_risk",
      gatewayResponse: { status: "VALID", tran_id: "RAW-1" },
    });
    const heldPaymentId = heldPayment._id.toString();

    const page1 = await request(ctx.app)
      .get("/api/admin/payments")
      .set(bearer(adminToken));
    expect(page1.status).toBe(200);
    expect(page1.body.pageSize).toBe(20);
    expect(page1.body.total).toBe(21);
    expect(page1.body.totalPages).toBe(2);
    expect(page1.body.payments).toHaveLength(20);

    const held = page1.body.payments.find(
      (payment: { id: string }) => payment.id === heldPaymentId,
    );
    expect(held).toMatchObject({
      needsReview: true,
      reviewReason: "high_risk",
      gatewayResponse: { status: "VALID", tran_id: "RAW-1" },
    });
    expect(held.buyer).toMatchObject({
      id: buyer1,
      email: `${buyer1}@example.com`,
    });

    const page2 = await request(ctx.app)
      .get("/api/admin/payments")
      .query({ page: 2 })
      .set(bearer(adminToken));
    expect(page2.body.payments).toHaveLength(1);

    const paid = await request(ctx.app)
      .get("/api/admin/payments")
      .query({ status: "paid" })
      .set(bearer(adminToken));
    expect(paid.body.total).toBe(12);
    expect(paid.body.payments).toHaveLength(12);
    expect(
      paid.body.payments.every(
        (payment: { status: string }) => payment.status === "paid",
      ),
    ).toBe(true);

    const failed = await request(ctx.app)
      .get("/api/admin/payments")
      .query({ status: "failed" })
      .set(bearer(adminToken));
    expect(failed.body.total).toBe(3);

    expect(
      (
        await request(ctx.app)
          .get("/api/admin/payments")
          .query({ status: "bad" })
          .set(bearer(adminToken))
      ).status,
    ).toBe(400);
  });

  it("clears review flags and unblocks seller approval", async () => {
    const highRisk = await createPayment({
      status: "paid",
      needsReview: true,
      reviewReason: "high_risk",
      userId: buyer1,
    });
    const highRiskOrder = await createOrder({
      payment: highRisk,
      sellerId: seller1,
      status: "paid",
    });
    const refundDue = await createPayment({
      status: "paid",
      needsReview: true,
      reviewReason: "refund_due",
      userId: buyer2,
    });
    const refundOrder = await createOrder({
      payment: refundDue,
      sellerId: seller2,
      status: "paid",
      userId: buyer2,
    });

    const blocked = await request(ctx.app)
      .patch(`/api/seller/orders/${highRiskOrder._id.toString()}/status`)
      .set(bearer(sellerToken))
      .send({ status: "approved" });
    expect(blocked.status).toBe(409);
    expect(blocked.body.error.code).toBe("PAYMENT_UNDER_REVIEW");

    const review = await request(ctx.app)
      .patch(`/api/admin/payments/${highRisk._id.toString()}/review`)
      .set(bearer(adminToken));
    expect(review.status).toBe(200);
    expect(review.body.payment).toMatchObject({
      id: highRisk._id.toString(),
      needsReview: false,
      reviewReason: null,
    });

    const stored = await Payment.findById(highRisk._id).lean();
    expect(stored?.needsReview).toBe(false);
    expect(stored?.reviewReason).toBeUndefined();

    const approved = await request(ctx.app)
      .patch(`/api/seller/orders/${highRiskOrder._id.toString()}/status`)
      .set(bearer(sellerToken))
      .send({ status: "approved" });
    expect(approved.status).toBe(200);
    expect(approved.body.order.status).toBe("approved");

    const seller2Token = await ctx.tokenFor(seller2, { role: "seller" });
    const refundBlocked = await request(ctx.app)
      .patch(`/api/seller/orders/${refundOrder._id.toString()}/status`)
      .set(bearer(seller2Token))
      .send({ status: "approved" });
    expect(refundBlocked.status).toBe(409);
    const refundReview = await request(ctx.app)
      .patch(`/api/admin/payments/${refundDue._id.toString()}/review`)
      .set(bearer(adminToken));
    expect(refundReview.status).toBe(200);
    const refundApproved = await request(ctx.app)
      .patch(`/api/seller/orders/${refundOrder._id.toString()}/status`)
      .set(bearer(seller2Token))
      .send({ status: "approved" });
    expect(refundApproved.status).toBe(200);

    const idempotent = await request(ctx.app)
      .patch(`/api/admin/payments/${highRisk._id.toString()}/review`)
      .set(bearer(adminToken));
    expect(idempotent.status).toBe(200);

    expect(
      (
        await request(ctx.app)
          .patch("/api/admin/payments/not-an-id/review")
          .set(bearer(adminToken))
      ).status,
    ).toBe(404);
    expect(
      (
        await request(ctx.app)
          .patch("/api/admin/payments/000000000000000000000000/review")
          .set(bearer(adminToken))
      ).status,
    ).toBe(404);
  });
});

describe("admin stats", () => {
  it("matches the fixture data and counts revenue from paid payments only", async () => {
    const itemA = (quantity: number): OrderItemDoc => ({
      productId: productAId,
      title: "Widget A",
      image: "https://example.com/a.png",
      price: 50000,
      quantity,
    });
    const itemB = (price: number, quantity = 1): OrderItemDoc => ({
      productId: productBId,
      title: "Widget B",
      image: "https://example.com/b.png",
      price,
      quantity,
    });

    const p1 = await createPayment({ status: "paid", amount: 150000 });
    await createOrder({
      payment: p1,
      status: "paid",
      userId: buyer1,
      sellerId: seller1,
      items: [itemA(2), itemB(50000, 1)],
      subtotal: 150000,
    });

    const p2 = await createPayment({ status: "paid", amount: 250000 });
    await createOrder({
      payment: p2,
      status: "approved",
      userId: buyer2,
      sellerId: seller2,
      items: [itemA(1), itemB(200000, 1)],
      subtotal: 250000,
    });

    const p3 = await createPayment({ status: "paid", amount: 100000 });
    await createOrder({
      payment: p3,
      status: "completed",
      userId: buyer1,
      sellerId: seller1,
      items: [itemA(2)],
      subtotal: 100000,
    });

    const p4 = await createPayment({ status: "pending", amount: 500000 });
    await createOrder({
      payment: p4,
      status: "pending_payment",
      userId: buyer1,
      sellerId: seller1,
      items: [itemB(50000, 1)],
      subtotal: 50000,
    });

    const p5 = await createPayment({ status: "failed", amount: 300000 });
    await createOrder({
      payment: p5,
      status: "cancelled",
      userId: buyer2,
      sellerId: seller2,
      items: [itemA(1)],
      subtotal: 50000,
    });

    await createPayment({ status: "cancelled", amount: 400000 });

    const res = await request(ctx.app)
      .get("/api/admin/stats")
      .set(bearer(adminToken));

    expect(res.status).toBe(200);
    expect(res.body.revenue).toBe(500000);
    expect(res.body.currency).toBe("BDT");
    expect(res.body.ordersByStatus).toEqual({
      pending_payment: 1,
      paid: 1,
      approved: 1,
      completed: 1,
      cancelled: 1,
    });
    expect(res.body.usersByRole).toEqual({
      user: 2,
      seller: 2,
      admin: 1,
    });
    expect(res.body.topProducts).toHaveLength(2);
    expect(res.body.topProducts[0]).toMatchObject({
      productId: productAId.toString(),
      title: "Widget A",
      quantity: 5,
      revenue: 250000,
    });
    expect(res.body.topProducts[1]).toMatchObject({
      productId: productBId.toString(),
      title: "Widget B",
      quantity: 2,
      revenue: 250000,
    });
  });
});
