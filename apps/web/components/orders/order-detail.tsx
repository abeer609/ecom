"use client";

import Link from "next/link";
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
import {
  ORDER_STATUS_LABELS,
  PAYMENT_STATUS_LABELS,
  formatDateTime,
  type Order,
} from "@/lib/orders";
import { formatBdt } from "@/lib/products";
import { useRequireAuth } from "@/lib/use-require-auth";

function actorLabel(by: string, order: Order) {
  if (by === "system") return "System";
  if (by === order.userId) return "Buyer";
  if (by === order.sellerId) return "Seller";
  return by;
}

export function OrderDetail({ orderId }: { orderId: string }) {
  const { isPending, isAuthenticated } = useRequireAuth();
  const [order, setOrder] = useState<Order | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isAuthenticated) return;

    let cancelled = false;

    apiFetch<{ order: Order }>(`/api/orders/${encodeURIComponent(orderId)}`)
      .then((data) => {
        if (!cancelled) setOrder(data.order);
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(
            err instanceof ApiError ? err.message : "Unable to load the order.",
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isAuthenticated, orderId]);

  if (isPending || !isAuthenticated) {
    return <p className="text-sm text-muted-foreground">Loading...</p>;
  }

  if (loading) {
    return <p className="text-sm text-muted-foreground">Loading order...</p>;
  }

  if (error || !order) {
    return (
      <div className="flex flex-col gap-4">
        <Alert variant="destructive">
          <AlertDescription>{error ?? "Order not found."}</AlertDescription>
        </Alert>
        <Link
          href="/orders"
          className={cn(buttonVariants({ variant: "outline" }), "w-fit")}
        >
          Back to orders
        </Link>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            Order {order.id.slice(-6).toUpperCase()}
          </h1>
          <p className="text-sm text-muted-foreground">
            Placed {formatDateTime(order.createdAt)}
          </p>
        </div>
        <span className="rounded-lg bg-muted px-3 py-1 text-sm font-medium">
          {ORDER_STATUS_LABELS[order.status]}
        </span>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Items</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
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
          <div className="flex items-center justify-between border-t pt-3">
            <span className="text-sm text-muted-foreground">Subtotal</span>
            <span className="text-lg font-semibold">
              {formatBdt(order.subtotal)}
            </span>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Shipping address</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-1 text-sm">
          <p className="font-medium">{order.shippingAddress.name}</p>
          <p className="text-muted-foreground">{order.shippingAddress.phone}</p>
          <p className="text-muted-foreground">
            {order.shippingAddress.address}, {order.shippingAddress.city}{" "}
            {order.shippingAddress.postcode}, {order.shippingAddress.country}
          </p>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Status history</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          {order.statusHistory.map((entry, index) => (
            <div
              key={`${entry.status}-${index}`}
              className="flex flex-wrap items-center justify-between gap-2 text-sm"
            >
              <span className="font-medium">
                {ORDER_STATUS_LABELS[entry.status]}
              </span>
              <span className="text-muted-foreground">
                {formatDateTime(entry.at)} · {actorLabel(entry.by, order)}
              </span>
            </div>
          ))}
        </CardContent>
      </Card>

      {order.payment ? (
        <Card>
          <CardHeader>
            <CardTitle>Payment</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-3 text-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-muted-foreground">Transaction</span>
              <span>{order.payment.tranId}</span>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-muted-foreground">Status</span>
              <span className="font-medium">
                {PAYMENT_STATUS_LABELS[order.payment.status]}
              </span>
            </div>
            {order.payment.needsReview ? (
              <Alert>
                <AlertDescription>
                  This payment is under review.
                </AlertDescription>
              </Alert>
            ) : null}
            <Link
              href={`/payment/result?tran_id=${encodeURIComponent(order.payment.tranId)}`}
              className={cn(
                buttonVariants({ variant: "outline", size: "sm" }),
                "w-fit",
              )}
            >
              Payment details
            </Link>
          </CardContent>
        </Card>
      ) : null}

      <div>
        <Link
          href="/orders"
          className={cn(buttonVariants({ variant: "outline" }), "w-fit")}
        >
          Back to orders
        </Link>
      </div>
    </div>
  );
}
