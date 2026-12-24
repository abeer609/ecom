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
import { formatBdt, type CartResponse } from "@/lib/products";
import { useRequireAuth } from "@/lib/use-require-auth";

export function CheckoutForm() {
  const { session, isPending, isAuthenticated } = useRequireAuth();
  const [cart, setCart] = useState<CartResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  useEffect(() => {
    if (!isAuthenticated) return;

    let cancelled = false;

    apiFetch<CartResponse>("/api/cart")
      .then((data) => {
        if (!cancelled) setCart(data);
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setLoadError(
            err instanceof ApiError
              ? err.message
              : "Unable to load your cart.",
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

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    const formData = new FormData(event.currentTarget);
    const shippingAddress = {
      name: String(formData.get("name") ?? "").trim(),
      phone: String(formData.get("phone") ?? "").trim(),
      address: String(formData.get("address") ?? "").trim(),
      city: String(formData.get("city") ?? "").trim(),
      postcode: String(formData.get("postcode") ?? "").trim(),
      country: String(formData.get("country") ?? "").trim(),
    };

    setPending(true);
    try {
      const result = await apiFetch<{ gatewayUrl: string; tranId: string }>(
        "/api/checkout",
        {
          method: "POST",
          body: JSON.stringify({ shippingAddress }),
        },
      );
      window.location.assign(result.gatewayUrl);
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Unable to start checkout.",
      );
      setPending(false);
    }
  }

  if (isPending || !isAuthenticated) {
    return <p className="text-sm text-muted-foreground">Loading...</p>;
  }

  if (loading) {
    return (
      <p className="text-sm text-muted-foreground">Loading checkout...</p>
    );
  }

  if (loadError) {
    return (
      <Alert variant="destructive">
        <AlertDescription>{loadError}</AlertDescription>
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
        <h1 className="text-2xl font-semibold tracking-tight">Checkout</h1>
        <p className="text-sm text-muted-foreground">
          Enter your shipping address and continue to SSLCommerz.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <Card>
          <CardHeader>
            <CardTitle>Shipping address</CardTitle>
          </CardHeader>
          <CardContent>
            <form
              id="checkout-form"
              onSubmit={handleSubmit}
              className="grid gap-4 sm:grid-cols-2"
            >
              {error ? (
                <div className="sm:col-span-2">
                  <Alert variant="destructive">
                    <AlertDescription>{error}</AlertDescription>
                  </Alert>
                </div>
              ) : null}

              <div className="flex flex-col gap-1.5">
                <Label htmlFor="name">Full name</Label>
                <Input
                  id="name"
                  name="name"
                  required
                  defaultValue={session?.user.name ?? ""}
                />
              </div>

              <div className="flex flex-col gap-1.5">
                <Label htmlFor="phone">Phone</Label>
                <Input
                  id="phone"
                  name="phone"
                  type="tel"
                  required
                  placeholder="01700000000"
                />
              </div>

              <div className="flex flex-col gap-1.5 sm:col-span-2">
                <Label htmlFor="address">Address</Label>
                <Input id="address" name="address" required />
              </div>

              <div className="flex flex-col gap-1.5">
                <Label htmlFor="city">City</Label>
                <Input id="city" name="city" required />
              </div>

              <div className="flex flex-col gap-1.5">
                <Label htmlFor="postcode">Postcode</Label>
                <Input id="postcode" name="postcode" required />
              </div>

              <div className="flex flex-col gap-1.5 sm:col-span-2">
                <Label htmlFor="country">Country</Label>
                <Input
                  id="country"
                  name="country"
                  required
                  defaultValue="Bangladesh"
                />
              </div>
            </form>
          </CardContent>
        </Card>

        <Card className="h-fit">
          <CardHeader>
            <CardTitle>Order summary</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <div className="flex flex-col gap-2">
              {cart.items.map((item) => (
                <div
                  key={item.productId}
                  className="flex items-start justify-between gap-3 text-sm"
                >
                  <span className="text-muted-foreground">
                    {item.title} x {item.quantity}
                  </span>
                  <span className="font-medium">
                    {formatBdt(item.lineTotal)}
                  </span>
                </div>
              ))}
            </div>
            <div className="flex items-center justify-between border-t pt-3">
              <span className="text-sm text-muted-foreground">Subtotal</span>
              <span className="text-lg font-semibold">
                {formatBdt(cart.subtotal)}
              </span>
            </div>
            <Button
              type="submit"
              form="checkout-form"
              disabled={pending}
              className="w-full"
            >
              {pending ? "Redirecting to SSLCommerz..." : "Pay with SSLCommerz"}
            </Button>
            <Link
              href="/cart"
              className={cn(
                buttonVariants({ variant: "ghost", size: "sm" }),
                "w-full",
              )}
            >
              Back to cart
            </Link>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
