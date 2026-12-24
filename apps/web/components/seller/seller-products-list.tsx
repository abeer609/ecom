"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { PencilIcon, PlusIcon, Trash2Icon } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { apiFetch, ApiError } from "@/lib/api";
import { formatBdt, type SellerProduct } from "@/lib/products";
import { useSellerGuard } from "@/lib/use-seller-guard";

export function SellerProductsList() {
  const { isSeller, isPending } = useSellerGuard();
  const [products, setProducts] = useState<SellerProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  useEffect(() => {
    if (!isSeller) return;

    let cancelled = false;

    apiFetch<{ products: SellerProduct[] }>("/api/seller/products")
      .then((data) => {
        if (!cancelled) setProducts(data.products);
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(
            err instanceof ApiError ? err.message : "Unable to load products.",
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

  async function handleDelete(product: SellerProduct) {
    if (!window.confirm(`Delete "${product.title}"?`)) return;

    setDeletingId(product.id);
    setError(null);
    try {
      await apiFetch<void>(`/api/seller/products/${product.id}`, {
        method: "DELETE",
      });
      setProducts((current) =>
        current.filter((item) => item.id !== product.id),
      );
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Unable to delete the product.",
      );
    } finally {
      setDeletingId(null);
    }
  }

  if (isPending || !isSeller) {
    return <p className="text-sm text-muted-foreground">Loading...</p>;
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">My products</h1>
          <p className="text-sm text-muted-foreground">
            Manage the products in your shop.
          </p>
        </div>
        <Link href="/seller/products/new" className={buttonVariants()}>
          <PlusIcon />
          New product
        </Link>
      </div>

      {error ? (
        <Alert variant="destructive">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}

      {loading ? (
        <p className="text-sm text-muted-foreground">Loading products...</p>
      ) : products.length === 0 ? (
        <Card>
          <CardHeader>
            <CardTitle>No products yet</CardTitle>
            <CardDescription>
              Add your first product to start selling.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Link href="/seller/products/new" className={buttonVariants()}>
              <PlusIcon />
              Add a product
            </Link>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {products.map((product) => (
            <Card key={product.id}>
              <CardHeader>
                <CardTitle className="line-clamp-1">{product.title}</CardTitle>
                <CardDescription>{product.category}</CardDescription>
              </CardHeader>
              <CardContent className="flex flex-col gap-3">
                <div className="flex items-center justify-between text-sm">
                  <span className="font-medium">{formatBdt(product.price)}</span>
                  <span className="text-muted-foreground">
                    Stock: {product.stock}
                  </span>
                </div>
                <div className="flex gap-2">
                  <Link
                    href={`/seller/products/${product.id}/edit`}
                    className={buttonVariants({
                      variant: "outline",
                      size: "sm",
                    })}
                  >
                    <PencilIcon />
                    Edit
                  </Link>
                  <Button
                    variant="destructive"
                    size="sm"
                    disabled={deletingId === product.id}
                    onClick={() => void handleDelete(product)}
                  >
                    <Trash2Icon />
                    {deletingId === product.id ? "Deleting..." : "Delete"}
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
