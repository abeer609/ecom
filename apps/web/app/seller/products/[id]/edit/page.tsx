import { Suspense } from "react";
import { ProductForm } from "@/components/seller/product-form";

async function EditProduct({
  params,
}: Pick<PageProps<"/seller/products/[id]/edit">, "params">) {
  const { id } = await params;

  return <ProductForm productId={id} />;
}

export default function EditProductPage({
  params,
}: PageProps<"/seller/products/[id]/edit">) {
  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-10">
      <Suspense
        fallback={
          <p className="text-sm text-muted-foreground">Loading...</p>
        }
      >
        <EditProduct params={params} />
      </Suspense>
    </main>
  );
}
