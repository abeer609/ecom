import { AdminNav } from "@/components/admin/admin-nav";
import { AdminPayments } from "@/components/admin/admin-payments";

export default function AdminPaymentsPage() {
  return (
    <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 px-4 py-10">
      <AdminNav />
      <AdminPayments />
    </main>
  );
}
