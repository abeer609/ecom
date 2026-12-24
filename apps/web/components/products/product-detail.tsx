"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { cn } from "cn";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { apiFetch, ApiError, publicApiFetch } from "@/lib/api";
import { authClient } from "@/lib/auth-client";
import { notifyCartUpdated } from "@/lib/cart-events";
import {
  formatBdt,
  type CartResponse,
  type Product,
  type ProductSearchResponse,
} from "@/lib/products";

interface ProductDetailProps {
  productId: string;
}

export function ProductDetail({ productId }: ProductDetailProps) {
  const { data: session, isPending: sessionPending } = authClient.useSession();
  const [product, setProduct] = useState<Product | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [quantity, setQuantity] = useState("1");
  const [adding, setAdding] = useState(false);
  const [addError, setAddError] = useState<string | null>(null);
  const [added, setAdded] = useState(false);
  const [relatedState, setRelatedState] = useState<{
    productId: string;
    products: Product[];
    error: string | null;
  } | null>(null);

  useEffect(() => {
    let cancelled = false;

    publicApiFetch<{ product: Product }>(`/api/products/${productId}`)
      .then((data) => {
        if (!cancelled) setProduct(data.product);
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(
            err instanceof ApiError
              ? err.message
              : "Unable to load the product.",
          );
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [productId]);

  useEffect(() => {
    if (!product) return;
    let cancelled = false;

    publicApiFetch<ProductSearchResponse>(
      `/api/products?category=${encodeURIComponent(product.category)}&sort=newest&page=1`,
    )
      .then((data) => {
        if (!cancelled) {
          setRelatedState({
            productId: product.id,
            products: data.products
              .filter((item) => item.id !== product.id)
              .slice(0, 4),
            error: null,
          });
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setRelatedState({
            productId: product.id,
            products: [],
            error:
              err instanceof ApiError
                ? err.message
                : "Unable to load related products.",
          });
        }
      });

    return () => {
      cancelled = true;
    };
  }, [product]);

  async function handleAddToCart() {
    if (!product) return;
    setAddError(null);
    setAdded(false);

    const qty = Number(quantity);
    if (!Number.isInteger(qty) || qty < 1) {
      setAddError("Enter a whole number of at least 1.");
      return;
    }
    if (qty > product.stock) {
      setAddError(`Only ${product.stock} in stock.`);
      return;
    }

    setAdding(true);
    try {
      const cart = await apiFetch<CartResponse>(`/api/cart/items/${product.id}`, {
        method: "PUT",
        body: JSON.stringify({ quantity: qty }),
      });
      setAdded(true);
      notifyCartUpdated(cart.itemCount);
    } catch (err) {
      setAddError(
        err instanceof ApiError ? err.message : "Unable to add to cart.",
      );
    } finally {
      setAdding(false);
    }
  }

  if (loading) {
    return <p className="text-sm text-muted-foreground">Loading product...</p>;
  }

  if (error || !product) {
    return (
      <div className="flex flex-col gap-4">
        <Alert variant="destructive">
          <AlertDescription>{error ?? "Product not found."}</AlertDescription>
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

  const relatedLoading = relatedState?.productId !== product.id;
  const relatedProducts = relatedLoading ? [] : (relatedState?.products ?? []);
  const relatedError = relatedLoading ? null : (relatedState?.error ?? null);

  return (
    <div className="flex flex-col gap-10">
      <div className="grid gap-8 lg:grid-cols-2">
        <div className="flex flex-col gap-3">
          <div className="aspect-square overflow-hidden rounded-xl border bg-muted">
            {product.images[0] ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={product.images[0]}
                alt={product.title}
                className="size-full object-cover"
              />
            ) : (
              <div className="grid size-full place-items-center text-sm text-muted-foreground">
                No image
              </div>
            )}
          </div>
          {product.images.length > 1 ? (
            <div className="grid grid-cols-4 gap-2">
              {product.images.slice(1).map((image, index) => (
                <div
                  key={`${image}-${index}`}
                  className="aspect-square overflow-hidden rounded-lg border bg-muted"
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={image}
                    alt={`${product.title} ${index + 2}`}
                    className="size-full object-cover"
                  />
                </div>
              ))}
            </div>
          ) : null}
        </div>

        <div className="flex flex-col gap-4">
          <div>
            <p className="text-sm text-muted-foreground">{product.category}</p>
            <h1 className="text-3xl font-semibold tracking-tight">
              {product.title}
            </h1>
          </div>

          <p className="text-2xl font-semibold">{formatBdt(product.price)}</p>
          <p className="text-sm text-muted-foreground">
            {product.stock > 0 ? `${product.stock} in stock` : "Out of stock"}
          </p>
          <p className="whitespace-pre-line text-sm leading-6 text-muted-foreground">
            {product.description}
          </p>

          <Card>
            <CardHeader>
              <CardTitle>Add to cart</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              {sessionPending ? (
                <p className="text-sm text-muted-foreground">
                  Checking sign-in...
                </p>
              ) : !session ? (
                <Link href="/login" className={cn(buttonVariants(), "w-fit")}>
                  Sign in to add to cart
                </Link>
              ) : (
                <>
                  <div className="flex flex-wrap items-end gap-3">
                    <div className="flex flex-col gap-1.5">
                      <Label htmlFor="quantity">Quantity</Label>
                      <Input
                        id="quantity"
                        type="number"
                        min={1}
                        max={Math.max(product.stock, 1)}
                        step={1}
                        value={quantity}
                        onChange={(event) => setQuantity(event.target.value)}
                        disabled={product.stock === 0}
                        className="w-24"
                      />
                    </div>
                    <Button
                      onClick={() => void handleAddToCart()}
                      disabled={product.stock === 0 || adding}
                    >
                      {adding ? "Adding..." : "Add to cart"}
                    </Button>
                  </div>

                  {product.stock === 0 ? (
                    <p className="text-sm text-destructive">Out of stock.</p>
                  ) : null}

                  {addError ? (
                    <Alert variant="destructive">
                      <AlertDescription>{addError}</AlertDescription>
                    </Alert>
                  ) : null}

                  {added ? (
                    <Alert>
                      <AlertDescription>
                        Added to cart.{" "}
                        <Link href="/cart" className="font-medium underline">
                          View cart
                        </Link>
                      </AlertDescription>
                    </Alert>
                  ) : null}
                </>
              )}
            </CardContent>
          </Card>

          <Link
            href="/products"
            className={cn(buttonVariants({ variant: "ghost" }), "w-fit")}
          >
            Back to products
          </Link>
        </div>
      </div>

      <section
        className="flex flex-col gap-4"
        aria-labelledby="related-products-heading"
      >
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2
              id="related-products-heading"
              className="text-2xl font-semibold tracking-tight"
            >
              Related products
            </h2>
            <p className="text-sm text-muted-foreground">
              More in {product.category}
            </p>
          </div>
          <Link
            href={`/products?category=${encodeURIComponent(product.category)}`}
            className={cn(buttonVariants({ variant: "outline" }), "w-fit")}
          >
            View all
          </Link>
        </div>

        {relatedLoading ? (
          <p className="text-sm text-muted-foreground">
            Loading related products...
          </p>
        ) : relatedError ? (
          <Alert variant="destructive">
            <AlertDescription>{relatedError}</AlertDescription>
          </Alert>
        ) : relatedProducts.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            No other products in this category yet.
          </p>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {relatedProducts.map((related) => (
              <Card key={related.id}>
                <Link
                  href={`/products/${related.id}`}
                  className="block aspect-[4/3] overflow-hidden bg-muted"
                >
                  {related.images[0] ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={related.images[0]}
                      alt={related.title}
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
                    <Link href={`/products/${related.id}`}>
                      {related.title}
                    </Link>
                  </CardTitle>
                  <p className="text-sm text-muted-foreground">
                    {related.category}
                  </p>
                </CardHeader>
                <CardContent className="flex items-center justify-between text-sm">
                  <span className="font-medium">
                    {formatBdt(related.price)}
                  </span>
                  <span className="text-muted-foreground">
                    {related.stock > 0
                      ? `Stock: ${related.stock}`
                      : "Out of stock"}
                  </span>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
