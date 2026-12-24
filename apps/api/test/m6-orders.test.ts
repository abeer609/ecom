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
import { Order } from "../src/models/Order";
import { Payment } from "../src/models/Payment";
import { Product } from "../src/models/Product";
import { User } from "../src/models/User";
import type { OrderStatus } from "@ecom/shared";
import {
  createTestContext,
  createTestUser,
  type TestContext,
} from "./helpers";

const buyer = "6b2cfba71a3ecce0a5950b01";
const otherBuyer = "6b2cfba71a3ecce0a5950b02";
const sellerA = "6b2cfba71a3ecce0a5950b03";
const sellerB = "6b2cfba71a3ecce0a5950b04";

const shippingAddress = {
  name: "Buyer Name",
  phone: "01700000000",
  address: "1 Road",
  city: "Dhaka",
  postcode: "1200",
  country: "Bangladesh",
};

let ctx: TestContext;
let buyerToken: string;
let otherBuyerToken: string;
let sellerAToken: string;
let sellerBToken: string;
let productAId: Types.ObjectId;
let productBId: Types.ObjectId;
let tranCounter = 0;

function bearer(token: string) {
  return { Authorization: `Bearer ${token}` };
}

function nextTranId() {
  tranCounter += 1;
  return `TR6-${Date.now()}-${tranCounter}`;
}

async function createOrder(options: {
  userId: string;
  sellerId: string;
  status: OrderStatus;
  needsReview?: boolean;
  reviewReason?: string;
}) {
  const { userId, sellerId, status } = options;
  const needsReview = options.needsReview ?? false;
  const paymentStatus =
    status === "pending_payment"
      ? "pending"
      : status === "cancelled"
        ? "failed"
        : "paid";

  const payment = await Payment.create({
    userId,
    tranId: nextTranId(),
    amount: 100000,
    currency: "BDT",
    status: paymentStatus,
    needsReview,
    reviewReason: options.reviewReason,
    paidAt: paymentStatus === "paid" ? new Date() : undefined,
  });

  const productId = sellerId === sellerA ? productAId : productBId;
  const history: { status: OrderStatus; at: Date; by: string }[] = [
    { status: "pending_payment", at: new Date(), by: userId },
  ];
  if (status === "paid" || status === "approved" || status === "completed") {
    history.push({ status: "paid", at: new Date(), by: "system" });
  }
  if (status === "approved" || status === "completed") {
    history.push({ status: "approved", at: new Date(), by: sellerId });
  }
  if (status === "completed") {
    history.push({ status: "completed", at: new Date(), by: sellerId });
  }
  if (status === "cancelled") {
    history.push({ status: "cancelled", at: new Date(), by: "system" });
  }

  const order = await Order.create({
    userId,
    sellerId,
    paymentId: payment._id,
    items: [
      {
        productId,
        title: "Widget",
        image: "https://example.com/widget.png",
        price: 100000,
        quantity: 1,
      },
    ],
    subtotal: 100000,
    shippingAddress,
    status,
    statusHistory: history,
  });

  return { order, payment };
}

beforeAll(async () => {
  ctx = await createTestContext("ecommerce_test_m6");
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

  await createTestUser(buyer, "user");
  await createTestUser(otherBuyer, "user");
  await createTestUser(sellerA, "seller");
  await createTestUser(sellerB, "seller");

  buyerToken = await ctx.tokenFor(buyer, { role: "user" });
  otherBuyerToken = await ctx.tokenFor(otherBuyer, { role: "user" });
  sellerAToken = await ctx.tokenFor(sellerA, { role: "seller" });
  sellerBToken = await ctx.tokenFor(sellerB, { role: "seller" });

  productAId = (
    await Product.create({
      sellerId: sellerA,
      title: "Widget A",
      description: "A",
      category: "tools",
      images: [],
      price: 100000,
      stock: 5,
    })
  )._id;
  productBId = (
    await Product.create({
      sellerId: sellerB,
      title: "Widget B",
      description: "B",
      category: "tools",
      images: [],
      price: 100000,
      stock: 5,
    })
  )._id;
});

