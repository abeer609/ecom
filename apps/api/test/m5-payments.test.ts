import request from "supertest";
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
} from "vitest";
import { Cart } from "../src/models/Cart";
import { Order } from "../src/models/Order";
import { Payment } from "../src/models/Payment";
import { Product } from "../src/models/Product";
import { User } from "../src/models/User";
import {
  SslCommerzError,
  type SslCommerzClient,
  type SslCommerzSessionRequest,
  type SslCommerzValidationResponse,
} from "../src/services/sslcommerz";
import {
  createTestContext,
  createTestUser,
  type TestContext,
} from "./helpers";

const buyer = "6b2cfba71a3ecce0a5950a01";
const otherBuyer = "6b2cfba71a3ecce0a5950a02";
const sellerA = "6b2cfba71a3ecce0a5950a03";
const sellerB = "6b2cfba71a3ecce0a5950a04";

const shippingAddress = {
  name: "Buyer Name",
  phone: "01700000000",
  address: "1 Road",
  city: "Dhaka",
  postcode: "1200",
  country: "Bangladesh",
};

function createFakeGateway() {
  const sessionRequests: SslCommerzSessionRequest[] = [];
  const validationCalls: string[] = [];
  let sessionError: Error | null = null;
  let validator: (
    valId: string,
  ) => Promise<SslCommerzValidationResponse> = async () => ({
    status: "INVALID",
  });

  const client: SslCommerzClient = {
    async createSession(input) {
      sessionRequests.push(input);
      if (sessionError) {
        throw sessionError;
      }
      return {
        gatewayUrl: `https://sandbox.sslcommerz.test/pay/${input.tranId}`,
        raw: { status: "SUCCESS" },
      };
    },
    async validate(valId) {
      validationCalls.push(valId);
      return validator(valId);
    },
  };

  return {
    client,
    sessionRequests,
    validationCalls,
    setSessionError(error: Error | null) {
      sessionError = error;
    },
    setValidator(
      next: (
        valId: string,
      ) => SslCommerzValidationResponse | Promise<SslCommerzValidationResponse>,
    ) {
      validator = async (valId) => next(valId);
    },
  };
}

function validValidation(
  tranId: string,
  amountPaisa: number,
  overrides: Partial<SslCommerzValidationResponse> = {},
): SslCommerzValidationResponse {
  return {
    status: "VALID",
    tran_id: tranId,
    currency_type: "BDT",
    currency_amount: (amountPaisa / 100).toFixed(2),
    val_id: "VAL123",
    bank_tran_id: "BANK123",
    card_type: "VISA",
    risk_level: "0",
    ...overrides,
  };
}

let ctx: TestContext;
let gateway: ReturnType<typeof createFakeGateway>;
let buyerToken: string;
let otherBuyerToken: string;

function product(
  overrides: Partial<{
    sellerId: string;
    title: string;
    description: string;
    category: string;
    images: string[];
    price: number;
    stock: number;
    isDeleted: boolean;
  }> = {},
) {
  return {
    sellerId: sellerA,
    title: "Widget",
    description: "A useful widget",
    category: "tools",
    images: ["https://example.com/widget.png"],
    price: 125000,
    stock: 5,
    ...overrides,
  };
}

function bearer(token: string) {
  return { Authorization: `Bearer ${token}` };
}

async function addToCart(
  token: string,
  productId: string,
  quantity: number,
) {
  return request(ctx.app)
    .put(`/api/cart/items/${productId}`)
    .set(bearer(token))
    .send({ quantity });
}

async function checkout(token: string) {
  return request(ctx.app)
    .post("/api/checkout")
    .set(bearer(token))
    .send({ shippingAddress });
}

async function postCallback(
  path: "success" | "fail" | "cancel" | "ipn",
  body: Record<string, string>,
) {
  return request(ctx.app)
    .post(`/api/payments/sslcommerz/${path}`)
    .type("form")
    .send(body);
}

beforeAll(async () => {
  gateway = createFakeGateway();
  ctx = await createTestContext("ecommerce_test_m5", {
    sslcommerz: gateway.client,
    apiPublicUrl: "http://api.test",
  });
  await Payment.createIndexes();
  await Cart.createIndexes();
});

afterAll(async () => {
  await ctx.close();
});

