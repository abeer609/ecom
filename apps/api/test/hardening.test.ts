import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../src/create-app";
import { stubSslCommerzClient } from "./sslcommerz-stub";

const webUrl = "http://localhost:3000";

function makeApp() {
  return createApp({
    isDbConnected: () => true,
    webUrl,
    apiPublicUrl: "http://localhost:4000",
    sslcommerz: stubSslCommerzClient,
  });
}

describe("API hardening", () => {
  it("allows CORS only for the web app origin and sets helmet headers", async () => {
    const app = makeApp();

    const allowed = await request(app)
      .get("/api/health")
      .set("Origin", webUrl);
    expect(allowed.status).toBe(200);
    expect(allowed.headers["access-control-allow-origin"]).toBe(webUrl);
    expect(allowed.headers["access-control-allow-credentials"]).toBe("true");
    expect(allowed.headers["x-content-type-options"]).toBe("nosniff");
    expect(allowed.headers["cross-origin-resource-policy"]).toBe("cross-origin");

    const disallowed = await request(app)
      .get("/api/health")
      .set("Origin", "https://evil.example");
    expect(disallowed.status).toBe(200);
    expect(disallowed.headers["access-control-allow-origin"]).toBeUndefined();
  });

  it("rejects request bodies over 100kb", async () => {
    const app = makeApp();
    const huge = JSON.stringify({
      shippingAddress: {
        name: "a".repeat(110_000),
        phone: "01700000000",
        address: "1 Road",
        city: "Dhaka",
        postcode: "1200",
        country: "Bangladesh",
      },
    });

    const res = await request(app)
      .post("/api/checkout")
      .set("Content-Type", "application/json")
      .send(huge);

    expect(res.status).toBe(413);
    expect(res.body.error.code).toBe("PAYLOAD_TOO_LARGE");
  });

  it("rate limits general and sensitive routes", async () => {
    const generalApp = makeApp();
    for (let index = 0; index < 300; index += 1) {
      const res = await request(generalApp).get("/api/health");
      expect(res.status).toBe(200);
    }
    const limited = await request(generalApp).get("/api/health");
    expect(limited.status).toBe(429);
    expect(limited.body.error.code).toBe("RATE_LIMITED");

    const sensitiveApp = makeApp();
    for (let index = 0; index < 120; index += 1) {
      const res = await request(sensitiveApp).get("/api/admin/stats");
      expect(res.status).toBe(401);
    }
    const sensitiveLimited = await request(sensitiveApp).get(
      "/api/admin/stats",
    );
    expect(sensitiveLimited.status).toBe(429);
    expect(sensitiveLimited.body.error.code).toBe("RATE_LIMITED");
  });
});