describe("buyer orders", () => {
  it("requires auth and returns only the buyer's own orders and detail", async () => {
    const paid = await createOrder({ userId: buyer, sellerId: sellerA, status: "paid" });
    await createOrder({ userId: buyer, sellerId: sellerA, status: "approved" });
    await createOrder({ userId: buyer, sellerId: sellerA, status: "completed" });
    await createOrder({ userId: buyer, sellerId: sellerA, status: "pending_payment" });
    await createOrder({ userId: buyer, sellerId: sellerA, status: "cancelled" });
    const other = await createOrder({
      userId: otherBuyer,
      sellerId: sellerB,
      status: "paid",
    });

    expect((await request(ctx.app).get("/api/orders")).status).toBe(401);

    const mine = await request(ctx.app)
      .get("/api/orders")
      .set(bearer(buyerToken));
    expect(mine.status).toBe(200);
    expect(mine.body.orders).toHaveLength(5);
    expect(
      mine.body.orders.every(
        (order: { userId: string }) => order.userId === buyer,
      ),
    ).toBe(true);
    expect(
      mine.body.orders.map((order: { status: string }) => order.status).sort(),
    ).toEqual(["approved", "cancelled", "completed", "paid", "pending_payment"]);

    const theirs = await request(ctx.app)
      .get("/api/orders")
      .set(bearer(otherBuyerToken));
    expect(theirs.body.orders).toHaveLength(1);
    expect(theirs.body.orders[0].id).toBe(other.order._id.toString());

    const detail = await request(ctx.app)
      .get(`/api/orders/${paid.order._id.toString()}`)
      .set(bearer(buyerToken));
    expect(detail.status).toBe(200);
    expect(detail.body.order).toMatchObject({
      id: paid.order._id.toString(),
      userId: buyer,
      sellerId: sellerA,
      status: "paid",
      subtotal: 100000,
      shippingAddress,
      payment: {
        tranId: paid.payment.tranId,
        status: "paid",
        needsReview: false,
        reviewReason: null,
      },
    });
    expect(detail.body.order.items[0]).toMatchObject({
      title: "Widget",
      image: "https://example.com/widget.png",
      price: 100000,
      quantity: 1,
    });
    expect(
      detail.body.order.statusHistory.map((entry: { status: string }) => entry.status),
    ).toEqual(["pending_payment", "paid"]);
    expect(detail.body.order.payment).not.toHaveProperty("gatewayResponse");

    const forbidden = await request(ctx.app)
      .get(`/api/orders/${other.order._id.toString()}`)
      .set(bearer(buyerToken));
    expect(forbidden.status).toBe(404);
    expect((await request(ctx.app).get("/api/orders/not-an-id").set(bearer(buyerToken))).status).toBe(404);
    expect(
      (
        await request(ctx.app)
          .get("/api/orders/000000000000000000000000")
          .set(bearer(buyerToken))
      ).status,
    ).toBe(404);

    const ownDetail = await request(ctx.app)
      .get(`/api/orders/${other.order._id.toString()}`)
      .set(bearer(otherBuyerToken));
    expect(ownDetail.status).toBe(200);
  });
});

