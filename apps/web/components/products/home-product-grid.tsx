"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { publicApiFetch, ApiError } from "@/lib/api";
import {
  formatBdt,
  type Product,
  type ProductSearchResponse,
} from "@/lib/products";

const FEATURED_LIMIT = 6;

export function HomeProductGrid() {
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    publicApiFetch<ProductSearchResponse>(
      "/api/products?sort=newest&page=1",
    )
      .then((data) => {
        if (!cancelled) setProducts(data.products.slice(0, FEATURED_LIMIT));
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
  }, []);

  if (loading) {
    return (
      <p className="text-sm text-muted-foreground">Loading products...</p>
    );
  }

  if (error) {
    return (
      <Alert variant="destructive">
        <AlertDescription>{error}</AlertDescription>
      </Alert>
    );
  }

  if (products.length === 0) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>No products yet</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-muted-foreground">
            Sellers have not added products yet.
          </p>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {products.map((product) => (
        <Card key={product.id}>
          <Link
            href={`/products/${product.id}`}
            className="block aspect-[4/3] overflow-hidden bg-muted"
          >
            {product.images[0] ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={product.images[0]}
                alt={product.title}
                className="size-full object-cover transition-transform hover:scale-105"
              />
            ) : (
              <div className="grid size-full place-items-center text-sm text-muted-foreground">
                No image
              </div>
            )}
          </Link>
          <CardHeader>
            <CardTitle className="line-clamp-1">
              <Link href={`/products/${product.id}`}>{product.title}</Link>
            </CardTitle>
            <p className="text-sm text-muted-foreground">{product.category}</p>
          </CardHeader>
          <CardContent className="flex items-center justify-between text-sm">
            <span className="font-medium">{formatBdt(product.price)}</span>
            <span className="text-muted-foreground">
              {product.stock > 0 ? `Stock: ${product.stock}` : "Out of stock"}
            </span>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
