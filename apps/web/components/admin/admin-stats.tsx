"use client";

import { useEffect, useState } from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { ROLE_LABELS, type AdminStats as AdminStatsData } from "@/lib/admin";
import { apiFetch, ApiError } from "@/lib/api";
import { ORDER_STATUS_LABELS } from "@/lib/orders";
import { formatBdt } from "@/lib/products";
import { useAdminGuard } from "@/lib/use-admin-guard";

export function AdminStats() {
  const { isAdmin, isPending } = useAdminGuard();
  const [stats, setStats] = useState<AdminStatsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isAdmin) return;

    let cancelled = false;

    apiFetch<AdminStatsData>("/api/admin/stats")
      .then((data) => {
        if (!cancelled) setStats(data);
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(
            err instanceof ApiError ? err.message : "Unable to load stats.",
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isAdmin]);

  if (isPending || !isAdmin) {
    return <p className="text-sm text-muted-foreground">Loading...</p>;
  }

  if (loading) {
    return <p className="text-sm text-muted-foreground">Loading stats...</p>;
  }

  if (error || !stats) {
    return (
      <Alert variant="destructive">
        <AlertDescription>{error ?? "Unable to load stats."}</AlertDescription>
      </Alert>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Admin stats</h1>
        <p className="text-sm text-muted-foreground">
          Revenue, orders, users, and top products.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Revenue</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-3xl font-semibold tracking-tight">
            {formatBdt(stats.revenue)}
          </p>
          <p className="text-sm text-muted-foreground">
            Counts paid payments only.
          </p>
        </CardContent>
      </Card>

      <div className="grid gap-4 sm:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Orders by status</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-2 text-sm">
            {Object.entries(stats.ordersByStatus).map(([status, count]) => (
              <div key={status} className="flex justify-between gap-3">
                <span className="text-muted-foreground">
                  {ORDER_STATUS_LABELS[status as keyof typeof ORDER_STATUS_LABELS] ??
                    status}
                </span>
                <span className="font-medium">{count}</span>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Users by role</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-2 text-sm">
            {Object.entries(stats.usersByRole).map(([role, count]) => (
              <div key={role} className="flex justify-between gap-3">
                <span className="text-muted-foreground">
                  {ROLE_LABELS[role] ?? role}
                </span>
                <span className="font-medium">{count}</span>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Top products</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-2 text-sm">
          {stats.topProducts.length === 0 ? (
            <p className="text-muted-foreground">
              No paid orders yet.
            </p>
          ) : (
            stats.topProducts.map((product, index) => (
              <div
                key={product.productId}
                className="flex flex-wrap items-center justify-between gap-2"
              >
                <span className="font-medium">
                  {index + 1}. {product.title}
                </span>
                <span className="text-muted-foreground">
                  {product.quantity} sold · {formatBdt(product.revenue)}
                </span>
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  );
}
