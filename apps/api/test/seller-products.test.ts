import "dotenv/config";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { exportJWK, generateKeyPair, SignJWT } from "jose";
import mongoose from "mongoose";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createApp } from "../src/create-app";
import { Product } from "../src/models/Product";
import { User, type UserDoc } from "../src/models/User";
import { stubSslCommerzClient } from "./sslcommerz-stub";

const TEST_DB = "ecommerce_test_m3";

const sellerA = "6b2cfba71a3ecce0a5950701";
const sellerB = "6b2cfba71a3ecce0a5950702";
const buyer = "6b2cfba71a3ecce0a5950703";
const bannedSeller = "6b2cfba71a3ecce0a5950704";
const missingUser = "6b2cfba71a3ecce0a5950705";

const productPayload = {
  title: "Widget",
  description: "A useful widget",
  category: "tools",
  images: ["https://example.com/widget.png"],
  price: 129900,
  stock: 5,
};

let app: ReturnType<typeof createApp>;
let server: Server;
let webUrl: string;
let privateKey: CryptoKey;
let wrongPrivateKey: CryptoKey;
const kid = "test-key";

async function createUser(
  id: string,
  role: string,
  extra: Partial<UserDoc> = {},
) {
  await User.create({
    _id: id,
    name: `User ${id.slice(-4)}`,
    email: `${id}@example.com`,
    role,
    ...extra,
  });
}

async function tokenFor(
  userId: string,
  options: {
    role?: string;
    expiresIn?: number;
    signingKey?: CryptoKey;
    issuer?: string;
    audience?: string;
  } = {},
) {
  const now = Math.floor(Date.now() / 1000);
  return new SignJWT({ id: userId, role: options.role ?? "seller" })
    .setProtectedHeader({ alg: "EdDSA", kid })
    .setSubject(userId)
    .setIssuer(options.issuer ?? webUrl)
    .setAudience(options.audience ?? webUrl)
    .setIssuedAt(now)
    .setExpirationTime(options.expiresIn ?? now + 900)
    .sign(options.signingKey ?? privateKey);
}

function bearer(token: string) {
  return { Authorization: `Bearer ${token}` };
}

beforeAll(async () => {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    throw new Error("MONGODB_URI is required for API tests");
  }

  const pair = await generateKeyPair("EdDSA", {
    crv: "Ed25519",
    extractable: true,
  });
  privateKey = pair.privateKey;
  const wrongPair = await generateKeyPair("EdDSA", {
    crv: "Ed25519",
    extractable: true,
  });
  wrongPrivateKey = wrongPair.privateKey;

  const publicJwk = await exportJWK(pair.publicKey);
  publicJwk.kid = kid;
  publicJwk.alg = "EdDSA";
  publicJwk.use = "sig";

  server = createServer((req, res) => {
    if (req.url === "/api/auth/jwks") {
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ keys: [publicJwk] }));
      return;
    }
    res.writeHead(404);
    res.end();
  });

  await new Promise<void>((resolve) => {
    server.listen(0, "127.0.0.1", resolve);
  });
  const { port } = server.address() as AddressInfo;
  webUrl = `http://127.0.0.1:${port}`;

  await mongoose.connect(uri, { dbName: TEST_DB });
  app = createApp({
    isDbConnected: () => true,
    webUrl,
    apiPublicUrl: "http://api.test",
    sslcommerz: stubSslCommerzClient,
  });
});

afterAll(async () => {
  if (mongoose.connection.db) {
    const collections = await mongoose.connection.db.collections();
    for (const collection of collections) {
      await collection.deleteMany({});
    }
  }
  await mongoose.disconnect();
  await new Promise<void>((resolve, reject) => {
    server.close((error) => (error ? reject(error) : resolve()));
  });
});

beforeEach(async () => {
  await User.deleteMany({});
  await Product.deleteMany({});
});

