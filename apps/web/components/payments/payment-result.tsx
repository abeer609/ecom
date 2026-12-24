"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { cn } from "cn";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { apiFetch, ApiError } from "@/lib/api";
import { notifyCartUpdated } from "@/lib/cart-events";
import type { PaymentDetails } from "@/lib/payments";
import { formatBdt } from "@/lib/products";
import { useRequireAuth } from "@/lib/use-require-auth";

const PAYMENT_STATUS_LABELS: Record<string, string> = {
  pending: "Payment pending",
  paid: "Payment successful",
  failed: "Payment failed",
  cancelled: "Payment cancelled",
};

const ORDER_STATUS_LABELS: Record<string, string> = {
  pending_payment: "Pending payment",
  paid: "Paid",
  approved: "Approved",
  completed: "Completed",
  cancelled: "Cancelled",
};

function reviewMessage(reason: string | null) {
  if (!reason) return "This payment is being reviewed.";
  if (reason.includes("refund_due")) {
    return "One or more items were out of stock, so a refund is due.";
  }
  if (reason.includes("high_risk")) {
    return "This payment is being reviewed by our team.";
  }
  return "This payment is being reviewed.";
}

export function PaymentResult() {
  const { isPending, isAuthenticated } = useRequireAuth();
  const searchParams = useSearchParams();
  const tranId = searchParams.get("tran_id");
  const [details, setDetails] = useState<PaymentDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isAuthenticated || !tranId) return;

    let cancelled = false;

    apiFetch<PaymentDetails>(`/api/payments/${encodeURIComponent(tranId)}`)
      .then((data) => {
        if (!cancelled) {
          setDetails(data);
          if (data.payment.status === "paid") notifyCartUpdated(0);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(
            err instanceof ApiError
              ? err.message
              : "Unable to load the payment result.",
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isAuthenticated, tranId]);

  if (isPending || !isAuthenticated) {
    return <p className="text-sm text-muted-foreground">Loading...</p>;
  }

  if (!tranId) {
    return (
      <Alert variant="destructive">
        <AlertDescription>Missing transaction id.</AlertDescription>
      </Alert>
    );
  }

  if (loading) {
    return (
      <p className="text-sm text-muted-foreground">
        Loading payment result...
      </p>
    );
  }

  if (error || !details) {
    return (
      <div className="flex flex-col gap-4">
        <Alert variant="destructive">
          <AlertDescription>
            {error ?? "Payment not found."}
          </AlertDescription>
        </Alert>
        <Link
          href="/products"
          className={cn(buttonVariants({ variant: "outline" }), "w-fit")}
        >
          Back to products
        </Link>
      </div>
    );
  }

  const { payment, orders } = details;
  const isPaid = payment.status === "paid";

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">
          {PAYMENT_STATUS_LABELS[payment.status] ?? payment.status}
        </h1>
        <p className="text-sm text-muted-foreground">
          Transaction {payment.tranId}
        </p>
      </div>

      <Card>
        <CardContent className="flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <span className="text-sm text-muted-foreground">Amount</span>
            <span className="text-lg font-semibold">
              {formatBdt(payment.amount)}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-sm text-muted-foreground">Status</span>
            <span className="text-sm font-medium">
              {PAYMENT_STATUS_LABELS[payment.status] ?? payment.status}
            </span>
          </div>
          {payment.cardType ? (
            <div className="flex items-center justify-between">
              <span className="text-sm text-muted-foreground">Card</span>
              <span className="text-sm">{payment.cardType}</span>
            </div>
          ) : null}
        </CardContent>
      </Card>

      {payment.needsReview ? (
        <Alert>
          <AlertDescription>{reviewMessage(payment.reviewReason)}</AlertDescription>
        </Alert>
      ) : null}

      {orders.length > 0 ? (
        <div className="flex flex-col gap-4">
          <h2 className="text-lg font-semibold tracking-tight">Orders</h2>
          {orders.map((order) => (
            <Card key={order.id}>
              <CardHeader>
                <CardTitle className="flex items-center justify-between gap-3">
                  <span>Order {order.id.slice(-6).toUpperCase()}</span>
                  <span className="text-sm font-normal text-muted-foreground">
                    {ORDER_STATUS_LABELS[order.status] ?? order.status}
                  </span>
                </CardTitle>
              </CardHeader>
              <CardContent className="flex flex-col gap-2">
                {order.items.map((item) => (
                  <div
                    key={item.productId}
                    className="flex items-start justify-between gap-3 text-sm"
                  >
                    <span className="text-muted-foreground">
                      {item.title} x {item.quantity}
                    </span>
                    <span className="font-medium">
                      {formatBdt(item.price * item.quantity)}
                    </span>
                  </div>
                ))}
                <div className="flex items-center justify-between border-t pt-2">
                  <span className="text-sm text-muted-foreground">Subtotal</span>
                  <span className="font-medium">
                    {formatBdt(order.subtotal)}
                  </span>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      ) : null}

      <div className="flex flex-wrap gap-3">
        {isPaid ? (
          <Link href="/products" className={buttonVariants()}>
            Continue shopping
          </Link>
        ) : (
          <>
            <Link href="/cart" className={buttonVariants()}>
              Back to cart
            </Link>
            <Link
              href="/products"
              className={buttonVariants({ variant: "outline" })}
            >
              Browse products
            </Link>
          </>
        )}
      </div>
    </div>
  );
}
