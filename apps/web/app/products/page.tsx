import { Suspense } from "react";
import { ProductsBrowser } from "@/components/products/products-browser";

export default function ProductsPage() {
  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-10">
      <Suspense
        fallback={
          <p className="text-sm text-muted-foreground">Loading products...</p>
        }
      >
        <ProductsBrowser />
      </Suspense>
    </main>
  );
}
