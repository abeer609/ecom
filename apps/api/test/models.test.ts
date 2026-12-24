import { describe, expect, it } from "vitest";
import { Cart } from "../src/models/Cart";
import { Order } from "../src/models/Order";
import { Payment } from "../src/models/Payment";
import { Product } from "../src/models/Product";
import { User } from "../src/models/User";

const userId = "6b2cfba71a3ecce0a5950678";
const sellerId = "6b2cfba71a3ecce0a595067b";
const productId = "6b2cfba71a3ecce0a5950679";
const paymentId = "6b2cfba71a3ecce0a595067a";

const shippingAddress = {
  name: "A",
  phone: "01700000000",
  address: "1 Road",
  city: "Dhaka",
  postcode: "1200",
  country: "BD",
};

async function isValid(doc: { validate: () => Promise<void> }) {
  try {
    await doc.validate();
    return true;
  } catch {
    return false;
  }
}

describe("Product model", () => {
  const base = {
    sellerId,
    title: "Widget",
    description: "A widget",
    category: "tools",
    images: [],
    price: 100,
    stock: 2,
  };

  it("validates a product and defaults isDeleted", async () => {
    const product = new Product(base);
    expect(await isValid(product)).toBe(true);
    expect(product.isDeleted).toBe(false);
  });

  it("rejects non-positive or fractional prices and invalid stock", async () => {
    expect(await isValid(new Product({ ...base, price: 0 }))).toBe(false);
    expect(await isValid(new Product({ ...base, price: 10.5 }))).toBe(false);
    expect(await isValid(new Product({ ...base, stock: -1 }))).toBe(false);
    expect(await isValid(new Product({ ...base, stock: 1.5 }))).toBe(false);
  });

  it("defines the planned indexes", () => {
    expect(Product.schema.indexes()).toEqual([
      [{ title: "text", description: "text" }, {}],
      [{ category: 1, price: 1 }, {}],
      [{ sellerId: 1, createdAt: -1 }, {}],
    ]);
  });
});

describe("Cart model", () => {
  it("validates a cart with items and defaults items to empty", async () => {
    const cart = new Cart({ userId, items: [{ productId, quantity: 2 }] });
    expect(await isValid(cart)).toBe(true);
    expect(new Cart({ userId }).items).toEqual([]);
  });

  it("rejects invalid quantities and missing userId", async () => {
    expect(
      await isValid(
        new Cart({ userId, items: [{ productId, quantity: 0 }] }),
      ),
    ).toBe(false);
    expect(
      await isValid(
        new Cart({ userId, items: [{ productId, quantity: 1.5 }] }),
      ),
    ).toBe(false);
    expect(await isValid(new Cart({ items: [] }))).toBe(false);
  });

  it("enforces one cart per user", () => {
    expect(Cart.schema.indexes()).toEqual([[{ userId: 1 }, { unique: true }]]);
  });
});

describe("Order model", () => {
  const base = {
    userId,
    sellerId,
    paymentId,
    items: [
      {
        productId,
        title: "Widget",
        image: "https://example.com/widget.png",
        price: 100,
        quantity: 2,
      },
    ],
    subtotal: 200,
    shippingAddress,
  };

  it("validates an order and defaults status", async () => {
    const order = new Order(base);
    expect(await isValid(order)).toBe(true);
    expect(order.status).toBe("pending_payment");
    expect(order.statusHistory).toEqual([]);
  });

  it("rejects unknown statuses, empty items and incomplete addresses", async () => {
    expect(await isValid(new Order({ ...base, status: "shipped" }))).toBe(false);
    expect(await isValid(new Order({ ...base, items: [] }))).toBe(false);
    expect(
      await isValid(
        new Order({
          ...base,
          shippingAddress: { ...shippingAddress, city: "" },
        }),
      ),
    ).toBe(false);
  });

  it("defines the planned indexes", () => {
    expect(Order.schema.indexes()).toEqual([
      [{ userId: 1, createdAt: -1 }, {}],
      [{ sellerId: 1, status: 1, createdAt: -1 }, {}],
      [{ paymentId: 1 }, {}],
    ]);
  });
});

describe("Payment model", () => {
  const base = { userId, tranId: "tran-123", amount: 200 };

  it("validates a payment and applies defaults", async () => {
    const payment = new Payment(base);
    expect(await isValid(payment)).toBe(true);
    expect(payment.currency).toBe("BDT");
    expect(payment.status).toBe("pending");
    expect(payment.needsReview).toBe(false);
  });

  it("rejects long tranId, invalid status and invalid amount", async () => {
    expect(
      await isValid(new Payment({ ...base, tranId: "x".repeat(31) })),
    ).toBe(false);
    expect(
      await isValid(new Payment({ ...base, status: "refunded" })),
    ).toBe(false);
    expect(await isValid(new Payment({ ...base, amount: 0 }))).toBe(false);
    expect(await isValid(new Payment({ ...base, amount: 1.5 }))).toBe(false);
  });

  it("hides gatewayResponse by default and defines the planned indexes", () => {
    expect(Payment.schema.path("gatewayResponse").options.select).toBe(false);
    expect(Payment.schema.indexes()).toEqual([
      [{ tranId: 1 }, { unique: true }],
      [{ status: 1, createdAt: -1 }, {}],
    ]);
  });
});

describe("User model", () => {
  it("reads Better Auth users with an ObjectId _id and user default role", async () => {
    const user = new User({ _id: userId, name: "A", email: "a@example.com" });
    expect(await isValid(user)).toBe(true);
    expect(user.role).toBe("user");
    expect(User.schema.options.collection).toBe("user");
    expect(User.schema.path("_id").instance).toBe("ObjectId");
    expect(user._id.toString()).toBe(userId);
  });
});
