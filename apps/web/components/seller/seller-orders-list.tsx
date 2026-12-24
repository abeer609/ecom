"use client";

import { useEffect, useState } from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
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
import { useSellerGuard } from "@/lib/use-seller-guard";

export function SellerOrdersList() {
  const { isSeller, isPending } = useSellerGuard();
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  useEffect(() => {
    if (!isSeller) return;

    let cancelled = false;

    apiFetch<{ orders: Order[] }>("/api/seller/orders")
      .then((data) => {
        if (!cancelled) setOrders(data.orders);
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(
            err instanceof ApiError
              ? err.message
              : "Unable to load seller orders.",
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isSeller]);

  async function handleTransition(
    order: Order,
    target: "approved" | "completed",
  ) {
    setUpdatingId(order.id);
    setError(null);
    try {
      const result = await apiFetch<{ order: Order }>(
        `/api/seller/orders/${order.id}/status`,
        {
          method: "PATCH",
          body: JSON.stringify({ status: target }),
        },
      );
      setOrders((current) =>
        current.map((item) =>
          item.id === result.order.id ? result.order : item,
        ),
      );
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "Unable to update the order.",
      );
    } finally {
      setUpdatingId(null);
    }
  }

  if (isPending || !isSeller) {
    return <p className="text-sm text-muted-foreground">Loading...</p>;
  }

  if (loading) {
    return (
      <p className="text-sm text-muted-foreground">Loading seller orders...</p>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Seller orders</h1>
        <p className="text-sm text-muted-foreground">
          Approve paid orders and mark them completed.
        </p>
      </div>

      {error ? (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}

      {orders.length === 0 ? (
        <Card>
          <CardHeader>
            <CardTitle>No paid orders yet</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-muted-foreground">
              Paid orders for your products will appear here.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="flex flex-col gap-4">
          {orders.map((order) => {
            const held = order.payment?.needsReview ?? false;
            const canApprove = order.status === "paid" && !held;
            const busy = updatingId === order.id;

            return (
              <Card key={order.id}>
                <CardHeader>
                  <CardTitle className="flex flex-wrap items-center justify-between gap-2">
                    <span>Order {order.id.slice(-6).toUpperCase()}</span>
                    <span className="text-sm font-normal text-muted-foreground">
                      {ORDER_STATUS_LABELS[order.status]}
                    </span>
                  </CardTitle>
                </CardHeader>
                <CardContent className="flex flex-col gap-4">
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

                  <div className="text-sm text-muted-foreground">
                    <p>
                      {order.shippingAddress.name} ·{" "}
                      {order.shippingAddress.phone}
                    </p>
                    <p>
                      {order.shippingAddress.address},{" "}
                      {order.shippingAddress.city}{" "}
                      {order.shippingAddress.postcode},{" "}
                      {order.shippingAddress.country}
                    </p>
                  </div>

                  {held ? (
                    <Alert>
                      <AlertDescription>
                        Payment is under review. This order cannot be approved
                        until an admin clears the review.
                      </AlertDescription>
                    </Alert>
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
                    <div className="flex items-center gap-2">
                      {order.status === "paid" ? (
                        <Button
                          size="sm"
                          disabled={!canApprove || busy}
                          onClick={() => void handleTransition(order, "approved")}
                        >
                          {busy ? "Approving..." : "Approve order"}
                        </Button>
                      ) : null}
                      {order.status === "approved" ? (
                        <Button
                          size="sm"
                          disabled={busy}
                          onClick={() =>
                            void handleTransition(order, "completed")
                          }
                        >
                          {busy ? "Completing..." : "Mark completed"}
                        </Button>
                      ) : null}
                      {order.status === "completed" ? (
                        <span className="text-sm text-muted-foreground">
                          Completed
                        </span>
                      ) : null}
                    </div>
                  </div>

                  {order.payment ? (
                    <p className="text-xs text-muted-foreground">
                      Payment {order.payment.tranId} ·{" "}
                      {PAYMENT_STATUS_LABELS[order.payment.status]}
                    </p>
                  ) : null}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
