interface FetchResponseLike {
  ok: boolean;
  status: number;
  json(): Promise<unknown>;
}

type FetchImpl = (
  input: string | URL,
  init?: {
    method?: string;
    headers?: Record<string, string>;
    body?: URLSearchParams;
  },
) => Promise<FetchResponseLike>;

export interface SslCommerzConfig {
  storeId: string;
  storePassword: string;
  isLive: boolean;
  fetchImpl?: FetchImpl;
}

export interface SslCommerzSessionRequest {
  totalAmountPaisa: number;
  currency: "BDT";
  tranId: string;
  successUrl: string;
  failUrl: string;
  cancelUrl: string;
  ipnUrl: string;
  customerName: string;
  customerEmail: string;
  customerAddress: string;
  customerCity: string;
  customerPostcode: string;
  customerCountry: string;
  customerPhone: string;
  productName: string;
  productCategory: string;
  numberOfItems: number;
}

export interface SslCommerzSessionResult {
  gatewayUrl: string;
  sessionKey?: string;
  raw: unknown;
}

export type SslCommerzValidationResponse = Record<string, unknown> & {
  status?: string;
  tran_id?: string;
  currency_type?: string;
  currency_amount?: string | number;
  val_id?: string;
  bank_tran_id?: string;
  card_type?: string;
  risk_level?: string | number;
};

export interface SslCommerzClient {
  createSession(
    request: SslCommerzSessionRequest,
  ): Promise<SslCommerzSessionResult>;
  validate(valId: string): Promise<SslCommerzValidationResponse>;
}

export class SslCommerzError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SslCommerzError";
  }
}

function gatewayBaseUrl(isLive: boolean) {
  return isLive
    ? "https://securepay.sslcommerz.com"
    : "https://sandbox.sslcommerz.com";
}

function paisaToBdt(amount: number) {
  return (amount / 100).toFixed(2);
}

export function createSslCommerzClient(
  config: SslCommerzConfig,
): SslCommerzClient {
  const fetchImpl: FetchImpl = config.fetchImpl ?? (fetch as unknown as FetchImpl);
  const baseUrl = gatewayBaseUrl(config.isLive);

  return {
    async createSession(request) {
      const amount = paisaToBdt(request.totalAmountPaisa);
      const fields: Record<string, string> = {
        store_id: config.storeId,
        store_passwd: config.storePassword,
        total_amount: amount,
        currency: request.currency,
        tran_id: request.tranId,
        success_url: request.successUrl,
        fail_url: request.failUrl,
        cancel_url: request.cancelUrl,
        ipn_url: request.ipnUrl,
        shipping_method: "Courier",
        product_name: request.productName,
        product_category: request.productCategory,
        productcategory: request.productCategory,
        product_profile: "general",
        cus_name: request.customerName,
        cus_email: request.customerEmail,
        cus_add1: request.customerAddress,
        cus_add2: request.customerAddress,
        cus_city: request.customerCity,
        cus_state: request.customerCity,
        cus_postcode: request.customerPostcode,
        cus_country: request.customerCountry,
        cus_phone: request.customerPhone,
        cus_fax: request.customerPhone,
        ship_name: request.customerName,
        ship_add1: request.customerAddress,
        ship_add2: request.customerAddress,
        ship_city: request.customerCity,
        ship_state: request.customerCity,
        ship_postcode: request.customerPostcode,
        ship_country: request.customerCountry,
        num_of_item: String(request.numberOfItems),
        product_amount: amount,
        value_a: request.tranId,
      };

      let response: FetchResponseLike;
      try {
        response = await fetchImpl(`${baseUrl}/gwprocess/v4/api.php`, {
          method: "POST",
          headers: {
            "Content-Type": "application/x-www-form-urlencoded",
          },
          body: new URLSearchParams(fields),
        });
      } catch {
        throw new SslCommerzError(
          "SSLCommerz session request could not be completed",
        );
      }

      const body = (await response.json().catch(() => null)) as {
        status?: string;
        GatewayPageURL?: string;
        sessionkey?: string;
        failedreason?: string;
      } | null;

      if (
        !response.ok ||
        !body ||
        body.status !== "SUCCESS" ||
        typeof body.GatewayPageURL !== "string" ||
        !body.GatewayPageURL
      ) {
        throw new SslCommerzError(
          `SSLCommerz session failed: ${body?.failedreason ?? response.status}`,
        );
      }

      return {
        gatewayUrl: body.GatewayPageURL,
        sessionKey: body.sessionkey,
        raw: body,
      };
    },

    async validate(valId) {
      const url = new URL(`${baseUrl}/validator/api/validationserverAPI.php`);
      url.searchParams.set("val_id", valId);
      url.searchParams.set("store_id", config.storeId);
      url.searchParams.set("store_passwd", config.storePassword);
      url.searchParams.set("v", "1");
      url.searchParams.set("format", "json");

      let response: FetchResponseLike;
      try {
        response = await fetchImpl(url);
      } catch {
        throw new SslCommerzError(
          "SSLCommerz validation request could not be completed",
        );
      }

      const body = (await response
        .json()
        .catch(() => null)) as SslCommerzValidationResponse | null;

      if (!response.ok || !body || typeof body !== "object") {
        throw new SslCommerzError(
          `SSLCommerz validation failed: ${response.status}`,
        );
      }

      return body;
    },
  };
}
