import { describe, expect, it } from "vitest";
import { loadEnv } from "../src/config/env";

const validEnv = {
  MONGODB_URI: "mongodb://localhost:27017",
  MONGODB_DB: "ecommerce",
  WEB_URL: "http://localhost:3000",
  API_PUBLIC_URL: "http://localhost:4000",
  SSLCZ_STORE_ID: "store-id",
  SSLCZ_STORE_PASSWORD: "store-password",
  SSLCZ_IS_LIVE: "false",
};

describe("loadEnv", () => {
  it("throws a clear message naming missing variables", () => {
    expect(() => loadEnv({})).toThrow(/MONGODB_URI/);
  });

  it("parses a valid environment with defaults", () => {
    const env = loadEnv(validEnv);

    expect(env.PORT).toBe(4000);
    expect(env.SSLCZ_IS_LIVE).toBe(false);
  });

  it("rejects a malformed URL", () => {
    expect(() => loadEnv({ ...validEnv, WEB_URL: "not-a-url" })).toThrow(/WEB_URL/);
  });
});
