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
  formatDateTime,
  type Order,
} from "@/lib/orders";
import { formatBdt } from "@/lib/products";
import { useRequireAuth } from "@/lib/use-require-auth";

export function OrdersList() {
  const { isPending, isAuthenticated } = useRequireAuth();
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isAuthenticated) return;

    let cancelled = false;

    apiFetch<{ orders: Order[] }>("/api/orders")
      .then((data) => {
        if (!cancelled) setOrders(data.orders);
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(
            err instanceof ApiError ? err.message : "Unable to load orders.",
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isAuthenticated]);

  if (isPending || !isAuthenticated) {
    return <p className="text-sm text-muted-foreground">Loading...</p>;
  }

  if (loading) {
    return <p className="text-sm text-muted-foreground">Loading orders...</p>;
  }

  if (error) {
    return (
      <Alert variant="destructive">
        <AlertDescription>{error}</AlertDescription>
      </Alert>
    );
  }

  if (orders.length === 0) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>No orders yet</CardTitle>
        </CardHeader>
        <CardContent>
          <Link href="/products" className={buttonVariants()}>
            Browse products
          </Link>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Your orders</h1>
        <p className="text-sm text-muted-foreground">
          Track your purchases and their status.
        </p>
      </div>

      <div className="flex flex-col gap-4">
        {orders.map((order) => (
          <Card key={order.id}>
            <CardHeader>
              <CardTitle className="flex flex-wrap items-center justify-between gap-2">
                <span>Order {order.id.slice(-6).toUpperCase()}</span>
                <span className="text-sm font-normal text-muted-foreground">
                  {ORDER_STATUS_LABELS[order.status]}
                </span>
              </CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-3">
              <div className="flex flex-col gap-1 text-sm">
                {order.items.map((item) => (
                  <div
                    key={item.productId}
                    className="flex justify-between gap-3"
                  >
                    <span className="text-muted-foreground">
                      {item.title} x {item.quantity}
                    </span>
                    <span>{formatBdt(item.price * item.quantity)}</span>
                  </div>
                ))}
              </div>

              {order.payment?.needsReview ? (
                <p className="text-sm text-muted-foreground">
                  Payment is under review.
                </p>
              ) : null}

              <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-3">
                <div>
                  <p className="text-sm font-medium">
                    {formatBdt(order.subtotal)}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {formatDateTime(order.createdAt)}
                  </p>
                </div>
                <Link
                  href={`/orders/${order.id}`}
                  className={cn(buttonVariants({ variant: "outline", size: "sm" }))}
                >
                  View details
                </Link>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