beforeEach(async () => {
  await Promise.all([
    User.deleteMany({}),
    Product.deleteMany({}),
    Cart.deleteMany({}),
    Order.deleteMany({}),
    Payment.deleteMany({}),
  ]);
  gateway.sessionRequests.length = 0;
  gateway.validationCalls.length = 0;
  gateway.setSessionError(null);
  gateway.setValidator(async () => ({ status: "INVALID" }));

  await createTestUser(buyer, "user");
  await createTestUser(otherBuyer, "user");
  await createTestUser(sellerA, "seller");
  await createTestUser(sellerB, "seller");

  buyerToken = await ctx.tokenFor(buyer, { role: "user" });
  otherBuyerToken = await ctx.tokenFor(otherBuyer, { role: "user" });
});

describe("checkout", () => {
  it("requires auth and validates the cart and request body", async () => {
    expect((await checkout("bad")).status).toBe(401);

    const noCart = await checkout(buyerToken);
    expect(noCart.status).toBe(400);
    expect(noCart.body.error.code).toBe("VALIDATION_ERROR");

    const invalidBody = await request(ctx.app)
      .post("/api/checkout")
      .set(bearer(buyerToken))
      .send({ shippingAddress: { name: "Only name" } });
    expect(invalidBody.status).toBe(400);
    expect(invalidBody.body.error.code).toBe("VALIDATION_ERROR");

    const created = await Product.create(product({ stock: 1 }));
    await addToCart(buyerToken, created._id.toString(), 1);
    await Product.updateOne({ _id: created._id }, { $set: { stock: 0 } });
    const noStock = await checkout(buyerToken);
    expect(noStock.status).toBe(400);
    expect(noStock.body.error.code).toBe("VALIDATION_ERROR");

    await Product.updateOne({ _id: created._id }, { $set: { stock: 2 } });
    await User.updateOne({ _id: sellerA }, { $set: { banned: true } });
    const banned = await checkout(buyerToken);
    expect(banned.status).toBe(400);
    expect(banned.body.error.code).toBe("VALIDATION_ERROR");

    await User.updateOne({ _id: sellerA }, { $set: { banned: false } });
    await Product.updateOne({ _id: created._id }, { $set: { isDeleted: true } });
    const deleted = await checkout(buyerToken);
    expect(deleted.status).toBe(400);
  });

  it("enforces the gateway total limits", async () => {
    const cheap = await Product.create(
      product({ title: "Cheap", price: 900, stock: 5 }),
    );
    await addToCart(buyerToken, cheap._id.toString(), 1);
    const tooLow = await checkout(buyerToken);
    expect(tooLow.status).toBe(400);
    expect(tooLow.body.error.message).toMatch(/10 and 500,000/);

    await Product.deleteMany({});
    await Cart.deleteMany({});
    const expensive = await Product.create(
      product({ title: "Expensive", price: 50_000_001, stock: 5 }),
    );
    await addToCart(buyerToken, expensive._id.toString(), 1);
    const tooHigh = await checkout(buyerToken);
    expect(tooHigh.status).toBe(400);
    expect(tooHigh.body.error.message).toMatch(/10 and 500,000/);
  });

  it("creates one payment and one order per seller and builds the gateway request", async () => {
    const first = await Product.create(
      product({
        title: "First",
        sellerId: sellerA,
        price: 100000,
        stock: 5,
        category: "tools",
        images: ["https://example.com/first.png"],
      }),
    );
    const second = await Product.create(
      product({
        title: "Second",
        sellerId: sellerB,
        price: 200000,
        stock: 4,
        category: "books",
        images: ["https://example.com/second.png"],
      }),
    );
    await addToCart(buyerToken, first._id.toString(), 1);
    await addToCart(buyerToken, second._id.toString(), 1);

    const res = await checkout(buyerToken);

    expect(res.status).toBe(200);
    expect(res.body.tranId).toEqual(expect.any(String));
    expect(res.body.tranId.length).toBeLessThanOrEqual(30);
    expect(res.body.gatewayUrl).toBe(
      `https://sandbox.sslcommerz.test/pay/${res.body.tranId}`,
    );

    expect(gateway.sessionRequests).toHaveLength(1);
    expect(gateway.sessionRequests[0]).toMatchObject({
      totalAmountPaisa: 300000,
      currency: "BDT",
      tranId: res.body.tranId,
      successUrl: "http://api.test/api/payments/sslcommerz/success",
      failUrl: "http://api.test/api/payments/sslcommerz/fail",
      cancelUrl: "http://api.test/api/payments/sslcommerz/cancel",
      ipnUrl: "http://api.test/api/payments/sslcommerz/ipn",
      customerName: shippingAddress.name,
      customerEmail: `${buyer}@example.com`,
      customerAddress: shippingAddress.address,
      customerCity: shippingAddress.city,
      customerPostcode: shippingAddress.postcode,
      customerCountry: shippingAddress.country,
      customerPhone: shippingAddress.phone,
      numberOfItems: 2,
      productName: `Order ${res.body.tranId}`,
    });

    const payments = await Payment.find({ tranId: res.body.tranId }).lean();
    expect(payments).toHaveLength(1);
    expect(payments[0]).toMatchObject({
      userId: expect.anything(),
      tranId: res.body.tranId,
      amount: 300000,
      currency: "BDT",
      status: "pending",
      needsReview: false,
    });

    const orders = await Order.find({ paymentId: payments[0]._id })
      .sort({ subtotal: 1 })
      .lean();
    expect(orders).toHaveLength(2);
    expect(orders.every((order) => order.status === "pending_payment")).toBe(
      true,
    );
    expect(
      orders.every(
        (order) => order.paymentId.toString() === payments[0]._id.toString(),
      ),
    ).toBe(true);
    expect(orders.map((order) => order.subtotal)).toEqual([100000, 200000]);
    expect(
      orders.map((order) => order.sellerId.toString()).sort(),
    ).toEqual([sellerA, sellerB].sort());
    expect(orders[0].items[0]).toMatchObject({
      title: "First",
      image: "https://example.com/first.png",
      price: 100000,
      quantity: 1,
    });
    expect(orders[1].items[0]).toMatchObject({
      title: "Second",
      image: "https://example.com/second.png",
      price: 200000,
      quantity: 1,
    });
    expect(orders[0].shippingAddress).toEqual(shippingAddress);
    expect(orders[0].statusHistory).toHaveLength(1);
    expect(orders[0].statusHistory[0]).toMatchObject({
      status: "pending_payment",
      by: buyer,
    });

    const cart = await Cart.findOne({ userId: buyer }).lean();
    expect(cart?.items).toHaveLength(2);
  });

  it("marks the payment failed and cancels orders when the session fails", async () => {
    const created = await Product.create(product());
    await addToCart(buyerToken, created._id.toString(), 2);
    gateway.setSessionError(new SslCommerzError("gateway down"));

    const res = await checkout(buyerToken);

    expect(res.status).toBe(502);
    expect(res.body.error.code).toBe("PAYMENT_GATEWAY_ERROR");

    const payment = await Payment.findOne({ userId: buyer }).lean();
    expect(payment?.status).toBe("failed");
    const orders = await Order.find({ paymentId: payment?._id }).lean();
    expect(orders).toHaveLength(1);
    expect(orders[0].status).toBe("cancelled");
    expect(orders[0].statusHistory.map((entry) => entry.status)).toEqual([
      "pending_payment",
      "cancelled",
    ]);

    const refreshed = await Product.findById(created._id).lean();
    expect(refreshed?.stock).toBe(5);
    const cart = await Cart.findOne({ userId: buyer }).lean();
    expect(cart?.items).toHaveLength(1);
  });
});