describe("seller products auth", () => {
  it("returns 401 for missing, bad and expired tokens", async () => {
    const missing = await request(app).get("/api/seller/products");
    expect(missing.status).toBe(401);
    expect(missing.body).toEqual({
      error: { code: "UNAUTHORIZED", message: expect.any(String) },
    });

    const bad = await request(app)
      .get("/api/seller/products")
      .set(bearer("not-a-token"));
    expect(bad.status).toBe(401);
    expect(bad.body.error.code).toBe("UNAUTHORIZED");

    await createUser(sellerA, "seller");
    const expired = await request(app)
      .get("/api/seller/products")
      .set(
        bearer(
          await tokenFor(sellerA, {
            expiresIn: Math.floor(Date.now() / 1000) - 60,
          }),
        ),
      );
    expect(expired.status).toBe(401);
    expect(expired.body.error.code).toBe("UNAUTHORIZED");
  });

  it("returns 401 for a token signed by another key or wrong issuer", async () => {
    await createUser(sellerA, "seller");

    const wrongKey = await request(app)
      .get("/api/seller/products")
      .set(bearer(await tokenFor(sellerA, { signingKey: wrongPrivateKey })));
    expect(wrongKey.status).toBe(401);

    const wrongIssuer = await request(app)
      .get("/api/seller/products")
      .set(bearer(await tokenFor(sellerA, { issuer: "http://evil.example" })));
    expect(wrongIssuer.status).toBe(401);
  });

  it("returns 401 when the token subject has no user", async () => {
    const res = await request(app)
      .get("/api/seller/products")
      .set(bearer(await tokenFor(missingUser)));
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe("UNAUTHORIZED");
  });

  it("returns 403 for a non-seller role and for a banned seller", async () => {
    await createUser(buyer, "user");
    const buyerRes = await request(app)
      .get("/api/seller/products")
      .set(bearer(await tokenFor(buyer, { role: "user" })));
    expect(buyerRes.status).toBe(403);
    expect(buyerRes.body.error.code).toBe("FORBIDDEN");

    await createUser(bannedSeller, "seller", { banned: true });
    const bannedRes = await request(app)
      .get("/api/seller/products")
      .set(bearer(await tokenFor(bannedSeller)));
    expect(bannedRes.status).toBe(403);
    expect(bannedRes.body.error.code).toBe("FORBIDDEN");
  });

  it("uses the database role on every request, so a role change applies immediately", async () => {
    await createUser(sellerA, "seller");
    const token = await tokenFor(sellerA, { role: "seller" });

    const first = await request(app)
      .get("/api/seller/products")
      .set(bearer(token));
    expect(first.status).toBe(200);

    await User.updateOne({ _id: sellerA }, { $set: { role: "user" } });

    const second = await request(app)
      .get("/api/seller/products")
      .set(bearer(token));
    expect(second.status).toBe(403);
  });

  it("allows a seller whose ban has expired", async () => {
    await createUser(sellerA, "seller", {
      banned: true,
      banExpires: new Date(Date.now() - 1000),
    });

    const res = await request(app)
      .get("/api/seller/products")
      .set(bearer(await tokenFor(sellerA)));
    expect(res.status).toBe(200);
  });
});

