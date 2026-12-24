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
import { Product } from "../src/models/Product";
import { User } from "../src/models/User";
import {
  createTestContext,
  createTestUser,
  type TestContext,
} from "./helpers";

const buyer = "6b2cfba71a3ecce0a5950901";
const otherBuyer = "6b2cfba71a3ecce0a5950902";
const sellerA = "6b2cfba71a3ecce0a5950903";
const sellerB = "6b2cfba71a3ecce0a5950904";
const bannedSeller = "6b2cfba71a3ecce0a5950905";
const expiredBanSeller = "6b2cfba71a3ecce0a5950906";

let ctx: TestContext;
let buyerToken: string;
let otherBuyerToken: string;
let sellerToken: string;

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

beforeAll(async () => {
  ctx = await createTestContext("ecommerce_test_m4_cart");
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
  ]);

  await createTestUser(buyer, "user");
  await createTestUser(otherBuyer, "user");
  await createTestUser(sellerA, "seller");
  await createTestUser(sellerB, "seller");

  buyerToken = await ctx.tokenFor(buyer, { role: "user" });
  otherBuyerToken = await ctx.tokenFor(otherBuyer, { role: "user" });
  sellerToken = await ctx.tokenFor(sellerA, { role: "seller" });
});

describe("cart", () => {
  it("requires authentication for cart routes", async () => {
    const created = await Product.create(product());
    const id = created._id.toString();

    expect((await request(ctx.app).get("/api/cart")).status).toBe(401);
    expect(
      (
        await request(ctx.app)
          .put(`/api/cart/items/${id}`)
          .send({ quantity: 1 })
      ).status,
    ).toBe(401);
    expect((await request(ctx.app).delete(`/api/cart/items/${id}`)).status).toBe(
      401,
    );
    expect(
      (
        await request(ctx.app)
          .get("/api/cart")
          .set(bearer("not-a-token"))
      ).status,
    ).toBe(401);
  });

  it("returns an empty cart when the user has none", async () => {
    const res = await request(ctx.app)
      .get("/api/cart")
      .set(bearer(buyerToken));

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ items: [], subtotal: 0, itemCount: 0 });
  });

  it("adds items with live price and stock, updates quantity, and rejects quantity above stock", async () => {
    const created = await Product.create(
      product({
        price: 125000,
        stock: 5,
        images: ["https://example.com/widget.png"],
      }),
    );
    const id = created._id.toString();

    const added = await request(ctx.app)
      .put(`/api/cart/items/${id}`)
      .set(bearer(buyerToken))
      .send({ quantity: 2 });
    expect(added.status).toBe(200);
    expect(added.body).toEqual({
      items: [
        {
          productId: id,
          title: "Widget",
          image: "https://example.com/widget.png",
          price: 125000,
          stock: 5,
          quantity: 2,
          lineTotal: 250000,
        },
      ],
      subtotal: 250000,
      itemCount: 2,
    });

    const updated = await request(ctx.app)
      .put(`/api/cart/items/${id}`)
      .set(bearer(buyerToken))
      .send({ quantity: 4 });
    expect(updated.status).toBe(200);
    expect(updated.body.items[0].quantity).toBe(4);
    expect(updated.body.items[0].lineTotal).toBe(500000);
    expect(updated.body.subtotal).toBe(500000);
    expect(updated.body.itemCount).toBe(4);

    const tooMany = await request(ctx.app)
      .put(`/api/cart/items/${id}`)
      .set(bearer(buyerToken))
      .send({ quantity: 6 });
    expect(tooMany.status).toBe(400);
    expect(tooMany.body.error.code).toBe("VALIDATION_ERROR");

    const still = await request(ctx.app)
      .get("/api/cart")
      .set(bearer(buyerToken));
    expect(still.body.items[0].quantity).toBe(4);

    for (const quantity of [0, -1, 1.5, "2"]) {
      const bad = await request(ctx.app)
        .put(`/api/cart/items/${id}`)
        .set(bearer(buyerToken))
        .send({ quantity });
      expect(bad.status).toBe(400);
      expect(bad.body.error.code).toBe("VALIDATION_ERROR");
    }

    expect(
      (
        await request(ctx.app)
          .put("/api/cart/items/000000000000000000000000")
          .set(bearer(buyerToken))
          .send({ quantity: 1 })
      ).status,
    ).toBe(404);
    expect(
      (
        await request(ctx.app)
          .put("/api/cart/items/not-an-id")
          .set(bearer(buyerToken))
          .send({ quantity: 1 })
      ).status,
    ).toBe(404);
  });

  it("rejects deleted products and products from banned sellers, but allows expired bans", async () => {
    const deleted = await Product.create(
      product({ title: "Deleted", isDeleted: true }),
    );

    await createTestUser(bannedSeller, "seller", { banned: true });
    const banned = await Product.create(
      product({ title: "Banned", sellerId: bannedSeller }),
    );

    await createTestUser(expiredBanSeller, "seller", {
      banned: true,
      banExpires: new Date(Date.now() - 1000),
    });
    const expired = await Product.create(
      product({ title: "Expired", sellerId: expiredBanSeller }),
    );

    for (const unavailable of [deleted, banned]) {
      const res = await request(ctx.app)
        .put(`/api/cart/items/${unavailable._id.toString()}`)
        .set(bearer(buyerToken))
        .send({ quantity: 1 });
      expect(res.status).toBe(404);
      expect(res.body.error.code).toBe("NOT_FOUND");
    }

    const allowed = await request(ctx.app)
      .put(`/api/cart/items/${expired._id.toString()}`)
      .set(bearer(buyerToken))
      .send({ quantity: 1 });
    expect(allowed.status).toBe(200);
  });

  it("supports a two-seller cart and reflects live price and stock changes", async () => {
    const first = await Product.create(
      product({ title: "P1", sellerId: sellerA, price: 100000, stock: 10 }),
    );
    const second = await Product.create(
      product({ title: "P2", sellerId: sellerB, price: 200000, stock: 10 }),
    );

    await request(ctx.app)
      .put(`/api/cart/items/${first._id.toString()}`)
      .set(bearer(buyerToken))
      .send({ quantity: 1 });
    const res = await request(ctx.app)
      .put(`/api/cart/items/${second._id.toString()}`)
      .set(bearer(buyerToken))
      .send({ quantity: 3 });

    expect(res.status).toBe(200);
    expect(res.body.items).toHaveLength(2);
    expect(res.body.subtotal).toBe(700000);
    expect(res.body.itemCount).toBe(4);

    await Product.updateOne(
      { _id: first._id },
      { $set: { price: 150000 } },
    );

    const live = await request(ctx.app)
      .get("/api/cart")
      .set(bearer(buyerToken));
    const firstItem = live.body.items.find(
      (item: { productId: string }) => item.productId === first._id.toString(),
    );
    expect(firstItem.price).toBe(150000);
    expect(firstItem.lineTotal).toBe(150000);
    expect(res.body.subtotal).toBe(700000);
    expect(live.body.subtotal).toBe(750000);

    await Product.updateOne({ _id: first._id }, { $set: { stock: 1 } });
    const overStock = await request(ctx.app)
      .put(`/api/cart/items/${first._id.toString()}`)
      .set(bearer(buyerToken))
      .send({ quantity: 2 });
    expect(overStock.status).toBe(400);
    expect(overStock.body.error.code).toBe("VALIDATION_ERROR");
  });

  it("removes items idempotently and omits deleted or banned products", async () => {
    const first = await Product.create(product({ title: "P1", sellerId: sellerA }));
    const second = await Product.create(product({ title: "P2", sellerId: sellerA }));
    const third = await Product.create(product({ title: "P3", sellerId: sellerB }));

    for (const item of [first, second, third]) {
      await request(ctx.app)
        .put(`/api/cart/items/${item._id.toString()}`)
        .set(bearer(buyerToken))
        .send({ quantity: 1 });
    }

    const deleted = await request(ctx.app)
      .delete(`/api/cart/items/${first._id.toString()}`)
      .set(bearer(buyerToken));
    expect(deleted.status).toBe(204);

    const afterDelete = await request(ctx.app)
      .get("/api/cart")
      .set(bearer(buyerToken));
    expect(
      afterDelete.body.items
        .map((item: { title: string }) => item.title)
        .sort(),
    ).toEqual(["P2", "P3"]);

    const again = await request(ctx.app)
      .delete(`/api/cart/items/${first._id.toString()}`)
      .set(bearer(buyerToken));
    expect(again.status).toBe(204);

    await Product.updateOne({ _id: second._id }, { $set: { isDeleted: true } });
    await User.updateOne({ _id: sellerB }, { $set: { banned: true } });

    const stale = await request(ctx.app)
      .get("/api/cart")
      .set(bearer(buyerToken));
    expect(stale.body).toEqual({ items: [], subtotal: 0, itemCount: 0 });
  });

  it("persists the cart for the same user across tokens and isolates other users", async () => {
    const created = await Product.create(product());
    await request(ctx.app)
      .put(`/api/cart/items/${created._id.toString()}`)
      .set(bearer(buyerToken))
      .send({ quantity: 2 });

    const reloginToken = await ctx.tokenFor(buyer, { role: "user" });
    const persisted = await request(ctx.app)
      .get("/api/cart")
      .set(bearer(reloginToken));
    expect(persisted.body.items).toHaveLength(1);
    expect(persisted.body.items[0].quantity).toBe(2);

    const other = await request(ctx.app)
      .get("/api/cart")
      .set(bearer(otherBuyerToken));
    expect(other.body).toEqual({ items: [], subtotal: 0, itemCount: 0 });
  });

  it("lets a seller use the cart as a logged-in user", async () => {
    const created = await Product.create(product({ sellerId: sellerB }));
    const res = await request(ctx.app)
      .put(`/api/cart/items/${created._id.toString()}`)
      .set(bearer(sellerToken))
      .send({ quantity: 1 });
    expect(res.status).toBe(200);
    expect(res.body.items).toHaveLength(1);
  });
});