describe("payment callbacks", () => {
  it("validates success, marks paid, lowers stock once, clears cart and is idempotent", async () => {
    const created = await Product.create(product({ stock: 5 }));
    await addToCart(buyerToken, created._id.toString(), 2);
    const checkoutRes = await checkout(buyerToken);
    const tranId = checkoutRes.body.tranId as string;

    gateway.setValidator(() => validValidation(tranId, 250000));

    const success = await postCallback("success", {
      tran_id: tranId,
      val_id: "VAL123",
    });

    expect(success.status).toBe(303);
    expect(success.headers.location).toBe(
      `${ctx.webUrl}/payment/result?tran_id=${encodeURIComponent(tranId)}`,
    );

    const payment = await Payment.findOne({ tranId })
      .select("+gatewayResponse")
      .lean();
    expect(payment).toMatchObject({
      status: "paid",
      valId: "VAL123",
      bankTranId: "BANK123",
      cardType: "VISA",
      riskLevel: 0,
      needsReview: false,
    });
    expect(payment?.paidAt).toBeInstanceOf(Date);
    expect(payment?.gatewayResponse).toMatchObject({
      status: "VALID",
      tran_id: tranId,
    });

    const order = await Order.findOne({ userId: buyer }).lean();
    expect(order?.status).toBe("paid");
    expect(order?.statusHistory.map((entry) => entry.status)).toEqual([
      "pending_payment",
      "paid",
    ]);

    const afterPaid = await Product.findById(created._id).lean();
    expect(afterPaid?.stock).toBe(3);
    const cartAfter = await Cart.findOne({ userId: buyer }).lean();
    expect(cartAfter?.items).toEqual([]);

    const again = await postCallback("success", {
      tran_id: tranId,
      val_id: "VAL123",
    });
    expect(again.status).toBe(303);
    expect(gateway.validationCalls).toHaveLength(1);

    const stockAgain = await Product.findById(created._id).lean();
    expect(stockAgain?.stock).toBe(3);
    const orderAgain = await Order.findOne({ userId: buyer }).lean();
    expect(orderAgain?.statusHistory).toHaveLength(2);
  });

  it("completes a payment from IPN alone", async () => {
    const created = await Product.create(product({ stock: 5 }));
    await addToCart(buyerToken, created._id.toString(), 2);
    const checkoutRes = await checkout(buyerToken);
    const tranId = checkoutRes.body.tranId as string;

    gateway.setValidator(() => validValidation(tranId, 250000));

    const ipn = await postCallback("ipn", {
      tran_id: tranId,
      val_id: "VAL123",
    });

    expect(ipn.status).toBe(200);
    expect(ipn.body).toEqual({ ok: true, status: "paid" });

    const payment = await Payment.findOne({ tranId }).lean();
    expect(payment?.status).toBe("paid");
    const order = await Order.findOne({ userId: buyer }).lean();
    expect(order?.status).toBe("paid");
    const updated = await Product.findById(created._id).lean();
    expect(updated?.stock).toBe(3);
    const cart = await Cart.findOne({ userId: buyer }).lean();
    expect(cart?.items).toEqual([]);
  });

  it("lowers stock only once when confirmations run at the same moment", async () => {
    const created = await Product.create(product({ stock: 5 }));
    await addToCart(buyerToken, created._id.toString(), 2);
    const checkoutRes = await checkout(buyerToken);
    const tranId = checkoutRes.body.tranId as string;

    gateway.setValidator(async () => {
      await new Promise((resolve) => setTimeout(resolve, 25));
      return validValidation(tranId, 250000);
    });

    const [success, ipn] = await Promise.all([
      postCallback("success", { tran_id: tranId, val_id: "VAL123" }),
      postCallback("ipn", { tran_id: tranId, val_id: "VAL123" }),
    ]);

    expect(success.status).toBe(303);
    expect(ipn.status).toBe(200);
    expect(["paid", "already_paid"]).toContain(ipn.body.status);

    const updated = await Product.findById(created._id).lean();
    expect(updated?.stock).toBe(3);
    const payment = await Payment.findOne({ tranId }).lean();
    expect(payment?.status).toBe("paid");
    const order = await Order.findOne({ userId: buyer }).lean();
    expect(order?.status).toBe("paid");
    expect(order?.statusHistory).toHaveLength(2);
  });

  it("lets fail and cancel callbacks change pending payments, and a later valid confirmation wins", async () => {
    const first = await Product.create(product({ stock: 5 }));
    await addToCart(buyerToken, first._id.toString(), 2);
    const firstCheckout = await checkout(buyerToken);
    const firstTranId = firstCheckout.body.tranId as string;

    const failed = await postCallback("fail", { tran_id: firstTranId });
    expect(failed.status).toBe(303);
    expect(failed.headers.location).toBe(
      `${ctx.webUrl}/payment/result?tran_id=${encodeURIComponent(firstTranId)}`,
    );

    const failedPayment = await Payment.findOne({ tranId: firstTranId }).lean();
    expect(failedPayment?.status).toBe("failed");
    const failedOrder = await Order.findOne({
      paymentId: failedPayment?._id,
    }).lean();
    expect(failedOrder?.status).toBe("cancelled");
    const untouched = await Product.findById(first._id).lean();
    expect(untouched?.stock).toBe(5);
    const cart = await Cart.findOne({ userId: buyer }).lean();
    expect(cart?.items).toHaveLength(1);

    gateway.setValidator(() => validValidation(firstTranId, 250000));
    const recovered = await postCallback("ipn", {
      tran_id: firstTranId,
      val_id: "VAL123",
    });
    expect(recovered.status).toBe(200);
    expect(recovered.body).toEqual({ ok: true, status: "paid" });
    const recoveredPayment = await Payment.findOne({ tranId: firstTranId }).lean();
    expect(recoveredPayment?.status).toBe("paid");
    const recoveredOrder = await Order.findOne({
      paymentId: recoveredPayment?._id,
    }).lean();
    expect(recoveredOrder?.status).toBe("paid");
    const recoveredStock = await Product.findById(first._id).lean();
    expect(recoveredStock?.stock).toBe(3);

    const forgedFail = await postCallback("fail", { tran_id: firstTranId });
    expect(forgedFail.status).toBe(303);
    const stillPaid = await Payment.findOne({ tranId: firstTranId }).lean();
    expect(stillPaid?.status).toBe("paid");
    const stillStock = await Product.findById(first._id).lean();
    expect(stillStock?.stock).toBe(3);

    await Cart.deleteMany({});
    await Product.deleteMany({});
    await Order.deleteMany({});
    await Payment.deleteMany({});
    const second = await Product.create(product({ stock: 5 }));
    await addToCart(buyerToken, second._id.toString(), 1);
    const secondCheckout = await checkout(buyerToken);
    const secondTranId = secondCheckout.body.tranId as string;

    const cancelled = await postCallback("cancel", { tran_id: secondTranId });
    expect(cancelled.status).toBe(303);
    const cancelledPayment = await Payment.findOne({ tranId: secondTranId }).lean();
    expect(cancelledPayment?.status).toBe("cancelled");
    const secondOrder = await Order.findOne({
      paymentId: cancelledPayment?._id,
    }).lean();
    expect(secondOrder?.status).toBe("cancelled");
  });

  it("rejects wrong amount, wrong currency, mismatched tran id, unknown val_id and forged success", async () => {
    const created = await Product.create(product({ stock: 5 }));
    await addToCart(buyerToken, created._id.toString(), 2);
    const checkoutRes = await checkout(buyerToken);
    const tranId = checkoutRes.body.tranId as string;

    const invalidCases: {
      valId: string;
      response: SslCommerzValidationResponse;
      status: number;
    }[] = [
      {
        valId: "unknown",
        response: { status: "INVALID" },
        status: 400,
      },
      {
        valId: "wrong-amount",
        response: validValidation(tranId, 999),
        status: 400,
      },
      {
        valId: "wrong-currency",
        response: validValidation(tranId, 250000, {
          currency_type: "USD",
        }),
        status: 400,
      },
      {
        valId: "wrong-tran",
        response: validValidation("OTHER-TRAN", 250000),
        status: 400,
      },
    ];

    for (const testCase of invalidCases) {
      gateway.setValidator(() => testCase.response);
      const ipn = await postCallback("ipn", {
        tran_id: tranId,
        val_id: testCase.valId,
      });
      expect(ipn.status).toBe(testCase.status);
      expect(ipn.body.error.code).toBe("PAYMENT_VALIDATION_FAILED");
    }

    gateway.setValidator(() => ({ status: "INVALID" }));
    const forgedSuccess = await postCallback("success", {
      tran_id: tranId,
      val_id: "forged",
    });
    expect(forgedSuccess.status).toBe(303);
    expect(forgedSuccess.headers.location).toBe(
      `${ctx.webUrl}/payment/result?tran_id=${encodeURIComponent(tranId)}`,
    );

    const missing = await postCallback("ipn", { tran_id: tranId });
    expect(missing.status).toBe(400);
    expect(missing.body.error.code).toBe("VALIDATION_ERROR");

    const unknownTran = await postCallback("ipn", {
      tran_id: "UNKNOWN",
      val_id: "VAL123",
    });
    expect(unknownTran.status).toBe(404);

    const payment = await Payment.findOne({ tranId }).lean();
    expect(payment?.status).toBe("pending");
    const order = await Order.findOne({ userId: buyer }).lean();
    expect(order?.status).toBe("pending_payment");
    const unchanged = await Product.findById(created._id).lean();
    expect(unchanged?.stock).toBe(5);
    const cart = await Cart.findOne({ userId: buyer }).lean();
    expect(cart?.items).toHaveLength(1);

    gateway.setValidator(() => validValidation(tranId, 250000));
    const recovered = await postCallback("ipn", {
      tran_id: tranId,
      val_id: "VAL123",
    });
    expect(recovered.status).toBe(200);
  });

  it("marks a high-risk payment paid with needsReview", async () => {
    const created = await Product.create(product({ stock: 5 }));
    await addToCart(buyerToken, created._id.toString(), 2);
    const checkoutRes = await checkout(buyerToken);
    const tranId = checkoutRes.body.tranId as string;

    gateway.setValidator(() =>
      validValidation(tranId, 250000, { risk_level: "1" }),
    );

    const ipn = await postCallback("ipn", {
      tran_id: tranId,
      val_id: "VAL123",
    });

    expect(ipn.status).toBe(200);
    const payment = await Payment.findOne({ tranId }).lean();
    expect(payment).toMatchObject({
      status: "paid",
      riskLevel: 1,
      needsReview: true,
      reviewReason: "high_risk",
    });
    const order = await Order.findOne({ userId: buyer }).lean();
    expect(order?.status).toBe("paid");
    const updated = await Product.findById(created._id).lean();
    expect(updated?.stock).toBe(3);
  });

  it("cancels only the short-stock seller order and flags refund due", async () => {
    const first = await Product.create(
      product({ title: "Available", sellerId: sellerA, price: 100000, stock: 5 }),
    );
    const second = await Product.create(
      product({ title: "Short", sellerId: sellerB, price: 200000, stock: 2 }),
    );
    await addToCart(buyerToken, first._id.toString(), 2);
    await addToCart(buyerToken, second._id.toString(), 2);
    const checkoutRes = await checkout(buyerToken);
    const tranId = checkoutRes.body.tranId as string;

    await Product.updateOne({ _id: second._id }, { $set: { stock: 1 } });
    gateway.setValidator(() => validValidation(tranId, 600000));

    const ipn = await postCallback("ipn", {
      tran_id: tranId,
      val_id: "VAL123",
    });

    expect(ipn.status).toBe(200);
    const payment = await Payment.findOne({ tranId }).lean();
    expect(payment).toMatchObject({
      status: "paid",
      needsReview: true,
      reviewReason: "refund_due",
    });

    const orders = await Order.find({ paymentId: payment?._id }).lean();
    const bySeller = new Map(
      orders.map((order) => [order.sellerId.toString(), order]),
    );
    expect(bySeller.get(sellerA)?.status).toBe("paid");
    expect(bySeller.get(sellerB)?.status).toBe("cancelled");
    expect(bySeller.get(sellerB)?.statusHistory.map((entry) => entry.status)).toEqual([
      "pending_payment",
      "cancelled",
    ]);

    const firstStock = await Product.findById(first._id).lean();
    expect(firstStock?.stock).toBe(3);
    const secondStock = await Product.findById(second._id).lean();
    expect(secondStock?.stock).toBe(1);

    const cart = await Cart.findOne({ userId: buyer }).lean();
    expect(cart?.items).toEqual([]);
  });

  it("returns payment details to the owner only and hides gatewayResponse", async () => {
    const created = await Product.create(product({ stock: 5 }));
    await addToCart(buyerToken, created._id.toString(), 2);
    const checkoutRes = await checkout(buyerToken);
    const tranId = checkoutRes.body.tranId as string;

    expect(
      (await request(ctx.app).get(`/api/payments/${tranId}`)).status,
    ).toBe(401);
    expect(
      (
        await request(ctx.app)
          .get(`/api/payments/${tranId}`)
          .set(bearer(otherBuyerToken))
      ).status,
    ).toBe(404);

    const pending = await request(ctx.app)
      .get(`/api/payments/${tranId}`)
      .set(bearer(buyerToken));
    expect(pending.status).toBe(200);
    expect(pending.body.payment).toMatchObject({
      tranId,
      amount: 250000,
      currency: "BDT",
      status: "pending",
      needsReview: false,
    });
    expect(pending.body.payment).not.toHaveProperty("gatewayResponse");
    expect(pending.body.orders).toHaveLength(1);
    expect(pending.body.orders[0]).toMatchObject({
      status: "pending_payment",
      subtotal: 250000,
    });

    gateway.setValidator(() => validValidation(tranId, 250000));
    await postCallback("ipn", { tran_id: tranId, val_id: "VAL123" });

    const paid = await request(ctx.app)
      .get(`/api/payments/${tranId}`)
      .set(bearer(buyerToken));
    expect(paid.body.payment.status).toBe("paid");
    expect(paid.body.orders[0].status).toBe("paid");
    expect(paid.body.payment).not.toHaveProperty("gatewayResponse");
  });
});
