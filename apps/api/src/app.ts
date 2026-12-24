import cors from "cors";
import express from "express";
import { healthRouter } from "./routes/health";

export interface AppDeps {
  isDbConnected: () => boolean;
  webUrl: string;
}

export function createApp({ isDbConnected, webUrl }: AppDeps) {
  const app = express();

  app.use(cors({ origin: webUrl, credentials: true }));
  app.use(express.json());
  app.use("/api/health", healthRouter(isDbConnected));

  return app;
}
