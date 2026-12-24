import type { NextConfig } from "next";

const requiredEnv = [
  "BETTER_AUTH_URL",
  "BETTER_AUTH_SECRET",
  "MONGODB_URI",
  "NEXT_PUBLIC_API_URL",
];

const missingEnv = requiredEnv.filter((key) => !process.env[key]);
if (missingEnv.length > 0) {
  throw new Error(`Missing required environment variables: ${missingEnv.join(", ")}`);
}

const nextConfig: NextConfig = {
  /* config options here */
  transpilePackages: ["@ecom/shared"],
  cacheComponents: true,
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
