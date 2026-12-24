import "dotenv/config";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { exportJWK, generateKeyPair, SignJWT } from "jose";
import mongoose from "mongoose";
import { createApp } from "../src/create-app";
import { User, type UserDoc } from "../src/models/User";
import type { SslCommerzClient } from "../src/services/sslcommerz";
import { stubSslCommerzClient } from "./sslcommerz-stub";

const kid = "test-key";

export interface TokenOptions {
  role?: string;
  expiresIn?: number;
  signingKey?: CryptoKey;
  issuer?: string;
  audience?: string;
}

export interface TestContext {
  app: ReturnType<typeof createApp>;
  webUrl: string;
  tokenFor(userId: string, options?: TokenOptions): Promise<string>;
  close(): Promise<void>;
}

export interface TestContextOptions {
  sslcommerz?: SslCommerzClient;
  apiPublicUrl?: string;
}

export async function createTestContext(
  dbName: string,
  options: TestContextOptions = {},
): Promise<TestContext> {
  const uri = process.env.MONGODB_URI;
  if (!uri) {
    throw new Error("MONGODB_URI is required for API tests");
  }

  const pair = await generateKeyPair("EdDSA", {
    crv: "Ed25519",
    extractable: true,
  });

  const publicJwk = await exportJWK(pair.publicKey);
  publicJwk.kid = kid;
  publicJwk.alg = "EdDSA";
  publicJwk.use = "sig";

  const server: Server = createServer((req, res) => {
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
  const webUrl = `http://127.0.0.1:${port}`;

  await mongoose.connect(uri, { dbName });

  const app = createApp({
    isDbConnected: () => true,
    webUrl,
    apiPublicUrl: options.apiPublicUrl ?? "http://api.test",
    sslcommerz: options.sslcommerz ?? stubSslCommerzClient,
  });

  async function tokenFor(userId: string, options: TokenOptions = {}) {
    const now = Math.floor(Date.now() / 1000);
    return new SignJWT({ id: userId, role: options.role ?? "user" })
      .setProtectedHeader({ alg: "EdDSA", kid })
      .setSubject(userId)
      .setIssuer(options.issuer ?? webUrl)
      .setAudience(options.audience ?? webUrl)
      .setIssuedAt(now)
      .setExpirationTime(options.expiresIn ?? now + 900)
      .sign(options.signingKey ?? pair.privateKey);
  }

  async function close() {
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
  }

  return { app, webUrl, tokenFor, close };
}

export async function createTestUser(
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