describe("seller orders", () => {
  it("returns only the seller's own paid or later orders", async () => {
    await createOrder({ userId: buyer, sellerId: sellerA, status: "pending_payment" });
    await createOrder({ userId: buyer, sellerId: sellerA, status: "paid" });
    await createOrder({ userId: buyer, sellerId: sellerA, status: "approved" });
    await createOrder({ userId: buyer, sellerId: sellerA, status: "completed" });
    await createOrder({ userId: buyer, sellerId: sellerA, status: "cancelled" });
    await createOrder({
      userId: buyer,
      sellerId: sellerA,
      status: "paid",
      needsReview: true,
      reviewReason: "high_risk",
    });
    await createOrder({ userId: buyer, sellerId: sellerB, status: "paid" });

    expect((await request(ctx.app).get("/api/seller/orders")).status).toBe(401);
    expect(
      (
        await request(ctx.app)
          .get("/api/seller/orders")
          .set(bearer(buyerToken))
      ).status,
    ).toBe(403);

    const res = await request(ctx.app)
      .get("/api/seller/orders")
      .set(bearer(sellerAToken));
    expect(res.status).toBe(200);
    expect(res.body.orders).toHaveLength(4);
    expect(
      res.body.orders.every(
        (order: { sellerId: string }) => order.sellerId === sellerA,
      ),
    ).toBe(true);
    expect(
      res.body.orders.map((order: { status: string }) => order.status).sort(),
    ).toEqual(["approved", "completed", "paid", "paid"]);
    expect(
      res.body.orders.some(
        (order: { payment: { needsReview: boolean } }) =>
          order.payment.needsReview,
      ),
    ).toBe(true);

    const otherRes = await request(ctx.app)
      .get("/api/seller/orders")
      .set(bearer(sellerBToken));
    expect(otherRes.body.orders).toHaveLength(1);
    expect(otherRes.body.orders[0].sellerId).toBe(sellerB);
  });

  it("moves paid to approved to completed and records history", async () => {
    const paid = await createOrder({ userId: buyer, sellerId: sellerA, status: "paid" });
    const otherSellerOrder = await createOrder({
      userId: buyer,
      sellerId: sellerB,
      status: "paid",
    });

    expect(
      (
        await request(ctx.app)
          .patch(`/api/seller/orders/${paid.order._id.toString()}/status`)
          .send({ status: "approved" })
      ).status,
    ).toBe(401);
    expect(
      (
        await request(ctx.app)
          .patch(`/api/seller/orders/${paid.order._id.toString()}/status`)
          .set(bearer(buyerToken))
          .send({ status: "approved" })
      ).status,
    ).toBe(403);
    expect(
      (
        await request(ctx.app)
          .patch(`/api/seller/orders/${otherSellerOrder.order._id.toString()}/status`)
          .set(bearer(sellerAToken))
          .send({ status: "approved" })
      ).status,
    ).toBe(404);

    const approved = await request(ctx.app)
      .patch(`/api/seller/orders/${paid.order._id.toString()}/status`)
      .set(bearer(sellerAToken))
      .send({ status: "approved" });
    expect(approved.status).toBe(200);
    expect(approved.body.order.status).toBe("approved");
    expect(approved.body.order.statusHistory).toHaveLength(3);
    expect(approved.body.order.statusHistory[2]).toMatchObject({
      status: "approved",
      by: sellerA,
    });

    const completed = await request(ctx.app)
      .patch(`/api/seller/orders/${paid.order._id.toString()}/status`)
      .set(bearer(sellerAToken))
      .send({ status: "completed" });
    expect(completed.status).toBe(200);
    expect(completed.body.order.status).toBe("completed");
    expect(completed.body.order.statusHistory).toHaveLength(4);
    expect(completed.body.order.statusHistory[3]).toMatchObject({
      status: "completed",
      by: sellerA,
    });

    const stored = await Order.findById(paid.order._id).lean();
    expect(stored?.status).toBe("completed");
    expect(stored?.statusHistory).toHaveLength(4);

    const buyerDetail = await request(ctx.app)
      .get(`/api/orders/${paid.order._id.toString()}`)
      .set(bearer(buyerToken));
    expect(buyerDetail.body.order.status).toBe("completed");

    const invalidBody = await request(ctx.app)
      .patch(`/api/seller/orders/${otherSellerOrder.order._id.toString()}/status`)
      .set(bearer(sellerBToken))
      .send({ status: "paid" });
    expect(invalidBody.status).toBe(400);
    expect(invalidBody.body.error.code).toBe("VALIDATION_ERROR");

    expect(
      (
        await request(ctx.app)
          .patch("/api/seller/orders/not-an-id/status")
          .set(bearer(sellerAToken))
          .send({ status: "approved" })
      ).status,
    ).toBe(404);
    expect(
      (
        await request(ctx.app)
          .patch("/api/seller/orders/000000000000000000000000/status")
          .set(bearer(sellerAToken))
          .send({ status: "approved" })
      ).status,
    ).toBe(404);
  });

  it("returns 409 when skipping or repeating a status", async () => {
    const paid = await createOrder({ userId: buyer, sellerId: sellerA, status: "paid" });
    const approved = await createOrder({ userId: buyer, sellerId: sellerA, status: "approved" });
    const completed = await createOrder({ userId: buyer, sellerId: sellerA, status: "completed" });
    const cancelled = await createOrder({ userId: buyer, sellerId: sellerA, status: "cancelled" });
    const pending = await createOrder({ userId: buyer, sellerId: sellerA, status: "pending_payment" });

    const skip = await request(ctx.app)
      .patch(`/api/seller/orders/${paid.order._id.toString()}/status`)
      .set(bearer(sellerAToken))
      .send({ status: "completed" });
    expect(skip.status).toBe(409);
    expect(skip.body.error.code).toBe("INVALID_STATUS_TRANSITION");
    const paidStored = await Order.findById(paid.order._id).lean();
    expect(paidStored?.status).toBe("paid");
    expect(paidStored?.statusHistory).toHaveLength(2);

    const cases: { id: string; target: "approved" | "completed" }[] = [
      { id: approved.order._id.toString(), target: "approved" },
      { id: completed.order._id.toString(), target: "completed" },
      { id: completed.order._id.toString(), target: "approved" },
      { id: cancelled.order._id.toString(), target: "approved" },
      { id: pending.order._id.toString(), target: "approved" },
    ];

    for (const testCase of cases) {
      const res = await request(ctx.app)
        .patch(`/api/seller/orders/${testCase.id}/status`)
        .set(bearer(sellerAToken))
        .send({ status: testCase.target });
      expect(res.status).toBe(409);
      expect(res.body.error.code).toBe("INVALID_STATUS_TRANSITION");
    }
  });

  it("blocks approving held high-risk and refund-due orders until review is cleared", async () => {
    const highRisk = await createOrder({
      userId: buyer,
      sellerId: sellerA,
      status: "paid",
      needsReview: true,
      reviewReason: "high_risk",
    });
    const refundDue = await createOrder({
      userId: buyer,
      sellerId: sellerA,
      status: "paid",
      needsReview: true,
      reviewReason: "refund_due",
    });

    for (const held of [highRisk, refundDue]) {
      const res = await request(ctx.app)
        .patch(`/api/seller/orders/${held.order._id.toString()}/status`)
        .set(bearer(sellerAToken))
        .send({ status: "approved" });
      expect(res.status).toBe(409);
      expect(res.body.error.code).toBe("PAYMENT_UNDER_REVIEW");
      const stored = await Order.findById(held.order._id).lean();
      expect(stored?.status).toBe("paid");
      expect(stored?.statusHistory).toHaveLength(2);
    }

    await Payment.updateOne(
      { _id: highRisk.payment._id },
      { $set: { needsReview: false, reviewReason: undefined } },
    );

    const approved = await request(ctx.app)
      .patch(`/api/seller/orders/${highRisk.order._id.toString()}/status`)
      .set(bearer(sellerAToken))
      .send({ status: "approved" });
    expect(approved.status).toBe(200);
    expect(approved.body.order.status).toBe("approved");
  });
});
