import { Suspense } from "react";
import { ProductDetail } from "@/components/products/product-detail";

async function ProductDetailRoute({
  params,
}: Pick<PageProps<"/products/[id]">, "params">) {
  const { id } = await params;

  return <ProductDetail key={id} productId={id} />;
}

export default function ProductPage({
  params,
}: PageProps<"/products/[id]">) {
  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-10">
      <Suspense
        fallback={
          <p className="text-sm text-muted-foreground">Loading product...</p>
        }
      >
        <ProductDetailRoute params={params} />
      </Suspense>
    </main>
  );
}
