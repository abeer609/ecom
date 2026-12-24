import "dotenv/config";
import { createApp } from "./app";
import { loadEnv } from "./config/env";
import { connectDb, isDbConnected } from "./db";

async function main() {
  const env = loadEnv();

  await connectDb(env.MONGODB_URI, env.MONGODB_DB);

  const app = createApp({ isDbConnected, webUrl: env.WEB_URL });

  app.listen(env.PORT, () => {
    console.log(`API listening on http://localhost:${env.PORT}`);
  });
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
