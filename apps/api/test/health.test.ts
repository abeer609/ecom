import request from "supertest";
import { describe, expect, it } from "vitest";
import { createApp } from "../src/create-app";
import { stubSslCommerzClient } from "./sslcommerz-stub";

const webUrl = "http://localhost:3000";

describe("GET /api/health", () => {
  it("reports the database connected", async () => {
    const app = createApp({
      isDbConnected: () => true,
      webUrl,
      apiPublicUrl: "http://localhost:4000",
      sslcommerz: stubSslCommerzClient,
    });

    const res = await request(app).get("/api/health");

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: "ok", db: "connected" });
  });

  it("returns 503 when the database is disconnected", async () => {
    const app = createApp({
      isDbConnected: () => false,
      webUrl,
      apiPublicUrl: "http://localhost:4000",
      sslcommerz: stubSslCommerzClient,
    });

    const res = await request(app).get("/api/health");

    expect(res.status).toBe(503);
    expect(res.body).toEqual({ status: "degraded", db: "disconnected" });
  });
});
