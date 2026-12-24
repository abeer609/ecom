import "dotenv/config";
import express from "express";
import { createApp } from "./create-app.js";
import { loadEnv } from "./config/env.js";
import { connectDb, isDbConnected } from "./db.js";
import { createSslCommerzClient } from "./services/sslcommerz.js";

const env = loadEnv();

let dbConnectPromise: Promise<void> | null = null;

function ensureDbConnected(): Promise<void> {
  if (isDbConnected()) {
    return Promise.resolve();
  }
  if (!dbConnectPromise) {
    dbConnectPromise = connectDb(env.MONGODB_URI, env.MONGODB_DB).finally(() => {
      dbConnectPromise = null;
    });
  }
  return dbConnectPromise;
}

const sslcommerz = createSslCommerzClient({
  storeId: env.SSLCZ_STORE_ID,
  storePassword: env.SSLCZ_STORE_PASSWORD,
  isLive: env.SSLCZ_IS_LIVE,
});

const app = createApp({
  app: express(),
  isDbConnected,
  ensureDbConnected,
  webUrl: env.WEB_URL,
  apiPublicUrl: env.API_PUBLIC_URL,
  sslcommerz,
});

export default app;
