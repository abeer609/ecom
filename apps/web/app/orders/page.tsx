import { OrdersList } from "@/components/orders/orders-list";

export default function OrdersPage() {
  return (
    <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-10">
      <OrdersList />
    </main>
  );
}
