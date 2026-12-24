import request from "supertest";
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
} from "vitest";
import { Product } from "../src/models/Product";
import { User } from "../src/models/User";
import {
  createTestContext,
  createTestUser,
  type TestContext,
} from "./helpers";

const sellerA = "6b2cfba71a3ecce0a5950801";
const sellerB = "6b2cfba71a3ecce0a5950802";
const bannedSeller = "6b2cfba71a3ecce0a5950803";
const expiredBanSeller = "6b2cfba71a3ecce0a5950804";

let ctx: TestContext;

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
    title: "Wireless Mouse",
    description: "A compact wireless mouse",
    category: "electronics",
    images: ["https://example.com/mouse.png"],
    price: 125000,
    stock: 10,
    ...overrides,
  };
}

beforeAll(async () => {
  ctx = await createTestContext("ecommerce_test_m4_products");
  await Product.createIndexes();
});

afterAll(async () => {
  await ctx.close();
});

beforeEach(async () => {
  await Product.deleteMany({});
  await User.deleteMany({});
  await createTestUser(sellerA, "seller");
  await createTestUser(sellerB, "seller");
  await createTestUser(bannedSeller, "seller", { banned: true });
  await createTestUser(expiredBanSeller, "seller", {
    banned: true,
    banExpires: new Date(Date.now() - 1000),
  });
});

