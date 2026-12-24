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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import type { AdminOrderListResponse } from "@/lib/admin";
import { apiFetch, ApiError } from "@/lib/api";
import {
  ORDER_STATUS_LABELS,
  PAYMENT_STATUS_LABELS,
  formatDateTime,
} from "@/lib/orders";
import { formatBdt } from "@/lib/products";
import { useAdminGuard } from "@/lib/use-admin-guard";

const STATUS_OPTIONS = [
  { value: "all", label: "All statuses" },
  { value: "pending_payment", label: "Pending payment" },
  { value: "paid", label: "Paid" },
  { value: "approved", label: "Approved" },
  { value: "completed", label: "Completed" },
  { value: "cancelled", label: "Cancelled" },
];

export function AdminOrders() {
  const { isAdmin, isPending } = useAdminGuard();
  const [orders, setOrders] = useState<AdminOrderListResponse["orders"]>([]);
  const [meta, setMeta] = useState({ page: 1, total: 0, totalPages: 0 });
  const [statusFilter, setStatusFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isAdmin) return;

    let cancelled = false;
    const params = new URLSearchParams();
    if (statusFilter !== "all") params.set("status", statusFilter);
    params.set("page", String(page));

    apiFetch<AdminOrderListResponse>(`/api/admin/orders?${params.toString()}`)
      .then((data) => {
        if (cancelled) return;
        setOrders(data.orders);
        setMeta({ page: data.page, total: data.total, totalPages: data.totalPages });
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setError(
          err instanceof ApiError ? err.message : "Unable to load orders.",
        );
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isAdmin, statusFilter, page]);

  function handleFilter(value: string) {
    setStatusFilter(value);
    setPage(1);
    setLoading(true);
    setError(null);
  }

  function changePage(nextPage: number) {
    setPage(nextPage);
    setLoading(true);
    setError(null);
  }

  if (isPending || !isAdmin) {
    return <p className="text-sm text-muted-foreground">Loading...</p>;
  }

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Orders</h1>
        <p className="text-sm text-muted-foreground">
          All orders across the shop, paginated and filterable by status.
        </p>
      </div>

      <div className="flex items-center gap-3">
        <Select
          items={STATUS_OPTIONS}
          value={statusFilter}
          onValueChange={(value) => {
            if (typeof value === "string") handleFilter(value);
          }}
        >
          <SelectTrigger className="w-48" aria-label="Filter by status">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {STATUS_OPTIONS.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      {error ? (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}

      {loading ? (
        <p className="text-sm text-muted-foreground">Loading orders...</p>
      ) : orders.length === 0 ? (
        <Card>
          <CardHeader>
            <CardTitle>No orders found</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-muted-foreground">
              No orders match this filter.
            </p>
          </CardContent>
        </Card>
      ) : (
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
              <CardContent className="flex flex-col gap-3 text-sm">
                <div className="flex flex-wrap gap-x-6 gap-y-1 text-muted-foreground">
                  <span>
                    Buyer: {order.buyer?.name ?? order.userId} (
                    {order.buyer?.email ?? "unknown"})
                  </span>
                  <span>
                    Seller: {order.seller?.name ?? order.sellerId} (
                    {order.seller?.email ?? "unknown"})
                  </span>
                </div>

                <div className="flex flex-col gap-1">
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

                <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-3">
                  <div>
                    <p className="font-medium">{formatBdt(order.subtotal)}</p>
                    <p className="text-xs text-muted-foreground">
                      {formatDateTime(order.createdAt)}
                    </p>
                  </div>
                  {order.payment ? (
                    <p className="text-xs text-muted-foreground">
                      Payment {order.payment.tranId} ·{" "}
                      {PAYMENT_STATUS_LABELS[order.payment.status]}
                      {order.payment.needsReview ? " · under review" : ""}
                    </p>
                  ) : null}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {!loading && !error && meta.total > 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-muted-foreground">
            Page {meta.page} of {Math.max(meta.totalPages, 1)} ({meta.total}{" "}
            orders)
          </p>
          {meta.totalPages > 1 ? (
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={meta.page <= 1}
                onClick={() => changePage(meta.page - 1)}
              >
                Previous
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={meta.page >= meta.totalPages}
                onClick={() => changePage(meta.page + 1)}
              >
                Next
              </Button>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
