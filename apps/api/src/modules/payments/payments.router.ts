import {
  Router,
  type RequestHandler,
} from "express";
import { AppError } from "../../middleware/errors.js";
import type { SslCommerzClient } from "../../services/sslcommerz.js";
import {
  confirmPayment,
  getPaymentForUser,
  markPaymentFailed,
  PaymentConfirmationError,
} from "./payments.service.js";

interface PaymentsRouterDeps {
  webUrl: string;
  sslcommerz: SslCommerzClient;
  requireAuth: RequestHandler;
}

function formValue(body: unknown, key: string): string | undefined {
  if (!body || typeof body !== "object") {
    return undefined;
  }
  const value = (body as Record<string, unknown>)[key];
  return typeof value === "string" && value.trim() !== ""
    ? value.trim()
    : undefined;
}

function resultUrl(webUrl: string, tranId: string | undefined) {
  const base = webUrl.replace(/\/+$/, "");
  return tranId
    ? `${base}/payment/result?tran_id=${encodeURIComponent(tranId)}`
    : `${base}/payment/result`;
}

export function paymentsRouter({
  webUrl,
  sslcommerz,
  requireAuth,
}: PaymentsRouterDeps): Router {
  const router = Router();

  router.post("/sslcommerz/success", async (req, res) => {
    const tranId = formValue(req.body, "tran_id");
    const valId = formValue(req.body, "val_id");

    if (tranId && valId) {
      try {
        await confirmPayment(tranId, valId, sslcommerz);
      } catch {
        // Invalid or unverified callbacks still land on the result page.
      }
    }

    res.redirect(303, resultUrl(webUrl, tranId));
  });

  router.post("/sslcommerz/fail", async (req, res) => {
    const tranId = formValue(req.body, "tran_id");
    if (tranId) {
      try {
        await markPaymentFailed(tranId, "failed");
      } catch {
        // Ignore callback errors; the result page shows the stored state.
      }
    }
    res.redirect(303, resultUrl(webUrl, tranId));
  });

  router.post("/sslcommerz/cancel", async (req, res) => {
    const tranId = formValue(req.body, "tran_id");
    if (tranId) {
      try {
        await markPaymentFailed(tranId, "cancelled");
      } catch {
        // Ignore callback errors; the result page shows the stored state.
      }
    }
    res.redirect(303, resultUrl(webUrl, tranId));
  });

  router.post("/sslcommerz/ipn", async (req, res) => {
    const tranId = formValue(req.body, "tran_id");
    const valId = formValue(req.body, "val_id");
    if (!tranId || !valId) {
      throw new AppError(
        400,
        "VALIDATION_ERROR",
        "Missing tran_id or val_id",
      );
    }

    try {
      const result = await confirmPayment(tranId, valId, sslcommerz);
      res.json({ ok: true, status: result.status });
    } catch (error) {
      if (error instanceof PaymentConfirmationError) {
        const status =
          error.code === "GATEWAY_ERROR"
            ? 502
            : error.code === "NOT_FOUND"
              ? 404
              : 400;
        throw new AppError(status, error.code, error.message);
      }
      throw error;
    }
  });

  router.get("/:tranId", requireAuth, async (req, res) => {
    if (!req.user) {
      throw new AppError(401, "UNAUTHORIZED", "Authentication required");
    }
    const tranId =
      typeof req.params.tranId === "string" ? req.params.tranId : "";
    const details = await getPaymentForUser(tranId, req.user.id);
    if (!details) {
      throw new AppError(404, "NOT_FOUND", "Payment not found");
    }
    res.json(details);
  });

  return router;
}
