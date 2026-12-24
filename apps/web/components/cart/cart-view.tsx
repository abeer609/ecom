"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";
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
import { apiFetch, ApiError } from "@/lib/api";
import { notifyCartUpdated } from "@/lib/cart-events";
import { formatBdt, type CartItem, type CartResponse } from "@/lib/products";
import { useRequireAuth } from "@/lib/use-require-auth";

interface CartItemRowProps {
  item: CartItem;
  onCartChange: (cart: CartResponse) => void;
  onRemoved: () => Promise<void>;
}

function CartItemRow({ item, onCartChange, onRemoved }: CartItemRowProps) {
  const [quantity, setQuantity] = useState(String(item.quantity));
  const [pending, setPending] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleUpdate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    const qty = Number(quantity);
    if (!Number.isInteger(qty) || qty < 1) {
      setError("Enter a whole number of at least 1.");
      return;
    }
    if (qty > item.stock) {
      setError(`Only ${item.stock} in stock.`);
      return;
    }

    setPending(true);
    try {
      const cart = await apiFetch<CartResponse>(
        `/api/cart/items/${item.productId}`,
        { method: "PUT", body: JSON.stringify({ quantity: qty }) },
      );
      onCartChange(cart);
      notifyCartUpdated(cart.itemCount);
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Unable to update the cart.",
      );
    } finally {
      setPending(false);
    }
  }

  async function handleRemove() {
    setRemoving(true);
    setError(null);
    try {
      await apiFetch<void>(`/api/cart/items/${item.productId}`, {
        method: "DELETE",
      });
      await onRemoved();
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Unable to remove the item.",
      );
    } finally {
      setRemoving(false);
    }
  }

  return (
    <Card>
      <CardContent className="flex flex-col gap-4">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
          <Link
            href={`/products/${item.productId}`}
            className="block size-24 shrink-0 overflow-hidden rounded-lg border bg-muted"
          >
            {item.image ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={item.image}
                alt={item.title}
                className="size-full object-cover"
              />
            ) : (
              <div className="grid size-full place-items-center text-xs text-muted-foreground">
                No image
              </div>
            )}
          </Link>

          <div className="flex flex-1 flex-col gap-1">
            <Link
              href={`/products/${item.productId}`}
              className="font-medium hover:underline"
            >
              {item.title}
            </Link>
            <p className="text-sm text-muted-foreground">
              {formatBdt(item.price)} each · {item.stock} in stock
            </p>
            {item.quantity > item.stock ? (
              <p className="text-sm text-destructive">
                Only {item.stock} in stock.
              </p>
            ) : null}
          </div>

          <form onSubmit={handleUpdate} className="flex items-end gap-2">
            <div className="flex flex-col gap-1">
              <Label
                htmlFor={`quantity-${item.productId}`}
                className="text-xs text-muted-foreground"
              >
                Quantity
              </Label>
              <Input
                id={`quantity-${item.productId}`}
                type="number"
                min={1}
                max={Math.max(item.stock, 1)}
                step={1}
                value={quantity}
                onChange={(event) => setQuantity(event.target.value)}
                className="w-20"
              />
            </div>
            <Button
              type="submit"
              variant="outline"
              size="sm"
              disabled={pending}
            >
              {pending ? "Updating..." : "Update"}
            </Button>
          </form>

          <div className="flex flex-col items-end gap-2">
            <span className="font-medium">{formatBdt(item.lineTotal)}</span>
            <Button
              variant="destructive"
              size="sm"
              disabled={removing}
              onClick={() => void handleRemove()}
            >
              {removing ? "Removing..." : "Remove"}
            </Button>
          </div>
        </div>

        {error ? (
          <Alert variant="destructive">
            <AlertDescription>{error}</AlertDescription>
          </Alert>
        ) : null}
      </CardContent>
    </Card>
  );
}

export function CartView() {
  const { isPending, isAuthenticated } = useRequireAuth();
  const [cart, setCart] = useState<CartResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isAuthenticated) return;

    let cancelled = false;

    apiFetch<CartResponse>("/api/cart")
      .then((data) => {
        if (!cancelled) setCart(data);
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(
            err instanceof ApiError ? err.message : "Unable to load your cart.",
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

  async function refreshCart() {
    const data = await apiFetch<CartResponse>("/api/cart");
    setCart(data);
    notifyCartUpdated(data.itemCount);
  }

  if (isPending || !isAuthenticated) {
    return <p className="text-sm text-muted-foreground">Loading...</p>;
  }

  if (loading) {
    return <p className="text-sm text-muted-foreground">Loading cart...</p>;
  }

  if (error) {
    return (
      <Alert variant="destructive">
        <AlertDescription>{error}</AlertDescription>
      </Alert>
    );
  }

  if (!cart || cart.items.length === 0) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Your cart is empty</CardTitle>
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
        <h1 className="text-2xl font-semibold tracking-tight">Your cart</h1>
        <p className="text-sm text-muted-foreground">
          {cart.itemCount} item{cart.itemCount === 1 ? "" : "s"} in your cart.
        </p>
      </div>

      <div className="flex flex-col gap-4">
        {cart.items.map((item) => (
          <CartItemRow
            key={`${item.productId}-${item.quantity}`}
            item={item}
            onCartChange={setCart}
            onRemoved={refreshCart}
          />
        ))}
      </div>

      <Card>
        <CardContent className="flex items-center justify-between">
          <span className="text-sm text-muted-foreground">Subtotal</span>
          <span className="text-lg font-semibold">
            {formatBdt(cart.subtotal)}
          </span>
        </CardContent>
      </Card>

      <div className="flex flex-wrap gap-3">
        <Link href="/checkout" className={buttonVariants()}>
          Proceed to checkout
        </Link>
        <Link
          href="/products"
          className={cn(buttonVariants({ variant: "outline" }), "w-fit")}
        >
          Continue shopping
        </Link>
      </div>
    </div>
  );
}