describe("public product search", () => {
  it("excludes deleted products and banned sellers, but keeps expired bans", async () => {
    await Product.create(product({ title: "Active", sellerId: sellerA }));
    await Product.create(product({ title: "Other", sellerId: sellerB }));
    await Product.create(product({ title: "Banned", sellerId: bannedSeller }));
    await Product.create(
      product({ title: "Expired Ban", sellerId: expiredBanSeller }),
    );
    await Product.create(
      product({ title: "Deleted", sellerId: sellerA, isDeleted: true }),
    );

    const res = await request(ctx.app).get("/api/products");

    expect(res.status).toBe(200);
    expect(res.body.total).toBe(3);
    expect(res.body.page).toBe(1);
    expect(res.body.pageSize).toBe(12);
    expect(res.body.totalPages).toBe(1);
    expect(
      res.body.products.map((item: { title: string }) => item.title).sort(),
    ).toEqual(["Active", "Expired Ban", "Other"]);
  });

  it("searches whole words in title and description", async () => {
    await Product.create(product({ title: "Wireless Mouse" }));
    await Product.create(
      product({
        title: "Mechanical Keyboard",
        description: "Clicky keyboard",
      }),
    );

    const titleMatch = await request(ctx.app)
      .get("/api/products")
      .query({ q: "wireless" });
    expect(titleMatch.status).toBe(200);
    expect(
      titleMatch.body.products.map((item: { title: string }) => item.title),
    ).toEqual(["Wireless Mouse"]);

    const partial = await request(ctx.app)
      .get("/api/products")
      .query({ q: "wire" });
    expect(partial.status).toBe(200);
    expect(partial.body.total).toBe(0);

    const descriptionMatch = await request(ctx.app)
      .get("/api/products")
      .query({ q: "clicky" });
    expect(
      descriptionMatch.body.products.map(
        (item: { title: string }) => item.title,
      ),
    ).toEqual(["Mechanical Keyboard"]);
  });

  it("filters by category and price range and rejects invalid queries", async () => {
    await Product.create(
      product({ title: "Cheap", category: "electronics", price: 100000 }),
    );
    await Product.create(
      product({ title: "Mid", category: "electronics", price: 300000 }),
    );
    await Product.create(
      product({ title: "Book", category: "books", price: 150000 }),
    );
    await Product.create(
      product({ title: "Expensive", category: "electronics", price: 500000 }),
    );

    const res = await request(ctx.app)
      .get("/api/products")
      .query({ category: "electronics", min: 100000, max: 300000 });

    expect(res.status).toBe(200);
    expect(
      res.body.products.map((item: { title: string }) => item.title).sort(),
    ).toEqual(["Cheap", "Mid"]);
    expect(res.body.total).toBe(2);

    const invalidQueries = [
      { min: 500000, max: 100000 },
      { min: "abc" },
      { sort: "bad" },
      { page: 0 },
      { min: 1.5 },
    ];

    for (const query of invalidQueries) {
      const bad = await request(ctx.app).get("/api/products").query(query);
      expect(bad.status).toBe(400);
      expect(bad.body.error.code).toBe("VALIDATION_ERROR");
    }
  });

  it("sorts by price ascending and descending", async () => {
    await Product.create(product({ title: "A", price: 100 }));
    await Product.create(product({ title: "B", price: 300 }));
    await Product.create(product({ title: "C", price: 200 }));

    const asc = await request(ctx.app)
      .get("/api/products")
      .query({ sort: "price_asc" });
    expect(asc.body.products.map((item: { price: number }) => item.price)).toEqual(
      [100, 200, 300],
    );

    const desc = await request(ctx.app)
      .get("/api/products")
      .query({ sort: "price_desc" });
    expect(
      desc.body.products.map((item: { price: number }) => item.price),
    ).toEqual([300, 200, 100]);
  });

  it("paginates products", async () => {
    for (let index = 0; index < 13; index += 1) {
      await Product.create(
        product({
          title: `Product ${String(index + 1).padStart(2, "0")}`,
          price: 1000 + index,
        }),
      );
    }

    const page1 = await request(ctx.app)
      .get("/api/products")
      .query({ page: 1, sort: "price_asc" });
    expect(page1.status).toBe(200);
    expect(page1.body.products).toHaveLength(12);
    expect(page1.body.total).toBe(13);
    expect(page1.body.totalPages).toBe(2);
    expect(page1.body.page).toBe(1);

    const page2 = await request(ctx.app)
      .get("/api/products")
      .query({ page: 2, sort: "price_asc" });
    expect(page2.body.products).toHaveLength(1);
    expect(page2.body.page).toBe(2);
    expect(page2.body.total).toBe(13);

    const page3 = await request(ctx.app)
      .get("/api/products")
      .query({ page: 3 });
    expect(page3.body.products).toEqual([]);
    expect(page3.body.totalPages).toBe(2);
  });

  it("combines search, category, price and pagination", async () => {
    for (let index = 1; index <= 15; index += 1) {
      await Product.create(
        product({
          title: `Garden Tool ${index}`,
          description: `Garden tool number ${index}`,
          category: "garden",
          price: 1000 + index * 100,
        }),
      );
    }

    const res = await request(ctx.app)
      .get("/api/products")
      .query({
        q: "garden",
        category: "garden",
        min: 1100,
        max: 2500,
        sort: "price_asc",
        page: 2,
      });

    expect(res.status).toBe(200);
    expect(res.body.total).toBe(15);
    expect(res.body.totalPages).toBe(2);
    expect(res.body.products).toHaveLength(3);
    expect(
      res.body.products.map((item: { price: number }) => item.price),
    ).toEqual([2300, 2400, 2500]);
  });

  it("returns product detail only for available products", async () => {
    const active = await Product.create(product({ title: "Active Detail" }));
    const deleted = await Product.create(
      product({ title: "Deleted Detail", isDeleted: true }),
    );
    const banned = await Product.create(
      product({ title: "Banned Detail", sellerId: bannedSeller }),
    );
    const expired = await Product.create(
      product({ title: "Expired Detail", sellerId: expiredBanSeller }),
    );

    const activeRes = await request(ctx.app).get(
      `/api/products/${active._id.toString()}`,
    );
    expect(activeRes.status).toBe(200);
    expect(activeRes.body.product).toMatchObject({
      id: active._id.toString(),
      title: "Active Detail",
      category: "electronics",
      price: 125000,
      stock: 10,
    });

    expect(
      (await request(ctx.app).get(`/api/products/${deleted._id.toString()}`))
        .status,
    ).toBe(404);
    expect(
      (await request(ctx.app).get(`/api/products/${banned._id.toString()}`))
        .status,
    ).toBe(404);
    expect(
      (await request(ctx.app).get(`/api/products/${expired._id.toString()}`))
        .status,
    ).toBe(200);
    expect((await request(ctx.app).get("/api/products/not-an-id")).status).toBe(
      404,
    );
    expect(
      (
        await request(ctx.app).get(
          "/api/products/000000000000000000000000",
        )
      ).status,
    ).toBe(404);
  });
});
