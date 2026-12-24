"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { SearchIcon } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { publicApiFetch, ApiError } from "@/lib/api";
import {
  formatBdt,
  type Product,
  type ProductSearchResponse,
} from "@/lib/products";

const DEFAULT_SORT = "newest";

const SORT_OPTIONS = [
  { value: "newest", label: "Newest" },
  { value: "price_asc", label: "Price: low to high" },
  { value: "price_desc", label: "Price: high to low" },
];

function buildApiQuery(searchParams: URLSearchParams) {
  const params = new URLSearchParams();
  const q = searchParams.get("q")?.trim();
  const category = searchParams.get("category")?.trim();
  const min = searchParams.get("min")?.trim();
  const max = searchParams.get("max")?.trim();
  const sort = searchParams.get("sort") ?? DEFAULT_SORT;
  const page = searchParams.get("page") ?? "1";

  if (q) params.set("q", q);
  if (category) params.set("category", category);
  if (min) params.set("min", String(Math.round(Number(min) * 100)));
  if (max) params.set("max", String(Math.round(Number(max) * 100)));
  params.set("sort", sort);
  params.set("page", page);
  return params.toString();
}

interface ProductsFiltersProps {
  searchString: string;
  onSearch: (params: URLSearchParams) => void;
}

function ProductsFilters({ searchString, onSearch }: ProductsFiltersProps) {
  const initial = new URLSearchParams(searchString);
  const initialSort = initial.get("sort");
  const [sort, setSort] = useState(
    SORT_OPTIONS.some((option) => option.value === initialSort)
      ? (initialSort as string)
      : DEFAULT_SORT,
  );

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const params = new URLSearchParams();
    const q = String(formData.get("q") ?? "").trim();
    const category = String(formData.get("category") ?? "").trim();
    const min = String(formData.get("min") ?? "").trim();
    const max = String(formData.get("max") ?? "").trim();

    if (q) params.set("q", q);
    if (category) params.set("category", category);
    if (min) params.set("min", min);
    if (max) params.set("max", max);
    if (sort && sort !== DEFAULT_SORT) params.set("sort", sort);
    onSearch(params);
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="grid gap-4 rounded-xl border bg-card p-4 sm:grid-cols-2 lg:grid-cols-4"
    >
      <div className="flex flex-col gap-1.5 lg:col-span-2">
        <Label htmlFor="q">Search</Label>
        <Input
          id="q"
          name="q"
          placeholder="Search products"
          defaultValue={initial.get("q") ?? ""}
        />
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="category">Category</Label>
        <Input
          id="category"
          name="category"
          placeholder="e.g. electronics"
          defaultValue={initial.get("category") ?? ""}
        />
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="sort">Sort</Label>
        <Select
          items={SORT_OPTIONS}
          value={sort}
          onValueChange={(value) => {
            if (typeof value === "string") setSort(value);
          }}
        >
          <SelectTrigger id="sort" className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {SORT_OPTIONS.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="min">Min price (BDT)</Label>
        <Input
          id="min"
          name="min"
          type="number"
          min="0"
          step="0.01"
          defaultValue={initial.get("min") ?? ""}
        />
      </div>

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="max">Max price (BDT)</Label>
        <Input
          id="max"
          name="max"
          type="number"
          min="0"
          step="0.01"
          defaultValue={initial.get("max") ?? ""}
        />
      </div>

      <div className="flex items-end gap-2 lg:col-span-2">
        <Button type="submit">
          <SearchIcon />
          Search
        </Button>
        <Button
          type="button"
          variant="ghost"
          onClick={() => onSearch(new URLSearchParams())}
        >
          Clear
        </Button>
      </div>
    </form>
  );
}

export function ProductsBrowser() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const searchString = searchParams.toString();

  const [products, setProducts] = useState<Product[]>([]);
  const [meta, setMeta] = useState({
    page: 1,
    pageSize: 12,
    total: 0,
    totalPages: 0,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const apiQuery = buildApiQuery(new URLSearchParams(searchString));

    publicApiFetch<ProductSearchResponse>(`/api/products?${apiQuery}`)
      .then((data) => {
        if (cancelled) return;
        setProducts(data.products);
        setMeta({
          page: data.page,
          pageSize: data.pageSize,
          total: data.total,
          totalPages: data.totalPages,
        });
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setProducts([]);
        setMeta({ page: 1, pageSize: 12, total: 0, totalPages: 0 });
        setError(
          err instanceof ApiError ? err.message : "Unable to load products.",
        );
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [searchString]);

  function navigate(params: URLSearchParams) {
    setLoading(true);
    setError(null);
    const query = params.toString();
    router.push(query ? `/products?${query}` : "/products");
  }

  function changePage(page: number) {
    const params = new URLSearchParams(searchString);
    if (page <= 1) {
      params.delete("page");
    } else {
      params.set("page", String(page));
    }
    navigate(params);
  }

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Products</h1>
        <p className="text-sm text-muted-foreground">
          Search products from sellers across the shop.
        </p>
      </div>

      <ProductsFilters
        key={searchString}
        searchString={searchString}
        onSearch={navigate}
      />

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
            <CardTitle>No products found</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-muted-foreground">
              Try a different search or clear the filters.
            </p>
          </CardContent>
        </Card>
      ) : (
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
                <p className="text-sm text-muted-foreground">
                  {product.category}
                </p>
              </CardHeader>
              <CardContent className="flex items-center justify-between text-sm">
                <span className="font-medium">{formatBdt(product.price)}</span>
                <span className="text-muted-foreground">
                  {product.stock > 0
                    ? `Stock: ${product.stock}`
                    : "Out of stock"}
                </span>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {!loading && !error && meta.total > 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-muted-foreground">
            Page {meta.page} of {Math.max(meta.totalPages, 1)} ({meta.total}{" "}
            products)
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
