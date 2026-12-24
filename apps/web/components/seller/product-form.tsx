"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { productCreateSchema } from "@ecom/shared";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { apiFetch, ApiError } from "@/lib/api";
import type { SellerProduct } from "@/lib/products";
import { useSellerGuard } from "@/lib/use-seller-guard";

interface ProductFormProps {
  productId?: string;
}

export function ProductForm({ productId }: ProductFormProps) {
  const router = useRouter();
  const { isSeller, isPending } = useSellerGuard();
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState("");
  const [price, setPrice] = useState("");
  const [stock, setStock] = useState("0");
  const [images, setImages] = useState("");
  const [loading, setLoading] = useState(Boolean(productId));
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isSeller || !productId) return;

    let cancelled = false;

    apiFetch<{ products: SellerProduct[] }>("/api/seller/products")
      .then((data) => {
        if (cancelled) return;
        const product = data.products.find((item) => item.id === productId);
        if (!product) {
          setError("Product not found.");
          return;
        }
        setTitle(product.title);
        setDescription(product.description);
        setCategory(product.category);
        setPrice((product.price / 100).toString());
        setStock(String(product.stock));
        setImages(product.images.join("\n"));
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
  }, [isSeller, productId]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);

    const payload = {
      title: title.trim(),
      description: description.trim(),
      category: category.trim(),
      images: images
        .split("\n")
        .map((line) => line.trim())
        .filter(Boolean),
      price: Math.round(Number(price) * 100),
      stock: Number(stock),
    };

    const parsed = productCreateSchema.safeParse(payload);
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      setError(
        issue
          ? `${issue.path.map(String).join(".")}: ${issue.message}`
          : "Invalid input.",
      );
      return;
    }

    setPending(true);
    try {
      if (productId) {
        await apiFetch<{ product: SellerProduct }>(
          `/api/seller/products/${productId}`,
          { method: "PATCH", body: JSON.stringify(parsed.data) },
        );
      } else {
        await apiFetch<{ product: SellerProduct }>("/api/seller/products", {
          method: "POST",
          body: JSON.stringify(parsed.data),
        });
      }
      router.push("/seller/products");
      router.refresh();
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Unable to save the product.",
      );
    } finally {
      setPending(false);
    }
  }

  if (isPending || !isSeller) {
    return <p className="text-sm text-muted-foreground">Loading...</p>;
  }

  return (
    <Card className="mx-auto w-full max-w-2xl">
      <CardHeader>
        <CardTitle>{productId ? "Edit product" : "New product"}</CardTitle>
        <CardDescription>
          {productId
            ? "Update the details of your product."
            : "Add a product to your shop."}
        </CardDescription>
      </CardHeader>
      <CardContent>
        {loading ? (
          <p className="text-sm text-muted-foreground">Loading product...</p>
        ) : (
          <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            {error ? (
              <Alert variant="destructive">
                <AlertDescription>{error}</AlertDescription>
              </Alert>
            ) : null}

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="title">Title</Label>
              <Input
                id="title"
                required
                value={title}
                onChange={(event) => setTitle(event.target.value)}
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="description">Description</Label>
              <Textarea
                id="description"
                required
                rows={4}
                value={description}
                onChange={(event) => setDescription(event.target.value)}
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="category">Category</Label>
                <Input
                  id="category"
                  required
                  value={category}
                  onChange={(event) => setCategory(event.target.value)}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="stock">Stock</Label>
                <Input
                  id="stock"
                  type="number"
                  min={0}
                  step={1}
                  required
                  value={stock}
                  onChange={(event) => setStock(event.target.value)}
                />
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="price">Price (BDT)</Label>
              <Input
                id="price"
                type="number"
                min="0.01"
                step="0.01"
                required
                value={price}
                onChange={(event) => setPrice(event.target.value)}
              />
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="images">Image URLs (one per line)</Label>
              <Textarea
                id="images"
                rows={3}
                placeholder="https://example.com/image.png"
                value={images}
                onChange={(event) => setImages(event.target.value)}
              />
            </div>

            <CardFooter className="px-0 pb-0">
              <Button type="submit" disabled={pending}>
                {pending
                  ? "Saving..."
                  : productId
                    ? "Save changes"
                    : "Create product"}
              </Button>
              <Link
                href="/seller/products"
                className={buttonVariants({ variant: "ghost" })}
              >
                Cancel
              </Link>
            </CardFooter>
          </form>
        )}
      </CardContent>
    </Card>
  );
}
