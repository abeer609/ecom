import { AdminNav } from "@/components/admin/admin-nav";
import { AdminStats } from "@/components/admin/admin-stats";

export default function AdminPage() {
  return (
    <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 px-4 py-10">
      <AdminNav />
      <AdminStats />
    </main>
  );
}
