import "dotenv/config";
import app from "./index.js";
import { loadEnv } from "./config/env.js";

const env = loadEnv();

app.listen(env.PORT, () => {
  console.log(`API listening on http://localhost:${env.PORT}`);
});
