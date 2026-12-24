import type { SslCommerzClient } from "../src/services/sslcommerz";

export const stubSslCommerzClient: SslCommerzClient = {
  async createSession() {
    throw new Error("Unexpected SSLCommerz createSession call");
  },
  async validate() {
    throw new Error("Unexpected SSLCommerz validate call");
  },
};
