import { Suspense } from "react";
import { OrderDetail } from "@/components/orders/order-detail";

async function OrderDetailRoute({
  params,
}: Pick<PageProps<"/orders/[id]">, "params">) {
  const { id } = await params;

  return <OrderDetail orderId={id} />;
}

export default function OrderPage({ params }: PageProps<"/orders/[id]">) {
  return (
    <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-10">
      <Suspense
        fallback={
          <p className="text-sm text-muted-foreground">Loading order...</p>
        }
      >
        <OrderDetailRoute params={params} />
      </Suspense>
    </main>
  );
}