describe("seller products", () => {
  let sellerAToken: string;
  let sellerBToken: string;

  beforeEach(async () => {
    await createUser(sellerA, "seller");
    await createUser(sellerB, "seller");
    sellerAToken = await tokenFor(sellerA);
    sellerBToken = await tokenFor(sellerB);
  });

  it("creates a product for the authenticated seller and ignores sellerId in the body", async () => {
    const res = await request(app)
      .post("/api/seller/products")
      .set(bearer(sellerAToken))
      .send({ ...productPayload, sellerId: sellerB });

    expect(res.status).toBe(201);
    expect(res.body.product).toMatchObject({
      sellerId: sellerA,
      title: productPayload.title,
      category: productPayload.category,
      price: productPayload.price,
      stock: productPayload.stock,
      isDeleted: false,
    });
    expect(typeof res.body.product.id).toBe("string");
  });

  it("lists only the seller's non-deleted products", async () => {
    await Product.create({ ...productPayload, title: "A1", sellerId: sellerA });
    await Product.create({
      ...productPayload,
      title: "A2",
      sellerId: sellerA,
      isDeleted: true,
    });
    await Product.create({ ...productPayload, title: "B1", sellerId: sellerB });

    const res = await request(app)
      .get("/api/seller/products")
      .set(bearer(sellerAToken));

    expect(res.status).toBe(200);
    expect(
      res.body.products.map((product: { title: string }) => product.title),
    ).toEqual(["A1"]);
  });

  it("updates own product, keeps images when omitted, and returns 404 for another seller's product", async () => {
    const created = await Product.create({
      ...productPayload,
      sellerId: sellerA,
    });
    const id = created._id.toString();

    const updated = await request(app)
      .patch(`/api/seller/products/${id}`)
      .set(bearer(sellerAToken))
      .send({ title: "Updated", price: 500 });
    expect(updated.status).toBe(200);
    expect(updated.body.product).toMatchObject({
      title: "Updated",
      price: 500,
      images: productPayload.images,
    });

    const other = await request(app)
      .patch(`/api/seller/products/${id}`)
      .set(bearer(sellerBToken))
      .send({ title: "Hijack" });
    expect(other.status).toBe(404);
    expect(other.body.error.code).toBe("NOT_FOUND");

    const missing = await request(app)
      .patch("/api/seller/products/not-an-id")
      .set(bearer(sellerAToken))
      .send({ title: "Nope" });
    expect(missing.status).toBe(404);
  });

  it("soft deletes own product and returns 404 for another seller's product", async () => {
    const created = await Product.create({
      ...productPayload,
      sellerId: sellerA,
    });
    const id = created._id.toString();

    const other = await request(app)
      .delete(`/api/seller/products/${id}`)
      .set(bearer(sellerBToken));
    expect(other.status).toBe(404);

    const deleted = await request(app)
      .delete(`/api/seller/products/${id}`)
      .set(bearer(sellerAToken));
    expect(deleted.status).toBe(204);

    const stored = await Product.findById(id).lean();
    expect(stored?.isDeleted).toBe(true);

    const again = await request(app)
      .delete(`/api/seller/products/${id}`)
      .set(bearer(sellerAToken));
    expect(again.status).toBe(404);

    const patchDeleted = await request(app)
      .patch(`/api/seller/products/${id}`)
      .set(bearer(sellerAToken))
      .send({ title: "Nope" });
    expect(patchDeleted.status).toBe(404);
  });

  it("rejects invalid input", async () => {
    const cases = [
      { ...productPayload, price: 0 },
      { ...productPayload, price: 10.5 },
      { ...productPayload, stock: -1 },
      { ...productPayload, images: ["not-a-url"] },
      { ...productPayload, title: "" },
    ];

    for (const payload of cases) {
      const res = await request(app)
        .post("/api/seller/products")
        .set(bearer(sellerAToken))
        .send(payload);
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe("VALIDATION_ERROR");
    }

    const created = await Product.create({
      ...productPayload,
      sellerId: sellerA,
    });
    const id = created._id.toString();

    const badPatch = await request(app)
      .patch(`/api/seller/products/${id}`)
      .set(bearer(sellerAToken))
      .send({ price: 0 });
    expect(badPatch.status).toBe(400);
    expect(badPatch.body.error.code).toBe("VALIDATION_ERROR");

    const emptyPatch = await request(app)
      .patch(`/api/seller/products/${id}`)
      .set(bearer(sellerAToken))
      .send({});
    expect(emptyPatch.status).toBe(400);
    expect(emptyPatch.body.error.code).toBe("VALIDATION_ERROR");
  });
});
