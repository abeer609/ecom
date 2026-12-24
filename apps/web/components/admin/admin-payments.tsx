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
import type {
  AdminPayment,
  AdminPaymentListResponse,
} from "@/lib/admin";
import { apiFetch, ApiError } from "@/lib/api";
import { PAYMENT_STATUS_LABELS, formatDateTime } from "@/lib/orders";
import { formatBdt } from "@/lib/products";
import { useAdminGuard } from "@/lib/use-admin-guard";

const STATUS_OPTIONS = [
  { value: "all", label: "All statuses" },
  { value: "pending", label: "Pending" },
  { value: "paid", label: "Paid" },
  { value: "failed", label: "Failed" },
  { value: "cancelled", label: "Cancelled" },
];

export function AdminPayments() {
  const { isAdmin, isPending } = useAdminGuard();
  const [payments, setPayments] = useState<AdminPayment[]>([]);
  const [meta, setMeta] = useState({ page: 1, total: 0, totalPages: 0 });
  const [statusFilter, setStatusFilter] = useState("all");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyPaymentId, setBusyPaymentId] = useState<string | null>(null);

  useEffect(() => {
    if (!isAdmin) return;

    let cancelled = false;
    const params = new URLSearchParams();
    if (statusFilter !== "all") params.set("status", statusFilter);
    params.set("page", String(page));

    apiFetch<AdminPaymentListResponse>(
      `/api/admin/payments?${params.toString()}`,
    )
      .then((data) => {
        if (cancelled) return;
        setPayments(data.payments);
        setMeta({
          page: data.page,
          total: data.total,
          totalPages: data.totalPages,
        });
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setError(
          err instanceof ApiError ? err.message : "Unable to load payments.",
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

  async function handleClearReview(payment: AdminPayment) {
    setBusyPaymentId(payment.id);
    setError(null);
    try {
      const result = await apiFetch<{ payment: AdminPayment }>(
        `/api/admin/payments/${payment.id}/review`,
        { method: "PATCH" },
      );
      setPayments((current) =>
        current.map((item) =>
          item.id === payment.id ? result.payment : item,
        ),
      );
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "Unable to clear the review flag.",
      );
    } finally {
      setBusyPaymentId(null);
    }
  }

  if (isPending || !isAdmin) {
    return <p className="text-sm text-muted-foreground">Loading...</p>;
  }

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Payments</h1>
        <p className="text-sm text-muted-foreground">
          All payments, review flags, and raw gateway responses.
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
        <p className="text-sm text-muted-foreground">Loading payments...</p>
      ) : payments.length === 0 ? (
        <Card>
          <CardHeader>
            <CardTitle>No payments found</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-muted-foreground">
              No payments match this filter.
            </p>
          </CardContent>
        </Card>
      ) : (
        <div className="flex flex-col gap-4">
          {payments.map((payment) => {
            const busy = busyPaymentId === payment.id;

            return (
              <Card key={payment.id}>
                <CardHeader>
                  <CardTitle className="flex flex-wrap items-center justify-between gap-2">
                    <span>{payment.tranId}</span>
                    <span className="text-sm font-normal text-muted-foreground">
                      {PAYMENT_STATUS_LABELS[payment.status]}
                    </span>
                  </CardTitle>
                </CardHeader>
                <CardContent className="flex flex-col gap-3 text-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-muted-foreground">
                      {payment.buyer?.name ?? payment.userId} (
                      {payment.buyer?.email ?? "unknown"})
                    </span>
                    <span className="text-lg font-semibold">
                      {formatBdt(payment.amount)}
                    </span>
                  </div>

                  <div className="flex flex-wrap gap-x-6 gap-y-1 text-xs text-muted-foreground">
                    <span>Card: {payment.cardType ?? "—"}</span>
                    <span>Risk: {payment.riskLevel ?? "—"}</span>
                    <span>Val ID: {payment.valId ?? "—"}</span>
                    <span>
                      Created: {formatDateTime(payment.createdAt)}
                      {payment.paidAt
                        ? ` · Paid: ${formatDateTime(payment.paidAt)}`
                        : ""}
                    </span>
                  </div>

                  {payment.needsReview ? (
                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-destructive/30 bg-destructive/5 p-3">
                      <div>
                        <p className="font-medium text-destructive">
                          Needs review
                        </p>
                        <p className="text-xs text-muted-foreground">
                          Reason: {payment.reviewReason ?? "unspecified"}
                        </p>
                      </div>
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={busy}
                        onClick={() => void handleClearReview(payment)}
                      >
                        {busy ? "Clearing..." : "Clear review"}
                      </Button>
                    </div>
                  ) : null}

                  {payment.gatewayResponse ? (
                    <details className="text-xs">
                      <summary className="cursor-pointer text-muted-foreground">
                        Gateway response
                      </summary>
                      <pre className="mt-2 max-h-60 overflow-auto rounded-lg bg-muted p-2">
                        {JSON.stringify(payment.gatewayResponse, null, 2)}
                      </pre>
                    </details>
                  ) : null}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {!loading && !error && meta.total > 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-muted-foreground">
            Page {meta.page} of {Math.max(meta.totalPages, 1)} ({meta.total}{" "}
            payments)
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
