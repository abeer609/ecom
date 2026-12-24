import { AdminNav } from "@/components/admin/admin-nav";
import { AdminOrders } from "@/components/admin/admin-orders";

export default function AdminOrdersPage() {
  return (
    <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 px-4 py-10">
      <AdminNav />
      <AdminOrders />
    </main>
  );
}
